from datetime import datetime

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


class OfferUpdate(BaseModel):
    """Partial update of the member's own offer while it is still pending."""

    subjects: list[OfferedSubjectIn] | None = Field(default=None, min_length=1)
    price: float | None = Field(default=None, ge=0)
    additional_info: str | None = Field(default=None, max_length=300)


class OfferOut(BaseModel):
    id: PydanticObjectId
    request_id: PydanticObjectId
    member_id: PydanticObjectId
    subjects: list[OfferedSubjectOut]
    total_hours: float
    # self_visible here means "party to the offer": the member who made it and the request owner it was forwarded to.
    price: float | None = restricted(Privileges.ADMIN, self_visible=True)
    additional_info: str
    status: OfferStatus
    created_at: datetime
    responded_at: datetime | None

    @staticmethod
    def _build(offer: Offer) -> "OfferOut":
        return OfferOut(
            id=offer.id,
            request_id=link_id(offer.request),
            member_id=link_id(offer.member),
            subjects=[OfferedSubjectOut(subject_id=link_id(s.subject), hours=s.hours) for s in offer.subjects],
            total_hours=offer.total_hours,
            price=offer.price,
            additional_info=offer.additional_info,
            status=offer.status,
            created_at=offer.created_at,
            responded_at=offer.responded_at,
        )

    @staticmethod
    def serialize(offer: Offer, request: Request, viewer: Account) -> dict:
        return OfferOut._build(offer).model_dump(mode="json", exclude=OfferOut.hidden_for(offer, request, viewer))

    @staticmethod
    def hidden_for(offer: Offer, request: Request, viewer: Account) -> set[str]:
        return hidden_fields(OfferOut, viewer=viewer.privileges, is_self=offer.is_party(viewer, request))

    @staticmethod
    def snapshot(offer: Offer) -> dict:
        return OfferOut._build(offer).model_dump(mode="json")


class OfferListOut(BaseModel):
    offers: list[OfferOut]


class OfferAcceptOut(OfferOut):
    partnership_id: PydanticObjectId
