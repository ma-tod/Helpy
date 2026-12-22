from fastapi import APIRouter, Depends, HTTPException
from starlette.status import HTTP_200_OK, HTTP_422_UNPROCESSABLE_CONTENT

from app.src.domain.account.models import Account
from app.src.domain.legal.models import LegalTexts
from app.src.domain.legal.schemas import LegalTextsOut, LegalTextsUpdate
from app.src.domain.settings.models import FeatureFlags
from app.src.domain.settings.schemas import FeatureFlagsOut, FeatureFlagsUpdate, PublicSettingsOut
from app.src.services.auth.dependency import get_admin_acc
from resources.strings import YEAR_RANGE_INVALID

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/public", response_model=PublicSettingsOut, status_code=HTTP_200_OK)
async def get_public_settings() -> PublicSettingsOut:
    return PublicSettingsOut.from_flags(await FeatureFlags.get_or_create())


@router.get("/feature-flags", response_model=FeatureFlagsOut, status_code=HTTP_200_OK)
async def get_feature_flags(admin: Account = Depends(get_admin_acc)) -> FeatureFlagsOut:
    return FeatureFlagsOut.from_flags(await FeatureFlags.get_or_create())


@router.patch("/feature-flags", response_model=FeatureFlagsOut, status_code=HTTP_200_OK)
async def update_feature_flags(payload: FeatureFlagsUpdate, admin: Account = Depends(get_admin_acc)) -> FeatureFlagsOut:
    flags = await FeatureFlags.get_or_create()
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None or field in FeatureFlagsUpdate.NULLABLE_FIELDS:
            setattr(flags, field, value)
    if flags.min_year > flags.max_year:
        raise HTTPException(status_code=HTTP_422_UNPROCESSABLE_CONTENT, detail=YEAR_RANGE_INVALID)
    await flags.save()
    return FeatureFlagsOut.from_flags(flags)


@router.get("/legal", response_model=LegalTextsOut, status_code=HTTP_200_OK)
async def get_legal_texts() -> LegalTextsOut:
    return LegalTextsOut.from_texts(await LegalTexts.get_or_create())


@router.patch("/legal", response_model=LegalTextsOut, status_code=HTTP_200_OK)
async def update_legal_texts(payload: LegalTextsUpdate, admin: Account = Depends(get_admin_acc)) -> LegalTextsOut:
    texts = await LegalTexts.get_or_create()
    changed_terms = payload.terms_school is not None and payload.terms_school != texts.terms_school
    for field, value in payload.model_dump(
        exclude_unset=True, exclude_none=True, exclude={"new_terms_version"}
    ).items():
        setattr(texts, field, value)
    if changed_terms or payload.new_terms_version:
        texts.terms_version += 1
    await texts.save()
    return LegalTextsOut.from_texts(texts)
