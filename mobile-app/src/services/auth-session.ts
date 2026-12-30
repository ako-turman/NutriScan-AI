import { ApiError, apiRequest, type RequestOptions } from '@/services/api-client';
import { clearToken, readToken, saveToken } from '@/services/token-storage';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'unavailable';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  created_at: string;
};

export type AuthSnapshot = {
  status: AuthStatus;
  user: AuthUser | null;
  sessionError: string;
};

export type AuthRequestOptions = Omit<RequestOptions, 'token'>;

export class SessionChangedError extends Error {
  constructor() {
    super('Сессия изменилась. Повторите операцию.');
    this.name = 'SessionChangedError';
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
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

export class AuthSessionManager {
  private token: string | null = null;
  private generation = 0;
  private queue: Promise<void> = Promise.resolve();
  private pendingRestore: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private snapshot: AuthSnapshot = {
    status: 'loading',
    user: null,
    sessionError: '',
  };

  getSnapshot = (): AuthSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(snapshot: AuthSnapshot): void {
    this.snapshot = snapshot;
    this.listeners.forEach((listener) => listener());
  }

  // Все изменения сохранённого токена выполняются последовательно.
  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const work = this.queue.then(operation);
    this.queue = work.then(() => undefined, () => undefined);
    return work;
  }

  private async expireSession(expectedToken: string): Promise<void> {
    // Ответ от прежнего входа не должен завершить новую сессию.
    if (this.token !== expectedToken) return;

    this.generation += 1;
    this.token = null;
    this.publish({ status: 'loading', user: null, sessionError: '' });

    try {
      await clearToken();
      this.publish({
        status: 'signedOut',
        user: null,
        sessionError: 'Сессия завершена. Войдите снова.',
      });
    } catch {
      this.publish({
        status: 'unavailable',
        user: null,
        sessionError: 'Не удалось очистить сохранённую сессию. Повторите попытку.',
      });
    }
  }

  restoreSession = (): Promise<void> => {
    if (this.pendingRestore) return this.pendingRestore;

    const work = this.enqueue(async () => {
      this.generation += 1;
      this.publish({ status: 'loading', user: null, sessionError: '' });

      try {
        const token = await readToken();
        this.token = token;

        if (!token) {
          this.publish({ status: 'signedOut', user: null, sessionError: '' });
          return;
        }

        const user = await fetchUser(token);
        this.publish({ status: 'signedIn', user, sessionError: '' });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401 && this.token) {
          await this.expireSession(this.token);
        } else {
          this.publish({
            status: 'unavailable',
            user: null,
            sessionError: error instanceof ApiError
              ? error.message
              : 'Не удалось прочитать сохранённую сессию. Повторите попытку.',
          });
        }
      }
    });

    this.pendingRestore = work;
    void work.then(
      () => { if (this.pendingRestore === work) this.pendingRestore = null; },
      () => { if (this.pendingRestore === work) this.pendingRestore = null; },
    );
    return work;
  };

  signIn = (email: string, password: string): Promise<void> =>
    this.enqueue(async () => {
      if (this.snapshot.status === 'signedIn') {
        throw new Error('Сначала выйдите из текущего аккаунта.');
      }

      const previous = this.snapshot;
      this.generation += 1;
      this.publish({ status: 'loading', user: null, sessionError: '' });
      let issuedToken: string | null = null;

      try {
        const data = await apiRequest('/auth/login', {
          method: 'POST',
          body: { email: email.trim().toLowerCase(), password },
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
        const user = await fetchUser(issuedToken);
        await saveToken(issuedToken);
        this.token = issuedToken;
        this.publish({ status: 'signedIn', user, sessionError: '' });
      } catch (error) {
        if (issuedToken) {
          void apiRequest('/auth/logout', {
            method: 'POST', token: issuedToken,
          }).catch(() => undefined);
        }

        this.publish({
          status: previous.status === 'unavailable' ? 'unavailable' : 'signedOut',
          user: null,
          sessionError: previous.sessionError,
        });

        if (error instanceof ApiError) throw error;
        throw new Error('Не удалось сохранить сессию на устройстве. Повторите вход.');
      }
    });

  signOut = async (): Promise<boolean> => {
    const token = await this.enqueue(async () => {
      this.generation += 1;

      try {
        await clearToken();
      } catch {
        throw new Error('Не удалось удалить сессию с устройства. Повторите попытку.');
      }

      const previousToken = this.token;
      this.token = null;
      this.publish({ status: 'signedOut', user: null, sessionError: '' });
      return previousToken;
    });

    if (!token) return true;

    try {
      await apiRequest('/auth/logout', { method: 'POST', token });
      return true;
    } catch (error) {
      return error instanceof ApiError && error.status === 401;
    }
  };

  request = async (
    path: string,
    options: AuthRequestOptions = {},
  ): Promise<unknown> => {
    const token = this.token;
    const generation = this.generation;

    if (!token || this.snapshot.status !== 'signedIn') {
      throw new SessionChangedError();
    }

    try {
      const result = await apiRequest(path, { ...options, token });

      if (
        this.token !== token ||
        this.generation !== generation ||
        this.snapshot.status !== 'signedIn'
      ) {
        throw new SessionChangedError();
      }

      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await this.enqueue(() => this.expireSession(token));
      } else if (this.token !== token || this.generation !== generation) {
        throw new SessionChangedError();
      }

      throw error;
    }
  };
}
