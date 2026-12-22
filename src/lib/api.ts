/**
 * API client — all calls go to the Cloudflare Worker at /api (Vite proxies to
 * wrangler dev in development). Authenticated calls carry the Clerk session token.
 */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: { token?: string | null; method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, { method: opts.method ?? 'GET', headers, body });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, token?: string | null) => apiFetch<T>(path, { token }),
  post: <T>(path: string, body: unknown, token?: string | null) => apiFetch<T>(path, { token, method: 'POST', body }),
  put: <T>(path: string, body: unknown, token?: string | null) => apiFetch<T>(path, { token, method: 'PUT', body }),
  patch: <T>(path: string, body: unknown, token?: string | null) => apiFetch<T>(path, { token, method: 'PATCH', body }),
  del: <T>(path: string, token?: string | null) => apiFetch<T>(path, { token, method: 'DELETE' }),
};

/** Upload an image directly to R2 through the Worker. */
export async function uploadImage(file: File, token: string): Promise<string> {
  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-content-type': file.type || 'image/jpeg',
      'x-filename': file.name,
    },
    body: file,
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new ApiError(data.error ?? 'Upload failed', res.status);
  return data.url;
}
