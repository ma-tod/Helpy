from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.src.domain.common import link_id
from app.src.domain.subject.models import Subject


class SubjectCreate(BaseModel):
    label: str = Field(min_length=1, max_length=100)


class SubjectUpdate(BaseModel):
    """Partial update payload. Admin-only - enforced by the router via get_admin_acc."""

    label: str | None = Field(default=None, min_length=1, max_length=100)
    active: bool | None = None


class SubjectOut(BaseModel):
    id: PydanticObjectId
    label: str
    active: bool
    created_at: datetime
    created_by: PydanticObjectId

    @staticmethod
    def from_subject(subject: Subject) -> "SubjectOut":
        return SubjectOut(
            id=subject.id,
            label=subject.label,
            active=subject.active,
            created_at=subject.created_at,
            created_by=link_id(subject.created_by),
        )
