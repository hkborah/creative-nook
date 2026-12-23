import { and, desc, eq } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { artworks, reviews } from '../../db/schema';
import { artworkColumns, reviewColumns } from '../columns';

export type ReviewRow = typeof reviews.$inferSelect;
export type ReviewInsert = typeof reviews.$inferInsert;

/** Approved reviews for an artwork, newest first. */
export async function listApprovedReviewsForArtwork(
  db: DB,
  artworkId: number,
): Promise<ReviewRow[]> {
  return db
    .select(reviewColumns)
    .from(reviews)
    .where(and(eq(reviews.artworkId, artworkId), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt))
    .all();
}

/** All reviews on a seller's artworks, with artwork title. */
export async function listReviewsBySeller(
  db: DB,
  sellerId: string,
): Promise<Array<{ review: ReviewRow; artworkTitle: string }>> {
  return db
    .select({ review: reviewColumns, artworkTitle: artworks.title })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .where(eq(artworks.sellerId, sellerId))
    .orderBy(desc(reviews.createdAt))
    .all();
}

/** All reviews with artwork title (admin). */
export async function listAllReviewsWithArtwork(
  db: DB,
): Promise<Array<{ review: ReviewRow; artworkTitle: string }>> {
  return db
    .select({ review: reviewColumns, artworkTitle: artworks.title })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .orderBy(desc(reviews.createdAt))
    .all();
}

/** All reviews (used for admin stats). */
export async function listAllReviews(db: DB): Promise<ReviewRow[]> {
  return db.select(reviewColumns).from(reviews).all();
}

/** Insert a pending review. */
export async function insertReview(db: DB, values: ReviewInsert): Promise<ReviewRow> {
  const [row] = await db.insert(reviews).values(values).returning(reviewColumns);
  return row;
}

/** Review joined with its artwork (moderation ownership checks). */
export async function findReviewWithArtwork(
  db: DB,
  reviewId: number,
): Promise<{ review: ReviewRow; artwork: typeof artworks.$inferSelect } | null> {
  const [row] = await db
    .select({ review: reviewColumns, artwork: artworkColumns })
    .from(reviews)
    .innerJoin(artworks, eq(reviews.artworkId, artworks.id))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  return row ?? null;
}

/** Set a review's moderation status. */
export async function updateReviewStatus(
  db: DB,
  id: number,
  status: ReviewRow['status'],
): Promise<void> {
  await db.update(reviews).set({ status }).where(eq(reviews.id, id));
}

/** Stars of all approved reviews for re-computing the artwork rating. */
export async function listApprovedStars(db: DB, artworkId: number): Promise<number[]> {
  const rows = await db
    .select({ stars: reviews.stars })
    .from(reviews)
    .where(and(eq(reviews.artworkId, artworkId), eq(reviews.status, 'approved')))
    .all();
  return rows.map((r) => r.stars);
}
