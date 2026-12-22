from beanie import PydanticObjectId
from fastapi import APIRouter, HTTPException, Request, Security
from fastapi_jwt import JwtAuthorizationCredentials
from starlette.status import HTTP_200_OK, HTTP_401_UNAUTHORIZED

from app.src.domain.account.models import Account
from app.src.domain.account.schemas import LoginIn, TokenOut
from app.src.services.auth.jwt import access_security, refresh_security
from app.src.services.auth.password import verify_password
from app.src.services.rate_limit import LOGIN_LIMIT, limiter
from resources.strings import INVALID_CREDENTIALS, NOT_ALLOWED_TO_ACCESS

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut, status_code=HTTP_200_OK)
@limiter.limit(LOGIN_LIMIT)
async def login(request: Request, payload: LoginIn) -> TokenOut:
    account = await Account.find_one({"email": payload.email}, with_children=True)
    if account is None or not verify_password(payload.password, account.secret) or not account.can_log_in:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)

    subject = {"id": str(account.id)}
    return TokenOut(
        access_token=access_security.create_access_token(subject=subject),
        refresh_token=refresh_security.create_refresh_token(subject=subject),
    )


@router.post("/refresh", response_model=TokenOut, status_code=HTTP_200_OK)
async def refresh(credentials: JwtAuthorizationCredentials = Security(refresh_security)) -> TokenOut:
    account = await Account.get(PydanticObjectId(credentials.subject["id"]), with_children=True)
    if account is None or not account.can_log_in:
        raise HTTPException(status_code=HTTP_401_UNAUTHORIZED, detail=NOT_ALLOWED_TO_ACCESS)
    return TokenOut(
        access_token=access_security.create_access_token(subject=credentials.subject),
        refresh_token=refresh_security.create_refresh_token(subject=credentials.subject),
    )
