from beanie import PydanticObjectId
from fastapi import Depends, HTTPException
from fastapi.params import Security
from fastapi_jwt import JwtAuthorizationCredentials
from starlette.status import HTTP_401_UNAUTHORIZED, HTTP_403_FORBIDDEN

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.services.account import touch_last_online
from app.src.services.auth.jwt import access_security
from resources.strings import NOT_ALLOWED_TO_ACCESS


async def get_account(
    auth: JwtAuthorizationCredentials = Security(access_security),
) -> Account:
    """
    Returns the currently authenticated account, throws an exception if the account doesn't exist.
    """
    if not auth:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

    account = await Account.get(PydanticObjectId(auth.subject["id"]))
    if account is None:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

    await touch_last_online(account)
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