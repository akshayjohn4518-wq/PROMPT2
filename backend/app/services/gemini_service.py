"""Google Gemini access. All Gemini calls stay on the backend."""

import asyncio
import logging
import re
import time
from typing import TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.core.config import Settings
from app.schemas.health import IntegrationStatus
from pydantic import BaseModel, ValidationError

from app.services.errors import (
    GeminiInputRejectedError,
    GeminiQuotaError,
    IntegrationNotConfiguredError,
    IntegrationRequestError,
)

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)
# Wait and retry a rate-limited call only if Gemini asks for a short pause.
MAX_RATE_LIMIT_WAIT_SECONDS = 20


class GeminiService:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: genai.Client | None = None
        if settings.gemini_api_key is not None:
            self._client = genai.Client(
                api_key=settings.gemini_api_key.get_secret_value(),
                http_options=types.HttpOptions(
                    timeout=int(settings.gemini_timeout_seconds * 1000)
                ),
            )

    @property
    def model(self) -> str:
        return self._settings.gemini_model

    @property
    def configured(self) -> bool:
        return self._client is not None

    def _require_client(self) -> genai.Client:
        if self._client is None:
            raise IntegrationNotConfiguredError(
                "Gemini is not configured. Set GEMINI_API_KEY in backend/.env."
            )
        return self._client

    async def generate_text(self, prompt: str) -> str:
        client = self._require_client()
        try:
            response = await client.aio.models.generate_content(
                model=self.model, contents=prompt
            )
        except genai_errors.APIError as exc:
            logger.warning("Gemini request failed: %s %s", exc.code, exc.status)
            raise IntegrationRequestError(
                f"Gemini API error {exc.code} ({exc.status or 'unknown'})."
            ) from exc
        except Exception as exc:  # network errors, timeouts
            logger.warning("Gemini request failed: %s", type(exc).__name__)
            raise IntegrationRequestError(
                f"Could not reach Gemini ({type(exc).__name__})."
            ) from exc

        text = (response.text or "").strip()
        if not text:
            raise IntegrationRequestError("Gemini returned an empty response.")
        return text

    async def generate_structured(
        self,
        contents: list,
        schema: type[T],
        *,
        system_instruction: str | None = None,
        temperature: float = 0.1,
        thinking_level: str | None = None,
    ) -> T:
        """Call Gemini with a JSON response schema and validate the result with Pydantic.

        Raises GeminiInputRejectedError (bad input, do not retry), GeminiQuotaError
        (rate limited) or IntegrationRequestError. Messages are safe to show and store.
        """
        client = self._require_client()
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            system_instruction=system_instruction,
            temperature=temperature,
            thinking_config=types.ThinkingConfig(thinking_level=thinking_level) if thinking_level else None,
            # Guard against runaway generations; real responses are a few hundred tokens.
            max_output_tokens=4096,
        )
        for attempt in range(2):
            try:
                response = await client.aio.models.generate_content(
                    model=self.model, contents=contents, config=config
                )
                break
            except genai_errors.APIError as exc:
                logger.warning("Gemini structured request failed: %s %s", exc.code, exc.status)
                if exc.code == 429:
                    wait = _retry_delay(exc)
                    if attempt == 0 and wait is not None and wait <= MAX_RATE_LIMIT_WAIT_SECONDS:
                        await asyncio.sleep(wait + 1)
                        continue
                    raise GeminiQuotaError(
                        "Gemini rate limit or quota reached; try again later."
                    ) from exc
                if exc.code in (500, 502, 503, 504) and attempt == 0:
                    await asyncio.sleep(3)
                    continue
                if exc.code == 400:
                    raise GeminiInputRejectedError(
                        "Gemini could not process this input (400 INVALID_ARGUMENT)."
                    ) from exc
                raise IntegrationRequestError(
                    f"Gemini API error {exc.code} ({exc.status or 'unknown'})."
                ) from exc
            except Exception as exc:  # network errors, timeouts: retry once
                logger.warning("Gemini structured request failed: %s", type(exc).__name__)
                if attempt == 0:
                    await asyncio.sleep(2)
                    continue
                raise IntegrationRequestError(
                    f"Could not reach Gemini ({type(exc).__name__})."
                ) from exc

        candidate = response.candidates[0] if response.candidates else None
        finish = getattr(candidate, "finish_reason", None)
        if finish is not None and str(finish).endswith(("SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST")):
            raise GeminiInputRejectedError("Gemini declined to analyse this content.")
        text = (response.text or "").strip()
        if not text:
            raise IntegrationRequestError("Gemini returned an empty response.")
        try:
            return schema.model_validate_json(text)
        except ValidationError as exc:
            logger.warning("Gemini returned JSON that failed validation: %s errors", exc.error_count())
            raise IntegrationRequestError("Gemini returned an invalid structured response.") from exc

    async def check(self) -> IntegrationStatus:
        """Reachability probe via count_tokens: free, and unlike models.get it fails for
        models the key can no longer generate with (e.g. retired models)."""
        if self._client is None:
            return IntegrationStatus(
                name="Gemini",
                configured=False,
                reachable=False,
                status="not_configured",
                detail="GEMINI_API_KEY is not set.",
            )
        started = time.perf_counter()
        try:
            await asyncio.wait_for(
                self._client.aio.models.count_tokens(model=self.model, contents="ping"),
                timeout=self._settings.integration_check_timeout_seconds,
            )
        except genai_errors.APIError as exc:
            detail = f"Gemini API error {exc.code} ({exc.status or 'unknown'})."
            if exc.code in (400, 401, 403):
                detail += " Check that GEMINI_API_KEY is valid."
            elif exc.code == 404:
                detail += f" Model '{self.model}' is unavailable to this key; set GEMINI_MODEL to a current model."
            return self._error(detail)
        except TimeoutError:
            return self._error("Timed out contacting Gemini.")
        except Exception as exc:
            return self._error(f"Could not reach Gemini ({type(exc).__name__}).")

        return IntegrationStatus(
            name="Gemini",
            configured=True,
            reachable=True,
            status="connected",
            latency_ms=int((time.perf_counter() - started) * 1000),
            detail=f"Model {self.model} available.",
        )

    @staticmethod
    def _error(detail: str) -> IntegrationStatus:
        return IntegrationStatus(
            name="Gemini", configured=True, reachable=False, status="error", detail=detail
        )


def _retry_delay(exc: genai_errors.APIError) -> float | None:
    """Seconds Gemini asks us to wait (google.rpc.RetryInfo), if present."""
    try:
        for detail in (exc.details or {}).get("error", {}).get("details", []):
            if str(detail.get("@type", "")).endswith("RetryInfo"):
                match = re.match(r"([0-9.]+)s", str(detail.get("retryDelay", "")))
                if match:
                    return float(match.group(1))
    except Exception:
        return None
    return None
