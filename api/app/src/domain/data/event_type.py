from enum import StrEnum


class EventItemType(StrEnum):
    REQUEST = "request"
    OFFER = "offer"
    PARTNERSHIP = "partnership"
    DRAFT = "draft"


class EventType(StrEnum):
    """`<item type>.<what happened>`"""

    REQUEST_CREATED = "request.created"
    REQUEST_UPDATED = "request.updated"
    REQUEST_CLOSED = "request.closed"
    REQUEST_DELETED = "request.deleted"
    REQUEST_SEEN_BY_ADMIN = "request.seen_by_admin"
    REQUEST_REMINDED = "request.reminded"

    OFFER_CREATED = "offer.created"
    OFFER_UPDATED = "offer.updated"
    OFFER_FORWARDED = "offer.forwarded"
    OFFER_ACCEPTED = "offer.accepted"
    OFFER_DECLINED = "offer.declined"
    OFFER_WITHDRAWN = "offer.withdrawn"
    OFFER_RESUBMITTED = "offer.resubmitted"
    OFFER_SHRUNK = "offer.shrunk"
    OFFER_DELETED = "offer.deleted"
    OFFER_SEEN_BY_ADMIN = "offer.seen_by_admin"

    PARTNERSHIP_CREATED = "partnership.created"
    PARTNERSHIP_SUBJECTS_CHANGED = "partnership.subjects_changed"
    PARTNERSHIP_NOTES_CHANGED = "partnership.notes_changed"
    PARTNERSHIP_ENDED = "partnership.ended"
    PARTNERSHIP_DELETED = "partnership.deleted"

    DRAFT_CREATED = "draft.created"
    DRAFT_UPDATED = "draft.updated"
    DRAFT_ACCEPTED = "draft.accepted"
    DRAFT_DECLINED = "draft.declined"
    DRAFT_WITHDRAWN = "draft.withdrawn"
    DRAFT_DELETED = "draft.deleted"

    @property
    def item_type(self) -> EventItemType:
        return EventItemType(self.value.split(".", 1)[0])
