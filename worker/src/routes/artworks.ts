import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq, like, or, sql } from 'drizzle-orm';
import { initDb, getSettings, type Env } from '../db/client';
import { artworks, reviews, sellers } from '../db/schema';
import { computePricing } from '../../../shared/pricing';
import { requireAuth } from '../auth';
import { requireApprovedSeller } from '../middleware/seller';
import { ok, parseOrThrow, readJson } from '../core/http';
import { ForbiddenError, NotFoundError } from '../core/errors';
import { TOUCH_DRY_HOURS, valuationBandForPrice } from '../../../shared/taxonomy';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  medium: z.string().max(100).optional(),
  format: z.string().max(100).optional(),
  valuation: z.string().max(100).optional(),
  scale: z.string().max(100).optional(),
  availability: z.enum(['drop_01', 'collector_resale', 'b2b_staged']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).optional().default('newest'),
});

const artworkCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  mediumTier: z.string().trim().min(1).max(100),
  mediumSubvariant: z.string().max(100).optional(),
  substrate: z.string().trim().min(1).max(100),
  panelFormat: z.string().trim().min(1).max(100),
  framingState: z.string().trim().min(1).max(100),
  movementTag: z.string().trim().min(1).max(100),
  widthIn: z.number().positive(),
  heightIn: z.number().positive(),
  scaleBand: z.string().trim().min(1).max(100),
  colorPalette: z.array(z.string().max(50)).max(50).optional(),
  orientation: z.string().max(50).optional(),
  priceExpected: z.number().int().positive(),
  roundEnabled: z.boolean().optional(),
  weightKg: z.number().positive().optional(),
  dispatchLeadDays: z.number().int().min(0).max(365).optional(),
  availability: z.enum(['drop_01', 'collector_resale', 'b2b_staged']).optional(),
  imageUrl: z.string().max(2048).optional(),
  versoScanUrl: z.string().max(2048).optional(),
  creationYear: z.string().max(20).optional(),
  completionDate: z.string().max(50).optional(),
  editionDetails: z.string().max(1000).optional(),
  signatureLocation: z.string().max(200).optional(),
  storageAdvice: z.string().max(1000).optional(),
  hsnCode: z.string().max(20).optional(),
});

const artworkUpdateSchema = artworkCreateSchema.partial();

const reviewSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional(),
  reviewerName: z.string().max(100).optional(),
});

type ArtworkInput = z.infer<typeof artworkCreateSchema>;

/** Attach the seller's store name to artwork rows. */
async function withSellerNames(
  db: ReturnType<typeof initDb>,
  rows: (typeof artworks.$inferSelect)[],
): Promise<Array<typeof artworks.$inferSelect & { sellerName?: string }>> {
  const ids = [...new Set(rows.map((r) => r.sellerId))];
  if (!ids.length) return rows;
  const sellerRows = await db.select({ userId: sellers.userId, storeName: sellers.storeName }).from(sellers).all();
  const map = new Map(sellerRows.map((s) => [s.userId, s.storeName]));
  return rows.map((r) => ({ ...r, sellerName: map.get(r.sellerId) ?? 'Artist' }));
}

/** Public catalog — only live artworks. 5 filter controls + search + sort. */
app.get('/api/artworks', async (c) => {
  const db = initDb(c.env.DB);
  const query = parseOrThrow(listQuerySchema, c.req.query());

  let stmt = db.select().from(artworks).where(eq(artworks.status, 'live')).$dynamic();
  if (query.medium && query.medium !== 'all') stmt = stmt.where(eq(artworks.mediumTier, query.medium));
  if (query.format) stmt = stmt.where(eq(artworks.panelFormat, query.format));
  if (query.valuation) stmt = stmt.where(eq(artworks.valuationBand, query.valuation));
  if (query.scale) stmt = stmt.where(eq(artworks.scaleBand, query.scale));
  if (query.availability) stmt = stmt.where(eq(artworks.availability, query.availability));
  if (query.q) {
    const pattern = `%${query.q}%`;
    const searchCondition = or(like(artworks.title, pattern), like(artworks.sku, pattern));
    if (searchCondition) stmt = stmt.where(searchCondition);
  }

  let orderBy = desc(artworks.createdAt);
  if (query.sort === 'price_asc') orderBy = sql`${artworks.preGstPrice} asc`;
  if (query.sort === 'price_desc') orderBy = sql`${artworks.preGstPrice} desc`;

  const rows = await stmt.orderBy(orderBy).all();
  return ok(c, { artworks: await withSellerNames(db, rows) });
});

/** Public artwork detail + approved reviews. */
app.get('/api/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const [art] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!art) throw new NotFoundError('Artwork not found');
  const revs = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.artworkId, id), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt))
    .all();
  const [withName] = await withSellerNames(db, [art]);
  return ok(c, { artwork: withName, reviews: revs });
});

/** Seller's own artworks (all statuses). */
app.get('/api/seller/artworks', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db
    .select()
    .from(artworks)
    .where(eq(artworks.sellerId, c.get('clerkId')))
    .orderBy(desc(artworks.createdAt))
    .all();
  return ok(c, { artworks: await withSellerNames(db, rows) });
});

/** Seller creates an artwork — the server computes and stores ALL pricing. */
app.post('/api/artworks', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const body: ArtworkInput = parseOrThrow(artworkCreateSchema, await readJson(c));

  const pricing = computePricing(body.priceExpected, settings, body.roundEnabled ?? true);

  // Touch-dry advisory: lock "go live" until the medium's window has elapsed.
  let touchDryLockedUntil: string | null = null;
  if (body.completionDate) {
    const hours = TOUCH_DRY_HOURS[body.mediumTier] ?? 48;
    const done = new Date(body.completionDate).getTime();
    if (!Number.isNaN(done)) {
      touchDryLockedUntil = new Date(done + hours * 3600 * 1000).toISOString();
    }
  }

  const sku = `SKU-${Date.now().toString(36).toUpperCase()}`;
  const row = {
    sku,
    sellerId: c.get('clerkId'),
    title: body.title,
    description: body.description ?? null,
    mediumTier: body.mediumTier,
    mediumSubvariant: body.mediumSubvariant ?? null,
    substrate: body.substrate,
    panelFormat: body.panelFormat,
    framingState: body.framingState,
    movementTag: body.movementTag,
    widthIn: body.widthIn,
    heightIn: body.heightIn,
    scaleBand: body.scaleBand,
    valuationBand: valuationBandForPrice(pricing.preGstPrice),
    colorPalette: body.colorPalette ? JSON.stringify(body.colorPalette) : null,
    orientation: body.orientation ?? null,
    weightKg: body.weightKg ?? 5,
    dispatchLeadDays: body.dispatchLeadDays ?? 7,
    priceExpected: pricing.expectedEarnings,
    commissionBps: settings.commissionBps,
    roundEnabled: body.roundEnabled ?? true,
    preGstPrice: pricing.preGstPrice,
    gstRateBps: settings.gstRateBps,
    gstAmount: pricing.gstAmount,
    customerTotal: pricing.customerTotal,
    availability: body.availability ?? 'drop_01',
    status: 'live' as const,
    imageUrl: body.imageUrl ?? null,
    versoScanUrl: body.versoScanUrl ?? null,
    creationYear: body.creationYear ?? null,
    completionDate: body.completionDate ?? null,
    touchDryLockedUntil,
    editionDetails: body.editionDetails ?? null,
    signatureLocation: body.signatureLocation ?? null,
    storageAdvice: body.storageAdvice ?? null,
    hsnCode: body.hsnCode ?? '9701',
  };
  const result = await db.insert(artworks).values(row).returning();
  return ok(c, { artwork: result[0], pricing }, 201);
});

/** Seller updates an artwork (not while sold) — pricing recomputed server-side. */
app.put('/api/artworks/:id', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body: Partial<ArtworkInput> = parseOrThrow(artworkUpdateSchema, await readJson(c));
  const [existing] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Artwork not found');
  if (existing.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    throw new ForbiddenError('You do not own this artwork');
  }

  const pricing = computePricing(
    body.priceExpected ?? existing.priceExpected,
    settings,
    body.roundEnabled ?? existing.roundEnabled,
  );

  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  const strFields: (keyof ArtworkInput)[] = [
    'title', 'description', 'mediumTier', 'mediumSubvariant', 'substrate', 'panelFormat',
    'framingState', 'movementTag', 'orientation', 'imageUrl', 'versoScanUrl',
    'creationYear', 'completionDate', 'editionDetails', 'signatureLocation', 'storageAdvice', 'hsnCode',
  ];
  for (const f of strFields) {
    if (body[f] !== undefined) patch[f] = body[f] ?? null;
  }
  for (const f of ['widthIn', 'heightIn', 'weightKg', 'dispatchLeadDays'] as const) {
    if (body[f] !== undefined) patch[f] = body[f];
  }
  if (body.scaleBand !== undefined) patch.scaleBand = body.scaleBand;
  if (body.availability !== undefined) patch.availability = body.availability;
  if (body.colorPalette !== undefined) patch.colorPalette = JSON.stringify(body.colorPalette);
  patch.priceExpected = pricing.expectedEarnings;
  patch.commissionBps = settings.commissionBps;
  patch.roundEnabled = body.roundEnabled ?? existing.roundEnabled;
  patch.preGstPrice = pricing.preGstPrice;
  patch.gstRateBps = settings.gstRateBps;
  patch.gstAmount = pricing.gstAmount;
  patch.customerTotal = pricing.customerTotal;
  patch.valuationBand = valuationBandForPrice(pricing.preGstPrice);

  const result = await db.update(artworks).set(patch).where(eq(artworks.id, id)).returning();
  return ok(c, { artwork: result[0], pricing });
});

/** Seller archives an artwork. */
app.delete('/api/artworks/:id', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const [existing] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Artwork not found');
  if (existing.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    throw new ForbiddenError('You do not own this artwork');
  }
  await db.update(artworks).set({ status: 'archived', updatedAt: new Date().toISOString() }).where(eq(artworks.id, id));
  return ok(c, { ok: true });
});

/** Buyer submits a review (pending until the seller approves). */
app.post('/api/artworks/:id/reviews', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(reviewSchema, await readJson(c));
  const [art] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!art) throw new NotFoundError('Artwork not found');
  const row = await db
    .insert(reviews)
    .values({
      artworkId: id,
      reviewerId: c.get('clerkId'),
      reviewerName: body.reviewerName ?? c.get('name') ?? 'Collector',
      stars: body.stars,
      comment: body.comment ?? null,
      status: 'pending',
    })
    .returning();
  return ok(c, { review: row[0] }, 201);
});

export default app;
