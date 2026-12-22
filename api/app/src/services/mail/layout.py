from dataclasses import dataclass
from html import escape

from app.config import MAIL_SETTINGS
from app.src.domain.data.email_language import EmailLanguage

_FOOTER = {
    EmailLanguage.DE: "Diese E-Mail wurde automatisch von {school} verschickt.",
    EmailLanguage.EN: "This email was sent automatically by {school}.",
}


@dataclass(frozen=True)
class Action:
    """A button in the HTML version, a plain link in the text version."""

    label: str
    path: str  # on the website, e.g. "/verify?token=..."


def website_link(path: str = "") -> str:
    return MAIL_SETTINGS.website_url.rstrip("/") + "/" + path.lstrip("/")


def render(
    language: EmailLanguage, heading: str, paragraphs: list[str], action: Action | None = None
) -> tuple[str, str]:
    """Returns (text, html). All given texts are plain text."""
    school = MAIL_SETTINGS.school_name
    footer = _FOOTER[language].format(school=school)
    home = website_link()

    text_parts = [school, "", heading, "", *[p for paragraph in paragraphs for p in (paragraph, "")]]
    if action is not None:
        text_parts += [f"{action.label}: {website_link(action.path)}", ""]
    text_parts += ["--", footer, home]
    text = "\n".join(text_parts) + "\n"

    body = "".join(
        f'<p style="margin:0 0 16px;white-space:pre-line">{escape(paragraph)}</p>' for paragraph in paragraphs
    )
    if action is not None:
        body += (
            f'<p style="margin:24px 0"><a href="{escape(website_link(action.path))}" '
            'style="background:#f3a423;color:#1f2328;padding:12px 20px;border-radius:6px;'
            f'text-decoration:none;font-weight:600">{escape(action.label)}</a></p>'
        )
    html = (
        f'<!DOCTYPE html><html lang="{language}"><body style="margin:0;padding:24px;background:#f3f4f6;'
        'font-family:Arial,sans-serif;color:#1f2328;line-height:1.5">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px">'
        f'<p style="margin:0 0 24px;font-weight:700">{escape(school)}</p>'
        f'<h1 style="margin:0 0 16px;font-size:20px">{escape(heading)}</h1>'
        f"{body}"
        '<p style="margin:32px 0 0;font-size:13px;color:#565e6b">'
        f'{escape(footer)}<br><a href="{escape(home)}" style="color:#565e6b">{escape(home)}</a></p>'
        "</div></body></html>"
    )
    return text, html
