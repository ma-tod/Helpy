from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.subject.models import Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def test_create_subject_allowed_for_admin(client):
    admin = await _admin()

    response = await client.post("/subjects", json={"label": "Math"}, headers=_auth(admin))
    assert response.status_code == 201, response.text
    assert response.json()["label"] == "Math"
    assert response.json()["active"] is True


async def test_create_subject_forbidden_for_non_admin(client):
    user = await make_account(Privileges.USER)

    response = await client.post("/subjects", json={"label": "Math"}, headers=_auth(user))
    assert response.status_code == 403


async def test_list_subjects_hides_inactive_for_non_admin(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    active = await Subject(label="Math", created_by=admin).insert()
    inactive = await Subject(label="Latin", active=False, created_by=admin).insert()

    response = await client.get("/subjects", headers=_auth(user))
    assert response.status_code == 200
    ids = {s["id"] for s in response.json()}
    assert ids == {str(active.id)}
    assert str(inactive.id) not in ids


async def test_list_subjects_shows_inactive_for_admin(client):
    admin = await _admin()
    active = await Subject(label="Math", created_by=admin).insert()
    inactive = await Subject(label="Latin", active=False, created_by=admin).insert()

    response = await client.get("/subjects", headers=_auth(admin))
    assert response.status_code == 200
    ids = {s["id"] for s in response.json()}
    assert ids == {str(active.id), str(inactive.id)}


async def test_get_subject_404_for_missing(client):
    admin = await _admin()
    response = await client.get("/subjects/507f1f77bcf86cd799439011", headers=_auth(admin))
    assert response.status_code == 404


async def test_get_subject_404_for_inactive_as_non_admin(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    inactive = await Subject(label="Latin", active=False, created_by=admin).insert()

    response = await client.get(f"/subjects/{inactive.id}", headers=_auth(user))
    assert response.status_code == 404


async def test_get_subject_visible_for_admin_when_inactive(client):
    admin = await _admin()
    inactive = await Subject(label="Latin", active=False, created_by=admin).insert()

    response = await client.get(f"/subjects/{inactive.id}", headers=_auth(admin))
    assert response.status_code == 200
    assert response.json()["active"] is False


async def test_update_subject_allowed_for_admin(client):
    admin = await _admin()
    subject = await Subject(label="Math", created_by=admin).insert()

    response = await client.patch(f"/subjects/{subject.id}", json={"active": False}, headers=_auth(admin))
    assert response.status_code == 200
    assert response.json()["active"] is False


async def test_update_subject_forbidden_for_non_admin(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    subject = await Subject(label="Math", created_by=admin).insert()

    response = await client.patch(f"/subjects/{subject.id}", json={"active": False}, headers=_auth(user))
    assert response.status_code == 403


async def test_update_subject_ignores_explicit_null(client):
    admin = await _admin()
    subject = await Subject(label="Math", created_by=admin).insert()

    response = await client.patch(f"/subjects/{subject.id}", json={"label": None, "active": None}, headers=_auth(admin))
    assert response.status_code == 200
    fetched = await client.get(f"/subjects/{subject.id}", headers=_auth(admin))
    assert fetched.json()["label"] == "Math" and fetched.json()["active"] is True
