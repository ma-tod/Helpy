from datetime import timedelta

from fastapi import BackgroundTasks

from app.src.domain.account.models import Account
from app.src.domain.common import utc_now
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.token_purpose import TokenPurpose
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.token.models import AccountToken
from app.src.services.auth.password import get_password_hash
from app.src.services.mail import send_mail
from app.src.services.mail.accounts import (
    already_registered_mail,
    approved_mail,
    password_reset_mail,
    verification_mail,
)

LAST_ONLINE_THROTTLE = timedelta(minutes=5)
VERIFICATION_VALIDITY = timedelta(hours=24)
PASSWORD_RESET_VALIDITY = timedelta(hours=1)
# At most one link of a kind per account in this time, so nobody can flood a stranger's inbox via "send again".
MAIL_COOLDOWN = timedelta(minutes=5)


async def touch_last_online(account: Account) -> None:
    """
    Bumps account.last_online to now, but only writes to the DB if more than
    LAST_ONLINE_THROTTLE has passed since the last update - avoids a write on every single
    authenticated request. Uses a targeted $set instead of a full save() to avoid rewriting
    the whole document for a one-field change.
    """
    now = utc_now()
    if now - account.last_online < LAST_ONLINE_THROTTLE:
        return
    account.last_online = now
    await account.set({Account.last_online: now})


async def send_verification(account: Account, background_tasks: BackgroundTasks) -> None:
    if account.deleted or account.email_verified:
        return
    purpose = TokenPurpose.VERIFY_EMAIL
    if await AccountToken.issued_since(account, purpose, since=utc_now() - MAIL_COOLDOWN):
        return
    token = await AccountToken.issue(account, purpose, valid_for=VERIFICATION_VALIDITY)
    flags = await FeatureFlags.get_or_create()
    background_tasks.add_task(send_mail, account.email, *verification_mail(flags.email_language, account.name, token))


async def answer_repeated_registration(account: Account, background_tasks: BackgroundTasks) -> None:
    if account.deleted:
        return
    if not account.email_verified:
        await send_verification(account, background_tasks)
        return
    flags = await FeatureFlags.get_or_create()
    background_tasks.add_task(send_mail, account.email, *already_registered_mail(flags.email_language, account.name))


async def confirm_email(account: Account) -> None:
    account.email_verified = True
    flags = await FeatureFlags.get_or_create()
    if (
        account.approval_status == ApprovalStatus.PENDING
        and account.privileges == Privileges.USER
        and flags.is_auto_approved_email(account.email)
    ):
        account.approval_status = ApprovalStatus.APPROVED
    await account.set({Account.email_verified: True, Account.approval_status: account.approval_status})


async def notify_approved(account: Account, background_tasks: BackgroundTasks) -> None:
    if account.deleted or not account.email_verified:
        return
    flags = await FeatureFlags.get_or_create()
    background_tasks.add_task(send_mail, account.email, *approved_mail(flags.email_language, account.name))


async def send_password_reset(account: Account, background_tasks: BackgroundTasks) -> None:
    if account.deleted:
        return
    purpose = TokenPurpose.RESET_PASSWORD
    if await AccountToken.issued_since(account, purpose, since=utc_now() - MAIL_COOLDOWN):
        return
    token = await AccountToken.issue(account, purpose, valid_for=PASSWORD_RESET_VALIDITY)
    flags = await FeatureFlags.get_or_create()
    background_tasks.add_task(send_mail, account.email, *password_reset_mail(flags.email_language, account.name, token))


async def reset_password(account: Account, password: str) -> None:
    await account.set({Account.secret: get_password_hash(password)})
    await AccountToken.use_all(account, TokenPurpose.RESET_PASSWORD)
    if not account.email_verified:
        await confirm_email(account)
