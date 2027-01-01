"""Контрольные примеры EER 2023, проверка входных данных и округления.

Из backend: python -m unittest discover -s tests -p test_nutrition_calculations.py -v
Тесты не подключаются к PostgreSQL и не изменяют аккаунты.
"""

import unittest
from decimal import Decimal, localcontext

from nutrition_calculations import (
    CalculationInputError,
    calculate_macros,
    estimate_maintenance,
    round_kcal,
)


class NutritionCalculationTests(unittest.TestCase):
    def setUp(self):
        self.profile = {
            "age": 30, "height_cm": 165, "weight_kg": 65,
            "sex": "female", "activity_level": "inactive",
            "life_stage": "general_adult",
        }

    def test_all_eight_published_equation_branches(self):
        # Проверочные значения посчитаны отдельно по таблице 5-16.
        cases = [
            ("female", 165, 65, "inactive", "2079.55", 2080),
            ("female", 165, 65, "low_active", "2243.57", 2244),
            ("female", 165, 65, "active", "2381.15", 2381),
            ("female", 165, 65, "very_active", "2614.48", 2614),
            ("male", 180, 80, "inactive", "2726.17", 2726),
            ("male", 180, 80, "low_active", "2945.77", 2946),
            ("male", 180, 80, "active", "3126.32", 3126),
            ("male", 180, 80, "very_active", "3495.82", 3496),
        ]
        for sex, height, weight, activity, exact, rounded in cases:
            with self.subTest(sex=sex, activity=activity):
                result = estimate_maintenance(**{
                    **self.profile, "sex": sex, "height_cm": height,
                    "weight_kg": weight, "activity_level": activity,
                })
                self.assertEqual(result.unrounded_kcal, Decimal(exact))
                self.assertEqual(result.maintenance_kcal, rounded)
                self.assertEqual(result.formula_version, "eer_2023_adult_v1")

    def test_fractional_height_and_weight_are_not_rounded_before_equation(self):
        # 584.90 - 210.30 + 945.23 + 766.4195 = 2086.2495.
        result = estimate_maintenance(**{
            **self.profile, "height_cm": Decimal("165.25"),
            "weight_kg": Decimal("65.45"),
        })
        self.assertEqual(result.unrounded_kcal, Decimal("2086.2495"))
        self.assertEqual(result.maintenance_kcal, 2086)

    def test_invalid_inputs_are_rejected_without_disclosing_values(self):
        patches = [
            {"age": 18}, {"age": 121}, {"age": None}, {"age": True}, {"age": 30.0},
            {"weight_kg": 0}, {"weight_kg": -1}, {"weight_kg": 500.01},
            {"weight_kg": None}, {"weight_kg": True}, {"weight_kg": "65"},
            {"weight_kg": float("nan")}, {"weight_kg": float("inf")},
            {"height_cm": 49.99}, {"height_cm": 300.01}, {"height_cm": None},
            {"height_cm": float("inf")}, {"height_cm": True},
            {"sex": None}, {"sex": "PRIVATE_INPUT_DO_NOT_ECHO"}, {"sex": []},
            {"activity_level": None}, {"activity_level": "low"},
            {"activity_level": "moderate"}, {"activity_level": "high"},
            {"life_stage": "pregnancy"}, {"life_stage": "breastfeeding"},
            {"life_stage": None},
        ]
        for patch in patches:
            with self.subTest(fields=list(patch)):
                with self.assertRaises(CalculationInputError) as raised:
                    estimate_maintenance(**{**self.profile, **patch})
                self.assertTrue(raised.exception.field)
                self.assertTrue(raised.exception.code)
                self.assertNotIn("PRIVATE_INPUT_DO_NOT_ECHO", str(raised.exception))

    def test_no_silent_substitution_for_missing_life_stage(self):
        profile = {k: v for k, v in self.profile.items() if k != "life_stage"}
        with self.assertRaises(TypeError):
            estimate_maintenance(**profile)

    def test_positive_result_and_input_boundaries(self):
        for patch in ({"age": 19}, {"age": 120}, {"height_cm": 50},
                      {"height_cm": 300}, {"weight_kg": 500}):
            with self.subTest(patch=patch):
                self.assertGreater(estimate_maintenance(**{**self.profile, **patch}).maintenance_kcal, 0)
        with self.assertRaises(CalculationInputError) as raised:
            estimate_maintenance(**{
                **self.profile, "age": 120, "height_cm": 50,
                "weight_kg": 1, "sex": "male",
            })
        self.assertEqual(raised.exception.code, "invalid_result")

    def test_kcal_rounding_uses_half_up(self):
        self.assertEqual(round_kcal(Decimal("2000.49")), 2000)
        self.assertEqual(round_kcal(Decimal("2000.50")), 2001)
        self.assertEqual(round_kcal(Decimal("2001.50")), 2002)
        for value in (0, -1, True, "2000", None, float("nan"), float("inf"), 50001, Decimal("0.1")):
            with self.subTest(value_type=type(value).__name__):
                with self.assertRaises(CalculationInputError):
                    round_kcal(value)

    def test_macro_control_example_2000_kcal(self):
        result = calculate_macros(2000)
        self.assertEqual(result.calories_kcal, 2000)
        self.assertEqual(result.protein_g, Decimal("100.0"))
        self.assertEqual(result.fat_g, Decimal("66.7"))
        self.assertEqual(result.carbs_g, Decimal("250.0"))
        self.assertEqual(result.policy_version, "amdr_adult_v1")

    def test_macro_half_up_and_custom_shares(self):
        self.assertEqual(calculate_macros(2010).carbs_g, Decimal("251.3"))
        result = calculate_macros(2000, protein_percent=25, fat_percent=30, carbs_percent=45)
        self.assertEqual(result.protein_g, Decimal("125.0"))
        self.assertEqual(result.carbs_g, Decimal("225.0"))
        self.assertEqual(result.protein_percent, 25)

    def test_invalid_macro_distribution(self):
        for patch in (
            {"protein_percent": 9}, {"protein_percent": 36},
            {"fat_percent": 19}, {"fat_percent": 36},
            {"carbs_percent": 44}, {"carbs_percent": 66},
            {"protein_percent": 21}, {"fat_percent": True},
            {"carbs_percent": float("nan")}, {"protein_percent": None},
        ):
            with self.subTest(fields=list(patch)):
                with self.assertRaises(CalculationInputError):
                    calculate_macros(2000, **patch)

    def test_energy_consistency_after_rounding(self):
        for kcal in range(1000, 6001, 37):
            result = calculate_macros(kcal)
            energy = result.protein_g * 4 + result.fat_g * 9 + result.carbs_g * 4
            self.assertLessEqual(abs(energy - result.calories_kcal), Decimal("0.85"))
        estimate = estimate_maintenance(**self.profile)
        result = calculate_macros(estimate.maintenance_kcal)
        self.assertEqual(result.calories_kcal, 2080)

    def test_calculation_is_independent_of_callers_decimal_precision(self):
        expected_energy = estimate_maintenance(**self.profile)
        expected_macros = calculate_macros(2000)
        with localcontext() as ctx:
            ctx.prec = 6
            self.assertEqual(estimate_maintenance(**self.profile), expected_energy)
            self.assertEqual(calculate_macros(2000), expected_macros)
            self.assertEqual(ctx.prec, 6)


if __name__ == "__main__":
    unittest.main()
