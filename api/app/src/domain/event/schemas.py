from datetime import datetime
from typing import Any

from beanie import PydanticObjectId
from pydantic import BaseModel

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.event_type import EventType
from app.src.domain.event.models import Event


class EventOut(BaseModel):
    """
    `actor_id` is gated by the `show_event_actors` feature flag (admins always see it), so it's excluded in
    `serialize` instead of via `restricted(...)`. Fields the viewer may not see on the item itself (e.g. a request's
    `admin_notes`) are dropped from `data.changes`, and from `data` itself (e.g. an offer's `member_message`).
    """

    id: PydanticObjectId
    type: EventType
    at: datetime
    actor_id: PydanticObjectId | None
    data: dict[str, Any]

    @staticmethod
    def serialize(event: Event, viewer: Account, show_actors: bool, hidden_changes: set[str]) -> dict:
        data = {k: v for k, v in event.data.items() if k not in hidden_changes}
        if "changes" in data:
            data["changes"] = {k: v for k, v in data["changes"].items() if k not in hidden_changes}
        out = EventOut(
            id=event.id,
            type=event.type,
            at=event.at,
            actor_id=link_id(event.actor) if event.actor is not None else None,
            data=data,
        )
        exclude = set() if viewer.isAdmin or show_actors else {"actor_id"}
        return out.model_dump(mode="json", exclude=exclude)


class EventListOut(BaseModel):
    events: list[EventOut]
