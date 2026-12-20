from typing import Any

from beanie import PydanticObjectId

from app.src.domain.account.models import Account
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.event.models import Event
from app.src.domain.event.schemas import EventOut
from app.src.domain.settings.models import FeatureFlags


def caused_by(item_type: EventItemType | str, item_id: PydanticObjectId) -> dict[str, Any]:
    return {"caused_by": {"item_type": str(item_type), "item_id": str(item_id)}}


def diff(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """Fields that differ between two JSON snapshots (same `*Out` schema), as {field: {"before", "after"}}."""
    return {
        key: {"before": before.get(key), "after": after.get(key)}
        for key in before.keys() | after.keys()
        if before.get(key) != after.get(key)
    }


async def record_event(
    type: EventType, item_id: PydanticObjectId, actor: Account | None, data: dict[str, Any] | None = None
) -> Event:
    return await Event(item_type=type.item_type, item_id=item_id, type=type, actor=actor, data=data or {}).insert()


async def record_events(
    type: EventType, item_ids: list[PydanticObjectId], actor: Account | None, data: dict[str, Any] | None = None
) -> None:
    """The same event for many items at once, e.g. everything a cascading delete took with it."""
    if not item_ids:
        return
    await Event.insert_many(
        [Event(item_type=type.item_type, item_id=i, type=type, actor=actor, data=data or {}) for i in item_ids]
    )


async def record_changes(
    type: EventType,
    item_id: PydanticObjectId,
    actor: Account | None,
    before: dict[str, Any],
    after: dict[str, Any],
    extra: dict[str, Any] | None = None,
) -> None:
    """Records `type` with the changed fields, or nothing if nothing changed."""
    changes = diff(before, after)
    if changes:
        await record_event(type, item_id, actor, {"changes": changes, **(extra or {})})


async def record_seen_by_admin(type: EventType, item_id: PydanticObjectId, admin: Account) -> None:
    seen = await Event.find_one(Event.type == type, Event.item_id == item_id, {"actor.$id": admin.id})
    if seen is None:
        await record_event(type, item_id, admin)


async def timeline(
    item_type: EventItemType, item_id: PydanticObjectId, viewer: Account, hidden_changes: set[str] | None = None
) -> dict[str, Any]:
    """
    The item's events the viewer may see, oldest first. The caller has already checked that the viewer can see the
    item; `hidden_changes` are the item's fields hidden from the viewer (see EventOut). An event that only changed such
    fields is left out altogether.
    """
    flags = await FeatureFlags.get_or_create()
    hidden = hidden_changes or set()
    events = (
        await Event.find(Event.item_type == item_type, Event.item_id == item_id).sort(+Event.at, +Event.id).to_list()
    )
    return {
        "events": [
            EventOut.serialize(e, viewer, flags.show_event_actors, hidden)
            for e in events
            if e.can_be_viewed_by(viewer, flags.event_visibility) and not e.only_changed(hidden)
        ]
    }
