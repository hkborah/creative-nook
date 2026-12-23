import type { DB } from '../db/client';
import * as sellersRepo from '../data/repositories/sellers-repository';
import * as ordersRepo from '../data/repositories/orders-repository';
import * as reviewsRepo from '../data/repositories/reviews-repository';
import { ValidationError } from '../core/errors';

/** Generate a public-facing artist identifier (CN-ART-XXXXXXXXXX) for the CoA. */
export function generateArtistPublicId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `CN-ART-${hex}`;
}

export interface SellerOnboardInput {
  storeName: string;
  bio?: string;
  pickupAddress?: string;
  pickupCity?: string;
  pickupState?: string;
  pickupPincode?: string;
  pickupContactPerson?: string;
  pickupContactPhone?: string;
  billingSameAsDispatch?: boolean;
  billingAddress?: string;
  billingCity?: string;
  billingState?: string;
  billingPincode?: string;
  hasGst?: boolean;
  gstNumber?: string;
  legalBusinessName?: string;
  panNumber?: string;
  accountName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankName?: string;
  sellerAgreementAccepted?: boolean;
}

/**
 * Onboard a seller (upsert seller profile) and promote the user role to
 * `seller` atomically. KYC starts as pending until an admin approves it.
 */
export async function onboardSeller(
  db: DB,
  actor: { clerkId: string; name: string },
  input: SellerOnboardInput,
) {
  const hasGst = input.hasGst ?? true;
  if (hasGst && !input.gstNumber) {
    throw new ValidationError('GSTIN is required when GST is declared', 'GSTIN_REQUIRED');
  }
  const billingSameAsDispatch = input.billingSameAsDispatch ?? true;
  const updatedAt = new Date().toISOString();
  const values = {
    userId: actor.clerkId,
    storeName: input.storeName,
    bio: input.bio ?? null,
    pickupAddress: input.pickupAddress ?? null,
    pickupCity: input.pickupCity ?? null,
    pickupState: input.pickupState ?? null,
    pickupPincode: input.pickupPincode ?? null,
    pickupContactPerson: input.pickupContactPerson ?? (actor.name || null),
    pickupContactPhone: input.pickupContactPhone ?? null,
    billingSameAsDispatch,
    billingAddress: billingSameAsDispatch
      ? (input.pickupAddress ?? null)
      : (input.billingAddress ?? null),
    billingCity: billingSameAsDispatch ? (input.pickupCity ?? null) : (input.billingCity ?? null),
    billingState: billingSameAsDispatch
      ? (input.pickupState ?? null)
      : (input.billingState ?? null),
    billingPincode: billingSameAsDispatch
      ? (input.pickupPincode ?? null)
      : (input.billingPincode ?? null),
    hasGst,
    gstNumber: input.gstNumber ?? null,
    legalBusinessName: input.legalBusinessName ?? null,
    panNumber: input.panNumber ?? null,
    accountName: input.accountName ?? null,
    accountNumber: input.accountNumber ?? null,
    ifsc: input.ifsc ?? null,
    bankName: input.bankName ?? null,
    sellerAgreementAccepted: input.sellerAgreementAccepted ?? false,
    artistPublicId: generateArtistPublicId(),
    kycStatus: 'pending' as const,
    updatedAt,
  };
  const set = {
    storeName: values.storeName,
    bio: values.bio,
    pickupAddress: values.pickupAddress,
    pickupCity: values.pickupCity,
    pickupState: values.pickupState,
    pickupPincode: values.pickupPincode,
    hasGst: values.hasGst,
    gstNumber: values.gstNumber,
    legalBusinessName: values.legalBusinessName,
    panNumber: values.panNumber,
    accountName: values.accountName,
    accountNumber: values.accountNumber,
    ifsc: values.ifsc,
    bankName: values.bankName,
    sellerAgreementAccepted: values.sellerAgreementAccepted,
    updatedAt,
  };
  const seller = await sellersRepo.upsertSellerAndPromoteUser(db, values, set, updatedAt);
  return { seller };
}

/** Seller profile (or null) for the studio view. */
export async function getSellerProfile(db: DB, userId: string) {
  return { seller: await sellersRepo.findSellerByUserId(db, userId) };
}

/** KYC status of a seller (null when the user has not onboarded). */
export async function getSellerKycStatus(db: DB, userId: string) {
  const seller = await sellersRepo.findSellerByUserId(db, userId);
  return seller?.kycStatus ?? null;
}

/** Seller payout ledger. */
export async function listSellerPayouts(db: DB, sellerId: string) {
  return { payouts: await ordersRepo.listPayoutsBySeller(db, sellerId) };
}

/** Reviews on the seller's artworks. */
export async function listSellerReviews(db: DB, sellerId: string) {
  return { reviews: await reviewsRepo.listReviewsBySeller(db, sellerId) };
}
