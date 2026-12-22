import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Annotated

from beanie import Document, Indexed, Link
from pydantic import Field

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.token_purpose import TokenPurpose


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class AccountToken(Document):
    """A single-use token sent by mail. Only its hash is stored."""

    account: Link[Account]
    purpose: TokenPurpose
    token_hash: Annotated[str, Indexed(unique=True)]
    expires_at: datetime
    used_at: datetime | None = None
    created_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "account_tokens"

    @classmethod
    async def issue(cls, account: Account, purpose: TokenPurpose, valid_for: timedelta) -> str:
        token = secrets.token_urlsafe(32)
        await cls(account=account, purpose=purpose, token_hash=_hash(token), expires_at=utc_now() + valid_for).insert()
        return token

    @classmethod
    async def find_by_token(cls, token: str, purpose: TokenPurpose) -> "AccountToken | None":
        return await cls.find_one(cls.token_hash == _hash(token), cls.purpose == purpose)

    @classmethod
    async def issued_since(cls, account: Account, purpose: TokenPurpose, since: datetime) -> bool:
        found = await cls.find_one({"account.$id": account.id, "purpose": purpose, "created_at": {"$gt": since}})
        return found is not None

    @classmethod
    async def use_all(cls, account: Account, purpose: TokenPurpose) -> None:
        """Marks every unused token of the account for this purpose used, so older links stop working."""
        await cls.get_pymongo_collection().update_many(
            {"account.$id": account.id, "purpose": purpose, "used_at": None}, {"$set": {"used_at": utc_now()}}
        )

    async def use(self) -> bool:
        """Two concurrent uses can't both succeed. Returns whether this call used it."""
        now = utc_now()
        result = await self.get_pymongo_collection().update_one(
            {"_id": self.id, "used_at": None, "expires_at": {"$gt": now}}, {"$set": {"used_at": now}}
        )
        if result.modified_count == 1:
            self.used_at = now
            return True
        return False
