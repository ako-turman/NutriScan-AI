"""Правила пользовательской цели, отдельно от опубликованной формулы EER.

Предел коррекции ±20% — ограничение первого общего режима NutriScan,
а не часть EER и не медицинская гарантия. Нижний порог 1000 ккал —
ограничение продукта, аналогичное порогу инструмента NIDDK:
https://www.niddk.nih.gov/bwp
Он не означает, что 1000 ккал достаточно конкретному человеку.

При ИМТ <18.5 не разрешаем снижать калорийность относительно оценки.
Определение недостаточной массы: WHO Global Health Observatory:
https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index
ИМТ здесь служит ограничением режима, а не диагнозом.
"""

import hashlib
import json
from decimal import Decimal, ROUND_CEILING, ROUND_FLOOR

from nutrition_calculations import CalculationInputError


GOAL_RULES_VERSION = "general_adult_goal_v1"
PROFILE_FIELDS = ("age", "weight_kg", "height_cm", "sex", "activity_level", "goal")


def profile_revision(profile) -> str:
    snapshot = {key: getattr(profile, key) for key in PROFILE_FIELDS}
    encoded = json.dumps(snapshot, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def calorie_limits(profile, maintenance_kcal: int) -> tuple[int, int] | None:
    if maintenance_kcal < 1000:
        return None
    base = Decimal(maintenance_kcal)
    low = max(1000, int((base * Decimal("0.80")).to_integral_value(rounding=ROUND_CEILING)))
    high = int((base * Decimal("1.20")).to_integral_value(rounding=ROUND_FLOOR))
    height_m = Decimal(str(profile.height_cm)) / 100
    bmi = Decimal(str(profile.weight_kg)) / (height_m * height_m)
    if bmi < Decimal("18.5"):
        low = max(low, maintenance_kcal)
    return None if low > high else (low, high)


def validate_goal_calories(profile, maintenance_kcal: int, calories_kcal: int) -> None:
    limits = calorie_limits(profile, maintenance_kcal)
    if limits is None:
        raise CalculationInputError(
            "calories_kcal", "unsupported_goal_range",
            "Для этих параметров настройка цели в общем режиме недоступна. Нужен индивидуальный подбор.",
        )
    low, high = limits
    if not low <= calories_kcal <= high:
        raise CalculationInputError(
            "calories_kcal", "goal_out_of_range",
            f"В этом режиме доступна цель от {low} до {high} ккал. Проверьте значение.",
        )
