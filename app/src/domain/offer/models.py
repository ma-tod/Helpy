from datetime import datetime

from beanie import Document, Link
from pydantic import BaseModel, Field, model_validator

from app.src.domain.account.models import Member
from app.src.domain.data.offer_status import OfferStatus
from app.src.domain.data.subjects import Subjects
from app.src.domain.request.models import Request


class OfferedSubject(BaseModel):
    subject: Subjects
    hours: float = Field(gt=0)


class Offer(Document):
    request: Link[Request]
    member: Link[Member]
    subjects: list[OfferedSubject] = Field(min_length=1)
    price: float = Field(ge=0, description="total price proposed for the offered hours")
    additional_info: str = Field(default="", max_length=300)
    status: OfferStatus = Field(default=OfferStatus.PENDING)
    created_at: datetime = Field(default_factory=datetime.now)
    responded_at: datetime | None = Field(default=None)
    deleted: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)

    @model_validator(mode="after")
    def no_duplicate_subjects(self) -> "Offer":
        offered = [s.subject for s in self.subjects]
        if len(offered) != len(set(offered)):
            raise ValueError("each subject can only appear once per offer")
        return self

    @property
    def total_hours(self) -> float:
        return sum(s.hours for s in self.subjects)

    @classmethod
    def matching_request(
        cls,
        request: Request,
        member: Member,
        subjects: list[OfferedSubject],
        price: float,
        additional_info: str = "",
    ) -> "Offer":
        """Builds an offer, rejecting subjects/hours that were never requested."""
        requested_hours = {requested.subject: requested.hours for requested in request.subjects}
        for offered in subjects:
            if offered.subject not in requested_hours:
                raise ValueError(f"{offered.subject} was not requested")
            if offered.hours > requested_hours[offered.subject]:
                raise ValueError(f"offered hours for {offered.subject} exceed the requested amount")

        return cls(
            request=request,
            member=member,
            subjects=subjects,
            price=price,
            additional_info=additional_info,
        )
