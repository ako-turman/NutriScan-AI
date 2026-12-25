import AsyncStorage from '@react-native-async-storage/async-storage';

// Описание одной записи дневника.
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

// Сохраняем прежний ключ, чтобы прочитать существующие записи.
const STORAGE_KEY = 'nutriscan-diary-v1';

// Проверяем, что сохранённый объект похож на запись дневника.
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

// Читаем дневник из хранилища телефона.
export async function loadDiary(): Promise<Entry[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  // Если дневника ещё нет, используем пустой массив.
  const data: unknown = raw === null ? [] : JSON.parse(raw);

  if (!Array.isArray(data) || !data.every(isEntry)) {
    throw new Error('Некорректные данные дневника');
  }

  return data;
}

// Сохраняем весь массив записей.
export async function saveDiary(entries: Entry[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
