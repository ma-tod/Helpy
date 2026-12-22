from beanie import Document
from pydantic import Field

from app.src.domain.data.email_language import EmailLanguage
from app.src.domain.data.event_type import EventType
from app.src.domain.data.new_request_recipients import NewRequestRecipients
from app.src.domain.data.privileges import Privileges

# Internal to the school, so admin-only unless the admins share them.
ADMIN_ONLY_EVENTS = frozenset({EventType.REQUEST_REMINDED})


def _default_event_visibility() -> dict[EventType, list[Privileges]]:
    return {
        t: [Privileges.USER, Privileges.MEMBER, Privileges.TEACHER] for t in EventType if t not in ADMIN_ONLY_EVENTS
    }


class FeatureFlags(Document):
    allow_member_hours: bool = Field(default=True, description="members may specify how many hours they want to cover")
    allow_member_price: bool = Field(default=True, description="members may propose a price for their offer")
    visible_contacts: bool = Field(
        default=False,
        description="parties of a partnership see each other's contact data (student's and student owner's email); "
        "the student's name and the member's email are always visible to them",
    )
    anonymize_student_names: bool = Field(
        default=True, description="hide the student's name until their offer is accepted"
    )
    allow_outside_accounts: bool = Field(
        default=False, description="allow accounts from outside the school, e.g. parents"
    )
    outside_account_email_domains: list[str] = Field(
        default_factory=list,
        description="email domains that are auto-approved for outside accounts, others go to the approval queue",
    )
    allow_teacher_accounts: bool = Field(default=False, description="allow teachers to sign up")
    auto_reminders_enabled: bool = Field(
        default=False, description="send members automatic reminders about open requests"
    )
    reminder_interval_days: int = Field(
        default=7, ge=1, le=60, description="days between two reminder mails (one per tutor, all open requests)"
    )
    reminder_max_count: int | None = Field(
        default=None, ge=1, description="how many reminders a request gets at most - none means no limit"
    )
    event_visibility: dict[EventType, list[Privileges]] = Field(
        default_factory=_default_event_visibility,
        description="which non-admin privileges see which event types in an item's timeline (admins see all); "
        "a type missing here is admin-only",
    )
    show_event_actors: bool = Field(
        default=False, description="non-admins see who triggered an event (admins always do)"
    )

    lesson_minutes: int = Field(
        default=45,
        ge=15,
        le=120,
        description="how many minutes one tutoring hour stands for",
    )
    email_language: EmailLanguage = Field(default=EmailLanguage.DE)
    new_request_recipients: NewRequestRecipients = Field(default=NewRequestRecipients.MATCHING_SUBJECTS)

    class Settings:
        name = "feature_flags"

    @classmethod
    async def get_or_create(cls) -> "FeatureFlags":
        """Fetches the single feature flags document, creating it with defaults if it doesn't exist yet."""
        flags = await cls.find_one({})
        if flags is None:
            flags = await cls().insert()
        return flags

    def is_auto_approved_email(self, email: str) -> bool:
        """Whether the email's domain is on the auto-approve list (e.g. the school's own mail domain)."""
        domain = email.rsplit("@", 1)[-1].lower()
        return domain in {d.lower() for d in self.outside_account_email_domains}
