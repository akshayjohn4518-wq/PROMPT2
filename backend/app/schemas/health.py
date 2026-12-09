from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

IntegrationState = Literal["connected", "not_configured", "error"]


class RootResponse(BaseModel):
    name: str
    version: str
    status: Literal["ok"] = "ok"
    docs_url: str = "/docs"


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str
    timestamp: datetime


class IntegrationStatus(BaseModel):
    name: str
    configured: bool = Field(description="Required environment variables are present.")
    reachable: bool = Field(description="A live request to the provider succeeded.")
    status: IntegrationState
    latency_ms: int | None = None
    detail: str | None = Field(default=None, description="Human-readable, secret-free detail.")


class IntegrationsResponse(BaseModel):
    status: Literal["ok", "degraded"]
    timestamp: datetime
    gemini: IntegrationStatus
    supabase: IntegrationStatus
