from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException
from starlette.status import HTTP_200_OK, HTTP_201_CREATED, HTTP_404_NOT_FOUND

from app.src.domain.account.models import Account
from app.src.domain.subject.models import Subject
from app.src.domain.subject.schemas import SubjectCreate, SubjectOut, SubjectUpdate
from app.src.services.auth.dependency import get_account, get_admin_acc
from resources.strings import SUBJECT_NOT_FOUND

router = APIRouter(prefix="/subjects", tags=["subjects"])


@router.post("", response_model=SubjectOut, status_code=HTTP_201_CREATED)
async def create_subject(payload: SubjectCreate, account: Account = Depends(get_admin_acc)) -> SubjectOut:
    subject = await Subject(label=payload.label, created_by=account).insert()
    return SubjectOut.from_subject(subject)


@router.get("", response_model=list[SubjectOut], status_code=HTTP_200_OK)
async def list_subjects() -> list[SubjectOut]:
    return [SubjectOut.from_subject(subject) for subject in await Subject.find().to_list()]


@router.get("/{subject_id}", response_model=SubjectOut, status_code=HTTP_200_OK)
async def get_subject(subject_id: PydanticObjectId, account: Account = Depends(get_account)) -> SubjectOut:
    subject = await Subject.get(subject_id)
    if subject is None:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=SUBJECT_NOT_FOUND.format(subject_id=subject_id))
    return SubjectOut.from_subject(subject)


@router.patch("/{subject_id}", response_model=SubjectOut, status_code=HTTP_200_OK)
async def update_subject(
    subject_id: PydanticObjectId, payload: SubjectUpdate, account: Account = Depends(get_admin_acc)
) -> SubjectOut:
    subject = await Subject.get(subject_id)
    if subject is None:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=SUBJECT_NOT_FOUND.format(subject_id=subject_id))

    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(subject, field, value)

    await subject.save()
    return SubjectOut.from_subject(subject)
