"""
Cascading soft deletes. Lives in a service rather than on the Documents because the cascade crosses
Student -> Request -> Offer/Partnership, and offer/partnership.models already import request.models

Cascades:
- Student deleted  -> its requests (and through them their offers/partnerships) and its partnerships
- Request deleted  -> its offers and partnerships
- Account deleted  -> offers/partnerships/drafts where it is the member, plus whichever of its students the
                     user chose to delete along with it (each cascading as above)
"""

from datetime import datetime
from typing import Any

from beanie import Document, PydanticObjectId

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.event_type import EventType
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.services.events import caused_by, record_event, record_events


def _mark_deleted(now: datetime) -> dict[str, Any]:
    return {"$set": {"deleted": True, "deleted_at": now}}


async def _delete_where(
    model: type[Document],
    event: EventType,
    filter_: dict[str, Any],
    now: datetime,
    actor: Account,
    cause: dict[str, Any],
) -> None:
    """Soft-deletes every not yet deleted `model` matching `filter_` and records `event` for each of them."""
    ids = [d.id for d in await model.find(filter_, {"deleted": False}).to_list()]
    if not ids:
        return
    await model.find({"_id": {"$in": ids}}).update(_mark_deleted(now))
    await record_events(event, ids, actor, cause)


async def _delete_offers_and_partnerships(
    filter_: dict[str, Any], now: datetime, actor: Account, cause: dict[str, Any]
) -> None:
    await _delete_where(Offer, EventType.OFFER_DELETED, filter_, now, actor, cause)
    await _delete_where(Partnership, EventType.PARTNERSHIP_DELETED, filter_, now, actor, cause)


async def _delete_requests(
    request_ids: list[PydanticObjectId], now: datetime, actor: Account, cause: dict[str, Any]
) -> None:
    if not request_ids:
        return
    await Request.find({"_id": {"$in": request_ids}}).update(_mark_deleted(now))
    await _delete_offers_and_partnerships({"request.$id": {"$in": request_ids}}, now, actor, cause)


async def soft_delete_request(request: Request, actor: Account) -> None:
    now = utc_now()
    request.deleted = True
    request.deleted_at = now
    await _delete_requests([request.id], now, actor, caused_by("request", request.id))
    await record_event(EventType.REQUEST_DELETED, request.id, actor)


async def soft_delete_student(student: Student, actor: Account, cause: dict[str, Any] | None = None) -> None:
    """`cause` defaults to the student; an account deletion passes itself instead."""
    cause = cause or caused_by("student", student.id)
    now = utc_now()
    student.deleted = True
    student.deleted_at = now
    await student.set({Student.deleted: True, Student.deleted_at: now})

    requests = await Request.find({"student.$id": student.id}, Request.deleted == False).to_list()
    await _delete_requests([r.id for r in requests], now, actor, cause)
    await record_events(EventType.REQUEST_DELETED, [r.id for r in requests], actor, cause)
    # Directly, not only via requests: partnerships of fully placed (already soft-deleted) requests or without any
    # request (direct/draft) aren't reached through the request cascade.
    await _delete_where(Partnership, EventType.PARTNERSHIP_DELETED, {"student.$id": student.id}, now, actor, cause)


async def soft_delete_account(account: Account, students: list[Student], actor: Account) -> None:
    """
    `students` are the account's own students the user chose to delete too - the rest stay
    (admins can still see them).
    """
    cause = caused_by("account", account.id)
    now = utc_now()
    account.deleted = True
    account.deleted_at = now
    await account.set({Account.deleted: True, Account.deleted_at: now})

    await _delete_offers_and_partnerships({"member.$id": account.id}, now, actor, cause)
    await _delete_where(PartnershipDraft, EventType.DRAFT_DELETED, {"member.$id": account.id}, now, actor, cause)
    for student in students:
        await soft_delete_student(student, actor, cause)
