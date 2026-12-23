import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAuth } from '../auth';
import { ok, parseOrThrow, readJson } from '../core/http';
import * as sellers from '../domain/sellers';
import * as artworks from '../domain/artworks';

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
  const result = await sellers.onboardSeller(
    db,
    { clerkId: c.get('clerkId'), name: c.get('name') },
    body,
  );
  return ok(c, result);
});

/** Seller profile for the studio. */
app.get('/api/seller/me', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await sellers.getSellerProfile(db, c.get('clerkId')));
});

/** Seller payout ledger (buyer-safe fields only). */
app.get('/api/seller/payouts', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await sellers.listSellerPayouts(db, c.get('clerkId')));
});

/** All reviews on the seller's artworks (with artwork title), newest first. */
app.get('/api/seller/reviews', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await sellers.listSellerReviews(db, c.get('clerkId')));
});

/** Seller (or admin) moderates a review on their own artwork. */
app.post('/api/reviews/:id/moderate', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(moderateSchema, await readJson(c));
  const result = await artworks.moderateReview(
    db,
    { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
    id,
    body.status,
  );
  return ok(c, result);
});

export default app;
