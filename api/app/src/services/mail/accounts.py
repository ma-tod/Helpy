"""Mails about an account itself. Each function returns (subject, text, html) for `send_mail`."""

from app.config import MAIL_SETTINGS
from app.src.domain.data.email_language import EmailLanguage
from app.src.services.mail.layout import Action, render

MailContent = tuple[str, str, str]


def _mail(language: EmailLanguage, subject: str, paragraphs: list[str], action: Action) -> MailContent:
    return subject, *render(language, subject, paragraphs, action)


def verification_mail(language: EmailLanguage, name: str, token: str) -> MailContent:
    school = MAIL_SETTINGS.school_name
    action_path = f"/verify?token={token}"
    if language == EmailLanguage.DE:
        return _mail(
            language,
            "Bestätige deine E-Mail-Adresse",
            [
                f"Hallo {name},",
                f"bitte bestätige deine E-Mail-Adresse, damit du dich bei {school} anmelden kannst.",
                "Der Link ist 24 Stunden gültig. Wenn du dich nicht registriert hast, kannst du diese E-Mail "
                "ignorieren.",
            ],
            Action("E-Mail-Adresse bestätigen", action_path),
        )
    return _mail(
        language,
        "Confirm your email address",
        [
            f"Hello {name},",
            f"please confirm your email address so you can log in to {school}.",
            "The link is valid for 24 hours. If you didn't register, you can ignore this email.",
        ],
        Action("Confirm email address", action_path),
    )


def already_registered_mail(language: EmailLanguage, name: str) -> MailContent:
    school = MAIL_SETTINGS.school_name
    if language == EmailLanguage.DE:
        return _mail(
            language,
            "Du hast schon ein Konto",
            [
                f"Hallo {name},",
                f"gerade wollte sich jemand mit dieser E-Mail-Adresse bei {school} registrieren. Für diese Adresse "
                "gibt es aber schon ein Konto.",
                "Wenn du das warst, melde dich einfach an. Wenn nicht, kannst du diese E-Mail ignorieren.",
            ],
            Action("Anmelden", "/login"),
        )
    return _mail(
        language,
        "You already have an account",
        [
            f"Hello {name},",
            f"someone just tried to register at {school} with this email address, but it already has an account.",
            "If that was you, just log in. If not, you can ignore this email.",
        ],
        Action("Log in", "/login"),
    )


def approved_mail(language: EmailLanguage, name: str) -> MailContent:
    school = MAIL_SETTINGS.school_name
    if language == EmailLanguage.DE:
        return _mail(
            language,
            "Dein Konto wurde freigegeben",
            [f"Hallo {name},", f"die Schule hat dein Konto bei {school} freigegeben. Du kannst dich jetzt anmelden."],
            Action("Anmelden", "/login"),
        )
    return _mail(
        language,
        "Your account has been approved",
        [f"Hello {name},", f"the school has approved your account at {school}. You can log in now."],
        Action("Log in", "/login"),
    )
