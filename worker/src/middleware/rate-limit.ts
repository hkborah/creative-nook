import type { Context, Next } from 'hono';
import type { Env } from '../db/client';
import { RateLimitError } from '../core/errors';

interface RateLimitOptions {
  /** Logical bucket name (e.g. "upload"). */
  scope: string;
  /** Maximum requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
  /** Derive the identity for the caller (user id or client IP). */
  key: (c: Context<{ Bindings: Env }>) => string;
}

/**
 * Best-effort fixed-window rate limiter backed by the KV namespace.
 * KV is eventually consistent, so this is an abuse deterrent rather than a
 * hard quota. Exceeding the limit throws RateLimitError (HTTP 429, RATE_LIMITED).
 */
export function rateLimit(options: RateLimitOptions) {
  return async (c: Context<{ Bindings: Env }>, next: Next): Promise<void> => {
    const bucket = Math.floor(Date.now() / (options.windowSeconds * 1000));
    const kvKey = `rl:${options.scope}:${options.key(c)}:${bucket}`;
    const current = Number((await c.env.KV.get(kvKey)) ?? '0') || 0;
    if (current >= options.limit) {
      throw new RateLimitError();
    }
    await c.env.KV.put(kvKey, String(current + 1), {
      expirationTtl: options.windowSeconds + 60,
    });
    await next();
  };
}
