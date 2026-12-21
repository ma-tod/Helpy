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


def _deliver(message: EmailMessage) -> None:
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
        smtp.send_message(message)


async def send_mail(to: str, subject: str, text: str, html: str) -> None:
    """Sends one mail, or only logs it while `SEND_EMAILS` is off. Errors are logged, never raised."""
    if not MAIL_SETTINGS.send_emails:
        logger.info("Mail not sent (SEND_EMAILS is off)", to=to, subject=subject)
        return
    try:
        await asyncio.to_thread(_deliver, build_message(to, subject, text, html))
    except (smtplib.SMTPException, OSError):
        logger.exception("Mail could not be sent", to=to, subject=subject)
