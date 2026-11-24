from typing import Any

from pydantic import Field, BaseModel

from app.src.domain.data.privileges import Privileges


def restricted(*privileges: Privileges, self_visible: bool = False, **field_kwargs: Any) -> Any:
    """
    Field() wrapper that tags a field as visible only to the given privileges - plus, if
    self_visible=True, to a viewer who is the record's own owner regardless of privileges.
    """
    field_kwargs.setdefault("json_schema_extra", {})["requires"] = set(privileges)
    field_kwargs["json_schema_extra"]["self_visible"] = self_visible
    return Field(**field_kwargs)

def hidden_fields(model_cls: type[BaseModel], viewer: Privileges, is_self: bool = False) -> set[str]:
    """Names of fields on model_cls the viewer isn't privileged (or self-visible) to see."""
    hidden = set()
    for name, field in model_cls.model_fields.items():
        extra = field.json_schema_extra or {}
        requires = extra.get("requires")
        if requires and viewer not in requires and not (is_self and extra.get("self_visible")):
            hidden.add(name)
    return hidden

