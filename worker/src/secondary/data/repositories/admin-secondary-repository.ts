import { desc, eq, sql } from 'drizzle-orm';
import type { LotAdminRow } from './lots-repository';
import type { SecondaryDB } from '../../db/client';
import { artworks, consignors, lotImages, lots, submissions, valuations } from '../../db/schema';
import { artworkColumns, lotColumns, valuationColumns } from '../columns';

/** Admin view of every lot (all statuses), newest first, with consignor info. */
export async function listAllLots(db: SecondaryDB) {
  return db
    .select({
      lot: lotColumns,
      artwork: artworkColumns,
      consignorName: consignors.name,
      consignorEmail: consignors.email,
    })
    .from(lots)
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .leftJoin(consignors, eq(lots.consignorId, consignors.id))
    .orderBy(desc(lots.id))
    .all();
}

/** One lot with artwork and consignor (admin operations and bid guards). */
export async function getLotWithContext(db: SecondaryDB, lotId: number) {
  const [row] = await db
    .select({
      lot: lotColumns,
      artwork: artworkColumns,
      consignorClerkUserId: consignors.clerkUserId,
      consignorName: consignors.name,
    })
    .from(lots)
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .leftJoin(consignors, eq(lots.consignorId, consignors.id))
    .where(eq(lots.id, lotId))
    .limit(1);
  return row ?? null;
}

export async function updateLotStatus(
  db: SecondaryDB,
  lotId: number,
  status: string,
): Promise<LotAdminRow | null> {
  const [row] = await db
    .update(lots)
    .set({ status, updatedAt: sql`(datetime('now'))` })
    .where(eq(lots.id, lotId))
    .returning(lotColumns);
  return row ?? null;
}

/** Next lot number (SE-XXX) derived from the current max id + 1. */
export async function nextLotNumber(db: SecondaryDB): Promise<string> {
  const [row] = await db
    .select({ maxId: sql<number | null>`max(${lots.id})` })
    .from(lots)
    .limit(1);
  const next = (row?.maxId ?? 0) + 1;
  return `SE-${String(next).padStart(3, '0')}`;
}

export async function insertArtworkReturningId(
  db: SecondaryDB,
  values: typeof artworks.$inferInsert,
): Promise<number> {
  const [row] = await db.insert(artworks).values(values).returning({ id: artworks.id });
  if (!row) throw new Error('artwork insert failed');
  return row.id;
}

export async function insertLotReturningId(
  db: SecondaryDB,
  values: typeof lots.$inferInsert,
): Promise<number> {
  const [row] = await db.insert(lots).values(values).returning({ id: lots.id });
  if (!row) throw new Error('lot insert failed');
  return row.id;
}

export async function insertLotImages(
  db: SecondaryDB,
  artworkId: number,
  images: Array<{ url?: string; r2Key?: string; kind?: string; caption?: string | null }>,
) {
  for (const [index, img] of images.entries()) {
    await db
      .insert(lotImages)
      .values({
        artworkId,
        url: img.url ?? null,
        r2Key: img.r2Key ?? null,
        kind: img.kind ?? 'obverse',
        caption: img.caption ?? null,
        sortOrder: index,
      })
      .run();
  }
}

export async function insertValuationRow(db: SecondaryDB, values: typeof valuations.$inferInsert) {
  const [row] = await db.insert(valuations).values(values).returning(valuationColumns);
  return row ?? null;
}

export async function updateLotPrices(
  db: SecondaryDB,
  lotId: number,
  input: {
    basePricePaise: number;
    estimateLowPaise?: number | null;
    estimateHighPaise?: number | null;
  },
) {
  const [row] = await db
    .update(lots)
    .set({
      basePricePaise: input.basePricePaise,
      estimateLowPaise: input.estimateLowPaise ?? undefined,
      estimateHighPaise: input.estimateHighPaise ?? undefined,
      updatedAt: sql`(datetime('now'))`,
    })
    .where(eq(lots.id, lotId))
    .returning(lotColumns);
  return row ?? null;
}

export async function markSubmissionConverted(db: SecondaryDB, submissionId: number) {
  return db
    .update(submissions)
    .set({ status: 'converted', updatedAt: sql`(datetime('now'))` })
    .where(eq(submissions.id, submissionId))
    .run();
}

/** Most recent approved valuation for a lot (for signatory attachment). */
export async function findValuationForLot(db: SecondaryDB, lotId: number) {
  const [row] = await db
    .select(valuationColumns)
    .from(valuations)
    .where(eq(valuations.lotId, lotId))
    .orderBy(desc(valuations.id))
    .limit(1);
  return row ?? null;
}

/** Extend/change the close time (rolling close after a new bid, or admin edit). */
export async function updateLotClosesAt(db: SecondaryDB, lotId: number, closesAt: string) {
  const [row] = await db
    .update(lots)
    .set({ closesAt, updatedAt: sql`(datetime('now'))` })
    .where(eq(lots.id, lotId))
    .returning(lotColumns);
  return row ?? null;
}

/** Update the close schedule (fixed date or rolling X days after the latest bid). */
export async function updateLotSchedule(
  db: SecondaryDB,
  lotId: number,
  input: { closeMode: string; closeAfterDays: number | null; closesAt: string | null },
) {
  const [row] = await db
    .update(lots)
    .set({
      closeMode: input.closeMode,
      closeAfterDays: input.closeAfterDays,
      closesAt: input.closesAt,
      updatedAt: sql`(datetime('now'))`,
    })
    .where(eq(lots.id, lotId))
    .returning(lotColumns);
  return row ?? null;
}
