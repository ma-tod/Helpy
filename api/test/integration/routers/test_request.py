import pytest
from beanie.exceptions import RevisionIdWasChanged

from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


async def _student(created_by: Account) -> Student:
    return await Student(name="Student", gender=created_by.gender, year=5, created_by=created_by).insert()


async def _subject(created_by: Account) -> Subject:
    return await Subject(label="Math", created_by=created_by).insert()


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _create_request(client, creator: Account, subject: Subject, **overrides) -> dict:
    """Creates a request through the API for a fresh student owned by `creator` (students are private to it)."""
    student = await _student(creator)
    payload = {
        "student_id": str(student.id),
        "subjects": [{"subject_id": str(subject.id), "hours": 1}],
        "public_info": "",
    }
    payload.update(overrides)
    response = await client.post("/requests", json=payload, headers=_auth(creator))
    assert response.status_code == 201, response.text
    return response.json()


async def test_create_request_allowed_for_user_privilege(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    student = await _student(user)
    subject = await _subject(admin)

    response = await client.post(
        "/requests",
        json={"student_id": str(student.id), "subjects": [{"subject_id": str(subject.id), "hours": 1}]},
        headers=_auth(user),
    )
    assert response.status_code == 201, response.text
    assert response.json()["student_id"] == str(student.id)


async def test_create_request_allowed_for_member_privilege(client):
    admin = await _admin()
    member = await make_account(Privileges.MEMBER)
    subject = await _subject(admin)

    await _create_request(client, member, subject)


async def test_create_request_404_for_someone_elses_student(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    foreign_student = await _student(admin)
    subject = await _subject(admin)

    response = await client.post(
        "/requests",
        json={"student_id": str(foreign_student.id), "subjects": [{"subject_id": str(subject.id), "hours": 1}]},
        headers=_auth(user),
    )
    assert response.status_code == 404


async def test_create_request_404_for_missing_student(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    subject = await _subject(admin)

    response = await client.post(
        "/requests",
        json={
            "student_id": "507f1f77bcf86cd799439011",
            "subjects": [{"subject_id": str(subject.id), "hours": 1}],
            "public_info": "",
        },
        headers=_auth(user),
    )
    assert response.status_code == 404


async def test_list_requests_scopes_visibility_for_non_admin(client):
    admin = await _admin()
    account_a = await make_account(Privileges.USER, email="a@example.com")
    account_b = await make_account(Privileges.USER, email="b@example.com")
    subject = await _subject(admin)

    hidden_by_a = await _create_request(client, account_a, subject)
    public_by_b = await _create_request(client, account_b, subject)
    await _create_request(client, account_b, subject)  # hidden_by_b - a must not see this

    # promote public_by_b to PUBLIC directly (create_request has no visibility_status input)
    from app.src.domain.request.models import Request

    public_request = await Request.get(public_by_b["id"])
    public_request.visibility_status = RequestVisibility.PUBLIC
    await public_request.save()

    # Parents only see their own; members see the public ones (to make offers).
    response = await client.get("/requests", headers=_auth(account_a))
    assert response.status_code == 200
    ids = {r["id"] for r in response.json()["requests"]}
    assert ids == {hidden_by_a["id"]}

    member = await make_account(Privileges.MEMBER, email="m@example.com")
    listed = (await client.get("/requests", headers=_auth(member))).json()["requests"]
    assert [r["id"] for r in listed] == [public_by_b["id"]]
    assert "student_id" not in listed[0]
    # Year and gender let tutors see whether a request suits them.
    assert listed[0]["student_year"] == 5
    assert listed[0]["student_gender"] == account_b.gender
    # The name only once the school allows it.
    assert "student_name" not in listed[0]
    flags = await FeatureFlags.get_or_create()
    flags.anonymize_student_names = False
    await flags.save()
    listed = (await client.get("/requests", headers=_auth(member))).json()["requests"]
    assert listed[0]["student_name"] == "Student"


async def test_owner_and_admins_always_see_the_student_name(client):
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, await _subject(owner))
    assert request["student_name"] == "Student"
    admin = await make_account(Privileges.ADMIN)
    response = await client.get(f"/requests/{request['id']}", headers=_auth(admin))
    assert response.json()["student_name"] == "Student"


async def test_list_requests_admin_sees_everything(client):
    admin = await _admin()
    account_a = await make_account(Privileges.USER, email="a@example.com")
    account_b = await make_account(Privileges.USER, email="b@example.com")
    subject = await _subject(admin)

    req_a = await _create_request(client, account_a, subject)
    req_b = await _create_request(client, account_b, subject)

    response = await client.get("/requests", headers=_auth(admin))
    assert response.status_code == 200
    ids = {r["id"] for r in response.json()["requests"]}
    assert ids == {req_a["id"], req_b["id"]}


async def test_get_request_404_for_missing(client):
    admin = await _admin()
    response = await client.get("/requests/507f1f77bcf86cd799439011", headers=_auth(admin))
    assert response.status_code == 404


async def test_get_request_404_for_hidden_non_owner(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    stranger = await make_account(Privileges.USER, email="stranger@example.com")
    subject = await _subject(admin)

    created = await _create_request(client, owner, subject)

    # Same as for a missing request: strangers don't learn it exists.
    response = await client.get(f"/requests/{created['id']}", headers=_auth(stranger))
    assert response.status_code == 404


async def test_update_request_owner_can_update(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.patch(f"/requests/{created['id']}", json={"public_info": "updated"}, headers=_auth(owner))
    assert response.status_code == 200
    assert response.json()["public_info"] == "updated"


async def test_update_request_forbidden_for_non_owner_non_admin(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    stranger = await make_account(Privileges.USER, email="stranger@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.patch(
        f"/requests/{created['id']}", json={"public_info": "hijacked"}, headers=_auth(stranger)
    )
    assert response.status_code == 404

    # A member may see it once it's public, but not change it.
    await _store(created["id"], visibility_status=RequestVisibility.PUBLIC)
    member = await make_account(Privileges.MEMBER, email="member@example.com")
    response = await client.patch(f"/requests/{created['id']}", json={"public_info": "hijacked"}, headers=_auth(member))
    assert response.status_code == 403


async def test_update_request_forbidden_for_owner_setting_admin_only_field(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.patch(
        f"/requests/{created['id']}", json={"visibility_status": "public"}, headers=_auth(owner)
    )
    assert response.status_code == 403


async def test_update_request_admin_can_set_admin_only_field(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.patch(
        f"/requests/{created['id']}", json={"visibility_status": "public"}, headers=_auth(admin)
    )
    assert response.status_code == 200
    assert response.json()["visibility_status"] == "public"


async def test_update_request_ignores_explicit_null_for_non_nullable_fields(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER)
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject, public_info="info")

    for body in ({"public_info": None}, {"subjects": None}, {"visibility_status": None}):
        response = await client.patch(f"/requests/{created['id']}", json=body, headers=_auth(admin))
        assert response.status_code == 200, (body, response.text)

    # Still loadable and unchanged - a stored null would make every later read fail.
    fetched = (await client.get(f"/requests/{created['id']}", headers=_auth(admin))).json()
    assert fetched["public_info"] == "info"
    assert fetched["subjects"] == created["subjects"]
    assert fetched["visibility_status"] == RequestVisibility.HIDDEN


async def test_update_request_admin_can_reset_successful_to_null(client):
    admin = await _admin()
    created = await _create_request(client, await make_account(Privileges.USER), await _subject(admin))
    await client.patch(f"/requests/{created['id']}", json={"successful": False}, headers=_auth(admin))

    response = await client.patch(f"/requests/{created['id']}", json={"successful": None}, headers=_auth(admin))
    assert response.status_code == 200
    assert response.json()["successful"] is None


async def test_request_save_fails_when_changed_since_loaded(client):
    admin = await _admin()
    created = await _create_request(client, await make_account(Privileges.USER), await _subject(admin))
    stale = await Request.get(created["id"])

    await client.patch(f"/requests/{created['id']}", json={"public_info": "first"}, headers=_auth(admin))
    stale.public_info = "second"
    with pytest.raises(RevisionIdWasChanged):
        await stale.save()


async def test_delete_request_owner_can_delete(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.delete(f"/requests/{created['id']}", headers=_auth(owner))
    assert response.status_code == 204

    get_response = await client.get(f"/requests/{created['id']}", headers=_auth(owner))
    assert get_response.status_code == 404


async def test_delete_request_admin_can_delete_any_request(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.delete(f"/requests/{created['id']}", headers=_auth(admin))
    assert response.status_code == 204


async def test_delete_request_forbidden_for_non_owner_non_admin(client):
    admin = await _admin()
    owner = await make_account(Privileges.USER, email="owner@example.com")
    stranger = await make_account(Privileges.USER, email="stranger@example.com")
    subject = await _subject(admin)
    created = await _create_request(client, owner, subject)

    response = await client.delete(f"/requests/{created['id']}", headers=_auth(stranger))
    assert response.status_code == 404

    await _store(created["id"], visibility_status=RequestVisibility.PUBLIC)
    member = await make_account(Privileges.MEMBER, email="member@example.com")
    assert (await client.delete(f"/requests/{created['id']}", headers=_auth(member))).status_code == 403


# --- own requests ---------------------------------------------------------------------------------


async def _store(request_id: str, **values) -> Request:
    request = await Request.get(request_id)
    for field, value in values.items():
        setattr(request, field, value)
    return await request.save()


async def test_is_own_tells_own_from_public_requests(client):
    owner, other = await make_account(Privileges.USER), await make_account(Privileges.USER)
    subject = await _subject(await _admin())
    own = await _create_request(client, owner, subject)
    foreign = await _create_request(client, other, subject)
    await _store(foreign["id"], visibility_status=RequestVisibility.PUBLIC)
    assert own["is_own"] is True

    listed = (await client.get("/requests", headers=_auth(owner))).json()["requests"]
    assert {r["id"]: r["is_own"] for r in listed} == {own["id"]: True}
    assert listed[0]["student_id"] == own["student_id"]

    member = await make_account(Privileges.MEMBER)
    seen_by_member = (await client.get("/requests", headers=_auth(member))).json()["requests"]
    assert {r["id"]: r["is_own"] for r in seen_by_member} == {foreign["id"]: False}
    assert all("created_by" not in r and "student_id" not in r for r in seen_by_member)

    only_own = (await client.get("/requests?own=true", headers=_auth(owner))).json()["requests"]
    assert [r["id"] for r in only_own] == [own["id"]]


async def test_own_filter_also_applies_to_admins(client):
    admin = await _admin()
    subject = await _subject(admin)
    own = await _create_request(client, admin, subject)
    await _create_request(client, await make_account(Privileges.USER), subject)

    listed = (await client.get("/requests?own=true", headers=_auth(admin))).json()["requests"]
    assert [r["id"] for r in listed] == [own["id"]]


# --- closed requests ------------------------------------------------------------------------------


async def test_closed_request_stays_visible_to_owner_and_admin_only(client):
    admin, owner = await _admin(), await make_account(Privileges.USER)
    stranger = await make_account(Privileges.MEMBER)
    created = await _create_request(client, owner, await _subject(admin))
    await _store(created["id"], visibility_status=RequestVisibility.PUBLIC, closed=True, successful=True)

    for viewer in (owner, admin):
        listed = (await client.get("/requests", headers=_auth(viewer))).json()["requests"]
        assert [(r["id"], r["closed"], r["successful"]) for r in listed] == [(created["id"], True, True)]
        assert (await client.get(f"/requests/{created['id']}", headers=_auth(viewer))).status_code == 200

    assert (await client.get("/requests", headers=_auth(stranger))).json()["requests"] == []
    assert (await client.get(f"/requests/{created['id']}", headers=_auth(stranger))).status_code == 404


async def test_closed_request_only_accepts_admin_notes(client):
    admin, owner = await _admin(), await make_account(Privileges.USER)
    created = await _create_request(client, owner, await _subject(admin))
    await _store(created["id"], closed=True, successful=True)
    url = f"/requests/{created['id']}"

    assert (await client.patch(url, json={"public_info": "new"}, headers=_auth(owner))).status_code == 409
    for body in ({"public_info": "new"}, {"successful": None}, {"admin_notes": "x", "visibility_status": "public"}):
        assert (await client.patch(url, json=body, headers=_auth(admin))).status_code == 409

    response = await client.patch(url, json={"admin_notes": "done"}, headers=_auth(admin))
    assert response.status_code == 200
    assert response.json()["admin_notes"] == "done"
