from enum import StrEnum


class PartnershipOrigin(StrEnum):
    OFFER = "offer"  # an accepted offer on a request
    DIRECT = "direct"  # created directly by an admin, without request/offer
    DRAFT = "draft"  # a member's draft ("I'm tutoring ...") accepted by an admin
