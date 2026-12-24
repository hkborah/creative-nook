import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAuth } from '../auth';
import { requireApprovedSeller } from '../middleware/seller';
import { rateLimit } from '../middleware/rate-limit';
import { ok, parseOrThrow, readJson } from '../core/http';
import { NotFoundError } from '../core/errors';
import { getPublicSettings } from '../domain/settings';
import * as users from '../domain/users';
import * as customRequests from '../domain/custom-requests';
import { ALLOWED_IMAGE_TYPES, storeArtworkImage } from '../domain/uploads';

const app = new Hono<{ Bindings: Env }>();

const profileSchema = z.object({
  name: z.string().max(200).optional(),
  shippingName: z.string().max(200).optional(),
  shippingPhone: z.string().max(30).optional(),
  shippingAddress: z.string().max(500).optional(),
  shippingCity: z.string().max(120).optional(),
  shippingState: z.string().max(120).optional(),
  shippingPincode: z.string().max(12).optional(),
  shippingLandmark: z.string().max(200).optional(),
});

const customRequestSchema = z.object({
  requestId: z.string().max(100).optional(),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().min(3).max(200),
  phone: z.string().trim().min(1).max(40),
  category: z.string().trim().max(100).default('Any'),
  budget: z.string().trim().max(100).default('Flexible'),
  description: z.string().trim().min(20).max(5000),
  image: z.string().max(8_000_000).nullable().optional(),
});

/** Public pricing constants (for cart display before any quote). */
app.get('/api/settings/public', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, { settings: await getPublicSettings(db, c.env) });
});

/** Sync the Clerk user into D1 on first authenticated call. */
app.get('/api/me', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const result = await users.syncUser(db, {
    clerkId: c.get('clerkId'),
    email: c.get('email'),
    name: c.get('name'),
    isAdmin: c.get('isAdmin'),
    isSuperAdmin: c.get('isSuperAdmin'),
  });
  return ok(c, result);
});

/** Buyer shipping profile update. */
app.post('/api/me/profile', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(profileSchema, await readJson(c));
  const result = await users.updateProfile(
    db,
    { clerkId: c.get('clerkId'), email: c.get('email'), name: c.get('name') },
    body,
  );
  return ok(c, result);
});

/** Direct image upload to R2 (artwork photos, verso scans) - approved sellers only. */
app.post(
  '/api/uploads',
  requireAuth,
  rateLimit({ scope: 'upload', limit: 30, windowSeconds: 60, key: (c) => c.get('clerkId') }),
  requireApprovedSeller,
  async (c) => {
    const data = await c.req.arrayBuffer();
    const { key } = await storeArtworkImage(c.env, c.get('clerkId'), {
      contentType: c.req.header('x-content-type') ?? '',
      filename: c.req.header('x-filename') ?? 'upload.jpg',
      data,
    });
    const origin = new URL(c.req.url).origin;
    return ok(c, { key, url: `${origin}/media/${key}` });
  },
);

/** Serve R2 media through the Worker with hardened headers. */
app.get('/media/*', async (c) => {
  const key = c.req.path.replace('/media/', '');
  // Private consignment uploads are only served through signed, time-limited URLs.
  if (key.startsWith('secondary-submissions/')) throw new NotFoundError('Media not found');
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
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('ETag', obj.httpEtag);
  return new Response(obj.body, { headers });
});

/** Custom art commission request - verbatim flow (D1 + localStorage). */
app.post(
  '/api/custom-requests',
  requireAuth,
  rateLimit({
    scope: 'custom-request',
    limit: 10,
    windowSeconds: 60,
    key: (c) => c.get('clerkId'),
  }),
  async (c) => {
    const db = initDb(c.env.DB);
    const body = parseOrThrow(customRequestSchema, await readJson(c));
    const result = await customRequests.createCustomRequest(db, c.get('clerkId'), body);
    return ok(c, result, 201);
  },
);

export default app;
