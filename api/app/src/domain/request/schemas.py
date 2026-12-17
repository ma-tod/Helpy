from datetime import datetime
from typing import ClassVar

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.src.domain.common import link_id
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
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
    # Fields an explicit null resets (`successful` back to undecided); a null for any other field is ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"successful"})

    subjects: list[RequestedSubjectIn] | None = Field(default=None, min_length=1)
    public_info: str | None = Field(default=None, max_length=300)
    visibility_status: RequestVisibility | None = None
    admin_notes: str | None = Field(default=None, max_length=300)
    successful: bool | None = None


class RequestOut(BaseModel):
    id: PydanticObjectId
    student_id: PydanticObjectId
    subjects: list[RequestedSubjectOut]
    visibility_status: RequestVisibility = restricted(Privileges.ADMIN)
    public_info: str
    created_at: datetime
    created_by: PydanticObjectId = restricted(Privileges.ADMIN)
    closed: bool
    successful: bool | None
    admin_notes: str = restricted(Privileges.ADMIN)
    last_notified_at: datetime | None = restricted(Privileges.ADMIN)

    @staticmethod
    def serialize(request: Request, viewer_privileges: Privileges) -> dict:
        out = RequestOut(
            id=request.id,
            student_id=link_id(request.student),
            subjects=[RequestedSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in request.subjects],
            visibility_status=request.visibility_status,
            public_info=request.public_info,
            created_at=request.created_at,
            closed=request.closed,
            successful=request.successful,
            created_by=link_id(request.created_by),
            admin_notes=request.admin_notes,
            last_notified_at=request.last_notified_at,
        )
        return out.model_dump(mode="json", exclude=hidden_fields(RequestOut, viewer=viewer_privileges))

    @staticmethod
    def snapshot(request: Request) -> dict:
        return RequestOut.serialize(request, Privileges.ADMIN)


class RequestListOut(BaseModel):
    requests: list[RequestOut]
