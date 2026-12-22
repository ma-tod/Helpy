from datetime import datetime
from typing import ClassVar

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.src.domain.common import link_id
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.domain.student.models import Student
from app.src.domain.visibility import hidden_fields, restricted


class StudentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    gender: Gender
    year: int
    email: EmailStr | None = None
    link_to_me: bool = Field(
        default=False,
        description="only honored for teachers/admins - users and members are always linked to students they create",
    )


class StudentUpdate(BaseModel):
    """Partial update payload. ADMIN_ONLY_FIELDS are rejected from non-admin callers by the router."""

    ADMIN_ONLY_FIELDS: ClassVar[frozenset[str]] = frozenset({"admin_notes"})
    # Fields an explicit null resets (no email); a null for any other field is ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"email"})

    name: str | None = Field(default=None, min_length=1, max_length=255)
    gender: Gender | None = None
    year: int | None = None
    email: EmailStr | None = Field(default=None)
    admin_notes: str | None = Field(default=None, max_length=300)


class StudentOut(BaseModel):
    id: PydanticObjectId
    name: str
    gender: Gender
    year: int
    email: EmailStr | None
    account_id: PydanticObjectId | None
    admin_notes: str = restricted(Privileges.ADMIN)
    created_at: datetime
    created_by: PydanticObjectId

    @staticmethod
    def serialize(student: Student, viewer_privileges: Privileges) -> dict:
        out = StudentOut(
            id=student.id,
            name=student.name,
            gender=student.gender,
            year=student.year,
            email=student.email,
            account_id=link_id(student.account) if student.account is not None else None,
            admin_notes=student.admin_notes,
            created_at=student.created_at,
            created_by=link_id(student.created_by),
        )
        return out.model_dump(mode="json", exclude=hidden_fields(StudentOut, viewer=viewer_privileges))


class StudentListOut(BaseModel):
    students: list[StudentOut]
