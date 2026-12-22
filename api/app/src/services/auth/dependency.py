from beanie import PydanticObjectId
from fastapi import Depends, HTTPException
from fastapi.params import Security
from fastapi_jwt import JwtAuthorizationCredentials
from starlette.status import HTTP_401_UNAUTHORIZED, HTTP_403_FORBIDDEN

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.legal.models import LegalTexts
from app.src.services.account import touch_last_online
from app.src.services.auth.jwt import access_security
from resources.strings import NOT_ALLOWED_TO_ACCESS, TOS_NOT_ACCEPTED


async def get_account_without_tos_check(
    auth: JwtAuthorizationCredentials = Security(access_security),
) -> Account:
    """
    Returns the currently authenticated account, throws an exception if the account doesn't exist.
    Does NOT require accepted ToS - only for the few routes a not-yet-agreed account may use
    (viewing itself, accepting the ToS). Everything else goes through get_account.
    """
    if not auth:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

    account = await Account.get(PydanticObjectId(auth.subject["id"]), with_children=True)
    # A soft-deleted account is treated like a missing one, so its still-valid tokens stop working immediately.
    if account is None or account.deleted:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

    await touch_last_online(account)
    return account


async def get_account(
    account: Account = Depends(get_account_without_tos_check),
) -> Account:
    """
    Returns the currently authenticated account, throws a 403 if it hasn't accepted the current ToS version yet
    (e.g. an account an admin created on someone's behalf, before its owner's first agreement, or after a change).
    """
    if account.tos_version != await LegalTexts.current_terms_version():
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=TOS_NOT_ACCEPTED)
    return account


async def get_admin_acc(
    account: Account = Depends(get_account),
) -> Account:
    """
    Returns the currently authenticated account, throws an exception if it is not an admin.
    """
    if account.privileges != Privileges.ADMIN:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_ACCESS)
    return account
