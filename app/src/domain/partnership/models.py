from datetime import datetime

from beanie import Document, Link
from pydantic import BaseModel, Field, model_validator

from app.src.domain.account.models import Account, Member
from app.src.domain.common import link_id
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.offer.models import Offer
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject


class PartnershipSubject(BaseModel):
    subject: Link[Subject]
    hours: float = Field(gt=0)


class Partnership(Document):
    origin: PartnershipOrigin = Field(default=PartnershipOrigin.OFFER)
    request: Link[Request] | None = Field(default=None, description="only for partnerships from an accepted offer")
    offer: Link[Offer] | None = Field(default=None, description="only for partnerships from an accepted offer")
    student: Link[Student]
    member: Link[Member]
    subjects: list[PartnershipSubject] = Field(
        min_length=1,
    )
    status: PartnershipStatus = Field(default=PartnershipStatus.ACTIVE)
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account]
    ended_at: datetime | None = Field(default=None)
    ended_by: Link[Account] | None = Field(default=None)
    end_reason: str | None = Field(default=None, max_length=300)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    @model_validator(mode="after")
    def no_duplicate_subjects(self) -> "Partnership":
        subject_ids = [link_id(s.subject) for s in self.subjects]
        if len(subject_ids) != len(set(subject_ids)):
            raise ValueError("each subject can only appear once per partnership")
        return self

    def is_member(self, account: Account) -> bool:
        return link_id(self.member) == account.id

    def is_party(self, account: Account, student: Student) -> bool:
        """The tutoring member, or the owner of the student (e.g. the parent who registered them)."""
        return self.is_member(account) or student.is_owner(account)

    def can_be_viewed_by(self, account: Account, student: Student) -> bool:
        return account.isAdmin or self.is_party(account, student)
