from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from starlette.status import HTTP_429_TOO_MANY_REQUESTS

from app.config import CONFIG
from resources.strings import TOO_MANY_REQUESTS

LOGIN_LIMIT = "10/minute"
TOKEN_LIMIT = "10/minute"  # confirming a mailed link
MAIL_LIMIT = "5/minute"  # registering, asking for a link again


def client_ip(request: Request) -> str:
    """The caller's IP. A trusted proxy (the website's server) passes the browser's IP on as the last entry of
    X-Forwarded-For; anyone else could put any IP there, so for them the header is ignored."""
    peer = request.client.host if request.client else "unknown"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and peer in CONFIG.trusted_proxies:
        return forwarded.split(",")[-1].strip()
    return peer


limiter = Limiter(key_func=client_ip, enabled=CONFIG.rate_limit_enabled)


def too_many_requests(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RateLimitExceeded)
    retry_after = exc.limit.limit.get_expiry()
    return JSONResponse(
        {"detail": TOO_MANY_REQUESTS},
        status_code=HTTP_429_TOO_MANY_REQUESTS,
        headers={"Retry-After": str(retry_after)},
    )
