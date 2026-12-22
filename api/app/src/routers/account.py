from typing import Any

from beanie import PydanticObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from pymongo.errors import DuplicateKeyError
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_202_ACCEPTED,
    HTTP_204_NO_CONTENT,
    HTTP_400_BAD_REQUEST,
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
    EmailIn,
    PasswordChange,
    PasswordResetIn,
    TokenIn,
    VerificationOut,
)
from app.src.domain.common import link_id
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.token_purpose import TokenPurpose
from app.src.domain.legal.models import LegalTexts
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.domain.token.models import AccountToken
from app.src.services.account import (
    answer_repeated_registration,
    confirm_email,
    notify_approved,
    reset_password,
    send_password_reset,
    send_verification,
)
from app.src.services.auth.dependency import get_account, get_account_without_tos_check, get_admin_acc
from app.src.services.auth.password import get_password_hash, verify_password
from app.src.services.deletion import soft_delete_account
from app.src.services.notifications import notify_offers_deleted
from app.src.services.rate_limit import MAIL_LIMIT, TOKEN_LIMIT, limiter
from resources.strings import (
    ACCOUNT_NOT_FOUND,
    APPROVAL_ALREADY_DECIDED,
    CANNOT_DELETE_LAST_ADMIN,
    EMAIL_ALREADY_REGISTERED,
    FIELD_NOT_APPLICABLE,
    INVALID_TOKEN,
    NOT_ALLOWED_TO_DELETE_ACCOUNT,
    REGISTRATION_NOT_ALLOWED,
    STUDENT_NOT_FOUND,
    WRONG_PASSWORD,
)

router = APIRouter(prefix="/accounts", tags=["accounts"])

_ACCOUNT_RESPONSE = {"model": AccountOut}


async def _out(account: Account, viewer: Account) -> dict[str, Any]:
    return AccountOut.serialize(account, viewer=viewer, terms_version=await LegalTexts.current_terms_version())


async def _get_or_404(account_id: PydanticObjectId, viewer: Account) -> Account:
    account = await Account.get(account_id, with_children=True)
    # Deleted accounts are invisible to non-admins, same as missing ones.
    if account is None or (account.deleted and not viewer.isAdmin):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ACCOUNT_NOT_FOUND)
    return account


async def _check_registration_allowed(payload: AccountRegister) -> None:
    flags = await FeatureFlags.get_or_create()
    match payload.privileges:
        case Privileges.TEACHER if not flags.allow_teacher_accounts:
            raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=REGISTRATION_NOT_ALLOWED)
        # Users with a school address may always sign up; anyone else is an outside account.
        case Privileges.USER if not (flags.is_auto_approved_email(payload.email) or flags.allow_outside_accounts):
            raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=REGISTRATION_NOT_ALLOWED)


async def _build_account(
    payload: AccountCreate | AccountRegister,
    approval_status: ApprovalStatus,
    tos_version: int | None,
    email_verified: bool,
) -> Account:
    await FeatureFlags.require_allowed_year(getattr(payload, "year", None))
    data = payload.model_dump(exclude={"password", "subjects", "tos_agreed"})
    if "subjects" in type(payload).model_fields:
        data["subjects"] = [await Subject.get_active_or_404(sid) for sid in payload.subjects]

    return ACCOUNT_CLASSES[payload.privileges](
        **data,
        secret=get_password_hash(payload.password),
        admin_notes="",
        admin_info="",
        approval_status=approval_status,
        tos_version=tos_version,
        email_verified=email_verified,
    )


async def _apply_update(account: Account, payload: AccountSelfUpdate) -> None:
    fields = type(account).model_fields
    provided = {
        field: value
        for field, value in payload.model_dump(exclude_unset=True).items()
        # A null year only means something for tutors; for the others it is ignored like every other null.
        if value is not None or (field in AccountSelfUpdate.NULLABLE_FIELDS and field in fields)
    }

    # year/price/subjects only exist on some account types (e.g. a User has none of them).
    not_applicable = provided.keys() - fields.keys()
    if not_applicable:
        raise HTTPException(
            status_code=HTTP_422_UNPROCESSABLE_CONTENT,
            detail=FIELD_NOT_APPLICABLE.format(fields=", ".join(sorted(not_applicable)), privileges=account.privileges),
        )

    if "year" in provided:
        await FeatureFlags.require_allowed_year(provided["year"], before=getattr(account, "year", None))
    if "subjects" in provided:
        provided["subjects"] = [await Subject.get_active_or_404(sid) for sid in payload.subjects]

    for field, value in provided.items():
        setattr(account, field, value)
    await account.save()


@router.post("/register", status_code=HTTP_202_ACCEPTED, response_class=Response)
@limiter.limit(MAIL_LIMIT)
async def register(request: Request, payload: AccountRegister, background_tasks: BackgroundTasks) -> Response:
    """
    Public self-signup. Answers the same whether the address is taken or not, so nobody can find out which addresses
    have an account - the mail tells the holder (a confirmation link, or that they have an account already).
    Every new account starts pending with an unconfirmed address: confirming it approves users with a school address,
    everyone else waits for an admin.
    """
    await _check_registration_allowed(payload)
    account = await _build_account(
        payload, ApprovalStatus.PENDING, await LegalTexts.current_terms_version(), email_verified=False
    )
    existing = await Account.find_one(Account.email == payload.email, with_children=True)
    if existing is not None:
        await answer_repeated_registration(existing, background_tasks)
        return Response(status_code=HTTP_202_ACCEPTED)
    try:
        await account.insert()
    except DuplicateKeyError:
        # Lost a race against a concurrent signup with the same email, which sends its own mail.
        return Response(status_code=HTTP_202_ACCEPTED)
    await send_verification(account, background_tasks)
    return Response(status_code=HTTP_202_ACCEPTED)


@router.post("/verify", response_model=VerificationOut, status_code=HTTP_200_OK)
@limiter.limit(TOKEN_LIMIT)
async def verify_email(request: Request, payload: TokenIn) -> VerificationOut:
    """Confirms the address with the token from the mailed link. Opening the link again later still succeeds."""
    token = await AccountToken.find_by_token(payload.token, TokenPurpose.VERIFY_EMAIL)
    account = await Account.get(link_id(token.account), with_children=True) if token is not None else None
    if account is None or account.deleted:
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail=INVALID_TOKEN)
    if not account.email_verified:
        if not await token.use():
            raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail=INVALID_TOKEN)
        await confirm_email(account)
    return VerificationOut(approved=account.approval_status == ApprovalStatus.APPROVED)


@router.post("/verify/resend", status_code=HTTP_202_ACCEPTED, response_class=Response)
@limiter.limit(MAIL_LIMIT)
async def resend_verification(request: Request, payload: EmailIn, background_tasks: BackgroundTasks) -> Response:
    """Sends a new confirmation link. Answers the same whether the address has an account or not."""
    account = await Account.find_one(Account.email == payload.email, with_children=True)
    if account is not None:
        await send_verification(account, background_tasks)
    return Response(status_code=HTTP_202_ACCEPTED)


@router.post("/password-reset", status_code=HTTP_202_ACCEPTED, response_class=Response)
@limiter.limit(MAIL_LIMIT)
async def request_password_reset(request: Request, payload: EmailIn, background_tasks: BackgroundTasks) -> Response:
    account = await Account.find_one(Account.email == payload.email, with_children=True)
    if account is not None:
        await send_password_reset(account, background_tasks)
    return Response(status_code=HTTP_202_ACCEPTED)


@router.post("/password-reset/confirm", status_code=HTTP_204_NO_CONTENT)
@limiter.limit(TOKEN_LIMIT)
async def confirm_password_reset(request: Request, payload: PasswordResetIn) -> None:
    token = await AccountToken.find_by_token(payload.token, TokenPurpose.RESET_PASSWORD)
    account = await Account.get(link_id(token.account), with_children=True) if token is not None else None
    if account is None or account.deleted or not await token.use():
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail=INVALID_TOKEN)
    await reset_password(account, payload.password)


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _ACCOUNT_RESPONSE})
async def create_account(payload: AccountCreate, admin: Account = Depends(get_admin_acc)) -> dict[str, Any]:
    """Admins create approved accounts with a confirmed address."""
    if await Account.find_one(Account.email == payload.email, with_children=True) is not None:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=EMAIL_ALREADY_REGISTERED)
    account = await _build_account(payload, ApprovalStatus.APPROVED, tos_version=None, email_verified=True)
    try:
        await account.insert()
    except DuplicateKeyError as err:
        # Lost a race against a concurrent signup with the same email - the unique index caught it.
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=EMAIL_ALREADY_REGISTERED) from err
    return await _out(account, admin)


@router.get("/me", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def get_me(account: Account = Depends(get_account_without_tos_check)) -> dict[str, Any]:
    # Reachable without the current ToS accepted, so the UI can see tos_agreed=false and show the agreement dialog.
    return await _out(account, account)


@router.post("/me/tos", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def accept_tos(account: Account = Depends(get_account_without_tos_check)) -> dict[str, Any]:
    version = await LegalTexts.current_terms_version()
    if account.tos_version != version:
        account.tos_version = version
        await account.set({Account.tos_version: version})
    return AccountOut.serialize(account, viewer=account, terms_version=version)


@router.patch("/me", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def update_me(payload: AccountSelfUpdate, account: Account = Depends(get_account)) -> dict[str, Any]:
    await _apply_update(account, payload)
    return await _out(account, account)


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
    version = await LegalTexts.current_terms_version()
    return {"accounts": [AccountOut.serialize(account, viewer=admin, terms_version=version) for account in accounts]}


@router.get("/{account_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def get_account_by_id(account_id: PydanticObjectId, viewer: Account = Depends(get_account)) -> dict[str, Any]:
    if not viewer.isAdmin and viewer.id != account_id:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ACCOUNT_NOT_FOUND)
    account = await _get_or_404(account_id, viewer)
    return await _out(account, viewer)


@router.patch("/{account_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _ACCOUNT_RESPONSE})
async def update_account(
    account_id: PydanticObjectId,
    payload: AccountAdminUpdate,
    background_tasks: BackgroundTasks,
    admin: Account = Depends(get_admin_acc),
) -> dict[str, Any]:
    account = await _get_or_404(account_id, admin)
    if payload.approval_status is not None and not account.can_change_approval_to(payload.approval_status):
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=APPROVAL_ALREADY_DECIDED)
    was_approved = account.approval_status == ApprovalStatus.APPROVED
    await _apply_update(account, payload)
    if not was_approved and account.approval_status == ApprovalStatus.APPROVED:
        await notify_approved(account, background_tasks)
    return await _out(account, admin)


@router.delete("/{account_id}", status_code=HTTP_204_NO_CONTENT)
async def delete_account(
    account_id: PydanticObjectId,
    background_tasks: BackgroundTasks,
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

    offers = await soft_delete_account(account, students, actor=viewer)
    await notify_offers_deleted(offers, background_tasks)
