from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth_access import get_current_user
from dependencies import get_db
from models import NutritionTarget, User, UserProfile
from nutrition import OwnProfile, calculate_for_profile, calculation_error
from nutrition_calculations import CalculationInputError, calculate_macros
from nutrition_goal_rules import GOAL_RULES_VERSION, calorie_limits, profile_revision, validate_goal_calories
from nutrition_schemas import (
    CalorieLimitsResponse, MacroDistributionResponse,
    NutritionTargetResponse, NutritionTargetWrite,
)
from profile_schemas import ProfileResponse


router = APIRouter(prefix="/nutrition", tags=["КБЖУ"])
CurrentUser = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]


def target_response(target: NutritionTarget, profile: ProfileResponse | None) -> NutritionTargetResponse:
    macros = calculate_macros(
        target.calories_kcal,
        protein_percent=target.protein_percent,
        fat_percent=target.fat_percent,
        carbs_percent=target.carbs_percent,
    )
    current = profile is not None and profile_revision(profile) == target.profile_revision
    limits = calorie_limits(profile, target.basis_maintenance_kcal) if current else None
    return NutritionTargetResponse(
        user_id=target.user_id,
        calories_kcal=target.calories_kcal,
        protein_g=float(macros.protein_g), fat_g=float(macros.fat_g), carbs_g=float(macros.carbs_g),
        distribution_percent=MacroDistributionResponse(
            protein=target.protein_percent, fat=target.fat_percent, carbs=target.carbs_percent,
        ),
        mode=target.mode,
        basis_maintenance_kcal=target.basis_maintenance_kcal,
        profile_revision=target.profile_revision,
        requires_review=not current,
        adjustment_limits=None if limits is None else CalorieLimitsResponse(
            minimum_kcal=limits[0], maximum_kcal=limits[1],
        ),
        formula_version=target.formula_version,
        macro_policy_version=target.macro_policy_version,
        rules_version=target.rules_version,
        updated_at=target.updated_at,
    )


@router.get(
    "/target", response_model=NutritionTargetResponse | None,
    summary="Получить свою сохранённую дневную цель",
)
def get_my_target(current_user: CurrentUser, profile: OwnProfile, db: Database):
    try:
        target = db.scalar(select(NutritionTarget).where(NutritionTarget.user_id == current_user.id))
        return None if target is None else target_response(target, profile)
    except SQLAlchemyError:
        db.rollback()
        return calculation_error(status_code=503, detail="Не удалось загрузить цель. Попробуйте позже.", code="target_unavailable")


@router.put(
    "/target", response_model=NutritionTargetResponse,
    summary="Сохранить свою дневную цель",
    description=(
        "Владелец определяется токеном. Требует актуальную profile_revision из расчёта. "
        "Калории редактируются в пределах продуктового общего режима: ±20% от оценки "
        "поддержания, минимум 1000 ккал; это не медицинская граница безопасности. "
        "При ИМТ <18.5 снижение относительно оценки не допускается. "
        "Вычисляет БЖУ на сервере. Не меняет профиль и не назначает дефицит автоматически."
    ),
)
def save_my_target(data: NutritionTargetWrite, current_user: CurrentUser, db: Database):
    try:
        # Сериализуем сохранение цели с изменениями исходного профиля.
        row = db.scalar(
            select(UserProfile).where(UserProfile.user_id == current_user.id).with_for_update()
        )
        profile = None if row is None else ProfileResponse.model_validate(row)
        estimate = calculate_for_profile(data, profile)
        if isinstance(estimate, JSONResponse):
            db.rollback()
            return estimate
        if data.profile_revision != estimate.profile_revision:
            db.rollback()
            return calculation_error(
                status_code=409, detail="Параметры профиля изменились. Повторите расчёт перед сохранением.",
                code="profile_changed",
            )

        try:
            validate_goal_calories(profile, estimate.maintenance_kcal, data.calories_kcal)
            # Валидация всех долей и суммы выполняется тем же серверным модулем.
            calculate_macros(
                data.calories_kcal, protein_percent=data.protein_percent,
                fat_percent=data.fat_percent, carbs_percent=data.carbs_percent,
            )
        except CalculationInputError as error:
            db.rollback()
            return calculation_error(
                status_code=422, detail=str(error), code=error.code,
                errors=[{"field": f"body.{error.field}", "message": str(error), "type": error.code}],
            )

        target = db.scalar(select(NutritionTarget).where(NutritionTarget.user_id == current_user.id))
        if target is None:
            target = NutritionTarget(user_id=current_user.id)
            db.add(target)
        target.calories_kcal = data.calories_kcal
        target.protein_percent = data.protein_percent
        target.fat_percent = data.fat_percent
        target.carbs_percent = data.carbs_percent
        target.mode = "calculated" if (
            data.calories_kcal == estimate.maintenance_kcal and
            (data.protein_percent, data.fat_percent, data.carbs_percent) == (20, 30, 50)
        ) else "manual"
        target.basis_maintenance_kcal = estimate.maintenance_kcal
        target.profile_revision = estimate.profile_revision
        target.formula_version = estimate.formula_version
        target.macro_policy_version = estimate.macro_policy_version
        target.rules_version = GOAL_RULES_VERSION
        db.flush()
        result = target_response(target, profile)
        db.commit()
        return result
    except SQLAlchemyError:
        db.rollback()
        return calculation_error(status_code=503, detail="Не удалось сохранить цель. Попробуйте позже.", code="target_unavailable")
