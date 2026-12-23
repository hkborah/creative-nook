import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAdmin, requireAuth } from '../auth';
import { ok, parseOrThrow, readJson } from '../core/http';
import * as admin from '../domain/admin';
import * as settingsDomain from '../domain/settings';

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
  return ok(c, await admin.getAdminStats(db));
});

app.get('/api/admin/orders', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminOrders(db));
});

app.get('/api/admin/sellers', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminSellers(db));
});

app.get('/api/admin/artworks', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminArtworks(db));
});

app.get('/api/admin/payouts', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminPayouts(db));
});

app.get('/api/admin/reviews', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminReviews(db));
});

app.get('/api/admin/custom-requests', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminCustomRequests(db));
});

app.get('/api/admin/invoices', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await admin.listAdminInvoices(db));
});

/** KYC audit — approve or reject a seller. */
app.patch('/api/admin/sellers/:userId/kyc', async (c) => {
  const db = initDb(c.env.DB);
  const userId = parseOrThrow(z.string().min(1).max(200), c.req.param('userId'));
  const body = parseOrThrow(kycSchema, await readJson(c));
  return ok(c, await admin.updateSellerKyc(db, userId, body.kycStatus));
});

/** Mark a released payout as paid (manual settlement ledger). */
app.patch('/api/admin/payouts/:id/paid', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await admin.markPayoutPaid(db, id));
});

/** Inventory/SKU control — status + availability overrides. */
app.patch('/api/admin/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(adminArtworkPatchSchema, await readJson(c));
  return ok(c, await admin.patchAdminArtwork(db, id, body));
});

/* ---------- settings ---------- */

app.get('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await settingsDomain.getAdminSettings(db, c.env));
});

app.put('/api/admin/settings', async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(settingsSchema, await readJson(c));
  return ok(c, await settingsDomain.updateAdminSettings(db, body));
});

export default app;
