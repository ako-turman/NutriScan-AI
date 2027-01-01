from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ProfileWrite(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
        json_schema_extra={
            "example": {
                "age": 20,
                "weight_kg": 60.5,
                "height_cm": 165.0,
                "sex": "female",
                "goal": "maintain",
                "activity_level": "inactive",
                "allergies": "",
            },
        },
    )

    age: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=120,
    )

    weight_kg: float | None = Field(
        default=None,
        strict=True,
        gt=0,
        le=500,
        allow_inf_nan=False,
    )

    height_cm: float | None = Field(
        default=None,
        strict=True,
        ge=50,
        le=300,
        allow_inf_nan=False,
        description="Рост в сантиметрах. Можно передать null.",
    )

    sex: Literal["female", "male"] | None = Field(
        default=None,
        description=(
            "Пол для выбора коэффициентов уравнения: female или male. "
            "Не определяется по имени. Можно передать null."
        ),
    )

    goal: Literal["lose", "maintain", "gain"]
    activity_level: Literal[
        "inactive", "low_active", "active", "very_active"
    ] | None = Field(
        default=None,
        description=(
            "Категория активности EER 2023 с учётом работы, дороги, "
            "бытовых дел и тренировок. Старые low/moderate/high не принимаются."
        ),
    )

    allergies: str = Field(
        default="",
        strict=True,
        max_length=500,
    )

    @field_validator("allergies", mode="before")
    @classmethod
    def trim_allergies(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class ProfileResponse(ProfileWrite):
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra=None,
    )

    user_id: UUID
    created_at: datetime
    updated_at: datetime
