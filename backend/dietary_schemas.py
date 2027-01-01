"""Состояние «не указано» отличается от явно подтверждённого отсутствия."""
from datetime import datetime
from typing import Annotated, Literal
from unicodedata import normalize
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

AllergyCode = Literal[
    "milk", "eggs", "gluten_cereals", "peanuts", "tree_nuts", "soy", "fish",
    "crustaceans", "molluscs", "sesame", "celery", "mustard", "lupin", "sulphites",
]
PreferenceCode = Literal["vegetarian", "vegan", "no_pork"]
SelectionStatus = Literal["unknown", "none_reported", "specified"]
CustomLabel = Annotated[str, Field(strict=True, min_length=1, max_length=80)]

ALLERGY_LABELS = {
    "milk": "Молоко", "eggs": "Яйца",
    "gluten_cereals": "Злаки с глютеном", "peanuts": "Арахис",
    "tree_nuts": "Орехи", "soy": "Соя", "fish": "Рыба",
    "crustaceans": "Ракообразные", "molluscs": "Моллюски",
    "sesame": "Кунжут", "celery": "Сельдерей", "mustard": "Горчица",
    "lupin": "Люпин", "sulphites": "Диоксид серы и сульфиты",
}
PREFERENCE_LABELS = {
    "vegetarian": "Вегетарианское питание",
    "vegan": "Веганское питание", "no_pork": "Без свинины",
}


class DietaryValues(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    allergies_status: SelectionStatus
    allergy_codes: list[AllergyCode] = Field(strict=True, max_length=14)
    custom_allergies: list[CustomLabel] = Field(strict=True, max_length=10)
    preferences_status: SelectionStatus
    preference_codes: list[PreferenceCode] = Field(strict=True, max_length=3)
    custom_preferences: list[CustomLabel] = Field(strict=True, max_length=10)
    reviewed_legacy_note: str = Field(strict=True, max_length=500)

    @field_validator("custom_allergies", "custom_preferences", mode="before")
    @classmethod
    def clean_labels(cls, value):
        if isinstance(value, list):
            return [normalize("NFC", item).strip() if isinstance(item, str) else item for item in value]
        return value

    @model_validator(mode="after")
    def consistent_selections(self):
        for status, codes, custom in (
            (self.allergies_status, self.allergy_codes, self.custom_allergies),
            (self.preferences_status, self.preference_codes, self.custom_preferences),
        ):
            if status == "specified" and not (codes or custom):
                raise PydanticCustomError("restrictions_selection_required", "Выберите хотя бы один пункт или добавьте свой.")
            if status != "specified" and (codes or custom):
                raise PydanticCustomError("restrictions_selection_forbidden", "Для списка выберите состояние «Указаны».")
            if len(set(codes)) != len(codes) or len({s.casefold() for s in custom}) != len(custom):
                raise PydanticCustomError("restrictions_duplicates", "Удалите повторяющиеся пункты.")
        return self


class RestrictionsWrite(DietaryValues):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True, json_schema_extra={
        "example": {
            "allergies_status": "specified", "allergy_codes": ["milk"], "custom_allergies": [],
            "preferences_status": "specified", "preference_codes": ["vegan"], "custom_preferences": [],
            "reviewed_legacy_note": "", "expected_version": 0,
        },
    })
    expected_version: int = Field(strict=True, ge=0, le=2147483646)


class RestrictionsResponse(DietaryValues):
    user_id: UUID
    version: int = Field(ge=0)
    updated_at: datetime | None
    legacy_note: str
    legacy_note_pending: bool


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True, json_schema_extra={"example": {"product_id": "yogurt"}})
    product_id: str = Field(strict=True, min_length=1, max_length=80, pattern=r"^[a-z0-9_-]+$")


class Finding(BaseModel):
    code: str
    label: str
    result: Literal["contains", "may_contain", "unknown", "not_listed", "conflict", "no_conflict_in_data"]


class AnalysisResponse(BaseModel):
    user_id: UUID
    product_id: str
    product_name: str
    source: Literal["demo"]
    catalog_version: str
    ingredients: str | None
    restrictions_version: int
    allergies_status: SelectionStatus
    preferences_status: SelectionStatus
    legacy_note_pending: bool
    allergen_findings: list[Finding]
    preference_findings: list[Finding]
    overall: Literal["warning", "unknown", "no_conflicts_in_data"]
    notes: list[str]
