from typing import Any

from beanie import PydanticObjectId
from beanie.exceptions import RevisionIdWasChanged
from beanie.operators import Or
from fastapi import APIRouter, Depends, HTTPException
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
)

from app.src.domain.account.models import Account
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.event.schemas import EventListOut
from app.src.domain.request.models import Request
from app.src.domain.request.schemas import (
    RequestCreate,
    RequestListOut,
    RequestOut,
    RequestUpdate,
)
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.domain.visibility import hidden_fields
from app.src.services.auth.dependency import get_account
from app.src.services.deletion import soft_delete_request
from app.src.services.events import record_changes, record_event, record_seen_by_admin, timeline
from resources.strings import (
    NOT_ALLOWED_TO_DELETE_REQUEST,
    NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS,
    NOT_ALLOWED_TO_EDIT_REQUEST,
    NOT_ALLOWED_TO_VIEW_REQUEST,
    REQUEST_CHANGED_CONCURRENTLY,
    REQUEST_NOT_FOUND,
    STUDENT_NOT_FOUND,
)

router = APIRouter(prefix="/requests", tags=["requests"])


async def _get_visible_or_404(request_id: PydanticObjectId, account: Account) -> Request:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_VIEW_REQUEST)
    return request


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: {"model": RequestOut}})
async def create_request(payload: RequestCreate, account: Account = Depends(get_account)) -> dict[str, Any]:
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
    return RequestOut.serialize(inserted, account.privileges)


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestListOut}})
async def list_requests(account: Account = Depends(get_account)) -> dict[str, Any]:
    if account.isAdmin:
        requests = await Request.find(Request.deleted == False).to_list()
    else:
        requests = await Request.find(
            Request.deleted == False,
            Or({"created_by.$id": account.id}, Request.visibility_status == RequestVisibility.PUBLIC),
        ).to_list()

    results = [RequestOut.serialize(request, account.privileges) for request in requests]
    return {"requests": results}


@router.get(
    "/{request_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def get_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    if account.isAdmin:
        await record_seen_by_admin(EventType.REQUEST_SEEN_BY_ADMIN, request.id, account)
    return RequestOut.serialize(request, account.privileges)


@router.get(
    "/{request_id}/events",
    response_model=None,
    status_code=HTTP_200_OK,
    responses={HTTP_200_OK: {"model": EventListOut}},
)
async def get_request_events(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    hidden = hidden_fields(RequestOut, viewer=account.privileges)
    return await timeline(EventItemType.REQUEST, request.id, account, hidden)


@router.patch(
    "/{request_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def update_request(
    request_id: PydanticObjectId, payload: RequestUpdate, account: Account = Depends(get_account)
) -> dict[str, Any]:
    request = await Request.get(request_id)
    if request is None or request.deleted:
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

    before = RequestOut.snapshot(request)
    if "subjects" in provided:
        request.subjects = await Subject.resolve_subjects(payload.subjects)

    for field, value in provided.items():
        if field == "subjects":
            continue
        setattr(request, field, value)

    try:
        await request.save()
    except RevisionIdWasChanged as err:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_CHANGED_CONCURRENTLY) from err
    await record_changes(EventType.REQUEST_UPDATED, request.id, account, before, RequestOut.snapshot(request))
    return RequestOut.serialize(request, account.privileges)


@router.delete("/{request_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> None:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_DELETE_REQUEST)

    await soft_delete_request(request, actor=account)
