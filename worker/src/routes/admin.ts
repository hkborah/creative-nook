import { Hono } from 'hono';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { getSettings, initDb, setSetting, type Env } from '../db/client';
import { artworks, customRequests, invoices, orders, payouts, reviews, sellers, users } from '../db/schema';
import { requireAdmin, requireAuth } from '../auth';
import { ok, parseOrThrow, readJson } from '../core/http';

const app = new Hono<{ Bindings: Env }>();

/* ---------- all admin routes require the operator email ---------- */
app.use('/api/admin/*', requireAuth, requireAdmin);

const idSchema = z.coerce.number().int().positive();
const kycSchema = z.object({ kycStatus: z.enum(['approved', 'rejected']) });
const adminArtworkPatchSchema = z.object({
  status: z.enum(['draft', 'live', 'sold', 'archived']).optional(),
  availability: z.enum(['drop_01', 'collector_resale', 'b2b_staged']).optional(),
});
const settingsSchema = z.object({
  commissionBps: z.coerce.number().int().min(0).max(10000).optional(),
  gstRateBps: z.coerce.number().int().min(0).max(10000).optional(),
  tdsRateBps: z.coerce.number().int().min(0).max(10000).optional(),
  tcsRateBps: z.coerce.number().int().min(0).max(10000).optional(),
  roundTo100Enabled: z.boolean().optional(),
});

app.get('/api/admin/stats', async (c) => {
  const db = initDb(c.env.DB);
  const [a, o, s, p, r] = await Promise.all([
    db.select().from(artworks).all(),
    db.select().from(orders).all(),
    db.select().from(sellers).all(),
    db.select().from(payouts).all(),
    db.select().from(reviews).all(),
  ]);
  return ok(c, {
    artworks: a.length,
    liveArtworks: a.filter((x) => x.status === 'live').length,
    soldArtworks: a.filter((x) => x.status === 'sold').length,
    orders: o.length,
    paidOrders: o.filter((x) => x.paymentStatus === 'paid').length,
    sellers: s.length,
    sellersPendingKyc: s.filter((x) => x.kycStatus === 'pending').length,
    payoutsHeld: p.filter((x) => x.status === 'held').length,
    payoutsReleased: p.filter((x) => x.status === 'released').length,
    reviewsPending: r.filter((x) => x.status === 'pending').length,
  });
});

app.get('/api/admin/orders', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).all();
  return ok(c, { orders: rows });
});

app.get('/api/admin/sellers', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(sellers).orderBy(desc(sellers.createdAt)).all();
  const userRows = await db.select({ clerkId: users.clerkId, email: users.email, name: users.name }).from(users).all();
  const userMap = new Map(userRows.map((u) => [u.clerkId, u]));
  return ok(c, {
    sellers: rows.map((s) => ({
      ...s,
      email: userMap.get(s.userId)?.email ?? '',
      name: userMap.get(s.userId)?.name ?? '',
    })),
  });
});

app.get('/api/admin/artworks', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(artworks).orderBy(desc(artworks.createdAt)).all();
  return ok(c, { artworks: rows });
});

app.get('/api/admin/payouts', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(payouts).orderBy(desc(payouts.createdAt)).all();
  return ok(c, { payouts: rows });
});

app.get('/api/admin/reviews', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db
    .select({ review: reviews, artworkTitle: artworks.title })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .orderBy(desc(reviews.createdAt))
    .all();
  return ok(c, { reviews: rows });
});

app.get('/api/admin/custom-requests', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(customRequests).orderBy(desc(customRequests.submittedAt)).all();
  return ok(c, { requests: rows });
});

app.get('/api/admin/invoices', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(invoices).orderBy(desc(invoices.createdAt)).all();
  return ok(c, { invoices: rows });
});

/** KYC audit — approve or reject a seller. */
app.patch('/api/admin/sellers/:userId/kyc', async (c) => {
  const db = initDb(c.env.DB);
  const userId = parseOrThrow(z.string().min(1).max(200), c.req.param('userId'));
  const body = parseOrThrow(kycSchema, await readJson(c));
  await db.update(sellers).set({ kycStatus: body.kycStatus, updatedAt: new Date().toISOString() }).where(eq(sellers.userId, userId));
  return ok(c, { ok: true });
});

/** Mark a released payout as paid (manual settlement ledger). */
app.patch('/api/admin/payouts/:id/paid', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  await db.update(payouts).set({ status: 'paid', paidAt: new Date().toISOString() }).where(eq(payouts.id, id));
  return ok(c, { ok: true });
});

/** Inventory/SKU control — status + availability overrides. */
app.patch('/api/admin/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(adminArtworkPatchSchema, await readJson(c));
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.status) patch.status = body.status;
  if (body.availability) patch.availability = body.availability;
  await db.update(artworks).set(patch).where(eq(artworks.id, id));
  return ok(c, { ok: true });
});

/* ---------- settings ---------- */

app.get('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  return ok(c, { settings });
});

app.put('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(settingsSchema, await readJson(c));
  if (body.commissionBps !== undefined) await setSetting(db, 'commissionBps', String(body.commissionBps));
  if (body.gstRateBps !== undefined) await setSetting(db, 'gstRateBps', String(body.gstRateBps));
  if (body.tdsRateBps !== undefined) await setSetting(db, 'tdsRateBps', String(body.tdsRateBps));
  if (body.tcsRateBps !== undefined) await setSetting(db, 'tcsRateBps', String(body.tcsRateBps));
  if (body.roundTo100Enabled !== undefined) await setSetting(db, 'roundTo100Enabled', String(body.roundTo100Enabled));
  return ok(c, { ok: true });
});

export default app;
