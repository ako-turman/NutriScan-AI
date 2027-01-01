import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import NutritionGoalSheet from '@/components/nutrition-goal-sheet';
import { BottomTabInset } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { loadNutritionTarget, type NutritionTarget } from '@/services/nutrition-api';
import { useDiary } from '@/context/diary-context';

// Вода хранится отдельно от дневника и профиля.
const WATER_KEY = 'nutriscan-water-v1';

type WaterEntry = {
  id: string;
  volumeMl: number;
  createdAt: string;
};

// Получаем календарную дату по времени телефона.
function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

// Проверяем прочитанные из хранилища данные.
function isWaterEntry(value: unknown): value is WaterEntry {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Record<string, unknown>;

  return (
    typeof entry.id === 'string' &&
    typeof entry.volumeMl === 'number' &&
    Number.isInteger(entry.volumeMl) &&
    entry.volumeMl > 0 &&
    typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt))
  );
}

// Самостоятельная карточка учёта воды.
function WaterCard() {
  const [entries, setEntries] = useState<WaterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const entriesRef = useRef<WaterEntry[]>([]);
  const locked = useRef(false);

  // Загружаем сохранённые записи.
  useEffect(() => {
    let active = true;

    async function loadWater() {
      setLoading(true);
      setLoaded(false);
      setLoadError('');

      try {
        const raw = await AsyncStorage.getItem(WATER_KEY);
        const data: unknown = raw === null ? [] : JSON.parse(raw);

        if (!Array.isArray(data) || !data.every(isWaterEntry)) {
          throw new Error('Некорректные записи воды');
        }

        if (active) {
          entriesRef.current = data;
          setEntries(data);
          setNow(new Date());
          setLoaded(true);
        }
      } catch {
        if (active) {
          setLoadError('Не удалось загрузить записи воды. Повторите попытку.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadWater();

    return () => {
      active = false;
    };
  }, [attempt]);

  // Обновляем дату при смене дня и возврате в приложение.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(new Date());
      }
    });

    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  const today = dayKey(now);

  const todayEntries = entries.filter(
    (entry) => dayKey(new Date(entry.createdAt)) === today,
  );

  const totalMl = todayEntries.reduce((sum, entry) => sum + entry.volumeMl, 0);

  async function changeWater(action: 'add' | 'undo', volumeMl = 250) {
    if (!loaded || locked.current) return;

    locked.current = true;
    setSaving(true);
    setSaveError('');

    try {
      const current = entriesRef.current;
      const currentTime = new Date();
      const currentDay = dayKey(currentTime);

      let next: WaterEntry[];

      if (action === 'add') {
        const entry: WaterEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          volumeMl,
          createdAt: currentTime.toISOString(),
        };

        next = [...current, entry];
      } else {
        // Ищем последнюю добавленную запись за сегодня.
        let lastIndex = -1;

        for (let index = current.length - 1; index >= 0; index -= 1) {
          if (dayKey(new Date(current[index].createdAt)) === currentDay) {
            lastIndex = index;
            break;
          }
        }

        if (lastIndex === -1) {
          setNow(currentTime);
          return;
        }

        next = current.filter((_, index) => index !== lastIndex);
      }

      // Сначала сохраняем, затем обновляем показанный объём.
      await AsyncStorage.setItem(WATER_KEY, JSON.stringify(next));

      entriesRef.current = next;
      setEntries(next);
      setNow(new Date());
    } catch {
      setSaveError('Не удалось сохранить изменение. Объём воды не изменён.');
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Водный баланс</Text>

      {loading ? (
        <Text style={styles.cardDescription}>Загрузка записей воды…</Text>
      ) : loadError ? (
        <>
          <Text accessibilityRole="alert" style={styles.waterError}>
            {loadError}
          </Text>

          <Pressable
            accessibilityRole="button"
            style={styles.retryButton}
            onPress={() => setAttempt((value) => value + 1)}
          >
            <Text style={styles.retryText}>Повторить загрузку</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.waterTotal}>{totalMl} мл</Text>

          <Text style={styles.cardDescription}>
            {todayEntries.length === 0
              ? 'Сегодня вода ещё не записана.'
              : `Записано за сегодня: ${todayEntries.length}`}
          </Text>

          <View style={styles.waterButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить 250 миллилитров воды"
              disabled={saving}
              style={[styles.waterButton, saving && styles.disabledButton]}
              onPress={() => changeWater('add', 250)}
            >
              <Text style={styles.primaryButtonText}>+250 мл</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить 500 миллилитров воды"
              disabled={saving}
              style={[styles.waterButton, saving && styles.disabledButton]}
              onPress={() => changeWater('add', 500)}
            >
              <Text style={styles.primaryButtonText}>+500 мл</Text>
            </Pressable>
          </View>

          {saving ? (
            <Text style={styles.cardDescription}>Сохранение…</Text>
          ) : null}

          {saveError ? (
            <Text accessibilityRole="alert" style={styles.waterError}>
              {saveError}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={saving || todayEntries.length === 0}
            style={[
              styles.undoButton,
              (saving || todayEntries.length === 0) && styles.disabledButton,
            ]}
            onPress={() => changeWater('undo')}
          >
            <Text style={styles.retryText}>Отменить последнее добавление</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { totals, todayEntries, ready, error, retry } = useDiary();
  const { user, request } = useAuth();
  const userId = user?.id ?? null;
  const [goalState, setGoalState] = useState<{
    ownerId: string | null; target: NutritionTarget | null; loading: boolean; error: string;
  }>({ ownerId: null, target: null, loading: true, error: '' });
  const [goalAttempt, setGoalAttempt] = useState(0);
  const [editorOwner, setEditorOwner] = useState<string | null>(null);

  useEffect(() => { setEditorOwner(null); }, [userId]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setGoalState(previous => ({
      ownerId: userId,
      target: previous.ownerId === userId ? previous.target : null,
      loading: Boolean(userId), error: '',
    }));
    async function load() {
      if (!userId) return;
      try {
        const target = await loadNutritionTarget(request, userId);
        if (active) setGoalState({ ownerId: userId, target, loading: false, error: '' });
      } catch (failure) {
        if (active) setGoalState({
          ownerId: userId, target: null, loading: false,
          error: failure instanceof Error ? failure.message : 'Не удалось загрузить дневную цель.',
        });
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, request, goalAttempt]));

  const target = goalState.ownerId === userId ? goalState.target : null;
  const goalError = goalState.ownerId === userId ? goalState.error : '';
  const goalLoading = goalState.ownerId !== userId || goalState.loading;
  const goalOpen = userId !== null && editorOwner === userId;
  const progress = target && ready ? Math.max(0, Math.min(1, totals.calories / target.calories_kcal)) : 0;

  function acceptGoal(saved: NutritionTarget) {
    if (saved.user_id !== userId) return;
    setGoalState({ ownerId: userId, target: saved, loading: false, error: '' });
    setEditorOwner(null);
  }

  const date = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
  });

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.brand}>NutriScan AI</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Открыть профиль"
            style={styles.profileButton}
            onPress={() => router.navigate('/profile')}
          >
            <Text style={styles.profileLetter}>П</Text>
          </Pressable>
        </View>

        <View style={styles.heading}>
          <Text style={styles.title}>Мой план</Text>
          <Text style={styles.date}>{date}</Text>
        </View>

        <View style={styles.planCard}>
          <View style={styles.planHeader}>
            <Text style={styles.sectionLabel}>ЕЖЕДНЕВНЫЙ БАЛАНС</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Настроить дневную цель калорий и БЖУ"
              disabled={goalLoading || !userId}
              onPress={() => setEditorOwner(userId)}
              style={styles.goalLinkButton}
            >
              <Text style={[styles.goalLink, goalLoading && styles.disabledButton]}>
                {target ? 'Изменить цель' : 'Настроить цель'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.energyCircle}>
            <Text style={styles.energyNumber}>
              {ready ? Math.round(totals.calories) : '—'}
            </Text>
            <Text style={styles.muted}>ккал записано</Text>
            {target ? (
              <Text style={styles.circleGoal}>из {target.calories_kcal.toLocaleString('ru-RU')} ккал</Text>
            ) : null}
          </View>

          {target && ready ? (
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Записанные калории относительно дневной цели"
              accessibilityValue={{ min: 0, max: target.calories_kcal, now: Math.min(target.calories_kcal, Math.max(0, Math.round(totals.calories))) }}
              style={styles.progressTrack}
            >
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
          ) : null}

          <View style={styles.macros}>
            <View style={styles.macro}>
              <Text style={styles.muted}>Белки</Text>
              <Text style={styles.macroValue}>
                {ready ? totals.protein.toFixed(1) : '—'} г
              </Text>
              {target ? <Text style={styles.macroGoal}>из {target.protein_g.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} г</Text> : null}
            </View>

            <View style={styles.macro}>
              <Text style={styles.muted}>Жиры</Text>
              <Text style={styles.macroValue}>
                {ready ? totals.fat.toFixed(1) : '—'} г
              </Text>
              {target ? <Text style={styles.macroGoal}>из {target.fat_g.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} г</Text> : null}
            </View>

            <View style={styles.macro}>
              <Text style={styles.muted}>Углеводы</Text>
              <Text style={styles.macroValue}>
                {ready ? totals.carbs.toFixed(1) : '—'} г
              </Text>
              {target ? <Text style={styles.macroGoal}>из {target.carbs_g.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} г</Text> : null}
            </View>
          </View>

          {goalLoading && !target ? <Text style={styles.goalStatus}>Загрузка цели…</Text> : null}
          {!goalLoading && !goalError && !target ? <Text style={styles.goalStatus}>Дневная цель пока не задана.</Text> : null}
          {target?.requires_review ? <Text style={styles.goalStatus}>Параметры профиля изменились. Проверьте дневную цель.</Text> : null}
          {goalError ? (
            <>
              <Text accessibilityRole="alert" style={styles.waterError}>{goalError}</Text>
              <Pressable accessibilityRole="button" onPress={() => setGoalAttempt(value => value + 1)} style={styles.retryButton}>
                <Text style={styles.retryText}>Повторить загрузку цели</Text>
              </Pressable>
            </>
          ) : null}

          <Text style={styles.emptyText}>
            {error
              ? error
              : !ready
                ? 'Загрузка дневника…'
                : todayEntries.length === 0
                  ? 'Дневник пока пуст. Начните с первого продукта.'
                  : `Записей за сегодня: ${todayEntries.length}`}
          </Text>

          {error ? (
            <Pressable
              accessibilityRole="button"
              style={styles.retryButton}
              onPress={retry}
            >
              <Text style={styles.retryText}>Повторить загрузку</Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            style={styles.primaryButton}
            onPress={() => router.navigate('/scan')}
          >
            <Text style={styles.primaryButtonText}>Найти продукт</Text>
          </Pressable>
        </View>

        <WaterCard />

        <Pressable
          accessibilityRole="button"
          style={styles.card}
          onPress={() => router.navigate('/diary')}
        >
          <View style={styles.row}>
            <Text style={styles.cardTitle}>Дневник питания</Text>
            <Text style={styles.arrow}>›</Text>
          </View>

          <Text style={styles.cardDescription}>
            Приёмы пищи, порции и история питания.
          </Text>

          <Text style={styles.link}>Открыть дневник</Text>
        </Pressable>

        <Text style={styles.footer}>PERSONAL DIET & PRODUCT ASSISTANT</Text>
      </ScrollView>
      {goalOpen ? (
        <NutritionGoalSheet
          key={userId}
          onClose={() => setEditorOwner(null)}
          onSaved={acceptGoal}
          onOpenProfile={() => { setEditorOwner(null); router.navigate('/profile'); }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF4F7',
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: BottomTabInset + 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  brand: {
    color: '#721332',
    fontSize: 22,
    fontWeight: '700',
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0D8E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileLetter: {
    color: '#721332',
    fontSize: 18,
    fontWeight: '600',
  },
  heading: {
    marginBottom: 20,
  },
  title: {
    color: '#51172C',
    fontSize: 32,
    fontWeight: '700',
  },
  date: {
    color: '#89616F',
    fontSize: 15,
    marginTop: 6,
  },
  planCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    marginBottom: 16,
  },
  sectionLabel: {
    color: '#89616F',
    fontSize: 11,
    letterSpacing: 1.5,
  },
  planHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  goalLinkButton: { minHeight: 44, justifyContent: 'center' },
  goalLink: { color: '#721332', fontSize: 13, fontWeight: '600' },
  circleGoal: { color: '#721332', fontSize: 13, fontWeight: '600', marginTop: 6 },
  macroGoal: { color: '#89616F', fontSize: 12, marginTop: 4, textAlign: 'center' },
  goalStatus: { color: '#89616F', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 16 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: '#F0D8E2', overflow: 'hidden', marginBottom: 22 },
  progressFill: { height: '100%', backgroundColor: '#721332', borderRadius: 3 },
  energyCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 10,
    borderColor: '#F0D8E2',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 24,
  },
  energyNumber: {
    color: '#721332',
    fontSize: 48,
    fontWeight: '700',
  },
  muted: {
    color: '#89616F',
    fontSize: 14,
  },
  macros: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  macro: {
    flex: 1,
    alignItems: 'center',
  },
  macroValue: {
    color: '#51172C',
    fontSize: 19,
    fontWeight: '600',
    marginTop: 6,
  },
  emptyText: {
    color: '#89616F',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 24,
    marginBottom: 16,
  },
  retryButton: {
    padding: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  retryText: {
    color: '#721332',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: '#721332',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    marginBottom: 16,
  },
  cardTitle: {
    color: '#51172C',
    fontSize: 19,
    fontWeight: '600',
  },
  cardDescription: {
    color: '#89616F',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrow: {
    color: '#721332',
    fontSize: 28,
  },
  link: {
    color: '#721332',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 16,
  },
  footer: {
    color: '#89616F',
    fontSize: 10,
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 12,
  },
  waterTotal: {
    color: '#721332',
    fontSize: 36,
    fontWeight: '700',
    marginTop: 16,
  },
  waterButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 20,
  },
  waterButton: {
    flexGrow: 1,
    minWidth: 100,
    alignItems: 'center',
    backgroundColor: '#721332',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  undoButton: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.45,
  },
  waterError: {
    color: '#A12036',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
  },
});
