from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.partnership.models import Partnership
from app.src.domain.student.models import Student
from app.src.domain.visibility import hidden_fields, restricted


class PartnershipSubjectIn(BaseModel):
    subject_id: PydanticObjectId
    hours: float = Field(gt=0)


class PartnershipSubjectOut(BaseModel):
    subject_id: PydanticObjectId
    hours: float


class PartnershipCreate(BaseModel):
    """Direct creation by an admin, without request/offer. The student has to exist (POST /students first)."""

    student_id: PydanticObjectId
    member_id: PydanticObjectId
    subjects: list[PartnershipSubjectIn] = Field(min_length=1)
    member_message: str = Field(default="", max_length=2000)


class PartnershipUpdate(BaseModel):
    """Admin-only. `subjects` only while the partnership is active, `admin_notes` also once it ended."""

    subjects: list[PartnershipSubjectIn] | None = Field(default=None, min_length=1)
    admin_notes: str | None = Field(default=None, max_length=300)


class PartnershipEnd(BaseModel):
    end_reason: str = Field(min_length=1, max_length=300)


class PartnershipStudentOut(BaseModel):
    id: PydanticObjectId
    name: str
    year: int
    email: EmailStr | None


class PartnershipAccountOut(BaseModel):
    id: PydanticObjectId
    name: str
    email: EmailStr


class PartnershipOut(BaseModel):
    """
    Contact data is gated by the `visible_contacts` feature flag rather than by privilege tier, so it's excluded
    in `serialize` instead of via `restricted(...)`: the student's name and the member's email are always visible
    to the parties, the student's and the student owner's email only with the flag on (admins always see them).
    """

    id: PydanticObjectId
    origin: PartnershipOrigin
    request_id: PydanticObjectId | None
    offer_id: PydanticObjectId | None
    student: PartnershipStudentOut
    student_owner: PartnershipAccountOut
    member: PartnershipAccountOut
    subjects: list[PartnershipSubjectOut]
    price: float | None
    lesson_minutes: int
    status: PartnershipStatus
    created_at: datetime
    # Admin-only: would reveal which admin acted (account ids are guessable).
    created_by: PydanticObjectId | None = restricted(Privileges.ADMIN, default=None)
    ended_at: datetime | None
    ended_by: PydanticObjectId | None = restricted(Privileges.ADMIN, default=None)
    end_reason: str | None
    admin_notes: str = restricted(Privileges.ADMIN)

    @staticmethod
    def serialize(
        partnership: Partnership,
        student: Student,
        student_owner: Account,
        member: Account,
        viewer: Account,
        contacts_visible: bool,
    ) -> dict:
        out = PartnershipOut(
            id=partnership.id,
            origin=partnership.origin,
            request_id=link_id(partnership.request) if partnership.request is not None else None,
            offer_id=link_id(partnership.offer) if partnership.offer is not None else None,
            student=PartnershipStudentOut(id=student.id, name=student.name, year=student.year, email=student.email),
            student_owner=PartnershipAccountOut(
                id=student_owner.id, name=student_owner.name, email=student_owner.email
            ),
            member=PartnershipAccountOut(id=member.id, name=member.name, email=member.email),
            subjects=[
                PartnershipSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in partnership.subjects
            ],
            price=partnership.price,
            lesson_minutes=partnership.lesson_minutes,
            status=partnership.status,
            created_at=partnership.created_at,
            created_by=link_id(partnership.created_by),
            ended_at=partnership.ended_at,
            ended_by=link_id(partnership.ended_by) if partnership.ended_by is not None else None,
            end_reason=partnership.end_reason,
            admin_notes=partnership.admin_notes,
        )
        exclude: dict = {name: True for name in hidden_fields(PartnershipOut, viewer=viewer.privileges)}
        if not (viewer.isAdmin or contacts_visible):
            exclude |= {"student": {"email"}, "student_owner": {"email"}}
        return out.model_dump(mode="json", exclude=exclude or None)


class PartnershipListOut(BaseModel):
    partnerships: list[PartnershipOut]
