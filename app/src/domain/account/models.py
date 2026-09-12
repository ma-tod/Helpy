from datetime import datetime

from beanie import Document, Link
from pydantic import EmailStr, Field

from app.config import DEFAULT_ADMIN_CONFIG
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.services.auth.password import get_password_hash


class Account(Document):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    secret: str
    gender: Gender
    privileges: Privileges
    approval_status: ApprovalStatus = Field(
        default=ApprovalStatus.APPROVED, description="pending for outside/teacher signups awaiting admin approval"
    )
    public_bio: str = Field(max_length=300, description="visible for everyone")
    admin_notes: str = Field(max_length=300, description="only visible by the admins")
    admin_info: str = Field(max_length=300, description="only visible by the admins and the user itself")
    last_online: datetime = Field(default_factory=datetime.now)
    tos_agreed: bool = Field(default=False)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=datetime.now)

    @property
    def isAdmin(self) -> bool:
        return self.privileges == Privileges.ADMIN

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
    year: int
    subjects: list[Link[Subject]]
    price: float = Field(default=0.0)
    total_offers_count: int = Field(default=0)
    active_offers_count: int = Field(default=0)
    total_partnership_count: int = Field(default=0)
    active_partnership_count: int = Field(default=0)

class Teacher(Account):
    subjects: list[Link[Subject]]
    requests_posted: int = Field(default=0)

class User(Account):
    """
    Requests/partnerships a User account itself created (e.g. an outside account submitting
    on behalf of themselves or their child), as distinct from Student's counters below, which
    count requests/partnerships *about* a given student regardless of who submitted them.
    How these two relate when a self-requesting User is also the Student is a UI-layer decision,
    still to be made (see Student.total_request_count docs).
    """
    active_request_count: int = Field(default=0)
    active_partnership_count: int = Field(default=0)
    total_request_count: int = Field(default=0)
    total_partnership_count: int = Field(default=0)