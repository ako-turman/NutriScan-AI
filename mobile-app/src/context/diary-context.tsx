import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/context/auth-context';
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

type DiaryState = {
  ownerId: string | null;
  entries: Entry[];
  ready: boolean;
  saving: boolean;
  error: string;
};

const DiaryContext = createContext<DiaryContextValue | null>(null);

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function DiaryProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const userId = user?.id ?? null;

  const [diary, setDiary] = useState<DiaryState>({
    ownerId: null,
    entries: [],
    ready: false,
    saving: false,
    error: '',
  });
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const ownerRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const statusRef = useRef(status);
  const entriesRef = useRef<Entry[]>([]);
  const readyRef = useRef(false);
  const savingJobRef = useRef<symbol | null>(null);

  // При смене аккаунта сразу сбрасываем состояние операций.
  // Навигация и остальные провайдеры при этом не пересоздаются.
  useLayoutEffect(() => {
    ownerRef.current = userId;
    generationRef.current += 1;
    entriesRef.current = [];
    readyRef.current = false;
    savingJobRef.current = null;

    return () => {
      ownerRef.current = null;
      generationRef.current += 1;
      readyRef.current = false;
    };
  }, [userId]);

  useLayoutEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    let active = true;
    const ownerId = userId;
    const generation = generationRef.current;

    readyRef.current = false;
    entriesRef.current = [];

    setDiary({
      ownerId,
      entries: [],
      ready: false,
      saving: false,
      error: '',
    });

    function isCurrent() {
      return (
        active &&
        ownerRef.current === ownerId &&
        generationRef.current === generation
      );
    }

    async function load() {
      if (!ownerId) return;

      try {
        const data = await loadDiary(ownerId);

        if (!isCurrent()) return;

        entriesRef.current = data;
        readyRef.current = true;
        setDiary({
          ownerId,
          entries: data,
          ready: true,
          saving: false,
          error: '',
        });
      } catch {
        if (!isCurrent()) return;

        setDiary({
          ownerId,
          entries: [],
          ready: false,
          saving: false,
          error: 'Не удалось загрузить дневник. Нажмите «Повторить».',
        });
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [userId, attempt]);

  useEffect(() => {
    if (!userId) return;

    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [userId]);

  async function addEntry(product: Product, grams: number) {
    const ownerId = userId;
    const generation = generationRef.current;

    if (
      !ownerId ||
      ownerRef.current !== ownerId ||
      statusRef.current !== 'signedIn'
    ) {
      throw new Error('Войдите в аккаунт для добавления записи.');
    }

    if (!readyRef.current) {
      throw new Error('Дождитесь загрузки дневника.');
    }

    if (savingJobRef.current !== null) {
      throw new Error('Предыдущая запись ещё сохраняется.');
    }

    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) {
      throw new Error('Введите вес больше 0 и не больше 10 000 г.');
    }

    const job = Symbol('diary-save');
    savingJobRef.current = job;

    function isCurrent() {
      return (
        ownerRef.current === ownerId &&
        generationRef.current === generation
      );
    }

    setDiary((previous) =>
      previous.ownerId === ownerId
        ? { ...previous, saving: true }
        : previous,
    );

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

      // ID фиксируется при начале операции и не меняется после выхода.
      await saveDiary(ownerId, next);

      if (!isCurrent()) return;

      entriesRef.current = next;
      setDiary((previous) =>
        previous.ownerId === ownerId
          ? { ...previous, entries: next }
          : previous,
      );
      setNow(new Date());
    } catch {
      throw new Error('Не удалось сохранить запись. Попробуйте ещё раз.');
    } finally {
      if (savingJobRef.current === job) {
        savingJobRef.current = null;
      }

      if (isCurrent()) {
        setDiary((previous) =>
          previous.ownerId === ownerId
            ? { ...previous, saving: false }
            : previous,
        );
      }
    }
  }

  // Не показываем записи другого владельца даже до запуска эффектов.
  const currentOwner =
    userId !== null &&
    diary.ownerId === userId &&
    status === 'signedIn';
  const ready = currentOwner && diary.ready;

  const todayEntries = ready
    ? diary.entries.filter(
        (entry) => dayKey(new Date(entry.createdAt)) === dayKey(now),
      )
    : [];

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
        saving: currentOwner && diary.saving,
        error: currentOwner ? diary.error : '',
        retry: () => {
          if (
            !userId ||
            ownerRef.current !== userId ||
            statusRef.current !== 'signedIn' ||
            savingJobRef.current !== null
          ) return;

          readyRef.current = false;
          setDiary((previous) => ({
            ...previous,
            ready: false,
            error: '',
          }));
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
