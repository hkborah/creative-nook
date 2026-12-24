import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { artworks, invoices, orders, payouts, sequences } from '../../db/schema';
import { invoiceColumns, orderColumns, payoutColumns } from '../columns';

export type OrderRow = typeof orders.$inferSelect;
export type OrderInsert = typeof orders.$inferInsert;
export type InvoiceRow = typeof invoices.$inferSelect;
export type InvoiceInsert = typeof invoices.$inferInsert;
export type PayoutRow = typeof payouts.$inferSelect;
export type PayoutInsert = typeof payouts.$inferInsert;

/* ---------- orders ---------- */

/** Insert several pending orders in a single statement (atomic). */
export async function insertOrdersBatch(db: DB, rows: OrderInsert[]): Promise<OrderRow[]> {
  if (!rows.length) return [];
  return db.insert(orders).values(rows).returning(orderColumns);
}

/** Orders belonging to a Razorpay order id. */
export async function findOrdersByRazorpayOrderId(
  db: DB,
  razorpayOrderId: string,
): Promise<OrderRow[]> {
  return db
    .select(orderColumns)
    .from(orders)
    .where(eq(orders.razorpayOrderId, razorpayOrderId))
    .all();
}

/** Find one order by id. */
export async function findOrderById(db: DB, id: number): Promise<OrderRow | null> {
  const [row] = await db.select(orderColumns).from(orders).where(eq(orders.id, id)).limit(1);
  return row ?? null;
}

/** Find one order by AWB (Shiprocket webhook). */
export async function findOrderByAwb(db: DB, awb: string): Promise<OrderRow | null> {
  const [row] = await db.select(orderColumns).from(orders).where(eq(orders.awb, awb)).limit(1);
  return row ?? null;
}

/** Latest paid order for an artwork (source of the CoA sale reference/date). */
export async function findPaidOrderByArtworkId(
  db: DB,
  artworkId: number,
): Promise<OrderRow | null> {
  const [row] = await db
    .select(orderColumns)
    .from(orders)
    .where(and(eq(orders.artworkId, artworkId), eq(orders.paymentStatus, 'paid')))
    .orderBy(desc(orders.createdAt))
    .limit(1);
  return row ?? null;
}

/** Orders where the user is either buyer or seller, newest first. */
export async function listOrdersForUser(db: DB, userId: string): Promise<OrderRow[]> {
  return db
    .select(orderColumns)
    .from(orders)
    .where(or(eq(orders.buyerId, userId), eq(orders.sellerId, userId)))
    .orderBy(desc(orders.createdAt))
    .all();
}

/** All orders, newest first (admin). */
export async function listAllOrders(db: DB): Promise<OrderRow[]> {
  return db.select(orderColumns).from(orders).orderBy(desc(orders.createdAt)).all();
}

/** Partial update of a single order. */
export async function updateOrder(db: DB, id: number, patch: Partial<OrderInsert>): Promise<void> {
  await db.update(orders).set(patch).where(eq(orders.id, id));
}

/** Update all orders belonging to a Razorpay order id. */
export async function updateOrdersByRazorpayOrderId(
  db: DB,
  razorpayOrderId: string,
  patch: Partial<OrderInsert>,
): Promise<void> {
  await db.update(orders).set(patch).where(eq(orders.razorpayOrderId, razorpayOrderId));
}

/** Mark pending orders for a Razorpay order as failed. */
export async function markPendingOrdersFailed(db: DB, razorpayOrderId: string): Promise<void> {
  await db
    .update(orders)
    .set({ paymentStatus: 'failed' })
    .where(and(eq(orders.razorpayOrderId, razorpayOrderId), eq(orders.paymentStatus, 'pending')));
}

/**
 * Atomic payment finalization: mark order paid, flip the 1-of-1 artwork to sold,
 * insert the GST invoice and insert the held payout - all in one D1 batch.
 */
export async function applyOrderPaidBatch(
  db: DB,
  input: {
    orderId: number;
    artworkId: number;
    paymentId: string;
    shippingCost: number;
    updatedAt: string;
    invoice: InvoiceInsert;
    payout: PayoutInsert;
  },
): Promise<void> {
  await db.batch([
    db
      .update(orders)
      .set({
        paymentStatus: 'paid',
        razorpayPaymentId: input.paymentId,
        status: 'processing',
        shippingCost: input.shippingCost,
      })
      .where(eq(orders.id, input.orderId)),
    db
      .update(artworks)
      .set({ status: 'sold', updatedAt: input.updatedAt })
      .where(eq(artworks.id, input.artworkId)),
    db.insert(invoices).values(input.invoice),
    db.insert(payouts).values(input.payout),
  ]);
}

/* ---------- invoices ---------- */

export async function findInvoiceByOrderId(db: DB, orderId: number): Promise<InvoiceRow | null> {
  const [row] = await db
    .select(invoiceColumns)
    .from(invoices)
    .where(eq(invoices.orderId, orderId))
    .limit(1);
  return row ?? null;
}

/**
 * Atomically increment the invoice counter for a financial year and return the
 * new sequence value (single D1 upsert statement - safe under concurrency).
 */
export async function nextInvoiceSequence(db: DB, financialYear: number): Promise<number> {
  const name = `invoice-${financialYear}`;
  const [row] = await db
    .insert(sequences)
    .values({ name, value: 1 })
    .onConflictDoUpdate({ target: sequences.name, set: { value: sql`${sequences.value} + 1` } })
    .returning({ value: sequences.value });
  return row.value;
}

/** Insert a GST invoice row. */
export async function insertInvoice(db: DB, values: InvoiceInsert): Promise<void> {
  await db.insert(invoices).values(values);
}

/** List all invoices, newest first (admin). */
export async function listAllInvoices(db: DB): Promise<InvoiceRow[]> {
  return db.select(invoiceColumns).from(invoices).orderBy(desc(invoices.createdAt)).all();
}

/* ---------- payouts ---------- */

export async function findPayoutByOrderId(db: DB, orderId: number): Promise<PayoutRow | null> {
  const [row] = await db
    .select(payoutColumns)
    .from(payouts)
    .where(eq(payouts.orderId, orderId))
    .limit(1);
  return row ?? null;
}

/** Seller payout ledger, newest first. */
export async function listPayoutsBySeller(db: DB, sellerId: string): Promise<PayoutRow[]> {
  return db
    .select(payoutColumns)
    .from(payouts)
    .where(eq(payouts.sellerId, sellerId))
    .orderBy(desc(payouts.createdAt))
    .all();
}

/** All payouts, newest first (admin). */
export async function listAllPayouts(db: DB): Promise<PayoutRow[]> {
  return db.select(payoutColumns).from(payouts).orderBy(desc(payouts.createdAt)).all();
}

/** Mark a released payout as paid (manual settlement). */
export async function markPayoutPaid(db: DB, id: number, paidAt: string): Promise<void> {
  await db.update(payouts).set({ status: 'paid', paidAt }).where(eq(payouts.id, id));
}

/** Release a held payout once the order is delivered. */
export async function releaseHeldPayout(
  db: DB,
  orderId: number,
  releasedAt: string,
): Promise<void> {
  await db
    .update(payouts)
    .set({ status: 'released', releasedAt })
    .where(and(eq(payouts.orderId, orderId), eq(payouts.status, 'held')));
}
