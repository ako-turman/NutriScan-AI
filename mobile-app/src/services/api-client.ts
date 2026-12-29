type RequestOptions = {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string;
};

export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(
  path: string,
  options: RequestOptions = {},
): Promise<unknown> {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL
    ?.trim()
    .replace(/\/+$/, '');

  if (!baseUrl) {
    throw new ApiError(
      'Не настроен адрес сервера. Проверьте EXPO_PUBLIC_API_URL.',
    );
  }

  if (
    !baseUrl.startsWith('https://') &&
    !(__DEV__ && baseUrl.startsWith('http://'))
  ) {
    throw new ApiError('Для этого запуска требуется адрес сервера с HTTPS.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const controller = new AbortController();
  let timedOut = false;

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 12000);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
      signal: controller.signal,
    });

    const text = await response.text();
    let data: unknown = null;

    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        if (response.ok) {
          throw new ApiError('Сервер вернул некорректный ответ.');
        }
      }
    }

    if (!response.ok) {
      let message = 'Не удалось выполнить запрос. Попробуйте позже.';

      if (data !== null && typeof data === 'object') {
        const detail = (data as Record<string, unknown>).detail;

        if (typeof detail === 'string') {
          message = detail;
        }
      }

      throw new ApiError(message, response.status);
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (timedOut) {
      throw new ApiError(
        'Сервер не ответил вовремя. Попробуйте ещё раз.',
      );
    }

    throw new ApiError(
      'Не удалось связаться с сервером. Проверьте сеть и повторите попытку.',
    );
  } finally {
    clearTimeout(timeout);
  }
}