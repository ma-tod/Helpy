from beanie.operators import In
from fastapi import BackgroundTasks

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.offer.models import Offer
from app.src.domain.offer.schemas import OfferOut
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.request.models import Request
from app.src.domain.request.schemas import RequestOut
from app.src.domain.settings.models import FeatureFlags
from app.src.services.events import caused_by, diff, record_changes, record_event
from app.src.services.notifications import notify_offers_changed, notify_partnership_created


async def _active_offers(request: Request) -> list[Offer]:
    return await Offer.find(
        {"request.$id": request.id},
        Offer.deleted == False,
        In(Offer.status, list(Offer.ACTIVE_STATUSES)),
    ).to_list()


async def close_request(
    request: Request, successful: bool, closed_by: Account, background_tasks: BackgroundTasks
) -> None:
    """
    Closes an open request by hand and declines the offers still in play.

    Raises RevisionIdWasChanged if the request was changed since it was loaded - it is
    saved first.
    """
    request.closed = True
    request.successful = successful
    await request.save()
    await record_event(EventType.REQUEST_CLOSED, request.id, closed_by, {"successful": successful})

    now = utc_now()
    declined = await _active_offers(request)
    for offer in declined:
        offer.status = OfferStatus.DECLINED
        offer.responded_at = now
        await offer.save()
        # A side effect, not something anyone did to this offer - so no actor.
        await record_event(EventType.OFFER_DECLINED, offer.id, None, caused_by(EventItemType.REQUEST, request.id))
    await notify_offers_changed(declined, background_tasks)


async def accept_offer(
    offer: Offer, request: Request, accepted_by: Account, background_tasks: BackgroundTasks, member_message: str = ""
) -> Partnership:
    """
    Turns the offer into a partnership. The accepted offer stays visible with status `accepted`. The given

    Raises ValueError if the offer no longer fits the request (e.g. another offer took those hours first), and
    RevisionIdWasChanged if the request was changed since it was loaded (e.g. a concurrent accept) - the request is
    saved first (Request uses Beanie revisions), so the loser fails before a partnership exists.
    """
    Offer.check_fits(offer.subjects, request.subjects)
    lesson_minutes = (await FeatureFlags.get_or_create()).lesson_minutes
    now = utc_now()
    request_before = RequestOut.snapshot(request)

    remaining = request.remaining_after(offer.subjects)
    if remaining:
        request.subjects = remaining
    else:
        request.closed = True
        request.successful = True
    await request.save()

    partnership = await Partnership(
        origin=PartnershipOrigin.OFFER,
        request=request,
        offer=offer,
        student=request.student,
        member=offer.member,
        subjects=[PartnershipSubject(subject=s.subject, hours=s.hours) for s in offer.subjects],
        price=offer.price,
        lesson_minutes=lesson_minutes,
        created_by=accepted_by,
    ).insert()
    by_offer = caused_by(EventItemType.OFFER, offer.id)
    if remaining:
        await record_changes(
            EventType.REQUEST_UPDATED, request.id, accepted_by, request_before, RequestOut.snapshot(request), by_offer
        )
    else:
        await record_event(EventType.REQUEST_CLOSED, request.id, accepted_by, {"successful": True, **by_offer})
    await record_event(
        EventType.PARTNERSHIP_CREATED, partnership.id, accepted_by, {"origin": partnership.origin, **by_offer}
    )

    offer.status = OfferStatus.ACCEPTED
    offer.responded_at = now
    await offer.save()
    accepted_data = {"partnership_id": str(partnership.id)}
    if member_message:
        accepted_data["member_message"] = member_message
    await record_event(EventType.OFFER_ACCEPTED, offer.id, accepted_by, accepted_data)
    await notify_partnership_created(partnership, background_tasks, member_message)

    changed = []
    for other in await _active_offers(request):
        other_before = OfferOut.snapshot(other)
        clamped = other.clamped_to(remaining)
        if clamped:
            other.subjects = clamped
        else:
            # Keep the original subjects for the record - it's declined because nothing it offered is left.
            other.status = OfferStatus.DECLINED
            other.responded_at = now
        await other.save()
        # Only offers that really shrank or were declined - one that still fits as it is stays untouched.
        if not clamped or diff(other_before, OfferOut.snapshot(other)):
            changed.append(other)
        # A side effect, not something anyone did to this offer - so no actor.
        if clamped:
            await record_changes(
                EventType.OFFER_SHRUNK, other.id, None, other_before, OfferOut.snapshot(other), by_offer
            )
        else:
            await record_event(EventType.OFFER_DECLINED, other.id, None, by_offer)
    await notify_offers_changed(changed, background_tasks)

    return partnership
