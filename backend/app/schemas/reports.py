"""Report schemas. Public models deliberately omit identifying_details and contact data."""

import re
import unicodedata
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class ReportType(StrEnum):
    lost = "lost"
    found = "found"


class Category(StrEnum):
    electronics = "Electronics"
    bags = "Bags"
    clothing = "Clothing"
    accessories = "Accessories"
    documents = "Documents"
    keys = "Keys"
    books = "Books"
    other = "Other"


class ReportStatus(StrEnum):
    open = "open"
    matched = "matched"
    verified = "verified"
    recovered = "recovered"
    closed = "closed"


class ClueType(StrEnum):
    serial_number = "serial_number"
    damage = "damage"
    sticker = "sticker"
    contents = "contents"
    marking = "marking"
    feature = "feature"
    other = "other"


MAX_CLUES = 10
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
PHONE_RE = re.compile(r"^\+?[0-9 ()\-.]{6,24}$")
_CONTROL = {"Cc", "Cf"}


def clean_line(value: str) -> str:
    """Strip control characters and collapse whitespace for single-line fields."""
    value = "".join(ch for ch in value if unicodedata.category(ch) not in _CONTROL or ch in "\t ")
    return re.sub(r"\s+", " ", value).strip()


def clean_multiline(value: str) -> str:
    """Strip control characters but keep newlines; normalise excessive blank lines."""
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    value = "".join(
        ch for ch in value if ch == "\n" or unicodedata.category(ch) not in _CONTROL or ch == "\t"
    )
    value = "\n".join(line.rstrip() for line in value.split("\n"))
    return re.sub(r"\n{3,}", "\n\n", value).strip()


class Clue(BaseModel):
    """One private ownership clue."""

    model_config = ConfigDict(extra="forbid")

    type: ClueType = ClueType.other
    detail: str = Field(min_length=3, max_length=500)

    @field_validator("detail", mode="before")
    @classmethod
    def _clean(cls, v):
        return clean_multiline(v) if isinstance(v, str) else v


class IdentifyingDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clues: list[Clue] = Field(default_factory=list, max_length=MAX_CLUES)


class ReportCreate(BaseModel):
    """Validated input for a new report (built from multipart form fields)."""

    model_config = ConfigDict(extra="forbid")

    report_type: ReportType
    item_name: str = Field(min_length=2, max_length=120)
    category: Category
    description: str = Field(min_length=10, max_length=2000)
    location_name: str = Field(min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    incident_date: datetime
    contact_name: str = Field(min_length=2, max_length=120)
    contact_email: str = Field(min_length=3, max_length=254)
    contact_phone: str | None = Field(default=None, max_length=32)
    identifying_details: IdentifyingDetails = Field(default_factory=IdentifyingDetails)

    @field_validator("item_name", "location_name", "contact_name", mode="before")
    @classmethod
    def _clean_line(cls, v):
        return clean_line(v) if isinstance(v, str) else v

    @field_validator("description", mode="before")
    @classmethod
    def _clean_description(cls, v):
        return clean_multiline(v) if isinstance(v, str) else v

    @field_validator("contact_email", mode="before")
    @classmethod
    def _email(cls, v):
        if isinstance(v, str):
            v = clean_line(v).lower()
            if not EMAIL_RE.match(v):
                raise ValueError("Enter a valid email address.")
        return v

    @field_validator("contact_phone", mode="before")
    @classmethod
    def _phone(cls, v):
        if isinstance(v, str):
            v = clean_line(v)
            if not v:
                return None
            if not PHONE_RE.match(v):
                raise ValueError("Enter a valid phone number (digits, spaces, + ( ) - . only).")
        return v

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def _blank_coord(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("incident_date")
    @classmethod
    def _date(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            v = v.replace(tzinfo=UTC)
        now = datetime.now(UTC)
        if v > now + timedelta(minutes=10):
            raise ValueError("The date cannot be in the future.")
        if v < datetime(2000, 1, 1, tzinfo=UTC):
            raise ValueError("The date is too far in the past.")
        return v

    @model_validator(mode="after")
    def _cross_field(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both latitude and longitude, or neither.")
        if self.report_type == ReportType.lost and not self.identifying_details.clues:
            raise ValueError(
                "identifying_details: Add at least one private ownership clue for a lost item."
            )
        return self


class ReportPublic(BaseModel):
    """Public view of a report. Never contains identifying_details, contact data or storage paths."""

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
    image_url: str | None = Field(
        default=None, description="Backend path that streams the image; null when there is none."
    )
    created_at: datetime
    updated_at: datetime


class ReportCreatedResponse(BaseModel):
    message: Literal["Report submitted."] = "Report submitted."
    report: ReportPublic
    private_clue_count: int = Field(description="Number of private clues stored (contents never returned).")


class ReportListResponse(BaseModel):
    items: list[ReportPublic]
    total: int
    page: int
    page_size: int
    total_pages: int


class ReportStats(BaseModel):
    total: int
    lost: int
    found: int
    open: int


class FieldError(BaseModel):
    field: str
    message: str


class ValidationErrorResponse(BaseModel):
    detail: str
    errors: list[FieldError]
