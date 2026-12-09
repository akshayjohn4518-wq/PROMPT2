import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.rate_limit import RateLimiter
from app.api.routes import ai, claims, health, matches, reports
from app.core.config import get_settings
from app.schemas.health import RootResponse
from app.services.analysis_service import AnalysisService
from app.services.claims.service import ClaimService
from app.services.gemini_service import GeminiService
from app.services.image_storage import ImageStorage
from app.services.matching.service import MatchService
from app.services.report_service import ReportService
from app.services.supabase_service import SupabaseService

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("lostfound")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.gemini = GeminiService(settings)
    app.state.supabase = SupabaseService(settings)
    images = ImageStorage(app.state.supabase, settings.supabase_storage_bucket)
    app.state.reports = ReportService(app.state.supabase, images)
    app.state.analysis = AnalysisService(settings, app.state.supabase, app.state.gemini, images)
    app.state.matches = MatchService(settings, app.state.supabase, app.state.gemini, app.state.analysis)
    app.state.claims = ClaimService(settings, app.state.supabase, app.state.gemini)
    app.state.claim_limiter = RateLimiter(settings.claim_rate_limit_per_minute)
    logger.info(
        "Integrations - Gemini configured: %s, Supabase configured: %s",
        settings.gemini_configured,
        settings.supabase_configured,
    )
    yield


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def request_validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Same shape as report form errors: {"detail": str, "errors": [{"field", "message"}]}
    errors = [
        {"field": str(err["loc"][-1]) if err["loc"] else "request", "message": err["msg"]}
        for err in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": "Invalid request.", "errors": errors})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Never leak internals (which may include configuration) to clients.
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error."})


@app.get("/", response_model=RootResponse, tags=["meta"])
async def root() -> RootResponse:
    return RootResponse(name=settings.app_name, version=settings.app_version)


app.include_router(health.router)
app.include_router(ai.router)
app.include_router(reports.router)
app.include_router(matches.router)
app.include_router(claims.router)
