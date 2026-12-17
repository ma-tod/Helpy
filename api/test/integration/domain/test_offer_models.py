import pytest
from pydantic import ValidationError

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.offer.models import Offer, OfferedSubject
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student
from app.src.domain.subject.models import RequestedSubject, Subject
from test.conftest import make_account

# `client` isn't used directly in these tests - building Beanie documents requires init_beanie to have run.


async def _subjects(*labels: str) -> list[Subject]:
    admin = await Account.find_one({"privileges": Privileges.ADMIN})
    return [await Subject(label=label, created_by=admin).insert() for label in labels]


def _request(owner: Account, *hours_by_subject: tuple[Subject, float]) -> Request:
    return Request(
        student=Student(name="Kid", gender="diverse", year=5, created_by=owner),
        subjects=[RequestedSubject(subject=s, hours=h) for s, h in hours_by_subject],
        public_info="",
        admin_notes="",
        created_by=owner,
    )


def _offered(*hours_by_subject: tuple[Subject, float]) -> list[OfferedSubject]:
    return [OfferedSubject(subject=s, hours=h) for s, h in hours_by_subject]


def _pairs(items) -> list[tuple]:
    return [(link_id(i.subject), i.hours) for i in items]


# --- Request.remaining_after ----------------------------------------------------------------------


async def test_remaining_after_subtracts_hours_and_drops_used_up_subjects(client):
    math, latin, art = await _subjects("Math", "Latin", "Art")
    request = _request(await make_account(), (math, 4), (latin, 2), (art, 1))

    remaining = request.remaining_after(_offered((math, 3), (latin, 2)))
    assert _pairs(remaining) == [(math.id, 1), (art.id, 1)]


async def test_remaining_after_nothing_taken_keeps_everything(client):
    (math,) = await _subjects("Math")
    request = _request(await make_account(), (math, 4))

    assert _pairs(request.remaining_after([])) == [(math.id, 4)]


# --- Offer.check_fits -----------------------------------------------------------------------------


async def test_check_fits_accepts_subset_within_hours(client):
    math, latin = await _subjects("Math", "Latin")
    available = [RequestedSubject(subject=math, hours=4), RequestedSubject(subject=latin, hours=2)]

    Offer.check_fits(_offered((math, 4)), available)  # no exception


async def test_check_fits_rejects_unrequested_subject(client):
    math, latin = await _subjects("Math", "Latin")
    available = [RequestedSubject(subject=math, hours=4)]

    with pytest.raises(ValueError, match="not .*requested"):
        Offer.check_fits(_offered((latin, 1)), available)


async def test_check_fits_rejects_excess_hours(client):
    (math,) = await _subjects("Math")
    available = [RequestedSubject(subject=math, hours=2)]

    with pytest.raises(ValueError, match="exceed"):
        Offer.check_fits(_offered((math, 3)), available)


# --- Offer.clamped_to -----------------------------------------------------------------------------


async def test_clamped_to_caps_hours_and_drops_missing_subjects(client):
    math, latin = await _subjects("Math", "Latin")
    offer = Offer(
        request=_request(await make_account(), (math, 4)),
        member=await make_account(Privileges.MEMBER),
        subjects=_offered((math, 4), (latin, 2)),
    )

    clamped = offer.clamped_to([RequestedSubject(subject=math, hours=1)])
    assert _pairs(clamped) == [(math.id, 1)]
    assert _pairs(offer.subjects) == [(math.id, 4), (latin.id, 2)]  # the offer itself is unchanged


async def test_clamped_to_empty_when_nothing_left(client):
    (math,) = await _subjects("Math")
    offer = Offer(
        request=_request(await make_account(), (math, 4)),
        member=await make_account(Privileges.MEMBER),
        subjects=_offered((math, 4)),
    )

    assert offer.clamped_to([]) == []


# --- validation / visibility ----------------------------------------------------------------------


async def test_duplicate_subjects_rejected(client):
    (math,) = await _subjects("Math")

    with pytest.raises(ValidationError):
        Offer(
            request=_request(await make_account(), (math, 4)),
            member=await make_account(Privileges.MEMBER),
            subjects=_offered((math, 1), (math, 2)),
        )


async def test_visibility_and_party(client):
    (math,) = await _subjects("Math")
    owner, member, stranger = (
        await make_account(),
        await make_account(Privileges.MEMBER),
        await make_account(Privileges.MEMBER),
    )
    admin = await Account.find_one({"privileges": Privileges.ADMIN})
    request = _request(owner, (math, 4))
    offer = Offer(request=request, member=member, subjects=_offered((math, 2)))

    # pending: only admin and the member
    assert offer.can_be_viewed_by(admin, request) and offer.can_be_viewed_by(member, request)
    assert not offer.can_be_viewed_by(owner, request) and not offer.can_be_viewed_by(stranger, request)
    assert not offer.is_party(admin, request)  # admins see everything, but aren't a party to the offer

    offer.status = OfferStatus.FORWARDED
    assert offer.can_be_viewed_by(owner, request) and offer.is_party(owner, request)
    assert not offer.can_be_viewed_by(stranger, request)


async def test_is_active(client):
    (math,) = await _subjects("Math")
    offer = Offer(
        request=_request(await make_account(), (math, 4)),
        member=await make_account(Privileges.MEMBER),
        subjects=_offered((math, 2)),
    )

    for status, active in (
        (OfferStatus.PENDING, True),
        (OfferStatus.FORWARDED, True),
        (OfferStatus.WITHDRAWN, False),
        (OfferStatus.DECLINED, False),
        (OfferStatus.ACCEPTED, False),
    ):
        offer.status = status
        assert offer.is_active is active, status
    offer.status, offer.deleted = OfferStatus.PENDING, True
    assert offer.is_active is False
