from enum import StrEnum


class Privileges(StrEnum):
    ADMIN = "admin"
    MEMBER = "member"
    TEACHER = "teacher"
    USER = "user"
