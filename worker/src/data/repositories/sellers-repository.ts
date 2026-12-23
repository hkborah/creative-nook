import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { sellers, users } from '../../db/schema';
import { sellerColumns } from '../columns';

export type SellerRow = typeof sellers.$inferSelect;
export type SellerInsert = typeof sellers.$inferInsert;

/** Find a seller profile by Clerk user id. */
export async function findSellerByUserId(db: DB, userId: string): Promise<SellerRow | null> {
  const [row] = await db
    .select(sellerColumns)
    .from(sellers)
    .where(eq(sellers.userId, userId))
    .limit(1);
  return row ?? null;
}

/**
 * Atomically upsert the seller profile and promote the user to `seller`.
 * Runs as one D1 batch (single transaction).
 */
export async function upsertSellerAndPromoteUser(
  db: DB,
  values: SellerInsert,
  set: Partial<SellerInsert>,
  updatedAt: string,
): Promise<SellerRow | null> {
  const results = await db.batch([
    db.update(users).set({ role: 'seller', updatedAt }).where(eq(users.clerkId, values.userId)),
    db
      .insert(sellers)
      .values(values)
      .onConflictDoUpdate({ target: sellers.userId, set })
      .returning(sellerColumns),
  ]);
  const inserted = results[1] as SellerRow[];
  return inserted[0] ?? null;
}

/** Persist a public artist id only when the seller does not have one yet (race-safe). */
export async function setSellerArtistPublicIdIfMissing(
  db: DB,
  userId: string,
  publicId: string,
): Promise<void> {
  await db
    .update(sellers)
    .set({ artistPublicId: publicId })
    .where(and(eq(sellers.userId, userId), isNull(sellers.artistPublicId)));
}

/** Set a seller's KYC status (admin decision). */
export async function setSellerKycStatus(
  db: DB,
  userId: string,
  kycStatus: SellerRow['kycStatus'],
  updatedAt: string,
): Promise<void> {
  await db.update(sellers).set({ kycStatus, updatedAt }).where(eq(sellers.userId, userId));
}

/** All sellers, newest first. */
export async function listAllSellers(db: DB): Promise<SellerRow[]> {
  return db.select(sellerColumns).from(sellers).orderBy(desc(sellers.createdAt)).all();
}

/** Admin seller listing with joined user email/name. */
export async function listSellersWithUsers(
  db: DB,
): Promise<Array<SellerRow & { email: string; name: string }>> {
  const rows = await db
    .select({ seller: sellerColumns, email: users.email, name: users.name })
    .from(sellers)
    .leftJoin(users, eq(sellers.userId, users.clerkId))
    .orderBy(desc(sellers.createdAt))
    .all();
  return rows.map((r) => ({ ...r.seller, email: r.email ?? '', name: r.name ?? '' }));
}

/** Map of seller userId → store name (for attaching to artwork/order rows). */
export async function getSellerNames(db: DB): Promise<Map<string, string>> {
  const rows = await db
    .select({ userId: sellers.userId, storeName: sellers.storeName })
    .from(sellers)
    .all();
  return new Map(rows.map((s) => [s.userId, s.storeName]));
}
