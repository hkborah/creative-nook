import { eq } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { consignors } from '../../db/schema';
import { consignorColumns } from '../columns';

export type ConsignorRow = Pick<typeof consignors.$inferSelect, keyof typeof consignorColumns>;

/** Upsert the secondary consignor record for a Clerk user; returns its id. */
export async function upsertConsignorByClerkId(
  db: SecondaryDB,
  input: { clerkUserId: string; name: string; email: string },
): Promise<number> {
  const [row] = await db
    .insert(consignors)
    .values({
      clerkUserId: input.clerkUserId,
      name: input.name,
      email: input.email,
    })
    .onConflictDoUpdate({
      target: consignors.clerkUserId,
      set: { name: input.name, email: input.email },
    })
    .returning({ id: consignors.id });
  if (row) return row.id;
  const [existing] = await db
    .select({ id: consignors.id })
    .from(consignors)
    .where(eq(consignors.clerkUserId, input.clerkUserId))
    .limit(1);
  if (!existing) throw new Error('consignor upsert failed');
  return existing.id;
}

export async function findConsignorByClerkId(
  db: SecondaryDB,
  clerkUserId: string,
): Promise<ConsignorRow | null> {
  const [row] = await db
    .select(consignorColumns)
    .from(consignors)
    .where(eq(consignors.clerkUserId, clerkUserId))
    .limit(1);
  return row ?? null;
}
