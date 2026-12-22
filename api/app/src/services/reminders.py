import asyncio
from datetime import datetime

import structlog
from beanie.operators import In

from app.config import CONFIG
from app.src.domain.common import utc_now
from app.src.domain.data.event_type import EventType
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.reminder.models import ReminderState
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.services.events import record_event
from app.src.services.mail import send_mails
from app.src.services.notifications import reminder_digests

logger = structlog.get_logger()

# Local hours in which reminders go out: from 15:00 to 18:59.
SEND_FROM_HOUR, SEND_UNTIL_HOUR = 15, 19
CHECK_EVERY_SECONDS = 60 * 60


def _is_due(state: ReminderState, flags: FeatureFlags, now: datetime) -> bool:
    local = now.astimezone(CONFIG.zone)
    if not SEND_FROM_HOUR <= local.hour < SEND_UNTIL_HOUR:
        return False
    if state.last_run_at is None:
        return True
    # Counted in local days, so the rounds stay in the afternoon instead of drifting an hour later each time.
    return (local.date() - state.last_run_at.astimezone(CONFIG.zone).date()).days >= flags.reminder_interval_days


async def send_due_reminders(now: datetime | None = None) -> bool:
    """Sends a reminder round if one is due. Returns whether it did."""
    now = now or utc_now()
    flags = await FeatureFlags.get_or_create()
    if not flags.auto_reminders_enabled:
        return False
    state = await ReminderState.get_or_create()
    if not _is_due(state, flags, now):
        return False

    filters = [Request.deleted == False, Request.closed == False, Request.visibility_status == RequestVisibility.PUBLIC]
    if flags.reminder_max_count is not None:
        filters.append(Request.reminder_count < flags.reminder_max_count)
    requests = await Request.find(*filters).to_list()
    queued, reached = await reminder_digests(requests) if requests else ([], {})

    # The round counts even when nothing was open, so the rhythm stays the same.
    state.last_run_at = now
    await state.save()
    if reached:
        await Request.find(In(Request.id, list(reached))).update(
            {"$inc": {"reminder_count": 1}, "$set": {"last_notified_at": now}}
        )
        for request_id, recipients in reached.items():
            # Nobody did it - a system action.
            await record_event(EventType.REQUEST_REMINDED, request_id, None, {"recipients": recipients})
    await send_mails(queued)
    logger.info("Reminders sent", mails=len(queued), requests=len(reached))
    return True


async def run_reminders() -> None:
    """Checks every hour until cancelled (on shutdown). An error is logged and tried again in the next check."""
    while True:
        try:
            await send_due_reminders()
        except Exception:
            logger.exception("Reminder check failed")
        await asyncio.sleep(CHECK_EVERY_SECONDS)
