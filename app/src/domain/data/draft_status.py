from enum import StrEnum


class DraftStatus(StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"  # an admin turned it into a partnership
    DECLINED = "declined"
    WITHDRAWN = "withdrawn"
