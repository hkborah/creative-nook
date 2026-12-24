import { and, desc, eq } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { artworks, bids, consignors, lots, orders } from '../../db/schema';
import { orderColumns } from '../columns';

export type OrderRow = Pick<typeof orders.$inferSelect, keyof typeof orderColumns>;
export type OrderInsert = typeof orders.$inferInsert;

export async function insertOrder(db: SecondaryDB, values: OrderInsert): Promise<OrderRow | null> {
  const [row] = await db.insert(orders).values(values).returning(orderColumns);
  return row ?? null;
}

export async function findOrderById(db: SecondaryDB, id: number): Promise<OrderRow | null> {
  const [row] = await db.select(orderColumns).from(orders).where(eq(orders.id, id)).limit(1);
  return row ?? null;
}

export async function findOrderByLotId(db: SecondaryDB, lotId: number): Promise<OrderRow | null> {
  const [row] = await db.select(orderColumns).from(orders).where(eq(orders.lotId, lotId)).limit(1);
  return row ?? null;
}

export async function listOrdersForBuyer(db: SecondaryDB, clerkUserId: string) {
  return db
    .select({
      ...orderColumns,
      lotNo: lots.lotNo,
      artistName: artworks.artistName,
      artworkTitle: artworks.title,
    })
    .from(orders)
    .innerJoin(lots, eq(orders.lotId, lots.id))
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .where(eq(orders.buyerClerkUserId, clerkUserId))
    .orderBy(desc(orders.id))
    .all();
}

export async function listAllOrders(db: SecondaryDB) {
  return db
    .select({
      ...orderColumns,
      lotNo: lots.lotNo,
      artistName: artworks.artistName,
      artworkTitle: artworks.title,
      consignorName: consignors.name,
      consignorEmail: consignors.email,
    })
    .from(orders)
    .innerJoin(lots, eq(orders.lotId, lots.id))
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .leftJoin(consignors, eq(lots.consignorId, consignors.id))
    .orderBy(desc(orders.id))
    .all();
}

export async function updateOrder(
  db: SecondaryDB,
  id: number,
  values: Partial<OrderInsert>,
): Promise<OrderRow | null> {
  const [row] = await db
    .update(orders)
    .set(values)
    .where(eq(orders.id, id))
    .returning(orderColumns);
  return row ?? null;
}

/**
 * Finalize a paid checkout in one batch: order → paid + escrow funded,
 * lot → sold, the buyer's bids on that lot → winning.
 */
export async function applyPaymentFinalizedBatch(
  db: SecondaryDB,
  input: { orderId: number; lotId: number; bidderClerkUserId: string },
) {
  await db.batch([
    db
      .update(orders)
      .set({ paymentStatus: 'paid', escrowStatus: 'funded' })
      .where(eq(orders.id, input.orderId)),
    db.update(lots).set({ status: 'sold' }).where(eq(lots.id, input.lotId)),
    db
      .update(bids)
      .set({ status: 'winning' })
      .where(and(eq(bids.lotId, input.lotId), eq(bids.bidderClerkUserId, input.bidderClerkUserId))),
  ]);
}

/** Release escrow after confirmed delivery: records commission and consignor settlement. */
export async function applyEscrowRelease(
  db: SecondaryDB,
  orderId: number,
  input: { sellerCommissionPaise: number; netToConsignorPaise: number; settledAt: string },
) {
  const [row] = await db
    .update(orders)
    .set({
      escrowStatus: 'released',
      sellerCommissionPaise: input.sellerCommissionPaise,
      netToConsignorPaise: input.netToConsignorPaise,
      settledAt: input.settledAt,
    })
    .where(eq(orders.id, orderId))
    .returning(orderColumns);
  return row ?? null;
}

/** Find the escrow order by its Razorpay order id (webhook payment capture). */
export async function findOrderByPaymentRef(
  db: SecondaryDB,
  paymentRef: string,
): Promise<OrderRow | null> {
  const [row] = await db
    .select(orderColumns)
    .from(orders)
    .where(eq(orders.paymentRef, paymentRef))
    .limit(1);
  return row ?? null;
}
