from enum import StrEnum


class OfferStatus(StrEnum):
    PENDING = "pending"
    FORWARDED = "forwarded"  # approved by an admin, waiting for the request owner to accept/decline
    ACCEPTED = "accepted"
    DECLINED = "declined"
    WITHDRAWN = "withdrawn"
