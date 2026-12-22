from typing import Any

from beanie import PydanticObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from starlette.status import HTTP_200_OK, HTTP_201_CREATED, HTTP_403_FORBIDDEN, HTTP_404_NOT_FOUND, HTTP_409_CONFLICT

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.draft_status import DraftStatus
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.privileges import Privileges
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.draft.schemas import DraftAccept, DraftCreate, DraftListOut, DraftOut, DraftUpdate
from app.src.domain.event.schemas import EventListOut
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.services.auth.dependency import get_account, get_admin_acc
from app.src.services.events import caused_by, record_changes, record_event, timeline
from app.src.services.notifications import notify_partnership_created
from resources.strings import (
    DRAFT_NOT_FOUND,
    DRAFT_STATUS_CONFLICT,
    NOT_YOUR_DRAFT,
    ONLY_MEMBERS_CAN_DRAFT,
    STUDENT_NOT_FOUND,
)

router = APIRouter(prefix="/partnership-drafts", tags=["partnership drafts"])

_DRAFT_RESPONSE = {"model": DraftOut}


async def _get_visible_or_404(draft_id: PydanticObjectId, account: Account) -> PartnershipDraft:
    draft = await PartnershipDraft.get(draft_id)
    if draft is None or draft.deleted or not draft.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=DRAFT_NOT_FOUND)
    return draft


def _require_pending(draft: PartnershipDraft) -> None:
    if draft.status != DraftStatus.PENDING:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=DRAFT_STATUS_CONFLICT.format(status=draft.status))


def _require_own(draft: PartnershipDraft, account: Account) -> None:
    if not draft.is_member(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_YOUR_DRAFT)


def _respond(draft: PartnershipDraft, status: DraftStatus, admin: Account | None = None) -> None:
    draft.status = status
    draft.responded_at = utc_now()
    draft.responded_by = admin


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _DRAFT_RESPONSE})
async def create_draft(payload: DraftCreate, account: Account = Depends(get_account)) -> dict[str, Any]:
    """A member reports tutoring they already give; an admin turns it into a partnership."""
    if account.privileges != Privileges.MEMBER:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=ONLY_MEMBERS_CAN_DRAFT)
    await FeatureFlags.require_allowed_year(payload.student_year)

    draft = await PartnershipDraft(
        **payload.model_dump(exclude={"subjects"}),
        member=account,
        subjects=await PartnershipSubject.resolve(payload.subjects),
    ).insert()
    await record_event(EventType.DRAFT_CREATED, draft.id, account)
    return DraftOut.serialize(draft, account)


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": DraftListOut}})
async def list_drafts(status: DraftStatus | None = None, account: Account = Depends(get_account)) -> dict[str, Any]:
    """Admins see every draft, members their own."""
    filters: list[Any] = [PartnershipDraft.deleted == False]
    if status is not None:
        filters.append(PartnershipDraft.status == status)
    if not account.isAdmin:
        filters.append({"member.$id": account.id})

    drafts = await PartnershipDraft.find(*filters).to_list()
    return {"drafts": [DraftOut.serialize(d, account) for d in drafts]}


@router.get("/{draft_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _DRAFT_RESPONSE})
async def get_draft(draft_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    return DraftOut.serialize(await _get_visible_or_404(draft_id, account), account)


@router.get(
    "/{draft_id}/events", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": EventListOut}}
)
async def get_draft_events(draft_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    draft = await _get_visible_or_404(draft_id, account)
    return await timeline(EventItemType.DRAFT, draft.id, account)


@router.patch("/{draft_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _DRAFT_RESPONSE})
async def update_draft(
    draft_id: PydanticObjectId, payload: DraftUpdate, account: Account = Depends(get_account)
) -> dict[str, Any]:
    draft = await _get_visible_or_404(draft_id, account)
    _require_own(draft, account)
    _require_pending(draft)

    before = DraftOut.from_draft(draft).model_dump(mode="json")
    provided = payload.model_dump(exclude_unset=True, exclude_none=True)
    await FeatureFlags.require_allowed_year(provided.get("student_year"), before=draft.student_year)
    if "subjects" in provided:
        draft.subjects = await PartnershipSubject.resolve(payload.subjects)
    for field in provided.keys() - {"subjects"}:
        setattr(draft, field, provided[field])
    await draft.save()
    after = DraftOut.from_draft(draft).model_dump(mode="json")
    await record_changes(EventType.DRAFT_UPDATED, draft.id, account, before, after)
    return DraftOut.serialize(draft, account)


@router.post(
    "/{draft_id}/withdraw", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _DRAFT_RESPONSE}
)
async def withdraw_draft(draft_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    draft = await _get_visible_or_404(draft_id, account)
    _require_own(draft, account)
    _require_pending(draft)

    _respond(draft, DraftStatus.WITHDRAWN)
    await draft.save()
    await record_event(EventType.DRAFT_WITHDRAWN, draft.id, account)
    return DraftOut.serialize(draft, account)


@router.post(
    "/{draft_id}/decline", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _DRAFT_RESPONSE}
)
async def decline_draft(draft_id: PydanticObjectId, admin: Account = Depends(get_admin_acc)) -> dict[str, Any]:
    draft = await _get_visible_or_404(draft_id, admin)
    _require_pending(draft)

    _respond(draft, DraftStatus.DECLINED, admin)
    await draft.save()
    await record_event(EventType.DRAFT_DECLINED, draft.id, admin)
    return DraftOut.serialize(draft, admin)


@router.post(
    "/{draft_id}/accept", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _DRAFT_RESPONSE}
)
async def accept_draft(
    draft_id: PydanticObjectId,
    payload: DraftAccept,
    background_tasks: BackgroundTasks,
    admin: Account = Depends(get_admin_acc),
) -> dict[str, Any]:
    """
    Creates a partnership (origin `draft`) between the member and the student: the given existing student, or a
    new one created from the draft's student data (created by the admin, not linked to any account).
    """
    draft = await _get_visible_or_404(draft_id, admin)
    _require_pending(draft)

    if payload.student_id is not None:
        student = await Student.get(payload.student_id)
        if student is None or student.deleted:
            raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=STUDENT_NOT_FOUND)
    else:
        student = await Student(
            name=draft.student_name,
            gender=draft.student_gender,
            year=draft.student_year,
            email=draft.student_email,
            created_by=admin,
        ).insert()

    partnership = await Partnership(
        origin=PartnershipOrigin.DRAFT,
        student=student,
        member=draft.member,
        subjects=draft.subjects,
        lesson_minutes=(await FeatureFlags.get_or_create()).lesson_minutes,
        created_by=admin,
    ).insert()

    _respond(draft, DraftStatus.ACCEPTED, admin)
    draft.partnership = partnership
    await draft.save()
    accepted_data = {"partnership_id": str(partnership.id)}
    if payload.member_message:
        accepted_data["member_message"] = payload.member_message
    await record_event(EventType.DRAFT_ACCEPTED, draft.id, admin, accepted_data)
    # The partnership doesn't link back to its draft - the event does.
    await record_event(
        EventType.PARTNERSHIP_CREATED,
        partnership.id,
        admin,
        {"origin": partnership.origin, **caused_by(EventItemType.DRAFT, draft.id)},
    )
    await notify_partnership_created(partnership, background_tasks, payload.member_message)
    return DraftOut.serialize(draft, admin)
