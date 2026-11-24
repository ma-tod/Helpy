from datetime import datetime
from typing import Any

from beanie import PydanticObjectId
from beanie.operators import Or
from fastapi import APIRouter, Depends, HTTPException
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
)

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.request.schemas import (
    RequestCreate,
    RequestListOut,
    RequestOut,
    RequestUpdate,
)
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.services.auth.dependency import get_account
from resources.strings import (
    NOT_ALLOWED_TO_CREATE_REQUESTS,
    NOT_ALLOWED_TO_DELETE_REQUEST,
    NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS,
    NOT_ALLOWED_TO_EDIT_REQUEST,
    NOT_ALLOWED_TO_VIEW_REQUEST,
    REQUEST_NOT_FOUND,
    STUDENT_NOT_FOUND,
)

router = APIRouter(prefix="/requests", tags=["requests"])

# Privileges allowed to post a new request; Members respond to requests via Offers instead.
_CAN_CREATE = {Privileges.ADMIN, Privileges.TEACHER, Privileges.USER}


async def _get_visible_or_404(request_id: PydanticObjectId, account: Account) -> Request:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_VIEW_REQUEST)
    return request


@router.post(
    "/create", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: {"model": RequestOut}}
)
async def create_request(payload: RequestCreate, account: Account = Depends(get_account)) -> dict[str, Any]:
    if account.privileges not in _CAN_CREATE:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_CREATE_REQUESTS)

    student = await Student.get(payload.student_id)
    if student is None:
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
    return RequestOut.serialize(inserted, account.privileges)


@router.get(
    "/get/all", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestListOut}}
)
async def list_requests(account: Account = Depends(get_account)) -> dict[str, Any]:
    if account.isAdmin:
        requests = await Request.find(Request.deleted == False).to_list()
    else:
        requests = await Request.find(
            Request.deleted == False,
            Or({"created_by.$id": account.id}, Request.visibility_status == RequestVisibility.PUBLIC),
        ).to_list()

    results = [RequestOut.serialize(request, account.privileges) for request in requests]
    return {
        "requests": results
    }


@router.get(
    "/{request_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": RequestOut}}
)
async def get_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    return RequestOut.serialize(request, account.privileges)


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

    provided = payload.model_dump(exclude_unset=True)

    if not account.isAdmin and RequestUpdate.ADMIN_ONLY_FIELDS & provided.keys():
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS)

    if "subjects" in provided:
        request.subjects = await Subject.resolve_subjects(payload.subjects)

    for field, value in provided.items():
        if field == "subjects": continue
        setattr(request, field, value)

    await request.save()
    return RequestOut.serialize(request, account.privileges)


@router.delete("/{request_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> None:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_DELETE_REQUEST)

    request.deleted = True
    request.deleted_at = datetime.now()
    await request.save()