from beanie.operators import In

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.partnership_origin import PartnershipOrigin
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership, PartnershipSubject
from app.src.domain.request.models import Request


async def accept_offer(offer: Offer, request: Request, accepted_by: Account) -> Partnership:
    """
    Turns the offer into a partnership. The accepted offer stays visible with status `accepted`. The given
    subjects/hours are taken off the request; if nothing is left, the request is closed as successful and
    soft-deleted. Every other open offer on the request is shrunk to what's still open, or declined if nothing
    it offered is left.

    Raises ValueError if the offer no longer fits the request (e.g. another offer took those hours first), and
    RevisionIdWasChanged if the request was changed since it was loaded (e.g. a concurrent accept) - the request is
    saved first (Request uses Beanie revisions), so the loser fails before a partnership exists.
    Deliberately doesn't use services.deletion: its request cascade would delete the new partnership too.
    """
    Offer.check_fits(offer.subjects, request.subjects)
    now = utc_now()

    remaining = request.remaining_after(offer.subjects)
    if remaining:
        request.subjects = remaining
    else:
        request.closed = True
        request.successful = True
        request.deleted = True
        request.deleted_at = now
    await request.save()

    partnership = await Partnership(
        origin=PartnershipOrigin.OFFER,
        request=request,
        offer=offer,
        student=request.student,
        member=offer.member,
        subjects=[PartnershipSubject(subject=s.subject, hours=s.hours) for s in offer.subjects],
        price=offer.price,
        created_by=accepted_by,
    ).insert()

    offer.status = OfferStatus.ACCEPTED
    offer.responded_at = now
    await offer.save()

    others = await Offer.find(
        {"request.$id": request.id},
        Offer.deleted == False,
        In(Offer.status, list(Offer.ACTIVE_STATUSES)),
    ).to_list()
    for other in others:
        clamped = other.clamped_to(remaining)
        if clamped:
            other.subjects = clamped
        else:
            # Keep the original subjects for the record - it's declined because nothing it offered is left.
            other.status = OfferStatus.DECLINED
            other.responded_at = now
        await other.save()

    return partnership
