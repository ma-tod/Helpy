from datetime import datetime

from beanie import Document, Link
from pydantic import EmailStr, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.gender import Gender


class Student(Document):
    name: str = Field(min_length=1, max_length=255)
    gender: Gender
    year: int
    email: EmailStr | None = Field(default=None)
    account: Link[Account] | None = Field(
        default=None,
        description="account this student is linked to, e.g. a parent's account, a member who needs help themselves, "
        "or a teacher/admin who opted in - set on creation only",
    )
    admin_notes: str = Field(default="", max_length=300, description="only visible by the admins")
    created_at: datetime = Field(default_factory=utc_now)
    created_by: Link[Account] = Field(
        description="the account that registered this student profile, e.g. an admin or teacher"
    )
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    def is_owner(self, account: Account) -> bool:
        return link_id(self.created_by) == account.id

    def can_be_viewed_by(self, account: Account) -> bool:
        """Students are private: only their creator and admins can see (or reference) them."""
        return account.isAdmin or self.is_owner(account)
