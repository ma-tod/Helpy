import datetime

from beanie import PydanticObjectId
from fastapi import Depends, HTTPException
from fastapi.params import Security
from fastapi_jwt import JwtAuthorizationCredentials
from starlette.status import HTTP_401_UNAUTHORIZED

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from auth.jwt import access_security

from resources.strings import NOT_ALLOWED_TO_ACCESS


async def get_account(
    auth: JwtAuthorizationCredentials = Security(access_security)
) -> Account:
    """
    Returns current member with minimal privileges
    """
    if not auth:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

    try:
        account = await Account.find_existing_by_id(PydanticObjectId(auth.subject["id"]))
        account.last_online_at = datetime.datetime.now()
        await account.save()
        return account
    except HTTPException:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)

async def get_admin_acc(
    acc: Account = Depends(get_account)
) -> Account:
    """
    Returns current admin member, throws exception if not admin
    """
    if acc.role != Privileges.ADMIN:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)
    else:
        return acc
