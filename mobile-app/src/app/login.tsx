import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import {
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

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleLogin() {
    Keyboard.dismiss();

    if (!email.trim() || !password.trim()) {
      setError('Введите электронную почту и пароль.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Проверьте адрес электронной почты.');
      return;
    }

    setError('');
    router.replace('/(tabs)/home');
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
        >
          <Text style={styles.brand}>NutriScan AI</Text>

          <View style={styles.card}>
            <Text style={styles.title}>Добро пожаловать</Text>

            <Text style={styles.description}>
              Войдите, чтобы перейти к своему плану питания.
            </Text>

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
              returnKeyType="go"
              onSubmitEditing={handleLogin}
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

            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={handleLogin}
            >
              <Text style={styles.primaryButtonText}>Войти в деморежим</Text>
            </Pressable>

            <Link href="/(tabs)/home" replace asChild>
              <Pressable accessibilityRole="link" style={styles.guestButton}>
                <Text style={styles.link}>Продолжить без входа</Text>
              </Pressable>
            </Link>
          </View>

          <Text style={styles.note}>
            Демонстрационный вход: аккаунт не создаётся. Почта и пароль не
            отправляются и не сохраняются. Используйте вымышленные данные.
          </Text>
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
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 24,
  },
  brand: {
    color: '#721332',
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
  },
  title: {
    color: '#51172C',
    fontSize: 27,
    fontWeight: '700',
  },
  description: {
    color: '#89616F',
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
    marginBottom: 8,
  },
  label: {
    color: '#51172C',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#FFF4F7',
    borderWidth: 1,
    borderColor: '#E6CAD5',
    borderRadius: 16,
    padding: 16,
    fontSize: 16,
    color: '#51172C',
  },
  passwordButton: {
    alignSelf: 'flex-end',
    paddingVertical: 14,
    paddingLeft: 12,
  },
  link: {
    color: '#721332',
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    color: '#A12036',
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 12,
  },
  primaryButton: {
    backgroundColor: '#721332',
    paddingVertical: 17,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  guestButton: {
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 4,
  },
  note: {
    color: '#89616F',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 24,
  },
});
