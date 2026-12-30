export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  token?: string;
};

export class ApiError extends Error {
  readonly status: number | null;
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    status: number | null = null,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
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
      const fieldErrors: Record<string, string> = Object.create(null);

      if (isObject(data)) {
        if (typeof data.detail === 'string') {
          message = data.detail;
        }

        if (Array.isArray(data.errors)) {
          for (const item of data.errors) {
            if (
              isObject(item) &&
              typeof item.field === 'string' &&
              typeof item.message === 'string'
            ) {
              const field = item.field.startsWith('body.')
                ? item.field.slice(5)
                : item.field;

              fieldErrors[field] = item.message;
            }
          }
        }

        if (response.status === 422) {
          const firstMessage = Object.values(fieldErrors)[0];

          if (firstMessage) {
            message = firstMessage;
          }
        }
      }

      throw new ApiError(message, response.status, fieldErrors);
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
