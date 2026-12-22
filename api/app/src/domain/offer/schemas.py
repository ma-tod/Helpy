from datetime import datetime
from typing import ClassVar

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.offer.models import Offer
from app.src.domain.request.models import Request
from app.src.domain.visibility import hidden_fields, restricted


class OfferedSubjectIn(BaseModel):
    subject_id: PydanticObjectId
    hours: float | None = Field(
        default=None,
        gt=0,
        description="only if member hours are enabled (feature flag)",
    )


class OfferedSubjectOut(BaseModel):
    subject_id: PydanticObjectId
    hours: float


class OfferCreate(BaseModel):
    request_id: PydanticObjectId
    subjects: list[OfferedSubjectIn] = Field(min_length=1)
    price: float | None = Field(default=None, ge=0, description="per hour; only if member prices are enabled")
    additional_info: str = Field(default="", max_length=300)


class MemberMessageIn(BaseModel):
    member_message: str = Field(default="", max_length=2000)


class OfferUpdate(BaseModel):
    """Partial update of the member's own offer while it is still pending."""

    # Fields an explicit null resets (no price asked for); a null for any other field is ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"price"})

    subjects: list[OfferedSubjectIn] | None = Field(default=None, min_length=1)
    price: float | None = Field(default=None, ge=0, description="null removes the price")
    additional_info: str | None = Field(default=None, max_length=300)


class OfferMemberOut(BaseModel):
    """What everyone who may see the offer learns about the member who made it."""

    name: str
    public_bio: str


class OfferOut(BaseModel):
    id: PydanticObjectId
    request_id: PydanticObjectId
    member_id: PydanticObjectId
    member: OfferMemberOut | None = Field(default=None)
    subjects: list[OfferedSubjectOut]
    total_hours: float
    # self_visible here means "party to the offer": the member who made it and the request owner it was forwarded to.
    price: float | None = restricted(Privileges.ADMIN, self_visible=True)
    additional_info: str
    # Only for admins and the member - not for the request owner (see hidden_for).
    member_message: str = restricted(Privileges.ADMIN, self_visible=True)
    status: OfferStatus
    created_at: datetime
    responded_at: datetime | None

    @staticmethod
    def _build(offer: Offer, member: Account | None = None) -> "OfferOut":
        return OfferOut(
            id=offer.id,
            request_id=link_id(offer.request),
            member_id=link_id(offer.member),
            member=OfferMemberOut(name=member.name, public_bio=member.public_bio) if member is not None else None,
            subjects=[OfferedSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in offer.subjects],
            total_hours=offer.total_hours,
            price=offer.price,
            additional_info=offer.additional_info,
            member_message=offer.member_message,
            status=offer.status,
            created_at=offer.created_at,
            responded_at=offer.responded_at,
        )

    @staticmethod
    def serialize(offer: Offer, request: Request, viewer: Account, member: Account | None) -> dict:
        return OfferOut._build(offer, member).model_dump(
            mode="json", exclude=OfferOut.hidden_for(offer, request, viewer)
        )

    @staticmethod
    def hidden_for(offer: Offer, request: Request, viewer: Account) -> set[str]:
        hidden = hidden_fields(OfferOut, viewer=viewer.privileges, is_self=offer.is_party(viewer, request))
        if not viewer.isAdmin and not offer.is_member(viewer):
            hidden.add("member_message")
        return hidden

    @staticmethod
    def snapshot(offer: Offer) -> dict:
        # For the event log's before/after: the member's profile isn't part of the offer.
        return OfferOut._build(offer).model_dump(mode="json", exclude={"member"})


class OfferListOut(BaseModel):
    offers: list[OfferOut]


class OfferAcceptOut(OfferOut):
    partnership_id: PydanticObjectId
