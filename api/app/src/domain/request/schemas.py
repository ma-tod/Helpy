from datetime import datetime
from typing import ClassVar

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.visibility import hidden_fields, restricted


class RequestedSubjectIn(BaseModel):
    subject_id: PydanticObjectId
    hours: float = Field(gt=0)


class RequestedSubjectOut(BaseModel):
    subject_id: PydanticObjectId
    hours: float


class RequestCreate(BaseModel):
    student_id: PydanticObjectId
    subjects: list[RequestedSubjectIn] = Field(min_length=1)
    public_info: str = Field(default="", max_length=300)


class RequestUpdate(BaseModel):
    """
    Partial update payload. `subjects`/`public_info` may be set by the owner or an admin;
    ADMIN_ONLY_FIELDS (visibility_status/admin_notes/successful) are rejected from non-admin
    callers by the router. Lives here rather than on Request itself - it's a property of which
    *update* fields are gated, not of the document as a whole (most of Request's other fields,
    e.g. deleted/created_at, aren't settable via this payload at all).
    """

    ADMIN_ONLY_FIELDS: ClassVar[frozenset[str]] = frozenset({"visibility_status", "admin_notes", "successful"})
    # What may still change once the request is closed.
    EDITABLE_WHEN_CLOSED: ClassVar[frozenset[str]] = frozenset({"admin_notes"})
    # Fields an explicit null resets (`successful` back to undecided); a null for any other field is ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"successful"})

    subjects: list[RequestedSubjectIn] | None = Field(default=None, min_length=1)
    public_info: str | None = Field(default=None, max_length=300)
    visibility_status: RequestVisibility | None = None
    admin_notes: str | None = Field(default=None, max_length=300)
    successful: bool | None = None


class RequestClose(BaseModel):
    successful: bool = Field()


class RequestOut(BaseModel):
    id: PydanticObjectId
    # Owner and admins only: it would let members tell which requests are for the same child.
    student_id: PydanticObjectId = restricted(Privileges.ADMIN, self_visible=True)
    # Tutors only with `anonymize_student_names` off (see serialize); always for the owner and admins.
    student_name: str
    # What tutors need to see whether a request suits them, without telling who it is.
    student_year: int
    student_gender: Gender
    subjects: list[RequestedSubjectOut]
    visibility_status: RequestVisibility = restricted(Privileges.ADMIN)
    public_info: str
    created_at: datetime
    created_by: PydanticObjectId = restricted(Privileges.ADMIN)
    is_own: bool = Field(description="whether the viewer created the request - non-admins don't see `created_by`")
    closed: bool
    successful: bool | None
    admin_notes: str = restricted(Privileges.ADMIN)
    last_notified_at: datetime | None = restricted(Privileges.ADMIN)
    reminder_count: int = restricted(Privileges.ADMIN)

    # The student's, not the request's - left out of the request's history.
    STUDENT_FIELDS: ClassVar[frozenset[str]] = frozenset({"student_name", "student_year", "student_gender"})

    @staticmethod
    def _build(request: Request, is_own: bool, student: Student | None) -> "RequestOut":
        student_fields = (
            {}
            if student is None
            else {"student_name": student.name, "student_year": student.year, "student_gender": student.gender}
        )
        # Without the student (for snapshots) the model is built unvalidated, those fields are then excluded.
        build = RequestOut if student is not None else RequestOut.model_construct
        return build(
            id=request.id,
            student_id=link_id(request.student),
            **student_fields,
            subjects=[RequestedSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in request.subjects],
            visibility_status=request.visibility_status,
            public_info=request.public_info,
            created_at=request.created_at,
            closed=request.closed,
            successful=request.successful,
            created_by=link_id(request.created_by),
            is_own=is_own,
            admin_notes=request.admin_notes,
            last_notified_at=request.last_notified_at,
            reminder_count=request.reminder_count,
        )

    @staticmethod
    def serialize(request: Request, viewer: Account, student: Student, anonymize_names: bool) -> dict:
        """`anonymize_names` is the `anonymize_student_names` flag: then only the owner and admins see the name."""
        is_own = request.is_owner(viewer)
        out = RequestOut._build(request, is_own=is_own, student=student)
        hidden = hidden_fields(RequestOut, viewer=viewer.privileges, is_self=is_own)
        if anonymize_names and not (is_own or viewer.isAdmin):
            hidden.add("student_name")
        return out.model_dump(mode="json", exclude=hidden)

    @staticmethod
    def snapshot(request: Request) -> dict:
        out = RequestOut._build(request, is_own=False, student=None)
        return out.model_dump(mode="json", exclude={"is_own", *RequestOut.STUDENT_FIELDS})


class RequestListOut(BaseModel):
    requests: list[RequestOut]
