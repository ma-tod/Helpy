from beanie import Document
from pydantic import Field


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
