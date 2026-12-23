import { eq } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { certificates } from '../../db/schema';
import { certificateColumns } from '../columns';

export type CertificateRow = typeof certificates.$inferSelect;
export type CertificateInsert = typeof certificates.$inferInsert;

/** Find the single certificate issued for an artwork (unique artwork_id). */
export async function findCertificateByArtworkId(
  db: DB,
  artworkId: number,
): Promise<CertificateRow | null> {
  const [row] = await db
    .select(certificateColumns)
    .from(certificates)
    .where(eq(certificates.artworkId, artworkId))
    .limit(1);
  return row ?? null;
}

/**
 * Insert a certificate unless one already exists for the artwork or the
 * generated reference collides. Returns null when the insert was skipped.
 */
export async function insertCertificateIfAbsent(
  db: DB,
  values: CertificateInsert,
): Promise<CertificateRow | null> {
  const [row] = await db
    .insert(certificates)
    .values(values)
    .onConflictDoNothing()
    .returning(certificateColumns);
  return row ?? null;
}
