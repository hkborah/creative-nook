import { eq } from 'drizzle-orm';
import type { DB } from '../../db/client';
import { users } from '../../db/schema';
import { userColumns } from '../columns';

export type UserRow = typeof users.$inferSelect;
export type UserInsert = typeof users.$inferInsert;

/** Find a user by Clerk id. */
export async function findUserByClerkId(db: DB, clerkId: string): Promise<UserRow | null> {
  const [row] = await db.select(userColumns).from(users).where(eq(users.clerkId, clerkId)).limit(1);
  return row ?? null;
}

/** Insert a user only when it does not already exist. */
export async function insertUserIfMissing(db: DB, values: UserInsert): Promise<void> {
  await db.insert(users).values(values).onConflictDoNothing();
}

/** Update a user's role (admin/seller/buyer). */
export async function updateUserRole(
  db: DB,
  clerkId: string,
  role: UserRow['role'],
  updatedAt: string,
): Promise<void> {
  await db.update(users).set({ role, updatedAt }).where(eq(users.clerkId, clerkId));
}

/** Upsert the buyer shipping profile and return the fresh row. */
export async function upsertUserProfile(
  db: DB,
  identity: { clerkId: string; email: string; name: string | null },
  patch: Partial<UserInsert>,
): Promise<UserRow | null> {
  await db.insert(users).values(identity).onConflictDoUpdate({ target: users.clerkId, set: patch });
  return findUserByClerkId(db, identity.clerkId);
}

/** Lightweight user list for admin seller listings. */
export async function listUserBasics(
  db: DB,
): Promise<Array<{ clerkId: string; email: string; name: string | null }>> {
  return db
    .select({ clerkId: users.clerkId, email: users.email, name: users.name })
    .from(users)
    .all();
}
