import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAuth } from '../auth';
import { ok, parseOrThrow, readJson } from '../core/http';
import { ForbiddenError, ValidationError } from '../core/errors';
import * as checkout from '../domain/checkout';
import { rateLimit } from '../middleware/rate-limit';
import { verifyRazorpayWebhook } from '../services/razorpay';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

const pricingPreviewSchema = z.object({
  expectedEarnings: z.coerce.number().positive(),
  roundTo100: z.boolean().optional(),
});

const quoteSchema = z.object({
  artworkId: z.coerce.number().int().positive(),
  deliveryPincode: z.string().max(12).optional(),
  quantity: z.coerce.number().int().min(1).max(1).optional(),
});

const shippingAddressSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(5).max(30),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  pincode: z.string().trim().min(4).max(12),
});

const razorpayOrderSchema = z.object({
  artworkIds: z.array(z.coerce.number().int().positive()).min(1).max(50),
  deliveryPincode: z.string().max(12).optional(),
  shipping: shippingAddressSchema,
});

const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(200),
  razorpay_payment_id: z.string().min(1).max(200),
  razorpay_signature: z.string().min(1).max(500),
});

const razorpayWebhookSchema = z.object({
  event: z.string().max(100).optional(),
  payload: z
    .object({
      payment: z
        .object({
          entity: z
            .object({
              order_id: z.string().optional(),
              id: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
      order: z
        .object({
          entity: z
            .object({
              id: z.string().optional(),
              status: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

const shippingWebhookSchema = z.object({
  awb: z.string().min(1).max(200),
  current_status: z.coerce.number().int().optional(),
  courier_name: z.string().max(200).optional(),
});

/** Live pricing preview for the seller's earnings calculator. */
app.post(
  '/api/pricing/preview',
  rateLimit({
    scope: 'pricing-preview',
    limit: 120,
    windowSeconds: 60,
    key: (c) => c.req.header('cf-connecting-ip') ?? 'anonymous',
  }),
  async (c) => {
    const db = initDb(c.env.DB);
    const body = parseOrThrow(pricingPreviewSchema, await readJson(c));
    return ok(c, await checkout.pricingPreview(db, c.env, body));
  },
);

/** Server-recomputed quote for an artwork + Shiprocket estimate. */
app.post('/api/checkout/quote', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(quoteSchema, await readJson(c));
  return ok(c, await checkout.getQuote(db, c.env, body));
});

/** Create pending orders + ONE Razorpay order for the whole cart. */
app.post(
  '/api/razorpay/order',
  requireAuth,
  rateLimit({ scope: 'order-create', limit: 20, windowSeconds: 60, key: (c) => c.get('clerkId') }),
  async (c) => {
    const db = initDb(c.env.DB);
    const body = parseOrThrow(razorpayOrderSchema, await readJson(c));
    const rawKey = c.req.header('idempotency-key');
    const idempotencyKey = rawKey
      ? parseOrThrow(z.string().trim().min(1).max(200), rawKey)
      : undefined;
    const result = await checkout.createOrder(db, c.env, c.get('clerkId'), body, idempotencyKey);
    return ok(c, result);
  },
);

/** Client-side payment verification (UX confirmation; webhook is the authority). */
app.post('/api/razorpay/verify', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(razorpayVerifySchema, await readJson(c));
  return ok(c, await checkout.verifyPayment(db, c.env, c.get('clerkId'), body));
});

/** Razorpay webhook — the authoritative payment event. */
app.post('/api/razorpay/webhook', async (c) => {
  let raw: string;
  try {
    raw = await c.req.text();
  } catch {
    throw new ValidationError('Invalid request body', 'INVALID_JSON');
  }
  const signature = c.req.header('x-razorpay-signature') ?? '';
  if (!(await verifyRazorpayWebhook(c.env, raw, signature))) {
    throw new ForbiddenError('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(raw);
  } catch {
    throw new ValidationError('Invalid JSON body', 'INVALID_JSON');
  }
  const event = parseOrThrow(razorpayWebhookSchema, parsedRaw);
  const db = initDb(c.env.DB);
  return ok(c, await checkout.applyRazorpayEvent(db, c.env, event));
});

/** Shiprocket tracking webhook — delivery releases the held payout. */
app.post('/api/shipping/webhook', async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(shippingWebhookSchema, await readJson(c));
  return ok(c, await checkout.handleShippingWebhook(db, c.env, c.req.query('token') ?? '', body));
});

/** Orders for the logged-in user (as buyer or seller). */
app.get('/api/orders', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await checkout.listOrdersForUser(db, c.get('clerkId')));
});

/** GST invoice detail (buyer, seller, or admin of the order). */
app.get('/api/invoices/:orderId', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const orderId = parseOrThrow(idSchema, c.req.param('orderId'));
  return ok(
    c,
    await checkout.getInvoiceDetail(
      db,
      { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
      orderId,
    ),
  );
});

export default app;
