"""Claim schemas.

Public models never contain private clues, expected answers, per-clue results, the original
reporter's contact details, prompts or raw model output.
"""

from datetime import datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.analysis import _clean_list
from app.schemas.reports import EMAIL_RE, clean_line, clean_multiline


class ClaimStatus(StrEnum):
    pending = "pending"
    questions_generated = "questions_generated"
    submitted = "submitted"
    verified = "verified"
    rejected = "rejected"
    manual_review = "manual_review"


ACTIVE_STATUSES = [
    ClaimStatus.pending.value,
    ClaimStatus.questions_generated.value,
    ClaimStatus.submitted.value,
    ClaimStatus.manual_review.value,
]


class AnswerResult(StrEnum):
    correct = "correct"
    partially_correct = "partially_correct"
    incorrect = "incorrect"
    insufficient = "insufficient"
    unavailable = "unavailable"  # evaluation could not run (e.g. Gemini failed)


# ------------------------------------------------------------------ Gemini schemas
class GeneratedQuestion(BaseModel):
    clue_index: int = Field(description="Index of the private clue this question checks.")
    question: str = Field(description="Question for the claimant. Must not contain or hint at the answer.")
    answer_kind: Literal["identifier", "descriptive"]


class GeneratedQuestions(BaseModel):
    questions: list[GeneratedQuestion]
    unusable_clue_indexes: list[int] = Field(
        default_factory=list,
        description="Clues that are obvious from the public description/photo, or too vague to ask about.",
    )


class SemanticJudgement(BaseModel):
    question_id: str
    result: Literal["correct", "partially_correct", "incorrect", "insufficient"]
    contradicts_clue: bool = Field(description="True if the answer states something incompatible with the clue.")
    reason: str = Field(
        description="Short reason that does NOT quote or paraphrase the private clue's content."
    )


class SemanticEvaluation(BaseModel):
    judgements: list[SemanticJudgement]


# ------------------------------------------------------------------ requests
class ClaimantIdentity(BaseModel):
    model_config = ConfigDict(extra="forbid")

    claimant_name: str = Field(min_length=2, max_length=120)
    claimant_email: str = Field(min_length=3, max_length=254)

    @field_validator("claimant_name", mode="before")
    @classmethod
    def _name(cls, v):
        return clean_line(v) if isinstance(v, str) else v

    @field_validator("claimant_email", mode="before")
    @classmethod
    def _email(cls, v):
        if isinstance(v, str):
            v = clean_line(v).lower()
            if not EMAIL_RE.match(v):
                raise ValueError("Enter a valid email address.")
        return v


class StartClaimRequest(ClaimantIdentity):
    pass


class ClaimAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: str = Field(min_length=1, max_length=20)
    answer: str = Field(default="", max_length=500)

    @field_validator("answer", mode="before")
    @classmethod
    def _clean(cls, v):
        return clean_multiline(v) if isinstance(v, str) else v


class SubmitClaimRequest(ClaimantIdentity):
    """Only the claimant's own answers are accepted. Scores, expected answers or clues
    sent by a client are rejected (extra fields are forbidden)."""

    claim_id: UUID
    answers: list[ClaimAnswer] = Field(min_length=1, max_length=10)


class ReviewDecisionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "reject"]
    reason: str = Field(min_length=10, max_length=500)
    reviewer_name: str = Field(min_length=2, max_length=120)

    @field_validator("reason", "reviewer_name", mode="before")
    @classmethod
    def _clean(cls, v):
        return clean_line(v) if isinstance(v, str) else v


# ------------------------------------------------------------------ responses
class PublicQuestion(BaseModel):
    id: str
    text: str
    answer_kind: Literal["identifier", "descriptive"]


class ClaimMatchSummary(BaseModel):
    match_id: UUID
    lost_item_name: str
    found_item_name: str
    category: str
    lost_report_id: UUID
    found_report_id: UUID
    compatibility_score: float


class ClaimDecision(BaseModel):
    """Safe outcome: overall assessment only. Never says which question/clue was wrong."""

    outcome: Literal["verified", "rejected", "manual_review", "retry"]
    assessment: str
    recommendation: str
    decided_by: Literal["automatic", "reviewer"] | None = None


class ClaimPublic(BaseModel):
    id: UUID
    status: ClaimStatus
    match: ClaimMatchSummary
    claimant_name: str
    questions: list[PublicQuestion]
    attempts_used: int
    attempts_remaining: int
    decision: ClaimDecision | None = None
    handover_authorized: Literal[False] = Field(
        default=False, description="Always false: physical handover is a separate confirmation step."
    )
    created_at: datetime
    updated_at: datetime


class ClaimListItem(BaseModel):
    id: UUID
    status: ClaimStatus
    match: ClaimMatchSummary
    attempts_used: int
    created_at: datetime
    updated_at: datetime


class ClaimListResponse(BaseModel):
    items: list[ClaimListItem]
    total: int


class ClaimStats(BaseModel):
    pending: int = Field(description="Claims waiting for answers or being evaluated.")
    verified: int
    rejected: int
    manual_review: int
    total: int


class ReviewQuestionResult(BaseModel):
    """Reviewer view: classification per question. Clue text and expected answers are never included."""

    question: str
    answer: str
    result: AnswerResult
    method: Literal["deterministic", "semantic", "none"]
    note: str


class ClaimReview(BaseModel):
    claim: ClaimPublic
    claimant_email: str
    verification_score: float | None
    usable_clue_count: int
    question_results: list[ReviewQuestionResult]
    flags: list[str]
    decision_reason: str | None = None
    reviewer_name: str | None = None
    reviewed_at: datetime | None = None

    @field_validator("flags", mode="before")
    @classmethod
    def _flags(cls, v):
        return _clean_list(v) if isinstance(v, list) else v
