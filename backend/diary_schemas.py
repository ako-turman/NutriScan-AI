from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class DiaryEntryWrite(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
    )

    name: str = Field(strict=True, min_length=1, max_length=200)
    grams: float = Field(
        strict=True, gt=0, le=10000, allow_inf_nan=False,
    )
    calories: float = Field(
        strict=True, ge=0, le=1000000, allow_inf_nan=False,
    )
    protein: float = Field(
        strict=True, ge=0, le=10000, allow_inf_nan=False,
    )
    fat: float = Field(
        strict=True, ge=0, le=10000, allow_inf_nan=False,
    )
    carbs: float = Field(
        strict=True, ge=0, le=10000, allow_inf_nan=False,
    )

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class DiaryEntryResponse(DiaryEntryWrite):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    created_at: datetime
