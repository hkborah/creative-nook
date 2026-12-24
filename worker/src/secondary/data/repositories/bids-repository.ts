import { and, asc, desc, eq, ne, or, sql } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { artworks, bids, lots } from '../../db/schema';
import { bidColumns, lotColumns } from '../columns';

export type BidRow = Pick<typeof bids.$inferSelect, keyof typeof bidColumns>;
export type BidInsert = typeof bids.$inferInsert;

export async function insertBid(db: SecondaryDB, values: BidInsert): Promise<BidRow | null> {
  const [row] = await db.insert(bids).values(values).returning(bidColumns);
  return row ?? null;
}

/**
 * Mark lower bids on the lot as outbid (withdrawn bids untouched). Higher bids
 * placed concurrently are never downgraded.
 */
export async function markLowerBidsOutbid(
  db: SecondaryDB,
  lotId: number,
  newBid: { id: number; amountPaise: number },
) {
  return db
    .update(bids)
    .set({ status: 'outbid' })
    .where(
      and(
        eq(bids.lotId, lotId),
        ne(bids.id, newBid.id),
        ne(bids.status, 'withdrawn'),
        or(
          sql`${bids.amountPaise} < ${newBid.amountPaise}`,
          and(eq(bids.amountPaise, newBid.amountPaise), sql`${bids.id} < ${newBid.id}`),
        ),
      ),
    )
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

/**
 * Atomically insert a bid only if it meets the lot's live minimum
 * (opening bid, or standing highest + increment). The eligibility check runs
 * inside the single INSERT ... SELECT statement so concurrent bids cannot
 * bypass the increment.
 */
export async function insertBidIfEligible(
  db: SecondaryDB,
  input: {
    lotId: number;
    bidderClerkUserId: string;
    bidderName: string | null;
    amountPaise: number;
  },
): Promise<boolean> {
  const result = await db.run(sql`
    INSERT INTO bids (lot_id, bidder_clerk_user_id, bidder_name, amount_paise, status)
    SELECT ${input.lotId}, ${input.bidderClerkUserId}, ${input.bidderName}, ${input.amountPaise}, 'active'
    WHERE EXISTS (
      SELECT 1 FROM lots l
      WHERE l.id = ${input.lotId}
        AND l.status = 'live'
        AND (
          l.closes_at IS NULL
          OR (julianday(l.closes_at) IS NOT NULL AND julianday('now') <= julianday(l.closes_at))
        )
        AND ${input.amountPaise} >= COALESCE(
          (SELECT MAX(b.amount_paise) FROM bids b WHERE b.lot_id = l.id AND b.status != 'withdrawn'),
          l.base_price_paise
        ) + CASE
          WHEN EXISTS (SELECT 1 FROM bids b2 WHERE b2.lot_id = l.id AND b2.status != 'withdrawn')
          THEN l.bid_increment_paise
          ELSE 0
        END
    )
  `);
  return (result.meta?.changes ?? 0) > 0;
}

/** Latest bid matching a bidder, lot and amount (used right after a conditional insert). */
export async function findLatestBidForAmount(
  db: SecondaryDB,
  lotId: number,
  bidderClerkUserId: string,
  amountPaise: number,
): Promise<BidRow | null> {
  const [row] = await db
    .select(bidColumns)
    .from(bids)
    .where(
      and(
        eq(bids.lotId, lotId),
        eq(bids.bidderClerkUserId, bidderClerkUserId),
        eq(bids.amountPaise, amountPaise),
      ),
    )
    .orderBy(desc(bids.id))
    .limit(1);
  return row ?? null;
}
