from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth_access import get_current_user
from dependencies import get_db
from dietary_analysis import analyze_product
from dietary_catalog import PRODUCTS
from dietary_schemas import AnalysisRequest, AnalysisResponse, RestrictionsResponse, RestrictionsWrite
from models import DietaryRestrictions, User, UserProfile

router = APIRouter(tags=["Ограничения питания"])
CurrentUser = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]
VALUE_FIELDS = (
    "allergies_status", "allergy_codes", "custom_allergies", "preferences_status",
    "preference_codes", "custom_preferences", "reviewed_legacy_note",
)


def unavailable():
    return HTTPException(503, "Ограничения питания временно недоступны. Повторите попытку.")


def legacy_note(db: Session, user_id) -> str:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    return (profile.allergies or "").strip() if profile else ""


def utc_datetime(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    # Записи этой таблицы создаются в UTC. SQLite при чтении теряет tzinfo.
    # Возвращаем UTC в API, не меняя сам момент времени.
    if value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def snapshot(row, user_id, note: str) -> RestrictionsResponse:
    values = {name: getattr(row, name) for name in VALUE_FIELDS} if row else {
        "allergies_status": "unknown", "allergy_codes": [], "custom_allergies": [],
        "preferences_status": "unknown", "preference_codes": [], "custom_preferences": [],
        "reviewed_legacy_note": "",
    }
    return RestrictionsResponse(
        **values, user_id=user_id, version=row.version if row else 0,
        updated_at=utc_datetime(row.updated_at) if row else None, legacy_note=note,
        legacy_note_pending=bool(note and values["reviewed_legacy_note"] != note),
    )


def load_snapshot(db: Session, user_id) -> RestrictionsResponse:
    row = db.scalar(select(DietaryRestrictions).where(DietaryRestrictions.user_id == user_id))
    return snapshot(row, user_id, legacy_note(db, user_id))


@router.get("/profile/restrictions", response_model=RestrictionsResponse,
            summary="Загрузить свои аллергии и предпочтения")
def get_restrictions(current_user: CurrentUser, db: Database):
    try:
        return load_snapshot(db, current_user.id)
    except SQLAlchemyError:
        db.rollback()
        raise unavailable() from None


@router.put("/profile/restrictions", response_model=RestrictionsResponse,
            summary="Сохранить свои аллергии и предпочтения")
def put_restrictions(data: RestrictionsWrite, current_user: CurrentUser, db: Database):
    try:
        # Блокировка существующей строки пользователя сериализует и первое создание.
        owner = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
        if owner is None:
            raise HTTPException(401, "Войдите снова.")
        row = db.scalar(select(DietaryRestrictions).where(DietaryRestrictions.user_id == owner.id))
        if data.expected_version != (row.version if row else 0):
            raise HTTPException(409, "Ограничения изменились. Загрузите текущие значения и повторите сохранение.")
        note = legacy_note(db, owner.id)
        if data.reviewed_legacy_note and data.reviewed_legacy_note != note:
            raise HTTPException(409, "Прежняя заметка изменилась. Загрузите ограничения заново.")
        if row is None:
            row = DietaryRestrictions(user_id=owner.id, version=0)
            db.add(row)
        for name, value in data.model_dump(exclude={"expected_version"}).items():
            setattr(row, name, value)
        row.version += 1
        row.updated_at = datetime.now(timezone.utc)
        db.flush()
        result = snapshot(row, owner.id, note)
        db.commit()
        return result
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError:
        db.rollback()
        raise unavailable() from None


@router.post("/products/analyze", response_model=AnalysisResponse,
             summary="Сопоставить demo-продукт со своими сохранёнными ограничениями")
def product_analysis(data: AnalysisRequest, current_user: CurrentUser, db: Database):
    facts = PRODUCTS.get(data.product_id)
    if facts is None:
        raise HTTPException(404, "Демонстрационный продукт не найден.")
    try:
        profile = load_snapshot(db, current_user.id)
        return analyze_product(facts, profile)
    except SQLAlchemyError:
        db.rollback()
        raise unavailable() from None
