from datetime import datetime

from beanie import Document, Link
from pydantic import EmailStr, Field

from app.src.domain.account.models import Account
from app.src.domain.data.gender import Gender


class Student(Document):
    name: str = Field(min_length=1, max_length=255)
    gender: Gender
    email: EmailStr | None = Field(default=None)
    account: Link[Account] | None = Field(default=None, description="linked account if the student has signed up themselves")
    admin_notes: str = Field(default="", max_length=300, description="only visible by the admins")
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account] = Field(description="the account that registered this student profile, e.g. an admin or teacher")
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)
