/**
 * Public Secondary Exchange lot types - mirror the Worker's GET /api/secondary/lots.
 */
export interface SecondaryLotImage {
  url: string;
  kind: string;
  caption: string | null;
}

export interface SecondaryLotArtwork {
  id: number;
  artistName: string;
  title: string;
  year: string | null;
  medium: string;
  heightIn: number | null;
  widthIn: number | null;
  depthIn: number | null;
  dimensionsText: string | null;
  category: string | null;
  editionUniqueness: string | null;
  description: string | null;
  provenanceSummary: string | null;
}

export interface SecondaryLot {
  id: number;
  lotNo: string;
  status: string;
  basePricePaise: number;
  sellerContractedPaise: number;
  estimateLowPaise: number | null;
  estimateHighPaise: number | null;
  bidIncrementPaise: number;
  buyerPremiumBps: number;
  sellerCommissionBps: number;
  opensAt: string | null;
  closesAt: string | null;
  closeMode: string;
  closeAfterDays: number | null;
  bidCount: number;
  highestBidPaise: number | null;
  artwork: SecondaryLotArtwork;
  images: SecondaryLotImage[];
}

/* ------------------------------------------------------------------ */

export interface SecondaryBidHistoryItem {
  id: number;
  lotId: number;
  amountPaise: number;
  placedAt: string;
  status: string;
  bidder: string;
}

export interface SecondaryLedgerEvent {
  id: number;
  eventType: string;
  eventAt: string;
  title: string;
  description: string | null;
  actorName: string | null;
  referenceType: string | null;
}

export interface SecondarySubmission {
  id: number;
  artistName: string;
  title: string;
  year: string | null;
  medium: string | null;
  dimensionsText: string | null;
  description: string | null;
  provenanceSummary: string | null;
  imagesJson: string | null;
  status: string;
  intakeNotes: string | null;
  createdAt: string;
}

export interface SecondaryMyBid {
  id: number;
  lotId: number;
  lotNo: string;
  lotStatus: string;
  closesAt: string | null;
  amountPaise: number;
  placedAt: string;
  status: string;
  artistName: string;
  artworkTitle: string;
}

export interface SecondaryOrderRow {
  id: number;
  lotId: number;
  finalPricePaise: number;
  buyerPremiumBps: number;
  buyerPremiumPaise: number;
  gstPaise: number;
  totalPaise: number;
  sellerCommissionBps: number;
  sellerCommissionPaise: number;
  netToConsignorPaise: number;
  escrowStatus: string;
  paymentStatus: string;
  createdAt: string;
  settledAt: string | null;
  lotNo?: string;
  artistName?: string;
  artworkTitle?: string;
}

export interface SecondaryBidPlaced {
  bid: { id: number; amountPaise: number; status: string };
  lot: { id: number; lotNo: string };
  bidCount: number;
  highestBidPaise: number;
  minimumNextBidPaise: number;
  closesAt: string | null;
  closeMode: string;
}

export interface SecondaryCheckout {
  order: SecondaryOrderRow;
  razorpayOrderId: string | null;
  keyId: string | null;
  created: boolean;
}

export interface SecondaryVerifyResult {
  order: SecondaryOrderRow | null;
  alreadyPaid: boolean;
}
