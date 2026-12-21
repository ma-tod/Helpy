from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.subject.models import Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


def _register_body(privileges: Privileges, **overrides) -> dict:
    body = dict(
        name="New Account",
        email="new@school.de",
        password="password123",
        gender="diverse",
        privileges=privileges.value,
        tos_agreed=True,
    )
    if privileges == Privileges.MEMBER:
        body.update(year=10, subjects=[])
    body.update(overrides)
    return body


async def _stored(email: str = "new@school.de") -> Account:
    return await Account.find_one(Account.email == email, with_children=True)


async def _set_flags(**values) -> None:
    flags = await FeatureFlags.get_or_create()
    for key, value in values.items():
        setattr(flags, key, value)
    await flags.save()


# --- register -------------------------------------------------------------------------------------


async def test_register_starts_pending_and_unconfirmed_even_with_school_domain(client):
    await _set_flags(outside_account_email_domains=["school.de"])

    response = await client.post("/accounts/register", json=_register_body(Privileges.USER))
    assert response.status_code == 202, response.text
    assert response.content == b""
    user = await _stored()
    assert user.approval_status == ApprovalStatus.PENDING  # approved once the address is confirmed
    assert user.email_verified is False
    assert user.tos_agreed is True


async def test_register_user_outside_domain_is_pending_when_outside_allowed(client):
    await _set_flags(outside_account_email_domains=["school.de"], allow_outside_accounts=True)

    response = await client.post("/accounts/register", json=_register_body(Privileges.USER, email="parent@gmail.com"))
    assert response.status_code == 202, response.text
    assert (await _stored("parent@gmail.com")).approval_status == ApprovalStatus.PENDING


async def test_register_user_outside_domain_forbidden_when_outside_disallowed(client):
    await _set_flags(outside_account_email_domains=["school.de"], allow_outside_accounts=False)

    response = await client.post("/accounts/register", json=_register_body(Privileges.USER, email="parent@gmail.com"))
    assert response.status_code == 403


async def test_register_member_is_pending_even_with_school_domain(client):
    await _set_flags(outside_account_email_domains=["school.de"])
    subject = await Subject(label="Math", created_by=await _admin()).insert()

    response = await client.post(
        "/accounts/register", json=_register_body(Privileges.MEMBER, subjects=[str(subject.id)])
    )
    assert response.status_code == 202, response.text
    member = await _stored()
    assert member.approval_status == ApprovalStatus.PENDING
    assert [link_id(s) for s in member.subjects] == [subject.id]


async def test_register_member_application_is_stored_for_admins_only(client):
    response = await client.post(
        "/accounts/register", json=_register_body(Privileges.MEMBER, application="I'm in 10b, Ms Smith knows me.")
    )
    assert response.status_code == 202, response.text

    member = await _stored()
    assert member.application == "I'm in 10b, Ms Smith knows me."
    admin_view = await client.get(f"/accounts/{member.id}", headers=_auth(await _admin()))
    assert admin_view.json()["application"] == "I'm in 10b, Ms Smith knows me."
    own_view = await client.get("/accounts/me", headers=_auth(member))
    assert "application" not in own_view.json()


async def test_register_member_application_is_optional_and_limited(client):
    response = await client.post("/accounts/register", json=_register_body(Privileges.MEMBER))
    assert response.status_code == 202, response.text
    assert (await _stored()).application == ""

    too_long = _register_body(Privileges.MEMBER, email="other@school.de", application="x" * 1001)
    assert (await client.post("/accounts/register", json=too_long)).status_code == 422


async def test_register_application_only_for_members(client):
    await _set_flags(outside_account_email_domains=["school.de"])

    response = await client.post("/accounts/register", json=_register_body(Privileges.USER, application="hello"))
    assert response.status_code == 202, response.text
    assert (await _stored()).application == ""


async def test_create_account_by_admin_has_no_application(client):
    body = _register_body(Privileges.MEMBER, application="ignored")
    del body["tos_agreed"]
    response = await client.post("/accounts", json=body, headers=_auth(await _admin()))
    assert response.status_code == 201, response.text
    assert response.json()["application"] == ""


async def test_register_teacher_forbidden_when_teacher_accounts_disabled(client):
    await _set_flags(allow_teacher_accounts=False)

    response = await client.post("/accounts/register", json=_register_body(Privileges.TEACHER))
    assert response.status_code == 403


async def test_register_picks_up_flag_changes_without_restart(client):
    await _set_flags(allow_teacher_accounts=False)
    blocked = await client.post("/accounts/register", json=_register_body(Privileges.TEACHER))
    assert blocked.status_code == 403

    await _set_flags(allow_teacher_accounts=True)
    allowed = await client.post("/accounts/register", json=_register_body(Privileges.TEACHER))
    assert allowed.status_code == 202, allowed.text


async def test_register_requires_tos(client):
    response = await client.post("/accounts/register", json=_register_body(Privileges.USER, tos_agreed=False))
    assert response.status_code == 422


async def test_register_rejects_admin(client):
    response = await client.post("/accounts/register", json=_register_body(Privileges.ADMIN))
    assert response.status_code == 422


async def test_register_with_taken_email_answers_the_same(client):
    await _set_flags(outside_account_email_domains=["school.de"])
    existing = await make_account(Privileges.MEMBER, email="new@school.de", name="Jonas")

    response = await client.post("/accounts/register", json=_register_body(Privileges.USER, name="Someone"))
    assert response.status_code == 202
    assert response.content == b""
    stored = await _stored()
    assert stored.id == existing.id
    assert stored.privileges == Privileges.MEMBER  # nothing was changed or added
    assert await Account.find(Account.email == "new@school.de", with_children=True).count() == 1


async def test_register_rejects_inactive_subject(client):
    subject = await Subject(label="Latin", active=False, created_by=await _admin()).insert()

    response = await client.post(
        "/accounts/register", json=_register_body(Privileges.MEMBER, subjects=[str(subject.id)])
    )
    assert response.status_code == 404


# --- create (admin) -------------------------------------------------------------------------------


async def test_create_account_by_admin_is_approved(client):
    body = _register_body(Privileges.MEMBER)
    del body["tos_agreed"]

    response = await client.post("/accounts", json=body, headers=_auth(await _admin()))
    assert response.status_code == 201, response.text
    assert response.json()["approval_status"] == ApprovalStatus.APPROVED
    assert response.json()["tos_agreed"] is False
    assert response.json()["email_verified"] is True


async def test_create_account_by_admin_rejects_duplicate_email(client):
    await make_account(Privileges.USER, email="new@school.de")
    body = _register_body(Privileges.USER)
    del body["tos_agreed"]

    response = await client.post("/accounts", json=body, headers=_auth(await _admin()))
    assert response.status_code == 409


async def test_create_account_forbidden_for_non_admin(client):
    user = await make_account(Privileges.USER)
    response = await client.post("/accounts", json=_register_body(Privileges.USER), headers=_auth(user))
    assert response.status_code == 403


# --- me -------------------------------------------------------------------------------------------


async def test_get_me_shows_self_visible_fields(client):
    member = await make_account(Privileges.MEMBER, admin_info="info", admin_notes="secret notes", price=12.5)

    response = await client.get("/accounts/me", headers=_auth(member))
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == member.email
    assert body["admin_info"] == "info"
    assert body["price"] == 12.5
    assert "last_online" in body
    assert "admin_notes" not in body


async def test_update_me_changes_own_fields(client):
    member = await make_account(Privileges.MEMBER)

    response = await client.patch("/accounts/me", json={"public_bio": "hi", "year": 11}, headers=_auth(member))
    assert response.status_code == 200, response.text
    assert response.json()["public_bio"] == "hi"
    assert response.json()["year"] == 11


async def test_update_me_sets_info_for_the_school(client):
    user = await make_account(Privileges.USER)

    response = await client.patch("/accounts/me", json={"admin_info": "Please email, don't call."}, headers=_auth(user))
    assert response.status_code == 200, response.text
    assert response.json()["admin_info"] == "Please email, don't call."
    assert (await Account.get(user.id, with_children=True)).admin_info == "Please email, don't call."

    too_long = await client.patch("/accounts/me", json={"admin_info": "x" * 301}, headers=_auth(user))
    assert too_long.status_code == 422


async def test_update_me_rejects_fields_not_on_account_type(client):
    user = await make_account(Privileges.USER)

    response = await client.patch("/accounts/me", json={"year": 11}, headers=_auth(user))
    assert response.status_code == 422


async def test_update_me_cannot_set_admin_fields(client):
    user = await make_account(Privileges.USER)

    await client.patch("/accounts/me", json={"admin_notes": "x", "approval_status": "rejected"}, headers=_auth(user))
    refreshed = await Account.get(user.id, with_children=True)
    assert refreshed.admin_notes == ""
    assert refreshed.approval_status == ApprovalStatus.APPROVED


async def test_change_password(client):
    user = await make_account(Privileges.USER, email="pw@example.com")

    wrong = await client.post(
        "/accounts/me/password", json={"old_password": "nope", "new_password": "newpassword1"}, headers=_auth(user)
    )
    assert wrong.status_code == 403

    ok = await client.post(
        "/accounts/me/password",
        json={"old_password": "password123", "new_password": "newpassword1"},
        headers=_auth(user),
    )
    assert ok.status_code == 204
    login = await client.post("/auth/login", json={"email": "pw@example.com", "password": "newpassword1"})
    assert login.status_code == 200


# --- list / get -----------------------------------------------------------------------------------


async def test_list_accounts_filters_by_approval_status(client):
    pending = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.PENDING)
    await make_account(Privileges.USER)

    response = await client.get("/accounts?approval_status=pending", headers=_auth(await _admin()))
    assert response.status_code == 200
    assert [a["id"] for a in response.json()["accounts"]] == [str(pending.id)]


async def test_list_accounts_forbidden_for_non_admin(client):
    user = await make_account(Privileges.USER)
    response = await client.get("/accounts", headers=_auth(user))
    assert response.status_code == 403


async def test_get_other_account_404_for_non_admin(client):
    # Ids are guessable, so others get the same answer as for a missing account.
    member = await make_account(Privileges.MEMBER, price=10.0, admin_info="info")

    for viewer in (await make_account(Privileges.USER), await make_account(Privileges.MEMBER)):
        response = await client.get(f"/accounts/{member.id}", headers=_auth(viewer))
        assert response.status_code == 404

    own = await client.get(f"/accounts/{member.id}", headers=_auth(member))
    assert own.status_code == 200
    assert own.json()["admin_info"] == "info"
    assert "admin_notes" not in own.json()


async def test_get_other_account_shows_everything_to_admin(client):
    member = await make_account(Privileges.MEMBER, price=10.0)

    response = await client.get(f"/accounts/{member.id}", headers=_auth(await _admin()))
    body = response.json()
    assert body["email"] == member.email
    assert body["price"] == 10.0
    assert "admin_notes" in body


async def test_get_deleted_account_404_for_non_admin(client):
    viewer = await make_account(Privileges.USER)
    deleted = await make_account(Privileges.USER, deleted=True)

    response = await client.get(f"/accounts/{deleted.id}", headers=_auth(viewer))
    assert response.status_code == 404


# --- admin update ---------------------------------------------------------------------------------


async def test_admin_can_approve_account(client):
    pending = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.PENDING)

    response = await client.patch(
        f"/accounts/{pending.id}",
        json={"approval_status": "approved", "admin_notes": "ok"},
        headers=_auth(await _admin()),
    )
    assert response.status_code == 200, response.text
    assert response.json()["approval_status"] == ApprovalStatus.APPROVED
    assert response.json()["admin_notes"] == "ok"


async def test_update_other_account_forbidden_for_non_admin(client):
    user = await make_account(Privileges.USER)
    other = await make_account(Privileges.USER)

    response = await client.patch(f"/accounts/{other.id}", json={"public_bio": "x"}, headers=_auth(user))
    assert response.status_code == 403


# --- delete ---------------------------------------------------------------------------------------


async def test_account_can_delete_itself(client):
    user = await make_account(Privileges.USER)

    response = await client.delete(f"/accounts/{user.id}", headers=_auth(user))
    assert response.status_code == 204
    refreshed = await Account.get(user.id, with_children=True)
    assert refreshed.deleted is True
    assert refreshed.deleted_at is not None


async def test_cannot_delete_other_account_as_non_admin(client):
    user = await make_account(Privileges.USER)
    other = await make_account(Privileges.USER)

    response = await client.delete(f"/accounts/{other.id}", headers=_auth(user))
    assert response.status_code == 403


async def test_cannot_delete_last_admin(client):
    admin = await _admin()

    response = await client.delete(f"/accounts/{admin.id}", headers=_auth(admin))
    assert response.status_code == 409


async def test_admin_can_be_deleted_when_another_admin_exists(client):
    admin = await _admin()
    second = await make_account(Privileges.ADMIN)

    response = await client.delete(f"/accounts/{admin.id}", headers=_auth(second))
    assert response.status_code == 204


# --- terms of service -----------------------------------------------------------------------------


async def test_account_without_tos_is_blocked_from_other_routes(client):
    user = await make_account(Privileges.USER, tos_agreed=False)

    assert (await client.get("/requests", headers=_auth(user))).status_code == 403
    assert (await client.patch("/accounts/me", json={"public_bio": "x"}, headers=_auth(user))).status_code == 403


async def test_account_without_tos_can_view_itself(client):
    user = await make_account(Privileges.USER, tos_agreed=False)

    response = await client.get("/accounts/me", headers=_auth(user))
    assert response.status_code == 200
    assert response.json()["tos_agreed"] is False


async def test_accept_tos_unlocks_account(client):
    user = await make_account(Privileges.USER, tos_agreed=False)

    response = await client.post("/accounts/me/tos", headers=_auth(user))
    assert response.status_code == 200
    assert response.json()["tos_agreed"] is True
    assert (await client.get("/requests", headers=_auth(user))).status_code == 200


async def test_admin_without_tos_is_blocked_from_admin_routes(client):
    admin = await make_account(Privileges.ADMIN, tos_agreed=False)

    response = await client.get("/accounts", headers=_auth(admin))
    assert response.status_code == 403


async def test_deleted_account_token_stops_working(client):
    user = await make_account(Privileges.USER)
    headers = _auth(user)

    assert (await client.delete(f"/accounts/{user.id}", headers=headers)).status_code == 204
    assert (await client.get("/accounts/me", headers=headers)).status_code == 401
    assert (await client.get("/requests", headers=headers)).status_code == 401


async def test_rejected_account_can_still_be_approved(client):
    rejected = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.REJECTED)

    response = await client.patch(
        f"/accounts/{rejected.id}", json={"approval_status": "approved"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text
    assert response.json()["approval_status"] == ApprovalStatus.APPROVED


async def test_approved_is_final_and_rejected_cannot_go_back_to_pending(client):
    admin = await _admin()
    approved = await make_account(Privileges.USER)
    rejected = await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.REJECTED)

    for account, target in ((approved, "rejected"), (approved, "pending"), (rejected, "pending")):
        response = await client.patch(f"/accounts/{account.id}", json={"approval_status": target}, headers=_auth(admin))
        assert response.status_code == 409, (account.approval_status, target)

    # Other admin fields stay editable on a decided account.
    response = await client.patch(f"/accounts/{approved.id}", json={"admin_notes": "ok"}, headers=_auth(admin))
    assert response.status_code == 200
