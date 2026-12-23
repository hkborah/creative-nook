import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAuth } from '../auth';
import { requireApprovedSeller } from '../middleware/seller';
import { ok, parseOrThrow, readJson } from '../core/http';
import * as artworks from '../domain/artworks';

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
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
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

/** Public catalog — live artworks with filters + pagination. */
app.get('/api/artworks', async (c) => {
  const db = initDb(c.env.DB);
  const query = parseOrThrow(listQuerySchema, c.req.query());
  const result = await artworks.listCatalog(db, query);
  return ok(c, { artworks: result.artworks }, 200, result.meta);
});

/** Public artwork detail + approved reviews. */
app.get('/api/artworks/:id', async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await artworks.getArtworkDetail(db, id));
});

/** Seller's own artworks (all statuses). */
app.get('/api/seller/artworks', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  return ok(c, await artworks.listSellerArtworks(db, c.get('clerkId')));
});

/** Approved seller creates an artwork — the server computes and stores ALL pricing. */
app.post('/api/artworks', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const body = parseOrThrow(artworkCreateSchema, await readJson(c));
  const result = await artworks.createArtwork(db, c.env, c.get('clerkId'), body);
  return ok(c, result, 201);
});

/** Seller updates an artwork — pricing recomputed server-side. */
app.put('/api/artworks/:id', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(artworkUpdateSchema, await readJson(c));
  const result = await artworks.updateArtwork(
    db,
    c.env,
    { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
    id,
    body,
  );
  return ok(c, result);
});

/** Seller archives an artwork. */
app.delete('/api/artworks/:id', requireAuth, requireApprovedSeller, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(
    c,
    await artworks.archiveArtwork(db, { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') }, id),
  );
});

/** Buyer submits a review (pending until the seller approves). */
app.post('/api/artworks/:id/reviews', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const body = parseOrThrow(reviewSchema, await readJson(c));
  const result = await artworks.submitReview(
    db,
    { clerkId: c.get('clerkId'), name: c.get('name') },
    id,
    body,
  );
  return ok(c, result, 201);
});

export default app;
