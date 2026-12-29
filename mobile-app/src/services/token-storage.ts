import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'nutriscan.auth.token.v1';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

// В браузере токен живёт только в памяти текущей страницы.
let browserToken: string | null = null;

export async function saveToken(token: string): Promise<void> {
  if (!TOKEN_PATTERN.test(token)) {
    throw new Error('Сервер вернул некорректный токен входа.');
  }

  if (Platform.OS === 'web') {
    browserToken = token;
    return;
  }

  await SecureStore.setItemAsync(
    TOKEN_KEY,
    token,
    STORE_OPTIONS,
  );
}

export async function readToken(): Promise<string | null> {
  const token =
    Platform.OS === 'web'
      ? browserToken
      : await SecureStore.getItemAsync(TOKEN_KEY, STORE_OPTIONS);

  if (token !== null && !TOKEN_PATTERN.test(token)) {
    await clearToken();
    return null;
  }

  return token;
}

export async function clearToken(): Promise<void> {
  if (Platform.OS === 'web') {
    browserToken = null;
    return;
  }

  await SecureStore.deleteItemAsync(TOKEN_KEY, STORE_OPTIONS);
}