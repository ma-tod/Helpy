from pydantic import BaseModel

from app.src.domain.data.privileges import Privileges
from app.src.domain.visibility import hidden_fields, restricted


class _SampleOut(BaseModel):
    public_field: str
    admin_field: str = restricted(Privileges.ADMIN)
    staff_field: str = restricted(Privileges.ADMIN, Privileges.TEACHER)
    self_field: str = restricted(Privileges.ADMIN, self_visible=True)


def test_hidden_fields_hides_restricted_fields_from_unprivileged_viewer():
    assert hidden_fields(_SampleOut, viewer=Privileges.USER) == {"admin_field", "staff_field", "self_field"}


def test_hidden_fields_allows_listed_privilege():
    assert hidden_fields(_SampleOut, viewer=Privileges.TEACHER) == {"admin_field", "self_field"}


def test_hidden_fields_hides_nothing_from_admin():
    assert hidden_fields(_SampleOut, viewer=Privileges.ADMIN) == set()


def test_hidden_fields_reveals_self_visible_field_to_owner():
    assert hidden_fields(_SampleOut, viewer=Privileges.USER, is_self=True) == {"admin_field", "staff_field"}


def test_hidden_fields_self_visible_still_hidden_from_non_owner():
    assert hidden_fields(_SampleOut, viewer=Privileges.USER, is_self=False) == {
        "admin_field",
        "staff_field",
        "self_field",
    }
