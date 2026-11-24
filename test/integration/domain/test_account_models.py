from app.src.domain.account.models import Account
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges


def _account(privileges: Privileges) -> Account:
    return Account(
        name="Test",
        email="test@example.com",
        secret="hash",
        gender=Gender.DIVERSE,
        privileges=privileges,
        public_bio="",
        admin_notes="",
        admin_info="",
    )


def test_is_admin_true_for_admin_privileges(client):
    # client isn't used directly - constructing an Account requires init_beanie to have run at least once.
    assert _account(Privileges.ADMIN).isAdmin is True


def test_is_admin_false_for_non_admin_privileges(client):
    assert _account(Privileges.USER).isAdmin is False
