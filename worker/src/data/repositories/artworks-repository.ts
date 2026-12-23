import { and, count, desc, eq, inArray, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { artworks } from '../../db/schema';
import { artworkColumns } from '../columns';
import { getSellerNames } from './sellers-repository';

export type ArtworkRow = typeof artworks.$inferSelect;
export type ArtworkInsert = typeof artworks.$inferInsert;

export interface CatalogFilters {
  q?: string;
  medium?: string;
  format?: string;
  valuation?: string;
  scale?: string;
  availability?: ArtworkRow['availability'];
  sort: 'newest' | 'price_asc' | 'price_desc';
}

/** Attach the seller's store name to artwork rows. */
export async function attachSellerNames(
  db: DB,
  rows: ArtworkRow[],
): Promise<Array<ArtworkRow & { sellerName: string }>> {
  if (!rows.length) return [];
  const names = await getSellerNames(db);
  return rows.map((r) => ({ ...r, sellerName: names.get(r.sellerId) ?? 'Artist' }));
}

/** Public catalog: live artworks with filters, sort and pagination. */
export async function listLiveArtworks(
  db: DB,
  filters: CatalogFilters,
  page: number,
  limit: number,
): Promise<{ rows: Array<ArtworkRow & { sellerName: string }>; total: number }> {
  const conditions: SQL[] = [eq(artworks.status, 'live'), isNull(artworks.deletedAt)];
  if (filters.medium && filters.medium !== 'all')
    conditions.push(eq(artworks.mediumTier, filters.medium));
  if (filters.format) conditions.push(eq(artworks.panelFormat, filters.format));
  if (filters.valuation) conditions.push(eq(artworks.valuationBand, filters.valuation));
  if (filters.scale) conditions.push(eq(artworks.scaleBand, filters.scale));
  if (filters.availability) conditions.push(eq(artworks.availability, filters.availability));
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    const search = or(like(artworks.title, pattern), like(artworks.sku, pattern));
    if (search) conditions.push(search);
  }
  const where = and(...conditions);
  let orderBy: SQL = desc(artworks.createdAt);
  if (filters.sort === 'price_asc') orderBy = sql`${artworks.preGstPrice} asc`;
  if (filters.sort === 'price_desc') orderBy = sql`${artworks.preGstPrice} desc`;

  const rows = await db
    .select(artworkColumns)
    .from(artworks)
    .where(where)
    .orderBy(orderBy)
    .limit(limit)
    .offset((page - 1) * limit)
    .all();
  const [{ value: total }] = await db.select({ value: count() }).from(artworks).where(where).all();
  return { rows: await attachSellerNames(db, rows), total };
}

/** Find one artwork by id. */
export async function findArtworkById(db: DB, id: number): Promise<ArtworkRow | null> {
  const [row] = await db
    .select(artworkColumns)
    .from(artworks)
    .where(and(eq(artworks.id, id), isNull(artworks.deletedAt)))
    .limit(1);
  return row ?? null;
}

/** Seller's own artworks (all statuses), newest first. */
export async function listArtworksBySeller(db: DB, sellerId: string): Promise<ArtworkRow[]> {
  return db
    .select(artworkColumns)
    .from(artworks)
    .where(and(eq(artworks.sellerId, sellerId), isNull(artworks.deletedAt)))
    .orderBy(desc(artworks.createdAt))
    .all();
}

/** Insert an artwork and return the stored row. */
export async function insertArtwork(db: DB, values: ArtworkInsert): Promise<ArtworkRow> {
  const [row] = await db.insert(artworks).values(values).returning(artworkColumns);
  return row;
}

/** Partially update an artwork and return the stored row. */
export async function updateArtwork(
  db: DB,
  id: number,
  patch: Partial<ArtworkInsert>,
): Promise<ArtworkRow | null> {
  const [row] = await db
    .update(artworks)
    .set(patch)
    .where(eq(artworks.id, id))
    .returning(artworkColumns);
  return row ?? null;
}

/** Archive (soft-remove) an artwork. */
export async function archiveArtwork(db: DB, id: number, updatedAt: string): Promise<void> {
  await db
    .update(artworks)
    .set({ status: 'archived', updatedAt, deletedAt: updatedAt })
    .where(eq(artworks.id, id));
}

/** Fetch several artworks by id (checkout selection). */
export async function findArtworksByIds(db: DB, ids: number[]): Promise<ArtworkRow[]> {
  if (!ids.length) return [];
  return db
    .select(artworkColumns)
    .from(artworks)
    .where(and(inArray(artworks.id, ids), isNull(artworks.deletedAt)))
    .all();
}

/** All artworks, newest first (admin inventory). */
export async function listAllArtworks(db: DB): Promise<ArtworkRow[]> {
  return db
    .select(artworkColumns)
    .from(artworks)
    .where(isNull(artworks.deletedAt))
    .orderBy(desc(artworks.createdAt))
    .all();
}

/** Update the rating aggregate for an artwork. */
export async function updateArtworkRating(
  db: DB,
  id: number,
  rating: number,
  ratingCount: number,
): Promise<void> {
  await db.update(artworks).set({ rating, ratingCount }).where(eq(artworks.id, id));
}
