from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.subject.models import Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _range(min_year: int, max_year: int) -> None:
    flags = await FeatureFlags.get_or_create()
    flags.min_year, flags.max_year = min_year, max_year
    await flags.save()


def _student(year: int) -> dict:
    return {"name": "Emil", "gender": "male", "year": year}


async def test_admins_set_the_range_but_min_cant_exceed_max(client):
    auth = _auth(await _admin())
    response = await client.patch("/settings/feature-flags", json={"min_year": 7, "max_year": 10}, headers=auth)
    assert (response.json()["min_year"], response.json()["max_year"]) == (7, 10)
    assert (await client.patch("/settings/feature-flags", json={"min_year": 11}, headers=auth)).status_code == 422
    assert (await client.patch("/settings/feature-flags", json={"max_year": 16}, headers=auth)).status_code == 422
    assert (await FeatureFlags.get_or_create()).min_year == 7


async def test_students_need_a_year_in_the_range(client):
    await _range(5, 10)
    auth = _auth(await make_account(Privileges.USER))
    assert (await client.post("/students", json=_student(4), headers=auth)).status_code == 422
    assert (await client.post("/students", json=_student(11), headers=auth)).status_code == 422
    created = await client.post("/students", json=_student(10), headers=auth)
    assert created.status_code == 201

    path = f"/students/{created.json()['id']}"
    assert (await client.patch(path, json={"year": 11}, headers=auth)).status_code == 422
    # Only a changed year is checked, so other changes still work after the range shrank - also when a form sends
    # the old year back.
    await _range(5, 9)
    assert (await client.patch(path, json={"name": "Emil B."}, headers=auth)).status_code == 200
    assert (await client.patch(path, json={"name": "Emil C.", "year": 10}, headers=auth)).status_code == 200


async def test_reports_need_a_student_year_in_the_range(client):
    await _range(5, 10)
    member = _auth(await make_account(Privileges.MEMBER))
    math = await Subject(label="Math", created_by=await _admin()).insert()
    body = {
        "student_name": "Lena",
        "student_year": 12,
        "student_gender": "female",
        "subjects": [{"subject_id": str(math.id), "hours": 1}],
    }
    assert (await client.post("/partnership-drafts", json=body, headers=member)).status_code == 422
    created = await client.post("/partnership-drafts", json={**body, "student_year": 10}, headers=member)
    assert created.status_code == 201, created.text
    path = f"/partnership-drafts/{created.json()['id']}"
    assert (await client.patch(path, json={"student_year": 4}, headers=member)).status_code == 422
    await _range(5, 9)
    assert (await client.patch(path, json={"student_year": 10}, headers=member)).status_code == 200


async def test_tutors_can_be_from_outside_the_school(client):
    await _range(5, 10)
    admin = _auth(await _admin())
    body = {
        "name": "Former Student",
        "email": "former@example.com",
        "password": "password123",
        "gender": "diverse",
        "privileges": "member",
        "year": None,
    }
    created = await client.post("/accounts", json=body, headers=admin)
    assert created.status_code == 201, created.text
    assert created.json()["year"] is None
    assert (
        await client.post("/accounts", json={**body, "email": "x@example.com", "year": 12}, headers=admin)
    ).status_code == 422

    # In the own profile too: a tutor leaves the school (null), or comes back into a year in the range.
    tutor = await make_account(Privileges.MEMBER, year=8)
    auth = _auth(tutor)
    assert (await client.patch("/accounts/me", json={"year": 11}, headers=auth)).status_code == 422
    assert (await client.patch("/accounts/me", json={"year": None}, headers=auth)).json()["year"] is None
    assert (await client.patch("/accounts/me", json={"year": 9}, headers=auth)).json()["year"] == 9
    await _range(5, 8)
    assert (await client.patch("/accounts/me", json={"year": 9}, headers=auth)).status_code == 200


async def test_a_null_year_is_ignored_for_other_accounts(client):
    auth = _auth(await make_account(Privileges.USER))
    response = await client.patch("/accounts/me", json={"year": None, "name": "Sabine"}, headers=auth)
    assert response.status_code == 200, response.text
    assert response.json()["year"] is None and response.json()["name"] == "Sabine"
