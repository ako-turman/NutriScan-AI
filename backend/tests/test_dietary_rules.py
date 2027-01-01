"""Чистые проверки состояний и анализа; БД не используется."""
from unittest import TestCase
from uuid import UUID

from pydantic import ValidationError

from dietary_analysis import analyze_product
from dietary_catalog import PRODUCTS
from dietary_schemas import AnalysisRequest, RestrictionsResponse, RestrictionsWrite


def values(**patch):
    return dict(allergies_status="unknown", allergy_codes=[], custom_allergies=[],
                preferences_status="unknown", preference_codes=[], custom_preferences=[],
                reviewed_legacy_note="", **patch)


def profile(**patch):
    data = values()
    data.update(patch)
    return RestrictionsResponse(user_id=UUID(int=1), version=0, updated_at=None,
                                legacy_note="", legacy_note_pending=False, **data)


class DietaryRulesTests(TestCase):
    def test_unknown_is_not_none(self):
        unknown = analyze_product(PRODUCTS["yogurt"], profile())
        self.assertEqual(unknown.overall, "unknown")
        none = analyze_product(PRODUCTS["yogurt"], profile(
            allergies_status="none_reported", preferences_status="none_reported"))
        self.assertEqual(none.overall, "no_conflicts_in_data")

    def test_missing_selection_is_rejected(self):
        for field in ("allergies_status", "preferences_status"):
            data = values(); data[field] = "specified"
            with self.subTest(field=field), self.assertRaises(ValidationError):
                RestrictionsWrite(**data, expected_version=0)

    def test_none_cannot_hide_selected_allergy(self):
        data = values(); data.update(allergies_status="none_reported", allergy_codes=["milk"])
        with self.assertRaises(ValidationError): RestrictionsWrite(**data, expected_version=0)

    def test_invalid_codes_duplicates_and_types(self):
        for patch in ({"allergy_codes": ["invalid"]}, {"allergy_codes": ["milk", "milk"]},
                      {"custom_allergies": ["Мёд", "мёд"]}, {"custom_allergies": [" "]},
                      {"custom_allergies": ["x" * 81]}, {"custom_allergies": [True]},
                      {"custom_allergies": [str(n) for n in range(11)]}):
            data = values(); data.update(allergies_status="specified", **patch)
            with self.subTest(patch=patch), self.assertRaises(ValidationError):
                RestrictionsWrite(**data, expected_version=0)

    def test_invalid_versions(self):
        for version in (-1, True, "0", 1.5, 2147483647):
            with self.subTest(version=version), self.assertRaises(ValidationError):
                RestrictionsWrite(**values(), expected_version=version)

    def test_custom_labels_normalized_without_guessing_codes(self):
        data = values(); data.update(allergies_status="specified", custom_allergies=["  ме\u0308д  "])
        saved = RestrictionsWrite(**data, expected_version=0)
        self.assertEqual(saved.custom_allergies, ["мёд"])
        self.assertEqual(saved.allergy_codes, [])

    def test_milk_in_yogurt(self):
        result = analyze_product(PRODUCTS["yogurt"], profile(allergies_status="specified", allergy_codes=["milk"]))
        self.assertEqual(result.allergen_findings[0].result, "contains")
        self.assertEqual(result.overall, "warning")

    def test_milk_trace_is_not_ingredient(self):
        result = analyze_product(PRODUCTS["oatmeal"], profile(allergies_status="specified", allergy_codes=["milk"]))
        self.assertEqual(result.allergen_findings[0].result, "may_contain")
        self.assertEqual(result.overall, "warning")

    def test_absent_trace_information_stays_unknown(self):
        result = analyze_product(PRODUCTS["yogurt"], profile(allergies_status="specified", allergy_codes=["peanuts"]))
        self.assertEqual(result.allergen_findings[0].result, "unknown")
        self.assertEqual(result.overall, "unknown")

    def test_product_name_does_not_supply_missing_facts(self):
        result = analyze_product(PRODUCTS["apple"], profile(
            allergies_status="specified", allergy_codes=["milk"],
            preferences_status="specified", preference_codes=["vegan"]))
        self.assertIsNone(result.ingredients)
        self.assertEqual(result.allergen_findings[0].result, "unknown")
        self.assertEqual(result.preference_findings[0].result, "unknown")

    def test_custom_restrictions_are_not_silently_ignored(self):
        result = analyze_product(PRODUCTS["yogurt"], profile(
            allergies_status="specified", custom_allergies=["Мёд"],
            preferences_status="specified", custom_preferences=["Не люблю укроп"]))
        self.assertEqual(result.allergen_findings[0].label, "Мёд")
        self.assertEqual(result.allergen_findings[0].result, "unknown")
        self.assertEqual(result.preference_findings[0].result, "unknown")

    def test_vegan_conflict_is_separate_from_allergy(self):
        result = analyze_product(PRODUCTS["yogurt"], profile(
            allergies_status="none_reported", preferences_status="specified", preference_codes=["vegan"]))
        self.assertEqual(result.allergen_findings, [])
        self.assertEqual(result.preference_findings[0].result, "conflict")

    def test_legacy_note_keeps_result_uncertain(self):
        data = profile(allergies_status="none_reported", preferences_status="none_reported")
        data.legacy_note = "Мед"; data.legacy_note_pending = True
        self.assertEqual(analyze_product(PRODUCTS["yogurt"], data).overall, "unknown")

    def test_analysis_does_not_mutate_profile(self):
        data = profile(); before = data.model_dump()
        analyze_product(PRODUCTS["yogurt"], data)
        self.assertEqual(before, data.model_dump())

    def test_analysis_accepts_only_product_identifier(self):
        for patch in ({"user_id": str(UUID(int=2))}, {"allergy_codes": []}, {"ingredients": "milk"}):
            with self.subTest(patch=patch), self.assertRaises(ValidationError):
                AnalysisRequest(product_id="yogurt", **patch)

    def test_all_demo_responses_never_claim_safe(self):
        for facts in PRODUCTS.values():
            result = analyze_product(facts, profile())
            self.assertEqual(result.source, "demo")
            self.assertNotEqual(result.overall, "safe")
            self.assertTrue(any("не подтверждает безопасность" in n for n in result.notes))
