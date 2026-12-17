from beanie import Link, PydanticObjectId
from bson import DBRef

from app.src.domain.account.models import Account
from app.src.domain.common import link_id
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges

_OBJECT_ID = PydanticObjectId("507f1f77bcf86cd799439011")


def _unsaved_account() -> Account:
    account = Account(
        name="Test",
        email="test@example.com",
        secret="hash",
        gender=Gender.DIVERSE,
        privileges=Privileges.USER,
        public_bio="",
        admin_notes="",
        admin_info="",
    )
    account.id = _OBJECT_ID
    return account


def test_link_id_on_fetched_document(client):
    # client isn't used directly - constructing an Account requires init_beanie to have run at least once.
    assert link_id(_unsaved_account()) == _OBJECT_ID


def test_link_id_on_unfetched_link():
    link = Link(ref=DBRef(collection="Account", id=_OBJECT_ID), document_class=Account)
    assert link_id(link) == _OBJECT_ID
