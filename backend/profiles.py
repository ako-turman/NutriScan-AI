from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth_access import get_current_user
from dependencies import get_db
from models import User, UserProfile
from profile_schemas import ProfileResponse, ProfileWrite


router = APIRouter(prefix="/profile", tags=["Профиль"])

CurrentUser = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]


def profile_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail="Профиль временно недоступен. Попробуйте позже.",
    )


@router.get(
    "/me",
    response_model=ProfileResponse | None,
    summary="Получить свой профиль питания",
)
def get_my_profile(
    current_user: CurrentUser,
    db: Database,
):
    try:
        profile = db.scalar(
            select(UserProfile).where(
                UserProfile.user_id == current_user.id,
            )
        )

        if profile is None:
            return None

        return ProfileResponse.model_validate(profile)
    except SQLAlchemyError:
        db.rollback()
        raise profile_unavailable() from None


@router.put(
    "/me",
    response_model=ProfileResponse,
    summary="Сохранить свой профиль питания",
    description=(
        "Сохраняет весь профиль: создаёт его при первом сохранении "
        "и обновляет при последующих. Возраст, вес, рост, пол и активность "
        "можно оставить неуказанными, передав null. "
        "Активность: inactive, low_active, active или very_active. "
        "Поля, не переданные в полном PUT-профиле, получают значения по умолчанию. "
        "Владелец определяется по токену."
    ),
)
def save_my_profile(
    data: ProfileWrite,
    current_user: CurrentUser,
    db: Database,
):
    values = data.model_dump()

    statement = (
        insert(UserProfile)
        .values(user_id=current_user.id, **values)
        .on_conflict_do_update(
            index_elements=[UserProfile.user_id],
            set_={
                **values,
                "updated_at": func.now(),
            },
        )
        .returning(UserProfile)
    )

    try:
        profile = db.scalars(
            statement,
            execution_options={"populate_existing": True},
        ).one()

        result = ProfileResponse.model_validate(profile)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise profile_unavailable() from None

    return result
