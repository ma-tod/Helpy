from typing import ClassVar

from pydantic import BaseModel, Field, field_validator

from app.src.domain.data.email_language import EmailLanguage
from app.src.domain.data.event_type import EventType
from app.src.domain.data.new_request_recipients import NewRequestRecipients
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags


class FeatureFlagsOut(BaseModel):
    allow_member_hours: bool
    allow_member_price: bool
    visible_contacts: bool
    anonymize_student_names: bool
    allow_outside_accounts: bool
    outside_account_email_domains: list[str]
    allow_teacher_accounts: bool
    auto_reminders_enabled: bool
    reminder_interval_days: int
    reminder_max_count: int | None
    event_visibility: dict[EventType, list[Privileges]]
    show_event_actors: bool
    lesson_minutes: int
    min_year: int
    max_year: int
    email_language: EmailLanguage
    new_request_recipients: NewRequestRecipients

    @staticmethod
    def from_flags(flags: FeatureFlags) -> "FeatureFlagsOut":
        return FeatureFlagsOut(**flags.model_dump(include=set(FeatureFlagsOut.model_fields)))


class PublicSettingsOut(BaseModel):
    """The few flags clients need to build their forms, readable without an account."""

    allow_teacher_accounts: bool
    allow_outside_accounts: bool
    allow_member_hours: bool
    allow_member_price: bool
    lesson_minutes: int
    min_year: int
    max_year: int

    @staticmethod
    def from_flags(flags: FeatureFlags) -> "PublicSettingsOut":
        return PublicSettingsOut(**flags.model_dump(include=set(PublicSettingsOut.model_fields)))


class FeatureFlagsUpdate(BaseModel):
    """Partial update - only the given flags change. Admin-only."""

    # Flags an explicit null resets (no maximum); a null for any other flag is ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"reminder_max_count"})

    allow_member_hours: bool | None = None
    allow_member_price: bool | None = None
    visible_contacts: bool | None = None
    anonymize_student_names: bool | None = None
    allow_outside_accounts: bool | None = None
    outside_account_email_domains: list[str] | None = Field(
        default=None, description='replaces the whole list, e.g. ["school.de"] - without the @'
    )
    allow_teacher_accounts: bool | None = None
    auto_reminders_enabled: bool | None = None
    reminder_interval_days: int | None = Field(default=None, ge=1, le=60)
    reminder_max_count: int | None = Field(default=None, ge=1, description="null removes the limit")
    event_visibility: dict[EventType, list[Privileges]] | None = Field(
        default=None, description="replaces the whole mapping; event types left out become admin-only"
    )
    show_event_actors: bool | None = None
    lesson_minutes: int | None = Field(default=None, ge=15, le=120, description="only affects new partnerships")
    min_year: int | None = Field(default=None, ge=1, le=15, description="only checked when a year is set")
    max_year: int | None = Field(default=None, ge=1, le=15, description="only checked when a year is set")
    email_language: EmailLanguage | None = None
    new_request_recipients: NewRequestRecipients | None = None

    @field_validator("outside_account_email_domains")
    @classmethod
    def normalize_domains(cls, domains: list[str] | None) -> list[str] | None:
        """Lowercases, strips a leading "@" and drops empty entries and duplicates (keeping the order)."""
        if domains is None:
            return None
        normalized = [d.strip().lstrip("@").lower() for d in domains]
        if any(" " in d or "@" in d for d in normalized):
            raise ValueError("each entry must be a plain domain like 'school.de'")
        return list(dict.fromkeys(d for d in normalized if d))
