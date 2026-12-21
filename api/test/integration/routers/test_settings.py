from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def test_admin_reads_defaults(client):
    response = await client.get("/settings/feature-flags", headers=_auth(await _admin()))
    assert response.status_code == 200
    body = response.json()
    assert body["visible_contacts"] is False
    assert body["allow_member_hours"] is True
    assert body["outside_account_email_domains"] == []


async def test_admin_updates_only_given_flags(client):
    admin = await _admin()

    response = await client.patch(
        "/settings/feature-flags", json={"visible_contacts": True, "allow_member_price": False}, headers=_auth(admin)
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["visible_contacts"] is True
    assert body["allow_member_price"] is False
    assert body["allow_member_hours"] is True  # untouched

    stored = await FeatureFlags.get_or_create()
    assert stored.visible_contacts is True


async def test_domains_are_normalized(client):
    response = await client.patch(
        "/settings/feature-flags",
        json={"outside_account_email_domains": [" @School.DE ", "school.de", "", "gym.de"]},
        headers=_auth(await _admin()),
    )
    assert response.status_code == 200, response.text
    assert response.json()["outside_account_email_domains"] == ["school.de", "gym.de"]


async def test_invalid_domain_rejected(client):
    response = await client.patch(
        "/settings/feature-flags",
        json={"outside_account_email_domains": ["user@school.de"]},
        headers=_auth(await _admin()),
    )
    assert response.status_code == 422


async def test_flags_forbidden_for_non_admin(client):
    user = await make_account(Privileges.USER)

    assert (await client.get("/settings/feature-flags", headers=_auth(user))).status_code == 403
    assert (
        await client.patch("/settings/feature-flags", json={"visible_contacts": True}, headers=_auth(user))
    ).status_code == 403


async def test_flag_change_applies_to_registration(client):
    admin = await _admin()
    body = {
        "name": "Parent",
        "email": "parent@school.de",
        "password": "password123",
        "gender": "diverse",
        "privileges": "user",
        "tos_agreed": True,
    }
    assert (await client.post("/accounts/register", json=body)).status_code == 403

    await client.patch(
        "/settings/feature-flags", json={"outside_account_email_domains": ["school.de"]}, headers=_auth(admin)
    )
    response = await client.post("/accounts/register", json=body)
    assert response.status_code == 201
    assert response.json()["approval_status"] == "approved"


async def test_lesson_minutes_default_and_limits(client):
    auth = _auth(await _admin())
    assert (await client.get("/settings/feature-flags", headers=auth)).json()["lesson_minutes"] == 45

    response = await client.patch("/settings/feature-flags", json={"lesson_minutes": 60}, headers=auth)
    assert response.json()["lesson_minutes"] == 60
    for invalid in (14, 121):
        response = await client.patch("/settings/feature-flags", json={"lesson_minutes": invalid}, headers=auth)
        assert response.status_code == 422


async def test_public_settings_without_login_show_only_what_forms_need(client):
    flags = await FeatureFlags.get_or_create()
    flags.allow_teacher_accounts = True
    flags.outside_account_email_domains = ["school.de"]
    await flags.save()

    response = await client.get("/settings/public")
    assert response.status_code == 200
    assert response.json() == {
        "allow_teacher_accounts": True,
        "allow_outside_accounts": False,
        "allow_member_hours": True,
        "allow_member_price": True,
        "lesson_minutes": 45,
    }
    assert (await client.get("/settings/feature-flags")).status_code == 401


async def test_email_language_defaults_to_german_and_can_be_changed(client):
    admin = await _admin()
    assert (await client.get("/settings/feature-flags", headers=_auth(admin))).json()["email_language"] == "de"

    response = await client.patch("/settings/feature-flags", json={"email_language": "en"}, headers=_auth(admin))
    assert response.status_code == 200, response.text
    assert response.json()["email_language"] == "en"
    assert (await FeatureFlags.get_or_create()).email_language == "en"

    invalid = await client.patch("/settings/feature-flags", json={"email_language": "fr"}, headers=_auth(admin))
    assert invalid.status_code == 422
    assert "email_language" not in (await client.get("/settings/public")).json()
