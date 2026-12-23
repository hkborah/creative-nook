import type { DB } from '../db/client';
import * as usersRepo from '../data/repositories/users-repository';

export interface ClerkIdentity {
  clerkId: string;
  email: string;
  name: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

export interface ProfileInput {
  name?: string;
  shippingName?: string;
  shippingPhone?: string;
  shippingAddress?: string;
  shippingCity?: string;
  shippingState?: string;
  shippingPincode?: string;
  shippingLandmark?: string;
}

/**
 * Sync a Clerk-authenticated user into D1 and keep the stored role aligned
 * with the env-configured admin emails.
 */
export async function syncUser(db: DB, identity: ClerkIdentity) {
  const { clerkId, email, name, isAdmin, isSuperAdmin } = identity;
  const user = await usersRepo.findUserByClerkId(db, clerkId);
  if (!user) {
    await usersRepo.insertUserIfMissing(db, {
      clerkId,
      email,
      name: name || email.split('@')[0],
      role: isAdmin ? 'admin' : 'buyer',
    });
  } else if (isAdmin && user.role !== 'admin') {
    await usersRepo.updateUserRole(db, clerkId, 'admin', new Date().toISOString());
  } else if (!isAdmin && user.role === 'admin') {
    await usersRepo.updateUserRole(db, clerkId, 'buyer', new Date().toISOString());
  }
  const fresh = await usersRepo.findUserByClerkId(db, clerkId);
  const role: 'buyer' | 'seller' | 'admin' = isAdmin
    ? 'admin'
    : fresh?.role === 'admin'
      ? 'buyer'
      : (fresh?.role ?? 'buyer');
  return { user: fresh, role, isSuperAdmin };
}

/** Upsert the buyer shipping profile. */
export async function updateProfile(
  db: DB,
  identity: { clerkId: string; email: string; name: string | null },
  input: ProfileInput,
) {
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const f of [
    'name',
    'shippingName',
    'shippingPhone',
    'shippingAddress',
    'shippingCity',
    'shippingState',
    'shippingPincode',
    'shippingLandmark',
  ] as const) {
    if (input[f] !== undefined) patch[f] = input[f];
  }
  const user = await usersRepo.upsertUserProfile(
    db,
    { clerkId: identity.clerkId, email: identity.email, name: input.name ?? identity.name },
    patch,
  );
  return { user };
}
