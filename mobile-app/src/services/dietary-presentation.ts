import { allergyOptions, preferenceOptions } from '@/services/dietary-api';
import type { AllergyCode, DietaryValues, PreferenceCode, ProductAnalysis, Restrictions } from '@/services/dietary-api';

export type RestrictionsText = {
  allergies: string;
  preferences: string;
  noKnownAllergies: boolean;
  noPreferences: boolean;
};

function normalized(value: string): string {
  return value.normalize('NFC').trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ');
}
const allergyLabels = new Map<string, string>(allergyOptions.map((item): [string, string] => [item.code, item.label]));
// В текстовом поле запятая разделяет пункты, поэтому перечисление злаков не вставляем.
allergyLabels.set('gluten_cereals', 'Злаки с глютеном');
const preferenceLabels = new Map<string, string>(preferenceOptions.map((item): [string, string] => [item.code, item.label]));

const allergyAliases: Record<string, AllergyCode> = {
  молоко: 'milk', 'молочные продукты': 'milk', milk: 'milk',
  яйца: 'eggs', яйцо: 'eggs', eggs: 'eggs',
  'злаки с глютеном': 'gluten_cereals', глютен: 'gluten_cereals',
  арахис: 'peanuts', орехи: 'tree_nuts', соя: 'soy', рыба: 'fish',
  ракообразные: 'crustaceans', моллюски: 'molluscs', кунжут: 'sesame',
  сельдерей: 'celery', горчица: 'mustard', люпин: 'lupin',
  'диоксид серы и сульфиты': 'sulphites', сульфиты: 'sulphites',
};
const preferenceAliases: Record<string, PreferenceCode> = {
  'веганское питание': 'vegan', веганское: 'vegan', веган: 'vegan', веганство: 'vegan', vegan: 'vegan',
  'без продуктов животного происхождения': 'vegan',
  'вегетарианское питание': 'vegetarian', вегетарианское: 'vegetarian',
  вегетарианство: 'vegetarian', вегетарианец: 'vegetarian', вегетарианка: 'vegetarian', vegetarian: 'vegetarian',
  'без свинины': 'no_pork', 'не ем свинину': 'no_pork', 'исключить свинину': 'no_pork', 'no pork': 'no_pork',
};

function entries(value: string): string[] {
  const seen = new Set<string>();
  return value.split(/[,;\n\r]+/).map((part) => part.normalize('NFC').trim()).filter((part) => {
    const key = normalized(part);
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}

function classify<Code extends string>(value: string, aliases: Record<string, Code>, allergy: boolean): { codes: Code[]; custom: string[] } {
  const codes: Code[] = [];
  const custom: string[] = [];
  for (const entry of entries(value)) {
    let key = normalized(entry);
    if (allergy) key = key.replace(/^(?:аллергия на|на)\s+/, '');
    // Только точные известные названия. Например, «лактоза» не заменяется на «молоко».
    const code = Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : undefined;
    if (code) { if (!codes.includes(code)) codes.push(code); }
    else {
      if ([...entry].length > 80) throw new Error('Разделите длинную запись запятыми: каждый пункт — до 80 символов.');
      custom.push(entry);
    }
  }
  if (custom.length > 10) throw new Error('Можно сохранить до 10 своих пунктов в каждом поле.');
  return { codes, custom };
}

export function valuesFromText(draft: RestrictionsText, legacyNote: string): DietaryValues {
  if ((draft.noKnownAllergies && draft.allergies.trim()) || (draft.noPreferences && draft.preferences.trim())) {
    throw new Error('Проверьте текст и отметку об отсутствии ограничений.');
  }
  const allergies = classify(draft.allergies, allergyAliases, true);
  const preferences = classify(draft.preferences, preferenceAliases, false);
  return {
    allergies_status: allergies.codes.length || allergies.custom.length ? 'specified' : draft.noKnownAllergies ? 'none_reported' : 'unknown',
    allergy_codes: allergies.codes, custom_allergies: allergies.custom,
    preferences_status: preferences.codes.length || preferences.custom.length ? 'specified' : draft.noPreferences ? 'none_reported' : 'unknown',
    preference_codes: preferences.codes, custom_preferences: preferences.custom,
    reviewed_legacy_note: legacyNote,
  };
}

export function textFromRestrictions(data: Restrictions): RestrictionsText {
  let allergies = [...data.allergy_codes.map((code) => allergyLabels.get(code) ?? code), ...data.custom_allergies].join(', ');
  if (data.legacy_note_pending && data.legacy_note) {
    // Старая заметка видна в редактируемом поле; подтверждается только явным сохранением.
    const existing = entries(allergies).map(normalized);
    const pending = entries(data.legacy_note).filter((part) => !existing.includes(normalized(part)));
    if (pending.length) allergies = [allergies, pending.join(', ')].filter(Boolean).join(', ');
  }
  return {
    allergies,
    preferences: [...data.preference_codes.map((code) => preferenceLabels.get(code) ?? code), ...data.custom_preferences].join(', '),
    noKnownAllergies: data.allergies_status === 'none_reported' && !allergies,
    noPreferences: data.preferences_status === 'none_reported',
  };
}

export type AnalysisSummary = { warnings: string[]; incomplete: boolean; details: string[]; noSelection: boolean };
export function summarizeAnalysis(data: ProductAnalysis): AnalysisSummary {
  const warnings: string[] = [];
  const contains = data.allergen_findings.filter((item) => item.result === 'contains');
  const traces = data.allergen_findings.filter((item) => item.result === 'may_contain');
  if (contains.length) warnings.push(`Содержит: ${contains.map((item) => item.label.toLocaleLowerCase('ru-RU')).join(', ')} — из вашего списка аллергий.`);
  if (traces.length) warnings.push(`Может содержать: ${traces.map((item) => item.label.toLocaleLowerCase('ru-RU')).join(', ')} — из вашего списка аллергий.`);
  for (const item of data.preference_findings.filter((finding) => finding.result === 'conflict')) {
    warnings.push(item.code === 'vegan' ? 'Не подходит для веганского питания.' :
      item.code === 'vegetarian' ? 'Не подходит для вегетарианского питания.' : `Не соответствует предпочтению «${item.label}».`);
  }
  const details: string[] = [];
  if (data.allergies_status === 'unknown') details.push('Аллергии не указаны. Пустое поле не означает их отсутствия.');
  if (data.preferences_status === 'unknown') details.push('Пищевые предпочтения не указаны.');
  if (data.legacy_note_pending) details.push('Прежняя заметка ещё не подтверждена в профиле.');
  const unknownAllergies = data.allergen_findings.filter((item) => item.result === 'unknown');
  const unknownPreferences = data.preference_findings.filter((item) => item.result === 'unknown');
  if (unknownAllergies.length) details.push(`Не удалось проверить аллергии: ${unknownAllergies.map((item) => item.label).join(', ')}.`);
  if (unknownPreferences.length) details.push(`Не удалось проверить предпочтения: ${unknownPreferences.map((item) => item.label).join(', ')}.`);
  if (data.ingredients === null) details.push('Состав продукта неизвестен.');
  const incomplete = Boolean(details.length || data.overall === 'unknown');
  if (data.allergen_findings.length) details.push('Сведения о возможных следах аллергенов могут быть неполными.');
  details.push('Сверяйте состав и предупреждения на упаковке. Отсутствие предупреждений в приложении не подтверждает безопасность продукта.');
  return {
    warnings, incomplete, details,
    noSelection: data.allergies_status === 'none_reported' && data.preferences_status === 'none_reported' && !data.legacy_note_pending,
  };
}
