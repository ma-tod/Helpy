from app.src.domain.account.models import Account
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.event.models import Event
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


async def _set_flags(**values) -> None:
    flags = await FeatureFlags.get_or_create()
    for key, value in values.items():
        setattr(flags, key, value)
    await flags.save()


async def _subject(label: str = "Math") -> Subject:
    return await Subject(label=label, created_by=await _admin()).insert()


async def _student(owner: Account) -> Student:
    return await Student(name="Kid", gender="diverse", year=5, created_by=owner).insert()


async def _create_request(client, owner: Account, *hours_by_subject) -> dict:
    body = {
        "student_id": str((await _student(owner)).id),
        "subjects": [{"subject_id": str(s.id), "hours": h} for s, h in hours_by_subject],
    }
    response = await client.post("/requests", json=body, headers=_auth(owner))
    assert response.status_code == 201, response.text
    return response.json()


async def _public_request(owner: Account, *hours_by_subject) -> Request:
    return await Request(
        student=await _student(owner),
        subjects=[RequestedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        visibility_status=RequestVisibility.PUBLIC,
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


async def _events(client, path: str, viewer: Account) -> list[dict]:
    response = await client.get(f"{path}/events", headers=_auth(viewer))
    assert response.status_code == 200, response.text
    return response.json()["events"]


def _types(events: list[dict]) -> list[str]:
    return [e["type"] for e in events]


# --- requests -------------------------------------------------------------------------------------


async def test_request_created_and_updated_with_changes(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))

    response = await client.patch(
        f"/requests/{request['id']}", json={"public_info": "after school"}, headers=_auth(owner)
    )
    assert response.status_code == 200, response.text

    events = await _events(client, f"/requests/{request['id']}", owner)
    assert _types(events) == [EventType.REQUEST_CREATED, EventType.REQUEST_UPDATED]
    assert events[1]["data"] == {"changes": {"public_info": {"before": "", "after": "after school"}}}


async def test_update_without_changes_records_nothing(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))

    await client.patch(f"/requests/{request['id']}", json={"public_info": ""}, headers=_auth(owner))

    assert _types(await _events(client, f"/requests/{request['id']}", owner)) == [EventType.REQUEST_CREATED]


async def test_restricted_fields_hidden_in_changes(client):
    math = await _subject()
    admin = await _admin()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))

    await client.patch(
        f"/requests/{request['id']}", json={"admin_notes": "secret", "public_info": "x"}, headers=_auth(admin)
    )

    admin_changes = (await _events(client, f"/requests/{request['id']}", admin))[1]["data"]["changes"]
    assert set(admin_changes) == {"admin_notes", "public_info"}
    owner_changes = (await _events(client, f"/requests/{request['id']}", owner))[1]["data"]["changes"]
    assert set(owner_changes) == {"public_info"}


async def test_changes_of_only_restricted_fields_are_left_out_for_others(client):
    math = await _subject()
    admin = await _admin()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))
    path = f"/requests/{request['id']}"

    await client.patch(path, json={"admin_notes": "secret"}, headers=_auth(admin))

    assert _types(await _events(client, path, owner)) == [EventType.REQUEST_CREATED]
    assert _types(await _events(client, path, admin)) == [EventType.REQUEST_CREATED, EventType.REQUEST_UPDATED]


async def test_seen_by_admin_only_on_first_get_per_admin(client):
    math = await _subject()
    admin = await _admin()
    other_admin = await make_account(Privileges.ADMIN)
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))

    for viewer in (admin, admin, other_admin, owner):
        assert (await client.get(f"/requests/{request['id']}", headers=_auth(viewer))).status_code == 200

    events = await _events(client, f"/requests/{request['id']}", owner)
    assert _types(events) == [
        EventType.REQUEST_CREATED,
        EventType.REQUEST_SEEN_BY_ADMIN,
        EventType.REQUEST_SEEN_BY_ADMIN,
    ]


async def test_timeline_of_foreign_hidden_request_is_not_found(client):
    math = await _subject()
    request = await _create_request(client, await make_account(Privileges.USER), (math, 2))

    response = await client.get(f"/requests/{request['id']}/events", headers=_auth(await make_account()))
    assert response.status_code == 404


async def test_timeline_of_public_request_only_for_owner_and_admins(client):
    # It holds every earlier version of the info text - members only see the current request.
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))
    await client.patch(
        f"/requests/{request['id']}", json={"visibility_status": "public"}, headers=_auth(await _admin())
    )
    member = await make_account(Privileges.MEMBER)

    assert (await client.get(f"/requests/{request['id']}", headers=_auth(member))).status_code == 200
    assert (await client.get(f"/requests/{request['id']}/events", headers=_auth(member))).status_code == 404
    assert (await client.get(f"/requests/{request['id']}/events", headers=_auth(owner))).status_code == 200


# --- feature flags --------------------------------------------------------------------------------


async def test_event_visibility_flag_hides_types_from_non_admins(client):
    math = await _subject()
    admin = await _admin()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))
    await client.get(f"/requests/{request['id']}", headers=_auth(admin))

    visibility = {t: [Privileges.USER] for t in EventType if t != EventType.REQUEST_SEEN_BY_ADMIN}
    response = await client.patch(
        "/settings/feature-flags", json={"event_visibility": visibility}, headers=_auth(admin)
    )
    assert response.status_code == 200, response.text

    assert _types(await _events(client, f"/requests/{request['id']}", owner)) == [EventType.REQUEST_CREATED]
    assert EventType.REQUEST_SEEN_BY_ADMIN in _types(await _events(client, f"/requests/{request['id']}", admin))


async def test_actor_only_shown_to_non_admins_with_flag(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _create_request(client, owner, (math, 2))

    assert "actor_id" not in (await _events(client, f"/requests/{request['id']}", owner))[0]
    assert (await _events(client, f"/requests/{request['id']}", await _admin()))[0]["actor_id"] == str(owner.id)

    await _set_flags(show_event_actors=True)
    assert (await _events(client, f"/requests/{request['id']}", owner))[0]["actor_id"] == str(owner.id)


async def test_feature_flags_expose_event_settings(client):
    body = (await client.get("/settings/feature-flags", headers=_auth(await _admin()))).json()
    assert body["show_event_actors"] is False
    # Reminders are the school's business: admin-only unless the admins share them.
    assert set(body["event_visibility"]) == {t.value for t in EventType} - {EventType.REQUEST_REMINDED}


# --- offers ---------------------------------------------------------------------------------------


async def test_offer_flow_and_side_effects_of_accept(client):
    math = await _subject()
    admin = await _admin()
    owner = await make_account(Privileges.USER)
    request = await _public_request(owner, (math, 4))
    member, competitor = await make_account(Privileges.MEMBER), await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))
    shrunk = await _offer(client, competitor, request, (math, 3))
    await client.post(f"/offers/{offer['id']}/forward", headers=_auth(admin))

    response = await client.post(f"/offers/{offer['id']}/accept", headers=_auth(owner))
    assert response.status_code == 200, response.text
    partnership_id = response.json()["partnership_id"]

    events = await _events(client, f"/offers/{offer['id']}", member)
    assert _types(events) == [EventType.OFFER_CREATED, EventType.OFFER_FORWARDED, EventType.OFFER_ACCEPTED]
    assert events[-1]["data"] == {"partnership_id": partnership_id}

    caused = {"caused_by": {"item_type": EventItemType.OFFER, "item_id": offer["id"]}}
    competitor_events = await _events(client, f"/offers/{shrunk['id']}", admin)
    assert competitor_events[-1]["type"] == EventType.OFFER_SHRUNK
    assert competitor_events[-1]["actor_id"] is None
    assert competitor_events[-1]["data"]["caused_by"] == caused["caused_by"]
    assert competitor_events[-1]["data"]["changes"]["subjects"]["after"] == [{"subject_id": str(math.id), "hours": 2}]

    request_events = await _events(client, f"/requests/{request.id}", admin)
    assert request_events[-1]["type"] == EventType.REQUEST_UPDATED
    assert request_events[-1]["data"]["caused_by"] == caused["caused_by"]

    partnership_events = await _events(client, f"/partnerships/{partnership_id}", admin)
    assert partnership_events == [
        {**partnership_events[0], "type": EventType.PARTNERSHIP_CREATED, "data": {"origin": "offer", **caused}}
    ]


async def test_accept_closing_request_declines_others_and_closes_request(client):
    math = await _subject()
    admin = await _admin()
    request = await _public_request(await make_account(Privileges.USER), (math, 2))
    winner = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    other = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))

    assert (await client.post(f"/offers/{winner['id']}/accept", headers=_auth(admin))).status_code == 200

    other_events = await _events(client, f"/offers/{other['id']}", admin)
    assert other_events[-1]["type"] == EventType.OFFER_DECLINED
    assert other_events[-1]["actor_id"] is None
    closed = (await _events(client, f"/requests/{request.id}", admin))[-1]
    assert closed["type"] == EventType.REQUEST_CLOSED
    assert closed["data"]["successful"] is True


async def test_offer_update_withdraw_resubmit_decline(client):
    math = await _subject()
    admin = await _admin()
    request = await _public_request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))
    path = f"/offers/{offer['id']}"

    await client.patch(path, json={"additional_info": "evenings"}, headers=_auth(member))
    await client.post(f"{path}/withdraw", headers=_auth(member))
    await client.post(f"{path}/resubmit", headers=_auth(member))
    await client.post(f"{path}/decline", headers=_auth(admin))

    events = await _events(client, path, member)
    assert _types(events) == [
        EventType.OFFER_CREATED,
        EventType.OFFER_UPDATED,
        EventType.OFFER_WITHDRAWN,
        EventType.OFFER_RESUBMITTED,
        EventType.OFFER_DECLINED,
    ]
    assert events[1]["data"]["changes"] == {"additional_info": {"before": "", "after": "evenings"}}
    assert events[3]["data"] == {}


async def test_admin_get_offer_records_seen(client):
    math = await _subject()
    request = await _public_request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))

    await client.get(f"/offers/{offer['id']}", headers=_auth(member))
    await client.get(f"/offers/{offer['id']}", headers=_auth(await _admin()))

    assert _types(await _events(client, f"/offers/{offer['id']}", member)) == [
        EventType.OFFER_CREATED,
        EventType.OFFER_SEEN_BY_ADMIN,
    ]


# --- cascading deletes ----------------------------------------------------------------------------


async def test_request_delete_records_events_for_cascade(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _public_request(owner, (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))

    assert (await client.delete(f"/requests/{request.id}", headers=_auth(owner))).status_code == 204

    request_deleted = await Event.find_one(Event.item_id == request.id, Event.type == EventType.REQUEST_DELETED)
    assert request_deleted is not None and request_deleted.data == {}
    offer_deleted = await Event.find_one(Event.type == EventType.OFFER_DELETED)
    assert str(offer_deleted.item_id) == offer["id"]
    assert offer_deleted.data == {"caused_by": {"item_type": "request", "item_id": str(request.id)}}
    assert (await offer_deleted.actor.fetch()).id == owner.id


async def test_account_delete_records_events_with_account_as_cause(client):
    math = await _subject()
    admin = await _admin()
    member = await make_account(Privileges.MEMBER)
    student = await _student(await make_account(Privileges.USER))
    partnership = await Partnership(
        origin=PartnershipOrigin.DIRECT,
        student=student,
        member=member,
        subjects=[PartnershipSubject(subject=math, hours=2)],
        created_by=admin,
    ).insert()

    assert (await client.delete(f"/accounts/{member.id}", headers=_auth(admin))).status_code == 204

    event = await Event.find_one(Event.item_id == partnership.id, Event.type == EventType.PARTNERSHIP_DELETED)
    assert event.data == {"caused_by": {"item_type": "account", "item_id": str(member.id)}}


# --- partnerships & drafts ------------------------------------------------------------------------


async def test_partnership_created_subjects_changed_ended(client):
    math, art = await _subject(), await _subject("Art")
    admin = await _admin()
    member = await make_account(Privileges.MEMBER)
    student = await _student(await make_account(Privileges.USER))
    body = {
        "student_id": str(student.id),
        "member_id": str(member.id),
        "subjects": [{"subject_id": str(math.id), "hours": 2}],
    }
    partnership = (await client.post("/partnerships", json=body, headers=_auth(admin))).json()
    path = f"/partnerships/{partnership['id']}"

    await client.patch(path, json={"subjects": [{"subject_id": str(art.id), "hours": 1}]}, headers=_auth(admin))
    await client.patch(path, json={"admin_notes": "secret"}, headers=_auth(admin))
    await client.post(f"{path}/end", json={"end_reason": "moved away"}, headers=_auth(member))

    notes_changed = (await _events(client, path, admin))[2]
    assert notes_changed["type"] == EventType.PARTNERSHIP_NOTES_CHANGED
    assert notes_changed["data"] == {"changes": {"admin_notes": {"before": "", "after": "secret"}}}
    events = await _events(client, path, member)
    assert _types(events) == [
        EventType.PARTNERSHIP_CREATED,
        EventType.PARTNERSHIP_SUBJECTS_CHANGED,
        EventType.PARTNERSHIP_ENDED,
    ]
    assert events[0]["data"] == {"origin": "direct"}
    assert events[1]["data"]["changes"]["subjects"] == {
        "before": [{"subject_id": str(math.id), "hours": 2}],
        "after": [{"subject_id": str(art.id), "hours": 1}],
    }
    assert events[2]["data"] == {"end_reason": "moved away"}


async def test_draft_events_and_partnership_links_back_via_event(client):
    math = await _subject()
    admin = await _admin()
    member = await make_account(Privileges.MEMBER)
    body = {
        "student_name": "Kid",
        "student_year": 5,
        "student_gender": "diverse",
        "subjects": [{"subject_id": str(math.id), "hours": 2}],
    }
    draft = (await client.post("/partnership-drafts", json=body, headers=_auth(member))).json()
    path = f"/partnership-drafts/{draft['id']}"
    await client.patch(path, json={"student_year": 6}, headers=_auth(member))
    accepted = (await client.post(f"{path}/accept", json={}, headers=_auth(admin))).json()

    events = await _events(client, path, member)
    assert _types(events) == [EventType.DRAFT_CREATED, EventType.DRAFT_UPDATED, EventType.DRAFT_ACCEPTED]
    assert events[1]["data"]["changes"] == {"student_year": {"before": 5, "after": 6}}
    assert events[2]["data"] == {"partnership_id": accepted["partnership_id"]}

    partnership_events = await _events(client, f"/partnerships/{accepted['partnership_id']}", admin)
    assert partnership_events[0]["data"] == {
        "origin": "draft",
        "caused_by": {"item_type": "draft", "item_id": draft["id"]},
    }
