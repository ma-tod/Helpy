import re
from datetime import datetime
from typing import Any

from beanie import Document, Link
from pydantic import Field, model_validator

from app.src.domain.account.models import Account


def _slugify(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")


def subject_id(ref: "Link[Subject] | Subject") -> Any:
    """Comparable identifier for a subject reference, whether it's a lazy Link or an already-fetched Subject."""
    return ref.ref.id if isinstance(ref, Link) else ref.id


class Subject(Document):
    key: str = Field(default="", description="immutable, system-generated identifier derived from the label; never edited directly")
    label: str = Field(min_length=1, max_length=100, description="human-facing display name, editable by admins")
    active: bool = Field(
        default=True,
        description="whether the subject can be selected for new requests/offers/partnerships; "
        "deactivating never deletes the document, so historical references keep working",
    )
    created_at: datetime = Field(default_factory=datetime.now)
    created_by: Link[Account]

    @model_validator(mode="after")
    def set_key(self) -> "Subject":
        if not self.key:
            self.key = _slugify(self.label)
        return self
