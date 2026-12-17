import os
from uuid import uuid4

# Must run before anything imports app.config, so integration tests hit a disposable DB
# instead of the real one. Harmless for unit tests, which never touch the DB at all.
os.environ["DATABASE_NAME"] = "helpy_test"

from app.src.domain.account.models import Account, Member, Teacher, User
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.services.auth.jwt import access_security
from app.src.services.auth.password import get_password_hash


async def make_account(privileges: Privileges = Privileges.USER, **overrides) -> Account:
    """Inserts a minimal, valid Account (or subclass) for tests that need one, with every
    non-essential field filled with a placeholder. Integration-only (does a real DB insert)."""
    cls = {Privileges.MEMBER: Member, Privileges.TEACHER: Teacher}.get(
        privileges, User if privileges != Privileges.ADMIN else Account
    )
    defaults = dict(
        name="Test Account",
        email=f"{uuid4()}@example.com",
        secret=get_password_hash("password123"),
        gender=Gender.DIVERSE,
        privileges=privileges,
        public_bio="",
        admin_notes="",
        admin_info="",
        tos_agreed=True,
    )
    if cls is Member:
        defaults.setdefault("year", 1)
        defaults.setdefault("subjects", [])
    elif cls is Teacher:
        defaults.setdefault("subjects", [])
    defaults.update(overrides)
    return await cls(**defaults).insert()


def token_for(account: Account) -> str:
    """A valid access token for the given account, bypassing the login flow for test setup."""
    return access_security.create_access_token(subject={"id": str(account.id)})
