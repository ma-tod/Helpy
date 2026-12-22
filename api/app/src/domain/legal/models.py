from beanie import Document
from pydantic import Field

LEGAL_TEXT_MAX_LENGTH = 10_000


class LegalTexts(Document):
    """The school's parts of the legal pages. The website adds the fixed platform parts around them."""

    imprint: str = Field(
        default="", max_length=LEGAL_TEXT_MAX_LENGTH, description="legal notice: operator, address, representative"
    )
    privacy_school: str = Field(
        default="",
        max_length=LEGAL_TEXT_MAX_LENGTH,
        description="completes the fixed privacy policy: controller, data protection officer, legal basis",
    )
    terms_school: str = Field(
        default="", max_length=LEGAL_TEXT_MAX_LENGTH, description="the school's own rules, below the fixed terms"
    )
    terms_version: int = Field(default=1, ge=1, description="raised whenever the terms change")

    class Settings:
        name = "legal_texts"

    @classmethod
    async def get_or_create(cls) -> "LegalTexts":
        texts = await cls.find_one({})
        if texts is None:
            texts = await cls().insert()
        return texts

    @classmethod
    async def current_terms_version(cls) -> int:
        return (await cls.get_or_create()).terms_version
