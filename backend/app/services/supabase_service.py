"""Supabase client (service role). Privileged credentials never leave the backend."""

import asyncio
import base64
import json
import logging
import time

from supabase import Client, ClientOptions, create_client

from app.core.config import Settings
from app.schemas.health import IntegrationStatus
from app.services.errors import IntegrationNotConfiguredError

logger = logging.getLogger(__name__)

PUBLIC_KEY_ERROR = (
    "SUPABASE_SERVICE_ROLE_KEY holds a public (publishable/anon) key. Use the secret key "
    "(sb_secret_… or the legacy service_role key) from Project Settings > API Keys."
)


def _is_public_key(key: str) -> bool:
    """Detect a publishable/anon key mistakenly used as the service key (inspects claims only)."""
    if key.startswith("sb_publishable_"):
        return True
    if key.count(".") == 2:  # legacy JWT key
        try:
            payload = key.split(".")[1]
            payload += "=" * (-len(payload) % 4)
            return json.loads(base64.urlsafe_b64decode(payload)).get("role") == "anon"
        except (ValueError, json.JSONDecodeError):
            return False
    return False


class SupabaseService:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: Client | None = None
        self._init_error: str | None = None
        if settings.supabase_configured and _is_public_key(
            settings.supabase_service_role_key.get_secret_value()
        ):
            self._init_error = PUBLIC_KEY_ERROR
            logger.warning("Supabase not initialised: a public key was supplied as the service key.")
        elif settings.supabase_configured:
            try:
                self._client = create_client(
                    settings.supabase_url,
                    settings.supabase_service_role_key.get_secret_value(),
                    options=ClientOptions(
                        auto_refresh_token=False,
                        persist_session=False,
                        postgrest_client_timeout=10,
                        storage_client_timeout=10,
                    ),
                )
            except Exception as exc:  # e.g. malformed URL or key
                self._init_error = f"Client initialisation failed ({type(exc).__name__}): check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
                logger.warning("Supabase init failed: %s", type(exc).__name__)

    @property
    def client(self) -> Client:
        if self._client is None:
            raise IntegrationNotConfiguredError(
                self._init_error
                or "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env."
            )
        return self._client

    def _probe(self) -> list[str]:
        # Listing buckets needs no tables and verifies both reachability and the service key.
        buckets = self.client.storage.list_buckets()
        return [b.name for b in buckets]

    async def check(self) -> IntegrationStatus:
        if not self._settings.supabase_configured:
            missing = [
                name
                for name, value in (
                    ("SUPABASE_URL", self._settings.supabase_url),
                    ("SUPABASE_SERVICE_ROLE_KEY", self._settings.supabase_service_role_key),
                )
                if not value
            ]
            return IntegrationStatus(
                name="Supabase",
                configured=False,
                reachable=False,
                status="not_configured",
                detail=f"Missing: {', '.join(missing)}.",
            )
        if self._client is None:
            return self._error(self._init_error or "Client unavailable.")

        started = time.perf_counter()
        try:
            bucket_names = await asyncio.wait_for(
                asyncio.to_thread(self._probe),
                timeout=self._settings.integration_check_timeout_seconds,
            )
        except TimeoutError:
            return self._error("Timed out contacting Supabase.")
        except Exception as exc:
            message = str(getattr(exc, "message", "")) or type(exc).__name__
            logger.warning("Supabase probe failed: %s", type(exc).__name__)
            return self._error(f"Supabase request failed: {message[:160]}")

        bucket = self._settings.supabase_storage_bucket
        bucket_note = (
            f"Storage bucket '{bucket}' found."
            if bucket in bucket_names
            else f"Connected, but storage bucket '{bucket}' does not exist yet."
        )
        return IntegrationStatus(
            name="Supabase",
            configured=True,
            reachable=True,
            status="connected",
            latency_ms=int((time.perf_counter() - started) * 1000),
            detail=bucket_note,
        )

    @staticmethod
    def _error(detail: str) -> IntegrationStatus:
        return IntegrationStatus(
            name="Supabase", configured=True, reachable=False, status="error", detail=detail
        )
