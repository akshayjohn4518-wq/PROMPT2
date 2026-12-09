import hmac
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import JSONResponse

from app.api.dependencies import get_claim_service
from app.api.rate_limit import client_key
from app.core.config import get_settings
from app.schemas.claims import (
    ClaimListResponse,
    ClaimPublic,
    ClaimReview,
    ClaimStats,
    ClaimStatus,
    ReviewDecisionRequest,
    StartClaimRequest,
    SubmitClaimRequest,
)
from app.schemas.errors import ErrorResponse
from app.services.claims.service import ClaimError, ClaimService
from app.services.errors import IntegrationNotConfiguredError, IntegrationRequestError

router = APIRouter(prefix="/api/claims", tags=["claims"])

ERRORS = {
    404: {"model": ErrorResponse},
    409: {"model": ErrorResponse},
    429: {"model": ErrorResponse},
    502: {"model": ErrorResponse},
    503: {"model": ErrorResponse},
}


def _handle(exc: Exception) -> HTTPException:
    if isinstance(exc, ClaimError):
        return HTTPException(exc.status_code, str(exc))
    if isinstance(exc, IntegrationNotConfiguredError):
        return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))
    return HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))


def rate_limited(request: Request) -> None:
    request.app.state.claim_limiter.check(client_key(request))


def require_reviewer(x_reviewer_token: str | None = Header(None)) -> None:
    token = get_settings().reviewer_token
    if token is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Reviewing is disabled: REVIEWER_TOKEN is not set.")
    if not x_reviewer_token or not hmac.compare_digest(x_reviewer_token, token.get_secret_value()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Reviewer token required.")


@router.get("/stats", response_model=ClaimStats, responses=ERRORS)
async def claim_stats(service: ClaimService = Depends(get_claim_service)):
    try:
        return await service.stats()
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc


@router.get("", response_model=ClaimListResponse, responses=ERRORS)
async def list_claims(
    status_: ClaimStatus | None = Query(None, alias="status"),
    limit: int = Query(20, ge=1, le=50),
    service: ClaimService = Depends(get_claim_service),
):
    """Recent claims with safe item summaries (no claimant contact details)."""
    try:
        return await service.list(status_, limit)
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc


@router.get(
    "/review",
    response_model=list[ClaimReview],
    responses={401: {"model": ErrorResponse}, **ERRORS},
    dependencies=[Depends(require_reviewer)],
)
async def review_queue(service: ClaimService = Depends(get_claim_service)):
    """Reviewer view (X-Reviewer-Token). Per-question classifications, never clue text."""
    try:
        return await service.review_queue()
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc


@router.post(
    "/{claim_id}/review",
    response_model=ClaimReview,
    responses={401: {"model": ErrorResponse}, **ERRORS},
    dependencies=[Depends(require_reviewer)],
)
async def review_claim(
    claim_id: UUID, body: ReviewDecisionRequest, service: ClaimService = Depends(get_claim_service)
):
    """Approve or reject a claim in manual review, with a recorded reason."""
    try:
        return await service.review(claim_id, body)
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc


@router.post(
    "/{match_id}/questions",
    response_model=ClaimPublic,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"model": ClaimPublic, "description": "Existing active claim returned unchanged."}, **ERRORS},
    dependencies=[Depends(rate_limited)],
)
async def start_claim(
    match_id: UUID, body: StartClaimRequest, service: ClaimService = Depends(get_claim_service)
):
    """Start a verification session and generate questions from the lost report's private clues.

    If an active claim exists for the match it is returned as-is (200): questions are not
    regenerated and attempts are not reset."""
    try:
        claim, created = await service.start(match_id, body)
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc
    if not created:
        return JSONResponse(status_code=200, content=claim.model_dump(mode="json"))
    return claim


@router.post(
    "/{match_id}",
    response_model=ClaimPublic,
    responses={403: {"model": ErrorResponse}, **ERRORS},
    dependencies=[Depends(rate_limited)],
)
async def submit_claim(
    match_id: UUID, body: SubmitClaimRequest, service: ClaimService = Depends(get_claim_service)
):
    """Submit answers. The backend evaluates them and decides; client-sent scores are not accepted."""
    try:
        return await service.submit(match_id, body)
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc


@router.get("/{claim_id}", response_model=ClaimPublic, responses=ERRORS)
async def get_claim(claim_id: UUID, service: ClaimService = Depends(get_claim_service)):
    """Safe claim status, questions and outcome. Never includes clues or expected answers."""
    try:
        return await service.get(claim_id)
    except (ClaimError, IntegrationRequestError, IntegrationNotConfiguredError) as exc:
        raise _handle(exc) from exc
