import re
from datetime import datetime
from typing import Any

from beanie import Document, Link
from pydantic import Field

from app.src.domain.account.models import Account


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
