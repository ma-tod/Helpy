import pytest
from fastapi import HTTPException
from starlette.status import HTTP_403_FORBIDDEN

from app.src.domain.account.models import Account
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.services.auth.dependency import get_admin_acc


def _account(privileges: Privileges) -> Account:
    return Account(
        name="Test",
        email="test@example.com",
        secret="x",
        gender=Gender.DIVERSE,
        privileges=privileges,
        public_bio="",
        admin_notes="",
        admin_info="",
    )


async def test_get_admin_acc_allows_admin():
    admin = _account(Privileges.ADMIN)
    assert await get_admin_acc(admin) is admin


async def test_get_admin_acc_rejects_non_admin_with_403():
    with pytest.raises(HTTPException) as exc_info:
        await get_admin_acc(_account(Privileges.USER))
    assert exc_info.value.status_code == HTTP_403_FORBIDDEN
