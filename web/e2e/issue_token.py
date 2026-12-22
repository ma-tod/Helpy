"""Prints a new token for an account of the browser tests' database, like the one a mail would carry:
`issue_token.py <email> <verify_email|reset_password>`. Runs from api/ (see `mailedToken` in api.ts), with the API's
own code, so the token is stored exactly as the API stores it."""

import asyncio
import os
import sys
from datetime import timedelta

# Fixed on purpose: it must never be the database from `.env`.
os.environ["DATABASE_NAME"] = "helpy_e2e"
sys.path.insert(0, os.getcwd())

from beanie import init_beanie  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from app.config import CONFIG  # noqa: E402
from app.src.domain.account.models import Account, Member, Teacher, User  # noqa: E402
from app.src.domain.data.token_purpose import TokenPurpose  # noqa: E402
from app.src.domain.subject.models import Subject  # noqa: E402
from app.src.domain.token.models import AccountToken  # noqa: E402


async def main(email: str, purpose: str) -> None:
    client = AsyncIOMotorClient(CONFIG.database_url, tz_aware=True)
    await init_beanie(
        client.get_database(CONFIG.database_name),
        document_models=[Account, Member, Teacher, User, Subject, AccountToken],
    )
    account = await Account.find_one(Account.email == email, with_children=True)
    if account is None:
        sys.exit(f"no account with {email}")
    print(
        await AccountToken.issue(
            account, TokenPurpose(purpose), valid_for=timedelta(hours=1)
        )
    )


asyncio.run(main(*sys.argv[1:]))
