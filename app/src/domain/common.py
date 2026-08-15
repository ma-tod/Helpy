from typing import Any

from beanie import Document, Link


def link_id(ref: "Link[Document] | Document") -> Any:
    """Comparable identifier for a document reference, whether it's a lazy Link or an already-fetched Document."""
    return ref.ref.id if isinstance(ref, Link) else ref.id
