from typing import Any

from beanie import PydanticObjectId
from beanie.exceptions import RevisionIdWasChanged
from beanie.operators import And, Or
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
)

from app.src.domain.account.models import Account
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.event.schemas import EventListOut
from app.src.domain.request.models import Request
from app.src.domain.request.schemas import (
    RequestClose,
    RequestCreate,
    RequestListOut,
    RequestOut,
    RequestUpdate,
)
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.domain.visibility import hidden_fields
from app.src.services.auth.dependency import get_account, get_admin_acc
from app.src.services.deletion import soft_delete_request
from app.src.services.events import record_changes, record_event, record_seen_by_admin, timeline
from app.src.services.notifications import (
    notify_offers_deleted,
    notify_request_created,
    notify_request_published,
    notify_request_reminded,
)
from app.src.services.offer import close_request
from resources.strings import (
    NOT_ALLOWED_TO_DELETE_REQUEST,
    NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS,
    NOT_ALLOWED_TO_EDIT_REQUEST,
    REQUEST_CHANGED_CONCURRENTLY,
    REQUEST_NOT_FOUND,
    REQUEST_NOT_OPEN,
    REQUEST_NOT_PUBLIC,
    STUDENT_NOT_FOUND,
)

router = APIRouter(prefix="/requests", tags=["requests"])


async def _anonymize_names() -> bool:
    return (await FeatureFlags.get_or_create()).anonymize_student_names


async def _serialize(request: Request, account: Account) -> dict[str, Any]:
    student = await Student.get(link_id(request.student))
    return RequestOut.serialize(request, account, student, await _anonymize_names())


async def _get_visible_or_404(request_id: PydanticObjectId, account: Account) -> Request:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    return request


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: {"model": RequestOut}})
async def create_request(
    payload: RequestCreate, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> dict[str, Any]:
    student = await Student.get(payload.student_id)
    # Same 404 for someone else's student as for a missing one - students are private to their creator.
    if student is None or student.deleted or not student.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=STUDENT_NOT_FOUND)

    subjects = await Subject.resolve_subjects(payload.subjects)

    request = Request(
        student=student,
        subjects=subjects,
        public_info=payload.public_info,
        admin_notes="",
        created_by=account,
    )
    inserted = await request.insert()
    await record_event(EventType.REQUEST_CREATED, inserted.id, account)
    await notify_request_created(inserted, account, background_tasks)
    return RequestOut.serialize(inserted, account, student, await _anonymize_names())


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestListOut}})
async def list_requests(own: bool = False, account: Account = Depends(get_account)) -> dict[str, Any]:
    """
    Admins see every request, others their own plus the public ones that are still open. `own=true` narrows the
    result to the requests the caller created.
    """
    filters: list[Any] = [Request.deleted == False]
    if own:
        filters.append({"created_by.$id": account.id})
    elif account.privileges == Privileges.MEMBER:
        filters.append(
            Or(
                {"created_by.$id": account.id},
                And(Request.visibility_status == RequestVisibility.PUBLIC, Request.closed == False),
            )
        )
    elif not account.isAdmin:
        # Parents/teachers only see their own (see Request.can_be_viewed_by).
        filters.append({"created_by.$id": account.id})

    requests = await Request.find(*filters).to_list()
    student_ids = list({link_id(request.student) for request in requests})
    students = {s.id: s for s in await Student.find({"_id": {"$in": student_ids}}).to_list()}
    anonymize = await _anonymize_names()
    results = [RequestOut.serialize(r, account, students[link_id(r.student)], anonymize) for r in requests]
    return {"requests": results}


@router.get(
    "/{request_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def get_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    if account.isAdmin:
        await record_seen_by_admin(EventType.REQUEST_SEEN_BY_ADMIN, request.id, account)
    return await _serialize(request, account)


@router.get(
    "/{request_id}/events",
    response_model=None,
    status_code=HTTP_200_OK,
    responses={HTTP_200_OK: {"model": EventListOut}},
)
async def get_request_events(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    if not request.history_visible_to(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    hidden = hidden_fields(RequestOut, viewer=account.privileges, is_self=request.is_owner(account))
    return await timeline(EventItemType.REQUEST, request.id, account, hidden)


@router.patch(
    "/{request_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def update_request(
    request_id: PydanticObjectId,
    payload: RequestUpdate,
    background_tasks: BackgroundTasks,
    account: Account = Depends(get_account),
) -> dict[str, Any]:
    request = await Request.get(request_id)
    if request is None or request.deleted or not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_EDIT_REQUEST)

    # An explicit null means "leave as is" (it would otherwise be stored and break loading the document), except for
    # the fields that may really be reset to null.
    provided = {
        field: value
        for field, value in payload.model_dump(exclude_unset=True).items()
        if value is not None or field in RequestUpdate.NULLABLE_FIELDS
    }

    if not account.isAdmin and RequestUpdate.ADMIN_ONLY_FIELDS & provided.keys():
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS)

    if request.closed and provided.keys() - RequestUpdate.EDITABLE_WHEN_CLOSED:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_NOT_OPEN)

    before = RequestOut.snapshot(request)
    was_public = request.visibility_status == RequestVisibility.PUBLIC
    if "subjects" in provided:
        request.subjects = await Subject.resolve_subjects(payload.subjects)

    for field, value in provided.items():
        if field == "subjects":
            continue
        setattr(request, field, value)

    # The tutors hear about a request once, when it is first published.
    first_published = (
        not was_public and request.visibility_status == RequestVisibility.PUBLIC and request.last_notified_at is None
    )
    if first_published:
        request.last_notified_at = utc_now()
    try:
        await request.save()
    except RevisionIdWasChanged as err:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_CHANGED_CONCURRENTLY) from err
    await record_changes(EventType.REQUEST_UPDATED, request.id, account, before, RequestOut.snapshot(request))
    if first_published:
        await notify_request_published(request, background_tasks)
    return await _serialize(request, account)


@router.post(
    "/{request_id}/close", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def close(
    request_id: PydanticObjectId,
    payload: RequestClose,
    background_tasks: BackgroundTasks,
    admin: Account = Depends(get_admin_acc),
) -> dict[str, Any]:
    """Closes the request by hand, for good. Offers still in play are declined, partnerships go on."""
    request = await _get_visible_or_404(request_id, admin)
    if request.closed:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_NOT_OPEN)
    try:
        await close_request(request, payload.successful, admin, background_tasks)
    except RevisionIdWasChanged as err:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_CHANGED_CONCURRENTLY) from err
    return await _serialize(request, admin)


@router.post(
    "/{request_id}/remind", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def remind(
    request_id: PydanticObjectId, background_tasks: BackgroundTasks, admin: Account = Depends(get_admin_acc)
) -> dict[str, Any]:
    """Reminds the tutors about this request now (those it suits, without an offer in play on it). Doesn't count
    towards `reminder_max_count`, and works with automatic reminders switched off too."""
    request = await _get_visible_or_404(request_id, admin)
    if request.closed:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_NOT_OPEN)
    if request.visibility_status != RequestVisibility.PUBLIC:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_NOT_PUBLIC)
    recipients = await notify_request_reminded(request, background_tasks)
    request.last_notified_at = utc_now()
    await Request.find_one(Request.id == request.id).update({"$set": {"last_notified_at": request.last_notified_at}})
    await record_event(EventType.REQUEST_REMINDED, request.id, admin, {"recipients": recipients})
    return await _serialize(request, admin)


@router.delete("/{request_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_request(
    request_id: PydanticObjectId, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> None:
    request = await Request.get(request_id)
    if request is None or request.deleted or not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_DELETE_REQUEST)

    offers = await soft_delete_request(request, actor=account)
    await notify_offers_deleted(offers, background_tasks)
