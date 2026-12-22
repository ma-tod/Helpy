from typing import Any

from beanie import PydanticObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from starlette.status import HTTP_200_OK, HTTP_201_CREATED, HTTP_204_NO_CONTENT, HTTP_403_FORBIDDEN, HTTP_404_NOT_FOUND

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.student.schemas import StudentCreate, StudentListOut, StudentOut, StudentUpdate
from app.src.services.auth.dependency import get_account
from app.src.services.deletion import soft_delete_student
from app.src.services.notifications import notify_offers_deleted
from resources.strings import NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS, STUDENT_NOT_FOUND

router = APIRouter(prefix="/students", tags=["students"])

# Users (e.g. parents) and members (needing help themselves) are always linked to students they create;
# teachers/admins mostly create students for others and only get linked if they opt in via link_to_me.
_ALWAYS_LINKED = {Privileges.USER, Privileges.MEMBER}

_STUDENT_RESPONSE = {"model": StudentOut}


async def _get_visible_or_404(student_id: PydanticObjectId, account: Account) -> Student:
    student = await Student.get(student_id)
    # 404 rather than 403 for someone else's student - students are private, nobody else should learn they exist.
    if student is None or student.deleted or not student.can_be_viewed_by(account):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=STUDENT_NOT_FOUND)
    return student


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _STUDENT_RESPONSE})
async def create_student(payload: StudentCreate, account: Account = Depends(get_account)) -> dict[str, Any]:
    await FeatureFlags.require_allowed_year(payload.year)
    linked = account.privileges in _ALWAYS_LINKED or payload.link_to_me
    student = await Student(
        **payload.model_dump(exclude={"link_to_me"}),
        account=account if linked else None,
        created_by=account,
    ).insert()
    return StudentOut.serialize(student, account.privileges)


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": StudentListOut}})
async def list_students(linked: bool = False, account: Account = Depends(get_account)) -> dict[str, Any]:
    """`linked=true` narrows the result to students linked to the caller's own account (the "my students" overview)."""
    filters: list[Any] = [Student.deleted == False]
    if linked:
        filters.append({"account.$id": account.id})
    elif not account.isAdmin:
        filters.append({"created_by.$id": account.id})

    students = await Student.find(*filters).to_list()
    return {"students": [StudentOut.serialize(s, account.privileges) for s in students]}


@router.get("/{student_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _STUDENT_RESPONSE})
async def get_student(student_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    student = await _get_visible_or_404(student_id, account)
    return StudentOut.serialize(student, account.privileges)


@router.patch("/{student_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _STUDENT_RESPONSE})
async def update_student(
    student_id: PydanticObjectId, payload: StudentUpdate, account: Account = Depends(get_account)
) -> dict[str, Any]:
    student = await _get_visible_or_404(student_id, account)

    provided = {
        field: value
        for field, value in payload.model_dump(exclude_unset=True).items()
        if value is not None or field in StudentUpdate.NULLABLE_FIELDS
    }
    if not account.isAdmin and StudentUpdate.ADMIN_ONLY_FIELDS & provided.keys():
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_EDIT_ADMIN_FIELDS)
    await FeatureFlags.require_allowed_year(provided.get("year"), before=student.year)

    for field, value in provided.items():
        setattr(student, field, value)
    await student.save()
    return StudentOut.serialize(student, account.privileges)


@router.delete("/{student_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_student(
    student_id: PydanticObjectId, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> None:
    """Soft-deletes the student together with its requests, their offers and all of its partnerships."""
    student = await _get_visible_or_404(student_id, account)
    offers = await soft_delete_student(student, actor=account)
    await notify_offers_deleted(offers, background_tasks)
