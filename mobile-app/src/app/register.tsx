import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { apiRequest } from '@/services/api-client';

export default function RegisterScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const busy = submitting || status === 'loading';

  useEffect(() => {
    if (status === 'signedIn') {
      router.replace('/(tabs)/home');
    }
  }, [status, router]);

  async function handleRegister() {
    if (submittingRef.current || status === 'loading') return;

    Keyboard.dismiss();
    setError('');

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password || !confirmation) {
      setError('Заполните все поля.');
      return;
    }

    if (cleanName.length > 80) {
      setError('Имя должно содержать не больше 80 символов.');
      return;
    }

    if (
      cleanEmail.length > 320 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      setError('Проверьте адрес электронной почты.');
      return;
    }

    const passwordLength = Array.from(password).length;

    if (passwordLength < 15 || passwordLength > 128) {
      setError('Пароль должен содержать от 15 до 128 символов.');
      return;
    }

    if (password !== confirmation) {
      setError('Пароли не совпадают.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          name: cleanName,
          email: cleanEmail,
          password,
        },
      });

      setPassword('');
      setConfirmation('');

      // В параметры перехода передаём только email и признак успеха.
      router.replace({
        pathname: '/login',
        params: {
          email: cleanEmail,
          registered: '1',
        },
      });
    } catch (registrationError) {
      setError(
        registrationError instanceof Error
          ? registrationError.message
          : 'Не удалось создать аккаунт. Попробуйте ещё раз.',
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.brand}>NutriScan AI</Text>

          <View style={styles.card}>
            <Text style={styles.title}>Создать аккаунт</Text>
            <Text style={styles.description}>
              Укажите имя, электронную почту и придумайте пароль.
            </Text>

            <Text style={styles.label}>Имя</Text>
            <TextInput
              accessibilityLabel="Имя"
              style={styles.input}
              placeholder="Как вас зовут?"
              placeholderTextColor="#89616F"
              value={name}
              onChangeText={(value) => { setName(value); setError(''); }}
              autoCapitalize="words"
              autoCorrect={false}
              autoComplete="name"
              textContentType="name"
              maxLength={80}
              editable={!busy}
            />

            <Text style={styles.label}>Электронная почта</Text>
            <TextInput
              accessibilityLabel="Электронная почта"
              style={styles.input}
              placeholder="name@example.com"
              placeholderTextColor="#89616F"
              value={email}
              onChangeText={(value) => { setEmail(value); setError(''); }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="username"
              maxLength={320}
              editable={!busy}
            />

            <Text style={styles.label}>Пароль</Text>
            <TextInput
              accessibilityLabel="Новый пароль"
              style={styles.input}
              placeholder="Не менее 15 символов"
              placeholderTextColor="#89616F"
              value={password}
              onChangeText={(value) => { setPassword(value); setError(''); }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              maxLength={128}
              editable={!busy}
            />

            <Text style={styles.hint}>
              От 15 до 128 символов. Можно использовать длинную фразу.
            </Text>

            <Text style={styles.label}>Повторите пароль</Text>
            <TextInput
              accessibilityLabel="Повторите новый пароль"
              style={styles.input}
              placeholder="Введите пароль ещё раз"
              placeholderTextColor="#89616F"
              value={confirmation}
              onChangeText={(value) => {
                setConfirmation(value);
                setError('');
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              maxLength={128}
              editable={!busy}
              returnKeyType="go"
              onSubmitEditing={() => { void handleRegister(); }}
            />

            <Pressable
              accessibilityRole="button"
              style={styles.passwordButton}
              onPress={() => setShowPassword((value) => !value)}
            >
              <Text style={styles.link}>
                {showPassword ? 'Скрыть пароли' : 'Показать пароли'}
              </Text>
            </Pressable>

            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              style={[styles.primaryButton, busy && styles.disabledButton]}
              onPress={() => { void handleRegister(); }}
            >
              {busy ? <ActivityIndicator color="#FFFFFF" /> : null}
              <Text style={styles.primaryButtonText}>
                {submitting
                  ? 'Создаём аккаунт…'
                  : status === 'loading'
                    ? 'Проверяем сессию…'
                    : 'Зарегистрироваться'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={styles.secondaryButton}
              onPress={() => router.replace('/login')}
            >
              <Text style={styles.link}>Уже есть аккаунт? Войти</Text>
            </Pressable>
          </View>

          <Text style={styles.note}>
            После регистрации войдите с новым аккаунтом.
            Пароль на устройстве не сохраняется.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4F7' },
  keyboard: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 24,
  },
  brand: {
    color: '#721332', fontSize: 30, fontWeight: '700',
    textAlign: 'center', marginBottom: 32,
  },
  card: { backgroundColor: '#FFFFFF', borderRadius: 28, padding: 24 },
  title: { color: '#51172C', fontSize: 27, fontWeight: '700' },
  description: {
    color: '#89616F', fontSize: 16, lineHeight: 24,
    marginTop: 12, marginBottom: 8,
  },
  label: {
    color: '#51172C', fontSize: 15, fontWeight: '600',
    marginTop: 20, marginBottom: 10,
  },
  input: {
    backgroundColor: '#FFF4F7', borderWidth: 1,
    borderColor: '#E6CAD5', borderRadius: 16,
    padding: 16, fontSize: 16, color: '#51172C',
  },
  passwordButton: {
    alignSelf: 'flex-end', paddingVertical: 14, paddingLeft: 12,
  },
  link: {
    color: '#721332', fontSize: 15, fontWeight: '600',
    textAlign: 'center',
  },
  error: {
    color: '#A12036', fontSize: 14, lineHeight: 21, marginBottom: 12,
  },
  success: {
    color: '#286342', fontSize: 15, lineHeight: 23, marginTop: 16,
  },
  hint: {
    color: '#89616F', fontSize: 13, lineHeight: 20, marginTop: 10,
  },
  retryButton: { paddingVertical: 14, marginBottom: 8 },
  primaryButton: {
    backgroundColor: '#721332', paddingVertical: 17,
    paddingHorizontal: 16, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: 10, marginTop: 8,
  },
  disabledButton: { opacity: 0.6 },
  primaryButtonText: {
    color: '#FFFFFF', fontSize: 16, fontWeight: '600',
    textAlign: 'center', flexShrink: 1,
  },
  secondaryButton: { paddingVertical: 18, alignItems: 'center' },
  note: {
    color: '#89616F', fontSize: 13, lineHeight: 20,
    textAlign: 'center', marginTop: 24,
  },
});
