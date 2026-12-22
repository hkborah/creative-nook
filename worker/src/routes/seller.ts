import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { initDb, type Env } from '../db/client';
import { artworks, payouts, reviews, sellers, users } from '../db/schema';
import { requireAuth } from '../auth';
import { ok, parseOrThrow, readJson } from '../core/http';
import { ForbiddenError, NotFoundError, ValidationError } from '../core/errors';

const app = new Hono<{ Bindings: Env }>();

const sellerOnboardSchema = z.object({
  storeName: z.string().trim().min(1).max(200),
  bio: z.string().max(2000).optional(),
  pickupAddress: z.string().max(500).optional(),
  pickupCity: z.string().max(120).optional(),
  pickupState: z.string().max(120).optional(),
  pickupPincode: z.string().max(12).optional(),
  pickupContactPerson: z.string().max(200).optional(),
  pickupContactPhone: z.string().max(30).optional(),
  billingSameAsDispatch: z.boolean().optional(),
  billingAddress: z.string().max(500).optional(),
  billingCity: z.string().max(120).optional(),
  billingState: z.string().max(120).optional(),
  billingPincode: z.string().max(12).optional(),
  hasGst: z.boolean().optional(),
  gstNumber: z.string().max(20).optional(),
  legalBusinessName: z.string().max(200).optional(),
  panNumber: z.string().max(20).optional(),
  accountName: z.string().max(200).optional(),
  accountNumber: z.string().max(40).optional(),
  ifsc: z.string().max(20).optional(),
  bankName: z.string().max(200).optional(),
  sellerAgreementAccepted: z.boolean().optional(),
});

const moderateSchema = z.object({ status: z.enum(['approved', 'rejected']) });
const idSchema = z.coerce.number().int().positive();

/** Seller onboarding — creates the seller record and upgrades the user role. */
app.post('/api/seller/onboard', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(sellerOnboardSchema, await readJson(c));
  const hasGst = body.hasGst ?? true;
  if (hasGst && !body.gstNumber) {
    throw new ValidationError('GSTIN is required when GST is declared', 'GSTIN_REQUIRED');
  }

  const billingSameAsDispatch = body.billingSameAsDispatch ?? true;
  await db
    .insert(sellers)
    .values({
      userId: c.get('clerkId'),
      storeName: body.storeName,
      bio: body.bio ?? null,
      pickupAddress: body.pickupAddress ?? null,
      pickupCity: body.pickupCity ?? null,
      pickupState: body.pickupState ?? null,
      pickupPincode: body.pickupPincode ?? null,
      pickupContactPerson: body.pickupContactPerson ?? (c.get('name') || null),
      pickupContactPhone: body.pickupContactPhone ?? null,
      billingSameAsDispatch,
      billingAddress: billingSameAsDispatch ? body.pickupAddress ?? null : body.billingAddress ?? null,
      billingCity: billingSameAsDispatch ? body.pickupCity ?? null : body.billingCity ?? null,
      billingState: billingSameAsDispatch ? body.pickupState ?? null : body.billingState ?? null,
      billingPincode: billingSameAsDispatch ? body.pickupPincode ?? null : body.billingPincode ?? null,
      hasGst,
      gstNumber: body.gstNumber ?? null,
      legalBusinessName: body.legalBusinessName ?? null,
      panNumber: body.panNumber ?? null,
      accountName: body.accountName ?? null,
      accountNumber: body.accountNumber ?? null,
      ifsc: body.ifsc ?? null,
      bankName: body.bankName ?? null,
      sellerAgreementAccepted: body.sellerAgreementAccepted ?? false,
      kycStatus: 'pending',
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: sellers.userId,
      set: {
        storeName: body.storeName,
        bio: body.bio ?? null,
        pickupAddress: body.pickupAddress ?? null,
        pickupCity: body.pickupCity ?? null,
        pickupState: body.pickupState ?? null,
        pickupPincode: body.pickupPincode ?? null,
        hasGst,
        gstNumber: body.gstNumber ?? null,
        legalBusinessName: body.legalBusinessName ?? null,
        panNumber: body.panNumber ?? null,
        accountName: body.accountName ?? null,
        accountNumber: body.accountNumber ?? null,
        ifsc: body.ifsc ?? null,
        bankName: body.bankName ?? null,
        sellerAgreementAccepted: body.sellerAgreementAccepted ?? false,
        updatedAt: new Date().toISOString(),
      },
    })
    .returning();

  await db
    .update(users)
    .set({ role: 'seller', updatedAt: new Date().toISOString() })
    .where(eq(users.clerkId, c.get('clerkId')));

  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, c.get('clerkId'))).limit(1);
  return ok(c, { seller });
});

/** Seller profile for the studio. */
app.get('/api/seller/me', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, c.get('clerkId'))).limit(1);
  return ok(c, { seller: seller ?? null });
});

/** Seller payout ledger (buyer-safe fields only). */
app.get('/api/seller/payouts', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const rows = await db
    .select()
    .from(payouts)
    .where(eq(payouts.sellerId, c.get('clerkId')))
    .orderBy(desc(payouts.createdAt))
    .all();
  return ok(c, { payouts: rows });
});

/** All reviews on the seller's artworks (with artwork title), newest first. */
app.get('/api/seller/reviews', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const me = c.get('clerkId');
  const rows = await db
    .select({ review: reviews, artworkTitle: artworks.title })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .where(eq(artworks.sellerId, me))
    .orderBy(desc(reviews.createdAt))
    .all();
  return ok(c, { reviews: rows });
});

/** Seller (or admin) moderates a review on their own artwork. */
app.post('/api/reviews/:id/moderate', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(moderateSchema, await readJson(c));
  const [row] = await db
    .select({ review: reviews, artwork: artworks })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .where(eq(reviews.id, id))
    .limit(1);
  if (!row) throw new NotFoundError('Review not found');
  if (row.artwork.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    throw new ForbiddenError('Forbidden');
  }
  await db.update(reviews).set({ status: body.status }).where(eq(reviews.id, id));

  // Recompute the artwork's rating aggregate from approved reviews.
  const approved = await db
    .select({ stars: reviews.stars })
    .from(reviews)
    .where(and(eq(reviews.artworkId, row.artwork.id), eq(reviews.status, 'approved')))
    .all();
  const avg10 = approved.length
    ? Math.round((approved.reduce((s, r) => s + r.stars, 0) / approved.length) * 10)
    : 0;
  await db
    .update(artworks)
    .set({ rating: avg10, ratingCount: approved.length })
    .where(eq(artworks.id, row.artwork.id));
  return ok(c, { ok: true });
});

export default app;
