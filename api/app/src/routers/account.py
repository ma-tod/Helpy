from typing import Any

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo.errors import DuplicateKeyError
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_204_NO_CONTENT,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_422_UNPROCESSABLE_CONTENT,
)

from app.src.domain.account.models import ACCOUNT_CLASSES, Account
from app.src.domain.account.schemas import (
    AccountAdminUpdate,
    AccountCreate,
    AccountListOut,
    AccountOut,
    AccountRegister,
    AccountSelfUpdate,
    PasswordChange,
)
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.services.auth.dependency import get_account, get_account_without_tos_check, get_admin_acc
from app.src.services.auth.password import get_password_hash, verify_password
from app.src.services.deletion import soft_delete_account
from resources.strings import (
    ACCOUNT_NOT_FOUND,
    APPROVAL_ALREADY_DECIDED,
    CANNOT_DELETE_LAST_ADMIN,
    EMAIL_ALREADY_REGISTERED,
    FIELD_NOT_APPLICABLE,
    NOT_ALLOWED_TO_DELETE_ACCOUNT,
    REGISTRATION_NOT_ALLOWED,
    STUDENT_NOT_FOUND,
    WRONG_PASSWORD,
)

router = APIRouter(prefix="/accounts", tags=["accounts"])

_ACCOUNT_RESPONSE = {"model": AccountOut}


async def _get_or_404(account_id: PydanticObjectId, viewer: Account) -> Account:
    account = await Account.get(account_id, with_children=True)
    # Deleted accounts are invisible to non-admins, same as missing ones.
    if account is None or (account.deleted and not viewer.isAdmin):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ACCOUNT_NOT_FOUND)
    return account


async def _registration_status(payload: AccountRegister) -> ApprovalStatus:
    """Approval status a self-registration starts with, or 403 if this account type can't sign up right now."""
    flags = await FeatureFlags.get_or_create()
    match payload.privileges:
        case Privileges.MEMBER:
            return ApprovalStatus.PENDING
        case Privileges.TEACHER:
            if not flags.allow_teacher_accounts:
                raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=REGISTRATION_NOT_ALLOWED)
            return ApprovalStatus.PENDING
        case Privileges.USER:
            # School-domain users are approved right away; anyone else is an outside account.
            if flags.is_auto_approved_email(payload.email):
                return ApprovalStatus.APPROVED
            if not flags.allow_outside_accounts:
                raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=REGISTRATION_NOT_ALLOWED)
            return ApprovalStatus.PENDING


async def _insert_new_account(
    payload: AccountCreate | AccountRegister, approval_status: ApprovalStatus, tos_agreed: bool
) -> Account:
    if await Account.find_one(Account.email == payload.email, with_children=True) is not None:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=EMAIL_ALREADY_REGISTERED)

    data = payload.model_dump(exclude={"password", "subjects", "tos_agreed"})
    if "subjects" in type(payload).model_fields:
        data["subjects"] = [await Subject.get_active_or_404(sid) for sid in payload.subjects]

    account = ACCOUNT_CLASSES[payload.privileges](
        **data,
        secret=get_password_hash(payload.password),
        admin_notes="",
        admin_info="",
        approval_status=approval_status,
        tos_agreed=tos_agreed,
    )
    try:
        return await account.insert()
    except DuplicateKeyError as err:
        # Lost a race against a concurrent signup with the same email - the unique index caught it.
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=EMAIL_ALREADY_REGISTERED) from err


async def _apply_update(account: Account, payload: AccountSelfUpdate) -> None:
    provided = payload.model_dump(exclude_unset=True, exclude_none=True)

    # year/price/subjects only exist on some account types (e.g. a User has none of them).
    not_applicable = provided.keys() - type(account).model_fields.keys()
    if not_applicable:
        raise HTTPException(
            status_code=HTTP_422_UNPROCESSABLE_CONTENT,
            detail=FIELD_NOT_APPLICABLE.format(fields=", ".join(sorted(not_applicable)), privileges=account.privileges),
        )

    if "subjects" in provided:
        provided["subjects"] = [await Subject.get_active_or_404(sid) for sid in payload.subjects]

    for field, value in provided.items():
        setattr(account, field, value)
    await account.save()


@router.post(
    "/register", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _ACCOUNT_RESPONSE}
)
async def register(payload: AccountRegister) -> dict[str, Any]:
    """Public self-signup. Members/teachers/outside users start as pending until an admin approves them."""
    approval_status = await _registration_status(payload)
    account = await _insert_new_account(payload, approval_status, tos_agreed=True)
    return AccountOut.serialize(account, viewer=account)


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _ACCOUNT_RESPONSE})
async def create_account(payload: AccountCreate, admin: Account = Depends(get_admin_acc)) -> dict[str, Any]:
    account = await _insert_new_account(payload, ApprovalStatus.APPROVED, tos_agreed=False)
    return AccountOut.serialize(account, viewer=admin)


@router.get("/me", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def get_me(account: Account = Depends(get_account_without_tos_check)) -> dict[str, Any]:
    # Reachable without accepted ToS, so the UI can see tos_agreed=false and show the agreement dialog.
    return AccountOut.serialize(account, viewer=account)


@router.post("/me/tos", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def accept_tos(account: Account = Depends(get_account_without_tos_check)) -> dict[str, Any]:
    if not account.tos_agreed:
        account.tos_agreed = True
        await account.set({Account.tos_agreed: True})
    return AccountOut.serialize(account, viewer=account)


@router.patch("/me", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def update_me(payload: AccountSelfUpdate, account: Account = Depends(get_account)) -> dict[str, Any]:
    await _apply_update(account, payload)
    return AccountOut.serialize(account, viewer=account)


@router.post("/me/password", status_code=HTTP_204_NO_CONTENT)
async def change_password(payload: PasswordChange, account: Account = Depends(get_account)) -> None:
    if not verify_password(payload.old_password, account.secret):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=WRONG_PASSWORD)
    await account.set({Account.secret: get_password_hash(payload.new_password)})


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": AccountListOut}})
async def list_accounts(
    approval_status: ApprovalStatus | None = None,
    privileges: Privileges | None = None,
    admin: Account = Depends(get_admin_acc),
) -> dict[str, Any]:
    filters = [Account.deleted == False]
    if approval_status is not None:
        filters.append(Account.approval_status == approval_status)
    if privileges is not None:
        filters.append(Account.privileges == privileges)

    accounts = await Account.find(*filters, with_children=True).to_list()
    return {"accounts": [AccountOut.serialize(account, viewer=admin) for account in accounts]}


@router.get("/{account_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def get_account_by_id(account_id: PydanticObjectId, viewer: Account = Depends(get_account)) -> dict[str, Any]:
    if not viewer.isAdmin and viewer.id != account_id:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ACCOUNT_NOT_FOUND)
    account = await _get_or_404(account_id, viewer)
    return AccountOut.serialize(account, viewer=viewer)


@router.patch("/{account_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def update_account(
    account_id: PydanticObjectId, payload: AccountAdminUpdate, admin: Account = Depends(get_admin_acc)
) -> dict[str, Any]:
    account = await _get_or_404(account_id, admin)
    # Approval is a one-time decision: once approved/rejected it's final. To revoke access, delete the account.
    if payload.approval_status is not None and account.approval_status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=APPROVAL_ALREADY_DECIDED)
    await _apply_update(account, payload)
    return AccountOut.serialize(account, viewer=admin)


@router.delete("/{account_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_account(
    account_id: PydanticObjectId,
    delete_students: list[PydanticObjectId] = Query(
        default=[], description="students of this account (created by it) to delete along with it, chosen in the UI"
    ),
    viewer: Account = Depends(get_account),
) -> None:
    """
    Soft-deletes the account together with the offers/partnerships it holds as a member, plus the chosen students
    (each with their requests/offers/partnerships). Students not listed stay.
    """
    account = await _get_or_404(account_id, viewer)
    if not viewer.isAdmin and not account.is_self(viewer):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_DELETE_ACCOUNT)
    if account.deleted:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ACCOUNT_NOT_FOUND)
    if await account.is_last_admin():
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=CANNOT_DELETE_LAST_ADMIN)

    # Validate every chosen student before deleting anything, so a bad id doesn't leave a half-done deletion.
    students = []
    for student_id in set(delete_students):
        student = await Student.get(student_id)
        if student is None or student.deleted or not student.is_owner(account):
            raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=STUDENT_NOT_FOUND)
        students.append(student)

    await soft_delete_account(account, students, actor=viewer)
