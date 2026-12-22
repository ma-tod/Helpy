from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges
from app.src.domain.offer.models import Offer, OfferedSubject
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject, Subject
from test.conftest import make_account, token_for


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


def _body(**overrides) -> dict:
    body = {"name": "Kid", "gender": "diverse", "year": 5}
    body.update(overrides)
    return body


async def _student(created_by: Account, **overrides) -> Student:
    return await Student(name="Kid", gender="diverse", year=5, created_by=created_by, **overrides).insert()


async def _request_with_offer_and_partnership(student: Student, member: Account) -> tuple[Request, Offer, Partnership]:
    admin = await _admin()
    subject = await Subject(label="Math", created_by=admin).insert()
    request = await Request(
        student=student,
        subjects=[RequestedSubject(subject=subject, hours=2)],
        public_info="",
        admin_notes="",
        created_by=student.created_by,
    ).insert()
    offer = await Offer(
        request=request, member=member, subjects=[OfferedSubject(subject=subject, hours=2)], price=0
    ).insert()
    partnership = await Partnership(
        request=request,
        offer=offer,
        student=student,
        member=member,
        subjects=[PartnershipSubject(subject=subject, hours=2)],
        created_by=admin,
    ).insert()
    return request, offer, partnership


# --- create ---------------------------------------------------------------------------------------


async def test_user_and_member_are_always_linked(client):
    for privileges in (Privileges.USER, Privileges.MEMBER):
        account = await make_account(privileges)
        response = await client.post("/students", json=_body(link_to_me=False), headers=_auth(account))
        assert response.status_code == 201, response.text
        assert response.json()["account_id"] == str(account.id)
        assert response.json()["created_by"] == str(account.id)


async def test_teacher_and_admin_link_only_when_asked(client):
    teacher = await make_account(Privileges.TEACHER)
    for account in (teacher, await _admin()):
        unlinked = await client.post("/students", json=_body(), headers=_auth(account))
        assert unlinked.json()["account_id"] is None

        linked = await client.post("/students", json=_body(link_to_me=True), headers=_auth(account))
        assert linked.json()["account_id"] == str(account.id)


async def test_create_requires_year(client):
    user = await make_account(Privileges.USER)
    body = _body()
    del body["year"]
    response = await client.post("/students", json=body, headers=_auth(user))
    assert response.status_code == 422


# --- visibility -----------------------------------------------------------------------------------


async def test_list_shows_only_own_students_for_non_admin(client):
    user = await make_account(Privileges.USER)
    own = await _student(user)
    await _student(await _admin())

    response = await client.get("/students", headers=_auth(user))
    assert [s["id"] for s in response.json()["students"]] == [str(own.id)]
    assert "admin_notes" not in response.json()["students"][0]


async def test_list_shows_all_for_admin_and_linked_filter_narrows(client):
    admin = await _admin()
    user = await make_account(Privileges.USER)
    await _student(user)
    linked_to_admin = await _student(admin, account=admin)
    await _student(admin)

    everything = await client.get("/students", headers=_auth(admin))
    assert len(everything.json()["students"]) == 3

    linked = await client.get("/students?linked=true", headers=_auth(admin))
    assert [s["id"] for s in linked.json()["students"]] == [str(linked_to_admin.id)]


async def test_get_someone_elses_student_is_404(client):
    user = await make_account(Privileges.USER)
    other = await _student(await make_account(Privileges.USER))

    response = await client.get(f"/students/{other.id}", headers=_auth(user))
    assert response.status_code == 404


# --- update ---------------------------------------------------------------------------------------


async def test_owner_can_update_but_not_admin_notes(client):
    user = await make_account(Privileges.USER)
    student = await _student(user)

    ok = await client.patch(f"/students/{student.id}", json={"year": 6}, headers=_auth(user))
    assert ok.status_code == 200
    assert ok.json()["year"] == 6

    forbidden = await client.patch(f"/students/{student.id}", json={"admin_notes": "x"}, headers=_auth(user))
    assert forbidden.status_code == 403


async def test_owner_can_remove_the_email_again(client):
    user = await make_account(Privileges.USER)
    student = await _student(user)
    set_ = await client.patch(f"/students/{student.id}", json={"email": "kid@school.de"}, headers=_auth(user))
    assert set_.json()["email"] == "kid@school.de"

    # Other nulls still mean "leave as is".
    response = await client.patch(f"/students/{student.id}", json={"email": None, "name": None}, headers=_auth(user))
    assert response.status_code == 200, response.text
    assert response.json()["email"] is None
    assert response.json()["name"] == student.name


async def test_admin_can_set_admin_notes(client):
    admin = await _admin()
    student = await _student(await make_account(Privileges.USER))

    response = await client.patch(f"/students/{student.id}", json={"admin_notes": "note"}, headers=_auth(admin))
    assert response.status_code == 200
    assert response.json()["admin_notes"] == "note"


# --- delete / cascade -----------------------------------------------------------------------------


async def test_delete_student_cascades_to_requests_offers_partnerships(client):
    user = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    student = await _student(user)
    request, offer, partnership = await _request_with_offer_and_partnership(student, member)
    untouched_student = await _student(user)
    untouched_request, untouched_offer, _ = await _request_with_offer_and_partnership(untouched_student, member)

    response = await client.delete(f"/students/{student.id}", headers=_auth(user))
    assert response.status_code == 204

    for doc in (
        await Student.get(student.id),
        await Request.get(request.id),
        await Offer.get(offer.id),
        await Partnership.get(partnership.id),
    ):
        assert doc.deleted is True
        assert doc.deleted_at is not None
    assert (await Request.get(untouched_request.id)).deleted is False
    assert (await Offer.get(untouched_offer.id)).deleted is False


async def test_delete_someone_elses_student_is_404(client):
    user = await make_account(Privileges.USER)
    other = await _student(await make_account(Privileges.USER))

    response = await client.delete(f"/students/{other.id}", headers=_auth(user))
    assert response.status_code == 404


async def test_delete_request_takes_its_offers_but_keeps_the_partnership(client):
    user = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    request, offer, partnership = await _request_with_offer_and_partnership(await _student(user), member)

    response = await client.delete(f"/requests/{request.id}", headers=_auth(user))
    assert response.status_code == 204
    assert (await Offer.get(offer.id)).deleted is True
    assert (await Partnership.get(partnership.id)).deleted is False


async def test_delete_member_account_cascades_to_offers_and_partnerships(client):
    user = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    request, offer, partnership = await _request_with_offer_and_partnership(await _student(user), member)

    response = await client.delete(f"/accounts/{member.id}", headers=_auth(member))
    assert response.status_code == 204
    assert (await Offer.get(offer.id)).deleted is True
    assert (await Partnership.get(partnership.id)).deleted is True
    assert (await Request.get(request.id)).deleted is False


async def test_delete_account_deletes_only_chosen_students(client):
    user = await make_account(Privileges.USER)
    member = await make_account(Privileges.MEMBER)
    chosen = await _student(user)
    kept = await _student(user)
    chosen_request, chosen_offer, _ = await _request_with_offer_and_partnership(chosen, member)
    kept_request, _, _ = await _request_with_offer_and_partnership(kept, member)

    response = await client.delete(f"/accounts/{user.id}?delete_students={chosen.id}", headers=_auth(user))
    assert response.status_code == 204
    assert (await Student.get(chosen.id)).deleted is True
    assert (await Request.get(chosen_request.id)).deleted is True
    assert (await Offer.get(chosen_offer.id)).deleted is True
    assert (await Student.get(kept.id)).deleted is False
    assert (await Request.get(kept_request.id)).deleted is False


async def test_delete_account_rejects_foreign_student_and_deletes_nothing(client):
    user = await make_account(Privileges.USER)
    own = await _student(user)
    foreign = await _student(await make_account(Privileges.USER))

    response = await client.delete(
        f"/accounts/{user.id}?delete_students={own.id}&delete_students={foreign.id}", headers=_auth(user)
    )
    assert response.status_code == 404
    assert (await Account.get(user.id, with_children=True)).deleted is False
    assert (await Student.get(own.id)).deleted is False
    assert (await Student.get(foreign.id)).deleted is False
