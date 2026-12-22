from datetime import datetime
from typing import ClassVar

from beanie import Document, Link
from pydantic import BaseModel, Field, model_validator

from app.src.domain.account.models import Account, Member
from app.src.domain.common import link_id, utc_now
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.request.models import Request
from app.src.domain.subject.models import RequestedSubject, Subject


class OfferedSubject(BaseModel):
    subject: Link[Subject]
    hours: float = Field(gt=0)


class Offer(Document):
    request: Link[Request]
    member: Link[Member]
    subjects: list[OfferedSubject] = Field(min_length=1)
    price: float | None = Field(default=None, ge=0, description="price per hour proposed by the member")
    additional_info: str = Field(default="", max_length=300)
    # The admin's text for the member, written when forwarding; sent once the request owner accepts.
    member_message: str = Field(default="", max_length=2000)
    status: OfferStatus = Field(default=OfferStatus.PENDING)
    created_at: datetime = Field(default_factory=utc_now)
    responded_at: datetime | None = Field(default=None)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    # Statuses in which an offer is still in play (can be accepted/declined/withdrawn).
    ACTIVE_STATUSES: ClassVar[frozenset[OfferStatus]] = frozenset({OfferStatus.PENDING, OfferStatus.FORWARDED})

    @model_validator(mode="after")
    def no_duplicate_subjects(self) -> "Offer":
        offered_ids = [link_id(s.subject) for s in self.subjects]
        if len(offered_ids) != len(set(offered_ids)):
            raise ValueError("each subject can only appear once per offer")
        return self

    @property
    def total_hours(self) -> float:
        return sum(s.hours for s in self.subjects)

    @property
    def is_active(self) -> bool:
        return not self.deleted and self.status in self.ACTIVE_STATUSES

    def is_member(self, account: Account) -> bool:
        return link_id(self.member) == account.id

    def is_forwarded_to(self, account: Account, request: Request) -> bool:
        return self.status == OfferStatus.FORWARDED and request.is_owner(account)

    def is_party(self, account: Account, request: Request) -> bool:
        """The member who made the offer, or the request owner it was forwarded to."""
        return self.is_member(account) or self.is_forwarded_to(account, request)

    def can_be_viewed_by(self, account: Account, request: Request) -> bool:
        """
        Admins see every offer, members their own; a request owner only sees offers an admin forwarded to them -
        once decided, the partnership (incl. the agreed price) is what the owner works with.
        """
        return account.isAdmin or self.is_party(account, request)

    @staticmethod
    def check_fits(subjects: list[OfferedSubject], available: list[RequestedSubject]) -> None:
        """Raises ValueError if a subject isn't (or no longer) requested, or more hours are offered than are open."""
        available_hours = {link_id(a.subject): a.hours for a in available}
        for offered in subjects:
            offered_id = link_id(offered.subject)
            if offered_id not in available_hours:
                raise ValueError("a subject was offered that is not (or no longer) requested")
            if offered.hours > available_hours[offered_id]:
                raise ValueError("offered hours exceed the open amount for a subject")

    def clamped_to(self, available: list[RequestedSubject]) -> list[OfferedSubject]:
        """
        This offer's subjects shrunk to what's still open on its request after another offer was accepted:
        subjects no longer requested drop out, hours are capped at what's left. Empty if nothing is left.
        """
        available_hours = {link_id(a.subject): a.hours for a in available}
        return [
            OfferedSubject(subject=s.subject, hours=min(s.hours, available_hours[link_id(s.subject)]))
            for s in self.subjects
            if link_id(s.subject) in available_hours
        ]
