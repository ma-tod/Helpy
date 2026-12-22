from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership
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


async def _request(owner: Account, *hours_by_subject: tuple[Subject, float], public: bool = True) -> Request:
    student = await Student(name="Kid", gender="diverse", year=5, created_by=owner).insert()
    return await Request(
        student=student,
        subjects=[RequestedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        visibility_status=RequestVisibility.PUBLIC if public else RequestVisibility.HIDDEN,
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()


async def _offer(client, member: Account, request: Request, *hours_by_subject, **extra) -> dict:
    body = {
        "request_id": str(request.id),
        "subjects": [{"subject_id": str(s.id), "hours": h} for s, h in hours_by_subject],
        **extra,
    }
    response = await client.post("/offers", json=body, headers=_auth(member))
    assert response.status_code == 201, response.text
    return response.json()


# --- create ---------------------------------------------------------------------------------------


async def test_member_can_offer_on_public_request(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)

    body = await _offer(client, member, request, (math, 2), price=15)
    assert body["status"] == OfferStatus.PENDING
    assert body["subjects"] == [{"subject_id": str(math.id), "hours": 2}]
    assert body["price"] == 15


async def test_only_members_can_offer(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    user = await make_account(Privileges.USER)

    response = await client.post(
        "/offers", json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}]}, headers=_auth(user)
    )
    assert response.status_code == 403


async def test_cannot_offer_on_hidden_request(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4), public=False)
    member = await make_account(Privileges.MEMBER)

    response = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}]},
        headers=_auth(member),
    )
    assert response.status_code == 404


async def test_cannot_offer_on_own_request(client):
    math = await _subject()
    member = await make_account(Privileges.MEMBER)
    request = await _request(member, (math, 4))

    response = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}]},
        headers=_auth(member),
    )
    assert response.status_code == 403


async def test_second_open_offer_on_same_request_rejected(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    await _offer(client, member, request, (math, 2))

    response = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id), "hours": 1}]},
        headers=_auth(member),
    )
    assert response.status_code == 409


async def test_offer_rejects_unrequested_subject_and_excess_hours(client):
    math, latin = await _subject("Math"), await _subject("Latin")
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)

    for subjects in ([{"subject_id": str(latin.id)}], [{"subject_id": str(math.id), "hours": 5}]):
        response = await client.post(
            "/offers", json={"request_id": str(request.id), "subjects": subjects}, headers=_auth(member)
        )
        assert response.status_code == 422, subjects


async def test_hours_default_to_requested_and_respect_flag(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)

    await _set_flags(allow_member_hours=False)
    rejected = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id), "hours": 2}]},
        headers=_auth(member),
    )
    assert rejected.status_code == 422

    body = await _offer(client, member, request, (math, None))
    assert body["subjects"][0]["hours"] == 4


async def test_price_respects_flag(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    await _set_flags(allow_member_price=False)

    response = await client.post(
        "/offers",
        json={"request_id": str(request.id), "subjects": [{"subject_id": str(math.id)}], "price": 10},
        headers=_auth(member),
    )
    assert response.status_code == 422


# --- visibility -----------------------------------------------------------------------------------


async def test_request_owner_sees_only_forwarded_offers_with_price(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    pending = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2), price=10)
    member = await make_account(Privileges.MEMBER, name="Jonas", public_bio="Maths in 12b")
    forwarded = await _offer(client, member, request, (math, 2), price=12)
    await client.post(f"/offers/{forwarded['id']}/forward", headers=_auth(await _admin()))

    listed = await client.get("/offers", headers=_auth(owner))
    assert [o["id"] for o in listed.json()["offers"]] == [forwarded["id"]]
    assert listed.json()["offers"][0]["price"] == 12
    # Who offers comes with the offer - the owner can't read the member's account.
    assert listed.json()["offers"][0]["member"] == {"name": "Jonas", "public_bio": "Maths in 12b"}
    single = await client.get(f"/offers/{forwarded['id']}", headers=_auth(owner))
    assert single.json()["member"]["name"] == "Jonas"
    assert (await client.get(f"/offers/{pending['id']}", headers=_auth(owner))).status_code == 404


async def test_other_member_cannot_see_offer(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    other = await make_account(Privileges.MEMBER)

    assert (await client.get(f"/offers/{offer['id']}", headers=_auth(other))).status_code == 404
    assert (await client.get("/offers", headers=_auth(other))).json()["offers"] == []


# --- update / withdraw ----------------------------------------------------------------------------


async def test_member_can_update_own_pending_offer(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))

    response = await client.patch(
        f"/offers/{offer['id']}",
        json={"subjects": [{"subject_id": str(math.id), "hours": 3}], "additional_info": "evenings"},
        headers=_auth(member),
    )
    assert response.status_code == 200, response.text
    assert response.json()["subjects"][0]["hours"] == 3
    assert response.json()["additional_info"] == "evenings"


async def test_member_can_remove_the_price_again(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2), price=15)
    assert offer["price"] == 15

    # Other nulls still mean "leave as is".
    body = {"price": None, "additional_info": None}
    response = await client.patch(f"/offers/{offer['id']}", json=body, headers=_auth(member))
    assert response.status_code == 200, response.text
    assert response.json()["price"] is None
    assert response.json()["additional_info"] == offer["additional_info"]


async def test_forwarded_offer_cannot_be_updated(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))
    await client.post(f"/offers/{offer['id']}/forward", headers=_auth(await _admin()))

    response = await client.patch(f"/offers/{offer['id']}", json={"additional_info": "x"}, headers=_auth(member))
    assert response.status_code == 409


async def test_member_can_withdraw_and_then_offer_again(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))

    response = await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(member))
    assert response.json()["status"] == OfferStatus.WITHDRAWN
    await _offer(client, member, request, (math, 1))


# --- forward / accept / decline -------------------------------------------------------------------


async def test_cannot_forward_offer_on_admin_request(client):
    math = await _subject()
    admin = await _admin()
    request = await _request(admin, (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))

    response = await client.post(f"/offers/{offer['id']}/forward", headers=_auth(admin))
    assert response.status_code == 409


async def test_owner_can_only_respond_to_forwarded_offers(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))

    # Not forwarded yet: the owner can't even see it.
    assert (await client.post(f"/offers/{offer['id']}/accept", headers=_auth(owner))).status_code == 404

    await client.post(f"/offers/{offer['id']}/forward", headers=_auth(await _admin()))
    response = await client.post(f"/offers/{offer['id']}/decline", headers=_auth(owner))
    assert response.status_code == 200
    assert response.json()["status"] == OfferStatus.DECLINED


async def test_accept_full_offer_closes_request_and_declines_others(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 4))
    competing = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    await client.post(f"/offers/{offer['id']}/forward", headers=_auth(await _admin()))

    response = await client.post(f"/offers/{offer['id']}/accept", headers=_auth(owner))
    assert response.status_code == 200, response.text
    assert response.json()["status"] == OfferStatus.ACCEPTED

    stored_offer = await Offer.get(offer["id"])
    assert stored_offer.deleted is False
    own_view = await client.get(f"/offers/{offer['id']}", headers=_auth(member))
    assert own_view.json()["status"] == OfferStatus.ACCEPTED
    stored_request = await Request.get(request.id)
    assert (stored_request.closed, stored_request.successful, stored_request.deleted) == (True, True, False)
    assert (await Offer.get(competing["id"])).status == OfferStatus.DECLINED

    partnership = await Partnership.find_one({"offer.$id": stored_offer.id})
    assert partnership is not None
    assert link_id(partnership.created_by) == owner.id
    assert [(link_id(p.subject), p.hours) for p in partnership.subjects] == [(math.id, 4)]


async def test_accept_partial_offer_shrinks_request_and_other_offers(client):
    math, latin = await _subject("Math"), await _subject("Latin")
    request = await _request(await make_account(Privileges.USER), (math, 4), (latin, 2))
    accepted = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 3))
    overlapping = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 4), (latin, 2))
    math_only = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 1))

    response = await client.post(f"/offers/{accepted['id']}/accept", headers=_auth(await _admin()))
    assert response.status_code == 200, response.text

    stored_request = await Request.get(request.id)
    assert stored_request.is_open()
    assert [(link_id(s.subject), s.hours) for s in stored_request.subjects] == [(math.id, 1), (latin.id, 2)]

    shrunk = await Offer.get(overlapping["id"])
    assert shrunk.status == OfferStatus.PENDING
    assert [(link_id(s.subject), s.hours) for s in shrunk.subjects] == [(math.id, 1), (latin.id, 2)]
    assert (await Offer.get(math_only["id"])).status == OfferStatus.PENDING


async def test_declined_competitor_cannot_be_accepted_afterwards(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    first = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 4))
    second = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 4))
    admin = await _admin()
    await client.post(f"/offers/{first['id']}/accept", headers=_auth(admin))

    response = await client.post(f"/offers/{second['id']}/accept", headers=_auth(admin))
    assert response.status_code == 409


async def test_member_cannot_accept_own_offer(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))

    response = await client.post(f"/offers/{offer['id']}/accept", headers=_auth(member))
    assert response.status_code == 403


async def test_other_viewers_never_see_price(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2), price=10)

    own = await client.get(f"/offers/{offer['id']}", headers=_auth(member))
    assert own.json()["price"] == 10
    admin_view = await client.get(f"/offers/{offer['id']}", headers=_auth(await _admin()))
    assert admin_view.json()["price"] == 10


async def test_withdrawn_offer_can_be_resubmitted(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))
    await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(member))

    response = await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(member))
    assert response.status_code == 200, response.text
    assert response.json()["status"] == OfferStatus.PENDING
    assert response.json()["responded_at"] is None


async def test_resubmit_only_for_withdrawn_own_offer(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 2))

    assert (await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(member))).status_code == 409
    await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(member))
    admin = await _admin()
    assert (await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(admin))).status_code == 403


async def test_resubmit_rejected_while_another_offer_is_active(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    old = await _offer(client, member, request, (math, 2))
    await client.post(f"/offers/{old['id']}/withdraw", headers=_auth(member))
    await _offer(client, member, request, (math, 1))

    response = await client.post(f"/offers/{old['id']}/resubmit", headers=_auth(member))
    assert response.status_code == 409


async def test_resubmit_shrinks_to_what_is_still_open(client):
    math, latin = await _subject("Math"), await _subject("Latin")
    request = await _request(await make_account(Privileges.USER), (math, 4), (latin, 2))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 4), (latin, 2))
    await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(member))
    taken = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 3))
    await client.post(f"/offers/{taken['id']}/accept", headers=_auth(await _admin()))

    response = await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(member))
    assert response.status_code == 200, response.text
    assert response.json()["subjects"] == [
        {"subject_id": str(math.id), "hours": 1},
        {"subject_id": str(latin.id), "hours": 2},
    ]


async def test_resubmit_rejected_when_request_is_fully_placed(client):
    math = await _subject()
    request = await _request(await make_account(Privileges.USER), (math, 4))
    member = await make_account(Privileges.MEMBER)
    offer = await _offer(client, member, request, (math, 4))
    await client.post(f"/offers/{offer['id']}/withdraw", headers=_auth(member))
    taken = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 4))
    await client.post(f"/offers/{taken['id']}/accept", headers=_auth(await _admin()))

    response = await client.post(f"/offers/{offer['id']}/resubmit", headers=_auth(member))
    assert response.status_code == 409


async def test_accept_rejected_when_offer_no_longer_fits_request(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 4))
    # The owner cuts the request down after the offer was made.
    patched = await client.patch(
        f"/requests/{request.id}", json={"subjects": [{"subject_id": str(math.id), "hours": 1}]}, headers=_auth(owner)
    )
    assert patched.status_code == 200, patched.text

    response = await client.post(f"/offers/{offer['id']}/accept", headers=_auth(await _admin()))
    assert response.status_code == 409
    assert (await Offer.get(offer["id"])).status == OfferStatus.PENDING


async def test_cannot_forward_offer_to_deleted_owner(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    offer = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    await owner.set({Account.deleted: True})
    admin = _auth(await _admin())

    assert (await client.post(f"/offers/{offer['id']}/forward", headers=admin)).status_code == 409
    # The admin decides instead.
    assert (await client.post(f"/offers/{offer['id']}/accept", headers=admin)).status_code == 200


async def test_closing_a_request_declines_its_active_offers(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    other_request = await _request(owner, (math, 4))
    admin = _auth(await _admin())
    member = await make_account(Privileges.MEMBER)
    pending = await _offer(client, member, request, (math, 2))
    unrelated = await _offer(client, member, other_request, (math, 2))
    forwarded = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    await client.post(f"/offers/{forwarded['id']}/forward", headers=admin)
    withdrawn = await _offer(client, await make_account(Privileges.MEMBER), request, (math, 2))
    await (await Offer.get(withdrawn["id"])).set({Offer.status: OfferStatus.WITHDRAWN})

    response = await client.post(f"/requests/{request.id}/close", json={"successful": False}, headers=admin)
    assert response.status_code == 200
    assert response.json()["closed"] is True
    assert response.json()["successful"] is False
    # What was still looked for stays on record.
    assert response.json()["subjects"] == [{"subject_id": str(math.id), "hours": 4}]

    for offer, status in [
        (pending, OfferStatus.DECLINED),
        (forwarded, OfferStatus.DECLINED),
        (withdrawn, OfferStatus.WITHDRAWN),
        (unrelated, OfferStatus.PENDING),
    ]:
        assert (await Offer.get(offer["id"])).status == status

    events = (await client.get(f"/offers/{pending['id']}/events", headers=_auth(member))).json()["events"]
    assert events[-1]["type"] == "offer.declined"
    assert events[-1]["data"]["caused_by"] == {"item_type": "request", "item_id": str(request.id)}
    events = (await client.get(f"/requests/{request.id}/events", headers=_auth(owner))).json()["events"]
    assert events[-1]["type"] == "request.closed"
    assert events[-1]["data"] == {"successful": False}


async def test_only_admins_close_requests_and_only_once(client):
    math = await _subject()
    owner = await make_account(Privileges.USER)
    request = await _request(owner, (math, 4))
    url = f"/requests/{request.id}/close"
    admin = _auth(await _admin())

    assert (await client.post(url, json={"successful": True}, headers=_auth(owner))).status_code == 403
    assert (await client.post(url, json={}, headers=admin)).status_code == 422
    assert (await client.post(url, json={"successful": True}, headers=admin)).status_code == 200
    assert (await client.post(url, json={"successful": False}, headers=admin)).status_code == 409
    assert (await Request.get(request.id)).successful is True
