from datetime import datetime

from beanie import Document, Link
from pydantic import BaseModel, Field

from app.src.domain.account.models import Account
from app.src.domain.data.gender import Gender
from app.src.domain.data.subjects import Subjects


class RequestedSubject(BaseModel):
    subject: Subjects
    hours: float = Field(gt=0)


class Request(Document):
    student_name: str = Field(min_length=1, max_length=255)
    student_gender: Gender
    student_email: str
    subjects: list[RequestedSubject]
    public_info: str = Field(max_length=300, description="visible for everyone")
    admin_notes: str = Field(max_length=300, description="only visible by the admins")
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)
    last_notified_at: datetime | None = Field(default=None, description="last time email support was notified")
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account]
    closed: bool = Field(default=False)
    successful: bool | None = Field(default=None, description="whether the request was closed successfully")
    offers_count: int = Field(default=0)
