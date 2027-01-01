import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import {
  loadProfileFromApi,
  saveProfileToApi,
  type ProfileValues,
} from '@/services/profile-api';

// Старое локальное хранилище читается только для переноса черновика.
const STORAGE_KEY_PREFIX = 'nutriscan-profile-v2';

// Возможные значения цели питания.
type Goal = ProfileValues['goal'];
type ActivityLevel = ProfileValues['activity_level'];
type Sex = ProfileValues['sex'];

// Описание данных профиля.
type LocalProfile = {
  age: string;
  weight: string;
  goal: Goal;
  allergies: string;
};

const goals: { value: Goal; label: string }[] = [
  { value: 'lose', label: 'Снижение веса' },
  { value: 'maintain', label: 'Поддержание веса' },
  { value: 'gain', label: 'Набор веса' },
];

const sexes: { value: Sex; label: string }[] = [
  { value: null, label: 'Не указывать' },
  { value: 'female', label: 'Женский' },
  { value: 'male', label: 'Мужской' },
];

// Проверяем структуру данных, прочитанных из хранилища.
function isLocalProfile(value: unknown): value is LocalProfile {
  if (!value || typeof value !== 'object') return false;

  const profile = value as Record<string, unknown>;

  return (
    typeof profile.age === 'string' &&
    typeof profile.weight === 'string' &&
    typeof profile.allergies === 'string' &&
    (profile.goal === 'lose' ||
      profile.goal === 'maintain' ||
      profile.goal === 'gain')
  );
}

const activityLevels: {
  value: ActivityLevel;
  label: string;
  hint: string;
}[] = [
  { value: null, label: 'Не указана', hint: 'Можно выбрать позже.' },
  {
    value: 'inactive',
    label: 'Минимальная',
    hint: 'Обычные бытовые дела и немного ходьбы. Работа преимущественно сидячая, дополнительной нагрузки почти нет.',
  },
  {
    value: 'low_active',
    label: 'Невысокая',
    hint: 'Помимо обычных дел, примерно 60–80 минут быстрой ходьбы в день или сопоставимая нагрузка.',
  },
  {
    value: 'active',
    label: 'Высокая',
    hint: 'Много движения на работе или сочетание ходьбы с продолжительными тренировками почти ежедневно.',
  },
  {
    value: 'very_active',
    label: 'Очень высокая',
    hint: 'Тяжёлая физическая работа или большой объём интенсивных тренировок почти каждый день.',
  },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut, request } = useAuth();
  const userId = user?.id ?? null;
  const storageKey = user
    ? `${STORAGE_KEY_PREFIX}:${user.id}`
    : null;

  // Данные формы.
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [sex, setSex] = useState<Sex>(null);
  const [goal, setGoal] = useState<Goal>('maintain');
  const [allergies, setAllergies] = useState('');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(null);
  const [profileNotice, setProfileNotice] = useState('');
  const screenActive = useRef(true);

  // Состояния загрузки, сохранения и сообщений.
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const leavingRef = useRef(false);

  // Защита от повторного сохранения быстрыми нажатиями.
  const savingRef = useRef(false);

  useEffect(() => {
    screenActive.current = true;
    return () => { screenActive.current = false; };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setLoadError('');
      setAge('');
      setWeight('');
      setHeight('');
      setSex(null);
      setGoal('maintain');
      setActivityLevel(null);
      setAllergies('');
      setProfileNotice('');
      setError('');
      setSuccess('');

      if (!userId || !storageKey) {
        setLoading(false);
        return;
      }

      try {
        const profile = await loadProfileFromApi(request, userId);
        if (!active) return;

        if (profile !== null) {
          setAge(profile.age === null ? '' : String(profile.age));
          setWeight(profile.weight_kg === null ? '' : String(profile.weight_kg));
          setHeight(profile.height_cm === null ? '' : String(profile.height_cm));
          setSex(profile.sex);
          setGoal(profile.goal);
          setActivityLevel(profile.activity_level);
          setAllergies(profile.allergies);
          return;
        }

        // На сервере профиля ещё нет. Старые данные этого аккаунта
        // можно показать как черновик, без автоматической отправки.
        try {
          const raw = await AsyncStorage.getItem(storageKey);
          if (!active) return;

          if (raw !== null) {
            const local: unknown = JSON.parse(raw);
            if (!isLocalProfile(local)) throw new Error('Invalid local draft');

            setAge(local.age);
            setWeight(local.weight);
            setGoal(local.goal);
            setAllergies(local.allergies);
            setProfileNotice(
              'Загружен прежний профиль с этого устройства. Нажмите «Сохранить профиль», чтобы сохранить его на сервере.',
            );
          } else {
            setProfileNotice('Заполните параметры и сохраните профиль.');
          }
        } catch {
          if (active) {
            setProfileNotice(
              'Не удалось прочитать прежний локальный профиль. Параметры можно заполнить заново.',
            );
          }
        }
      } catch (loadFailure) {
        if (active) {
          setLoadError(
            loadFailure instanceof Error
              ? loadFailure.message
              : 'Не удалось загрузить профиль. Попробуйте ещё раз.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [attempt, storageKey, userId, request]);

  function clearMessages() {
    setError('');
    setSuccess('');
  }

  async function saveProfile() {
    if (
      savingRef.current || leavingRef.current || loading ||
      loadError || !userId || !screenActive.current
    ) return;

    Keyboard.dismiss();
    clearMessages();

    const cleanAge = age.trim();
    const cleanWeight = weight.trim().replace(',', '.');
    const cleanHeight = height.trim().replace(',', '.');
    const cleanAllergies = allergies.trim();

    if (
      cleanAge !== '' &&
      (!/^\d+$/.test(cleanAge) || Number(cleanAge) < 1 || Number(cleanAge) > 120)
    ) {
      setError('Укажите возраст целым числом от 1 до 120 лет.');
      return;
    }

    if (
      cleanWeight !== '' &&
      (!/^\d+(\.\d+)?$/.test(cleanWeight) ||
        !Number.isFinite(Number(cleanWeight)) ||
        Number(cleanWeight) <= 0 || Number(cleanWeight) > 500)
    ) {
      setError('Укажите вес больше 0 и не больше 500 кг.');
      return;
    }

    if (Array.from(cleanAllergies).length > 500) {
      setError('Ограничения питания: не больше 500 символов.');
      return;
    }

    if (
      cleanHeight !== '' &&
      (!/^\d+(\.\d+)?$/.test(cleanHeight) ||
        !Number.isFinite(Number(cleanHeight)) ||
        Number(cleanHeight) < 50 || Number(cleanHeight) > 300)
    ) {
      setError('Укажите рост числом от 50 до 300 см.');
      return;
    }

    const values: ProfileValues = {
      age: cleanAge === '' ? null : Number(cleanAge),
      weight_kg: cleanWeight === '' ? null : Number(cleanWeight),
      height_cm: cleanHeight === '' ? null : Number(cleanHeight),
      sex,
      goal,
      activity_level: activityLevel,
      allergies: cleanAllergies,
    };

    savingRef.current = true;
    setSaving(true);

    try {
      const saved = await saveProfileToApi(request, userId, values);
      if (!screenActive.current) return;

      setAge(saved.age === null ? '' : String(saved.age));
      setWeight(saved.weight_kg === null ? '' : String(saved.weight_kg));
      setHeight(saved.height_cm === null ? '' : String(saved.height_cm));
      setSex(saved.sex);
      setGoal(saved.goal);
      setActivityLevel(saved.activity_level);
      setAllergies(saved.allergies);
      setProfileNotice('');
      setSuccess('Профиль сохранён на сервере.');
    } catch (saveFailure) {
      if (screenActive.current) {
        setError(
          saveFailure instanceof Error
            ? saveFailure.message
            : 'Не удалось сохранить профиль. Попробуйте ещё раз.',
        );
      }
    } finally {
      savingRef.current = false;
      if (screenActive.current) setSaving(false);
    }
  }

  async function handleSignOut() {
    if (leavingRef.current || savingRef.current) return;

    Keyboard.dismiss();
    leavingRef.current = true;
    setLeaving(true);
    setLogoutError('');

    try {
      const serverConfirmed = await signOut();

      // SessionGate сам откроет экран входа после удаления токена.
      if (!serverConfirmed) {
        Alert.alert(
          'Выход на устройстве выполнен',
          'Не удалось подтвердить выход на сервере. Его сессия останется действующей до истечения срока или отзыва на сервере.',
        );
      }
    } catch {
      setLogoutError(
        'Не удалось завершить выход. Повторите попытку.',
      );
    } finally {
      leavingRef.current = false;
      setLeaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.title}>Мой профиль</Text>

          <Text style={styles.description}>
            Данные аккаунта, цель, активность и пищевые ограничения.
          </Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Аккаунт</Text>

            <Text style={styles.label}>Имя</Text>
            <Text selectable style={styles.accountValue}>
              {user?.name ?? ''}
            </Text>

            <Text style={styles.label}>Электронная почта</Text>
            <Text selectable style={styles.accountValue}>
              {user?.email ?? ''}
            </Text>

          </View>

          {profileNotice && !loading && !loadError ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{profileNotice}</Text>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator color="#721332" />
              <Text style={styles.description}>Загрузка профиля…</Text>
            </View>
          ) : loadError ? (
            <View style={styles.section}>
              <Text accessibilityRole="alert" style={styles.error}>
                {loadError}
              </Text>

              <Pressable
                accessibilityRole="button"
                style={styles.primaryButton}
                onPress={() => setAttempt((value) => value + 1)}
              >
                <Text style={styles.primaryButtonText}>Повторить загрузку</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Параметры питания</Text>

                <Text style={styles.label}>Возраст, лет</Text>
                <TextInput
                  accessibilityLabel="Возраст в годах"
                  style={styles.input}
                  placeholder="Например, 20"
                  placeholderTextColor="#89616F"
                  value={age}
                  onChangeText={(value) => {
                    setAge(value);
                    clearMessages();
                  }}
                  editable={!saving && !leaving}
                  keyboardType="number-pad"
                  maxLength={3}
                />

                <Text style={styles.label}>Вес, кг</Text>
                <TextInput
                  accessibilityLabel="Вес в килограммах"
                  style={styles.input}
                  placeholder="Например, 60,5"
                  placeholderTextColor="#89616F"
                  value={weight}
                  onChangeText={(value) => {
                    setWeight(value);
                    clearMessages();
                  }}
                  editable={!saving && !leaving}
                  keyboardType="decimal-pad"
                  maxLength={7}
                />

                <Text style={styles.label}>Рост, см</Text>
                <TextInput
                  accessibilityLabel="Рост в сантиметрах"
                  style={styles.input}
                  placeholder="Например, 165"
                  placeholderTextColor="#89616F"
                  value={height}
                  onChangeText={(value) => {
                    setHeight(value);
                    clearMessages();
                  }}
                  editable={!saving && !leaving}
                  keyboardType="decimal-pad"
                  maxLength={7}
                />

              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Пол для расчёта</Text>

                <Text style={styles.hint}>
                  Для оценки энергозатрат. Если не указывать, автоматический
                  расчёт будет недоступен.
                </Text>

                {sexes.map((item) => {
                  const selected = sex === item.value;

                  return (
                    <Pressable
                      key={item.value ?? 'unspecified'}
                      accessibilityRole="radio"
                      accessibilityLabel={`Пол для расчёта: ${item.label}`}
                      accessibilityState={{ checked: selected, disabled: saving || leaving }}
                      disabled={saving || leaving}
                      style={[styles.goalButton, selected && styles.goalSelected]}
                      onPress={() => {
                        setSex(item.value);
                        clearMessages();
                      }}
                    >
                      <Text style={[styles.goalText, selected && styles.goalTextSelected]}>
                        {item.label}
                      </Text>
                      <Text style={[styles.goalMark, selected && styles.goalTextSelected]}>
                        {selected ? '●' : '○'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Цель питания</Text>

                {goals.map((item) => {
                  const selected = goal === item.value;

                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="radio"
                      accessibilityState={{
                        checked: selected,
                        disabled: saving || leaving,
                      }}
                      disabled={saving || leaving}
                      style={[
                        styles.goalButton,
                        selected && styles.goalSelected,
                      ]}
                      onPress={() => {
                        setGoal(item.value);
                        clearMessages();
                      }}
                    >
                      <Text
                        style={[
                          styles.goalText,
                          selected && styles.goalTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>

                      <Text
                        style={[
                          styles.goalMark,
                          selected && styles.goalTextSelected,
                        ]}
                      >
                        {selected ? '●' : '○'}
                      </Text>
                    </Pressable>
                  );
                })}

              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Уровень активности</Text>

                <Text style={styles.hint}>
                  Оценивайте обычную неделю: учитывайте работу, дорогу, бытовые
                  дела и тренировки. Описания приблизительные; выбранный уровень
                  можно изменить.
                </Text>

                {activityLevels.map((item) => {
                  const selected = activityLevel === item.value;

                  return (
                    <Pressable
                      key={item.value ?? 'unspecified'}
                      accessibilityRole="radio"
                      accessibilityLabel={`${item.label}. ${item.hint}`}
                      accessibilityState={{ checked: selected, disabled: saving || leaving }}
                      disabled={saving || leaving}
                      style={[styles.goalButton, selected && styles.goalSelected]}
                      onPress={() => {
                        setActivityLevel(item.value);
                        clearMessages();
                      }}
                    >
                      <View style={styles.activityContent}>
                        <Text style={[styles.activityTitle, selected && styles.goalTextSelected]}>
                          {item.label}
                        </Text>
                        <Text style={[styles.activityHint, selected && styles.goalTextSelected]}>
                          {item.hint}
                        </Text>
                      </View>
                      <Text style={[styles.goalMark, selected && styles.goalTextSelected]}>
                        {selected ? '●' : '○'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Аллергии и ограничения</Text>

                <TextInput
                  accessibilityLabel="Аллергии и пищевые ограничения"
                  style={[styles.input, styles.multiline]}
                  placeholder="Например, арахис, молоко"
                  placeholderTextColor="#89616F"
                  value={allergies}
                  onChangeText={(value) => {
                    setAllergies(value);
                    clearMessages();
                  }}
                  editable={!saving && !leaving}
                  multiline
                  textAlignVertical="top"
                  maxLength={500}
                />

                <Text style={styles.hint}>
                  Личная заметка; состав продуктов по ней не проверяется.
                </Text>
              </View>

              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}

              {success ? (
                <Text accessibilityRole="alert" style={styles.success}>
                  {success}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: saving || leaving }}
                disabled={saving || leaving}
                style={[styles.primaryButton, (saving || leaving) && styles.disabledButton]}
                onPress={saveProfile}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? 'Сохранение…' : 'Сохранить профиль'}
                </Text>
              </Pressable>

            </>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Открыть настройки"
            style={styles.settingsCard}
            disabled={saving || leaving}
            onPress={() => router.push('/settings')}
          >
            <Text style={styles.sectionTitle}>Настройки</Text>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
          {logoutError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {logoutError}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Выйти из аккаунта"
            accessibilityState={{
              disabled: saving || leaving,
              busy: leaving,
            }}
            disabled={saving || leaving}
            style={[
              styles.logoutButton,
              (saving || leaving) && styles.disabledButton,
            ]}
            onPress={() => {
              void handleSignOut();
            }}
          >
            {leaving ? <ActivityIndicator color="#721332" /> : null}
            <Text style={styles.logoutText}>
              {leaving ? 'Выходим…' : 'Выйти из аккаунта'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF4F7',
  },
  keyboard: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 24,
    paddingBottom: 140,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#721332',
  },
  description: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
    color: '#89616F',
  },
  loading: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    marginTop: 22,
  },
  sectionTitle: {
    color: '#51172C',
    fontSize: 19,
    fontWeight: '600',
  },
  label: {
    color: '#51172C',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 9,
  },
  input: {
    backgroundColor: '#FFF4F7',
    borderWidth: 1,
    borderColor: '#E6CAD5',
    borderRadius: 14,
    padding: 14,
    color: '#51172C',
    fontSize: 16,
  },
  multiline: {
    minHeight: 100,
    marginTop: 14,
  },
  hint: {
    color: '#89616F',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
  },
  goalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E6CAD5',
    borderRadius: 14,
    padding: 15,
    marginTop: 12,
  },
  goalSelected: {
    backgroundColor: '#721332',
    borderColor: '#721332',
  },
  goalText: {
    flex: 1,
    color: '#51172C',
    fontSize: 15,
  },
  goalTextSelected: {
    color: '#FFFFFF',
  },
  goalMark: {
    color: '#89616F',
    fontSize: 20,
    marginLeft: 12,
  },
  error: {
    color: '#A12036',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 16,
  },
  success: {
    color: '#286342',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 16,
  },
  primaryButton: {
    backgroundColor: '#721332',
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    marginTop: 22,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
  settingsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    marginTop: 24,
  },
  notice: {
    marginTop: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#F4E3EA',
  },
  noticeText: {
    color: '#721332',
    fontSize: 14,
    lineHeight: 22,
  },
  activityContent: { flex: 1 },
  activityTitle: { color: '#51172C', fontSize: 15, fontWeight: '600' },
  activityHint: { color: '#89616F', fontSize: 13, lineHeight: 20, marginTop: 5 },
  accountValue: {
    color: '#51172C',
    fontSize: 17,
    lineHeight: 25,
    flexShrink: 1,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#721332',
    borderRadius: 16,
    padding: 17,
    marginTop: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  logoutText: {
    color: '#721332',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  arrow: {
    color: '#721332',
    fontSize: 28,
  },
});
