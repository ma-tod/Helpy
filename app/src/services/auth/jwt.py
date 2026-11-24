from datetime import timedelta

from fastapi_jwt import JwtAccessBearer, JwtRefreshBearer

from app.config import SECURITY_CONFIG

access_security = JwtAccessBearer(
    secret_key=SECURITY_CONFIG.SECRET_KEY,
    access_expires_delta=timedelta(minutes=SECURITY_CONFIG.ACCESS_TOKEN_EXPIRE_TIME),
    refresh_expires_delta=timedelta(minutes=SECURITY_CONFIG.REFRESH_TOKEN_EXPIRE_TIME),
)

refresh_security = JwtRefreshBearer(
    secret_key=SECURITY_CONFIG.SECRET_KEY,
    access_expires_delta=timedelta(minutes=SECURITY_CONFIG.ACCESS_TOKEN_EXPIRE_TIME),
    refresh_expires_delta=timedelta(minutes=SECURITY_CONFIG.REFRESH_TOKEN_EXPIRE_TIME),
)
