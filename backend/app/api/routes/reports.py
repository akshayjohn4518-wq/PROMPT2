import json
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError

from app.api.dependencies import get_analysis_service, get_report_service
from app.schemas.analysis import ReportAnalysisResponse
from app.services.analysis_service import AnalysisNotFoundError, AnalysisService
from app.schemas.errors import ErrorResponse
from app.schemas.reports import (
    Category,
    ReportCreate,
    ReportCreatedResponse,
    ReportListResponse,
    ReportPublic,
    ReportStats,
    ReportStatus,
    ReportType,
    ValidationErrorResponse,
)
from app.services.errors import IntegrationNotConfiguredError, IntegrationRequestError
from app.services.image_storage import (
    MAX_IMAGE_BYTES,
    ImageValidationError,
    content_type_for_path,
    validate_image,
)
from app.services.report_service import ReportNotFoundError, ReportService

router = APIRouter(prefix="/api/reports", tags=["reports"])

UPSTREAM_ERRORS = {
    502: {"model": ErrorResponse, "description": "Database or storage request failed."},
    503: {"model": ErrorResponse, "description": "Supabase is not configured."},
}


def validation_error(errors: list[dict[str, str]]) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": "Some fields need attention.", "errors": errors},
    )


def _pydantic_errors(exc: ValidationError) -> list[dict[str, str]]:
    errors = []
    for err in exc.errors():
        message = err["msg"].removeprefix("Value error, ")
        loc = [str(p) for p in err["loc"]]
        field = loc[0] if loc else ""
        if not field:
            # model-level validators: route the message to the field it is about
            if message.startswith("identifying_details: "):
                field, message = "identifying_details", message.split(": ", 1)[1]
            elif "latitude" in message:
                field = "latitude"
            else:
                field = "form"
        elif field == "identifying_details" and len(loc) > 1:
            field = "identifying_details"
            if "clues" in loc and len(loc) >= 3:
                message = f"Clue {int(loc[2]) + 1}: {message}" if loc[2].isdigit() else message
        errors.append({"field": field, "message": message})
    return errors


def _upstream(exc: Exception) -> HTTPException:
    if isinstance(exc, IntegrationNotConfiguredError):
        return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))
    return HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))


async def _read_limited(upload: UploadFile) -> bytes:
    """Read at most MAX_IMAGE_BYTES + 1 bytes so oversized files are rejected early."""
    chunks, size = [], 0
    while chunk := await upload.read(1024 * 1024):
        size += len(chunk)
        if size > MAX_IMAGE_BYTES:
            raise ImageValidationError("The image is larger than 10 MB.")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ReportCreatedResponse,
    responses={422: {"model": ValidationErrorResponse}, **UPSTREAM_ERRORS},
)
async def create_report(
    report_type: str | None = Form(None),
    item_name: str | None = Form(None),
    category: str | None = Form(None),
    description: str | None = Form(None),
    location_name: str | None = Form(None),
    latitude: str | None = Form(None),
    longitude: str | None = Form(None),
    incident_date: str | None = Form(None),
    contact_name: str | None = Form(None),
    contact_email: str | None = Form(None),
    contact_phone: str | None = Form(None),
    identifying_details: str | None = Form(
        None, description='JSON: {"clues":[{"type":"serial_number","detail":"..."}]}'
    ),
    image: UploadFile | None = File(None),
    service: ReportService = Depends(get_report_service),
):
    errors: list[dict[str, str]] = []

    details: object = {"clues": []}
    if identifying_details and identifying_details.strip():
        if len(identifying_details) > 20_000:
            errors.append({"field": "identifying_details", "message": "Too much clue data."})
        else:
            try:
                details = json.loads(identifying_details)
            except json.JSONDecodeError:
                errors.append(
                    {"field": "identifying_details", "message": "Must be valid JSON."}
                )

    payload = {
        "report_type": report_type,
        "item_name": item_name,
        "category": category,
        "description": description,
        "location_name": location_name,
        "latitude": latitude,
        "longitude": longitude,
        "incident_date": incident_date,
        "contact_name": contact_name,
        "contact_email": contact_email,
        "contact_phone": contact_phone,
        "identifying_details": details,
    }
    report: ReportCreate | None = None
    try:
        report = ReportCreate.model_validate({k: v for k, v in payload.items() if v is not None})
    except ValidationError as exc:
        errors.extend(_pydantic_errors(exc))

    image_data = None
    if image is not None and image.filename:
        try:
            data = await _read_limited(image)
            image_data = (data, validate_image(data))
        except ImageValidationError as exc:
            errors.append({"field": "image", "message": str(exc)})
        finally:
            await image.close()

    if errors or report is None:
        return validation_error(errors)

    try:
        created = await service.create(report, image_data)
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc

    return ReportCreatedResponse(
        report=created, private_clue_count=len(report.identifying_details.clues)
    )


@router.get("", response_model=ReportListResponse, responses=UPSTREAM_ERRORS)
async def list_reports(
    page: int = Query(1, ge=1, le=10_000),
    page_size: int = Query(12, ge=1, le=50),
    report_type: ReportType | None = None,
    category: Category | None = None,
    status_: ReportStatus | None = Query(None, alias="status"),
    q: str | None = Query(None, max_length=100, description="Search by item name"),
    service: ReportService = Depends(get_report_service),
):
    search = q.strip() if q else None
    try:
        return await service.list(
            page=page,
            page_size=page_size,
            report_type=report_type,
            category=category,
            status=status_,
            search=search or None,
        )
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc


@router.get("/stats", response_model=ReportStats, responses=UPSTREAM_ERRORS)
async def report_stats(service: ReportService = Depends(get_report_service)):
    try:
        return await service.stats()
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc


@router.get(
    "/{report_id}",
    response_model=ReportPublic,
    responses={404: {"model": ErrorResponse}, **UPSTREAM_ERRORS},
)
async def get_report(report_id: UUID, service: ReportService = Depends(get_report_service)):
    try:
        return await service.get(report_id)
    except ReportNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found.") from exc
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc


@router.get(
    "/{report_id}/image",
    response_class=Response,
    responses={
        200: {"content": {"image/*": {}}},
        404: {"model": ErrorResponse},
        **UPSTREAM_ERRORS,
    },
)
async def get_report_image(report_id: UUID, service: ReportService = Depends(get_report_service)):
    """Stream a report's image from the private bucket (the storage path is never exposed)."""
    try:
        data, path = await service.get_image(report_id)
    except ReportNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found.") from exc
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc
    return Response(
        content=data,
        media_type=content_type_for_path(path),
        headers={
            "Cache-Control": "private, max-age=300",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )


@router.get(
    "/{report_id}/analysis",
    response_model=ReportAnalysisResponse,
    responses={404: {"model": ErrorResponse}, **UPSTREAM_ERRORS},
)
async def get_report_analysis(
    report_id: UUID, service: AnalysisService = Depends(get_analysis_service)
):
    """Visual analysis of the report's photo. Contains visible traits only, never private clues."""
    try:
        return await service.get(report_id)
    except AnalysisNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found.") from exc
    except (IntegrationNotConfiguredError, IntegrationRequestError) as exc:
        raise _upstream(exc) from exc
