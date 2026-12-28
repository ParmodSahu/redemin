'use client';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public details?: any,
  ) {
    super(message);
  }
}
const csrfCookie = () => document.cookie.match(/(?:^|; )rd_csrf=([^;]+)/)?.[1];
let refreshing: Promise<boolean> | null = null;

async function raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  if (method !== 'GET') {
    if (!csrfCookie()) await (await fetch('/api/auth/csrf')).json();
    headers['x-csrf-token'] = decodeURIComponent(csrfCookie() ?? '');
  }
  const form = body instanceof FormData;
  if (body && !form) headers['Content-Type'] = 'application/json';
  return fetch(`/api${path}`, {
    method,
    headers,
    body: form ? body : body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
}
/** Access tokens last 15 minutes. One refresh is shared by every request that notices the expiry. */
export function refresh() {
  refreshing ??= raw('POST', '/auth/refresh')
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}
export async function request(
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<Response> {
  let res: Response;
  try {
    res = await raw(method, path, body, { ...headers });
    if (res.status === 401 && !path.startsWith('/auth/') && (await refresh()))
      res = await raw(method, path, body, { ...headers });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'We could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'ERROR',
      e?.message ?? 'Something went wrong. Please try again.',
      e?.fields,
      e?.details,
    );
  }
  return res;
}
const json =
  (m: string) =>
  async <T = any>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T> =>
    (await request(m, path, body, headers)).json();
export const api = {
  get: <T = any>(path: string, headers?: Record<string, string>) => json('GET')<T>(path, undefined, headers),
  post: json('POST'),
  put: json('PUT'),
  patch: json('PATCH'),
  del: json('DELETE'),
};

export async function download(path: string, fallbackName: string, headers?: Record<string, string>) {
  const res = await request('GET', path, undefined, headers);
  const name = res.headers.get('content-disposition')?.match(/filename="?([^";]+)/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Small, failure-proof wrapper: private browsing modes can refuse storage. */
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '') as T;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* unavailable */
    }
  },
};
/** Guests prove an order is theirs with a private token that only this browser holds. */
export const orderToken = (n: string): Record<string, string> => {
  const t = store.get<Record<string, string>>('rd_orders', {})[n];
  return t ? { 'x-order-token': t } : {};
};
export const saveOrderToken = (n: string, token: string) =>
  store.set('rd_orders', { ...store.get('rd_orders', {}), [n]: token });
