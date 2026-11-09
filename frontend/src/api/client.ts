export const API_BASE_URL = (() => {
  const fromEnv = import.meta.env?.VITE_API_BASE_URL;
  if (fromEnv) return fromEnv;
  // Production: same-origin (Nginx proxy /api -> Django), tranh mixed-content khi trang chay https.
  if (import.meta.env.PROD) return '';
  // Dev: Vite (5173) goi backend truc tiep (8000).
  return 'http://127.0.0.1:8000';
})();

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const extractError = (data: unknown, fallback: string): string => {
  if (!data || typeof data !== 'object') return fallback;
  const values = Object.values(data as Record<string, unknown>);
  for (const value of values) {
    if (typeof value === 'string') return value;
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  }
  return fallback;
};

export const authHeaders = (token: string | null | undefined): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  fallbackError: string;
}

export const requestJson = async <T>(
  url: string,
  { method = 'GET', body, token, fallbackError }: RequestOptions,
): Promise<T> => {
  const headers: Record<string, string> = { ...authHeaders(token) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(
        res.status,
        `Phản hồi không hợp lệ từ máy chủ (HTTP ${res.status}): ${text.slice(0, 120)}`,
      );
    }
  }

  if (!res.ok) throw new ApiError(res.status, extractError(data, fallbackError));
  return data as T;
};

export const getJson = <T>(
  url: string,
  fallbackError: string,
  token?: string | null,
): Promise<T> => requestJson<T>(url, { token, fallbackError });

export const postJson = <T>(
  url: string,
  body: unknown,
  fallbackError: string,
  token?: string | null,
): Promise<T> => requestJson<T>(url, { method: 'POST', body, token, fallbackError });

export const patchJson = <T>(
  url: string,
  body: unknown,
  fallbackError: string,
  token?: string | null,
): Promise<T> => requestJson<T>(url, { method: 'PATCH', body, token, fallbackError });

export const deleteRequest = (
  url: string,
  fallbackError: string,
  token?: string | null,
): Promise<void> => requestJson<void>(url, { method: 'DELETE', token, fallbackError });
