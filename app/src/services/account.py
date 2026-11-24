from datetime import datetime, timedelta

from app.src.domain.account.models import Account

LAST_ONLINE_THROTTLE = timedelta(minutes=5)


async def touch_last_online(account: Account) -> None:
    """
    Bumps account.last_online to now, but only writes to the DB if more than
    LAST_ONLINE_THROTTLE has passed since the last update - avoids a write on every single
    authenticated request. Uses a targeted $set instead of a full save() to avoid rewriting
    the whole document for a one-field change.
    """
    now = datetime.now()
    if now - account.last_online < LAST_ONLINE_THROTTLE:
        return
    account.last_online = now
    await account.set({Account.last_online: now})
