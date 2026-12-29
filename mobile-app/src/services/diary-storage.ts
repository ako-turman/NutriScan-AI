import AsyncStorage from '@react-native-async-storage/async-storage';

export type Entry = {
  id: string;
  name: string;
  grams: number;
  createdAt: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
};

const STORAGE_KEY_PREFIX = 'nutriscan-diary-v2';
const TEST_LOAD_ERROR = false;
let failNextLoad = TEST_LOAD_ERROR;

function diaryKey(userId: string): string {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('Для дневника нужен аккаунт пользователя.');
  }

  return `${STORAGE_KEY_PREFIX}:${userId}`;
}

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Record<string, unknown>;

  return (
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt)) &&
    typeof entry.grams === 'number' &&
    Number.isFinite(entry.grams) &&
    entry.grams > 0 &&
    ['calories', 'protein', 'fat', 'carbs'].every(
      (key) =>
        typeof entry[key] === 'number' &&
        Number.isFinite(entry[key]) &&
        (entry[key] as number) >= 0,
    )
  );
}

export async function loadDiary(userId: string): Promise<Entry[]> {
  const key = diaryKey(userId);

  if (__DEV__ && failNextLoad) {
    failNextLoad = false;
    throw new Error('Тестовая ошибка загрузки дневника');
  }

  const raw = await AsyncStorage.getItem(key);
  const data: unknown = raw === null ? [] : JSON.parse(raw);

  if (!Array.isArray(data) || !data.every(isEntry)) {
    throw new Error('Некорректные данные дневника');
  }

  return data;
}

export async function saveDiary(
  userId: string,
  entries: Entry[],
): Promise<void> {
  const key = diaryKey(userId);

  if (!Array.isArray(entries) || !entries.every(isEntry)) {
    throw new Error('Некорректные данные дневника');
  }

  await AsyncStorage.setItem(key, JSON.stringify(entries));
}
