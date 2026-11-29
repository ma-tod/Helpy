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

from beanie import PydanticObjectId

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student


def _mark_deleted(now: datetime) -> dict[str, Any]:
    return {"$set": {"deleted": True, "deleted_at": now}}


async def _delete_offers_and_partnerships(filter_: dict[str, Any], now: datetime) -> None:
    await Offer.find(filter_, Offer.deleted == False).update(_mark_deleted(now))
    await Partnership.find(filter_, Partnership.deleted == False).update(_mark_deleted(now))


async def _delete_requests(request_ids: list[PydanticObjectId], now: datetime) -> None:
    if not request_ids:
        return
    await Request.find({"_id": {"$in": request_ids}}).update(_mark_deleted(now))
    await _delete_offers_and_partnerships({"request.$id": {"$in": request_ids}}, now)


async def soft_delete_request(request: Request) -> None:
    now = utc_now()
    request.deleted = True
    request.deleted_at = now
    await _delete_requests([request.id], now)


async def soft_delete_student(student: Student) -> None:
    now = utc_now()
    student.deleted = True
    student.deleted_at = now
    await student.set({Student.deleted: True, Student.deleted_at: now})

    requests = await Request.find({"student.$id": student.id}, Request.deleted == False).to_list()
    await _delete_requests([r.id for r in requests], now)
    # Directly, not only via requests: partnerships of fully placed (already soft-deleted) requests or without any
    # request (direct/draft) aren't reached through the request cascade.
    await Partnership.find({"student.$id": student.id}, Partnership.deleted == False).update(_mark_deleted(now))


async def soft_delete_account(account: Account, students: list[Student]) -> None:
    """
    `students` are the account's own students the user chose to delete too - the rest stay
    (admins can still see them).
    """
    now = utc_now()
    account.deleted = True
    account.deleted_at = now
    await account.set({Account.deleted: True, Account.deleted_at: now})

    await _delete_offers_and_partnerships({"member.$id": account.id}, now)
    await PartnershipDraft.find({"member.$id": account.id}, PartnershipDraft.deleted == False).update(
        _mark_deleted(now)
    )
    for student in students:
        await soft_delete_student(student)
