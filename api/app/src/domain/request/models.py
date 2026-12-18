from datetime import datetime

from beanie import Document, Link
from pydantic import Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.privileges import Privileges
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
    created_at: datetime = Field(default_factory=utc_now)
    created_by: Link[Account]
    closed: bool = Field(default=False)
    successful: bool | None = Field(default=None, description="whether the request was closed successfully")

    class Settings:
        # Optimistic locking: save() fails with RevisionIdWasChanged if the request was changed since it was loaded,
        # so two concurrent accepts can't hand out the same hours twice.
        use_revision = True

    def is_owner(self, account) -> bool:
        return link_id(self.created_by) == account.id

    def can_be_viewed_by(self, account: Account) -> bool:
        return (
            account.isAdmin
            or self.is_owner(account)
            or (
                account.privileges == Privileges.MEMBER
                and self.visibility_status == RequestVisibility.PUBLIC
                and self.is_open()
            )
        )

    def history_visible_to(self, account: Account) -> bool:
        return account.isAdmin or self.is_owner(account)

    def is_open(self) -> bool:
        return not self.deleted and not self.closed

    def remaining_after(self, taken: list) -> list[RequestedSubject]:
        """
        The requested subjects/hours still open once `taken` (anything with .subject/.hours, e.g. an accepted
        offer's subjects) is given away. Subjects with no hours left drop out.
        """
        taken_hours = {link_id(t.subject): t.hours for t in taken}
        remaining = []
        for requested in self.subjects:
            left = requested.hours - taken_hours.get(link_id(requested.subject), 0)
            if left > 0:
                remaining.append(RequestedSubject(subject=requested.subject, hours=left))
        return remaining
