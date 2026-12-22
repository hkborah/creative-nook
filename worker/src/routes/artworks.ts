import { Hono } from 'hono';
import { and, desc, eq, like, or, sql } from 'drizzle-orm';
import { initDb, getSettings, type Env } from '../db/client';
import { artworks, reviews, sellers } from '../db/schema';
import { computePricing } from '../../../shared/pricing';
import { requireAuth } from '../auth';
import { TOUCH_DRY_HOURS, valuationBandForPrice } from '../../../shared/taxonomy';

const app = new Hono<{ Bindings: Env }>();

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
  const q = c.req.query('q');
  const medium = c.req.query('medium');
  const format = c.req.query('format');
  const valuation = c.req.query('valuation');
  const scale = c.req.query('scale');
  const availability = c.req.query('availability');
  const sort = c.req.query('sort') ?? 'newest';

  let query = db.select().from(artworks).where(eq(artworks.status, 'live')).$dynamic();
  if (medium && medium !== 'all') query = query.where(eq(artworks.mediumTier, medium));
  if (format) query = query.where(eq(artworks.panelFormat, format));
  if (valuation) query = query.where(eq(artworks.valuationBand, valuation));
  if (scale) query = query.where(eq(artworks.scaleBand, scale));
  if (availability) {
    query = query.where(
      eq(artworks.availability, availability as 'drop_01' | 'collector_resale' | 'b2b_staged'),
    );
  }
  if (q) query = query.where(or(like(artworks.title, `%${q}%`), like(artworks.sku, `%${q}%`))!);

  let orderBy = desc(artworks.createdAt);
  if (sort === 'price_asc') orderBy = sql`${artworks.preGstPrice} asc`;
  if (sort === 'price_desc') orderBy = sql`${artworks.preGstPrice} desc`;

  const rows = await query.orderBy(orderBy).all();
  return c.json({ artworks: await withSellerNames(db, rows) });
});

/** Public artwork detail + approved reviews. */
app.get('/api/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return c.json({ error: 'Invalid artwork id' }, 400);
  const [art] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!art) return c.json({ error: 'Not found' }, 404);
  const revs = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.artworkId, id), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt))
    .all();
  const [withName] = await withSellerNames(db, [art]);
  return c.json({ artwork: withName, reviews: revs });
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
  return c.json({ artworks: await withSellerNames(db, rows) });
});

interface ArtworkInput {
  title: string;
  description?: string;
  mediumTier: string;
  mediumSubvariant?: string;
  substrate: string;
  panelFormat: string;
  framingState: string;
  movementTag: string;
  widthIn: number;
  heightIn: number;
  scaleBand: string;
  colorPalette?: string[];
  orientation?: string;
  priceExpected: number; // PAISE — seller's expected earnings
  roundEnabled: boolean;
  weightKg?: number;
  dispatchLeadDays?: number;
  availability?: 'drop_01' | 'collector_resale' | 'b2b_staged';
  imageUrl?: string;
  versoScanUrl?: string;
  creationYear?: string;
  completionDate?: string;
  editionDetails?: string;
  signatureLocation?: string;
  storageAdvice?: string;
  hsnCode?: string;
}

/** Seller creates an artwork — the server computes and stores ALL pricing. */
app.post('/api/artworks', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const body = (await c.req.json()) as ArtworkInput;

  if (!body.title || !body.mediumTier || !body.substrate || !body.panelFormat || !body.framingState || !body.movementTag) {
    return c.json({ error: 'Missing required taxonomy fields' }, 400);
  }
  if (!body.widthIn || !body.heightIn || !body.scaleBand) {
    return c.json({ error: 'Missing dimensions or scale band' }, 400);
  }
  if (!Number.isFinite(body.priceExpected) || body.priceExpected <= 0) {
    return c.json({ error: 'Expected earnings must be a positive amount' }, 400);
  }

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
  return c.json({ artwork: result[0], pricing }, 201);
});

/** Seller updates an artwork (not while sold) — pricing recomputed server-side. */
app.put('/api/artworks/:id', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const id = Number(c.req.param('id'));
  const body = (await c.req.json()) as Partial<ArtworkInput>;
  const [existing] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    return c.json({ error: 'Forbidden' }, 403);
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
  return c.json({ artwork: result[0], pricing });
});

/** Seller archives an artwork. */
app.delete('/api/artworks/:id', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  const [existing] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  await db.update(artworks).set({ status: 'archived', updatedAt: new Date().toISOString() }).where(eq(artworks.id, id));
  return c.json({ ok: true });
});

/** Buyer submits a review (pending until the seller approves). */
app.post('/api/artworks/:id/reviews', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  const body = (await c.req.json()) as { stars: number; comment?: string; reviewerName?: string };
  if (!Number.isFinite(body.stars) || body.stars < 1 || body.stars > 5) {
    return c.json({ error: 'Stars must be between 1 and 5' }, 400);
  }
  const [art] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!art) return c.json({ error: 'Not found' }, 404);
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
  return c.json({ review: row[0] }, 201);
});

export default app;
