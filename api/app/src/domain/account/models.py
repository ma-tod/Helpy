from datetime import datetime
from typing import Annotated

from beanie import Document, Indexed, Link
from pydantic import EmailStr, Field

from app.config import DEFAULT_ADMIN_CONFIG
from app.src.domain.common import utc_now
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.services.auth.password import get_password_hash


class Account(Document):
    name: str = Field(min_length=1, max_length=255)
    email: Annotated[EmailStr, Indexed(unique=True)]
    secret: str
    gender: Gender
    privileges: Privileges
    approval_status: ApprovalStatus = Field(
        default=ApprovalStatus.APPROVED, description="pending for outside/teacher signups awaiting admin approval"
    )
    public_bio: str = Field(max_length=300, description="visible for everyone")
    admin_notes: str = Field(max_length=300, description="only visible by the admins")
    admin_info: str = Field(
        max_length=300, description="what the account holder tells the school; only they and the admins see it"
    )
    application: str = Field(
        default="",
        max_length=1000,
        description="optional text a member sends with the registration, for the admin who approves it; admin-only",
    )
    last_online: datetime = Field(default_factory=utc_now)
    tos_version: int | None = Field(default=None)
    email_verified: bool = Field(default=True)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=utc_now)

    @property
    def isAdmin(self) -> bool:
        return self.privileges == Privileges.ADMIN

    @property
    def can_log_in(self) -> bool:
        return not self.deleted and self.approval_status == ApprovalStatus.APPROVED and self.email_verified

    def is_self(self, other: "Account") -> bool:
        return self.id == other.id

    def can_change_approval_to(self, status: ApprovalStatus) -> bool:
        """
        A pending account can be decided on, and a rejected one still approved.
        Approved is final - to revoke access, delete the account.
        """
        if self.approval_status == ApprovalStatus.REJECTED:
            return status == ApprovalStatus.APPROVED
        return self.approval_status == ApprovalStatus.PENDING

    async def is_last_admin(self) -> bool:
        """True if this is an admin and no other non-deleted admin exists - deleting it would lock everyone out."""
        if not self.isAdmin:
            return False
        others = await Account.find(
            Account.privileges == Privileges.ADMIN, Account.deleted == False, Account.id != self.id, with_children=True
        ).count()
        return others == 0

    @classmethod
    async def ensure_default_admin(cls) -> None:
        """Seeds a single admin account from settings if no admin exists yet, so the app is usable on a fresh DB."""
        if await cls.find_one({"privileges": Privileges.ADMIN}) is not None:
            return
        await cls(
            name="Default Admin",
            email=DEFAULT_ADMIN_CONFIG.email,
            secret=get_password_hash(DEFAULT_ADMIN_CONFIG.password),
            gender=Gender.DIVERSE,
            privileges=Privileges.ADMIN,
            public_bio="",
            admin_notes="",
            admin_info="",
        ).insert()

    class Settings:
        is_root = True


# Imported here rather than at the top of the file: Subject.created_by links back to Account, so
# importing subject.models before Account is fully defined would create a circular import.
from app.src.domain.subject.models import Subject  # noqa: E402


class Member(Account):
    year: int | None = Field(description="school year, or none for a tutor from outside (e.g. a former student)")
    subjects: list[Link[Subject]]
    price: float = Field(default=0.0)


class Teacher(Account):
    subjects: list[Link[Subject]]


class User(Account):
    pass


# Concrete Document class per privilege tier - admins are plain Account documents.
ACCOUNT_CLASSES: dict[Privileges, type[Account]] = {
    Privileges.ADMIN: Account,
    Privileges.MEMBER: Member,
    Privileges.TEACHER: Teacher,
    Privileges.USER: User,
}
