"""Mails about requests, offers and partnerships, called where the action records its event. The mails go out as a
background task after the response. Recipients that can't log in (deleted, not approved, address unconfirmed) are
skipped."""

from beanie import Link
from fastapi import BackgroundTasks

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.new_request_recipients import NewRequestRecipients
from app.src.domain.data.privileges import Privileges
from app.src.domain.offer.models import Offer
from app.src.domain.partnership.models import Partnership
from app.src.domain.request.models import Request
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.student.models import Student
from app.src.domain.subject.models import Subject
from app.src.services.mail import Mail, send_mails
from app.src.services.mail import notifications as mails


def _reachable(account: Account | None) -> bool:
    return account is not None and account.can_log_in


async def _account(ref: Link | Account) -> Account | None:
    return await Account.get(link_id(ref), with_children=True)


async def _accounts(privileges: Privileges) -> list[Account]:
    found = await Account.find(Account.privileges == privileges, Account.deleted == False, with_children=True).to_list()
    return [a for a in found if _reachable(a)]


async def _language():
    return (await FeatureFlags.get_or_create()).email_language


def _queue(background_tasks: BackgroundTasks, queued: list[Mail]) -> None:
    if queued:
        background_tasks.add_task(send_mails, queued)


async def notify_request_published(request: Request, background_tasks: BackgroundTasks) -> None:
    """Tells the tutors about a request that was just published for the first time."""
    flags = await FeatureFlags.get_or_create()
    requested = [link_id(s.subject) for s in request.subjects]
    tutors = await _accounts(Privileges.MEMBER)
    if flags.new_request_recipients == NewRequestRecipients.MATCHING_SUBJECTS:
        tutors = [t for t in tutors if set(requested) & {link_id(s) for s in t.subjects}]
    student = await Student.get(link_id(request.student))
    if student is None:
        return
    labels = {s.id: s.label for s in await Subject.find({"_id": {"$in": requested}}).to_list()}
    subjects = [(labels[link_id(s.subject)], s.hours) for s in request.subjects if link_id(s.subject) in labels]
    _queue(
        background_tasks,
        [
            (
                t.email,
                *mails.request_published_mail(flags.email_language, t.name, student.year, student.gender, subjects),
            )
            for t in tutors
        ],
    )


async def notify_request_created(request: Request, owner: Account, background_tasks: BackgroundTasks) -> None:
    """Asks the admins to check a request a parent or teacher made - not one an admin made themselves."""
    if owner.isAdmin:
        return
    language = await _language()
    _queue(
        background_tasks,
        [
            (a.email, *mails.request_created_mail(language, a.name, owner.name, str(request.id)))
            for a in await _accounts(Privileges.ADMIN)
        ],
    )


async def notify_offer_created(
    offer: Offer, member: Account, background_tasks: BackgroundTasks, resubmitted: bool = False
) -> None:
    """Asks the admins to check a new (or resubmitted) offer."""
    language = await _language()
    request_id = str(link_id(offer.request))
    _queue(
        background_tasks,
        [
            (a.email, *mails.offer_created_mail(language, a.name, member.name, request_id, resubmitted))
            for a in await _accounts(Privileges.ADMIN)
        ],
    )


async def notify_offer_forwarded(request: Request, background_tasks: BackgroundTasks) -> None:
    """Tells the request owner an admin passed an offer on to them."""
    owner = await _account(request.created_by)
    student = await Student.get(link_id(request.student))
    if not _reachable(owner) or student is None:
        return
    language = await _language()
    _queue(background_tasks, [(owner.email, *mails.offer_forwarded_mail(language, owner.name, student.name))])


async def notify_partnership_created(
    partnership: Partnership, background_tasks: BackgroundTasks, member_message: str = ""
) -> None:
    """Tells the tutor (with the admin's text, if any) and the student's owner about a new partnership."""
    student = await Student.get(link_id(partnership.student))
    if student is None:
        return
    language = await _language()
    tutor = await _account(partnership.member)
    owner = await _account(student.created_by)
    queued: list[Mail] = []
    if _reachable(tutor):
        path = f"/partnerships/{partnership.id}"
        queued.append(
            (tutor.email, *mails.partnership_mail(language, tutor.name, student.name, path, True, member_message))
        )
    if _reachable(owner) and (tutor is None or owner.id != tutor.id):
        # Students the school added belong to an admin, who has the admin's view of the partnership.
        path = f"/admin/partnerships/{partnership.id}" if owner.isAdmin else f"/partnerships/{partnership.id}"
        queued.append((owner.email, *mails.partnership_mail(language, owner.name, student.name, path, False)))
    _queue(background_tasks, queued)


async def notify_offers_changed(offers: list[Offer], background_tasks: BackgroundTasks) -> None:
    """Tells each tutor that their offer was shrunk or declined - no details, the website shows them."""
    if not offers:
        return
    language = await _language()
    queued: list[Mail] = []
    for offer in offers:
        member = await _account(offer.member)
        if _reachable(member):
            queued.append((member.email, *mails.offer_changed_mail(language, member.name, str(offer.id))))
    _queue(background_tasks, queued)


async def notify_offers_deleted(offers: list[Offer], background_tasks: BackgroundTasks) -> None:
    """Tells the tutors whose offers were still in play that they went with a deleted request."""
    active = [o for o in offers if o.status in Offer.ACTIVE_STATUSES]
    if not active:
        return
    language = await _language()
    queued: list[Mail] = []
    for offer in active:
        member = await _account(offer.member)
        if _reachable(member):
            queued.append((member.email, *mails.offer_deleted_mail(language, member.name)))
    _queue(background_tasks, queued)
