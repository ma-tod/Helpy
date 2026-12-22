import pytest
from starlette.requests import Request

from app.config import CONFIG
from app.src.services.rate_limit import client_ip, limiter

LOGIN = {"email": "nobody@example.com", "password": "wrong-password"}


@pytest.fixture
def limits_on():
    """The limits are off in the tests (and by default) - this test switches them on, with fresh counters."""
    limiter.reset()
    limiter.enabled = True
    yield
    limiter.enabled = False
    limiter.reset()


async def test_login_is_limited_per_minute(client, limits_on):
    for _ in range(10):
        assert (await client.post("/auth/login", json=LOGIN)).status_code == 401
    response = await client.post("/auth/login", json=LOGIN)
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "60"
    assert response.json() == {"detail": "too many requests - try again later"}


async def test_mail_routes_have_a_lower_limit(client, limits_on):
    for _ in range(5):
        assert (await client.post("/accounts/password-reset", json={"email": "x@example.com"})).status_code == 202
    assert (await client.post("/accounts/password-reset", json={"email": "x@example.com"})).status_code == 429


def _request(peer: str, forwarded: str | None = None) -> Request:
    headers = [(b"x-forwarded-for", forwarded.encode())] if forwarded else []
    return Request({"type": "http", "client": (peer, 1234), "headers": headers})


def test_forwarded_ip_only_counts_from_a_trusted_proxy(monkeypatch):
    monkeypatch.setattr(CONFIG, "trusted_proxies", ["10.0.0.2"])
    # The website's server passes the browser's IP on (behind nginx it is the last entry).
    assert client_ip(_request("10.0.0.2", "203.0.113.7")) == "203.0.113.7"
    assert client_ip(_request("10.0.0.2", "198.51.100.1, 203.0.113.7")) == "203.0.113.7"
    assert client_ip(_request("10.0.0.2")) == "10.0.0.2"
    # Anyone else could put any IP there.
    assert client_ip(_request("198.51.100.9", "203.0.113.7")) == "198.51.100.9"
