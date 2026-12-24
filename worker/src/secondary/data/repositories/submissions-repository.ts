import { desc, eq } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { consignors, submissions } from '../../db/schema';
import { submissionColumns } from '../columns';

export type SubmissionRow = Pick<typeof submissions.$inferSelect, keyof typeof submissionColumns>;
export type SubmissionInsert = typeof submissions.$inferInsert;

export async function insertSubmission(
  db: SecondaryDB,
  values: SubmissionInsert,
): Promise<SubmissionRow | null> {
  const [row] = await db.insert(submissions).values(values).returning(submissionColumns);
  return row ?? null;
}

export async function listSubmissionsByConsignor(
  db: SecondaryDB,
  consignorId: number,
): Promise<SubmissionRow[]> {
  return db
    .select(submissionColumns)
    .from(submissions)
    .where(eq(submissions.consignorId, consignorId))
    .orderBy(desc(submissions.id))
    .all();
}

export async function listAllSubmissions(db: SecondaryDB) {
  return db
    .select({
      submission: submissionColumns,
      consignorName: consignors.name,
      consignorEmail: consignors.email,
    })
    .from(submissions)
    .leftJoin(consignors, eq(submissions.consignorId, consignors.id))
    .orderBy(desc(submissions.id))
    .all();
}

export async function findSubmissionById(
  db: SecondaryDB,
  id: number,
): Promise<SubmissionRow | null> {
  const [row] = await db
    .select(submissionColumns)
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1);
  return row ?? null;
}

export async function updateSubmissionStatus(
  db: SecondaryDB,
  id: number,
  status: string,
  intakeNotes?: string | null,
): Promise<SubmissionRow | null> {
  const [row] = await db
    .update(submissions)
    .set({ status, ...(intakeNotes !== undefined ? { intakeNotes } : {}) })
    .where(eq(submissions.id, id))
    .returning(submissionColumns);
  return row ?? null;
}
