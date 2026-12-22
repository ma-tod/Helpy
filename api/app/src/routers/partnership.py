from typing import Any

from beanie import PydanticObjectId
from beanie.operators import Or
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
)

from app.src.domain.account.models import Account
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.event.schemas import EventListOut
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.partnership.schemas import (
    PartnershipCreate,
    PartnershipEnd,
    PartnershipListOut,
    PartnershipOut,
    PartnershipSubjectOut,
    PartnershipUpdate,
)
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.visibility import hidden_fields
from app.src.services.auth.dependency import get_account, get_admin_acc
from app.src.services.events import record_changes, record_event, timeline
from app.src.services.notifications import notify_partnership_created
from resources.strings import (
    MEMBER_NOT_FOUND,
    PARTNERSHIP_NOT_ACTIVE,
    PARTNERSHIP_NOT_FOUND,
    STUDENT_NOT_FOUND,
)

router = APIRouter(prefix="/partnerships", tags=["partnerships"])

_PARTNERSHIP_RESPONSE = {"model": PartnershipOut}


async def _accounts_by_id(ids: set) -> dict:
    accounts = await Account.find({"_id": {"$in": list(ids)}}, with_children=True).to_list()
    return {a.id: a for a in accounts}


async def _serialize_many(partnerships: list[Partnership], viewer: Account) -> list[dict]:
    """Serializes partnerships with their student, student owner and member, loaded in batches."""
    students = {
        s.id: s
        for s in await Student.find({"_id": {"$in": list({link_id(p.student) for p in partnerships})}}).to_list()
    }
    accounts = await _accounts_by_id(
        {link_id(p.member) for p in partnerships} | {link_id(s.created_by) for s in students.values()}
    )
    contacts_visible = (await FeatureFlags.get_or_create()).visible_contacts
    result = []
    for p in partnerships:
        student = students[link_id(p.student)]
        result.append(
            PartnershipOut.serialize(
                p,
                student=student,
                student_owner=accounts[link_id(student.created_by)],
                member=accounts[link_id(p.member)],
                viewer=viewer,
                contacts_visible=contacts_visible,
            )
        )
    return result


async def _serialize(partnership: Partnership, viewer: Account) -> dict:
    return (await _serialize_many([partnership], viewer))[0]


async def _get_visible_or_404(partnership_id: PydanticObjectId, account: Account) -> Partnership:
    partnership = await Partnership.get(partnership_id)
    student = await Student.get(link_id(partnership.student)) if partnership and not partnership.deleted else None
    if partnership is None or student is None or not partnership.can_be_viewed_by(account, student):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=PARTNERSHIP_NOT_FOUND)
    return partnership


def _subjects_snapshot(partnership: Partnership) -> dict:
    return {
        "subjects": [
            PartnershipSubjectOut(subject_id=link_id(s.subject), hours=s.hours).model_dump(mode="json")
            for s in partnership.subjects
        ]
    }


def _require_active(partnership: Partnership) -> None:
    if partnership.status != PartnershipStatus.ACTIVE:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=PARTNERSHIP_NOT_ACTIVE)


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": PartnershipListOut}})
async def list_partnerships(
    status: PartnershipStatus | None = None,
    student_id: PydanticObjectId | None = None,
    member_id: PydanticObjectId | None = None,
    account: Account = Depends(get_account),
) -> dict[str, Any]:
    filters: list[Any] = [Partnership.deleted == False]
    if status is not None:
        filters.append(Partnership.status == status)
    if student_id is not None:
        filters.append({"student.$id": student_id})
    if member_id is not None:
        filters.append({"member.$id": member_id})
    if not account.isAdmin:
        own_students = await Student.find({"created_by.$id": account.id}, Student.deleted == False).to_list()
        filters.append(Or({"member.$id": account.id}, {"student.$id": {"$in": [s.id for s in own_students]}}))

    partnerships = await Partnership.find(*filters).to_list()
    return {"partnerships": await _serialize_many(partnerships, account)}


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _PARTNERSHIP_RESPONSE})
async def create_partnership(
    payload: PartnershipCreate, background_tasks: BackgroundTasks, admin: Account = Depends(get_admin_acc)
) -> dict[str, Any]:
    """Direct creation by an admin, without request/offer."""
    student = await Student.get(payload.student_id)
    if student is None or student.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=STUDENT_NOT_FOUND)

    member = await Account.get(payload.member_id, with_children=True)
    if (
        member is None
        or member.deleted
        or member.privileges != Privileges.MEMBER
        or member.approval_status != ApprovalStatus.APPROVED
    ):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=MEMBER_NOT_FOUND)

    partnership = await Partnership(
        origin=PartnershipOrigin.DIRECT,
        student=student,
        member=member,
        subjects=await PartnershipSubject.resolve(payload.subjects),
        lesson_minutes=(await FeatureFlags.get_or_create()).lesson_minutes,
        created_by=admin,
    ).insert()
    created_data = {"origin": partnership.origin}
    if payload.member_message:
        created_data["member_message"] = payload.member_message
    await record_event(EventType.PARTNERSHIP_CREATED, partnership.id, admin, created_data)
    await notify_partnership_created(partnership, background_tasks, payload.member_message)
    return await _serialize(partnership, admin)


@router.get(
    "/{partnership_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _PARTNERSHIP_RESPONSE}
)
async def get_partnership(partnership_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    partnership = await _get_visible_or_404(partnership_id, account)
    return await _serialize(partnership, account)


@router.get(
    "/{partnership_id}/events",
    response_model=None,
    status_code=HTTP_200_OK,
    responses={HTTP_200_OK: {"model": EventListOut}},
)
async def get_partnership_events(
    partnership_id: PydanticObjectId, account: Account = Depends(get_account)
) -> dict[str, Any]:
    partnership = await _get_visible_or_404(partnership_id, account)
    hidden = hidden_fields(PartnershipOut, viewer=account.privileges)
    # The admin's text for the tutor in `partnership.created` (direct creation) - not for the student's side.
    if not account.isAdmin and not partnership.is_member(account):
        hidden.add("member_message")
    return await timeline(EventItemType.PARTNERSHIP, partnership.id, account, hidden)


@router.patch(
    "/{partnership_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _PARTNERSHIP_RESPONSE}
)
async def update_partnership(
    partnership_id: PydanticObjectId, payload: PartnershipUpdate, admin: Account = Depends(get_admin_acc)
) -> dict[str, Any]:
    partnership = await _get_visible_or_404(partnership_id, admin)
    if payload.subjects is not None:
        _require_active(partnership)

    subjects_before = _subjects_snapshot(partnership)
    notes_before = {"admin_notes": partnership.admin_notes}
    if payload.subjects is not None:
        partnership.subjects = await PartnershipSubject.resolve(payload.subjects)
    if payload.admin_notes is not None:
        partnership.admin_notes = payload.admin_notes
    await partnership.save()
    await record_changes(
        EventType.PARTNERSHIP_SUBJECTS_CHANGED, partnership.id, admin, subjects_before, _subjects_snapshot(partnership)
    )
    # An event of its own, so the parties never learn about it.
    await record_changes(
        EventType.PARTNERSHIP_NOTES_CHANGED,
        partnership.id,
        admin,
        notes_before,
        {"admin_notes": partnership.admin_notes},
    )
    return await _serialize(partnership, admin)


@router.post(
    "/{partnership_id}/end",
    response_model=None,
    status_code=HTTP_200_OK,
    responses={HTTP_200_OK: _PARTNERSHIP_RESPONSE},
)
async def end_partnership(
    partnership_id: PydanticObjectId, payload: PartnershipEnd, account: Account = Depends(get_account)
) -> dict[str, Any]:
    """
    Ends the partnership for good - by an admin, the member or the student's owner.
    """
    partnership = await _get_visible_or_404(partnership_id, account)
    _require_active(partnership)

    partnership.status = PartnershipStatus.ENDED
    partnership.ended_at = utc_now()
    partnership.ended_by = account
    partnership.end_reason = payload.end_reason
    await partnership.save()
    await record_event(EventType.PARTNERSHIP_ENDED, partnership.id, account, {"end_reason": payload.end_reason})
    return await _serialize(partnership, account)


@router.delete("/{partnership_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_partnership(partnership_id: PydanticObjectId, admin: Account = Depends(get_admin_acc)) -> None:
    """Soft delete, e.g. for entries made by mistake."""
    partnership = await _get_visible_or_404(partnership_id, admin)
    partnership.deleted = True
    partnership.deleted_at = utc_now()
    await partnership.save()
    await record_event(EventType.PARTNERSHIP_DELETED, partnership.id, admin)
