from fastapi import APIRouter, HTTPException, Security
from fastapi_jwt import JwtAuthorizationCredentials
from starlette.status import HTTP_200_OK, HTTP_401_UNAUTHORIZED

from app.src.domain.account.models import Account
from app.src.domain.account.schemas import LoginIn, TokenOut
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.services.auth.jwt import access_security, refresh_security
from app.src.services.auth.password import verify_password
from resources.strings import INVALID_CREDENTIALS

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut, status_code=HTTP_200_OK)
async def login(payload: LoginIn) -> TokenOut:
    account = await Account.find_one({"email": payload.email}, with_children=True)
    if (
        account is None
        or not verify_password(payload.password, account.secret)
        or account.deleted
        or account.approval_status != ApprovalStatus.APPROVED
    ):
        # Same error for every failure case (unknown email, wrong password, pending/rejected, deleted)
        # so a caller can't use this endpoint to enumerate which accounts exist or their status.
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)

    subject = {"id": str(account.id)}
    return TokenOut(
        access_token=access_security.create_access_token(subject=subject),
        refresh_token=refresh_security.create_refresh_token(subject=subject),
    )


@router.post("/refresh", response_model=TokenOut, status_code=HTTP_200_OK)
async def refresh(credentials: JwtAuthorizationCredentials = Security(refresh_security)) -> TokenOut:
    return TokenOut(
        access_token=access_security.create_access_token(subject=credentials.subject),
        refresh_token=refresh_security.create_refresh_token(subject=credentials.subject),
    )
