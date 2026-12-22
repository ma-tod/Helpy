from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.draft_status import DraftStatus
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.privileges import Privileges
from app.src.domain.draft.models import PartnershipDraft
from app.src.domain.partnership.models import Partnership
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _subject(label: str = "Math", **extra) -> Subject:
    return await Subject(label=label, created_by=await _admin(), **extra).insert()


def _body(*hours_by_subject, **overrides) -> dict:
    body = {
        "student_name": "Lena",
        "student_year": 8,
        "student_gender": "female",
        "student_email": "lena@school.de",
        "subjects": [{"subject_id": str(s.id), "hours": h} for s, h in hours_by_subject],
        "info": "since September, weekly",
    }
    body.update(overrides)
    return body


async def _draft(client, member: Account, *hours_by_subject, **overrides) -> dict:
    response = await client.post(
        "/partnership-drafts", json=_body(*hours_by_subject, **overrides), headers=_auth(member)
    )
    assert response.status_code == 201, response.text
    return response.json()


# --- create ---------------------------------------------------------------------------------------


async def test_member_submits_draft(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)

    body = await _draft(client, member, (math, 2))
    assert body["status"] == DraftStatus.PENDING
    assert body["member_id"] == str(member.id)
    assert body["student_name"] == "Lena"
    assert body["subjects"] == [{"subject_id": str(math.id), "hours": 2}]
    assert body["partnership_id"] is None


async def test_only_members_can_submit(client):
    math = await _subject()
    user = await make_account(Privileges.USER)

    response = await client.post("/partnership-drafts", json=_body((math, 2)), headers=_auth(user))
    assert response.status_code == 403


async def test_submit_rejects_duplicate_and_inactive_subjects(client):
    math = await _subject()
    latin = await _subject("Latin", active=False)
    member = await make_account(Privileges.MEMBER)

    duplicate = await client.post("/partnership-drafts", json=_body((math, 1), (math, 2)), headers=_auth(member))
    assert duplicate.status_code == 422
    inactive = await client.post("/partnership-drafts", json=_body((latin, 1)), headers=_auth(member))
    assert inactive.status_code == 404


# --- visibility -----------------------------------------------------------------------------------


async def test_member_sees_own_drafts_admin_sees_all(client):
    math = await _subject()
    member, other = await make_account(Privileges.MEMBER), await make_account(Privileges.MEMBER)
    own = await _draft(client, member, (math, 2))
    foreign = await _draft(client, other, (math, 1))

    listed = await client.get("/partnership-drafts", headers=_auth(member))
    assert [d["id"] for d in listed.json()["drafts"]] == [own["id"]]
    assert (await client.get(f"/partnership-drafts/{foreign['id']}", headers=_auth(member))).status_code == 404

    admin_listed = await client.get("/partnership-drafts?status=pending", headers=_auth(await _admin()))
    assert {d["id"] for d in admin_listed.json()["drafts"]} == {own["id"], foreign["id"]}


# --- update / withdraw ----------------------------------------------------------------------------


async def test_member_updates_own_pending_draft(client):
    math, latin = await _subject(), await _subject("Latin")
    member = await make_account(Privileges.MEMBER)
    draft = await _draft(client, member, (math, 2))

    response = await client.patch(
        f"/partnership-drafts/{draft['id']}",
        json={"student_year": 9, "subjects": [{"subject_id": str(latin.id), "hours": 3}]},
        headers=_auth(member),
    )
    assert response.status_code == 200, response.text
    assert response.json()["student_year"] == 9
    assert response.json()["subjects"] == [{"subject_id": str(latin.id), "hours": 3}]


async def test_withdrawn_draft_is_final(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    draft = await _draft(client, member, (math, 2))

    withdrawn = await client.post(f"/partnership-drafts/{draft['id']}/withdraw", headers=_auth(member))
    assert withdrawn.json()["status"] == DraftStatus.WITHDRAWN
    assert (
        await client.patch(f"/partnership-drafts/{draft['id']}", json={"info": "x"}, headers=_auth(member))
    ).status_code == 409
    accept = await client.post(f"/partnership-drafts/{draft['id']}/accept", json={}, headers=_auth(await _admin()))
    assert accept.status_code == 409


async def test_admin_cannot_update_or_withdraw_members_draft(client):
    math = await _subject()
    draft = await _draft(client, await make_account(Privileges.MEMBER), (math, 2))
    admin = await _admin()

    assert (
        await client.patch(f"/partnership-drafts/{draft['id']}", json={"info": "x"}, headers=_auth(admin))
    ).status_code == 403
    assert (await client.post(f"/partnership-drafts/{draft['id']}/withdraw", headers=_auth(admin))).status_code == 403


# --- accept / decline -----------------------------------------------------------------------------


async def test_accept_creates_student_and_partnership(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    draft = await _draft(client, member, (math, 2))
    admin = await _admin()

    response = await client.post(f"/partnership-drafts/{draft['id']}/accept", json={}, headers=_auth(admin))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == DraftStatus.ACCEPTED
    assert body["responded_by"] == str(admin.id)

    partnership = await Partnership.get(body["partnership_id"])
    assert partnership.origin == PartnershipOrigin.DRAFT
    assert link_id(partnership.member) == member.id
    assert [(link_id(s.subject), s.hours) for s in partnership.subjects] == [(math.id, 2)]

    student = await Student.get(link_id(partnership.student))
    assert (student.name, student.year, student.email) == ("Lena", 8, "lena@school.de")
    assert link_id(student.created_by) == admin.id
    assert student.account is None

    # The member sees the new partnership like any other.
    assert (await client.get(f"/partnerships/{partnership.id}", headers=_auth(member))).status_code == 200

    # Which admin decided is admin-only, like a partnership's created_by.
    seen = (await client.get(f"/partnership-drafts/{draft['id']}", headers=_auth(member))).json()
    assert "responded_by" not in seen
    assert "responded_by" not in (await client.get("/partnership-drafts", headers=_auth(member))).json()["drafts"][0]


async def test_accept_with_existing_student(client):
    math = await _subject()
    parent = await make_account(Privileges.USER)
    existing = await Student(name="Lena", gender="female", year=8, created_by=parent).insert()
    draft = await _draft(client, await make_account(Privileges.MEMBER), (math, 2))

    response = await client.post(
        f"/partnership-drafts/{draft['id']}/accept",
        json={"student_id": str(existing.id)},
        headers=_auth(await _admin()),
    )
    assert response.status_code == 200, response.text
    partnership = await Partnership.get(response.json()["partnership_id"])
    assert link_id(partnership.student) == existing.id
    assert await Student.find({"name": "Lena"}).count() == 1  # no duplicate created
    # The existing student's owner is a party to the new partnership.
    assert (await client.get(f"/partnerships/{partnership.id}", headers=_auth(parent))).status_code == 200


async def test_accept_with_missing_student_is_404(client):
    math = await _subject()
    draft = await _draft(client, await make_account(Privileges.MEMBER), (math, 2))

    response = await client.post(
        f"/partnership-drafts/{draft['id']}/accept",
        json={"student_id": "507f1f77bcf86cd799439011"},
        headers=_auth(await _admin()),
    )
    assert response.status_code == 404
    assert (await PartnershipDraft.get(draft["id"])).status == DraftStatus.PENDING


async def test_admin_declines(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    draft = await _draft(client, member, (math, 2))

    assert (await client.post(f"/partnership-drafts/{draft['id']}/decline", headers=_auth(member))).status_code == 403
    response = await client.post(f"/partnership-drafts/{draft['id']}/decline", headers=_auth(await _admin()))
    assert response.json()["status"] == DraftStatus.DECLINED
    assert await Partnership.find_one({}) is None


async def test_deleting_member_deletes_drafts(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    draft = await _draft(client, member, (math, 2))

    assert (await client.delete(f"/accounts/{member.id}", headers=_auth(member))).status_code == 204
    assert (await PartnershipDraft.get(draft["id"])).deleted is True


async def test_accepted_draft_takes_the_current_lesson_minutes(client):
    flags = await FeatureFlags.get_or_create()
    flags.lesson_minutes = 60
    await flags.save()
    draft = await _draft(client, await make_account(Privileges.MEMBER), (await _subject(), 1))

    accepted = await client.post(f"/partnership-drafts/{draft['id']}/accept", json={}, headers=_auth(await _admin()))
    assert (await Partnership.get(accepted.json()["partnership_id"])).lesson_minutes == 60
