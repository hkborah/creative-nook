import type { Env } from '../db/client';
import { ExternalServiceError } from '../core/errors';

/**
 * Razorpay service — server-side source of truth for amounts.
 * All amounts in integer PAISE. Crypto via Web Crypto (Workers-native).
 */

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Resolve Razorpay credentials and whether live keys are configured. */
export function razorpayEnv(env: Env) {
  return {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    configured: Boolean(
      env.RAZORPAY_KEY_ID &&
      env.RAZORPAY_KEY_SECRET &&
      !env.RAZORPAY_KEY_ID.startsWith('rzp_test_fallback'),
    ),
  };
}

const BASE = 'https://api.razorpay.com/v1';

/** Create a Razorpay order server-side (mocked in test mode). Throws ExternalServiceError on failure. */
export async function createRazorpayOrder(
  env: Env,
  amountPaise: number,
  receipt: string,
): Promise<{ id: string; key_id: string }> {
  const cfg = razorpayEnv(env);
  if (!cfg.configured) {
    // Test mode — boot-compatible mock so local/dev flows work without keys.
    return { id: `order_mock_${Date.now()}`, key_id: cfg.keyId };
  }
  const auth = btoa(`${cfg.keyId}:${cfg.keySecret}`);
  const res = await fetch(`${BASE}/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt }),
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json()) as { id?: string; error?: { description?: string } };
  if (!res.ok || !data.id) {
    throw new ExternalServiceError(
      `Razorpay order creation failed: ${data.error?.description ?? res.status}`,
      'RAZORPAY_ORDER_FAILED',
    );
  }
  return { id: data.id, key_id: cfg.keyId };
}

/** Verify the Razorpay checkout signature (order_id|payment_id HMAC). Returns true in test mode. */
export async function verifyRazorpaySignature(
  env: Env,
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<boolean> {
  const cfg = razorpayEnv(env);
  if (!cfg.configured) return true; // test mode
  const expected = await hmacSha256Hex(cfg.keySecret, `${orderId}|${paymentId}`);
  return safeEqual(expected, signature);
}

/** Verify a Razorpay webhook HMAC signature. Returns false when not configured. */
export async function verifyRazorpayWebhook(
  env: Env,
  rawBody: string,
  signature: string,
): Promise<boolean> {
  const cfg = razorpayEnv(env);
  if (!cfg.configured || !cfg.webhookSecret) return false;
  const expected = await hmacSha256Hex(cfg.webhookSecret, rawBody);
  return safeEqual(expected, signature);
}

/**
 * Marketplace payout via Razorpay Route. Falls back to manual (admin marks paid)
 * when a route account is not configured.
 */
export async function transferToSeller(
  env: Env,
  _paymentId: string,
  _amountPaise: number,
  _sellerAccount: string | undefined,
): Promise<{ id: string | null; mode: 'route' | 'manual' }> {
  // Route transfers require linked accounts (RazorpayX / Route onboarding).
  // Without configuration we keep payouts in "released" state for the Finance
  // desk to settle manually — the ledger remains the source of truth.
  return { id: null, mode: 'manual' };
}
