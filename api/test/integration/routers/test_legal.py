from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.legal.models import LEGAL_TEXT_MAX_LENGTH
from app.src.domain.settings.models import FeatureFlags
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _patch(client, body: dict):
    """As the admin, who accepts a changed version right away - like everyone else, they have to."""
    admin = _auth(await _admin())
    response = await client.patch("/settings/legal", json=body, headers=admin)
    await client.post("/accounts/me/tos", headers=admin)
    return response


async def test_everyone_reads_the_legal_texts_without_logging_in(client):
    response = await client.get("/settings/legal")
    assert response.status_code == 200
    assert response.json() == {"imprint": "", "privacy_school": "", "terms_school": "", "terms_version": 1}


async def test_only_admins_change_them(client):
    user = await make_account(Privileges.USER)
    response = await client.patch("/settings/legal", json={"imprint": "x"}, headers=_auth(user))
    assert response.status_code == 403
    assert (await client.patch("/settings/legal", json={"imprint": "x"})).status_code == 401


async def test_imprint_and_privacy_dont_change_the_terms_version(client):
    response = await _patch(
        client, {"imprint": "Schule am See", "privacy_school": "DSB: Frau M.", "terms_school": None}
    )
    assert response.status_code == 200, response.text
    assert response.json() == {
        "imprint": "Schule am See",
        "privacy_school": "DSB: Frau M.",
        "terms_school": "",
        "terms_version": 1,
    }
    assert (await client.get("/settings/legal")).json()["imprint"] == "Schule am See"


async def test_changed_terms_raise_the_version(client):
    assert (await _patch(client, {"terms_school": "Be kind."})).json()["terms_version"] == 2
    # The same text again is no change.
    assert (await _patch(client, {"terms_school": "Be kind."})).json()["terms_version"] == 2
    # The fixed platform terms changed with an update.
    assert (await _patch(client, {"new_terms_version": True})).json()["terms_version"] == 3


async def test_an_admin_has_to_accept_changed_terms_too(client):
    admin = _auth(await _admin())
    await client.patch("/settings/legal", json={"terms_school": "New rules."}, headers=admin)
    assert (await client.get("/settings/legal")).status_code == 200  # public anyway
    assert (await client.patch("/settings/legal", json={"imprint": "x"}, headers=admin)).status_code == 403


async def test_texts_have_a_maximum_length(client):
    response = await _patch(client, {"imprint": "x" * (LEGAL_TEXT_MAX_LENGTH + 1)})
    assert response.status_code == 422


async def test_everyone_accepts_the_terms_again_after_a_change(client):
    user = await make_account(Privileges.USER)
    assert (await client.get("/requests", headers=_auth(user))).status_code == 200
    await _patch(client, {"terms_school": "New rules."})

    assert (await client.get("/requests", headers=_auth(user))).status_code == 403
    me = (await client.get("/accounts/me", headers=_auth(user))).json()
    assert me["tos_agreed"] is False and me["tos_version"] == 1

    accepted = (await client.post("/accounts/me/tos", headers=_auth(user))).json()
    assert accepted["tos_agreed"] is True and accepted["tos_version"] == 2
    assert (await client.get("/requests", headers=_auth(user))).status_code == 200


async def test_registering_accepts_the_current_version(client):
    await _patch(client, {"new_terms_version": True})
    flags = await FeatureFlags.get_or_create()
    flags.allow_outside_accounts = True
    await flags.save()
    body = {
        "name": "New",
        "email": "new@example.com",
        "password": "password123",
        "gender": "diverse",
        "privileges": "user",
        "tos_agreed": True,
    }
    assert (await client.post("/accounts/register", json=body)).status_code == 202
    account = await Account.find_one(Account.email == "new@example.com", with_children=True)
    assert account.tos_version == 2
