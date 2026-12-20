import pytest

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.partnership_status import PartnershipStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject, Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


async def _subject(label: str = "Math", **extra) -> Subject:
    return await Subject(label=label, created_by=await _admin(), **extra).insert()


async def _student(owner: Account, **extra) -> Student:
    return await Student(name="Kid", gender="diverse", year=5, created_by=owner, **extra).insert()


async def _partnership(student: Student, member: Account, subject: Subject, hours: float = 2) -> Partnership:
    return await Partnership(
        origin=PartnershipOrigin.DIRECT,
        student=student,
        member=member,
        subjects=[PartnershipSubject(subject=subject, hours=hours)],
        created_by=await _admin(),
    ).insert()


async def _set_flags(**values) -> None:
    flags = await FeatureFlags.get_or_create()
    for key, value in values.items():
        setattr(flags, key, value)
    await flags.save()


def _create_body(student: Student, member: Account, *hours_by_subject) -> dict:
    return {
        "student_id": str(student.id),
        "member_id": str(member.id),
        "subjects": [{"subject_id": str(s.id), "hours": h} for s, h in hours_by_subject],
    }


# --- create (admin, direct) -----------------------------------------------------------------------


async def test_admin_creates_direct_partnership(client):
    math = await _subject()
    student = await _student(await make_account(Privileges.USER))
    member = await make_account(Privileges.MEMBER)

    response = await client.post(
        "/partnerships", json=_create_body(student, member, (math, 3)), headers=_auth(await _admin())
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["origin"] == PartnershipOrigin.DIRECT
    assert body["request_id"] is None and body["offer_id"] is None
    assert body["price"] is None
    assert body["status"] == PartnershipStatus.ACTIVE
    assert body["student"]["id"] == str(student.id)
    assert body["member"]["id"] == str(member.id)
    assert body["subjects"] == [{"subject_id": str(math.id), "hours": 3}]


async def test_create_forbidden_for_non_admin(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    student = await _student(member)

    response = await client.post("/partnerships", json=_create_body(student, member, (math, 3)), headers=_auth(member))
    assert response.status_code == 403


async def test_create_requires_approved_member(client):
    math = await _subject()
    student = await _student(await make_account(Privileges.USER))
    admin = await _admin()

    for not_a_member in (
        await make_account(Privileges.USER),
        await make_account(Privileges.MEMBER, approval_status=ApprovalStatus.PENDING),
        await make_account(Privileges.MEMBER, deleted=True),
    ):
        response = await client.post(
            "/partnerships", json=_create_body(student, not_a_member, (math, 1)), headers=_auth(admin)
        )
        assert response.status_code == 404, not_a_member.privileges


async def test_create_rejects_duplicate_and_inactive_subjects(client):
    math = await _subject()
    latin = await _subject("Latin", active=False)
    student = await _student(await make_account(Privileges.USER))
    member = await make_account(Privileges.MEMBER)
    admin = await _admin()

    duplicate = await client.post(
        "/partnerships", json=_create_body(student, member, (math, 1), (math, 2)), headers=_auth(admin)
    )
    assert duplicate.status_code == 422
    inactive = await client.post("/partnerships", json=_create_body(student, member, (latin, 1)), headers=_auth(admin))
    assert inactive.status_code == 404


# --- visibility -----------------------------------------------------------------------------------


async def test_parties_see_partnership_others_dont(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    stranger = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(owner), member, math)

    for party in (owner, member, await _admin()):
        assert (await client.get(f"/partnerships/{partnership.id}", headers=_auth(party))).status_code == 200
        assert [p["id"] for p in (await client.get("/partnerships", headers=_auth(party))).json()["partnerships"]] == [
            str(partnership.id)
        ]
    assert (await client.get(f"/partnerships/{partnership.id}", headers=_auth(stranger))).status_code == 404
    assert (await client.get("/partnerships", headers=_auth(stranger))).json()["partnerships"] == []


async def test_contacts_hidden_without_flag(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(owner, email="kid@school.de"), member, math)
    await _set_flags(visible_contacts=False)

    body = (await client.get(f"/partnerships/{partnership.id}", headers=_auth(member))).json()
    assert body["student"]["name"] == "Kid"
    assert body["member"]["email"] == member.email
    assert "email" not in body["student"]
    assert "email" not in body["student_owner"]

    admin_body = (await client.get(f"/partnerships/{partnership.id}", headers=_auth(await _admin()))).json()
    assert admin_body["student"]["email"] == "kid@school.de"
    assert admin_body["student_owner"]["email"] == owner.email


async def test_contacts_visible_with_flag(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(owner, email="kid@school.de"), member, math)
    await _set_flags(visible_contacts=True)

    body = (await client.get(f"/partnerships/{partnership.id}", headers=_auth(member))).json()
    assert body["student"]["email"] == "kid@school.de"
    assert body["student_owner"]["email"] == owner.email


# --- update / end / delete ------------------------------------------------------------------------


async def test_admin_can_change_subjects_while_active(client):
    math, latin = await _subject(), await _subject("Latin")
    partnership = await _partnership(await _student(await make_account()), await make_account(Privileges.MEMBER), math)
    admin = await _admin()

    response = await client.patch(
        f"/partnerships/{partnership.id}",
        json={"subjects": [{"subject_id": str(latin.id), "hours": 5}]},
        headers=_auth(admin),
    )
    assert response.status_code == 200, response.text
    assert response.json()["subjects"] == [{"subject_id": str(latin.id), "hours": 5}]


async def test_update_forbidden_for_parties(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(await make_account()), member, math)

    response = await client.patch(
        f"/partnerships/{partnership.id}",
        json={"subjects": [{"subject_id": str(math.id), "hours": 5}]},
        headers=_auth(member),
    )
    assert response.status_code == 403


async def test_parties_and_admin_can_end(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)

    for ender in (owner, member, await _admin()):
        partnership = await _partnership(await _student(owner), member, math)
        response = await client.post(
            f"/partnerships/{partnership.id}/end", json={"end_reason": "done"}, headers=_auth(ender)
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["status"] == PartnershipStatus.ENDED
        # Who ended/created it (account ids) is for admins only.
        if ender.isAdmin:
            assert body["ended_by"] == str(ender.id)
        else:
            assert "ended_by" not in body and "created_by" not in body
        assert body["end_reason"] == "done"
        assert body["ended_at"] is not None


async def test_end_requires_reason_and_is_final(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(await make_account()), member, math)

    assert (
        await client.post(f"/partnerships/{partnership.id}/end", json={"end_reason": ""}, headers=_auth(member))
    ).status_code == 422
    await client.post(f"/partnerships/{partnership.id}/end", json={"end_reason": "done"}, headers=_auth(member))
    again = await client.post(f"/partnerships/{partnership.id}/end", json={"end_reason": "x"}, headers=_auth(member))
    assert again.status_code == 409
    patched = await client.patch(
        f"/partnerships/{partnership.id}",
        json={"subjects": [{"subject_id": str(math.id), "hours": 1}]},
        headers=_auth(await _admin()),
    )
    assert patched.status_code == 409


async def test_stranger_cannot_end(client):
    math = await _subject()
    partnership = await _partnership(await _student(await make_account()), await make_account(Privileges.MEMBER), math)
    stranger = await make_account(Privileges.USER)

    response = await client.post(
        f"/partnerships/{partnership.id}/end", json={"end_reason": "x"}, headers=_auth(stranger)
    )
    assert response.status_code == 404


async def test_admin_soft_deletes(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(await make_account()), member, math)

    assert (await client.delete(f"/partnerships/{partnership.id}", headers=_auth(member))).status_code == 403
    assert (await client.delete(f"/partnerships/{partnership.id}", headers=_auth(await _admin()))).status_code == 204
    assert (await Partnership.get(partnership.id)).deleted is True
    assert (await client.get(f"/partnerships/{partnership.id}", headers=_auth(await _admin()))).status_code == 404


# --- integration with offers / deletion -----------------------------------------------------------


async def test_accept_returns_partnership_id(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    student = await _student(owner)
    request = await Request(
        student=student,
        subjects=[RequestedSubject(subject=math, hours=2)],
        visibility_status=RequestVisibility.PUBLIC,
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()
    member = await make_account(Privileges.MEMBER)
    offer = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}]},
        headers=_auth(member),
    )

    accepted = await client.post(f"/offers/{offer.json()['id']}/accept", headers=_auth(await _admin()))
    partnership_id = accepted.json()["partnership_id"]
    body = (await client.get(f"/partnerships/{partnership_id}", headers=_auth(member))).json()
    assert body["origin"] == PartnershipOrigin.OFFER
    assert body["request_id"] == str(request.id)
    assert body["offer_id"] == offer.json()["id"]


async def test_partnership_keeps_the_agreed_price_for_the_owner(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await Request(
        student=await _student(owner),
        subjects=[RequestedSubject(subject=math, hours=2)],
        visibility_status=RequestVisibility.PUBLIC,
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()
    offer = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}], "price": 14},
        headers=_auth(await make_account(Privileges.MEMBER)),
    )
    await client.post(f"/offers/{offer.json()['id']}/forward", headers=_auth(await _admin()))
    accepted = await client.post(f"/offers/{offer.json()['id']}/accept", headers=_auth(owner))

    # Once decided, the owner works with the partnership: it carries the price, the offer itself is no longer shown.
    body = (await client.get(f"/partnerships/{accepted.json()['partnership_id']}", headers=_auth(owner))).json()
    assert body["price"] == 14
    assert (await client.get(f"/offers/{offer.json()['id']}", headers=_auth(owner))).status_code == 404


async def test_deleting_student_deletes_partnerships_without_open_request(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    student = await _student(owner)
    direct = await _partnership(student, await make_account(Privileges.MEMBER), math)

    response = await client.delete(f"/students/{student.id}", headers=_auth(owner))
    assert response.status_code == 204
    assert (await Partnership.get(direct.id)).deleted is True


# --- deleting the request or student / lesson minutes ---------------------------------------------


async def _accepted(client, owner: Account, requested: float, offered: float) -> tuple[Request, dict]:
    """A public request of `owner` with one offer accepted by an admin -> (request, accept response)."""
    admin, math = await _admin(), await _subject()
    request = await Request(
        student=await _student(owner),
        subjects=[RequestedSubject(subject=math, hours=requested)],
        visibility_status=RequestVisibility.PUBLIC,
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()
    offer = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id), "hours": offered}]},
        headers=_auth(await make_account(Privileges.MEMBER)),
    )
    accepted = await client.post(f"/offers/{offer.json()['id']}/accept", headers=_auth(admin))
    assert accepted.status_code == 200, accepted.text
    return request, accepted.json()


@pytest.mark.parametrize("requested", [2, 4], ids=["fully placed", "partly placed"])
async def test_deleting_a_request_keeps_its_partnership(client, requested):
    owner = await make_account(Privileges.USER)
    request, accepted = await _accepted(client, owner, requested=requested, offered=2)

    assert (await client.delete(f"/requests/{request.id}", headers=_auth(owner))).status_code == 204

    assert (await client.get(f"/requests/{request.id}", headers=_auth(owner))).status_code == 404
    partnership = await client.get(f"/partnerships/{accepted['partnership_id']}", headers=_auth(owner))
    assert partnership.status_code == 200
    assert partnership.json()["status"] == PartnershipStatus.ACTIVE


async def test_deleting_student_also_deletes_partnership_of_closed_request(client):
    owner = await make_account(Privileges.USER)
    request, accepted = await _accepted(client, owner, requested=2, offered=2)

    assert (await client.delete(f"/students/{link_id(request.student)}", headers=_auth(owner))).status_code == 204
    assert (await Partnership.get(accepted["partnership_id"])).deleted is True
    assert (await Request.get(request.id)).deleted is True


async def test_partnership_keeps_the_lesson_minutes_it_started_with(client):
    admin, owner = await _admin(), await make_account(Privileges.USER)
    await _set_flags(lesson_minutes=60)
    _, accepted = await _accepted(client, owner, requested=2, offered=2)
    member, math = await make_account(Privileges.MEMBER), await _subject("Latin")
    direct = await client.post(
        "/partnerships", json=_create_body(await _student(owner), member, (math, 1)), headers=_auth(admin)
    )
    assert direct.json()["lesson_minutes"] == 60

    await _set_flags(lesson_minutes=90)

    for partnership_id in (accepted["partnership_id"], direct.json()["id"]):
        response = await client.get(f"/partnerships/{partnership_id}", headers=_auth(owner))
        assert response.json()["lesson_minutes"] == 60


async def test_admin_notes_are_for_admins_only_and_stay_editable(client):
    owner, member = await make_account(), await make_account(Privileges.MEMBER)
    partnership = await _partnership(await _student(owner), member, await _subject())
    path, admin = f"/partnerships/{partnership.id}", await _admin()

    response = await client.patch(path, json={"admin_notes": "Called."}, headers=_auth(admin))
    assert response.status_code == 200, response.text
    assert response.json()["admin_notes"] == "Called."
    assert response.json()["subjects"][0]["hours"] == 2
    for party in (owner, member):
        assert "admin_notes" not in (await client.get(path, headers=_auth(party))).json()
        listed = (await client.get("/partnerships", headers=_auth(party))).json()["partnerships"]
        assert "admin_notes" not in listed[0]
        ended = await client.patch(path, json={"admin_notes": "x"}, headers=_auth(party))
        assert ended.status_code == 403

    # Once ended, only the notes.
    await client.post(f"{path}/end", json={"end_reason": "done"}, headers=_auth(admin))
    subjects = [{"subject_id": str(link_id(partnership.subjects[0].subject)), "hours": 1}]
    response = await client.patch(path, json={"admin_notes": "x", "subjects": subjects}, headers=_auth(admin))
    assert response.status_code == 409
    response = await client.patch(path, json={"admin_notes": ""}, headers=_auth(admin))
    assert response.json()["admin_notes"] == ""
    too_long = await client.patch(path, json={"admin_notes": "x" * 301}, headers=_auth(admin))
    assert too_long.status_code == 422
