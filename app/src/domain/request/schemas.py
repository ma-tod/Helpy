from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.src.domain.common import link_id
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.visibility import restricted, hidden_fields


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
    Partial update payload. `subjects`/`public_info` may be set by the
    owner or an admin; `visibility_status`/`admin_notes`/`successful` (see ADMIN_ONLY_FIELDS)
    are rejected from non-admin callers by the router.
    """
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
    offers_count: int = restricted(Privileges.ADMIN)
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
            offers_count=request.offers_count,
            admin_notes=request.admin_notes,
            last_notified_at=request.last_notified_at,
        )
        return out.model_dump(mode="json", exclude=hidden_fields(RequestOut, viewer=viewer_privileges))
