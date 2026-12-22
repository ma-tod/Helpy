from pydantic import BaseModel, Field

from app.src.domain.legal.models import LEGAL_TEXT_MAX_LENGTH, LegalTexts


class LegalTextsOut(BaseModel):
    imprint: str
    privacy_school: str
    terms_school: str
    terms_version: int

    @staticmethod
    def from_texts(texts: LegalTexts) -> "LegalTextsOut":
        return LegalTextsOut(**texts.model_dump(include=set(LegalTextsOut.model_fields)))


class LegalTextsUpdate(BaseModel):
    """Partial update. Admin-only. Changed `terms_school` raises the terms version."""

    imprint: str | None = Field(default=None, max_length=LEGAL_TEXT_MAX_LENGTH)
    privacy_school: str | None = Field(default=None, max_length=LEGAL_TEXT_MAX_LENGTH)
    terms_school: str | None = Field(default=None, max_length=LEGAL_TEXT_MAX_LENGTH)
    new_terms_version: bool = Field(
        default=False,
        description="raise the terms version anyway, e.g. after the fixed platform terms changed with an update",
    )
