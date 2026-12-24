import { asc, eq } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { ledgerEvents } from '../../db/schema';
import { ledgerColumns } from '../columns';

export type LedgerRow = Pick<typeof ledgerEvents.$inferSelect, keyof typeof ledgerColumns>;
export type LedgerInsert = typeof ledgerEvents.$inferInsert;

export async function appendLedgerEvent(
  db: SecondaryDB,
  values: LedgerInsert,
): Promise<LedgerRow | null> {
  const [row] = await db.insert(ledgerEvents).values(values).returning(ledgerColumns);
  return row ?? null;
}

/** Public ledger timeline for a lot, oldest first. */
export async function listPublicLedgerForLot(db: SecondaryDB, lotId: number): Promise<LedgerRow[]> {
  return db
    .select(ledgerColumns)
    .from(ledgerEvents)
    .where(eq(ledgerEvents.lotId, lotId))
    .orderBy(asc(ledgerEvents.eventAt), asc(ledgerEvents.id))
    .all();
}
