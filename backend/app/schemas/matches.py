"""Match schemas. Report summaries carry public fields only (no clues, contacts or storage paths)."""

from datetime import datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.analysis import Confidence, _clean_list
from app.schemas.reports import Category, ReportStatus, ReportType, clean_line


class MatchStatus(StrEnum):
    pending = "pending"
    reviewing = "reviewing"
    confirmed = "confirmed"
    rejected = "rejected"
    verified = "verified"  # set only by a verified ownership claim


class Classification(StrEnum):
    strong = "strong"
    possible = "possible"
    low = "low"


class Recommendation(StrEnum):
    worth_verifying = "worth_verifying"
    needs_more_information = "needs_more_information"
    unlikely_match = "unlikely_match"


class AIComparison(BaseModel):
    """Gemini's structured comparison of two reports (also the Gemini response schema)."""

    summary: str = Field(description="Two or three neutral sentences comparing the two reports.")
    matching_evidence: list[str] = Field(description="Specific characteristics both reports share.")
    conflicting_evidence: list[str] = Field(description="Specific differences or contradictions.")
    missing_information: list[str] = Field(
        description="Information that would help decide, but is absent from one or both reports."
    )
    recommendation: Recommendation
    recommendation_reason: str = Field(description="One sentence justifying the recommendation.")
    description_compatibility: int = Field(
        ge=0, le=100, description="How compatible the two item descriptions are, 0-100."
    )
    explanation_confidence: Confidence

    @field_validator("summary", "recommendation_reason", mode="before")
    @classmethod
    def _text(cls, v):
        return clean_line(v)[:800] if isinstance(v, str) else v

    @field_validator("matching_evidence", "conflicting_evidence", "missing_information", mode="before")
    @classmethod
    def _lists(cls, v):
        return _clean_list(v)


class MatchReportSummary(BaseModel):
    id: UUID
    report_type: ReportType
    item_name: str
    category: Category
    description: str
    location_name: str
    latitude: float | None = None
    longitude: float | None = None
    incident_date: datetime
    status: ReportStatus
    image_url: str | None = None


class ScoreBreakdown(BaseModel):
    visual: float
    description: float
    location: float
    time: float
    weights: dict[str, float]


class MatchPublic(BaseModel):
    id: UUID
    compatibility_score: float = Field(description="0-100 compatibility heuristic. Not a probability.")
    classification: Classification
    scores: ScoreBreakdown
    match_reasons: list[str]
    conflicting_evidence: list[str]
    ai_explanation: AIComparison | None = None
    explanation_status: Literal["pending", "completed", "unavailable"]
    status: MatchStatus
    lost_report: MatchReportSummary
    found_report: MatchReportSummary
    details: dict = Field(default_factory=dict, description="Per-component scoring details.")
    algorithm_version: str
    created_at: datetime
    updated_at: datetime


class MatchListResponse(BaseModel):
    items: list[MatchPublic]
    total: int
    page: int
    page_size: int
    total_pages: int


class MatchStats(BaseModel):
    matches_total: int
    strong_candidates: int
    possible_candidates: int
    reports_total: int
    reports_investigated: int = Field(description="Reports the matching engine has compared.")
    images_analyzed: int
    awaiting_analysis: int
    analysis_failed: int
    analysis_unsupported: int
    without_photo: int
    thresholds: dict[str, float]


class RunFailure(BaseModel):
    stage: Literal["analysis", "matching", "explanation", "run"]
    message: str
    report_id: UUID | None = None


class InvestigationRun(BaseModel):
    id: UUID
    state: Literal["running", "completed", "failed"]
    phase: Literal["starting", "analysis", "matching", "explanations", "saving", "done"]
    current: str | None = Field(default=None, description="What is being processed right now.")
    started_at: datetime
    finished_at: datetime | None = None
    reports_processed: int = 0
    images_to_analyze: int = 0
    images_analyzed: int = 0
    images_failed: int = 0
    images_unsupported: int = 0
    candidates_evaluated: int = 0
    pairs_filtered_by_category: int = 0
    ai_comparisons: int = 0
    ai_comparisons_failed: int = 0
    ai_comparisons_deferred: int = 0
    matches_created: int = 0
    matches_updated: int = 0
    matches_removed: int = 0
    failures: list[RunFailure] = Field(default_factory=list)
    log: list[str] = Field(default_factory=list)
