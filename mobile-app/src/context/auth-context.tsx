import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { ApiError, apiRequest } from '@/services/api-client';
import {
  clearToken,
  readToken,
  saveToken,
} from '@/services/token-storage';

type AuthStatus =
  | 'loading'
  | 'signedOut'
  | 'signedIn'
  | 'unavailable';

type AuthUser = {
  id: string;
  email: string;
  name: string;
  created_at: string;
};

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  sessionError: string;
  restoreSession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

async function fetchUser(token: string): Promise<AuthUser> {
  const data = await apiRequest('/auth/me', { token });

  if (
    !isObject(data) ||
    typeof data.id !== 'string' ||
    typeof data.email !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.created_at !== 'string'
  ) {
    throw new ApiError('Сервер вернул некорректные данные аккаунта.');
  }

  return {
    id: data.id,
    email: data.email,
    name: data.name,
    created_at: data.created_at,
  };
}

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionError, setSessionError] = useState('');

  const tokenRef = useRef<string | null>(null);
  const operationRunning = useRef(false);

  const restoreSession = useCallback(async () => {
    if (operationRunning.current) return;

    operationRunning.current = true;
    setStatus('loading');
    setSessionError('');

    try {
      const token = await readToken();
      tokenRef.current = token;

      if (!token) {
        setUser(null);
        setStatus('signedOut');
        return;
      }

      const account = await fetchUser(token);

      setUser(account);
      setStatus('signedIn');
    } catch (error) {
      setUser(null);

      if (error instanceof ApiError && error.status === 401) {
        try {
          await clearToken();
          tokenRef.current = null;
          setSessionError('Сессия завершена. Войдите снова.');
          setStatus('signedOut');
        } catch {
          setSessionError(
            'Не удалось очистить сохранённую сессию. Повторите попытку.',
          );
          setStatus('unavailable');
        }
      } else {
        // При проблемах с сетью токен не удаляем.
        setSessionError(
          error instanceof ApiError
            ? error.message
            : 'Не удалось прочитать сохранённую сессию. Повторите попытку.',
        );
        setStatus('unavailable');
      }
    } finally {
      operationRunning.current = false;
    }
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (operationRunning.current) {
        throw new Error('Дождитесь завершения текущей операции.');
      }

      operationRunning.current = true;
      let issuedToken: string | null = null;

      try {
        const data = await apiRequest('/auth/login', {
          method: 'POST',
          body: {
            email: email.trim().toLowerCase(),
            password,
          },
        });

        if (
          !isObject(data) ||
          typeof data.access_token !== 'string' ||
          !/^[A-Za-z0-9_-]{43}$/.test(data.access_token) ||
          data.token_type !== 'bearer'
        ) {
          throw new ApiError('Сервер вернул некорректный токен входа.');
        }

        issuedToken = data.access_token;

        const account = await fetchUser(issuedToken);

        await saveToken(issuedToken);

        tokenRef.current = issuedToken;
        setUser(account);
        setSessionError('');
        setStatus('signedIn');
      } catch (error) {
        // Если вход не удалось завершить, отзываем выданный токен.
        if (issuedToken) {
          void apiRequest('/auth/logout', {
            method: 'POST',
            token: issuedToken,
          }).catch(() => undefined);
        }

        if (error instanceof ApiError) {
          throw error;
        }

        throw new Error(
          'Не удалось сохранить сессию на устройстве. Повторите вход.',
        );
      } finally {
        operationRunning.current = false;
      }
    },
    [],
  );

  const signOut = useCallback(async (): Promise<boolean> => {
    if (operationRunning.current) {
      throw new Error('Дождитесь завершения текущей операции.');
    }

    operationRunning.current = true;

    try {
      const token = tokenRef.current;

      // Сначала завершаем вход на этом устройстве.
      await clearToken();
      tokenRef.current = null;
      setUser(null);
      setSessionError('');
      setStatus('signedOut');

      if (!token) return true;

      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          token,
        });

        return true;
      } catch (error) {
        // При 401 сессия уже недействительна.
        return error instanceof ApiError && error.status === 401;
      }
    } finally {
      operationRunning.current = false;
    }
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState) => {
        if (nextState === 'active') {
          void restoreSession();
        }
      },
    );

    return () => subscription.remove();
  }, [restoreSession]);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        sessionError,
        restoreSession,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider.');
  }

  return context;
}