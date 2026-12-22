import { Hono } from 'hono';
import { initDb, getSettings, type Env } from '../db/client';
import { customRequests, users } from '../db/schema';
import { requireAuth } from '../auth';
import { eq } from 'drizzle-orm';

const app = new Hono<{ Bindings: Env }>();

/** Public pricing constants (for cart display before any quote). */
app.get('/api/settings/public', async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  return c.json({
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
  return c.json({
    user: fresh,
    role: isAdmin ? 'admin' : fresh?.role === 'admin' ? 'buyer' : fresh?.role ?? 'buyer',
    isSuperAdmin: c.get('isSuperAdmin'),
  });
});

/** Buyer shipping profile update. */
app.post('/api/me/profile', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as {
    name?: string;
    shippingName?: string;
    shippingPhone?: string;
    shippingAddress?: string;
    shippingCity?: string;
    shippingState?: string;
    shippingPincode?: string;
    shippingLandmark?: string;
  };
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const f of ['name', 'shippingName', 'shippingPhone', 'shippingAddress', 'shippingCity', 'shippingState', 'shippingPincode', 'shippingLandmark'] as const) {
    if (body[f] !== undefined) patch[f] = body[f];
  }
  await db
    .insert(users)
    .values({ clerkId: c.get('clerkId'), email: c.get('email'), name: body.name ?? c.get('name') })
    .onConflictDoUpdate({ target: users.clerkId, set: patch });
  const [fresh] = await db.select().from(users).where(eq(users.clerkId, c.get('clerkId'))).limit(1);
  return c.json({ user: fresh });
});

/** Direct image upload to R2 (artwork photos, verso scans). */
app.post('/api/uploads', requireAuth, async (c) => {
  const contentType = c.req.header('x-content-type') ?? 'image/jpeg';
  const filename = c.req.header('x-filename') ?? 'upload.jpg';
  if (!contentType.startsWith('image/')) return c.json({ error: 'Only images allowed' }, 400);
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const key = `artworks/${c.get('clerkId')}/${Date.now()}-${safe}`;
  const data = await c.req.arrayBuffer();
  if (data.byteLength === 0) return c.json({ error: 'Empty upload' }, 400);
  await c.env.MEDIA.put(key, data, { httpMetadata: { contentType } });
  const origin = new URL(c.req.url).origin;
  return c.json({ key, url: `${origin}/media/${key}` });
});

/** Serve R2 media through the Worker. */
app.get('/media/*', async (c) => {
  const key = c.req.path.replace('/media/', '');
  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.json({ error: 'Not found' }, 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('ETag', obj.httpEtag);
  return new Response(obj.body, { headers });
});

/** Custom art commission request — verbatim flow (D1 + localStorage). */
app.post('/api/custom-requests', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as {
    requestId?: string;
    name: string;
    email: string;
    phone: string;
    category: string;
    budget: string;
    description: string;
    image?: string | null;
  };
  if (!body.name || !body.email || !body.phone || !body.description || body.description.length < 20) {
    return c.json({ error: 'Please provide all required fields (description must be at least 20 characters).' }, 400);
  }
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
  return c.json({ request: row[0] }, 201);
});

export default app;
