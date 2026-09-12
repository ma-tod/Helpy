from datetime import datetime

from beanie import Document, Link
from pydantic import Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject


class Request(Document):
    student: Link[Student]
    subjects: list[RequestedSubject]
    visibility_status: RequestVisibility = Field(default=RequestVisibility.HIDDEN)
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

    def is_owner(self, account) -> bool:
        return link_id(self.created_by) == account.id

    def can_be_viewed_by(self, account: Account) -> bool:
        """User can view object, if the user is an admin, the owner of the request or the request is public"""
        return account.isAdmin or self.is_owner(account) or self.visibility_status == RequestVisibility.PUBLIC
