import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { type Product } from '@/data/products';
import { loadDiary, saveDiary, type Entry } from '@/services/diary-storage';

type DiaryContextValue = {
  todayEntries: Entry[];
  totals: {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
  };
  ready: boolean;
  saving: boolean;
  error: string;
  retry: () => void;
  addEntry: (product: Product, grams: number) => Promise<void>;
};

const DiaryContext = createContext<DiaryContextValue | null>(null);

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function DiaryProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const entriesRef = useRef<Entry[]>([]);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        // Чтение данных теперь поручаем сервису.
        const data = await loadDiary();

        if (active) {
          entriesRef.current = data;
          setEntries(data);
          setError('');
          setReady(true);
        }
      } catch {
        if (active) {
          setError('Не удалось загрузить дневник. Нажмите «Повторить».');
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);

    return () => clearInterval(timer);
  }, []);

  async function addEntry(product: Product, grams: number) {
    if (!ready) {
      throw new Error('Дождитесь загрузки дневника.');
    }

    if (locked.current) {
      throw new Error('Предыдущая запись ещё сохраняется.');
    }

    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) {
      throw new Error('Введите вес больше 0 и не больше 10 000 г.');
    }

    locked.current = true;
    setSaving(true);

    try {
      const factor = grams / 100;

      const entry: Entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: product.name,
        grams,
        createdAt: new Date().toISOString(),
        calories: product.calories * factor,
        protein: product.protein * factor,
        fat: product.fat * factor,
        carbs: product.carbs * factor,
      };

      const next = [...entriesRef.current, entry];

      // Сохранение данных теперь поручаем сервису.
      await saveDiary(next);

      entriesRef.current = next;
      setEntries(next);
      setNow(new Date());
    } catch {
      throw new Error('Не удалось сохранить запись. Попробуйте ещё раз.');
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  const todayEntries = entries.filter(
    (entry) => dayKey(new Date(entry.createdAt)) === dayKey(now),
  );

  const totals = todayEntries.reduce(
    (sum, entry) => ({
      calories: sum.calories + entry.calories,
      protein: sum.protein + entry.protein,
      fat: sum.fat + entry.fat,
      carbs: sum.carbs + entry.carbs,
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 },
  );

  return (
    <DiaryContext.Provider
      value={{
        todayEntries,
        totals,
        ready,
        saving,
        error,
        retry: () => {
          setError('');
          setAttempt((value) => value + 1);
        },
        addEntry,
      }}
    >
      {children}
    </DiaryContext.Provider>
  );
}

export function useDiary() {
  const context = useContext(DiaryContext);

  if (!context) {
    throw new Error('useDiary должен использоваться внутри DiaryProvider');
  }

  return context;
}
