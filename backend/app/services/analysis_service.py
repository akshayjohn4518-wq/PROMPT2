"""Gemini Vision investigation of report photos.

Only the photo plus the report's public item name and category are sent to Gemini.
Private ownership clues and contact details are never selected from the database here.
"""

import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from google.genai import types

from app.core.config import Settings
from app.schemas.analysis import AnalysisStatus, ImageAnalysis, ReportAnalysisResponse
from app.services.errors import (
    GeminiInputRejectedError,
    IntegrationNotConfiguredError,
    IntegrationRequestError,
)
from app.services.gemini_service import GeminiService
from app.services.image_storage import ImageStorage, ImageValidationError, detect_image_type
from app.services.supabase_service import SupabaseService

logger = logging.getLogger(__name__)

TABLE = "reports"
# Columns the analyser may read. identifying_details and contact_* are deliberately absent.
ANALYSIS_INPUT_COLUMNS = "id,item_name,category,image_path,ai_analysis_status,ai_analysis_attempts"
ANALYSIS_PUBLIC_COLUMNS = "id,ai_analysis,ai_analysis_status,ai_analysis_error,ai_analyzed_at"
# A report stuck in "processing" this long (e.g. server restarted mid-run) may be reclaimed.
STALE_PROCESSING_AFTER = timedelta(minutes=10)
ANALYSIS_VERSION = "image-analysis-v1"

SYSTEM_INSTRUCTION = """\
You are a meticulous visual inspector for a lost-and-found service. You describe ONLY what is \
actually visible in the photograph. Your output is compared against other reports, so false \
details cause wrong matches.

Rules:
1. Examine the item the reporter describes. Ignore background objects, surfaces, people and \
other items; never describe them as the item. If the item is not clearly the main subject, set \
item_clearly_visible to false and lower your confidence.
2. Never invent a brand or model. Fill brand_if_visibly_identifiable / \
model_if_visibly_identifiable only when a logo or name is clearly legible on the item itself; \
otherwise use null. Do not infer a brand from shape or style. Do not copy a brand from the \
reporter's label.
3. visible_text: only text you can read completely and with certainty, verbatim. Never guess \
partially readable or blurry text; mention it in uncertain_observations instead.
4. Never infer hidden or ownership details (contents of bags, serial numbers you cannot see, \
owner names, where it was bought).
5. Put anything you are unsure about in uncertain_observations, not in the factual fields.
6. Use null or an empty list when something cannot be determined.
7. Colors: plain everyday names (e.g. "black", "navy blue", "brown").
8. distinctive_visible_features: specific, visible details that would help tell this item apart \
from similar ones (attachments, patches, stickers, unusual parts). Not generic traits.
9. category must be one of: Electronics, Bags, Clothing, Accessories, Documents, Keys, Books, Other.
10. If the image is not a photograph of a physical item, say so in analysis_summary and set \
confidence to low.
"""


def _prompt(item_name: str, category: str) -> str:
    return (
        "Analyse the item in this photo.\n"
        f'Reporter\'s label (a hint for WHICH object to examine, not evidence): "{item_name}" '
        f"(category given: {category}).\n"
        "Return the structured analysis."
    )


class AnalysisNotFoundError(LookupError):
    pass


class AnalysisService:
    def __init__(
        self,
        settings: Settings,
        supabase: SupabaseService,
        gemini: GeminiService,
        images: ImageStorage,
    ) -> None:
        self._settings = settings
        self._supabase = supabase
        self._gemini = gemini
        self._images = images

    def _table(self):
        return self._supabase.client.table(TABLE)

    # ------------------------------------------------------------------ queue
    def _pending_ids(self, limit: int) -> list[dict[str, Any]]:
        """Reports with a photo that still need (or may retry) analysis, oldest first."""
        cutoff = (datetime.now(UTC) - STALE_PROCESSING_AFTER).isoformat()
        retry = self._table().select("id,item_name,created_at").in_(
            "ai_analysis_status", ["pending", "failed"]
        ).lt("ai_analysis_attempts", self._settings.ai_max_analysis_attempts).not_.is_(
            "image_path", "null"
        ).order("created_at").limit(limit).execute().data
        stale = (
            self._table().select("id,item_name,created_at")
            .eq("ai_analysis_status", "processing")
            .lt("ai_analysis_started_at", cutoff)
            .order("created_at").limit(limit).execute().data
        )
        rows = sorted(retry + stale, key=lambda r: r["created_at"])
        return rows[:limit]

    async def pending(self, limit: int) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._pending_ids, limit)

    def _claim(self, report_id: str) -> dict[str, Any] | None:
        """Atomically move a report to 'processing'. Returns the row if this caller won it."""
        now = datetime.now(UTC)
        values = {"ai_analysis_status": "processing", "ai_analysis_started_at": now.isoformat()}
        result = (
            self._table().update(values, returning="representation")
            .eq("id", report_id)
            .in_("ai_analysis_status", ["pending", "failed"])
            .lt("ai_analysis_attempts", self._settings.ai_max_analysis_attempts)
            .execute()
        )
        if not result.data:
            cutoff = (now - STALE_PROCESSING_AFTER).isoformat()
            result = (
                self._table().update(values, returning="representation")
                .eq("id", report_id)
                .eq("ai_analysis_status", "processing")
                .lt("ai_analysis_started_at", cutoff)
                .execute()
            )
        if not result.data:
            return None
        row = result.data[0]
        return {k: row.get(k) for k in ANALYSIS_INPUT_COLUMNS.split(",")}

    def _finish(self, report_id: str, values: dict[str, Any]) -> None:
        self._table().update(values).eq("id", report_id).eq(
            "ai_analysis_status", "processing"
        ).execute()

    # ------------------------------------------------------------------ analyse
    async def analyze(self, report_id: str) -> AnalysisStatus | None:
        """Analyse one report's photo. Returns the final status, or None if another
        worker holds it / it no longer needs analysis. Never raises for Gemini failures:
        they are recorded on the report and the report itself is left intact."""
        try:
            row = await asyncio.to_thread(self._claim, report_id)
        except Exception as exc:
            logger.warning("Could not claim report for analysis: %s", type(exc).__name__)
            raise IntegrationRequestError("Could not update the report's analysis state.") from exc
        if row is None:
            return None

        attempts = (row.get("ai_analysis_attempts") or 0) + 1
        status, analysis, error = await self._run_analysis(row)
        values: dict[str, Any] = {
            "ai_analysis_status": status.value,
            "ai_analysis_error": error,
            "ai_analysis_attempts": attempts,
        }
        if status == AnalysisStatus.completed:
            values["ai_analysis"] = {
                **analysis.model_dump(mode="json"),
                "_meta": {"model": self._gemini.model, "version": ANALYSIS_VERSION},
            }
            values["ai_analyzed_at"] = datetime.now(UTC).isoformat()
            # New evidence: let the matcher re-examine this report.
            values["last_matched_at"] = None
        try:
            await asyncio.to_thread(self._finish, report_id, values)
        except Exception as exc:
            logger.error("Could not save analysis result: %s", type(exc).__name__)
            raise IntegrationRequestError("Could not save the analysis result.") from exc
        logger.info("Analysis of report %s: %s", report_id, status.value)
        return status

    async def _run_analysis(
        self, row: dict[str, Any]
    ) -> tuple[AnalysisStatus, ImageAnalysis | None, str | None]:
        path = row.get("image_path")
        if not path:
            return AnalysisStatus.no_image, None, None
        try:
            data = await asyncio.to_thread(self._images.download, path)
        except IntegrationRequestError as exc:
            return AnalysisStatus.failed, None, str(exc)
        try:
            detected = detect_image_type(data)
        except ImageValidationError:
            return AnalysisStatus.unsupported, None, "Image analysis is unavailable: unrecognised image format."

        if detected.extension in ("heic", "heif") and not self._settings.ai_analyze_heic:
            return (
                AnalysisStatus.unsupported,
                None,
                "Image analysis is unavailable for HEIC/HEIF photos. Upload a JPEG, PNG or WebP copy.",
            )

        contents = [
            types.Part.from_bytes(data=data, mime_type=detected.content_type),
            _prompt(row.get("item_name") or "", row.get("category") or ""),
        ]
        try:
            analysis = await self._gemini.generate_structured(
                contents, ImageAnalysis, system_instruction=SYSTEM_INSTRUCTION, thinking_level="low"
            )
        except GeminiInputRejectedError as exc:
            return AnalysisStatus.unsupported, None, f"Image analysis is unavailable for this file. {exc}"[:300]
        except IntegrationNotConfiguredError as exc:
            return AnalysisStatus.failed, None, str(exc)[:300]
        except IntegrationRequestError as exc:
            return AnalysisStatus.failed, None, str(exc)[:300]
        return AnalysisStatus.completed, analysis, None

    # ------------------------------------------------------------------ read
    def _get(self, report_id: uuid.UUID) -> dict[str, Any]:
        result = (
            self._table().select(ANALYSIS_PUBLIC_COLUMNS).eq("id", str(report_id)).limit(1).execute()
        )
        if not result.data:
            raise AnalysisNotFoundError(str(report_id))
        return result.data[0]

    async def get(self, report_id: uuid.UUID) -> ReportAnalysisResponse:
        try:
            row = await asyncio.to_thread(self._get, report_id)
        except AnalysisNotFoundError:
            raise
        except Exception as exc:
            logger.warning("Analysis fetch failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Loading the analysis from the database failed.") from exc
        return to_analysis_response(row)


def parse_analysis(raw: dict[str, Any] | None) -> ImageAnalysis | None:
    if not raw:
        return None
    try:
        return ImageAnalysis.model_validate({k: v for k, v in raw.items() if not k.startswith("_")})
    except Exception:
        return None


def to_analysis_response(row: dict[str, Any]) -> ReportAnalysisResponse:
    raw = row.get("ai_analysis") or {}
    status = AnalysisStatus(row.get("ai_analysis_status") or "pending")
    return ReportAnalysisResponse(
        report_id=row["id"],
        status=status,
        analysis=parse_analysis(raw) if status == AnalysisStatus.completed else None,
        analyzed_at=row.get("ai_analyzed_at"),
        error=row.get("ai_analysis_error"),
        model=(raw.get("_meta") or {}).get("model") if raw else None,
    )
