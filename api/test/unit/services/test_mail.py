import smtplib

import pytest

from app.config import MAIL_SETTINGS
from app.src.domain.data.email_language import EmailLanguage
from app.src.domain.data.gender import Gender
from app.src.services.mail import Action, accounts, notifications, render, send_mail, send_mails, sender, website_link

# The real delivery, taken before the autouse `outbox` fixture replaces it.
real_deliver = sender._deliver


class FakeSMTP:
    """Stands in for smtplib.SMTP / SMTP_SSL and records what the sender does with it."""

    instances: list["FakeSMTP"] = []
    fail_with: Exception | None = None
    refused: set[str] = set()

    def __init__(self, host, port, timeout=None, context=None):
        self.host, self.port, self.context = host, port, context
        self.calls: list[str] = []
        self.sent = []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.calls.append("quit")

    def starttls(self, context=None):
        self.calls.append("starttls")

    def login(self, user, password):
        self.calls.append(f"login {user}")

    def send_message(self, message):
        if FakeSMTP.fail_with is not None:
            raise FakeSMTP.fail_with
        if message["To"] in FakeSMTP.refused:
            raise smtplib.SMTPRecipientsRefused({message["To"]: (550, b"no such user")})
        self.sent.append(message)


@pytest.fixture
def smtp(monkeypatch):
    """Puts the real delivery back (instead of the outbox) and swaps in FakeSMTP for both connection types."""
    FakeSMTP.instances, FakeSMTP.fail_with, FakeSMTP.refused = [], None, set()
    monkeypatch.setattr(sender, "_deliver", real_deliver)
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_host", "mail.example.com")
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_port", 587)
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_user", "")
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_security", "none")
    monkeypatch.setattr(sender.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(sender.smtplib, "SMTP_SSL", FakeSMTP)
    return FakeSMTP


async def test_outbox_collects_the_built_mails(outbox):
    await send_mail("a@example.com", "Hello", "plain text", "<p>html</p>")

    [mail] = outbox
    assert mail["To"] == "a@example.com"
    assert mail["Subject"] == "Hello"
    assert mail["From"] == f"{MAIL_SETTINGS.sender_name} <{MAIL_SETTINGS.sender}>"
    assert [part.get_content_type() for part in mail.iter_parts()] == ["text/plain", "text/html"]
    assert mail.get_body(("plain",)).get_content().strip() == "plain text"
    assert mail.get_body(("html",)).get_content().strip() == "<p>html</p>"


async def test_mail_is_only_logged_while_sending_is_off(monkeypatch, outbox):
    monkeypatch.setattr(MAIL_SETTINGS, "send_emails", False)
    await send_mail("a@example.com", "Hello", "text", "<p>html</p>")
    assert outbox == []


async def test_sends_without_encryption(smtp):
    await send_mail("a@example.com", "Hello", "plain text", "<p>html</p>")

    [connection] = smtp.instances
    assert (connection.host, connection.port, connection.context) == ("mail.example.com", 587, None)
    assert connection.calls == ["quit"]  # no starttls, no login without a user
    [message] = connection.sent
    assert message["To"] == "a@example.com"


async def test_starttls_and_login(monkeypatch, smtp):
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_security", "starttls")
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_user", "school@example.com")
    await send_mail("a@example.com", "Hello", "text", "<p>html</p>")
    assert smtp.instances[0].calls == ["starttls", "login school@example.com", "quit"]


async def test_ssl_connects_with_tls_context(monkeypatch, smtp):
    monkeypatch.setattr(MAIL_SETTINGS, "smtp_security", "ssl")
    await send_mail("a@example.com", "Hello", "text", "<p>html</p>")
    [connection] = smtp.instances
    assert connection.context is not None
    assert "starttls" not in connection.calls


@pytest.mark.parametrize("error", [smtplib.SMTPRecipientsRefused({}), ConnectionRefusedError()])
async def test_sending_errors_are_swallowed(smtp, error):
    smtp.fail_with = error
    await send_mail("a@example.com", "Hello", "text", "<p>html</p>")  # must not raise


async def test_sends_many_mails_over_one_connection_past_a_refused_recipient(smtp):
    smtp.refused = {"b@example.com"}
    await send_mails([(f"{name}@example.com", "Hello", "text", "<p>html</p>") for name in ("a", "b", "c")])

    [connection] = smtp.instances
    assert [m["To"] for m in connection.sent] == ["a@example.com", "c@example.com"]


async def test_no_connection_without_mails(smtp):
    await send_mails([])
    assert smtp.instances == []


def test_website_link_joins_paths(monkeypatch):
    monkeypatch.setattr(MAIL_SETTINGS, "website_url", "https://helpy.school.de/")
    assert website_link("/verify?token=abc") == "https://helpy.school.de/verify?token=abc"
    assert website_link() == "https://helpy.school.de/"


def test_render_text_and_html_carry_the_same_content(monkeypatch):
    monkeypatch.setattr(MAIL_SETTINGS, "school_name", "Gymnasium Musterstadt")
    monkeypatch.setattr(MAIL_SETTINGS, "website_url", "https://helpy.school.de")

    text, html = render(
        EmailLanguage.DE, "Neue Anfrage", ["Es gibt <neue> Anfragen."], Action("Ansehen", "/requests/1")
    )

    assert text.startswith("Gymnasium Musterstadt\n\nNeue Anfrage\n\nEs gibt <neue> Anfragen.\n")
    assert "Ansehen: https://helpy.school.de/requests/1" in text
    assert "Diese E-Mail wurde automatisch von Gymnasium Musterstadt verschickt." in text
    assert '<html lang="de">' in html
    assert "Es gibt &lt;neue&gt; Anfragen." in html  # texts are escaped
    assert 'href="https://helpy.school.de/requests/1"' in html


def test_render_without_action_in_english():
    text, html = render(EmailLanguage.EN, "Hello", ["One.", "Two."])
    assert "This email was sent automatically by" in text
    assert "One.\n\nTwo.\n" in text
    assert html.count("<a ") == 1  # only the footer link


@pytest.mark.parametrize("language", list(EmailLanguage))
@pytest.mark.parametrize(
    "build",
    [
        lambda language: accounts.verification_mail(language, "Mira", "abc"),
        lambda language: accounts.already_registered_mail(language, "Mira", "abc"),
        lambda language: accounts.approved_mail(language, "Mira"),
        lambda language: accounts.password_reset_mail(language, "Mira", "abc"),
    ],
)
def test_account_mails_exist_in_every_language(build, language):
    subject, text, html = build(language)
    assert subject and subject in text
    assert "Mira" in text and "Mira" in html
    assert f'<html lang="{language}">' in html


@pytest.mark.parametrize("language", list(EmailLanguage))
@pytest.mark.parametrize(
    "build",
    [
        lambda language: notifications.request_published_mail(language, "Mira", 7, Gender.FEMALE, [("Math", 2)]),
        lambda language: notifications.request_published_mail(
            language, "Mira", 7, Gender.MALE, [("Math", 2)], reminder=True
        ),
        lambda language: notifications.reminder_digest_mail(language, "Mira", 1, [("Math", 1)]),
        lambda language: notifications.reminder_digest_mail(language, "Mira", 3, [("Math", 2), ("Latin", 1)]),
        lambda language: notifications.request_created_mail(language, "Mira", "Sabine", "r1"),
        lambda language: notifications.offer_created_mail(language, "Mira", "Jonas", "r1", resubmitted=False),
        lambda language: notifications.offer_created_mail(language, "Mira", "Jonas", "r1", resubmitted=True),
        lambda language: notifications.offer_forwarded_mail(language, "Mira", "Emil"),
        lambda language: notifications.partnership_mail(language, "Mira", "Emil", "/p/1", True, "Mondays\nat 3"),
        lambda language: notifications.partnership_mail(language, "Mira", "Emil", "/p/1", False),
        lambda language: notifications.offer_changed_mail(language, "Mira", "o1"),
        lambda language: notifications.offer_deleted_mail(language, "Mira"),
    ],
)
def test_notification_mails_exist_in_every_language(build, language):
    subject, text, html = build(language)
    assert subject and subject in text
    assert "Mira" in text and "Mira" in html
    assert f'<html lang="{language}">' in html


@pytest.mark.parametrize(
    ("language", "gender", "expected"),
    [
        (
            EmailLanguage.DE,
            Gender.MALE,
            "für einen Jungen aus Jahrgang 7: Math (1 Stunde pro Woche), Latin (1,5 Stunden pro Woche).",
        ),
        (EmailLanguage.DE, Gender.DIVERSE, "für eine Person aus Jahrgang 7"),
        (EmailLanguage.EN, Gender.FEMALE, "for a girl in year 7: Math (1 hour a week), Latin (1.5 hours a week)."),
    ],
)
def test_request_published_mail_says_who_and_what(language, gender, expected):
    subject, text, _ = notifications.request_published_mail(language, "Mira", 7, gender, [("Math", 1), ("Latin", 1.5)])
    assert expected in text
    assert "Math, Latin" in subject and "7" in subject
