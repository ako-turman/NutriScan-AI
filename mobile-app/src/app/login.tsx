import { useLocalSearchParams, useRouter } from 'expo-router';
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

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string;
    registered?: string;
  }>();

  const { status, sessionError, restoreSession, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const busy = submitting || status === 'loading';
  const displayedError = error || sessionError;

  useEffect(() => {
    if (typeof params.email === 'string') {
      setEmail(params.email.slice(0, 320));
    }
  }, [params.email]);

  useEffect(() => {
    if (status === 'signedIn') {
      router.replace('/(tabs)/home');
    }
  }, [status, router]);

  async function handleLogin() {
    if (submittingRef.current || status === 'loading') return;

    Keyboard.dismiss();
    setError('');

    if (!email.trim() || password.length === 0) {
      setError('Введите электронную почту и пароль.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Проверьте адрес электронной почты.');
      return;
    }

    if (email.trim().length > 320 || password.length > 128) {
      setError('Проверьте длину электронной почты и пароля.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      await signIn(email, password);
      setPassword('');
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : 'Не удалось войти. Попробуйте ещё раз.',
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
            <Text style={styles.title}>Добро пожаловать</Text>
            <Text style={styles.description}>
              Войдите в свой аккаунт, чтобы продолжить.
            </Text>

            {params.registered === '1' ? (
              <Text accessibilityRole="alert" style={styles.success}>
                Аккаунт создан. Теперь войдите с указанным паролем.
              </Text>
            ) : null}

            <Text style={styles.label}>Электронная почта</Text>
            <TextInput
              accessibilityLabel="Электронная почта"
              style={styles.input}
              placeholder="name@example.com"
              placeholderTextColor="#89616F"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError('');
              }}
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
              accessibilityLabel="Пароль"
              style={styles.input}
              placeholder="Введите пароль"
              placeholderTextColor="#89616F"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setError('');
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              maxLength={128}
              editable={!busy}
              returnKeyType="go"
              onSubmitEditing={() => { void handleLogin(); }}
            />

            <Pressable
              accessibilityRole="button"
              onPress={() => setShowPassword((value) => !value)}
              style={styles.passwordButton}
            >
              <Text style={styles.link}>
                {showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              </Text>
            </Pressable>

            {displayedError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {displayedError}
              </Text>
            ) : null}

            {status === 'unavailable' ? (
              <Pressable
                accessibilityRole="button"
                style={styles.retryButton}
                onPress={() => { void restoreSession(); }}
              >
                <Text style={styles.link}>Повторить проверку сессии</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              style={[styles.primaryButton, busy && styles.disabledButton]}
              onPress={() => { void handleLogin(); }}
            >
              {busy ? <ActivityIndicator color="#FFFFFF" /> : null}
              <Text style={styles.primaryButtonText}>
                {submitting
                  ? 'Входим…'
                  : status === 'loading'
                    ? 'Проверяем сессию…'
                    : 'Войти'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={styles.secondaryButton}
              onPress={() => router.push('/register')}
            >
              <Text style={styles.link}>Создать аккаунт</Text>
            </Pressable>
          </View>

          <Text style={styles.note}>
            Пароль в приложении не сохраняется.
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
