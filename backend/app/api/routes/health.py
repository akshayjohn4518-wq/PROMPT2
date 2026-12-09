import asyncio
from datetime import UTC, datetime

from fastapi import APIRouter, Depends

from app.api.dependencies import get_gemini_service, get_supabase_service
from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse, IntegrationsResponse
from app.services.gemini_service import GeminiService
from app.services.supabase_service import SupabaseService

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("", response_model=HealthResponse)
async def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(UTC),
    )


@router.get("/integrations", response_model=IntegrationsResponse)
async def integrations(
    gemini: GeminiService = Depends(get_gemini_service),
    supabase: SupabaseService = Depends(get_supabase_service),
) -> IntegrationsResponse:
    gemini_status, supabase_status = await asyncio.gather(gemini.check(), supabase.check())
    all_ok = gemini_status.reachable and supabase_status.reachable
    return IntegrationsResponse(
        status="ok" if all_ok else "degraded",
        timestamp=datetime.now(UTC),
        gemini=gemini_status,
        supabase=supabase_status,
    )
