"""Детерминированное сопоставление данных, без вывода «безопасно»."""
from dietary_catalog import CATALOG_VERSION, ProductFacts
from dietary_schemas import ALLERGY_LABELS, PREFERENCE_LABELS, AnalysisResponse, Finding, RestrictionsResponse


def analyze_product(facts: ProductFacts, profile: RestrictionsResponse) -> AnalysisResponse:
    allergy_findings = []
    preference_findings = []
    notes = ["Учебные сведения о демонстрационном продукте; к реальным товарам не применяются."]
    uncertain = profile.legacy_note_pending

    if profile.legacy_note_pending:
        notes.append("Прежняя заметка ещё не разобрана. Проверьте ограничения в профиле.")

    if profile.allergies_status == "unknown":
        uncertain = True
        notes.append("Аллергии не указаны. Это не означает их отсутствия.")
    elif profile.allergies_status == "none_reported":
        notes.append("По вашим данным известных аллергий нет.")
    else:
        for code in profile.allergy_codes:
            if code in facts.contains:
                result = "contains"
            elif code in facts.may_contain:
                result = "may_contain"
            elif not facts.ingredients_complete or not facts.precautionary_complete:
                result = "unknown"
            else:
                result = "not_listed"
            allergy_findings.append(Finding(code=code, label=ALLERGY_LABELS[code], result=result))
        for index, label in enumerate(profile.custom_allergies):
            # Произвольный текст не проверяется поиском подстроки в составе.
            allergy_findings.append(Finding(code=f"custom_{index}", label=label, result="unknown"))
        uncertain |= any(f.result == "unknown" for f in allergy_findings)

    if profile.preferences_status == "unknown":
        uncertain = True
        notes.append("Пищевые предпочтения не указаны.")
    elif profile.preferences_status == "none_reported":
        notes.append("Дополнительные предпочтения не выбраны.")
    else:
        for code in profile.preference_codes:
            known = facts.preferences.get(code)
            result = "unknown" if known is None else ("no_conflict_in_data" if known else "conflict")
            preference_findings.append(Finding(code=code, label=PREFERENCE_LABELS[code], result=result))
        for index, label in enumerate(profile.custom_preferences):
            preference_findings.append(Finding(code=f"custom_{index}", label=label, result="unknown"))
        uncertain |= any(f.result == "unknown" for f in preference_findings)

    warning = any(f.result in {"contains", "may_contain", "conflict"} for f in allergy_findings + preference_findings)
    if not facts.ingredients_complete:
        uncertain = True
        notes.append("Полный состав неизвестен.")
    if profile.allergies_status == "specified" and not facts.precautionary_complete:
        notes.append("Сведения о возможных следах аллергенов неполные.")
    if profile.custom_allergies or profile.custom_preferences:
        notes.append("Свои пункты сохранены и учтены как непроверенные: автоматической проверки для них пока нет.")
    notes.append("Сверяйте состав и предупреждения на упаковке. Результат не подтверждает безопасность продукта.")

    return AnalysisResponse(
        user_id=profile.user_id, product_id=facts.id, product_name=facts.name,
        source="demo", catalog_version=CATALOG_VERSION, ingredients=facts.ingredients,
        restrictions_version=profile.version, allergies_status=profile.allergies_status,
        preferences_status=profile.preferences_status, legacy_note_pending=profile.legacy_note_pending,
        allergen_findings=allergy_findings, preference_findings=preference_findings,
        overall="warning" if warning else ("unknown" if uncertain else "no_conflicts_in_data"), notes=notes,
    )
