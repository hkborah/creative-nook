import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../../db/client';
import { ok, parseOrThrow, readJson } from '../../core/http';
import { requireAdmin, requireAuth } from '../../auth';
import { rateLimit } from '../../middleware/rate-limit';
import * as adminSecondary from '../domain/admin-secondary';
import * as orders from '../domain/orders';
import * as panel from '../domain/panel-admin';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

const adminCtx = (c: { get: (key: string) => unknown }) => ({
  clerkId: c.get('clerkId') as string,
  email: c.get('email') as string,
  name: c.get('name') as string,
});

const adminGuard = rateLimit({
  scope: 'secondary-admin',
  limit: 240,
  windowSeconds: 60,
  key: (c) => c.get('clerkId'),
});

const submissionStatusSchema = z.object({
  status: z.enum(['submitted', 'under_review', 'converted', 'rejected']),
  intakeNotes: z.string().trim().max(2000).optional(),
});

const lotPatchSchema = z
  .object({
    status: z.enum(['approved', 'live', 'closed', 'unsold', 'withdrawn']).optional(),
    closesAt: z.string().trim().max(40).nullable().optional(),
    closeMode: z.enum(['fixed', 'rolling']).optional(),
    closeAfterDays: z.number().int().min(1).max(90).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field is required');

const lotCreationSchema = z.object({
  basePricePaise: z.number().int().positive().max(10_000_000_000),
  estimateLowPaise: z.number().int().positive().max(10_000_000_000).optional(),
  estimateHighPaise: z.number().int().positive().max(10_000_000_000).optional(),
  bidIncrementPaise: z.number().int().positive().max(1_000_000_000).optional(),
  buyerPremiumBps: z.number().int().min(0).max(5000).optional(),
  sellerCommissionBps: z.number().int().min(0).max(5000).optional(),
  opensAt: z.string().trim().max(40).optional(),
  closesAt: z.string().trim().max(40).optional(),
  closeMode: z.enum(['fixed', 'rolling']).optional(),
  closeAfterDays: z.number().int().min(1).max(90).optional(),
  sellerContractedPaise: z.number().int().positive().max(10_000_000_000).optional(),
  status: z.enum(['approved', 'live']).optional(),
  reasoning: z.string().trim().max(2000).optional(),
  images: z
    .array(
      z
        .string()
        .trim()
        .max(300)
        .regex(/^(\/|https:\/\/)/),
    )
    .max(12)
    .optional(),
  panelMemberIds: z.array(z.number().int().positive()).max(20).optional(),
});

const valuationSchema = z.object({
  artworkId: z.number().int().positive().optional(),
  lotId: z.number().int().positive().optional(),
  basePricePaise: z.number().int().positive().max(10_000_000_000),
  estimateLowPaise: z.number().int().positive().max(10_000_000_000).optional(),
  estimateHighPaise: z.number().int().positive().max(10_000_000_000).optional(),
  reasoning: z.string().trim().max(2000).optional(),
  panelMemberIds: z.array(z.number().int().positive()).max(20).optional(),
});

const ledgerEventSchema = z.object({
  eventType: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  isPublic: z.boolean().optional(),
});

const panelMemberSchema = z.object({
  name: z.string().trim().min(2).max(120),
  role: z.enum(['artist', 'gallerist', 'conservator', 'market_specialist', 'valuer']),
  specialisation: z.string().trim().max(200).optional(),
  bio: z.string().trim().max(2000).optional(),
  email: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  city: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const panelMemberPatchSchema = panelMemberSchema.partial();

const insurerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactEmail: z.string().trim().max(160).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  policyPrefix: z.string().trim().max(20).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const insurerPatchSchema = insurerSchema.partial();

/* ------------------------- submissions ------------------------- */

app.get('/api/admin/secondary/submissions', requireAuth, requireAdmin, adminGuard, async (c) =>
  ok(c, await adminSecondary.listAdminSubmissions(c.env)),
);

app.patch(
  '/api/admin/secondary/submissions/:id',
  requireAuth,
  requireAdmin,
  adminGuard,
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(submissionStatusSchema, await readJson(c));
    return ok(
      c,
      await adminSecondary.updateSubmissionStatus(c.env, id, body.status, body.intakeNotes),
    );
  },
);

/** Convert a submission into an artwork + auction lot. */
app.post(
  '/api/admin/secondary/submissions/:id/lot',
  requireAuth,
  requireAdmin,
  adminGuard,
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(lotCreationSchema, await readJson(c));
    return ok(c, await adminSecondary.createLotFromSubmission(c.env, adminCtx(c), id, body), 201);
  },
);

/* ------------------------- lots ------------------------- */

app.get('/api/admin/secondary/lots', requireAuth, requireAdmin, adminGuard, async (c) =>
  ok(c, await adminSecondary.listAdminLots(c.env)),
);

app.patch('/api/admin/secondary/lots/:id', requireAuth, requireAdmin, adminGuard, async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(lotPatchSchema, await readJson(c));
  return ok(c, await adminSecondary.updateLot(c.env, adminCtx(c), id, body));
});

/** Append an admin-authored entry to a lot's ledger. */
app.post(
  '/api/admin/secondary/lots/:id/ledger',
  requireAuth,
  requireAdmin,
  adminGuard,
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(ledgerEventSchema, await readJson(c));
    return ok(c, await adminSecondary.appendAdminLedgerEvent(c.env, adminCtx(c), id, body), 201);
  },
);

/** Record a Panel valuation (updates the lot's minimum price when lotId is given). */
app.post('/api/admin/secondary/valuations', requireAuth, requireAdmin, adminGuard, async (c) => {
  const body = parseOrThrow(valuationSchema, await readJson(c));
  return ok(c, await adminSecondary.recordValuation(c.env, adminCtx(c), body), 201);
});

/* ------------------------- orders / escrow ------------------------- */

app.get('/api/admin/secondary/orders', requireAuth, requireAdmin, adminGuard, async (c) =>
  ok(c, await orders.listAllOrders(c.env)),
);

/** Confirm delivery and release the escrow to the consignor. */
app.patch(
  '/api/admin/secondary/orders/:id/delivered',
  requireAuth,
  requireAdmin,
  adminGuard,
  async (c) => {
    const id = parseOrThrow(idSchema, c.req.param('id'));
    return ok(c, await orders.releaseEscrow(c.env, id));
  },
);

/* ------------------------- panel registry ------------------------- */

app.get('/api/admin/secondary/panel', requireAuth, requireAdmin, adminGuard, async (c) =>
  ok(c, await panel.listPanelMembers(c.env)),
);

app.post('/api/admin/secondary/panel', requireAuth, requireAdmin, adminGuard, async (c) => {
  const body = parseOrThrow(panelMemberSchema, await readJson(c));
  return ok(c, await panel.createPanelMember(c.env, body), 201);
});

app.patch('/api/admin/secondary/panel/:id', requireAuth, requireAdmin, adminGuard, async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(panelMemberPatchSchema, await readJson(c));
  return ok(c, await panel.updatePanelMember(c.env, id, body));
});

app.get('/api/admin/secondary/insurers', requireAuth, requireAdmin, adminGuard, async (c) =>
  ok(c, await panel.listInsurers(c.env)),
);

app.post('/api/admin/secondary/insurers', requireAuth, requireAdmin, adminGuard, async (c) => {
  const body = parseOrThrow(insurerSchema, await readJson(c));
  return ok(c, await panel.createInsurer(c.env, body), 201);
});

app.patch('/api/admin/secondary/insurers/:id', requireAuth, requireAdmin, adminGuard, async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(insurerPatchSchema, await readJson(c));
  return ok(c, await panel.updateInsurer(c.env, id, body));
});

export default app;
