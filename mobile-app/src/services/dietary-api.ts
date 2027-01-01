import { ApiError } from '@/services/api-client';
import type { AuthRequestOptions } from '@/services/auth-session';

export const allergyOptions = [
  { code: 'milk', label: 'Молоко' }, { code: 'eggs', label: 'Яйца' },
  { code: 'gluten_cereals', label: 'Злаки с глютеном (пшеница, рожь, ячмень, овёс)' },
  { code: 'peanuts', label: 'Арахис' }, { code: 'tree_nuts', label: 'Орехи' },
  { code: 'soy', label: 'Соя' }, { code: 'fish', label: 'Рыба' },
  { code: 'crustaceans', label: 'Ракообразные' }, { code: 'molluscs', label: 'Моллюски' },
  { code: 'sesame', label: 'Кунжут' }, { code: 'celery', label: 'Сельдерей' },
  { code: 'mustard', label: 'Горчица' }, { code: 'lupin', label: 'Люпин' },
  { code: 'sulphites', label: 'Диоксид серы и сульфиты' },
] as const;
export const preferenceOptions = [
  { code: 'vegetarian', label: 'Вегетарианское питание' },
  { code: 'vegan', label: 'Веганское питание' },
  { code: 'no_pork', label: 'Без свинины' },
] as const;

export type SelectionStatus = 'unknown' | 'none_reported' | 'specified';
export type AllergyCode = typeof allergyOptions[number]['code'];
export type PreferenceCode = typeof preferenceOptions[number]['code'];
export type DietaryValues = {
  allergies_status: SelectionStatus;
  allergy_codes: AllergyCode[];
  custom_allergies: string[];
  preferences_status: SelectionStatus;
  preference_codes: PreferenceCode[];
  custom_preferences: string[];
  reviewed_legacy_note: string;
};
export type Restrictions = DietaryValues & {
  user_id: string;
  version: number;
  updated_at: string | null;
  legacy_note: string;
  legacy_note_pending: boolean;
};
export type Finding = {
  code: string;
  label: string;
  result: 'contains' | 'may_contain' | 'unknown' | 'not_listed' | 'conflict' | 'no_conflict_in_data';
};
export type ProductAnalysis = {
  user_id: string;
  product_id: string;
  product_name: string;
  source: 'demo';
  catalog_version: 'demo_dietary_v1';
  ingredients: string | null;
  restrictions_version: number;
  allergies_status: SelectionStatus;
  preferences_status: SelectionStatus;
  legacy_note_pending: boolean;
  allergen_findings: Finding[];
  preference_findings: Finding[];
  overall: 'warning' | 'unknown' | 'no_conflicts_in_data';
  notes: string[];
};
type Request = (path: string, options?: AuthRequestOptions) => Promise<unknown>;
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && [...value].length <= max;
}
function status(value: unknown): value is SelectionStatus {
  return value === 'unknown' || value === 'none_reported' || value === 'specified';
}
function version(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647;
}
function labels(value: unknown, max: number, size: number): value is string[] {
  return Array.isArray(value) && value.length <= size && value.every((v) => text(v, max) && v.trim().length > 0 && v === v.trim()) &&
    new Set(value.map((v: string) => v.toLocaleLowerCase())).size === value.length;
}
function badResponse(): never { throw new ApiError('Сервер вернул некорректные данные ограничений питания.'); }

export function parseRestrictions(data: unknown, userId: string): Restrictions {
  if (!object(data) || data.user_id !== userId || !version(data.version) ||
    !status(data.allergies_status) || !status(data.preferences_status) ||
    !labels(data.allergy_codes, 32, 14) || !data.allergy_codes.every((v) => allergyOptions.some((o) => o.code === v)) ||
    !labels(data.preference_codes, 32, 3) || !data.preference_codes.every((v) => preferenceOptions.some((o) => o.code === v)) ||
    !labels(data.custom_allergies, 80, 10) || !labels(data.custom_preferences, 80, 10) ||
    !text(data.reviewed_legacy_note, 500) || !text(data.legacy_note, 500) ||
    typeof data.legacy_note_pending !== 'boolean' ||
    data.legacy_note_pending !== Boolean(data.legacy_note && data.reviewed_legacy_note !== data.legacy_note) ||
    (data.version === 0 ? data.updated_at !== null : !(typeof data.updated_at === 'string' && Number.isFinite(Date.parse(data.updated_at))))) {
    return badResponse();
  }
  if ((data.allergies_status === 'specified') !== Boolean(data.allergy_codes.length + data.custom_allergies.length) ||
    (data.preferences_status === 'specified') !== Boolean(data.preference_codes.length + data.custom_preferences.length)) return badResponse();
  return {
    user_id: userId, version: data.version, updated_at: data.updated_at as string | null,
    allergies_status: data.allergies_status, allergy_codes: data.allergy_codes as AllergyCode[], custom_allergies: data.custom_allergies,
    preferences_status: data.preferences_status, preference_codes: data.preference_codes as PreferenceCode[], custom_preferences: data.custom_preferences,
    reviewed_legacy_note: data.reviewed_legacy_note, legacy_note: data.legacy_note, legacy_note_pending: data.legacy_note_pending,
  };
}

export function dietaryValues(data: DietaryValues): DietaryValues {
  return {
    allergies_status: data.allergies_status, allergy_codes: [...data.allergy_codes], custom_allergies: [...data.custom_allergies],
    preferences_status: data.preferences_status, preference_codes: [...data.preference_codes], custom_preferences: [...data.custom_preferences],
    reviewed_legacy_note: data.reviewed_legacy_note,
  };
}

export async function loadRestrictions(request: Request, userId: string): Promise<Restrictions> {
  return parseRestrictions(await request('/profile/restrictions'), userId);
}
export async function saveRestrictions(request: Request, userId: string, values: DietaryValues, expectedVersion: number): Promise<Restrictions> {
  const data = await request('/profile/restrictions', {
    method: 'PUT', body: { ...dietaryValues(values), expected_version: expectedVersion },
  });
  return parseRestrictions(data, userId);
}

function findings(data: unknown, allowed: Finding['result'][]): data is Finding[] {
  return Array.isArray(data) && data.length <= 24 && data.every((v) => object(v) && text(v.code, 80) && text(v.label, 160) && allowed.includes(v.result as Finding['result']));
}
export async function analyzeProduct(request: Request, userId: string, productId: string): Promise<ProductAnalysis> {
  // Передаём только ID: сервер сам читает профиль владельца токена.
  const data = await request('/products/analyze', { method: 'POST', body: { product_id: productId } });
  if (!object(data) || data.user_id !== userId || data.product_id !== productId || !text(data.product_name, 200) ||
    data.source !== 'demo' || data.catalog_version !== 'demo_dietary_v1' ||
    !(data.ingredients === null || text(data.ingredients, 2000)) || !version(data.restrictions_version) ||
    !status(data.allergies_status) || !status(data.preferences_status) || typeof data.legacy_note_pending !== 'boolean' ||
    !findings(data.allergen_findings, ['contains', 'may_contain', 'unknown', 'not_listed']) ||
    !findings(data.preference_findings, ['conflict', 'unknown', 'no_conflict_in_data']) ||
    !['warning', 'unknown', 'no_conflicts_in_data'].includes(data.overall as string) ||
    !Array.isArray(data.notes) || data.notes.length > 12 || !data.notes.every((v) => text(v, 500))) return badResponse();
  return data as unknown as ProductAnalysis;
}
