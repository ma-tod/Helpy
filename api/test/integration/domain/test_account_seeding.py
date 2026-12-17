from app.config import DEFAULT_ADMIN_CONFIG
from app.src.domain.account.models import Account
from app.src.domain.data.privileges import Privileges


async def test_ensure_default_admin_creates_one_when_none_exists(client):
    # clean_db already seeded one admin before this test runs - remove it to test the empty-DB path.
    await Account.find({"privileges": Privileges.ADMIN}).delete()
    assert await Account.find({"privileges": Privileges.ADMIN}).count() == 0

    await Account.ensure_default_admin()

    admins = await Account.find({"privileges": Privileges.ADMIN}).to_list()
    assert len(admins) == 1
    assert admins[0].email == DEFAULT_ADMIN_CONFIG.email


async def test_ensure_default_admin_is_noop_when_one_already_exists(client):
    existing = await Account.find_one({"privileges": Privileges.ADMIN})
    assert existing is not None

    await Account.ensure_default_admin()

    admins = await Account.find({"privileges": Privileges.ADMIN}).to_list()
    assert len(admins) == 1
    assert admins[0].id == existing.id
