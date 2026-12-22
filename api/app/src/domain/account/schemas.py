from datetime import datetime
from typing import Annotated, ClassVar, Literal

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.approval_status import ApprovalStatus
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.domain.visibility import hidden_fields, restricted


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str


# --- Creation -------------------------------------------------------------------------------------
# One payload class per account type, discriminated on `privileges`, so each type only accepts (and
# OpenAPI only documents) the fields its Document actually has.


class _AccountCreateBase(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(min_length=8)
    gender: Gender
    public_bio: str = Field(default="", max_length=300)


class AdminCreate(_AccountCreateBase):
    privileges: Literal[Privileges.ADMIN]


class UserCreate(_AccountCreateBase):
    privileges: Literal[Privileges.USER]


class TeacherCreate(_AccountCreateBase):
    privileges: Literal[Privileges.TEACHER]
    subjects: list[PydanticObjectId] = Field(default_factory=list)


class MemberCreate(_AccountCreateBase):
    privileges: Literal[Privileges.MEMBER]
    year: int | None = Field(description="null for a tutor from outside the school, e.g. a former student")
    subjects: list[PydanticObjectId] = Field(default_factory=list)
    price: float = Field(default=0.0, ge=0)


class _TosAgreed(BaseModel):
    tos_agreed: Literal[True]


class UserRegister(UserCreate, _TosAgreed):
    pass


class TeacherRegister(TeacherCreate, _TosAgreed):
    pass


class MemberRegister(MemberCreate, _TosAgreed):
    # Members always wait for approval; this is what they tell the admin who decides. Empty = nothing given.
    application: str = Field(default="", max_length=1000)


# Admin-side creation: any account type, ToS not required (the person hasn't agreed to anything yet).
AccountCreate = Annotated[AdminCreate | UserCreate | TeacherCreate | MemberCreate, Field(discriminator="privileges")]
# Public self-registration: no admins, ToS must be accepted.
AccountRegister = Annotated[UserRegister | TeacherRegister | MemberRegister, Field(discriminator="privileges")]


# --- Updates --------------------------------------------------------------------------------------


class AccountSelfUpdate(BaseModel):
    """
    Partial update an account may apply to itself. year/price (Member) and subjects (Member/Teacher)
    are rejected by the router if the target account's type doesn't have them.
    """

    # Fields an explicit null resets (`year`: the tutor is from outside the school); other nulls are ignored.
    NULLABLE_FIELDS: ClassVar[frozenset[str]] = frozenset({"year"})

    name: str | None = Field(default=None, min_length=1, max_length=255)
    gender: Gender | None = None
    public_bio: str | None = Field(default=None, max_length=300)
    admin_info: str | None = Field(default=None, max_length=300)
    year: int | None = Field(default=None, description="null: a tutor from outside the school")
    subjects: list[PydanticObjectId] | None = None
    price: float | None = Field(default=None, ge=0)


class AccountAdminUpdate(AccountSelfUpdate):
    """
    Everything an account may change on itself, plus the admin-managed fields. Admin-only.
    approval_status is only accepted while the account is pending, or to approve a rejected one (router checks).
    """

    admin_notes: str | None = Field(default=None, max_length=300)
    approval_status: ApprovalStatus | None = None


class PasswordChange(BaseModel):
    old_password: str
    new_password: str = Field(min_length=8)


class TokenIn(BaseModel):
    """The token from a mailed link."""

    token: str = Field(min_length=1, max_length=200)


class PasswordResetIn(TokenIn):
    password: str = Field(min_length=8)


class EmailIn(BaseModel):
    email: EmailStr


# --- Output ---------------------------------------------------------------------------------------


class AccountOut(BaseModel):
    """year/subjects/price are null for account types that don't have them."""

    id: PydanticObjectId
    name: str
    email: EmailStr = restricted(Privileges.ADMIN, self_visible=True)
    gender: Gender
    privileges: Privileges
    approval_status: ApprovalStatus
    public_bio: str
    admin_notes: str = restricted(Privileges.ADMIN)
    admin_info: str = restricted(Privileges.ADMIN, self_visible=True)
    application: str = restricted(Privileges.ADMIN)
    last_online: datetime = restricted(Privileges.ADMIN, self_visible=True)
    tos_agreed: bool = Field()
    tos_version: int | None = Field()
    email_verified: bool = restricted(Privileges.ADMIN)
    created_at: datetime
    deleted: bool = restricted(Privileges.ADMIN)
    deleted_at: datetime | None = restricted(Privileges.ADMIN)
    year: int | None = None
    subjects: list[PydanticObjectId] | None = None
    price: float | None = restricted(Privileges.ADMIN, self_visible=True, default=None)

    @staticmethod
    def serialize(account: Account, viewer: Account, terms_version: int) -> dict:
        subjects = getattr(account, "subjects", None)
        out = AccountOut(
            id=account.id,
            name=account.name,
            email=account.email,
            gender=account.gender,
            privileges=account.privileges,
            approval_status=account.approval_status,
            public_bio=account.public_bio,
            admin_notes=account.admin_notes,
            admin_info=account.admin_info,
            application=account.application,
            last_online=account.last_online,
            tos_agreed=account.tos_version == terms_version,
            tos_version=account.tos_version,
            email_verified=account.email_verified,
            created_at=account.created_at,
            deleted=account.deleted,
            deleted_at=account.deleted_at,
            year=getattr(account, "year", None),
            subjects=[link_id(s) for s in subjects] if subjects is not None else None,
            price=getattr(account, "price", None),
        )
        hidden = hidden_fields(AccountOut, viewer=viewer.privileges, is_self=account.is_self(viewer))
        return out.model_dump(mode="json", exclude=hidden)


class VerificationOut(BaseModel):
    approved: bool = Field()


class AccountListOut(BaseModel):
    accounts: list[AccountOut]
