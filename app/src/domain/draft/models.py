from datetime import datetime

from beanie import Document, Link
from pydantic import EmailStr, Field, model_validator

from app.src.domain.account.models import Account, Member
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.draft_status import DraftStatus
from app.src.domain.data.gender import Gender
from app.src.domain.partnership.models import Partnership, PartnershipSubject


class PartnershipDraft(Document):
    """
    A member reporting tutoring that already happens ("I'm tutoring ..."). An admin accepts it into a
    partnership (origin `draft`), using an existing student or creating one from the student_* fields.
    """

    member: Link[Member]
    student_name: str = Field(min_length=1, max_length=255)
    student_year: int
    student_gender: Gender
    student_email: EmailStr | None = Field(default=None)
    subjects: list[PartnershipSubject] = Field(min_length=1)
    info: str = Field(default="", max_length=300, description="free text from the member")
    status: DraftStatus = Field(default=DraftStatus.PENDING)
    created_at: datetime = Field(default_factory=utc_now)
    responded_at: datetime | None = Field(default=None)
    responded_by: Link[Account] | None = Field(default=None, description="the admin who accepted/declined it")
    partnership: Link[Partnership] | None = Field(default=None, description="set once accepted")
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    class Settings:
        name = "partnership_drafts"

    @model_validator(mode="after")
    def no_duplicate_subjects(self) -> "PartnershipDraft":
        subject_ids = [link_id(s.subject) for s in self.subjects]
        if len(subject_ids) != len(set(subject_ids)):
            raise ValueError("each subject can only appear once per draft")
        return self

    def is_member(self, account: Account) -> bool:
        return link_id(self.member) == account.id

    def can_be_viewed_by(self, account: Account) -> bool:
        return account.isAdmin or self.is_member(account)
