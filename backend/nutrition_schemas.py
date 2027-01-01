from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class NutritionEstimateRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
        json_schema_extra={
            "example": {
                "life_stage": "general_adult",
                "protein_percent": 20,
                "fat_percent": 30,
                "carbs_percent": 50,
            },
        },
    )

    life_stage: Literal["general_adult", "pregnancy", "breastfeeding"] = Field(
        description=(
            "Область применения выбирается явно: general_adult — взрослый "
            "вне беременности и грудного вскармливания. "
            "Для pregnancy и breastfeeding эта версия вернёт 422. "
            "Возраст проверяется по сохранённому профилю."
        ),
    )
    protein_percent: float = Field(
        default=20, strict=True, ge=10, le=35, allow_inf_nan=False,
        description="Процент энергии из белков. Сумма долей БЖУ должна быть 100%.",
    )
    fat_percent: float = Field(
        default=30, strict=True, ge=20, le=35, allow_inf_nan=False,
        description="Процент энергии из жиров.",
    )
    carbs_percent: float = Field(
        default=50, strict=True, ge=45, le=65, allow_inf_nan=False,
        description="Процент энергии из углеводов.",
    )


class MacroDistributionResponse(BaseModel):
    protein: float
    fat: float
    carbs: float


class CalorieLimitsResponse(BaseModel):
    minimum_kcal: int
    maximum_kcal: int


class NutritionEstimateResponse(BaseModel):
    purpose: Literal["maintenance"] = "maintenance"
    maintenance_kcal: int = Field(gt=0)
    protein_g: float = Field(ge=0, allow_inf_nan=False)
    fat_g: float = Field(ge=0, allow_inf_nan=False)
    carbs_g: float = Field(ge=0, allow_inf_nan=False)
    distribution_percent: MacroDistributionResponse
    profile_goal: Literal["lose", "maintain", "gain"]
    formula_version: str
    macro_policy_version: str
    profile_revision: str
    adjustment_limits: CalorieLimitsResponse | None
    notice: str = (
        "Расчётный ориентир для поддержания текущего веса. "
        "Снижение или набор веса требуют отдельной корректировки калорийности."
    )


class NutritionFieldError(BaseModel):
    field: str
    message: str
    type: str


class NutritionErrorResponse(BaseModel):
    detail: str
    code: str | None = None
    errors: list[NutritionFieldError] = Field(default_factory=list)


class NutritionTargetWrite(NutritionEstimateRequest):
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "life_stage": "general_adult", "calories_kcal": 2000,
            "protein_percent": 20, "fat_percent": 30, "carbs_percent": 50,
            "profile_revision": "0" * 64,
        },
    })
    calories_kcal: int = Field(strict=True, ge=1000, le=50000)
    profile_revision: str = Field(
        strict=True, pattern=r"^[0-9a-f]{64}$",
        description="Актуальное значение из POST /nutrition/estimate, не нули из примера.",
    )


class NutritionTargetResponse(BaseModel):
    user_id: UUID
    calories_kcal: int
    protein_g: float
    fat_g: float
    carbs_g: float
    distribution_percent: MacroDistributionResponse
    mode: Literal["calculated", "manual"]
    basis_maintenance_kcal: int
    profile_revision: str
    requires_review: bool
    adjustment_limits: CalorieLimitsResponse | None
    formula_version: str
    macro_policy_version: str
    rules_version: str
    updated_at: datetime
