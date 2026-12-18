from beanie import PydanticObjectId

from app.src.domain.account.models import Account
from app.src.domain.data.gender import Gender
from app.src.domain.data.privileges import Privileges
from app.src.domain.data.visibility_status import RequestVisibility
from app.src.domain.request.models import Request
from app.src.domain.student.models import Student

_OWNER_ID = PydanticObjectId("507f1f77bcf86cd799439011")
_OTHER_ID = PydanticObjectId("507f1f77bcf86cd799439012")
_STUDENT_ID = PydanticObjectId("507f1f77bcf86cd799439099")


def _account(object_id: PydanticObjectId, privileges: Privileges = Privileges.USER) -> Account:
    account = Account(
        name="Test",
        email=f"{object_id}@example.com",
        secret="hash",
        gender=Gender.DIVERSE,
        privileges=privileges,
        public_bio="",
        admin_notes="",
        admin_info="",
    )
    account.id = object_id
    return account


def _request(owner: Account, visibility: RequestVisibility = RequestVisibility.HIDDEN) -> Request:
    student = Student(name="Student", gender=Gender.DIVERSE, year=5, created_by=owner)
    student.id = _STUDENT_ID
    return Request(
        student=student,
        subjects=[],
        visibility_status=visibility,
        public_info="",
        admin_notes="",
        created_by=owner,
    )


def test_is_owner_true_for_creator(client):
    # client isn't used directly - constructing Account/Request requires init_beanie to have run at least once.
    owner = _account(_OWNER_ID)
    request = _request(owner)
    assert request.is_owner(owner) is True


def test_is_owner_false_for_non_creator(client):
    owner = _account(_OWNER_ID)
    other = _account(_OTHER_ID)
    request = _request(owner)
    assert request.is_owner(other) is False


def test_can_be_viewed_by_owner(client):
    owner = _account(_OWNER_ID)
    request = _request(owner)
    assert request.can_be_viewed_by(owner) is True


def test_can_be_viewed_by_admin_regardless_of_ownership(client):
    owner = _account(_OWNER_ID)
    admin = _account(_OTHER_ID, privileges=Privileges.ADMIN)
    request = _request(owner)
    assert request.can_be_viewed_by(admin) is True


def test_can_be_viewed_by_member_when_public(client):
    owner = _account(_OWNER_ID)
    member = _account(_OTHER_ID, Privileges.MEMBER)
    request = _request(owner, visibility=RequestVisibility.PUBLIC)
    assert request.can_be_viewed_by(member) is True


def test_public_request_stays_hidden_from_other_parents(client):
    owner = _account(_OWNER_ID)
    other_parent = _account(_OTHER_ID)
    request = _request(owner, visibility=RequestVisibility.PUBLIC)
    assert request.can_be_viewed_by(other_parent) is False


def test_cannot_be_viewed_by_stranger_when_hidden(client):
    owner = _account(_OWNER_ID)
    other = _account(_OTHER_ID)
    request = _request(owner, visibility=RequestVisibility.HIDDEN)
    assert request.can_be_viewed_by(other) is False
