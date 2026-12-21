from app.config import DEFAULT_ADMIN_CONFIG
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from test.conftest import make_account


async def test_login_with_default_admin_succeeds(client):
    response = await client.post(
        "/auth/login",
        json={"email": DEFAULT_ADMIN_CONFIG.email, "password": DEFAULT_ADMIN_CONFIG.password},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["refresh_token"]


async def test_login_with_wrong_password_is_rejected(client):
    response = await client.post(
        "/auth/login",
        json={"email": DEFAULT_ADMIN_CONFIG.email, "password": "not-the-password"},
    )
    assert response.status_code == 401


async def test_login_with_unknown_email_is_rejected(client):
    response = await client.post(
        "/auth/login",
        json={"email": "nobody@example.com", "password": "whatever"},
    )
    assert response.status_code == 401


async def test_login_rejects_unapproved_account(client):
    await make_account(
        Privileges.USER,
        email="pending@example.com",
        approval_status=ApprovalStatus.PENDING,
    )
    response = await client.post(
        "/auth/login",
        json={"email": "pending@example.com", "password": "password123"},
    )
    assert response.status_code == 401


async def test_login_rejects_deleted_account(client):
    await make_account(Privileges.USER, email="deleted@example.com", deleted=True)
    response = await client.post(
        "/auth/login",
        json={"email": "deleted@example.com", "password": "password123"},
    )
    assert response.status_code == 401


async def test_refresh_returns_new_token_pair(client):
    login_response = await client.post(
        "/auth/login",
        json={"email": DEFAULT_ADMIN_CONFIG.email, "password": DEFAULT_ADMIN_CONFIG.password},
    )
    refresh_token = login_response.json()["refresh_token"]

    response = await client.post("/auth/refresh", headers={"Authorization": f"Bearer {refresh_token}"})
    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["refresh_token"]


async def test_refresh_without_token_is_rejected(client):
    response = await client.post("/auth/refresh")
    assert response.status_code in (401, 403)


async def test_login_rejects_unconfirmed_address(client):
    await make_account(Privileges.USER, email="unconfirmed@example.com", email_verified=False)
    response = await client.post("/auth/login", json={"email": "unconfirmed@example.com", "password": "password123"})
    assert response.status_code == 401


async def test_refresh_rejects_deleted_account(client):
    account = await make_account(Privileges.USER, email="leaving@example.com")
    login = await client.post("/auth/login", json={"email": "leaving@example.com", "password": "password123"})
    refresh_token = login.json()["refresh_token"]
    await account.set({"deleted": True})

    response = await client.post("/auth/refresh", headers={"Authorization": f"Bearer {refresh_token}"})
    assert response.status_code == 401
