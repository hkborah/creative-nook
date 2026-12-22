import type { Context, Next } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { AppError, ValidationError } from './errors';

/** Standard API envelope used by every JSON endpoint. */
export interface ApiEnvelope<T> {
  data: T | null;
  meta: Record<string, unknown> | null;
  error: { code: string; message: string } | null;
}

/** Success response: `{ data, meta, error: null }`. */
export function ok<T>(
  c: Context,
  data: T,
  status: ContentfulStatusCode = 200,
  meta: Record<string, unknown> | null = null,
) {
  return c.json<ApiEnvelope<T>>({ data, meta, error: null }, status);
}

/** Error response: `{ data: null, meta: null, error: { code, message } }`. */
export function fail(c: Context, err: AppError) {
  return c.json<ApiEnvelope<never>>(
    { data: null, meta: null, error: { code: err.code, message: err.message } },
    err.status as ContentfulStatusCode,
  );
}

/** Parse `input` against a Zod schema or throw a ValidationError. */
export function parseOrThrow<Output>(schema: z.ZodType<Output>, input: unknown): Output {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    throw new ValidationError(`${path}${issue?.message ?? 'Invalid input'}`, 'VALIDATION_ERROR');
  }
  return result.data;
}

/** Read and JSON-parse the request body, mapping malformed JSON to a 400. */
export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ValidationError('Invalid JSON body', 'INVALID_JSON');
  }
}

/** Headers applied to every Worker response (API JSON and media alike). */
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

/**
 * Adds baseline security headers to every response without overriding headers
 * a handler set itself (for example /media/* sets a stricter policy).
 */
export async function securityHeaders(c: Context, next: Next): Promise<void> {
  await next();
  const headers = c.res.headers;
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
}
