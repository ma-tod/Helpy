from datetime import datetime

from beanie import Document
from pydantic import EmailStr, Field

from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges


class Account(Document):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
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
    deleted_at: datetime = Field(default_factory=datetime.now)
    created_at: datetime = Field(default_factory=datetime.now)

    class Settings:
        is_root = True

class Member(Account):
    year: int
    subjects: list[str]
    price: float = Field(default=0.0)
    total_offers_count: int = Field(default=0)
    total_partnerships_count: int = Field(default=0)
    active_partnerships_count: int = Field(default=0)
    active_offers: int = Field(default=0)

class Teacher(Account):
    subjects: list[str]
    requests_posted: int

class User(Account):
    active_request_count: int = Field(default=0)
    active_partnership_count: int = Field(default=0)
    total_request_count: int = Field(default=0)
    total_partnership_count: int = Field(default=0)