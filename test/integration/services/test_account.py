from datetime import datetime, timedelta

from app.src.services.account import LAST_ONLINE_THROTTLE, touch_last_online
from test.conftest import make_account


async def test_touch_last_online_updates_when_stale(client):
    account = await make_account()
    account.last_online = datetime.now() - LAST_ONLINE_THROTTLE - timedelta(seconds=1)
    await account.save()

    await touch_last_online(account)

    refetched = await account.get(account.id)
    assert refetched.last_online - datetime.now() < timedelta(seconds=1)


async def test_touch_last_online_is_noop_when_recent(client):
    account = await make_account()
    # Old enough to clearly differ from "now" if the throttle failed to prevent a write,
    # but still well inside LAST_ONLINE_THROTTLE so no write should happen at all.
    recent = datetime.now() - (LAST_ONLINE_THROTTLE / 2)
    account.last_online = recent
    await account.save()

    await touch_last_online(account)

    refetched = await account.get(account.id)
    assert abs(refetched.last_online - recent) < timedelta(seconds=1)
