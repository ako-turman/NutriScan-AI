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
                "goal": "maintain",
                "activity_level": "moderate",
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

    goal: Literal["lose", "maintain", "gain"]
    activity_level: Literal["low", "moderate", "high"] | None = None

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
