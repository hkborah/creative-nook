import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import { initDb, type Env } from '../db/client';
import { artworks, payouts, reviews, sellers, users } from '../db/schema';
import { requireAuth } from '../auth';

const app = new Hono<{ Bindings: Env }>();

interface SellerInput {
  storeName: string;
  bio?: string;
  pickupAddress?: string;
  pickupCity?: string;
  pickupState?: string;
  pickupPincode?: string;
  pickupContactPerson?: string;
  pickupContactPhone?: string;
  billingSameAsDispatch?: boolean;
  billingAddress?: string;
  billingCity?: string;
  billingState?: string;
  billingPincode?: string;
  hasGst?: boolean;
  gstNumber?: string;
  legalBusinessName?: string;
  panNumber?: string;
  accountName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankName?: string;
  sellerAgreementAccepted?: boolean;
}

/** Seller onboarding — creates the seller record and upgrades the user role. */
app.post('/api/seller/onboard', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as SellerInput;
  if (!body.storeName) return c.json({ error: 'Store name is required' }, 400);
  if (body.hasGst && !body.gstNumber) return c.json({ error: 'GSTIN is required when GST is declared' }, 400);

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
      hasGst: body.hasGst ?? true,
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
        hasGst: body.hasGst ?? true,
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

  return c.json({ seller: (await db.select().from(sellers).where(eq(sellers.userId, c.get('clerkId'))).limit(1))[0] });
});

/** Seller profile for the studio. */
app.get('/api/seller/me', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, c.get('clerkId'))).limit(1);
  return c.json({ seller: seller ?? null });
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
  return c.json({ payouts: rows });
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
  return c.json({ reviews: rows });
});

/** Seller (or admin) moderates a review on their own artwork. */
app.post('/api/reviews/:id/moderate', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = Number(c.req.param('id'));
  const body = (await c.req.json()) as { status?: 'approved' | 'rejected' };
  if (body.status !== 'approved' && body.status !== 'rejected') {
    return c.json({ error: 'Status must be approved or rejected' }, 400);
  }
  const [row] = await db
    .select({ review: reviews, artwork: artworks })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .where(eq(reviews.id, id))
    .limit(1);
  if (!row) return c.json({ error: 'Not found' }, 404);
  if (row.artwork.sellerId !== c.get('clerkId') && !c.get('isAdmin')) {
    return c.json({ error: 'Forbidden' }, 403);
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
  return c.json({ ok: true });
});

export default app;
