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

// Локальные параметры сохраняются отдельно для каждого аккаунта.
const STORAGE_KEY_PREFIX = 'nutriscan-profile-v2';

// Возможные значения цели питания.
type Goal = 'lose' | 'maintain' | 'gain';

// Описание данных профиля.
type Profile = {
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

// Проверяем структуру данных, прочитанных из хранилища.
function isProfile(value: unknown): value is Profile {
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

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const storageKey = user
    ? `${STORAGE_KEY_PREFIX}:${user.id}`
    : null;

  // Данные формы.
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<Goal>('maintain');
  const [allergies, setAllergies] = useState('');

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
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setLoadError('');
      setAge('');
      setWeight('');
      setGoal('maintain');
      setAllergies('');
      setError('');
      setSuccess('');

      if (!storageKey) {
        setLoading(false);
        return;
      }

      try {
        const raw = await AsyncStorage.getItem(storageKey);

        if (raw !== null) {
          const saved: unknown = JSON.parse(raw);

          if (!isProfile(saved)) {
            throw new Error('Некорректные данные профиля');
          }

          if (active) {
            setAge(saved.age);
            setWeight(saved.weight);
            setGoal(saved.goal);
            setAllergies(saved.allergies);
          }
        }
      } catch {
        if (active) {
          setLoadError('Не удалось загрузить профиль. Попробуйте ещё раз.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [attempt, storageKey]);

  function clearMessages() {
    setError('');
    setSuccess('');
  }

  async function saveProfile() {
    if (
      savingRef.current ||
      leavingRef.current ||
      loading ||
      loadError ||
      !storageKey
    ) return;

    Keyboard.dismiss();
    clearMessages();

    const cleanAge = age.trim();
    const cleanWeight = weight.trim().replace(',', '.');

    if (
      cleanAge !== '' &&
      (!/^\d+$/.test(cleanAge) ||
        Number(cleanAge) < 1 ||
        Number(cleanAge) > 120)
    ) {
      setError('Укажите возраст целым числом от 1 до 120.');
      return;
    }

    if (
      cleanWeight !== '' &&
      (!/^\d+(\.\d+)?$/.test(cleanWeight) ||
        !Number.isFinite(Number(cleanWeight)) ||
        Number(cleanWeight) <= 0 ||
        Number(cleanWeight) > 500)
    ) {
      setError('Укажите вес больше 0 и не больше 500 кг.');
      return;
    }

    const profile: Profile = {
      age: cleanAge,
      weight: cleanWeight,
      goal,
      allergies: allergies.trim(),
    };

    savingRef.current = true;
    setSaving(true);

    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(profile));

      setAge(profile.age);
      setWeight(profile.weight);
      setAllergies(profile.allergies);

      setSuccess('Параметры сохранены на этом устройстве для вашего аккаунта.');
    } catch {
      setError('Не удалось сохранить профиль. Попробуйте ещё раз.');
    } finally {
      savingRef.current = false;
      setSaving(false);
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
            Данные аккаунта, цель питания и пищевые ограничения.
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

            <Text style={styles.hint}>
              Имя и почта получены с сервера. Изменение данных аккаунта
              пока не подключено.
            </Text>
          </View>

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

                <Text style={styles.hint}>
                  Возраст и вес можно оставить пустыми. Эти параметры
                  пока сохраняются только на этом устройстве.
                </Text>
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

                <Text style={styles.hint}>
                  Цель сохраняется в профиле. Расчёт персональной нормы калорий
                  пока не подключён.
                </Text>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Аллергии и ограничения</Text>

                <Text style={styles.hint}>
                  Укажите через запятую или оставьте поле пустым.
                </Text>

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
                  Пока это заметка в профиле. Автоматическая проверка состава
                  продуктов ещё не подключена.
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
                  {saving ? 'Сохранение…' : 'Сохранить параметры'}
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