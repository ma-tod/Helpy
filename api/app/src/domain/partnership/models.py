from datetime import datetime
from typing import TYPE_CHECKING

from beanie import Document, Link
from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator
from starlette.status import HTTP_422_UNPROCESSABLE_CONTENT

from app.src.domain.account.models import Account, Member
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.offer.models import Offer
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from resources.strings import DUPLICATE_PARTNERSHIP_SUBJECT

if TYPE_CHECKING:
    from app.src.domain.partnership.schemas import PartnershipSubjectIn


class PartnershipSubject(BaseModel):
    subject: Link[Subject]
    hours: float = Field(gt=0)

    @staticmethod
    async def resolve(items: list["PartnershipSubjectIn"]) -> list["PartnershipSubject"]:
        """subject_id/hours input -> PartnershipSubjects. 422 on duplicates, 404 on missing/inactive subjects."""
        if len({i.subject_id for i in items}) != len(items):
            raise HTTPException(status_code=HTTP_422_UNPROCESSABLE_CONTENT, detail=DUPLICATE_PARTNERSHIP_SUBJECT)
        return [PartnershipSubject(subject=await Subject.get_active_or_404(i.subject_id), hours=i.hours) for i in items]


class Partnership(Document):
    origin: PartnershipOrigin = Field(default=PartnershipOrigin.OFFER)
    request: Link[Request] | None = Field(default=None, description="only for partnerships from an accepted offer")
    offer: Link[Offer] | None = Field(default=None, description="only for partnerships from an accepted offer")
    student: Link[Student]
    member: Link[Member]
    subjects: list[PartnershipSubject] = Field(
        min_length=1,
    )
    price: float | None = Field(
        default=None,
        ge=0,
        description="price per hour agreed in the accepted offer, fixed from then on; "
        "none for direct/draft partnerships",
    )
    lesson_minutes: int = Field(default=45)
    status: PartnershipStatus = Field(default=PartnershipStatus.ACTIVE)
    created_at: datetime = Field(default_factory=utc_now)
    created_by: Link[Account]
    ended_at: datetime | None = Field(default=None)
    ended_by: Link[Account] | None = Field(default=None)
    end_reason: str | None = Field(default=None, max_length=300)
    admin_notes: str = Field(default="", max_length=300)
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
