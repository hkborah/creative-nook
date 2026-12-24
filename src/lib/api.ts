/**
 * API client - all calls go to the Cloudflare Worker.
 * In dev, VITE_API_BASE_URL is unset and Vite proxies /api to wrangler dev.
 * In production, VITE_API_BASE_URL is the Worker origin (e.g.
 * https://creativenook-api.hkborah.workers.dev).
 *
 * Every Worker JSON response uses the envelope `{ data, meta, error }`.
 * `apiFetch` returns the unwrapped `data` and turns `error` into ApiError.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface ApiEnvelope<T> {
  data: T | null;
  meta: Record<string, unknown> | null;
  error: { code?: string; message?: string } | string | null;
}

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

/** Perform a JSON API request, unwrapping the { data, meta, error } envelope and throwing ApiError. */
export async function apiFetch<T = unknown>(
  path: string,
  opts: {
    token?: string | null;
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${API_BASE}${path}`, { method: opts.method ?? 'GET', headers, body });
  const text = await res.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const envelope = payload as Partial<ApiEnvelope<unknown>> | null;
    throw new ApiError(errorMessage(envelope?.error, `Request failed (${res.status})`), res.status);
  }
  if (payload && typeof payload === 'object' && 'data' in payload && 'error' in payload) {
    return (payload as ApiEnvelope<T>).data as T;
  }
  return payload as T;
}

export const api = {
  get: <T>(path: string, token?: string | null) => apiFetch<T>(path, { token }),
  post: <T>(path: string, body: unknown, token?: string | null, headers?: Record<string, string>) =>
    apiFetch<T>(path, { token, method: 'POST', body, headers }),
  put: <T>(path: string, body: unknown, token?: string | null) =>
    apiFetch<T>(path, { token, method: 'PUT', body }),
  patch: <T>(path: string, body: unknown, token?: string | null) =>
    apiFetch<T>(path, { token, method: 'PATCH', body }),
  del: <T>(path: string, token?: string | null) => apiFetch<T>(path, { token, method: 'DELETE' }),
};

/** Upload an image directly to R2 through the Worker. */
export async function uploadImage(file: File, token: string): Promise<string> {
  const res = await fetch(`${API_BASE}/api/uploads`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-content-type': file.type || 'image/jpeg',
      'x-filename': file.name,
    },
    body: file,
  });
  const payload = (await res.json()) as Partial<ApiEnvelope<{ url?: string }>>;
  if (!res.ok || !payload.data?.url) {
    throw new ApiError(errorMessage(payload.error, 'Upload failed'), res.status);
  }
  return payload.data.url;
}
