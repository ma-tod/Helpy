import re
from datetime import timedelta

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.email_language import EmailLanguage
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.token_purpose import TokenPurpose
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.token.models import AccountToken
from test.conftest import make_account, token_for

PASSWORD = "password123"


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


async def _set_flags(**values) -> None:
    flags = await FeatureFlags.get_or_create()
    for key, value in values.items():
        setattr(flags, key, value)
    await flags.save()


async def _register(client, privileges: Privileges = Privileges.USER, email: str = "new@school.de", **overrides):
    body = dict(
        name="New Account", email=email, password=PASSWORD, gender="diverse", privileges=privileges, tos_agreed=True
    )
    if privileges == Privileges.MEMBER:
        body.update(year=10, subjects=[])
    body.update(overrides)
    response = await client.post("/accounts/register", json=body)
    assert response.status_code == 202, response.text


def _text(mail) -> str:
    return mail.get_body(("plain",)).get_content()


def _token(mail) -> str:
    return re.search(r"/verify\?token=([\w-]+)", _text(mail)).group(1)


async def _stored(email: str = "new@school.de") -> Account:
    return await Account.find_one(Account.email == email, with_children=True)


async def _login(client, email: str = "new@school.de") -> int:
    return (await client.post("/auth/login", json={"email": email, "password": PASSWORD})).status_code


async def _age_tokens(minutes: int) -> None:
    """Pretends every token was issued this many minutes ago (past the resend cooldown)."""
    await AccountToken.get_pymongo_collection().update_many(
        {}, {"$set": {"created_at": utc_now() - timedelta(minutes=minutes)}}
    )


# --- registration mail ----------------------------------------------------------------------------


async def test_registration_mails_a_confirmation_link(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)

    [mail] = outbox
    assert mail["To"] == "new@school.de"
    assert mail["Subject"] == "Bestätige deine E-Mail-Adresse"
    assert "Hallo New Account," in _text(mail)
    token = await AccountToken.find_by_token(_token(mail), TokenPurpose.VERIFY_EMAIL)
    assert token is not None and token.used_at is None
    assert timedelta(hours=23) < token.expires_at - utc_now() <= timedelta(hours=24)
    assert _token(mail) not in str(token.model_dump())


async def test_mails_use_the_language_flag(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"], email_language=EmailLanguage.EN)
    await _register(client)
    assert outbox[0]["Subject"] == "Confirm your email address"


async def test_unconfirmed_account_cannot_log_in(client):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)
    assert await _login(client) == 401

    # Not even when an admin approved it already.
    account = await _stored()
    await account.set({Account.approval_status: ApprovalStatus.APPROVED})
    assert await _login(client) == 401


# --- verify ---------------------------------------------------------------------------------------


async def test_confirming_approves_a_school_address(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)

    response = await client.post("/accounts/verify", json={"token": _token(outbox[0])})
    assert response.status_code == 200, response.text
    assert response.json() == {"approved": True}
    account = await _stored()
    assert account.email_verified is True
    assert account.approval_status == ApprovalStatus.APPROVED
    assert await _login(client) == 200


async def test_confirming_uses_the_domains_set_at_that_moment(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)
    await _set_flags(outside_account_email_domains=[], allow_outside_accounts=True)

    response = await client.post("/accounts/verify", json={"token": _token(outbox[0])})
    assert response.json() == {"approved": False}
    assert (await _stored()).approval_status == ApprovalStatus.PENDING


async def test_confirmed_member_still_waits_for_an_admin(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client, Privileges.MEMBER)

    response = await client.post("/accounts/verify", json={"token": _token(outbox[0])})
    assert response.json() == {"approved": False}
    account = await _stored()
    assert account.email_verified is True
    assert account.approval_status == ApprovalStatus.PENDING
    assert await _login(client) == 401


async def test_opening_the_link_again_still_succeeds(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)
    token = _token(outbox[0])

    assert (await client.post("/accounts/verify", json={"token": token})).status_code == 200
    again = await client.post("/accounts/verify", json={"token": token})
    assert again.status_code == 200
    assert again.json() == {"approved": True}


async def test_invalid_expired_or_foreign_tokens_are_refused(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    assert (await client.post("/accounts/verify", json={"token": "nonsense"})).status_code == 400

    await _register(client)
    token = _token(outbox[0])
    await AccountToken.get_pymongo_collection().update_many({}, {"$set": {"expires_at": utc_now()}})
    expired = await client.post("/accounts/verify", json={"token": token})
    assert expired.status_code == 400
    assert (await _stored()).email_verified is False

    reset = await AccountToken.issue(await _stored(), TokenPurpose.RESET_PASSWORD, valid_for=timedelta(hours=1))
    assert (await client.post("/accounts/verify", json={"token": reset})).status_code == 400


async def test_token_of_a_deleted_account_is_refused(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)
    await (await _stored()).set({Account.deleted: True})

    assert (await client.post("/accounts/verify", json={"token": _token(outbox[0])})).status_code == 400


# --- resend ---------------------------------------------------------------------------------------


async def test_resend_waits_for_the_cooldown(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)

    response = await client.post("/accounts/verify/resend", json={"email": "new@school.de"})
    assert response.status_code == 202
    assert len(outbox) == 1

    await _age_tokens(minutes=6)
    await client.post("/accounts/verify/resend", json={"email": "new@school.de"})
    assert len(outbox) == 2
    assert (await client.post("/accounts/verify", json={"token": _token(outbox[0])})).status_code == 200


async def test_resend_answers_the_same_for_unknown_and_confirmed_addresses(client, outbox):
    await make_account(Privileges.USER, email="known@school.de")

    for email in ("unknown@school.de", "known@school.de"):
        response = await client.post("/accounts/verify/resend", json={"email": email})
        assert response.status_code == 202
        assert response.content == b""
    assert outbox == []


# --- registering again ----------------------------------------------------------------------------


async def test_registering_a_confirmed_address_mails_the_holder(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await make_account(Privileges.MEMBER, email="new@school.de", name="Jonas")

    await _register(client, name="Someone Else")

    [mail] = outbox
    assert mail["To"] == "new@school.de"
    assert mail["Subject"] == "Du hast schon ein Konto"
    assert "Hallo Jonas," in _text(mail)  # the holder's name, not the one typed in
    assert "/login" in _text(mail)

    # The mail carries a working reset link.
    token = re.search(r"/reset-password\?token=([\w-]+)", _text(mail)).group(1)
    body = {"token": token, "password": "a-new-password"}
    assert (await client.post("/accounts/password-reset/confirm", json=body)).status_code == 204


async def test_registering_a_confirmed_address_again_and_again_mails_once(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await make_account(Privileges.USER, email="new@school.de")

    await _register(client)
    await _register(client)
    # Shares the cooldown with "forgot password".
    await client.post("/accounts/password-reset", json={"email": "new@school.de"})
    assert len(outbox) == 1

    await _age_tokens(minutes=6)
    await _register(client)
    assert len(outbox) == 2


async def test_registering_an_unconfirmed_address_again_sends_a_new_link(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await _register(client)
    await _register(client)
    assert len(outbox) == 1  # cooldown

    await _age_tokens(minutes=6)
    await _register(client)
    assert [m["Subject"] for m in outbox] == ["Bestätige deine E-Mail-Adresse"] * 2


async def test_registering_a_deleted_address_mails_nobody(client, outbox):
    await _set_flags(outside_account_email_domains=["school.de"])
    await make_account(Privileges.USER, email="new@school.de", deleted=True)

    await _register(client)
    assert outbox == []


# --- approval -------------------------------------------------------------------------------------


async def test_approving_mails_the_holder(client, outbox):
    member = await make_account(Privileges.MEMBER, name="Mira", approval_status=ApprovalStatus.PENDING)

    response = await client.patch(
        f"/accounts/{member.id}", json={"approval_status": "approved"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text
    [mail] = outbox
    assert mail["To"] == member.email
    assert mail["Subject"] == "Dein Konto wurde freigegeben"
    assert "Hallo Mira," in _text(mail)


async def test_no_approval_mail_when_rejected_unconfirmed_or_already_approved(client, outbox):
    admin = await _admin()
    pending = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.PENDING)
    await client.patch(f"/accounts/{pending.id}", json={"approval_status": "rejected"}, headers=_auth(admin))

    unconfirmed = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.PENDING, email_verified=False)
    await client.patch(f"/accounts/{unconfirmed.id}", json={"approval_status": "approved"}, headers=_auth(admin))

    approved = await make_account(Privileges.MEMBER)
    await client.patch(f"/accounts/{approved.id}", json={"admin_notes": "nice"}, headers=_auth(admin))

    assert outbox == []


# --- visibility -----------------------------------------------------------------------------------


async def test_email_verified_is_admin_only(client):
    account = await make_account(Privileges.USER)

    assert (await client.get(f"/accounts/{account.id}", headers=_auth(await _admin()))).json()["email_verified"] is True
    assert "email_verified" not in (await client.get("/accounts/me", headers=_auth(account))).json()
