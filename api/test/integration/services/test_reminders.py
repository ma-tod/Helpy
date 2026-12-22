from datetime import datetime, timedelta

from app.config import CONFIG
from app.src.domain.data.event_type import EventType
from app.src.domain.data.new_request_recipients import NewRequestRecipients
from app.src.domain.data.privileges import Privileges
from app.src.domain.event.models import Event
from app.src.domain.reminder.models import ReminderState
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.services.reminders import send_due_reminders
from test.conftest import make_account
from test.integration.routers.test_notifications import _auth, _offer, _request, _subject, _text, _tutor

# An afternoon in the school's time zone.
AFTERNOON = datetime(2026, 12, 1, 16, 0, tzinfo=CONFIG.zone)


async def _enable(**flags) -> None:
    current = await FeatureFlags.get_or_create()
    current.auto_reminders_enabled = True
    for name, value in flags.items():
        setattr(current, name, value)
    await current.save()


async def test_nothing_is_sent_while_reminders_are_off(outbox):
    math = await _subject()
    await _tutor(math)
    await _request(await make_account(), (math, 2))

    assert not await send_due_reminders(AFTERNOON)
    assert outbox == []


async def test_reminders_only_go_out_in_the_afternoon(outbox):
    await _enable()
    math = await _subject()
    await _tutor(math)
    await _request(await make_account(), (math, 2))

    assert not await send_due_reminders(AFTERNOON.replace(hour=14, minute=59))
    assert not await send_due_reminders(AFTERNOON.replace(hour=19))
    assert outbox == []
    assert await send_due_reminders(AFTERNOON.replace(hour=18, minute=59))


async def test_one_mail_per_tutor_sums_up_the_open_requests(client, outbox):
    await _enable()
    math, latin, art = await _subject("Math"), await _subject("Latin"), await _subject("Art")
    jonas = await _tutor(math, latin, name="Jonas")
    offering = await _tutor(math)
    await _tutor(art)  # nothing suits
    owner = await make_account()
    both = await _request(owner, (math, 2), (latin, 1))
    only_math = await _request(owner, (math, 1))
    hidden = await _request(owner, (math, 1), public=False)
    await _offer(client, offering, only_math, (math, 1))
    own = await _request(jonas, (math, 1))  # a tutor's own request isn't offered to them
    outbox.clear()  # the admins' mail about the offer

    assert await send_due_reminders(AFTERNOON)

    [mail] = [m for m in outbox if m["To"] == jonas.email]
    assert mail["Subject"] == "2 offene Nachhilfe-Anfragen"
    assert "Hallo Jonas," in _text(mail)
    assert "warten noch 2 Anfragen auf Nachhilfe: 2× Math, 1× Latin." in _text(mail)
    # The other math tutor only has the request without their offer, the art tutor gets nothing.
    [other] = [m for m in outbox if m["To"] == offering.email]
    assert other["Subject"] == "2 offene Nachhilfe-Anfragen"  # `both` and Jonas' own request
    assert len(outbox) == 2

    for request in (both, only_math, own):
        stored = await Request.get(request.id)
        assert stored.reminder_count == 1 and stored.last_notified_at is not None
    assert (await Request.get(hidden.id)).reminder_count == 0
    event = await Event.find_one(Event.item_id == both.id, Event.type == EventType.REQUEST_REMINDED)
    assert event.actor is None and event.data == {"recipients": 2}


async def test_with_every_tutor_as_recipient_subjects_dont_matter(outbox):
    await _enable(new_request_recipients=NewRequestRecipients.ALL)
    math, art = await _subject("Math"), await _subject("Art")
    tutor = await _tutor(art)
    await _request(await make_account(), (math, 2))

    assert await send_due_reminders(AFTERNOON)
    [mail] = outbox
    assert mail["To"] == tutor.email
    assert mail["Subject"] == "1 offene Nachhilfe-Anfrage"
    assert "wartet noch 1 Anfrage auf Nachhilfe: 1× Math." in _text(mail)


async def test_rounds_follow_the_interval_in_local_days(outbox):
    await _enable(reminder_interval_days=7)
    math = await _subject()
    await _tutor(math)
    await _request(await make_account(), (math, 2))

    assert await send_due_reminders(AFTERNOON)
    assert not await send_due_reminders(AFTERNOON + timedelta(hours=1))
    assert not await send_due_reminders(AFTERNOON + timedelta(days=6, hours=2))
    # A week later, even an hour earlier in the day than the last round.
    assert await send_due_reminders(AFTERNOON + timedelta(days=7, hours=-1))
    assert len(outbox) == 2


async def test_a_round_without_open_requests_still_counts(outbox):
    await _enable()
    assert await send_due_reminders(AFTERNOON)
    assert (await ReminderState.get_or_create()).last_run_at is not None
    assert outbox == []


async def test_requests_stop_being_reminded_at_the_maximum(outbox):
    await _enable(reminder_interval_days=1, reminder_max_count=1)
    math = await _subject()
    await _tutor(math)
    await _request(await make_account(), (math, 2))

    assert await send_due_reminders(AFTERNOON)
    assert await send_due_reminders(AFTERNOON + timedelta(days=1))
    assert len(outbox) == 1


# --- by hand ---------------------------------------------------------------------------------------


async def _admin():
    return await make_account(Privileges.ADMIN)


async def test_an_admin_reminds_the_tutors_of_one_request(client, outbox):
    math = await _subject("Math")
    tutor = await _tutor(math, name="Jonas")
    offering = await _tutor(math)
    request = await _request(await make_account(), (math, 2))
    await _offer(client, offering, request, (math, 1))
    admin = await _admin()
    outbox.clear()  # the admins' mail about the offer

    response = await client.post(f"/requests/{request.id}/remind", headers=_auth(admin))
    assert response.status_code == 200, response.text
    assert response.json()["last_notified_at"] is not None
    assert response.json()["reminder_count"] == 0  # only automatic ones count

    [mail] = outbox
    assert mail["To"] == tutor.email
    assert mail["Subject"] == "Noch offen: Math, Jahrgang 5"
    assert "für einen Jungen aus Jahrgang 5 noch auf Nachhilfe: Math (2 Stunden pro Woche)" in _text(mail)
    event = await Event.find_one(Event.item_id == request.id, Event.type == EventType.REQUEST_REMINDED)
    assert event.data == {"recipients": 1}


async def test_only_open_public_requests_can_be_reminded_and_only_by_admins(client, outbox):
    math = await _subject()
    owner = await make_account()
    hidden = await _request(owner, (math, 2), public=False)
    closed = await _request(owner, (math, 2))
    closed.closed = True
    await closed.save()
    admin = await _admin()

    assert (await client.post(f"/requests/{hidden.id}/remind", headers=_auth(admin))).status_code == 409
    assert (await client.post(f"/requests/{closed.id}/remind", headers=_auth(admin))).status_code == 409
    public = await _request(owner, (math, 2))
    assert (await client.post(f"/requests/{public.id}/remind", headers=_auth(owner))).status_code == 403
    assert outbox == []


async def test_reminders_are_admin_only_in_the_history_by_default(client):
    math = await _subject()
    owner = await make_account()
    request = await _request(owner, (math, 2))
    await client.post(f"/requests/{request.id}/remind", headers=_auth(await _admin()))

    events = (await client.get(f"/requests/{request.id}/events", headers=_auth(owner))).json()["events"]
    assert EventType.REQUEST_REMINDED not in [e["type"] for e in events]


# --- flags -----------------------------------------------------------------------------------------


async def test_the_maximum_can_be_removed_again(client):
    admin = await _admin()
    response = await client.patch("/settings/feature-flags", json={"reminder_max_count": 3}, headers=_auth(admin))
    assert response.json()["reminder_max_count"] == 3
    response = await client.patch(
        "/settings/feature-flags",
        json={"reminder_interval_days": None, "reminder_max_count": None},
        headers=_auth(admin),
    )
    assert response.json()["reminder_max_count"] is None
    assert response.json()["reminder_interval_days"] == 7
    bad = await client.patch("/settings/feature-flags", json={"reminder_interval_days": 0}, headers=_auth(admin))
    assert bad.status_code == 422
