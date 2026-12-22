import { Hono } from 'hono';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { initDb, getSettings, type Env } from '../db/client';
import { customRequests, users } from '../db/schema';
import { requireAuth } from '../auth';
import { requireApprovedSeller } from '../middleware/seller';
import { ok, parseOrThrow, readJson } from '../core/http';
import { NotFoundError, ValidationError } from '../core/errors';

const app = new Hono<{ Bindings: Env }>();

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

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

/** Detect a real image type from magic bytes (blocks HTML/SVG disguised uploads). */
function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null;
}

/** Public pricing constants (for cart display before any quote). */
app.get('/api/settings/public', async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  return ok(c, {
    settings: {
      commissionBps: settings.commissionBps,
      gstRateBps: settings.gstRateBps,
      roundTo100Enabled: settings.roundTo100Enabled,
    },
  });
});

/** Sync the Clerk user into D1 on first authenticated call. */
app.get('/api/me', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const me = c.get('clerkId');
  const isAdmin = c.get('isAdmin');
  const [user] = await db.select().from(users).where(eq(users.clerkId, me)).limit(1);
  if (!user) {
    await db
      .insert(users)
      .values({
        clerkId: me,
        email: c.get('email'),
        name: c.get('name') || c.get('email').split('@')[0],
        role: isAdmin ? 'admin' : 'buyer',
      })
      .onConflictDoNothing();
  } else if (isAdmin && user.role !== 'admin') {
    // Admin access is granted by email config (CN_ADMIN_EMAIL / CN_ADMIN_EMAILS);
    // keep the stored role in sync with it.
    await db.update(users).set({ role: 'admin', updatedAt: new Date().toISOString() }).where(eq(users.clerkId, me));
  } else if (!isAdmin && user.role === 'admin') {
    // No longer configured as an admin — drop the stale admin role.
    await db.update(users).set({ role: 'buyer', updatedAt: new Date().toISOString() }).where(eq(users.clerkId, me));
  }
  const [fresh] = await db.select().from(users).where(eq(users.clerkId, me)).limit(1);
  return ok(c, {
    user: fresh,
    role: isAdmin ? 'admin' : fresh?.role === 'admin' ? 'buyer' : fresh?.role ?? 'buyer',
    isSuperAdmin: c.get('isSuperAdmin'),
  });
});

/** Buyer shipping profile update. */
app.post('/api/me/profile', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(profileSchema, await readJson(c));
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const f of [
    'name',
    'shippingName',
    'shippingPhone',
    'shippingAddress',
    'shippingCity',
    'shippingState',
    'shippingPincode',
    'shippingLandmark',
  ] as const) {
    if (body[f] !== undefined) patch[f] = body[f];
  }
  await db
    .insert(users)
    .values({ clerkId: c.get('clerkId'), email: c.get('email'), name: body.name ?? c.get('name') })
    .onConflictDoUpdate({ target: users.clerkId, set: patch });
  const [fresh] = await db.select().from(users).where(eq(users.clerkId, c.get('clerkId'))).limit(1);
  return ok(c, { user: fresh });
});

/** Direct image upload to R2 (artwork photos, verso scans). */
app.post('/api/uploads', requireAuth, requireApprovedSeller, async (c) => {
  const contentType = (c.req.header('x-content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new ValidationError(
      'Only JPEG, PNG, WebP, GIF or AVIF images are allowed',
      'UNSUPPORTED_MEDIA_TYPE',
    );
  }
  const filename = c.req.header('x-filename') ?? 'upload.jpg';
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const data = await c.req.arrayBuffer();
  if (data.byteLength === 0) {
    throw new ValidationError('Empty upload', 'EMPTY_UPLOAD');
  }
  if (data.byteLength > MAX_UPLOAD_BYTES) {
    throw new ValidationError('Image too large (maximum 10 MB)', 'UPLOAD_TOO_LARGE');
  }
  const sniffed = sniffImageType(new Uint8Array(data));
  if (!sniffed || sniffed !== contentType) {
    throw new ValidationError('File content does not match its content type', 'INVALID_UPLOAD_TYPE');
  }
  const key = `artworks/${c.get('clerkId')}/${Date.now()}-${safe}`;
  await c.env.MEDIA.put(key, data, { httpMetadata: { contentType: sniffed } });
  const origin = new URL(c.req.url).origin;
  return ok(c, { key, url: `${origin}/media/${key}` });
});

/** Serve R2 media through the Worker with hardened headers. */
app.get('/media/*', async (c) => {
  const key = c.req.path.replace('/media/', '');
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

/** Custom art commission request — verbatim flow (D1 + localStorage). */
app.post('/api/custom-requests', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(customRequestSchema, await readJson(c));
  const requestId = body.requestId ?? `CN-${Date.now()}`;
  const row = await db
    .insert(customRequests)
    .values({
      requestId,
      userId: c.get('clerkId'),
      name: body.name,
      email: body.email,
      phone: body.phone,
      category: body.category,
      budget: body.budget,
      description: body.description,
      image: body.image ?? null,
    })
    .returning();
  return ok(c, { request: row[0] }, 201);
});

export default app;
