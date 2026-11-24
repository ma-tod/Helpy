from pydantic import BaseModel, Field, field_validator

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

    @staticmethod
    def from_flags(flags: FeatureFlags) -> "FeatureFlagsOut":
        return FeatureFlagsOut(**flags.model_dump(include=set(FeatureFlagsOut.model_fields)))


class FeatureFlagsUpdate(BaseModel):
    """Partial update - only the given flags change. Admin-only."""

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
