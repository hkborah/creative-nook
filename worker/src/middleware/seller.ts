import type { Context, Next } from 'hono';
import { initDb, type Env } from '../db/client';
import { ForbiddenError } from '../core/errors';
import { getSellerKycStatus } from '../domain/sellers';

/**
 * Publishes/mutates artwork listings only for sellers whose KYC is approved.
 * Admins bypass the seller check. Newly onboarded sellers (KYC pending) are
 * rejected with KYC_APPROVAL_REQUIRED until an admin approves them.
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
  const kycStatus = await getSellerKycStatus(db, c.get('clerkId'));
  if (kycStatus === null) {
    throw new ForbiddenError(
      'Complete seller onboarding before publishing artworks',
      'SELLER_ONBOARDING_REQUIRED',
    );
  }
  if (kycStatus !== 'approved') {
    throw new ForbiddenError(
      'Seller KYC approval is required before publishing artworks',
      'KYC_APPROVAL_REQUIRED',
    );
  }
  await next();
}
