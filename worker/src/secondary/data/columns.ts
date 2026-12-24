/**
 * Explicit column maps for Secondary Exchange tables. Repositories select
 * through these projections so no query emits `SELECT *`, and internal columns
 * (consignor identity, timestamps) never leave the data layer unless a column
 * map deliberately includes them.
 */
import {
  artworks,
  bids,
  consignors,
  ledgerEvents,
  lots,
  lotImages,
  orders,
  submissions,
  valuations,
} from '../db/schema';

export const lotColumns = {
  id: lots.id,
  lotNo: lots.lotNo,
  artworkId: lots.artworkId,
  consignorId: lots.consignorId,
  status: lots.status,
  basePricePaise: lots.basePricePaise,
  sellerContractedPaise: lots.sellerContractedPaise,
  estimateLowPaise: lots.estimateLowPaise,
  closeMode: lots.closeMode,
  closeAfterDays: lots.closeAfterDays,
  estimateHighPaise: lots.estimateHighPaise,
  bidIncrementPaise: lots.bidIncrementPaise,
  buyerPremiumBps: lots.buyerPremiumBps,
  sellerCommissionBps: lots.sellerCommissionBps,
  opensAt: lots.opensAt,
  closesAt: lots.closesAt,
};

export const artworkColumns = {
  id: artworks.id,
  artistName: artworks.artistName,
  title: artworks.title,
  year: artworks.year,
  medium: artworks.medium,
  heightIn: artworks.heightIn,
  widthIn: artworks.widthIn,
  depthIn: artworks.depthIn,
  dimensionsText: artworks.dimensionsText,
  category: artworks.category,
  editionUniqueness: artworks.editionUniqueness,
  description: artworks.description,
  provenanceSummary: artworks.provenanceSummary,
};

export const lotImageColumns = {
  artworkId: lotImages.artworkId,
  url: lotImages.url,
  r2Key: lotImages.r2Key,
  kind: lotImages.kind,
  caption: lotImages.caption,
  sortOrder: lotImages.sortOrder,
  id: lotImages.id,
};

export const bidColumns = {
  id: bids.id,
  lotId: bids.lotId,
  bidderClerkUserId: bids.bidderClerkUserId,
  bidderName: bids.bidderName,
  amountPaise: bids.amountPaise,
  placedAt: bids.placedAt,
  status: bids.status,
  createdAt: bids.createdAt,
};

export const consignorColumns = {
  id: consignors.id,
  clerkUserId: consignors.clerkUserId,
  name: consignors.name,
  email: consignors.email,
};

export const submissionColumns = {
  id: submissions.id,
  consignorId: submissions.consignorId,
  artistName: submissions.artistName,
  title: submissions.title,
  year: submissions.year,
  medium: submissions.medium,
  dimensionsText: submissions.dimensionsText,
  description: submissions.description,
  provenanceSummary: submissions.provenanceSummary,
  imagesJson: submissions.imagesJson,
  status: submissions.status,
  intakeNotes: submissions.intakeNotes,
  createdAt: submissions.createdAt,
  updatedAt: submissions.updatedAt,
};

export const orderColumns = {
  id: orders.id,
  lotId: orders.lotId,
  buyerClerkUserId: orders.buyerClerkUserId,
  finalPricePaise: orders.finalPricePaise,
  buyerPremiumBps: orders.buyerPremiumBps,
  buyerPremiumPaise: orders.buyerPremiumPaise,
  gstPaise: orders.gstPaise,
  totalPaise: orders.totalPaise,
  sellerCommissionBps: orders.sellerCommissionBps,
  sellerCommissionPaise: orders.sellerCommissionPaise,
  netToConsignorPaise: orders.netToConsignorPaise,
  escrowStatus: orders.escrowStatus,
  paymentStatus: orders.paymentStatus,
  paymentRef: orders.paymentRef,
  deliveryQuotePaise: orders.deliveryQuotePaise,
  deliveryInsured: orders.deliveryInsured,
  shippingName: orders.shippingName,
  shippingPhone: orders.shippingPhone,
  shippingAddress: orders.shippingAddress,
  shippingCity: orders.shippingCity,
  shippingState: orders.shippingState,
  shippingPincode: orders.shippingPincode,
  createdAt: orders.createdAt,
  settledAt: orders.settledAt,
};

export const ledgerColumns = {
  id: ledgerEvents.id,
  artworkId: ledgerEvents.artworkId,
  lotId: ledgerEvents.lotId,
  eventType: ledgerEvents.eventType,
  eventAt: ledgerEvents.eventAt,
  title: ledgerEvents.title,
  description: ledgerEvents.description,
  actorType: ledgerEvents.actorType,
  actorId: ledgerEvents.actorId,
  actorName: ledgerEvents.actorName,
  referenceType: ledgerEvents.referenceType,
  referenceId: ledgerEvents.referenceId,
  isPublic: ledgerEvents.isPublic,
  createdAt: ledgerEvents.createdAt,
};

export const valuationColumns = {
  id: valuations.id,
  artworkId: valuations.artworkId,
  lotId: valuations.lotId,
  basePricePaise: valuations.basePricePaise,
  estimateLowPaise: valuations.estimateLowPaise,
  estimateHighPaise: valuations.estimateHighPaise,
  reasoning: valuations.reasoning,
  valuationDate: valuations.valuationDate,
  status: valuations.status,
  createdAt: valuations.createdAt,
  updatedAt: valuations.updatedAt,
};
