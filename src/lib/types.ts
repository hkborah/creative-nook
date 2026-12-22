/** Frontend types mirroring the D1/Worker API. All money fields are integer PAISE. */

export type Availability = 'drop_01' | 'collector_resale' | 'b2b_staged';
export type ArtworkStatus = 'draft' | 'live' | 'sold' | 'archived';

export interface Artwork {
  id: number;
  sku: string;
  sellerId: string;
  title: string;
  description: string | null;
  mediumTier: string;
  mediumSubvariant: string | null;
  substrate: string;
  panelFormat: string;
  framingState: string;
  movementTag: string;
  widthIn: number;
  heightIn: number;
  scaleBand: string;
  valuationBand: string | null;
  colorPalette: string | null;
  orientation: string | null;
  weightKg: number;
  dispatchLeadDays: number | null;
  priceExpected: number;
  commissionBps: number;
  roundEnabled: boolean;
  preGstPrice: number;
  gstRateBps: number;
  gstAmount: number;
  customerTotal: number;
  availability: Availability;
  status: ArtworkStatus;
  imageUrl: string | null;
  versoScanUrl: string | null;
  creationYear: string | null;
  completionDate: string | null;
  touchDryLockedUntil: string | null;
  editionDetails: string | null;
  signatureLocation: string | null;
  storageAdvice: string | null;
  hsnCode: string | null;
  rating: number; // average * 10
  ratingCount: number;
  createdAt: string | null;
  updatedAt: string | null;
  /** joined by the API */
  sellerName?: string;
}

export interface Order {
  id: number;
  orderNo: string;
  artworkId: number;
  buyerId: string;
  sellerId: string;
  quantity: number;
  artworkTitle: string | null;
  artworkImage: string | null;
  artworkMediumTier: string | null;
  artworkDimensions: string | null;
  priceExpected: number;
  preGstPrice: number;
  gstRateBps: number;
  gstAmount: number;
  customerTotal: number;
  gatewayFee: number;
  shippingCost: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  shiprocketOrderId: string | null;
  shiprocketShipmentId: string | null;
  awb: string | null;
  courier: string | null;
  trackingNumber: string | null;
  shippingName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
  status: 'ordered' | 'processing' | 'shipped' | 'delivered' | 'returned';
  createdAt: string | null;
  deliveredAt: string | null;
  invoice?: Invoice | null;
  payout?: Payout | null;
}

export interface Invoice {
  id: number;
  invoiceNo: string;
  orderId: number;
  sellerId: string;
  sellerOfRecord: 'seller' | 'cn';
  sellerGstin: string | null;
  buyerName: string | null;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  lineItems: string;
  taxableValue: number;
  gstAmount: number;
  total: number;
  createdAt: string | null;
}

export interface Payout {
  id: number;
  orderId: number;
  sellerId: string;
  grossSale: number;
  cnCommission: number;
  gatewayFee: number;
  shippingCost: number;
  tdsAmount: number;
  tcsAmount: number;
  netPayout: number;
  status: 'held' | 'released' | 'paid' | 'failed';
  razorpayTransferId: string | null;
  releasedAt: string | null;
  paidAt: string | null;
  createdAt: string | null;
}

export interface Review {
  id: number;
  artworkId: number;
  reviewerId: string | null;
  reviewerName: string;
  stars: number;
  comment: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string | null;
  artworkTitle?: string;
}

export interface SellerProfile {
  userId: string;
  storeName: string;
  bio: string | null;
  pickupAddress: string | null;
  pickupCity: string | null;
  pickupState: string | null;
  pickupPincode: string | null;
  pickupContactPerson: string | null;
  pickupContactPhone: string | null;
  billingSameAsDispatch: boolean | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingState: string | null;
  billingPincode: string | null;
  hasGst: boolean;
  gstNumber: string | null;
  legalBusinessName: string | null;
  panNumber: string | null;
  panVerified: boolean | null;
  kycStatus: 'pending' | 'approved' | 'rejected';
  accountName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  bankName: string | null;
  sellerAgreementAccepted: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UserProfile {
  clerkId: string;
  email: string;
  name: string | null;
  role: 'buyer' | 'seller' | 'admin';
  shippingName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
  shippingLandmark: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PricingBreakdown {
  expectedEarnings: number;
  commissionAmount: number;
  preGstPriceRaw: number;
  roundingDelta: number;
  preGstPrice: number;
  gstAmount: number;
  customerTotal: number;
}

export interface PayoutBreakdown {
  grossSale: number;
  cnCommission: number;
  tdsAmount: number;
  tcsAmount: number;
  netPayout: number;
}

export interface PublicSettings {
  commissionBps: number;
  gstRateBps: number;
  roundTo100Enabled: boolean;
}
