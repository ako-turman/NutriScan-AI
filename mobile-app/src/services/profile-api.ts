import type { AuthRequestOptions } from '@/services/auth-session';

export type ProfileValues = {
  age: number | null;
  weight_kg: number | null;
  goal: 'lose' | 'maintain' | 'gain';
  activity_level: 'low' | 'moderate' | 'high' | null;
  allergies: string;
};

export type ServerProfile = ProfileValues & {
  user_id: string;
  created_at: string;
  updated_at: string;
};

type AuthorizedRequest = (
  path: string,
  options?: AuthRequestOptions,
) => Promise<unknown>;

function parseProfile(value: unknown, userId: string): ServerProfile {
  if (value === null || typeof value !== 'object') {
    throw new Error('Сервер вернул некорректный профиль.');
  }

  const data = value as Record<string, unknown>;

  if (
    data.user_id !== userId ||
    !(data.age === null || (
      typeof data.age === 'number' &&
      Number.isInteger(data.age) && data.age >= 1 && data.age <= 120
    )) ||
    !(data.weight_kg === null || (
      typeof data.weight_kg === 'number' &&
      Number.isFinite(data.weight_kg) && data.weight_kg > 0 && data.weight_kg <= 500
    )) ||
    !(data.goal === 'lose' || data.goal === 'maintain' || data.goal === 'gain') ||
    !(data.activity_level === null || data.activity_level === 'low' ||
      data.activity_level === 'moderate' || data.activity_level === 'high') ||
    typeof data.allergies !== 'string' ||
    Array.from(data.allergies).length > 500 ||
    typeof data.created_at !== 'string' ||
    !Number.isFinite(Date.parse(data.created_at)) ||
    typeof data.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(data.updated_at))
  ) {
    throw new Error('Сервер вернул некорректный профиль.');
  }

  return {
    user_id: userId,
    age: data.age as number | null,
    weight_kg: data.weight_kg as number | null,
    goal: data.goal,
    activity_level: data.activity_level as ProfileValues['activity_level'],
    allergies: data.allergies,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export async function loadProfileFromApi(
  request: AuthorizedRequest,
  userId: string,
): Promise<ServerProfile | null> {
  const data = await request('/profile/me');
  return data === null ? null : parseProfile(data, userId);
}

export async function saveProfileToApi(
  request: AuthorizedRequest,
  userId: string,
  values: ProfileValues,
): Promise<ServerProfile> {
  const data = await request('/profile/me', {
    method: 'PUT',
    body: {
      age: values.age,
      weight_kg: values.weight_kg,
      goal: values.goal,
      activity_level: values.activity_level,
      allergies: values.allergies,
    },
  });

  return parseProfile(data, userId);
}
