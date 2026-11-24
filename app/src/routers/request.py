from datetime import datetime
from typing import Any

from beanie import PydanticObjectId
from beanie.operators import Or
from fastapi import APIRouter, Depends, HTTPException
from starlette.status import HTTP_403_FORBIDDEN, HTTP_404_NOT_FOUND

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.request.schemas import (
    RequestCreate,
    RequestOut,
    RequestUpdate,
)
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.services.auth.dependency import get_account

router = APIRouter(prefix="/requests", tags=["requests"])

# Privileges allowed to post a new request; Members respond to requests via Offers instead.
_CAN_CREATE = {Privileges.ADMIN, Privileges.TEACHER, Privileges.USER}


async def _get_visible_or_404(request_id: PydanticObjectId, account: Account) -> Request:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="request not found")
    if not request.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="not allowed to view this request")
    return request


@router.post("/create", response_model=None, responses={201: {"model": RequestOut}})
async def create_request(payload: RequestCreate, account: Account = Depends(get_account)) -> dict[str, Any]:
    if account.privileges not in _CAN_CREATE:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="not allowed to create requests")

    student = await Student.get(payload.student_id)
    if student is None:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="student not found")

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


@router.get("/get/all", responses={200: {"model": RequestOut}})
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


@router.get("/{request_id}", response_model=None, responses={200: {"model": RequestOut}})
async def get_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    request = await _get_visible_or_404(request_id, account)
    return RequestOut.serialize(request, account.privileges)


@router.patch("/{request_id}", response_model=None, responses={200: {"model": RequestOut}})
async def update_request(
    request_id: PydanticObjectId, payload: RequestUpdate, account: Account = Depends(get_account)
) -> dict[str, Any]:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="request not found")

    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="not allowed to edit this request")

    provided = payload.model_dump(exclude_unset=True)

    if not account.isAdmin and RequestUpdate.ADMIN_ONLY_FIELDS & provided.keys():
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="not allowed to edit admin-only fields")

    if "subjects" in provided:
        request.subjects = await Subject.resolve_subjects(payload.subjects)

    for field, value in provided.items():
        if field == "subjects": continue
        setattr(request, field, value)

    await request.save()
    return RequestOut.serialize(request, account.privileges)


@router.delete("/{request_id}", status_code=204)
async def delete_request(request_id: PydanticObjectId, account: Account = Depends(get_account)) -> None:
    request = await Request.get(request_id)
    if request is None or request.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="request not found")
    if not account.isAdmin and not request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="not allowed to delete this request")

    request.deleted = True
    request.deleted_at = datetime.now()
    await request.save()