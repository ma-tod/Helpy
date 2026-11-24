from datetime import datetime
from typing import Any, TYPE_CHECKING

from beanie import Document, Link
from fastapi import HTTPException
from pydantic import Field, BaseModel
from starlette.status import HTTP_404_NOT_FOUND

from app.src.domain.account.models import Account
from resources.strings import SUBJECT_NOT_FOUND

if TYPE_CHECKING:
    from app.src.domain.request.schemas import RequestedSubjectIn


def subject_id(ref: "Link[Subject] | Subject") -> Any:
    """Comparable identifier for a subject reference, whether it's a lazy Link or an already-fetched Subject."""
    return ref.ref.id if isinstance(ref, Link) else ref.id


class Subject(Document):
    label: str = Field(min_length=1, max_length=100, description="human-facing display name, editable by admins")
    active: bool = Field(
        default=True,
        description="whether the subject can be selected for new requests/offers/partnerships; "
        "deactivating never deletes the document, so historical references keep working",
    )
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account]

    @staticmethod
    async def resolve_subjects(items: list["RequestedSubjectIn"]) -> list["RequestedSubject"]:
        resolved = []
        for item in items:
            subject = await Subject.get(item.subject_id)
            if subject is None or not subject.active:
                raise HTTPException(
                    status_code=HTTP_404_NOT_FOUND, detail=SUBJECT_NOT_FOUND.format(subject_id=item.subject_id)
                )
            resolved.append(RequestedSubject(subject=subject, hours=item.hours))
        return resolved

class RequestedSubject(BaseModel):
    subject: Link[Subject]
    hours: float = Field(gt=0)