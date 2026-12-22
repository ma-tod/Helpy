"""Mails telling someone what happened to an item, with a link to it on the website. They only name what the recipient
sees there anyway. Each function returns (subject, text, html) for `send_mails`."""

from app.config import MAIL_SETTINGS
from app.src.domain.data.email_language import EmailLanguage
from app.src.domain.data.gender import Gender
from app.src.services.mail.layout import Action, render

MailContent = tuple[str, str, str]


def _pick(language: EmailLanguage, de: str, en: str) -> str:
    return de if language == EmailLanguage.DE else en


def _mail(language: EmailLanguage, subject: str, name: str, paragraphs: list[str], action: Action) -> MailContent:
    greeting = _pick(language, f"Hallo {name},", f"Hello {name},")
    return subject, *render(language, subject, [greeting, *paragraphs], action)


_STUDENT = {
    EmailLanguage.DE: {Gender.MALE: "einen Jungen", Gender.FEMALE: "ein Mädchen", Gender.DIVERSE: "eine Person"},
    EmailLanguage.EN: {Gender.MALE: "a boy", Gender.FEMALE: "a girl", Gender.DIVERSE: "a person"},
}


def _hours(language: EmailLanguage, hours: float) -> str:
    number = f"{hours:g}"
    if language == EmailLanguage.DE:
        return f"{number.replace('.', ',')} {'Stunde' if hours == 1 else 'Stunden'} pro Woche"
    return f"{number} {'hour' if hours == 1 else 'hours'} a week"


def request_published_mail(
    language: EmailLanguage, name: str, year: int, gender: Gender, subjects: list[tuple[str, float]]
) -> MailContent:
    """Tells a tutor enough to see whether the request suits them."""
    labels = ", ".join(label for label, _ in subjects)
    wanted = ", ".join(f"{label} ({_hours(language, hours)})" for label, hours in subjects)
    student = _STUDENT[language][gender]
    return _mail(
        language,
        _pick(language, f"Neue Anfrage: {labels}, Jahrgang {year}", f"New request: {labels}, year {year}"),
        name,
        [
            _pick(
                language,
                f"bei {MAIL_SETTINGS.school_name} gibt es eine neue Anfrage für {student} aus Jahrgang {year}: "
                f"{wanted}. Vielleicht passt das zu dir?",
                f"there is a new request at {MAIL_SETTINGS.school_name} for {student} in year {year}: {wanted}. "
                "Maybe it suits you?",
            )
        ],
        Action(_pick(language, "Anfragen ansehen", "See requests"), "/find-requests"),
    )


def request_created_mail(language: EmailLanguage, name: str, owner: str, request_id: str) -> MailContent:
    return _mail(
        language,
        _pick(language, "Neue Anfrage zum Prüfen", "New request to check"),
        name,
        [
            _pick(
                language,
                f"{owner} hat eine Nachhilfe-Anfrage gestellt. Prüfe sie und veröffentliche sie für die "
                "Nachhilfelehrer.",
                f"{owner} has asked for tutoring. Check the request and publish it for the tutors.",
            )
        ],
        Action(_pick(language, "Anfrage ansehen", "See request"), f"/admin/requests/{request_id}"),
    )


def offer_created_mail(
    language: EmailLanguage, name: str, member: str, request_id: str, resubmitted: bool
) -> MailContent:
    if resubmitted:
        text = _pick(
            language,
            f"{member} hat ein zurückgezogenes Angebot wieder eingereicht. Bitte prüfe es.",
            f"{member} has resubmitted an offer they had withdrawn. Please check it.",
        )
    else:
        text = _pick(
            language,
            f"{member} hat ein Angebot zu einer Anfrage gemacht. Bitte prüfe es.",
            f"{member} has made an offer on a request. Please check it.",
        )
    return _mail(
        language,
        _pick(language, "Neues Angebot zum Prüfen", "New offer to check"),
        name,
        [text],
        Action(_pick(language, "Angebot ansehen", "See offer"), f"/admin/requests/{request_id}"),
    )


def offer_forwarded_mail(language: EmailLanguage, name: str, student: str) -> MailContent:
    return _mail(
        language,
        _pick(language, f"Ein Angebot für {student}", f"An offer for {student}"),
        name,
        [
            _pick(
                language,
                f"für {student} gibt es ein Nachhilfe-Angebot. Schau es dir an und entscheide, ob du es annimmst.",
                f"there is a tutoring offer for {student}. Have a look and decide whether you accept it.",
            )
        ],
        Action(_pick(language, "Angebot ansehen", "See offer"), "/offers"),
    )


def partnership_mail(
    language: EmailLanguage, name: str, student: str, path: str, as_tutor: bool, member_message: str = ""
) -> MailContent:
    if as_tutor:
        text = _pick(
            language,
            f"du gibst jetzt {student} Nachhilfe. Auf der Website findest du alles, was ihr dafür braucht.",
            f"you are now tutoring {student}. You'll find everything you need on the website.",
        )
    else:
        text = _pick(
            language,
            f"{student} bekommt jetzt Nachhilfe. Auf der Website siehst du, wer sie gibt.",
            f"{student} now gets tutoring. The website shows who gives it.",
        )
    paragraphs = [text]
    if member_message:
        paragraphs += [_pick(language, "Nachricht der Schule:", "Message from the school:"), member_message]
    return _mail(
        language,
        _pick(language, "Neue Nachhilfe-Partnerschaft", "New tutoring partnership"),
        name,
        paragraphs,
        Action(_pick(language, "Partnerschaft ansehen", "See partnership"), path),
    )


def offer_changed_mail(language: EmailLanguage, name: str, offer_id: str) -> MailContent:
    return _mail(
        language,
        _pick(language, "Dein Angebot hat sich geändert", "Your offer has changed"),
        name,
        [_pick(language, "bei einem deiner Angebote hat sich etwas geändert.", "one of your offers has changed.")],
        Action(_pick(language, "Angebot ansehen", "See offer"), f"/my-offers/{offer_id}"),
    )


def offer_deleted_mail(language: EmailLanguage, name: str) -> MailContent:
    return _mail(
        language,
        _pick(language, "Dein Angebot wurde entfernt", "Your offer was removed"),
        name,
        [
            _pick(
                language,
                "eine Anfrage, zu der du ein Angebot gemacht hast, wurde gelöscht. Dein Angebot ist damit auch weg.",
                "a request you made an offer on was deleted, so your offer is gone too.",
            )
        ],
        Action(_pick(language, "Meine Angebote", "My offers"), "/my-offers"),
    )
