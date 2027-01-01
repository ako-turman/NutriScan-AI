import type { AuthRequestOptions } from '@/services/auth-session';

export type CalorieLimits = { minimum_kcal: number; maximum_kcal: number };
type MacroValues = {
  protein_g: number;
  fat_g: number;
  carbs_g: number;
  distribution_percent: { protein: number; fat: number; carbs: number };
};
export type NutritionEstimate = MacroValues & {
  purpose: 'maintenance';
  maintenance_kcal: number;
  profile_goal: 'lose' | 'maintain' | 'gain';
  profile_revision: string;
  adjustment_limits: CalorieLimits | null;
  formula_version: string;
  macro_policy_version: string;
  notice: string;
};
export type NutritionTarget = MacroValues & {
  user_id: string;
  calories_kcal: number;
  mode: 'calculated' | 'manual';
  basis_maintenance_kcal: number;
  profile_revision: string;
  requires_review: boolean;
  adjustment_limits: CalorieLimits | null;
  formula_version: string;
  macro_policy_version: string;
  rules_version: string;
  updated_at: string;
};
export type TargetValues = {
  calories_kcal: number;
  protein_percent: number;
  fat_percent: number;
  carbs_percent: number;
};
export type TargetDraft = { calories: string; protein: string; fat: string; carbs: string };
type AuthorizedRequest = (path: string, options?: AuthRequestOptions) => Promise<unknown>;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function positiveInteger(value: unknown): value is number {
  return number(value) && Number.isInteger(value) && value > 0 && value <= 50000;
}
function invalid(): Error { return new Error('Сервер вернул некорректные данные КБЖУ.'); }
function revision(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}
function limits(value: unknown): CalorieLimits | null {
  if (value === null) return null;
  if (!object(value) || !positiveInteger(value.minimum_kcal) ||
      !positiveInteger(value.maximum_kcal) || value.minimum_kcal > value.maximum_kcal) throw invalid();
  return { minimum_kcal: value.minimum_kcal, maximum_kcal: value.maximum_kcal };
}
function macros(data: Record<string, unknown>, kcal: number): MacroValues {
  const p = data.distribution_percent;
  if (!object(p) ||
      !number(data.protein_g) || data.protein_g < 0 ||
      !number(data.fat_g) || data.fat_g < 0 ||
      !number(data.carbs_g) || data.carbs_g < 0 ||
      !number(p.protein) || p.protein < 10 || p.protein > 35 ||
      !number(p.fat) || p.fat < 20 || p.fat > 35 ||
      !number(p.carbs) || p.carbs < 45 || p.carbs > 65 ||
      Math.abs(p.protein + p.fat + p.carbs - 100) > 0.000001 ||
      Math.abs(data.protein_g - kcal * p.protein / 100 / 4) > 0.050001 ||
      Math.abs(data.fat_g - kcal * p.fat / 100 / 9) > 0.050001 ||
      Math.abs(data.carbs_g - kcal * p.carbs / 100 / 4) > 0.050001 ||
      Math.abs(data.protein_g * 4 + data.fat_g * 9 + data.carbs_g * 4 - kcal) > 1.000001) throw invalid();
  return {
    protein_g: data.protein_g, fat_g: data.fat_g, carbs_g: data.carbs_g,
    distribution_percent: { protein: p.protein, fat: p.fat, carbs: p.carbs },
  };
}
function knownVersions(data: Record<string, unknown>) {
  if (data.formula_version !== 'eer_2023_adult_v1' || data.macro_policy_version !== 'amdr_adult_v1') throw invalid();
}
function parseEstimate(data: unknown): NutritionEstimate {
  if (!object(data) || data.purpose !== 'maintenance' || !positiveInteger(data.maintenance_kcal) ||
      !revision(data.profile_revision) ||
      !(data.profile_goal === 'lose' || data.profile_goal === 'maintain' || data.profile_goal === 'gain') ||
      typeof data.notice !== 'string' || data.notice.length > 1000) throw invalid();
  knownVersions(data);
  return {
    ...macros(data, data.maintenance_kcal), purpose: 'maintenance',
    maintenance_kcal: data.maintenance_kcal, profile_goal: data.profile_goal,
    profile_revision: data.profile_revision, adjustment_limits: limits(data.adjustment_limits),
    formula_version: data.formula_version as string,
    macro_policy_version: data.macro_policy_version as string, notice: data.notice,
  };
}
function parseTarget(data: unknown, userId: string): NutritionTarget {
  if (!object(data) || data.user_id !== userId || !positiveInteger(data.calories_kcal) ||
      data.calories_kcal < 1000 || !positiveInteger(data.basis_maintenance_kcal) ||
      !revision(data.profile_revision) || typeof data.requires_review !== 'boolean' ||
      !(data.mode === 'calculated' || data.mode === 'manual') ||
      data.rules_version !== 'general_adult_goal_v1' ||
      typeof data.updated_at !== 'string' || !Number.isFinite(Date.parse(data.updated_at))) throw invalid();
  knownVersions(data);
  return {
    ...macros(data, data.calories_kcal), user_id: userId,
    calories_kcal: data.calories_kcal, mode: data.mode,
    basis_maintenance_kcal: data.basis_maintenance_kcal,
    profile_revision: data.profile_revision, requires_review: data.requires_review,
    adjustment_limits: limits(data.adjustment_limits),
    formula_version: data.formula_version as string, macro_policy_version: data.macro_policy_version as string,
    rules_version: data.rules_version, updated_at: data.updated_at,
  };
}
function requireConfirmation(confirmed: boolean) {
  if (confirmed !== true) throw new Error('Подтвердите, что условия расчёта вам подходят.');
}
export async function requestNutritionEstimate(
  request: AuthorizedRequest, options: { confirmedGeneralAdult: boolean },
): Promise<NutritionEstimate> {
  requireConfirmation(options.confirmedGeneralAdult);
  return parseEstimate(await request('/nutrition/estimate', {
    method: 'POST', body: { life_stage: 'general_adult', protein_percent: 20, fat_percent: 30, carbs_percent: 50 },
  }));
}
export async function loadNutritionTarget(request: AuthorizedRequest, userId: string): Promise<NutritionTarget | null> {
  const data = await request('/nutrition/target');
  return data === null ? null : parseTarget(data, userId);
}
export async function saveNutritionTarget(
  request: AuthorizedRequest, userId: string,
  values: TargetValues, profileRevision: string, confirmedGeneralAdult: boolean,
): Promise<NutritionTarget> {
  requireConfirmation(confirmedGeneralAdult);
  if (!revision(profileRevision)) throw new Error('Повторите расчёт перед сохранением.');
  return parseTarget(await request('/nutrition/target', {
    method: 'PUT', body: {
      life_stage: 'general_adult', calories_kcal: values.calories_kcal,
      protein_percent: values.protein_percent, fat_percent: values.fat_percent,
      carbs_percent: values.carbs_percent, profile_revision: profileRevision,
    },
  }), userId);
}
export function valuesFromDraft(draft: TargetDraft, range: CalorieLimits | null): TargetValues {
  if (!range) throw new Error('Повторите расчёт перед сохранением.');
  const calories = draft.calories.trim();
  const kcal = Number(calories);
  if (!/^\d+$/.test(calories) || !Number.isFinite(kcal) || kcal < range.minimum_kcal || kcal > range.maximum_kcal) {
    throw new Error(`Укажите калорийность целым числом от ${range.minimum_kcal} до ${range.maximum_kcal} ккал.`);
  }
  const shares = [draft.protein, draft.fat, draft.carbs].map(value => {
    const clean = value.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(clean)) throw new Error('Укажите доли БЖУ числами в процентах.');
    return Number(clean);
  });
  const [protein, fat, carbs] = shares;
  if (!shares.every(Number.isFinite) || protein < 10 || protein > 35 || fat < 20 || fat > 35 || carbs < 45 || carbs > 65) {
    throw new Error('Доли энергии: белки 10–35%, жиры 20–35%, углеводы 45–65%.');
  }
  if (Math.abs(protein + fat + carbs - 100) > 0.000001) throw new Error('Сумма долей БЖУ должна быть 100%.');
  return { calories_kcal: kcal, protein_percent: protein, fat_percent: fat, carbs_percent: carbs };
}
