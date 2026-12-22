import re
from datetime import timedelta

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.token_purpose import TokenPurpose
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.token.models import AccountToken
from test.conftest import make_account

NEW_PASSWORD = "brand-new-password"


def _token(mail) -> str:
    return re.search(r"/reset-password\?token=([\w-]+)", mail.get_body(("plain",)).get_content()).group(1)


async def _request(client, email: str = "holder@school.de") -> None:
    response = await client.post("/accounts/password-reset", json={"email": email})
    assert response.status_code == 202
    assert response.content == b""


async def _confirm(client, token: str, password: str = NEW_PASSWORD):
    return await client.post("/accounts/password-reset/confirm", json={"token": token, "password": password})


async def _login(client, password: str, email: str = "holder@school.de") -> int:
    return (await client.post("/auth/login", json={"email": email, "password": password})).status_code


async def test_reset_mails_a_link_valid_for_an_hour(client, outbox):
    await make_account(Privileges.USER, email="holder@school.de", name="Katrin")
    await _request(client)

    [mail] = outbox
    assert mail["To"] == "holder@school.de"
    assert mail["Subject"] == "Neues Passwort festlegen"
    assert "Hallo Katrin," in mail.get_body(("plain",)).get_content()
    token = await AccountToken.find_by_token(_token(mail), TokenPurpose.RESET_PASSWORD)
    assert timedelta(minutes=59) < token.expires_at - utc_now() <= timedelta(hours=1)


async def test_reset_sets_the_new_password_once(client, outbox):
    await make_account(Privileges.USER, email="holder@school.de")
    await _request(client)
    token = _token(outbox[0])

    response = await _confirm(client, token)
    assert response.status_code == 204, response.text
    assert await _login(client, NEW_PASSWORD) == 200
    assert await _login(client, "password123") == 401

    assert (await _confirm(client, token, "another-password")).status_code == 400
    assert await _login(client, NEW_PASSWORD) == 200


async def test_reset_invalidates_older_links(client, outbox):
    await make_account(Privileges.USER, email="holder@school.de")
    await _request(client)
    await AccountToken.get_pymongo_collection().update_many(
        {}, {"$set": {"created_at": utc_now() - timedelta(minutes=6)}}
    )
    await _request(client)
    older, newer = (_token(mail) for mail in outbox)

    assert (await _confirm(client, newer)).status_code == 204
    assert (await _confirm(client, older, "another-password")).status_code == 400


async def test_reset_waits_for_the_cooldown(client, outbox):
    await make_account(Privileges.USER, email="holder@school.de")
    await _request(client)
    await _request(client)
    assert len(outbox) == 1


async def test_reset_answers_the_same_for_unknown_and_deleted_addresses(client, outbox):
    await make_account(Privileges.USER, email="gone@school.de", deleted=True)
    await _request(client, "unknown@school.de")
    await _request(client, "gone@school.de")
    assert outbox == []


async def test_invalid_expired_or_foreign_tokens_are_refused(client, outbox):
    holder = await make_account(Privileges.USER, email="holder@school.de")
    assert (await _confirm(client, "nonsense")).status_code == 400

    await _request(client)
    await AccountToken.get_pymongo_collection().update_many({}, {"$set": {"expires_at": utc_now()}})
    assert (await _confirm(client, _token(outbox[0]))).status_code == 400

    # A confirmation token doesn't reset a password.
    verify = await AccountToken.issue(holder, TokenPurpose.VERIFY_EMAIL, valid_for=timedelta(hours=1))
    assert (await _confirm(client, verify)).status_code == 400
    assert await _login(client, "password123") == 200


async def test_token_of_a_deleted_account_is_refused(client, outbox):
    holder = await make_account(Privileges.USER, email="holder@school.de")
    await _request(client)
    await holder.set({Account.deleted: True})
    assert (await _confirm(client, _token(outbox[0]))).status_code == 400


async def test_new_password_needs_eight_characters(client, outbox):
    await make_account(Privileges.USER, email="holder@school.de")
    await _request(client)
    assert (await _confirm(client, _token(outbox[0]), "short")).status_code == 422


async def test_reset_also_confirms_the_address(client, outbox):
    flags = await FeatureFlags.get_or_create()
    flags.outside_account_email_domains = ["school.de"]
    await flags.save()
    await make_account(
        Privileges.USER, email="holder@school.de", email_verified=False, approval_status=ApprovalStatus.PENDING
    )

    await _request(client)
    assert (await _confirm(client, _token(outbox[0]))).status_code == 204

    holder = await Account.find_one(Account.email == "holder@school.de", with_children=True)
    assert holder.email_verified is True
    assert holder.approval_status == ApprovalStatus.APPROVED  # school address, as when confirming
    assert await _login(client, NEW_PASSWORD) == 200
