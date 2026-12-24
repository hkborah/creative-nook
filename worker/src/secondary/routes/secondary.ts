import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../../db/client';
import { ok, parseOrThrow, readJson } from '../../core/http';
import { ForbiddenError, NotFoundError } from '../../core/errors';
import { requireAuth } from '../../auth';
import { rateLimit } from '../../middleware/rate-limit';
import { ALLOWED_IMAGE_TYPES, storeSecondarySubmissionImage } from '../../domain/uploads';
import { signSubmissionMediaUrl, verifySubmissionMediaSignature } from '../domain/media';
import * as lots from '../domain/lots';
import * as submissions from '../domain/submissions';
import * as bids from '../domain/bids';
import * as orders from '../domain/orders';
import * as adminSecondary from '../domain/admin-secondary';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

const submissionInputSchema = z.object({
  artistName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(200),
  year: z.string().trim().max(12).optional(),
  medium: z.string().trim().max(120).optional(),
  dimensionsText: z.string().trim().max(160).optional(),
  description: z.string().trim().max(3000).optional(),
  provenanceSummary: z.string().trim().max(2000).optional(),
  images: z.array(z.string().trim().max(300)).max(12).optional(),
});

const bidInputSchema = z.object({
  amountPaise: z.number().int().positive().max(10_000_000_000),
});

const orderVerifySchema = z.object({
  razorpayPaymentId: z.string().trim().max(64).optional(),
  razorpaySignature: z.string().trim().max(256).optional(),
});

const userCtx = (c: { get: (key: string) => unknown }) => ({
  clerkId: c.get('clerkId') as string,
  email: c.get('email') as string,
  name: c.get('name') as string,
});

/* ------------------------------------------------------------------ */
/* Public lots + ledger + bid history                                   */
/* ------------------------------------------------------------------ */

/** Public Secondary Exchange lots (auction listings). */
app.get('/api/secondary/lots', async (c) => ok(c, await lots.listSecondaryLots(c.env)));

/** Public Secondary Exchange lot detail. */
app.get('/api/secondary/lots/:id', async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await lots.getSecondaryLot(c.env, id));
});

/** Public bid history for a lot (masked bidder labels, all amounts). */
app.get('/api/secondary/lots/:id/bids', async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await bids.getPublicBidHistory(c.env, id));
});

/** Public ledger timeline for a lot. */
app.get('/api/secondary/lots/:id/ledger', async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await adminSecondary.getPublicLedger(c.env, id));
});

/* ------------------------------------------------------------------ */
/* Signed-in flows: submissions, bids, checkout                         */
/* ------------------------------------------------------------------ */

/** Upload a submission photo to R2 (any signed-in user). */
app.post(
  '/api/secondary/uploads',
  requireAuth,
  rateLimit({
    scope: 'secondary-upload',
    limit: 20,
    windowSeconds: 60,
    key: (c) => c.get('clerkId'),
  }),
  async (c) => {
    const buffer = await c.req.arrayBuffer();
    const stored = await storeSecondarySubmissionImage(c.env, c.get('clerkId'), {
      contentType: c.req.header('x-content-type') ?? '',
      filename: c.req.header('x-filename') ?? 'image.jpg',
      data: buffer,
    });
    const url = await signSubmissionMediaUrl(c.env, stored.key);
    return ok(c, { key: stored.key, url, expiresInSeconds: 3600 }, 201);
  },
);

/** Send in a work for the Panel's review. */
app.post(
  '/api/secondary/submissions',
  requireAuth,
  rateLimit({
    scope: 'secondary-submission',
    limit: 5,
    windowSeconds: 3600,
    key: (c) => c.get('clerkId'),
  }),
  async (c) => {
    const body = parseOrThrow(submissionInputSchema, await readJson(c));
    return ok(c, await submissions.createSubmission(c.env, userCtx(c), body), 201);
  },
);

/** The signed-in user's own submissions. */
app.get('/api/secondary/submissions/mine', requireAuth, async (c) =>
  ok(c, await submissions.listMySubmissions(c.env, userCtx(c))),
);

/** Place a bid on a live lot. */
app.post(
  '/api/secondary/lots/:id/bids',
  requireAuth,
  rateLimit({ scope: 'secondary-bid', limit: 30, windowSeconds: 60, key: (c) => c.get('clerkId') }),
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(bidInputSchema, await readJson(c));
    return ok(c, await bids.placeBid(c.env, userCtx(c), id, body.amountPaise), 201);
  },
);

/** Every bid placed by the signed-in user. */
app.get('/api/secondary/me/bids', requireAuth, async (c) =>
  ok(c, await bids.listMyBids(c.env, userCtx(c))),
);

/** Start checkout for a closed lot as its winning bidder. */
app.post(
  '/api/secondary/lots/:id/checkout',
  requireAuth,
  rateLimit({
    scope: 'secondary-checkout',
    limit: 10,
    windowSeconds: 300,
    key: (c) => c.get('clerkId'),
  }),
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    return ok(c, await orders.createCheckoutOrder(c.env, userCtx(c), id), 201);
  },
);

/** Verify the payment (test mode finalizes; live mode checks the signature). */
app.post(
  '/api/secondary/orders/:id/verify',
  requireAuth,
  rateLimit({
    scope: 'secondary-verify',
    limit: 20,
    windowSeconds: 300,
    key: (c) => c.get('clerkId'),
  }),
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(orderVerifySchema, await readJson(c));
    return ok(c, await orders.verifyCheckoutOrder(c.env, userCtx(c), id, body));
  },
);

/** The signed-in buyer's secondary orders (escrow state included). */
app.get('/api/secondary/orders', requireAuth, async (c) =>
  ok(c, await orders.listMyOrders(c.env, userCtx(c))),
);

/** Razorpay webhook for secondary orders (HMAC verified, fail-closed). */
app.post(
  '/api/secondary/razorpay/webhook',
  rateLimit({
    scope: 'secondary-webhook',
    limit: 120,
    windowSeconds: 60,
    key: (c) => c.req.header('cf-connecting-ip') ?? 'unknown',
  }),
  async (c) => {
    const rawBody = await c.req.text();
    const signature = c.req.header('x-razorpay-signature') ?? '';
    return ok(c, await orders.handleSecondaryRazorpayWebhook(c.env, rawBody, signature));
  },
);

/** Signed, time-limited delivery for private consignment uploads. */
app.get('/api/secondary/media/*', async (c) => {
  const prefix = '/api/secondary/media/';
  let key: string;
  try {
    key = decodeURIComponent(c.req.path.slice(prefix.length));
  } catch {
    throw new NotFoundError('Media not found');
  }
  if (!key.startsWith('secondary-submissions/')) throw new NotFoundError('Media not found');
  const exp = c.req.query('exp') ?? '';
  const sig = c.req.query('sig') ?? '';
  const valid = await verifySubmissionMediaSignature(c.env, key, exp, sig);
  if (!valid) throw new ForbiddenError('Invalid or expired media link', 'INVALID_MEDIA_SIGNATURE');
  const obj = await c.env.MEDIA.get(key);
  if (!obj) throw new NotFoundError('Media not found');
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  const ct = (headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(ct)) {
    headers.set('Content-Type', 'application/octet-stream');
    headers.set('Content-Disposition', 'attachment');
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  headers.set('Cache-Control', 'private, max-age=300');
  return new Response(obj.body, { headers });
});

export default app;
