import asyncio
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

import structlog

from app.config import MAIL_SETTINGS

logger = structlog.get_logger()

SMTP_TIMEOUT_SECONDS = 30


def build_message(to: str, subject: str, text: str, html: str) -> EmailMessage:
    """A multipart mail: the plain text version first, the HTML version as the alternative clients prefer."""
    message = EmailMessage()
    message["From"] = formataddr((MAIL_SETTINGS.sender_name, MAIL_SETTINGS.sender))
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    message.add_alternative(html, subtype="html")
    return message


def _deliver(messages: list[EmailMessage]) -> None:
    # One connection for all.
    settings = MAIL_SETTINGS
    if settings.smtp_security == "ssl":
        smtp: smtplib.SMTP = smtplib.SMTP_SSL(
            settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS, context=ssl.create_default_context()
        )
    else:
        smtp = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS)
    with smtp:
        if settings.smtp_security == "starttls":
            smtp.starttls(context=ssl.create_default_context())
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        for message in messages:
            try:
                smtp.send_message(message)
            except (smtplib.SMTPRecipientsRefused, smtplib.SMTPResponseException):
                logger.exception("Mail could not be sent", to=message["To"], subject=message["Subject"])


Mail = tuple[str, str, str, str]  # to, subject, text, html


async def send_mails(mails: list[Mail]) -> None:
    """Sends the mails, or only logs them while `SEND_EMAILS` is off. Errors are logged, never raised."""
    if not mails:
        return
    if not MAIL_SETTINGS.send_emails:
        for to, subject, _, _ in mails:
            logger.info("Mail not sent (SEND_EMAILS is off)", to=to, subject=subject)
        return
    try:
        await asyncio.to_thread(_deliver, [build_message(*mail) for mail in mails])
    except (smtplib.SMTPException, OSError):
        logger.exception("Mails could not be sent", count=len(mails))


async def send_mail(to: str, subject: str, text: str, html: str) -> None:
    await send_mails([(to, subject, text, html)])
