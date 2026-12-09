"""Report persistence. All database access goes through here, with the service role key."""

import asyncio
import logging
import math
import uuid
from typing import Any

from app.schemas.reports import (
    Category,
    ReportCreate,
    ReportListResponse,
    ReportPublic,
    ReportStats,
    ReportStatus,
    ReportType,
)
from app.services.errors import IntegrationRequestError
from app.services.image_storage import DetectedImage, ImageStorage
from app.services.supabase_service import SupabaseService

logger = logging.getLogger(__name__)

TABLE = "reports"
# Explicit allow-list: identifying_details and contact_* are never selected for public reads.
PUBLIC_COLUMNS = (
    "id,report_type,item_name,category,description,location_name,latitude,longitude,"
    "incident_date,status,image_path,created_at,updated_at"
)


class ReportNotFoundError(LookupError):
    pass


def _escape_like(term: str) -> str:
    # PostgREST treats * as a wildcard too; drop it, escape the SQL LIKE wildcards.
    term = term.replace("*", "")
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def to_public(row: dict[str, Any]) -> ReportPublic:
    image_url = f"/api/reports/{row['id']}/image" if row.get("image_path") else None
    data = {k: v for k, v in row.items() if k != "image_path"}
    return ReportPublic(**data, image_url=image_url)


class ReportService:
    def __init__(self, supabase: SupabaseService, images: ImageStorage) -> None:
        self._supabase = supabase
        self._images = images

    def _table(self):
        return self._supabase.client.table(TABLE)

    # ------------------------------------------------------------------ create
    def _insert(self, row: dict[str, Any]) -> dict[str, Any]:
        result = self._table().insert(row, returning="representation").execute()
        if not result.data:
            raise IntegrationRequestError("The database did not confirm the new report.")
        return result.data[0]

    async def create(
        self, report: ReportCreate, image: tuple[bytes, DetectedImage] | None
    ) -> ReportPublic:
        report_id = uuid.uuid4()
        image_path: str | None = None

        if image is not None:
            data, detected = image
            # Upload first; if it fails nothing is written to the database.
            image_path = await asyncio.to_thread(self._images.upload, report_id, data, detected)

        row = {
            "id": str(report_id),
            "report_type": report.report_type.value,
            "item_name": report.item_name,
            "category": report.category.value,
            "description": report.description,
            "location_name": report.location_name,
            "latitude": report.latitude,
            "longitude": report.longitude,
            "incident_date": report.incident_date.isoformat(),
            "image_path": image_path,
            # Photos are queued for Gemini analysis; reports without one have nothing to analyse.
            "ai_analysis_status": "pending" if image_path else "no_image",
            "identifying_details": report.identifying_details.model_dump(mode="json"),
            "contact_name": report.contact_name,
            "contact_email": report.contact_email,
            "contact_phone": report.contact_phone,
        }
        try:
            saved = await asyncio.to_thread(self._insert, row)
        except Exception as exc:
            logger.warning("Report insert failed: %s", type(exc).__name__)
            if image_path:
                removed = await asyncio.to_thread(self._images.remove, image_path)
                logger.info("Rolled back uploaded image after failed insert (removed=%s)", removed)
            if isinstance(exc, IntegrationRequestError):
                raise
            raise IntegrationRequestError("Saving the report to the database failed.") from exc

        return to_public({k: saved.get(k) for k in PUBLIC_COLUMNS.split(",")})

    # ------------------------------------------------------------------ read
    def _list(self, page, page_size, report_type, category, status, search):
        start = (page - 1) * page_size
        query = self._table().select(PUBLIC_COLUMNS, count="exact")
        if report_type:
            query = query.eq("report_type", report_type.value)
        if category:
            query = query.eq("category", category.value)
        if status:
            query = query.eq("status", status.value)
        if search:
            query = query.ilike("item_name", f"%{_escape_like(search)}%")
        return (
            query.order("created_at", desc=True)
            .order("id", desc=True)
            .range(start, start + page_size - 1)
            .execute()
        )

    async def list(
        self,
        *,
        page: int,
        page_size: int,
        report_type: ReportType | None = None,
        category: Category | None = None,
        status: ReportStatus | None = None,
        search: str | None = None,
    ) -> ReportListResponse:
        try:
            result = await asyncio.to_thread(
                self._list, page, page_size, report_type, category, status, search
            )
        except Exception as exc:
            logger.warning("Report list failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Loading reports from the database failed.") from exc
        total = result.count or 0
        return ReportListResponse(
            items=[to_public(r) for r in result.data],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=max(1, math.ceil(total / page_size)),
        )

    def _get_row(self, report_id: uuid.UUID, columns: str) -> dict[str, Any]:
        try:
            result = (
                self._table().select(columns).eq("id", str(report_id)).limit(1).execute()
            )
        except Exception as exc:
            logger.warning("Report fetch failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Loading the report from the database failed.") from exc
        if not result.data:
            raise ReportNotFoundError(str(report_id))
        return result.data[0]

    async def get(self, report_id: uuid.UUID) -> ReportPublic:
        row = await asyncio.to_thread(self._get_row, report_id, PUBLIC_COLUMNS)
        return to_public(row)

    async def get_image(self, report_id: uuid.UUID) -> tuple[bytes, str]:
        row = await asyncio.to_thread(self._get_row, report_id, "image_path")
        path = row.get("image_path")
        if not path:
            raise ReportNotFoundError(str(report_id))
        data = await asyncio.to_thread(self._images.download, path)
        return data, path

    # ------------------------------------------------------------------ stats
    def _count(self, column: str | None = None, value: str | None = None) -> int:
        query = self._table().select("id", count="exact", head=True)
        if column:
            query = query.eq(column, value)
        return query.execute().count or 0

    async def stats(self) -> ReportStats:
        try:
            total, lost, found, open_ = await asyncio.gather(
                asyncio.to_thread(self._count),
                asyncio.to_thread(self._count, "report_type", "lost"),
                asyncio.to_thread(self._count, "report_type", "found"),
                asyncio.to_thread(self._count, "status", "open"),
            )
        except Exception as exc:
            logger.warning("Report stats failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Loading report statistics failed.") from exc
        return ReportStats(total=total, lost=lost, found=found, open=open_)
