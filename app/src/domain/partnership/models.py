from datetime import datetime

from beanie import Document, Link
from pydantic import BaseModel, Field, model_validator

from app.src.domain.account.models import Account, Member
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.offer.models import Offer
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject, subject_id


class PartnershipSubject(BaseModel):
    subject: Link[Subject]
    hours: float = Field(gt=0)


class Partnership(Document):
    request: Link[Request]
    offer: Link[Offer]
    student: Link[Student]
    member: Link[Member]
    subjects: list[PartnershipSubject] = Field(
        min_length=1,
        description="subjects covered by the partnership, set by the admin and independent of the "
        "request/offer subjects",
    )
    status: PartnershipStatus = Field(default=PartnershipStatus.ACTIVE)
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account] = Field(description="the admin who accepted the offer and created this partnership")
    ended_at: datetime | None = Field(default=None)
    ended_by: Link[Account] | None = Field(default=None)
    end_reason: str | None = Field(default=None, max_length=300)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    @model_validator(mode="after")
    def no_duplicate_subjects(self) -> "Partnership":
        subject_ids = [subject_id(s.subject) for s in self.subjects]
        if len(subject_ids) != len(set(subject_ids)):
            raise ValueError("each subject can only appear once per partnership")
        return self
