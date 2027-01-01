"""Расчётные ориентиры энергии и БЖУ, без HTTP и обращений к базе.

EER: National Academies, Dietary Reference Intakes for Energy (2023),
таблица 5-16, взрослые 19+:
https://www.nationalacademies.org/read/26818/chapter/7

AMDR: белки 10–35%, жиры 20–35%, углеводы 45–65% энергии у взрослых:
https://www.nationalacademies.org/read/27957/chapter/5

Единицы: возраст — полные годы, рост — см, вес — кг,
энергия — ккал/сутки, БЖУ — г/сутки. Пересчёт энергии Б/Ж/У: 4/9/4.

Область первой версии: взрослые 19+, вне беременности и лактации.
Вызывающий код должен явно указать life_stage после проверки применимости.
Профиль может хранить более широкий возрастной диапазон, чем этот расчёт.
Технические границы ввода не определяют медицинскую пригодность результата.

EER оценивает поддержание текущего веса. Дефицит, профицит, лечебное
питание и прогноз изменения веса в этот модуль не входят.
Распределение 20/30/50 — изменяемый общий шаблон, не индивидуальное назначение.

Внутри используем Decimal. Калории округляем до целого, БЖУ — до 0,1 г,
с правилом ROUND_HALF_UP. БЖУ считаем от округлённой калорийности.
После округления допустимо расхождение энергии БЖУ и калорий до 1 ккал.
"""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP, localcontext
from typing import Literal


Number = int | float | Decimal
Sex = Literal["female", "male"]
ActivityLevel = Literal["inactive", "low_active", "active", "very_active"]
LifeStage = Literal["general_adult", "pregnancy", "breastfeeding"]

EER_FORMULA_VERSION = "eer_2023_adult_v1"
MACRO_POLICY_VERSION = "amdr_adult_v1"

# Для каждой комбинации: свободный член, возраст, рост, вес.
# Активность УЖЕ учтена в коэффициентах; дополнительного множителя нет.
_COEFFICIENTS = {
    "female": {
        "inactive": ("584.90", "-7.01", "5.72", "11.71"),
        "low_active": ("575.77", "-7.01", "6.60", "12.14"),
        "active": ("710.25", "-7.01", "6.54", "12.34"),
        "very_active": ("511.83", "-7.01", "9.07", "12.56"),
    },
    "male": {
        "inactive": ("753.07", "-10.83", "6.50", "14.10"),
        "low_active": ("581.47", "-10.83", "8.30", "14.94"),
        "active": ("1004.82", "-10.83", "6.52", "15.91"),
        "very_active": ("-517.88", "-10.83", "15.61", "19.11"),
    },
}


class CalculationInputError(ValueError):
    """Безопасная ошибка с полем и кодом; не содержит исходного значения."""

    def __init__(self, field: str, code: str, message: str):
        super().__init__(message)
        self.field = field
        self.code = code


@dataclass(frozen=True)
class EnergyEstimate:
    maintenance_kcal: int
    unrounded_kcal: Decimal
    formula_version: str = EER_FORMULA_VERSION


@dataclass(frozen=True)
class MacroTargets:
    calories_kcal: int
    protein_g: Decimal
    fat_g: Decimal
    carbs_g: Decimal
    protein_percent: Decimal
    fat_percent: Decimal
    carbs_percent: Decimal
    policy_version: str = MACRO_POLICY_VERSION


def _number(value: Number, field: str, message: str) -> Decimal:
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal)):
        raise CalculationInputError(field, "invalid_number", message)
    result = Decimal(str(value))
    if not result.is_finite():
        raise CalculationInputError(field, "invalid_number", message)
    return result


def round_kcal(value: Number) -> int:
    """Техническое округление положительной энергии, не оценка её безопасности."""
    message = "Укажите положительную калорийность не больше 50 000 ккал."
    kcal = _number(value, "calories_kcal", message)
    if kcal <= 0 or kcal > 50000:
        raise CalculationInputError("calories_kcal", "out_of_range", message)
    with localcontext() as ctx:
        ctx.prec = 28
        rounded = int(kcal.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    if rounded < 1:
        raise CalculationInputError(
            "calories_kcal", "out_of_range", "После округления калорийность должна быть больше нуля.",
        )
    return rounded


def estimate_maintenance(
    *,
    age: int,
    weight_kg: Number,
    height_cm: Number,
    sex: Sex,
    activity_level: ActivityLevel,
    life_stage: LifeStage,
) -> EnergyEstimate:
    """EER для поддержания веса; коэффициенты берём по явному выбору пользователя."""
    if life_stage != "general_adult":
        raise CalculationInputError(
            "life_stage", "unsupported_life_stage",
            "Этот расчёт применяется к взрослым вне беременности и грудного вскармливания.",
        )

    if isinstance(age, bool) or not isinstance(age, int) or not 19 <= age <= 120:
        raise CalculationInputError(
            "age", "unsupported_age", "Для этого расчёта нужен возраст целым числом от 19 до 120 лет.",
        )

    weight_message = "Укажите вес числом больше 0 и не больше 500 кг."
    weight = _number(weight_kg, "weight_kg", weight_message)
    if not 0 < weight <= 500:
        raise CalculationInputError("weight_kg", "out_of_range", weight_message)

    height_message = "Укажите рост числом от 50 до 300 см."
    height = _number(height_cm, "height_cm", height_message)
    if not 50 <= height <= 300:
        raise CalculationInputError("height_cm", "out_of_range", height_message)

    if not isinstance(sex, str) or sex not in _COEFFICIENTS:
        raise CalculationInputError(
            "sex", "required_choice", "Укажите пол для выбора коэффициентов формулы.",
        )
    if not isinstance(activity_level, str) or activity_level not in _COEFFICIENTS[sex]:
        raise CalculationInputError(
            "activity_level", "required_choice", "Выберите одну из четырёх категорий активности.",
        )

    with localcontext() as ctx:
        ctx.prec = 28
        intercept, age_factor, height_factor, weight_factor = (
            Decimal(v) for v in _COEFFICIENTS[sex][activity_level]
        )
        exact = intercept + age_factor * age + height_factor * height + weight_factor * weight

    if exact <= 0:
        raise CalculationInputError(
            "profile", "invalid_result", "Не удалось получить положительную оценку. Проверьте параметры профиля.",
        )
    return EnergyEstimate(maintenance_kcal=round_kcal(exact), unrounded_kcal=exact)


def calculate_macros(
    calories_kcal: Number,
    *,
    protein_percent: Number = 20,
    fat_percent: Number = 30,
    carbs_percent: Number = 50,
) -> MacroTargets:
    """Распределяет выбранную калорийность по БЖУ в пределах взрослого AMDR.

    Соответствие долей AMDR не заменяет индивидуальную оценку питания.
    Калорийность может быть получена из EER или выбрана отдельно.
    """
    kcal = round_kcal(calories_kcal)
    message = "Укажите долю энергии числом в процентах."
    protein = _number(protein_percent, "protein_percent", message)
    fat = _number(fat_percent, "fat_percent", message)
    carbs = _number(carbs_percent, "carbs_percent", message)
    for field, value, lower, upper in (
        ("protein_percent", protein, 10, 35),
        ("fat_percent", fat, 20, 35),
        ("carbs_percent", carbs, 45, 65),
    ):
        if not lower <= value <= upper:
            raise CalculationInputError(
                field, "out_of_range", f"Доля энергии должна быть от {lower} до {upper}%.",
            )

    with localcontext() as ctx:
        ctx.prec = 28
        if protein + fat + carbs != 100:
            raise CalculationInputError(
                "macro_percentages", "invalid_sum", "Сумма долей белков, жиров и углеводов должна быть 100%.",
            )
        precision = Decimal("0.1")
        protein_g = (Decimal(kcal) * protein / 100 / 4).quantize(precision, rounding=ROUND_HALF_UP)
        fat_g = (Decimal(kcal) * fat / 100 / 9).quantize(precision, rounding=ROUND_HALF_UP)
        carbs_g = (Decimal(kcal) * carbs / 100 / 4).quantize(precision, rounding=ROUND_HALF_UP)

    return MacroTargets(
        calories_kcal=kcal,
        protein_g=protein_g,
        fat_g=fat_g,
        carbs_g=carbs_g,
        protein_percent=protein,
        fat_percent=fat,
        carbs_percent=carbs,
    )
