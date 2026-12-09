from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse

from app.api.dependencies import get_match_service
from app.schemas.errors import ErrorResponse
from app.schemas.matches import InvestigationRun, MatchListResponse, MatchPublic, MatchStats, MatchStatus
from app.services.errors import IntegrationNotConfiguredError, IntegrationRequestError
from app.services.matching.service import MatchNotFoundError, MatchService, RunInProgressError

router = APIRouter(prefix="/api/matches", tags=["matches"])

UPSTREAM_ERRORS = {
    502: {"model": ErrorResponse, "description": "Database or Gemini request failed."},
    503: {"model": ErrorResponse, "description": "An integration is not configured."},
}


def _upstream(exc: Exception) -> HTTPException:
    if isinstance(exc, IntegrationNotConfiguredError):
        return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))
    return HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))


@router.post(
    "/run",
    response_model=InvestigationRun,
    status_code=status.HTTP_202_ACCEPTED,
    responses={
        200: {"model": InvestigationRun, "description": "Finished run (wait=true)."},
        409: {"model": InvestigationRun, "description": "A run is already in progress."},
        **UPSTREAM_ERRORS,
    },
)
async def run_investigation(
    wait: bool = Query(False, description="Block until the run finishes and return its summary."),
    service: MatchService = Depends(get_match_service),
):
    """Analyse photos that still need it, compare lost vs found reports and save matches.

    Returns 202 with the run's progress (poll GET /api/matches/run), or 200 with the final
    summary when wait=true. Returns 409 with the current run if one is already in progress.
    """
    try:
        run = await service.start_run()
    except RunInProgressError as exc:
        return JSONResponse(status_code=409, content=exc.run.model_dump(mode="json"))
    except IntegrationNotConfiguredError as exc:
        raise _upstream(exc) from exc
    if wait:
        run = await service.wait()
        return JSONResponse(status_code=200, content=run.model_dump(mode="json"))
    return run


@router.get(
    "/run",
    response_model=InvestigationRun,
    responses={404: {"model": ErrorResponse, "description": "No run since the server started."}},
)
async def latest_run(service: MatchService = Depends(get_match_service)):
    """Progress of the current run, or the summary of the most recent one."""
    if service.current_run is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No investigation has run yet.")
    return service.current_run


@router.get("/stats", response_model=MatchStats, responses=UPSTREAM_ERRORS)
async def match_stats(service: MatchService = Depends(get_match_service)):
    try:
        return await service.stats()
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc


@router.get("", response_model=MatchListResponse, responses=UPSTREAM_ERRORS)
async def list_matches(
    page: int = Query(1, ge=1, le=10_000),
    page_size: int = Query(10, ge=1, le=50),
    min_score: float | None = Query(None, ge=0, le=100),
    status_: MatchStatus | None = Query(None, alias="status"),
    report_id: UUID | None = Query(None, description="Only matches involving this report."),
    sort: Literal["newest", "score"] = "newest",
    service: MatchService = Depends(get_match_service),
):
    try:
        return await service.list(
            page=page,
            page_size=page_size,
            min_score=min_score,
            status=status_,
            report_id=str(report_id) if report_id else None,
            sort=sort,
        )
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc


@router.get(
    "/{match_id}",
    response_model=MatchPublic,
    responses={404: {"model": ErrorResponse}, **UPSTREAM_ERRORS},
)
async def get_match(match_id: UUID, service: MatchService = Depends(get_match_service)):
    try:
        return await service.get(match_id)
    except MatchNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Match not found.") from exc
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc
