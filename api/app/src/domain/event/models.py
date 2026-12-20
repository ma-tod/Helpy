from datetime import datetime
from typing import Any

from beanie import Document, Link, PydanticObjectId
from pydantic import Field
from pymongo import ASCENDING, IndexModel

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.privileges import Privileges


class Event(Document):
    """
    One entry in an item's timeline. Feature flags only decide what non-admins are shown.

    The item is referenced by type + ObjectId rather than a Link[T]: a Link points into one collection, but events
    belong to items of several collections.
    """

    item_type: EventItemType
    item_id: PydanticObjectId
    type: EventType
    actor: Link[Account] | None = Field(default=None, description="none = the system, e.g. a side effect of an accept")
    at: datetime = Field(default_factory=utc_now)
    data: dict[str, Any] = Field(
        default_factory=dict,
        description='e.g. {"changes": {field: {"before": ..., "after": ...}}, "caused_by": {"item_type", "item_id"}}',
    )

    class Settings:
        name = "events"
        indexes = [IndexModel([("item_type", ASCENDING), ("item_id", ASCENDING), ("at", ASCENDING)])]

    def can_be_viewed_by(self, account: Account, visibility: dict[EventType, list[Privileges]]) -> bool:
        """Admins see every event; others (who can view the item) only the types the feature flags allow them."""
        return account.isAdmin or account.privileges in visibility.get(self.type, [])

    def only_changed(self, fields: set[str]) -> bool:
        """Whether the event is about changes, and only to the given fields."""
        changes = self.data.get("changes")
        return bool(changes) and changes.keys() <= fields
