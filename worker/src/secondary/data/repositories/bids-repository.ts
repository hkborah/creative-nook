import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { artworks, bids, lots } from '../../db/schema';
import { bidColumns, lotColumns } from '../columns';

export type BidRow = Pick<typeof bids.$inferSelect, keyof typeof bidColumns>;
export type BidInsert = typeof bids.$inferInsert;

export async function insertBid(db: SecondaryDB, values: BidInsert): Promise<BidRow | null> {
  const [row] = await db.insert(bids).values(values).returning(bidColumns);
  return row ?? null;
}

/** Mark every earlier bid on the lot as outbid (withdrawn bids untouched). */
export async function markOtherBidsOutbid(db: SecondaryDB, lotId: number, newBidId: number) {
  return db
    .update(bids)
    .set({ status: 'outbid' })
    .where(and(eq(bids.lotId, lotId), ne(bids.id, newBidId), ne(bids.status, 'withdrawn')))
    .run();
}

/** Highest non-withdrawn bid on a lot (the bid that would win at close). */
export async function findHighestActiveBid(db: SecondaryDB, lotId: number): Promise<BidRow | null> {
  const [row] = await db
    .select(bidColumns)
    .from(bids)
    .where(and(eq(bids.lotId, lotId), ne(bids.status, 'withdrawn')))
    .orderBy(desc(bids.amountPaise), asc(bids.id))
    .limit(1);
  return row ?? null;
}

/** Full bid history for a lot, newest first (includes withdrawn rows). */
export async function listBidsForLot(db: SecondaryDB, lotId: number): Promise<BidRow[]> {
  return db
    .select(bidColumns)
    .from(bids)
    .where(eq(bids.lotId, lotId))
    .orderBy(desc(bids.placedAt), desc(bids.id))
    .all();
}

/** Every bid placed by one bidder, joined with lot + artwork context. */
export async function listBidsForBidder(db: SecondaryDB, clerkUserId: string) {
  return db
    .select({
      bid: bidColumns,
      lot: lotColumns,
      artistName: artworks.artistName,
      artworkTitle: artworks.title,
    })
    .from(bids)
    .innerJoin(lots, eq(bids.lotId, lots.id))
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .where(eq(bids.bidderClerkUserId, clerkUserId))
    .orderBy(desc(bids.placedAt), desc(bids.id))
    .all();
}

/** Mark the winning bid (used when a lot is closed). */
export async function markBidStatus(db: SecondaryDB, bidId: number, status: string) {
  return db.update(bids).set({ status }).where(eq(bids.id, bidId)).run();
}
