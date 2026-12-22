import type { Context, Next } from 'hono';
import { eq } from 'drizzle-orm';
import { initDb, type Env } from '../db/client';
import { sellers } from '../db/schema';
import { ForbiddenError } from '../core/errors';

/**
 * Publishes/mutates artwork listings only for sellers whose KYC is approved.
 * Admins bypass the seller check. Newly onboarded sellers (KYC pending) are
 * rejected with KYC_APPROVAL_REQUIRED until an admin approves them.
 *
 * Side effects: reads the `sellers` table.
 */
export async function requireApprovedSeller(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<void> {
  if (c.get('isAdmin')) {
    await next();
    return;
  }
  const db = initDb(c.env.DB);
  const [seller] = await db
    .select({ kycStatus: sellers.kycStatus })
    .from(sellers)
    .where(eq(sellers.userId, c.get('clerkId')))
    .limit(1);
  if (!seller) {
    throw new ForbiddenError(
      'Complete seller onboarding before publishing artworks',
      'SELLER_ONBOARDING_REQUIRED',
    );
  }
  if (seller.kycStatus !== 'approved') {
    throw new ForbiddenError(
      'Seller KYC approval is required before publishing artworks',
      'KYC_APPROVAL_REQUIRED',
    );
  }
  await next();
}
