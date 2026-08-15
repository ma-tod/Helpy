from typing import Any

from pydantic import Field, BaseModel

from app.src.domain.data.privileges import Privileges


def restricted(*privileges: Privileges, **field_kwargs: Any) -> Any:
    """Field() wrapper that tags a field as visible only to the given privileges."""
    field_kwargs.setdefault("json_schema_extra", {})["requires"] = set(privileges)
    return Field(**field_kwargs)

def hidden_fields(model_cls: type[BaseModel], viewer: Privileges) -> set[str]:
    """Names of fields on model_cls the viewer isn't privileged to see."""
    hidden = set()
    for name, field in model_cls.model_fields.items():
        requires = (field.json_schema_extra or {}).get("requires")
        if requires and viewer not in requires:
            hidden.add(name)
    return hidden

