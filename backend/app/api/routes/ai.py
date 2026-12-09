import time

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_gemini_service
from app.schemas.ai import GeminiTestRequest, GeminiTestResponse
from app.schemas.errors import ErrorResponse
from app.services.errors import IntegrationNotConfiguredError, IntegrationRequestError
from app.services.gemini_service import GeminiService

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post(
    "/test",
    response_model=GeminiTestResponse,
    responses={502: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
)
async def gemini_connectivity_test(
    payload: GeminiTestRequest | None = None,
    gemini: GeminiService = Depends(get_gemini_service),
) -> GeminiTestResponse:
    """Send a short text prompt to Gemini and return the model's reply."""
    payload = payload or GeminiTestRequest()
    started = time.perf_counter()
    try:
        text = await gemini.generate_text(payload.prompt)
    except IntegrationNotConfiguredError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
    except IntegrationRequestError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc

    return GeminiTestResponse(
        model=gemini.model,
        prompt=payload.prompt,
        response=text,
        latency_ms=int((time.perf_counter() - started) * 1000),
    )
