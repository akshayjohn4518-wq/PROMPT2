"""Application configuration loaded from environment variables / backend/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


# backend/.env, regardless of the directory the server is started from.
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Lost & Found Detective API"
    app_version: str = "0.1.0"
    environment: str = "development"

    # Comma-separated list of allowed frontend origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # Optional regex for additional origins. Defaults to any localhost port so the
    # Vite dev server still works if it moves off 5173. Set to empty in production.
    cors_origin_regex: str | None = r"^http://(localhost|127\.0\.0\.1)(:\d+)?$"

    # Google Gemini (server-side only).
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash"
    gemini_timeout_seconds: float = Field(default=90, gt=0)
    # Max simultaneous Gemini calls during an investigation run (free tiers have low RPM).
    gemini_max_concurrency: int = Field(default=2, ge=1, le=8)
    # HEIC/HEIF analysis is off until it has been verified end to end with a real file;
    # such photos are marked "unsupported" instead of being sent to Gemini.
    ai_analyze_heic: bool = False
    ai_max_analysis_attempts: int = Field(default=3, ge=1, le=10)

    # Matching engine. Scores are compatibility heuristics on a 0-100 scale, not probabilities.
    match_min_score: float = Field(default=60, ge=0, le=100)
    match_strong_score: float = Field(default=80, ge=0, le=100)
    # Pairs whose deterministic pre-score reaches this get a Gemini comparison.
    match_prescreen_score: float = Field(default=45, ge=0, le=100)
    match_max_images_per_run: int = Field(default=20, ge=0, le=500)
    match_max_ai_comparisons_per_run: int = Field(default=10, ge=0, le=200)
    match_max_pairs_per_run: int = Field(default=5000, ge=1, le=100_000)

    # Ownership verification.
    claim_max_attempts: int = Field(default=2, ge=1, le=5)
    # Total claims (any outcome) allowed per match, so a rejected claimant cannot simply restart.
    claim_max_per_match: int = Field(default=3, ge=1, le=20)
    # Per-client limit on claim endpoints (requests per minute).
    claim_rate_limit_per_minute: int = Field(default=12, ge=1, le=600)
    # Shared secret for the minimal reviewer workflow (X-Reviewer-Token header). Unset = reviewing disabled.
    reviewer_token: SecretStr | None = None

    # Supabase (server-side only — the service role key must never reach the browser).
    supabase_url: str | None = None
    supabase_service_role_key: SecretStr | None = None
    supabase_storage_bucket: str = "item-images"

    # Timeout for integration reachability probes.
    integration_check_timeout_seconds: float = Field(default=8, gt=0)

    @field_validator("supabase_url", "cors_origin_regex", mode="before")
    @classmethod
    def _blank_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str) and not value.strip():
            return None
        return value.strip().rstrip("/") if isinstance(value, str) else value

    @field_validator("gemini_api_key", "supabase_service_role_key", "reviewer_token", mode="before")
    @classmethod
    def _blank_secret_to_none(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def gemini_configured(self) -> bool:
        return self.gemini_api_key is not None

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url) and self.supabase_service_role_key is not None


@lru_cache
def get_settings() -> Settings:
    return Settings()
