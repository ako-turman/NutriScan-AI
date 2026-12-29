from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth_access import get_current_user
from dependencies import get_db
from diary_schemas import DiaryEntryResponse, DiaryEntryWrite
from models import DiaryEntry, User


router = APIRouter(prefix="/diary/entries", tags=["Дневник"])

CurrentUser = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]


def entry_not_found() -> HTTPException:
    # Один ответ и для чужой, и для несуществующей записи.
    return HTTPException(status_code=404, detail="Запись не найдена.")


def database_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail="Дневник временно недоступен. Попробуйте позже.",
    )


@router.post("", response_model=DiaryEntryResponse, status_code=201)
def create_entry(
    data: DiaryEntryWrite,
    current_user: CurrentUser,
    db: Database,
):
    # user_id берётся только из проверенной сессии.
    entry = DiaryEntry(
        user_id=current_user.id,
        **data.model_dump(),
    )

    try:
        db.add(entry)
        db.flush()
        result = DiaryEntryResponse.model_validate(entry)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise database_unavailable() from None

    return result


@router.get("", response_model=list[DiaryEntryResponse])
def list_entries(
    current_user: CurrentUser,
    db: Database,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
):
    try:
        entries = db.scalars(
            select(DiaryEntry)
            .where(DiaryEntry.user_id == current_user.id)
            .order_by(DiaryEntry.created_at.desc(), DiaryEntry.id.desc())
            .limit(limit)
            .offset(offset)
        ).all()

        return [
            DiaryEntryResponse.model_validate(entry)
            for entry in entries
        ]
    except SQLAlchemyError:
        db.rollback()
        raise database_unavailable() from None


@router.get("/{entry_id}", response_model=DiaryEntryResponse)
def read_entry(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Database,
):
    try:
        entry = db.scalar(
            select(DiaryEntry).where(
                DiaryEntry.id == entry_id,
                DiaryEntry.user_id == current_user.id,
            )
        )

        if entry is None:
            raise entry_not_found()

        return DiaryEntryResponse.model_validate(entry)
    except SQLAlchemyError:
        db.rollback()
        raise database_unavailable() from None


@router.put("/{entry_id}", response_model=DiaryEntryResponse)
def replace_entry(
    entry_id: UUID,
    data: DiaryEntryWrite,
    current_user: CurrentUser,
    db: Database,
):
    try:
        # Проверка владельца является частью самого UPDATE.
        entry = db.scalar(
            update(DiaryEntry)
            .where(
                DiaryEntry.id == entry_id,
                DiaryEntry.user_id == current_user.id,
            )
            .values(**data.model_dump())
            .returning(DiaryEntry)
        )

        if entry is None:
            raise entry_not_found()

        result = DiaryEntryResponse.model_validate(entry)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise database_unavailable() from None

    return result


@router.delete("/{entry_id}", status_code=204, response_class=Response)
def delete_entry(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Database,
) -> Response:
    try:
        # Проверка владельца является частью самого DELETE.
        deleted_id = db.scalar(
            delete(DiaryEntry)
            .where(
                DiaryEntry.id == entry_id,
                DiaryEntry.user_id == current_user.id,
            )
            .returning(DiaryEntry.id)
        )

        if deleted_id is None:
            raise entry_not_found()

        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise database_unavailable() from None

    return Response(status_code=204)
