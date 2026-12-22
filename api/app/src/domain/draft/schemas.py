from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.draft_status import DraftStatus
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.partnership.schemas import PartnershipSubjectIn, PartnershipSubjectOut
from app.src.domain.visibility import hidden_fields, restricted


class DraftCreate(BaseModel):
    student_name: str = Field(min_length=1, max_length=255)
    student_year: int
    student_gender: Gender
    student_email: EmailStr | None = None
    subjects: list[PartnershipSubjectIn] = Field(min_length=1)
    info: str = Field(default="", max_length=300)


class DraftUpdate(BaseModel):
    """Partial update of the member's own draft while it is still pending."""

    student_name: str | None = Field(default=None, min_length=1, max_length=255)
    student_year: int | None = None
    student_gender: Gender | None = None
    student_email: EmailStr | None = None
    subjects: list[PartnershipSubjectIn] | None = Field(default=None, min_length=1)
    info: str | None = Field(default=None, max_length=300)


class DraftAccept(BaseModel):
    student_id: PydanticObjectId | None = Field(
        default=None, description="an existing student to use; omitted = a new student is created from the draft"
    )
    # The admin's text for the member, mailed with the new partnership.
    member_message: str = Field(default="", max_length=2000)


class DraftOut(BaseModel):
    id: PydanticObjectId
    member_id: PydanticObjectId
    student_name: str
    student_year: int
    student_gender: Gender
    student_email: EmailStr | None
    subjects: list[PartnershipSubjectOut]
    info: str
    status: DraftStatus
    created_at: datetime
    responded_at: datetime | None
    # Admin ids are admin-only, like PartnershipOut.created_by.
    responded_by: PydanticObjectId | None = restricted(Privileges.ADMIN)
    partnership_id: PydanticObjectId | None

    @staticmethod
    def from_draft(draft: PartnershipDraft) -> "DraftOut":
        return DraftOut(
            id=draft.id,
            member_id=link_id(draft.member),
            student_name=draft.student_name,
            student_year=draft.student_year,
            student_gender=draft.student_gender,
            student_email=draft.student_email,
            subjects=[PartnershipSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in draft.subjects],
            info=draft.info,
            status=draft.status,
            created_at=draft.created_at,
            responded_at=draft.responded_at,
            responded_by=link_id(draft.responded_by) if draft.responded_by is not None else None,
            partnership_id=link_id(draft.partnership) if draft.partnership is not None else None,
        )

    @staticmethod
    def serialize(draft: PartnershipDraft, viewer: Account) -> dict:
        hidden = hidden_fields(DraftOut, viewer=viewer.privileges)
        return DraftOut.from_draft(draft).model_dump(mode="json", exclude=hidden)


class DraftListOut(BaseModel):
    drafts: list[DraftOut]
