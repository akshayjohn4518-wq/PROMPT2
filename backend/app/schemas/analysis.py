"""Gemini image-analysis schema. Describes only what is visible in a report photo."""

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.reports import Category, clean_line

MAX_LIST = 10
MAX_TEXT = 300


class ImageQuality(StrEnum):
    good = "good"
    fair = "fair"
    poor = "poor"


class Confidence(StrEnum):
    high = "high"
    medium = "medium"
    low = "low"


class AnalysisStatus(StrEnum):
    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"
    unsupported = "unsupported"
    no_image = "no_image"


def _clean_text(value: object, limit: int = MAX_TEXT) -> object:
    if not isinstance(value, str):
        return value
    value = clean_line(value)[:limit]
    if value.lower() in {"", "null", "none", "n/a", "unknown", "not visible", "not determinable"}:
        return None
    return value


def _clean_list(value: object) -> object:
    if not isinstance(value, list):
        return value
    out, seen = [], set()
    for item in value:
        text = _clean_text(item, 200)
        if isinstance(text, str) and text.lower() not in seen:
            seen.add(text.lower())
            out.append(text)
    return out[:MAX_LIST]


class ImageAnalysis(BaseModel):
    """Structured visual analysis returned by Gemini (also the Gemini response schema)."""

    item_clearly_visible: bool = Field(
        description="True only if the reported item is clearly the main subject of the photo."
    )
    object_type: str | None = Field(
        default=None, description="Generic name of the item, e.g. 'backpack', 'smartphone'."
    )
    category: Category | None = Field(default=None, description="Best-fitting category.")
    primary_color: str | None = Field(default=None, description="Main color of the item itself.")
    secondary_colors: list[str] = Field(default_factory=list)
    brand_if_visibly_identifiable: str | None = Field(
        default=None,
        description="Brand only if a logo or brand name is clearly legible on the item; otherwise null.",
    )
    model_if_visibly_identifiable: str | None = Field(
        default=None, description="Model only if clearly legible on the item; otherwise null."
    )
    visible_text: list[str] = Field(
        default_factory=list, description="Text that is fully legible on the item, verbatim."
    )
    material: str | None = None
    shape_and_design: str | None = None
    distinctive_visible_features: list[str] = Field(
        default_factory=list,
        description="Visible features that would help tell this item apart from similar ones.",
    )
    visible_damage_or_condition: list[str] = Field(
        default_factory=list, description="Visible wear, damage or condition notes."
    )
    uncertain_observations: list[str] = Field(
        default_factory=list,
        description="Things that might be present but cannot be confirmed from the photo.",
    )
    image_quality: ImageQuality
    confidence: Confidence = Field(description="Confidence in this analysis as a whole.")
    analysis_summary: str = Field(description="One or two factual sentences about the item.")

    @field_validator(
        "object_type",
        "primary_color",
        "brand_if_visibly_identifiable",
        "model_if_visibly_identifiable",
        "material",
        "shape_and_design",
        mode="before",
    )
    @classmethod
    def _text(cls, v):
        return _clean_text(v)

    @field_validator("analysis_summary", mode="before")
    @classmethod
    def _summary(cls, v):
        return clean_line(v)[:600] if isinstance(v, str) else v

    @field_validator(
        "secondary_colors",
        "visible_text",
        "distinctive_visible_features",
        "visible_damage_or_condition",
        "uncertain_observations",
        mode="before",
    )
    @classmethod
    def _lists(cls, v):
        return _clean_list(v)


class ReportAnalysisResponse(BaseModel):
    """Public view of a report's analysis. Contains only visual observations."""

    report_id: UUID
    status: AnalysisStatus
    analysis: ImageAnalysis | None = None
    analyzed_at: datetime | None = None
    error: str | None = Field(default=None, description="Safe, non-sensitive reason when not completed.")
    model: str | None = None
