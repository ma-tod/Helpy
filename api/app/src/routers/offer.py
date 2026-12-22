from typing import Any

from beanie import PydanticObjectId
from beanie.exceptions import RevisionIdWasChanged
from beanie.operators import And, Or
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_403_FORBIDDEN,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_422_UNPROCESSABLE_CONTENT,
)

from app.src.domain.account.models import Account
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.event_type import EventItemType, EventType
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.event.schemas import EventListOut
from app.src.domain.offer.models import Offer, OfferedSubject
from app.src.domain.offer.schemas import (
    MemberMessageIn,
    OfferAcceptOut,
    OfferCreate,
    OfferedSubjectIn,
    OfferListOut,
    OfferOut,
    OfferUpdate,
)
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.services.auth.dependency import get_account, get_admin_acc
from app.src.services.events import diff, record_changes, record_event, record_seen_by_admin, timeline
from app.src.services.notifications import notify_offer_created, notify_offer_forwarded, notify_offers_changed
from app.src.services.offer import accept_offer
from resources.strings import (
    ACTIVE_OFFER_EXISTS,
    CANNOT_OFFER_ON_OWN_REQUEST,
    DUPLICATE_OFFERED_SUBJECT,
    MEMBER_HOURS_DISABLED,
    MEMBER_MESSAGE_ONLY_FOR_ADMINS,
    MEMBER_PRICE_DISABLED,
    NOT_ALLOWED_TO_RESPOND_TO_OFFER,
    NOT_YOUR_OFFER,
    OFFER_NO_LONGER_FITS,
    OFFER_NOT_FOUND,
    OFFER_STATUS_CONFLICT,
    ONLY_MEMBERS_CAN_OFFER,
    REQUEST_BY_ADMIN_NOT_FORWARDABLE,
    REQUEST_CHANGED_CONCURRENTLY,
    REQUEST_NOT_FOUND,
    REQUEST_NOT_OPEN,
    REQUEST_OWNER_DELETED,
    SUBJECT_NOT_REQUESTED,
)

router = APIRouter(prefix="/offers", tags=["offers"])

_OFFER_RESPONSE = {"model": OfferOut}


async def _members_by_id(offers: list[Offer]) -> dict:
    ids = list({link_id(o.member) for o in offers})
    return {a.id: a for a in await Account.find({"_id": {"$in": ids}}, with_children=True).to_list()}


async def _serialize(offer: Offer, request: Request, viewer: Account) -> dict:
    members = await _members_by_id([offer])
    return OfferOut.serialize(offer, request, viewer=viewer, member=members.get(link_id(offer.member)))


async def _get_visible_or_404(offer_id: PydanticObjectId, account: Account) -> tuple[Offer, Request]:
    offer = await Offer.get(offer_id)
    request = await Request.get(link_id(offer.request)) if offer is not None and not offer.deleted else None
    # Same 404 for offers the caller isn't allowed to see - they shouldn't learn the offer exists.
    if offer is None or request is None or not offer.can_be_viewed_by(account, request):
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=OFFER_NOT_FOUND)
    return offer, request


def _require_status(offer: Offer, *allowed: OfferStatus) -> None:
    if offer.status not in allowed:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=OFFER_STATUS_CONFLICT.format(status=offer.status))


def _require_open(request: Request) -> None:
    if not request.is_open():
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_NOT_OPEN)


async def _require_no_active_offer(request: Request, member: Account) -> None:
    """One active (pending/forwarded) offer per member and request."""
    existing = await Offer.find_one(
        {"request.$id": request.id, "member.$id": member.id},
        Offer.deleted == False,
        {"status": {"$in": list(Offer.ACTIVE_STATUSES)}},
    )
    if existing is not None:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=ACTIVE_OFFER_EXISTS)


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=HTTP_422_UNPROCESSABLE_CONTENT, detail=detail)


async def _resolve_offer_fields(
    request: Request, subjects: list[OfferedSubjectIn] | None, price: float | None
) -> list[OfferedSubject] | None:
    """
    Applies the member-hours/member-price feature flags and checks the subjects against the request.
    Returns the resolved subjects (or None if `subjects` wasn't given).
    """
    flags = await FeatureFlags.get_or_create()
    if price is not None and not flags.allow_member_price:
        raise _unprocessable(MEMBER_PRICE_DISABLED)
    if subjects is None:
        return None

    if len({s.subject_id for s in subjects}) != len(subjects):
        raise _unprocessable(DUPLICATE_OFFERED_SUBJECT)

    requested = {link_id(r.subject): r for r in request.subjects}
    resolved = []
    for item in subjects:
        if item.subject_id not in requested:
            raise _unprocessable(SUBJECT_NOT_REQUESTED.format(subject_id=item.subject_id))
        if item.hours is not None and not flags.allow_member_hours:
            raise _unprocessable(MEMBER_HOURS_DISABLED)
        requested_subject = requested[item.subject_id]
        hours = item.hours if item.hours is not None else requested_subject.hours
        resolved.append(OfferedSubject(subject=requested_subject.subject, hours=hours))

    try:
        Offer.check_fits(resolved, request.subjects)
    except ValueError as err:
        raise _unprocessable(str(err)) from err
    return resolved


def _can_respond(offer: Offer, request: Request, account: Account) -> bool:
    """Admins can accept/decline any open offer; a request owner only offers an admin forwarded to them."""
    return account.isAdmin or (offer.status == OfferStatus.FORWARDED and request.is_owner(account))


@router.post("", response_model=None, status_code=HTTP_201_CREATED, responses={HTTP_201_CREATED: _OFFER_RESPONSE})
async def create_offer(
    payload: OfferCreate, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> dict[str, Any]:
    if account.privileges != Privileges.MEMBER:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=ONLY_MEMBERS_CAN_OFFER)

    request = await Request.get(payload.request_id)
    if request is None or request.deleted or request.visibility_status != RequestVisibility.PUBLIC:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=REQUEST_NOT_FOUND)
    _require_open(request)
    if request.is_owner(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=CANNOT_OFFER_ON_OWN_REQUEST)

    await _require_no_active_offer(request, account)

    subjects = await _resolve_offer_fields(request, payload.subjects, payload.price)
    offer = await Offer(
        request=request,
        member=account,
        subjects=subjects,
        price=payload.price,
        additional_info=payload.additional_info,
    ).insert()
    await record_event(EventType.OFFER_CREATED, offer.id, account)
    await notify_offer_created(offer, account, background_tasks)
    return await _serialize(offer, request, account)


@router.get("", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": OfferListOut}})
async def list_offers(
    request_id: PydanticObjectId | None = None,
    status: OfferStatus | None = None,
    account: Account = Depends(get_account),
) -> dict[str, Any]:
    filters: list[Any] = [Offer.deleted == False]
    if request_id is not None:
        filters.append({"request.$id": request_id})
    if status is not None:
        filters.append(Offer.status == status)
    if not account.isAdmin:
        own_requests = await Request.find({"created_by.$id": account.id}, Request.deleted == False).to_list()
        filters.append(
            Or(
                {"member.$id": account.id},
                And(Offer.status == OfferStatus.FORWARDED, {"request.$id": {"$in": [r.id for r in own_requests]}}),
            )
        )

    offers = await Offer.find(*filters).to_list()
    # Each offer is serialized against its request (to tell whether the viewer is the owner it was forwarded to).
    requests = {
        r.id: r for r in await Request.find({"_id": {"$in": list({link_id(o.request) for o in offers})}}).to_list()
    }
    members = await _members_by_id(offers)
    return {
        "offers": [
            OfferOut.serialize(o, requests[link_id(o.request)], viewer=account, member=members.get(link_id(o.member)))
            for o in offers
        ]
    }


@router.get("/{offer_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE})
async def get_offer(offer_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    offer, request = await _get_visible_or_404(offer_id, account)
    if account.isAdmin:
        await record_seen_by_admin(EventType.OFFER_SEEN_BY_ADMIN, offer.id, account)
    return await _serialize(offer, request, account)


@router.get(
    "/{offer_id}/events", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: {"model": EventListOut}}
)
async def get_offer_events(offer_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    offer, request = await _get_visible_or_404(offer_id, account)
    return await timeline(EventItemType.OFFER, offer.id, account, OfferOut.hidden_for(offer, request, account))


@router.patch("/{offer_id}", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE})
async def update_offer(
    offer_id: PydanticObjectId, payload: OfferUpdate, account: Account = Depends(get_account)
) -> dict[str, Any]:
    offer, request = await _get_visible_or_404(offer_id, account)
    if not offer.is_member(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_YOUR_OFFER)
    _require_status(offer, OfferStatus.PENDING)
    _require_open(request)

    before = OfferOut.snapshot(offer)
    provided = {
        field: value
        for field, value in payload.model_dump(exclude_unset=True).items()
        if value is not None or field in OfferUpdate.NULLABLE_FIELDS
    }
    subjects = await _resolve_offer_fields(request, payload.subjects, payload.price)
    if subjects is not None:
        offer.subjects = subjects
    for field in provided.keys() - {"subjects"}:
        setattr(offer, field, provided[field])

    await offer.save()
    await record_changes(EventType.OFFER_UPDATED, offer.id, account, before, OfferOut.snapshot(offer))
    return await _serialize(offer, request, account)


@router.post(
    "/{offer_id}/withdraw", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE}
)
async def withdraw_offer(offer_id: PydanticObjectId, account: Account = Depends(get_account)) -> dict[str, Any]:
    offer, request = await _get_visible_or_404(offer_id, account)
    if not offer.is_member(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_YOUR_OFFER)
    _require_status(offer, *Offer.ACTIVE_STATUSES)

    offer.status = OfferStatus.WITHDRAWN
    offer.responded_at = utc_now()
    await offer.save()
    await record_event(EventType.OFFER_WITHDRAWN, offer.id, account)
    return await _serialize(offer, request, account)


@router.post(
    "/{offer_id}/resubmit", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE}
)
async def resubmit_offer(
    offer_id: PydanticObjectId, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> dict[str, Any]:
    """
    Puts the member's withdrawn offer back into play as `pending` (an admin reviews it again). Hours given to
    others in the meantime are taken off it, like for competing offers on accept; 409 if nothing is left.
    """
    offer, request = await _get_visible_or_404(offer_id, account)
    if not offer.is_member(account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_YOUR_OFFER)
    _require_status(offer, OfferStatus.WITHDRAWN)
    _require_open(request)
    await _require_no_active_offer(request, account)

    clamped = offer.clamped_to(request.subjects)
    if not clamped:
        raise HTTPException(
            status_code=HTTP_409_CONFLICT,
            detail=OFFER_NO_LONGER_FITS.format(reason="nothing it offered is open anymore"),
        )

    before = OfferOut.snapshot(offer)
    offer.subjects = clamped
    offer.status = OfferStatus.PENDING
    offer.responded_at = None
    await offer.save()
    # Only what it was shrunk to - the status change is what the event itself says.
    changes = {k: v for k, v in diff(before, OfferOut.snapshot(offer)).items() if k not in {"status", "responded_at"}}
    await record_event(EventType.OFFER_RESUBMITTED, offer.id, account, {"changes": changes} if changes else None)
    await notify_offer_created(offer, account, background_tasks, resubmitted=True)
    return await _serialize(offer, request, account)


@router.post(
    "/{offer_id}/forward", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE}
)
async def forward_offer(
    offer_id: PydanticObjectId,
    background_tasks: BackgroundTasks,
    payload: MemberMessageIn | None = None,
    admin: Account = Depends(get_admin_acc),
) -> dict[str, Any]:
    """
    Admin approves the offer and passes it on to the request owner, who then accepts or declines it. The optional
    `member_message` is kept on the offer and mailed to the member once the owner accepts.
    """
    offer, request = await _get_visible_or_404(offer_id, admin)
    _require_status(offer, OfferStatus.PENDING)
    _require_open(request)

    owner = await Account.get(link_id(request.created_by), with_children=True)
    if owner is None or owner.isAdmin:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_BY_ADMIN_NOT_FORWARDABLE)
    # Nobody could respond to it there.
    if owner.deleted:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_OWNER_DELETED)

    member_message = payload.member_message if payload is not None else ""
    offer.status = OfferStatus.FORWARDED
    offer.member_message = member_message
    await offer.save()
    await record_event(
        EventType.OFFER_FORWARDED, offer.id, admin, {"member_message": member_message} if member_message else None
    )
    await notify_offer_forwarded(request, background_tasks)
    return await _serialize(offer, request, admin)


@router.post(
    "/{offer_id}/accept",
    response_model=None,
    status_code=HTTP_200_OK,
    responses={HTTP_200_OK: {"model": OfferAcceptOut}},
)
async def accept(
    offer_id: PydanticObjectId,
    background_tasks: BackgroundTasks,
    payload: MemberMessageIn | None = None,
    account: Account = Depends(get_account),
) -> dict[str, Any]:
    """
    Creates a partnership from the offer - see services.offer.accept_offer for what happens to the request. An admin
    may give a `member_message` for the member's mail; without one, the text written when forwarding is sent.
    """
    offer, request = await _get_visible_or_404(offer_id, account)
    if not _can_respond(offer, request, account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_RESPOND_TO_OFFER)
    member_message = payload.member_message if payload is not None else ""
    if member_message and not account.isAdmin:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=MEMBER_MESSAGE_ONLY_FOR_ADMINS)
    _require_status(offer, *Offer.ACTIVE_STATUSES)
    _require_open(request)

    try:
        partnership = await accept_offer(
            offer, request, account, background_tasks, member_message or offer.member_message
        )
    except ValueError as err:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=OFFER_NO_LONGER_FITS.format(reason=err)) from err
    except RevisionIdWasChanged as err:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=REQUEST_CHANGED_CONCURRENTLY) from err
    return {**await _serialize(offer, request, account), "partnership_id": str(partnership.id)}


@router.post(
    "/{offer_id}/decline", response_model=None, status_code=HTTP_200_OK, responses={HTTP_200_OK: _OFFER_RESPONSE}
)
async def decline(
    offer_id: PydanticObjectId, background_tasks: BackgroundTasks, account: Account = Depends(get_account)
) -> dict[str, Any]:
    offer, request = await _get_visible_or_404(offer_id, account)
    if not _can_respond(offer, request, account):
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=NOT_ALLOWED_TO_RESPOND_TO_OFFER)
    _require_status(offer, *Offer.ACTIVE_STATUSES)

    offer.status = OfferStatus.DECLINED
    offer.responded_at = utc_now()
    await offer.save()
    await record_event(EventType.OFFER_DECLINED, offer.id, account)
    await notify_offers_changed([offer], background_tasks)
    return await _serialize(offer, request, account)
