import { desc } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { customRequests } from '../../db/schema';
import { customRequestColumns } from '../columns';

export type CustomRequestRow = typeof customRequests.$inferSelect;
export type CustomRequestInsert = typeof customRequests.$inferInsert;

/** Insert a custom art request and return the stored row. */
export async function insertCustomRequest(
  db: DB,
  values: CustomRequestInsert,
): Promise<CustomRequestRow> {
  const [row] = await db.insert(customRequests).values(values).returning(customRequestColumns);
  return row;
}

/** All custom requests, newest first (admin). */
export async function listAllCustomRequests(db: DB): Promise<CustomRequestRow[]> {
  return db
    .select(customRequestColumns)
    .from(customRequests)
    .orderBy(desc(customRequests.submittedAt))
    .all();
}
