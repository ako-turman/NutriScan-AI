from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from nutrition_calculations import (
    CalculationInputError,
    calculate_macros,
    estimate_maintenance,
)
from nutrition_schemas import (
    MacroDistributionResponse,
    NutritionErrorResponse,
    NutritionEstimateRequest,
    NutritionEstimateResponse,
)
from profile_schemas import ProfileResponse
from profiles import get_my_profile
from nutrition_goal_rules import calorie_limits, profile_revision
from nutrition_schemas import CalorieLimitsResponse


router = APIRouter(prefix="/nutrition", tags=["КБЖУ"])

# Эта зависимость уже проверяет токен и загружает профиль только его владельца.
OwnProfile = Annotated[ProfileResponse | None, Depends(get_my_profile)]


def calculation_error(
    *,
    status_code: int,
    detail: str,
    code: str,
    errors: list[dict[str, str]] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": detail, "code": code, "errors": errors or []},
        headers={"Cache-Control": "no-store"},
    )


@router.post(
    "/estimate",
    response_model=NutritionEstimateResponse,
    summary="Рассчитать ориентир КБЖУ для поддержания веса",
    description=(
        "Берёт возраст, рост, вес, пол и активность из профиля вошедшего пользователя. "
        "Параметры другого аккаунта, user_id и goal в теле запроса не принимаются. "
        "Область применения указывается явно. Возраст — от 19 лет. "
        "Результат относится к поддержанию веса при любой сохранённой цели. "
        "Доли БЖУ можно изменить в пределах AMDR; их сумма должна быть 100%. "
        "Запрос не меняет профиль и не сохраняет персональную цель."
    ),
    responses={
        401: {"model": NutritionErrorResponse, "description": "Нет действующей сессии"},
        409: {"model": NutritionErrorResponse, "description": "Профиль ещё не сохранён"},
        422: {"model": NutritionErrorResponse, "description": "Не хватает данных или расчёт неприменим"},
        503: {"model": NutritionErrorResponse, "description": "Не удалось прочитать профиль"},
    },
)
def estimate_my_nutrition(
    data: NutritionEstimateRequest,
    profile: OwnProfile,
):
    return calculate_for_profile(data, profile)


def calculate_for_profile(data: NutritionEstimateRequest, profile: ProfileResponse | None):
    if profile is None:
        return calculation_error(
            status_code=409,
            detail="Сначала заполните и сохраните профиль.",
            code="profile_missing",
        )

    required_fields = {
        "age": "Укажите возраст в профиле.",
        "weight_kg": "Укажите вес в профиле.",
        "height_cm": "Укажите рост в профиле.",
        "sex": "Выберите пол для расчёта в профиле.",
        "activity_level": "Выберите активность в профиле.",
    }
    missing = [
        {
            "field": f"profile.{field}",
            "message": message,
            "type": "required_for_calculation",
        }
        for field, message in required_fields.items()
        if getattr(profile, field) is None
    ]
    if missing:
        return calculation_error(
            status_code=422,
            detail="Заполните параметры профиля для расчёта.",
            code="profile_incomplete",
            errors=missing,
        )

    try:
        energy = estimate_maintenance(
            age=profile.age,
            weight_kg=profile.weight_kg,
            height_cm=profile.height_cm,
            sex=profile.sex,
            activity_level=profile.activity_level,
            life_stage=data.life_stage,
        )
        macros = calculate_macros(
            energy.maintenance_kcal,
            protein_percent=data.protein_percent,
            fat_percent=data.fat_percent,
            carbs_percent=data.carbs_percent,
        )
    except CalculationInputError as error:
        location = "profile" if error.field in {*required_fields, "profile"} else "body"
        field = "profile" if error.field == "profile" else f"{location}.{error.field}"
        return calculation_error(
            status_code=422,
            detail=str(error),
            code=error.code,
            errors=[{"field": field, "message": str(error), "type": error.code}],
        )

    # Decimal остаётся внутри вычислений. API явно возвращает JSON-числа.
    limits = calorie_limits(profile, energy.maintenance_kcal)
    return NutritionEstimateResponse(
        maintenance_kcal=energy.maintenance_kcal,
        protein_g=float(macros.protein_g),
        fat_g=float(macros.fat_g),
        carbs_g=float(macros.carbs_g),
        distribution_percent=MacroDistributionResponse(
            protein=float(macros.protein_percent),
            fat=float(macros.fat_percent),
            carbs=float(macros.carbs_percent),
        ),
        profile_goal=profile.goal,
        formula_version=energy.formula_version,
        macro_policy_version=macros.policy_version,
        profile_revision=profile_revision(profile),
        adjustment_limits=None if limits is None else CalorieLimitsResponse(
            minimum_kcal=limits[0], maximum_kcal=limits[1],
        ),
    )
