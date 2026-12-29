import { useState, type ReactNode } from 'react';
import { Redirect } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';

export default function SessionGate({
  children,
}: {
  children: ReactNode;
}) {
  const {
    status,
    sessionError,
    restoreSession,
    signOut,
  } = useAuth();

  const [leaving, setLeaving] = useState(false);
  const [actionError, setActionError] = useState('');

  async function handleSignOut() {
    if (leaving) return;

    setLeaving(true);
    setActionError('');

    try {
      const serverConfirmed = await signOut();

      if (!serverConfirmed) {
        Alert.alert(
          'Выход на устройстве выполнен',
          'Сервер недоступен. Его сессия останется действующей до истечения срока или отзыва на сервере.',
        );
      }
    } catch {
      setActionError(
        'Не удалось удалить сессию с устройства. Повторите попытку.',
      );
    } finally {
      setLeaving(false);
    }
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#721332" />
          <Text style={styles.description}>
            Проверяем сессию…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (status === 'signedOut') {
    return <Redirect href="/login" />;
  }

  if (status === 'unavailable') {
    return (
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Text style={styles.title}>
              Не удалось проверить вход
            </Text>

            <Text accessibilityRole="alert" style={styles.description}>
              {sessionError || 'Проверьте соединение и повторите попытку.'}
            </Text>

            {actionError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {actionError}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={leaving}
              style={styles.button}
              onPress={() => {
                setActionError('');
                void restoreSession();
              }}
            >
              <Text style={styles.buttonText}>
                Повторить проверку
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={leaving}
              style={styles.secondaryButton}
              onPress={() => {
                void handleSignOut();
              }}
            >
              <Text style={styles.link}>
                {leaving
                  ? 'Выходим…'
                  : 'Выйти на этом устройстве'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF4F7',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
  },
  title: {
    color: '#51172C',
    fontSize: 24,
    fontWeight: '700',
  },
  description: {
    color: '#89616F',
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
    marginBottom: 16,
  },
  error: {
    color: '#A12036',
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 16,
  },
  button: {
    backgroundColor: '#721332',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  secondaryButton: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  link: {
    color: '#721332',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
});