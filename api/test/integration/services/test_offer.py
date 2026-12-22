import pytest
from beanie.exceptions import RevisionIdWasChanged
from fastapi import BackgroundTasks

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.offer.models import Offer, OfferedSubject
from app.src.domain.partnership.models import Partnership
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject, Subject
from app.src.services.offer import accept_offer
from test.conftest import make_account


async def _admin() -> Account:
    return await Account.find_one({"privileges": Privileges.ADMIN})


async def _subjects(*labels: str) -> list[Subject]:
    admin = await _admin()
    return [await Subject(label=label, created_by=admin).insert() for label in labels]


async def _request(*hours_by_subject: tuple[Subject, float]) -> Request:
    owner = await make_account()
    student = await Student(name="Kid", gender="diverse", year=5, created_by=owner).insert()
    return await Request(
        student=student,
        subjects=[RequestedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        public_info="",
        admin_notes="",
        created_by=owner,
    ).insert()


async def _offer(request: Request, *hours_by_subject, status: OfferStatus = OfferStatus.PENDING) -> Offer:
    return await Offer(
        request=request,
        member=await make_account(Privileges.MEMBER),
        subjects=[OfferedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        status=status,
    ).insert()


def _pairs(items) -> list[tuple]:
    return [(link_id(i.subject), i.hours) for i in items]


async def test_creates_partnership_from_offer(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 4))
    offer = await _offer(request, (math, 2))
    admin = await _admin()

    partnership = await accept_offer(offer, request, accepted_by=admin, background_tasks=BackgroundTasks())

    stored = await Partnership.get(partnership.id)
    assert link_id(stored.offer) == offer.id
    assert link_id(stored.request) == request.id
    assert link_id(stored.student) == link_id(request.student)
    assert link_id(stored.member) == link_id(offer.member)
    assert link_id(stored.created_by) == admin.id
    assert _pairs(stored.subjects) == [(math.id, 2)]


async def test_marks_offer_accepted_without_deleting(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 4))
    offer = await _offer(request, (math, 2))

    await accept_offer(offer, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    stored = await Offer.get(offer.id)
    assert stored.status == OfferStatus.ACCEPTED
    assert stored.responded_at is not None
    assert stored.deleted is False


async def test_partial_acceptance_shrinks_request(client):
    math, latin = await _subjects("Math", "Latin")
    request = await _request((math, 4), (latin, 2))
    offer = await _offer(request, (math, 4))

    await accept_offer(offer, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    stored = await Request.get(request.id)
    assert _pairs(stored.subjects) == [(latin.id, 2)]
    assert (stored.closed, stored.successful, stored.deleted) == (False, None, False)


async def test_full_acceptance_closes_request_and_keeps_its_subjects(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 4))
    offer = await _offer(request, (math, 4))

    partnership = await accept_offer(offer, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    stored = await Request.get(request.id)
    assert (stored.closed, stored.successful, stored.deleted) == (True, True, False)
    assert _pairs(stored.subjects) == [(math.id, 4)]  # what was originally requested stays on record
    assert (await Partnership.get(partnership.id)).deleted is False


async def test_other_active_offers_are_shrunk_or_declined(client):
    math, latin = await _subjects("Math", "Latin")
    request = await _request((math, 4), (latin, 2))
    accepted = await _offer(request, (math, 4))
    overlapping = await _offer(request, (math, 2), (latin, 1))
    forwarded = await _offer(request, (latin, 2), status=OfferStatus.FORWARDED)
    math_only = await _offer(request, (math, 1))

    await accept_offer(accepted, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    shrunk = await Offer.get(overlapping.id)
    assert shrunk.status == OfferStatus.PENDING
    assert _pairs(shrunk.subjects) == [(latin.id, 1)]
    still_forwarded = await Offer.get(forwarded.id)
    assert still_forwarded.status == OfferStatus.FORWARDED
    assert _pairs(still_forwarded.subjects) == [(latin.id, 2)]

    declined = await Offer.get(math_only.id)
    assert declined.status == OfferStatus.DECLINED
    assert declined.responded_at is not None
    assert _pairs(declined.subjects) == [(math.id, 1)]  # kept for the record


async def test_inactive_offers_are_left_alone(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 4))
    accepted = await _offer(request, (math, 4))
    withdrawn = await _offer(request, (math, 2), status=OfferStatus.WITHDRAWN)

    await accept_offer(accepted, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    stored = await Offer.get(withdrawn.id)
    assert stored.status == OfferStatus.WITHDRAWN
    assert stored.responded_at is None


async def test_offer_that_no_longer_fits_raises_and_changes_nothing(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 1))
    offer = await _offer(request, (math, 3))

    with pytest.raises(ValueError):
        await accept_offer(offer, request, accepted_by=await _admin(), background_tasks=BackgroundTasks())

    assert (await Offer.get(offer.id)).status == OfferStatus.PENDING
    assert await Partnership.find_one({"offer.$id": offer.id}) is None
    assert _pairs((await Request.get(request.id)).subjects) == [(math.id, 1)]


async def test_concurrent_accept_with_stale_request_fails_before_creating_a_partnership(client):
    (math,) = await _subjects("Math")
    request = await _request((math, 4))
    first, second = await _offer(request, (math, 4)), await _offer(request, (math, 4))
    stale = await Request.get(request.id)  # loaded before the first accept, like a concurrent HTTP request would
    admin = await _admin()

    await accept_offer(first, request, accepted_by=admin, background_tasks=BackgroundTasks())
    with pytest.raises(RevisionIdWasChanged):
        await accept_offer(second, stale, accepted_by=admin, background_tasks=BackgroundTasks())

    assert await Partnership.find_all().count() == 1
    assert (await Offer.get(second.id)).status != OfferStatus.ACCEPTED
