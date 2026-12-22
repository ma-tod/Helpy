import os
from email.message import EmailMessage
from uuid import uuid4

import pytest

# Must run before anything imports app.config, so integration tests hit a disposable DB
# instead of the real one. Harmless for unit tests, which never touch the DB at all.
os.environ["DATABASE_NAME"] = "helpy_test"

from app.config import MAIL_SETTINGS
from app.src.domain.account.models import Account, Member, Teacher, User
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.services.auth.jwt import access_security
from app.src.services.auth.password import get_password_hash
from app.src.services.mail import sender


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
        tos_version=1,  # the first terms version, current until a test changes the terms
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


@pytest.fixture(autouse=True)
def outbox(monkeypatch) -> list[EmailMessage]:
    """Collects every mail the app sends during a test instead of delivering it, so no test ever reaches a mail
    server. Sending is switched on, so the mails are built exactly as they would go out. Take it as a parameter to
    assert on them, e.g. `mail["To"]` or `mail.get_body(("plain",)).get_content()`."""
    mails: list[EmailMessage] = []
    monkeypatch.setattr(MAIL_SETTINGS, "send_emails", True)
    monkeypatch.setattr(sender, "_deliver", mails.extend)
    return mails
