from app.config import DEFAULT_ADMIN_CONFIG
from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.new_request_recipients import NewRequestRecipients
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.offer.models import Offer
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject, Subject
from test.conftest import make_account, token_for

ADMIN = DEFAULT_ADMIN_CONFIG.email


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


def _auth(account: Account) -> dict:
    return {"Authorization": f"Bearer {token_for(account)}"}


def _text(mail) -> str:
    return mail.get_body(("plain",)).get_content()


def _by_recipient(outbox) -> dict:
    return {mail["To"]: mail for mail in outbox}


async def _subject(label: str = "Math") -> Subject:
    return await Subject(label=label, created_by=await _admin()).insert()


async def _tutor(*subjects: Subject, **overrides) -> Account:
    return await make_account(Privileges.MEMBER, subjects=list(subjects), **overrides)


async def _request(owner: Account, *hours_by_subject, public: bool = True, student: str = "Emil") -> Request:
    kid = await Student(name=student, gender="male", year=5, created_by=owner).insert()
    return await Request(
        student=kid,
        subjects=[RequestedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        visibility_status=RequestVisibility.PUBLIC if public else RequestVisibility.HIDDEN,
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()


async def _offer(client, member: Account, request: Request, *hours_by_subject) -> dict:
    body = {
        "request_id": str(request.id),
        "subjects": [{"subject_id": str(s.id), "hours": h} for s, h in hours_by_subject],
    }
    response = await client.post("/offers", json=body, headers=_auth(member))
    assert response.status_code == 201, response.text
    return response.json()


async def _publish(client, request: Request) -> None:
    response = await client.patch(
        f"/requests/{request.id}", json={"visibility_status": "public"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text


# --- 1: new request for the tutors ----------------------------------------------------------------


async def test_publishing_mails_the_tutors_with_a_requested_subject(client, outbox):
    math, latin = await _subject("Math"), await _subject("Latin")
    matching = await _tutor(math, name="Jonas")
    await _tutor(latin)  # other subject
    await _tutor(math, approval_status=ApprovalStatus.PENDING)  # can't log in yet
    await _tutor(math, email_verified=False)
    await _tutor(math, deleted=True)
    request = await _request(await make_account(Privileges.USER), (math, 4), public=False)

    await _publish(client, request)

    [mail] = outbox
    assert mail["To"] == matching.email
    assert mail["Subject"] == "Neue Anfrage: Math, Jahrgang 5"
    assert "Hallo Jonas," in _text(mail)
    assert "für einen Jungen aus Jahrgang 5: Math (4 Stunden pro Woche)" in _text(mail)
    assert "/find-requests" in _text(mail)
    assert "Emil" not in _text(mail)  # the student stays anonymous
    assert (await Request.get(request.id)).last_notified_at is not None


async def test_publishing_can_mail_every_tutor(client, outbox):
    flags = await FeatureFlags.get_or_create()
    flags.new_request_recipients = NewRequestRecipients.ALL
    await flags.save()
    math, latin = await _subject("Math"), await _subject("Latin")
    tutors = {(await _tutor(math)).email, (await _tutor(latin)).email, (await _tutor()).email}
    request = await _request(await make_account(Privileges.USER), (math, 4), public=False)

    await _publish(client, request)
    assert {m["To"] for m in outbox} == tutors


async def test_publishing_again_mails_nobody(client, outbox):
    math = await _subject()
    await _tutor(math)
    request = await _request(await make_account(Privileges.USER), (math, 4), public=False)
    await _publish(client, request)

    await client.patch(f"/requests/{request.id}", json={"visibility_status": "hidden"}, headers=_auth(await _admin()))
    await _publish(client, request)
    assert len(outbox) == 1


async def test_editing_a_request_published_before_mails_nobody(client, outbox):
    math = await _subject()
    await _tutor(math)
    request = await _request(await make_account(Privileges.USER), (math, 4))  # public, never notified

    await client.patch(f"/requests/{request.id}", json={"admin_notes": "ok"}, headers=_auth(await _admin()))
    await client.patch(f"/requests/{request.id}", json={"visibility_status": "public"}, headers=_auth(await _admin()))
    assert outbox == []


# --- 4: new request for the admins ----------------------------------------------------------------


async def test_new_request_by_a_parent_mails_the_admins(client, outbox):
    math = await _subject()
    parent = await make_account(Privileges.USER, name="Sabine")
    student = await Student(name="Emil", gender="male", year=5, created_by=parent).insert()

    body = {"student_id": str(student.id), "subjects": [{"subject_id": str(math.id), "hours": 2}]}
    response = await client.post("/requests", json=body, headers=_auth(parent))
    assert response.status_code == 201, response.text

    [mail] = outbox
    assert mail["To"] == ADMIN
    assert mail["Subject"] == "Neue Anfrage zum Prüfen"
    assert "Sabine" in _text(mail)
    assert f"/admin/requests/{response.json()['id']}" in _text(mail)


async def test_new_request_by_an_admin_mails_nobody(client, outbox):
    math = await _subject()
    admin = await _admin()
    student = await Student(name="Emil", gender="male", year=5, created_by=admin).insert()

    body = {"student_id": str(student.id), "subjects": [{"subject_id": str(math.id), "hours": 2}]}
    assert (await client.post("/requests", json=body, headers=_auth(admin))).status_code == 201
    assert outbox == []


# --- 2: new offer ---------------------------------------------------------------------------------


async def test_new_and_resubmitted_offers_mail_the_admins(client, outbox):
    math = await _subject()
    tutor = await _tutor(math, name="Jonas")
    request = await _request(await make_account(Privileges.USER), (math, 4))

    offer = await _offer(client, tutor, request, (math, 2))
    [mail] = outbox
    assert mail["To"] == ADMIN
    assert mail["Subject"] == "Neues Angebot zum Prüfen"
    assert "Jonas hat ein Angebot" in _text(mail)
    assert f"/admin/requests/{request.id}" in _text(mail)

    await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(tutor))
    assert (await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(tutor))).status_code == 200
    assert "wieder eingereicht" in _text(outbox[1])


async def test_forwarding_mails_the_request_owner(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    parent = await make_account(Privileges.USER, name="Sabine")
    request = await _request(parent, (math, 4), student="Emil")
    offer = await _offer(client, tutor, request, (math, 2))
    outbox.clear()

    response = await client.post(
        f"/offers/{offer['id']}/forward", json={"member_message": "Call Mrs Krüger"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text

    [mail] = outbox
    assert mail["To"] == parent.email
    assert mail["Subject"] == "Ein Angebot für Emil"
    assert "/offers" in _text(mail)
    assert "Call Mrs Krüger" not in _text(mail)


async def test_forwarding_without_a_body_still_works(client, outbox):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    offer = await _offer(client, await _tutor(math), request, (math, 2))

    response = await client.post(f"/offers/{offer['id']}/forward", headers=_auth(await _admin()))
    assert response.status_code == 200, response.text
    assert response.json()["member_message"] == ""


# --- the text for the tutor -----------------------------------------------------------------------


async def test_text_for_the_tutor_is_hidden_from_the_parents(client):
    math = await _subject()
    tutor = await _tutor(math)
    parent = await make_account(Privileges.USER)
    request = await _request(parent, (math, 4))
    offer = await _offer(client, tutor, request, (math, 2))
    await client.post(
        f"/offers/{offer['id']}/forward", json={"member_message": "Call Mrs Krüger"}, headers=_auth(await _admin())
    )

    for viewer in (await _admin(), tutor):
        assert (await client.get(f"/offers/{offer['id']}", headers=_auth(viewer))).json()["member_message"] == (
            "Call Mrs Krüger"
        )
        events = (await client.get(f"/offers/{offer['id']}/events", headers=_auth(viewer))).json()["events"]
        forwarded = next(e for e in events if e["type"] == "offer.forwarded")
        assert forwarded["data"]["member_message"] == "Call Mrs Krüger"

    assert "member_message" not in (await client.get(f"/offers/{offer['id']}", headers=_auth(parent))).json()
    events = (await client.get(f"/offers/{offer['id']}/events", headers=_auth(parent))).json()["events"]
    forwarded = next(e for e in events if e["type"] == "offer.forwarded")
    assert "member_message" not in forwarded["data"]


async def test_text_for_the_tutor_is_limited(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    offer = await _offer(client, await _tutor(math), request, (math, 2))

    response = await client.post(
        f"/offers/{offer['id']}/forward", json={"member_message": "x" * 2001}, headers=_auth(await _admin())
    )
    assert response.status_code == 422


# --- 3: new partnership ---------------------------------------------------------------------------


async def test_parent_accepting_mails_both_with_the_text_from_forwarding(client, outbox):
    math = await _subject()
    tutor = await _tutor(math, name="Jonas")
    parent = await make_account(Privileges.USER, name="Sabine")
    request = await _request(parent, (math, 4), student="Emil")
    offer = await _offer(client, tutor, request, (math, 4))
    await client.post(
        f"/offers/{offer['id']}/forward", json={"member_message": "Call Mrs Krüger"}, headers=_auth(await _admin())
    )
    outbox.clear()

    response = await client.post(f"/offers/{offer['id']}/accept", headers=_auth(parent))
    assert response.status_code == 200, response.text
    partnership_id = response.json()["partnership_id"]

    mails = _by_recipient(outbox)
    assert set(mails) == {tutor.email, parent.email}  # the parent did it, and gets one too
    assert mails[tutor.email]["Subject"] == "Neue Nachhilfe-Partnerschaft"
    assert "du gibst jetzt Emil Nachhilfe" in _text(mails[tutor.email])
    assert "Call Mrs Krüger" in _text(mails[tutor.email])
    assert f"/partnerships/{partnership_id}" in _text(mails[tutor.email])
    assert "Emil bekommt jetzt Nachhilfe" in _text(mails[parent.email])
    assert "Call Mrs Krüger" not in _text(mails[parent.email])


async def test_admin_text_on_accepting_replaces_the_one_from_forwarding(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    request = await _request(await make_account(Privileges.USER), (math, 4))
    offer = await _offer(client, tutor, request, (math, 4))
    await client.post(f"/offers/{offer['id']}/forward", json={"member_message": "old"}, headers=_auth(await _admin()))

    response = await client.post(
        f"/offers/{offer['id']}/accept", json={"member_message": "new text"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text
    text = _text(_by_recipient(outbox)[tutor.email])
    assert "new text" in text and "old" not in text

    events = (await client.get(f"/offers/{offer['id']}/events", headers=_auth(tutor))).json()["events"]
    accepted = next(e for e in events if e["type"] == "offer.accepted")
    assert accepted["data"]["member_message"] == "new text"


async def test_only_admins_write_a_text_for_the_tutor(client):
    math = await _subject()
    parent = await make_account(Privileges.USER)
    request = await _request(parent, (math, 4))
    offer = await _offer(client, await _tutor(math), request, (math, 4))
    await client.post(f"/offers/{offer['id']}/forward", headers=_auth(await _admin()))

    response = await client.post(f"/offers/{offer['id']}/accept", json={"member_message": "hi"}, headers=_auth(parent))
    assert response.status_code == 403
    assert (await Offer.get(offer["id"])).status == OfferStatus.FORWARDED


async def test_accepting_a_report_mails_the_tutor_and_the_school(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    body = {
        "student_name": "Lena",
        "student_year": 8,
        "student_gender": "female",
        "subjects": [{"subject_id": str(math.id), "hours": 2}],
        "info": "",
    }
    draft = (await client.post("/partnership-drafts", json=body, headers=_auth(tutor))).json()
    outbox.clear()

    response = await client.post(
        f"/partnership-drafts/{draft['id']}/accept", json={"member_message": "Welcome"}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text
    partnership_id = response.json()["partnership_id"]

    mails = _by_recipient(outbox)
    assert "Welcome" in _text(mails[tutor.email])
    # The new student belongs to the admin, who gets the admin's link.
    assert f"/admin/partnerships/{partnership_id}" in _text(mails[ADMIN])


async def test_direct_partnership_mails_both_and_hides_the_text_from_the_parents(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    parent = await make_account(Privileges.USER)
    student = await Student(name="Emil", gender="male", year=5, created_by=parent).insert()

    body = {
        "student_id": str(student.id),
        "member_id": str(tutor.id),
        "subjects": [{"subject_id": str(math.id), "hours": 2}],
        "member_message": "Mondays at 3",
    }
    response = await client.post("/partnerships", json=body, headers=_auth(await _admin()))
    assert response.status_code == 201, response.text

    mails = _by_recipient(outbox)
    assert set(mails) == {tutor.email, parent.email}
    assert "Mondays at 3" in _text(mails[tutor.email])

    url = f"/partnerships/{response.json()['id']}/events"
    tutor_events = (await client.get(url, headers=_auth(tutor))).json()["events"]
    assert tutor_events[0]["data"]["member_message"] == "Mondays at 3"
    parent_events = (await client.get(url, headers=_auth(parent))).json()["events"]
    assert "member_message" not in parent_events[0]["data"]


# --- 5: the tutor's offer changed -----------------------------------------------------------------


async def test_accepting_tells_the_other_tutors_their_offer_changed(client, outbox):
    math = await _subject()
    winner, shrunk, untouched = await _tutor(math), await _tutor(math), await _tutor(math)
    request = await _request(await make_account(Privileges.USER), (math, 4))
    accepted = await _offer(client, winner, request, (math, 3))
    shrunk_offer = await _offer(client, shrunk, request, (math, 2))
    await _offer(client, untouched, request, (math, 1))
    # Leaves 1 hour: the 2-hour offer shrinks to 1, the 1-hour offer still fits.
    outbox.clear()

    await client.post(f"/offers/{accepted['id']}/accept", headers=_auth(await _admin()))

    mails = _by_recipient(outbox)
    assert mails[shrunk.email]["Subject"] == "Dein Angebot hat sich geändert"
    assert f"/my-offers/{shrunk_offer['id']}" in _text(mails[shrunk.email])
    assert untouched.email not in mails
    assert mails[winner.email]["Subject"] == "Neue Nachhilfe-Partnerschaft"  # no "changed" mail on top


async def test_declining_and_closing_tell_the_tutor(client, outbox):
    math = await _subject()
    first, second = await _tutor(math), await _tutor(math)
    request = await _request(await make_account(Privileges.USER), (math, 4))
    offer = await _offer(client, first, request, (math, 2))
    await _offer(client, second, request, (math, 2))
    outbox.clear()

    await client.post(f"/offers/{offer['id']}/decline", headers=_auth(await _admin()))
    assert [m["To"] for m in outbox] == [first.email]

    outbox.clear()
    response = await client.post(
        f"/requests/{request.id}/close", json={"successful": False}, headers=_auth(await _admin())
    )
    assert response.status_code == 200, response.text
    assert [m["To"] for m in outbox] == [second.email]
    assert outbox[0]["Subject"] == "Dein Angebot hat sich geändert"


async def test_deleting_the_request_tells_tutors_with_an_offer_in_play(client, outbox):
    math = await _subject()
    active, withdrawn = await _tutor(math), await _tutor(math)
    parent = await make_account(Privileges.USER)
    request = await _request(parent, (math, 4))
    await _offer(client, active, request, (math, 2))
    gone = await _offer(client, withdrawn, request, (math, 2))
    await client.post(f"/offers/{gone['id']}/withdraw", headers=_auth(withdrawn))
    outbox.clear()

    assert (await client.delete(f"/requests/{request.id}", headers=_auth(parent))).status_code == 204
    [mail] = outbox
    assert mail["To"] == active.email
    assert mail["Subject"] == "Dein Angebot wurde entfernt"


async def test_deleting_the_student_tells_the_tutors_too(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    parent = await make_account(Privileges.USER)
    request = await _request(parent, (math, 4))
    await _offer(client, tutor, request, (math, 2))
    outbox.clear()

    student_id = link_id((await Request.get(request.id)).student)
    assert (await client.delete(f"/students/{student_id}", headers=_auth(parent))).status_code == 204
    assert [m["To"] for m in outbox] == [tutor.email]


async def test_deleting_an_account_with_its_students_tells_the_tutors(client, outbox):
    math = await _subject()
    tutor = await _tutor(math)
    parent = await make_account(Privileges.USER)
    request = await _request(parent, (math, 4))
    await _offer(client, tutor, request, (math, 2))
    outbox.clear()

    student_id = link_id((await Request.get(request.id)).student)
    response = await client.delete(
        f"/accounts/{parent.id}", params={"delete_students": [str(student_id)]}, headers=_auth(await _admin())
    )
    assert response.status_code == 204, response.text
    assert [m["To"] for m in outbox] == [tutor.email]
