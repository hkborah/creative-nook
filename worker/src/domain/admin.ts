import type { DB } from '../db/client';
import * as artworksRepo from '../data/repositories/artworks-repository';
import * as sellersRepo from '../data/repositories/sellers-repository';
import * as ordersRepo from '../data/repositories/orders-repository';
import * as reviewsRepo from '../data/repositories/reviews-repository';
import * as customRequestsRepo from '../data/repositories/custom-requests-repository';

/** Aggregate platform counters for the admin dashboard. */
export async function getAdminStats(db: DB) {
  const [artworks, orders, sellers, payouts, reviews] = await Promise.all([
    artworksRepo.listAllArtworks(db),
    ordersRepo.listAllOrders(db),
    sellersRepo.listAllSellers(db),
    ordersRepo.listAllPayouts(db),
    reviewsRepo.listAllReviews(db),
  ]);
  return {
    artworks: artworks.length,
    liveArtworks: artworks.filter((x) => x.status === 'live').length,
    soldArtworks: artworks.filter((x) => x.status === 'sold').length,
    orders: orders.length,
    paidOrders: orders.filter((x) => x.paymentStatus === 'paid').length,
    sellers: sellers.length,
    sellersPendingKyc: sellers.filter((x) => x.kycStatus === 'pending').length,
    payoutsHeld: payouts.filter((x) => x.status === 'held').length,
    payoutsReleased: payouts.filter((x) => x.status === 'released').length,
    reviewsPending: reviews.filter((x) => x.status === 'pending').length,
  };
}

/** All orders for the admin dashboard. */
export async function listAdminOrders(db: DB) {
  return { orders: await ordersRepo.listAllOrders(db) };
}

/** Sellers with joined user email/name for KYC review. */
export async function listAdminSellers(db: DB) {
  return { sellers: await sellersRepo.listSellersWithUsers(db) };
}

/** All non-deleted artworks for admin inventory control. */
export async function listAdminArtworks(db: DB) {
  return { artworks: await artworksRepo.listAllArtworks(db) };
}

/** All payouts for the admin finance ledger. */
export async function listAdminPayouts(db: DB) {
  return { payouts: await ordersRepo.listAllPayouts(db) };
}

/** All reviews with artwork titles for moderation. */
export async function listAdminReviews(db: DB) {
  return { reviews: await reviewsRepo.listAllReviewsWithArtwork(db) };
}

/** All custom art requests for admin review. */
export async function listAdminCustomRequests(db: DB) {
  return { requests: await customRequestsRepo.listAllCustomRequests(db) };
}

/** All GST invoices for admin records. */
export async function listAdminInvoices(db: DB) {
  return { invoices: await ordersRepo.listAllInvoices(db) };
}

/** KYC audit — approve or reject a seller. */
export async function updateSellerKyc(db: DB, userId: string, kycStatus: 'approved' | 'rejected') {
  await sellersRepo.setSellerKycStatus(db, userId, kycStatus, new Date().toISOString());
  return { ok: true };
}

/** Mark a released payout as paid (manual settlement ledger). */
export async function markPayoutPaid(db: DB, id: number) {
  await ordersRepo.markPayoutPaid(db, id, new Date().toISOString());
  return { ok: true };
}

/** Inventory/SKU control — status + availability overrides. */
export async function patchAdminArtwork(
  db: DB,
  id: number,
  input: {
    status?: 'draft' | 'live' | 'sold' | 'archived';
    availability?: 'drop_01' | 'collector_resale' | 'b2b_staged';
  },
) {
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (input.status) patch.status = input.status;
  if (input.availability) patch.availability = input.availability;
  await artworksRepo.updateArtwork(db, id, patch);
  return { ok: true };
}
