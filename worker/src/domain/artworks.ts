import type { DB, Env } from '../db/client';
import * as artworksRepo from '../data/repositories/artworks-repository';
import * as reviewsRepo from '../data/repositories/reviews-repository';
import { readSettings } from '../data/repositories/settings-repository';
import { computePricing } from '../../../shared/pricing';
import { TOUCH_DRY_HOURS, valuationBandForPrice } from '../../../shared/taxonomy';
import { ForbiddenError, NotFoundError } from '../core/errors';
import { logger } from '../core/logger';

export type ArtworkRow = artworksRepo.ArtworkRow;

export interface CatalogQuery {
  q?: string;
  medium?: string;
  format?: string;
  valuation?: string;
  scale?: string;
  availability?: ArtworkRow['availability'];
  sort: 'newest' | 'price_asc' | 'price_desc';
  page: number;
  limit: number;
}

export interface ArtworkCreateInput {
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
  priceExpected: number;
  roundEnabled?: boolean;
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

export type ArtworkUpdateInput = Partial<ArtworkCreateInput>;

export interface ArtworkActor {
  clerkId: string;
  isAdmin: boolean;
}

/** Public catalog (live artworks) with filters + pagination metadata. */
export async function listCatalog(db: DB, query: CatalogQuery) {
  const { rows, total } = await artworksRepo.listLiveArtworks(db, query, query.page, query.limit);
  return {
    artworks: rows,
    meta: { page: query.page, limit: query.limit, total },
  };
}

/** Public artwork detail + approved reviews. */
export async function getArtworkDetail(db: DB, id: number) {
  const art = await artworksRepo.findArtworkById(db, id);
  if (!art) throw new NotFoundError('Artwork not found');
  const reviews = await reviewsRepo.listApprovedReviewsForArtwork(db, id);
  const [withName] = await artworksRepo.attachSellerNames(db, [art]);
  return { artwork: withName, reviews };
}

/** Seller's own artworks (all statuses). */
export async function listSellerArtworks(db: DB, sellerId: string) {
  const rows = await artworksRepo.listArtworksBySeller(db, sellerId);
  return { artworks: await artworksRepo.attachSellerNames(db, rows) };
}

/** Create an artwork — the server computes and stores ALL pricing. */
export async function createArtwork(db: DB, env: Env, sellerId: string, input: ArtworkCreateInput) {
  const settings = await readSettings(db, env);
  const pricing = computePricing(input.priceExpected, settings, input.roundEnabled ?? true);

  // Touch-dry advisory: lock "go live" until the medium's window has elapsed.
  let touchDryLockedUntil: string | null = null;
  if (input.completionDate) {
    const hours = TOUCH_DRY_HOURS[input.mediumTier] ?? 48;
    const done = new Date(input.completionDate).getTime();
    if (!Number.isNaN(done)) {
      touchDryLockedUntil = new Date(done + hours * 3600 * 1000).toISOString();
    }
  }

  const sku = `SKU-${Date.now().toString(36).toUpperCase()}`;
  const artwork = await artworksRepo.insertArtwork(db, {
    sku,
    sellerId,
    title: input.title,
    description: input.description ?? null,
    mediumTier: input.mediumTier,
    mediumSubvariant: input.mediumSubvariant ?? null,
    substrate: input.substrate,
    panelFormat: input.panelFormat,
    framingState: input.framingState,
    movementTag: input.movementTag,
    widthIn: input.widthIn,
    heightIn: input.heightIn,
    scaleBand: input.scaleBand,
    valuationBand: valuationBandForPrice(pricing.preGstPrice),
    colorPalette: input.colorPalette ? JSON.stringify(input.colorPalette) : null,
    orientation: input.orientation ?? null,
    weightKg: input.weightKg ?? 5,
    dispatchLeadDays: input.dispatchLeadDays ?? 7,
    priceExpected: pricing.expectedEarnings,
    commissionBps: settings.commissionBps,
    roundEnabled: input.roundEnabled ?? true,
    preGstPrice: pricing.preGstPrice,
    gstRateBps: settings.gstRateBps,
    gstAmount: pricing.gstAmount,
    customerTotal: pricing.customerTotal,
    availability: input.availability ?? 'drop_01',
    status: 'live',
    imageUrl: input.imageUrl ?? null,
    versoScanUrl: input.versoScanUrl ?? null,
    creationYear: input.creationYear ?? null,
    completionDate: input.completionDate ?? null,
    touchDryLockedUntil,
    editionDetails: input.editionDetails ?? null,
    signatureLocation: input.signatureLocation ?? null,
    storageAdvice: input.storageAdvice ?? null,
    hsnCode: input.hsnCode ?? '9701',
  });
  return { artwork, pricing };
}

/** Update an artwork — pricing recomputed server-side; ownership enforced. */
export async function updateArtwork(
  db: DB,
  env: Env,
  actor: ArtworkActor,
  id: number,
  input: ArtworkUpdateInput,
) {
  const existing = await artworksRepo.findArtworkById(db, id);
  if (!existing) throw new NotFoundError('Artwork not found');
  if (existing.sellerId !== actor.clerkId && !actor.isAdmin) {
    throw new ForbiddenError('You do not own this artwork');
  }

  const settings = await readSettings(db, env);
  const pricing = computePricing(
    input.priceExpected ?? existing.priceExpected,
    settings,
    input.roundEnabled ?? existing.roundEnabled,
  );

  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  const strFields: (keyof ArtworkCreateInput)[] = [
    'title',
    'description',
    'mediumTier',
    'mediumSubvariant',
    'substrate',
    'panelFormat',
    'framingState',
    'movementTag',
    'orientation',
    'imageUrl',
    'versoScanUrl',
    'creationYear',
    'completionDate',
    'editionDetails',
    'signatureLocation',
    'storageAdvice',
    'hsnCode',
  ];
  for (const f of strFields) {
    if (input[f] !== undefined) patch[f] = input[f] ?? null;
  }
  for (const f of ['widthIn', 'heightIn', 'weightKg', 'dispatchLeadDays'] as const) {
    if (input[f] !== undefined) patch[f] = input[f];
  }
  if (input.scaleBand !== undefined) patch.scaleBand = input.scaleBand;
  if (input.availability !== undefined) patch.availability = input.availability;
  if (input.colorPalette !== undefined) patch.colorPalette = JSON.stringify(input.colorPalette);
  patch.priceExpected = pricing.expectedEarnings;
  patch.commissionBps = settings.commissionBps;
  patch.roundEnabled = input.roundEnabled ?? existing.roundEnabled;
  patch.preGstPrice = pricing.preGstPrice;
  patch.gstRateBps = settings.gstRateBps;
  patch.gstAmount = pricing.gstAmount;
  patch.customerTotal = pricing.customerTotal;
  patch.valuationBand = valuationBandForPrice(pricing.preGstPrice);

  const artwork = await artworksRepo.updateArtwork(db, id, patch);
  return { artwork, pricing };
}

/** Archive (soft-remove) an artwork; ownership enforced. */
export async function archiveArtwork(db: DB, actor: ArtworkActor, id: number) {
  const existing = await artworksRepo.findArtworkById(db, id);
  if (!existing) throw new NotFoundError('Artwork not found');
  if (existing.sellerId !== actor.clerkId && !actor.isAdmin) {
    throw new ForbiddenError('You do not own this artwork');
  }
  await artworksRepo.archiveArtwork(db, id, new Date().toISOString());
  return { ok: true };
}

export interface ReviewInput {
  stars: number;
  comment?: string;
  reviewerName?: string;
}

/** Buyer submits a pending review for an artwork. */
export async function submitReview(
  db: DB,
  actor: { clerkId: string; name: string },
  artworkId: number,
  input: ReviewInput,
) {
  const art = await artworksRepo.findArtworkById(db, artworkId);
  if (!art) throw new NotFoundError('Artwork not found');
  const review = await reviewsRepo.insertReview(db, {
    artworkId,
    reviewerId: actor.clerkId,
    reviewerName: input.reviewerName ?? actor.name ?? 'Collector',
    stars: input.stars,
    comment: input.comment ?? null,
    status: 'pending',
  });
  return { review };
}

/** Seller/admin moderates a review and recomputes the artwork rating. */
export async function moderateReview(
  db: DB,
  actor: { clerkId: string; isAdmin: boolean },
  reviewId: number,
  status: 'approved' | 'rejected',
) {
  const row = await reviewsRepo.findReviewWithArtwork(db, reviewId);
  if (!row) throw new NotFoundError('Review not found');
  if (row.artwork.sellerId !== actor.clerkId && !actor.isAdmin) {
    throw new ForbiddenError('Forbidden');
  }
  try {
    await reviewsRepo.updateReviewStatus(db, reviewId, status);
    const stars = await reviewsRepo.listApprovedStars(db, row.artwork.id);
    const avg10 = stars.length
      ? Math.round((stars.reduce((s, n) => s + n, 0) / stars.length) * 10)
      : 0;
    await artworksRepo.updateArtworkRating(db, row.artwork.id, avg10, stars.length);
  } catch (err) {
    logger.error('Review moderation failed', {
      reviewId,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
  return { ok: true };
}
