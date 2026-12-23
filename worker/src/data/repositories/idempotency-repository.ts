import { and, eq } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { idempotencyKeys } from '../../db/schema';

/** Look up a stored response for an idempotency key (scoped per user + operation). */
export async function findIdempotentResponse(
  db: DB,
  key: string,
  userId: string,
  scope: string,
): Promise<string | null> {
  const [row] = await db
    .select({ responseJson: idempotencyKeys.responseJson })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.key, key),
        eq(idempotencyKeys.userId, userId),
        eq(idempotencyKeys.scope, scope),
      ),
    )
    .limit(1);
  return row?.responseJson ?? null;
}

/** Save a response for later idempotent replay (first writer wins). */
export async function saveIdempotentResponse(
  db: DB,
  key: string,
  userId: string,
  scope: string,
  responseJson: string,
): Promise<void> {
  await db
    .insert(idempotencyKeys)
    .values({ key, userId, scope, responseJson })
    .onConflictDoNothing();
}
