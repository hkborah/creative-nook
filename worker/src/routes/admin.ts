import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { getSettings, initDb, setSetting, type Env } from '../db/client';
import { artworks, customRequests, invoices, orders, payouts, reviews, sellers, users } from '../db/schema';
import { requireAdmin, requireAuth } from '../auth';

const app = new Hono<{ Bindings: Env }>();

/* ---------- all admin routes require the operator email ---------- */
app.use('*', requireAuth, requireAdmin);

app.get('/api/admin/stats', async (c) => {
  const db = initDb(c.env.DB);
  const [a, o, s, p, r] = await Promise.all([
    db.select().from(artworks).all(),
    db.select().from(orders).all(),
    db.select().from(sellers).all(),
    db.select().from(payouts).all(),
    db.select().from(reviews).all(),
  ]);
  return c.json({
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
  return c.json({ orders: rows });
});

app.get('/api/admin/sellers', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(sellers).orderBy(desc(sellers.createdAt)).all();
  const userRows = await db.select({ clerkId: users.clerkId, email: users.email, name: users.name }).from(users).all();
  const userMap = new Map(userRows.map((u) => [u.clerkId, u]));
  return c.json({ sellers: rows.map((s) => ({ ...s, email: userMap.get(s.userId)?.email ?? '', name: userMap.get(s.userId)?.name ?? '' })) });
});

app.get('/api/admin/artworks', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(artworks).orderBy(desc(artworks.createdAt)).all();
  return c.json({ artworks: rows });
});

app.get('/api/admin/payouts', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(payouts).orderBy(desc(payouts.createdAt)).all();
  return c.json({ payouts: rows });
});

app.get('/api/admin/reviews', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db
    .select({ review: reviews, artworkTitle: artworks.title })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .orderBy(desc(reviews.createdAt))
    .all();
  return c.json({ reviews: rows });
});

app.get('/api/admin/custom-requests', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(customRequests).orderBy(desc(customRequests.submittedAt)).all();
  return c.json({ requests: rows });
});

app.get('/api/admin/invoices', async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db.select().from(invoices).orderBy(desc(invoices.createdAt)).all();
  return c.json({ invoices: rows });
});

/** KYC audit — approve or reject a seller. */
app.patch('/api/admin/sellers/:userId/kyc', async (c) => {
  const db = initDb(c.env.DB);
  const userId = c.req.param('userId');
  const body = (await c.req.json()) as { kycStatus?: 'approved' | 'rejected' };
  if (body.kycStatus !== 'approved' && body.kycStatus !== 'rejected') {
    return c.json({ error: 'Invalid KYC status' }, 400);
  }
  await db.update(sellers).set({ kycStatus: body.kycStatus, updatedAt: new Date().toISOString() }).where(eq(sellers.userId, userId));
  return c.json({ ok: true });
});

/** Mark a released payout as paid (manual settlement ledger). */
app.patch('/api/admin/payouts/:id/paid', async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  await db.update(payouts).set({ status: 'paid', paidAt: new Date().toISOString() }).where(eq(payouts.id, id));
  return c.json({ ok: true });
});

/** Inventory/SKU control — status + availability overrides. */
app.patch('/api/admin/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  const body = (await c.req.json()) as {
    status?: 'draft' | 'live' | 'sold' | 'archived';
    availability?: 'drop_01' | 'collector_resale' | 'b2b_staged';
  };
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.status) patch.status = body.status;
  if (body.availability) patch.availability = body.availability;
  await db.update(artworks).set(patch).where(eq(artworks.id, id));
  return c.json({ ok: true });
});

/* ---------- settings ---------- */

app.get('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  return c.json({ settings });
});

app.put('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as {
    commissionBps?: number;
    gstRateBps?: number;
    tdsRateBps?: number;
    tcsRateBps?: number;
    roundTo100Enabled?: boolean;
  };
  if (body.commissionBps !== undefined) await setSetting(db, 'commissionBps', String(body.commissionBps));
  if (body.gstRateBps !== undefined) await setSetting(db, 'gstRateBps', String(body.gstRateBps));
  if (body.tdsRateBps !== undefined) await setSetting(db, 'tdsRateBps', String(body.tdsRateBps));
  if (body.tcsRateBps !== undefined) await setSetting(db, 'tcsRateBps', String(body.tcsRateBps));
  if (body.roundTo100Enabled !== undefined) await setSetting(db, 'roundTo100Enabled', String(body.roundTo100Enabled));
  return c.json({ ok: true });
});

export default app;
