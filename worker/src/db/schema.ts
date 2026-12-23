import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Creative Nook — D1 schema (Drizzle).
 * All money fields are integer PAISE. Timestamps are ISO strings.
 */

export const users = sqliteTable(
  'users',
  {
    clerkId: text('clerk_id').primaryKey(),
    email: text('email').notNull(),
    name: text('name'),
    role: text('role', { enum: ['buyer', 'seller', 'admin'] })
      .notNull()
      .default('buyer'),
    // buyer shipping profile
    shippingName: text('shipping_name'),
    shippingPhone: text('shipping_phone'),
    shippingAddress: text('shipping_address'),
    shippingCity: text('shipping_city'),
    shippingState: text('shipping_state'),
    shippingPincode: text('shipping_pincode'),
    shippingLandmark: text('shipping_landmark'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('users_email_idx').on(t.email)],
);

export const sellers = sqliteTable('sellers', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.clerkId),
  storeName: text('store_name').notNull(),
  bio: text('bio'),
  // dispatch / pickup location (Shiprocket pickup)
  pickupAddress: text('pickup_address'),
  pickupCity: text('pickup_city'),
  pickupState: text('pickup_state'),
  pickupPincode: text('pickup_pincode'),
  pickupContactPerson: text('pickup_contact_person'),
  pickupContactPhone: text('pickup_contact_phone'),
  // billing
  billingSameAsDispatch: integer('billing_same_as_dispatch', { mode: 'boolean' }).default(true),
  billingAddress: text('billing_address'),
  billingCity: text('billing_city'),
  billingState: text('billing_state'),
  billingPincode: text('billing_pincode'),
  // GST / KYC
  hasGst: integer('has_gst', { mode: 'boolean' }).notNull().default(true),
  gstNumber: text('gst_number'),
  legalBusinessName: text('legal_business_name'),
  panNumber: text('pan_number'),
  panVerified: integer('pan_verified', { mode: 'boolean' }).default(false),
  kycStatus: text('kyc_status', { enum: ['pending', 'approved', 'rejected'] })
    .notNull()
    .default('pending'),
  // bank / payout
  accountName: text('account_name'),
  accountNumber: text('account_number'),
  ifsc: text('ifsc'),
  bankName: text('bank_name'),
  sellerAgreementAccepted: integer('seller_agreement_accepted', { mode: 'boolean' }).default(false),
  // Public-facing artist identifier printed on Certificates of Authenticity (never PAN/GSTIN/KYC).
  artistPublicId: text('artist_public_id').unique(),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at'),
});

export const artworks = sqliteTable(
  'artworks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sku: text('sku').notNull(),
    sellerId: text('seller_id')
      .notNull()
      .references(() => users.clerkId),
    title: text('title').notNull(),
    description: text('description'),
    // taxonomy
    mediumTier: text('medium_tier').notNull(), // oil | acrylic | mixed_media | works_on_paper | natural_pigment
    mediumSubvariant: text('medium_subvariant'),
    substrate: text('substrate').notNull(),
    panelFormat: text('panel_format').notNull(),
    framingState: text('framing_state').notNull(),
    movementTag: text('movement_tag').notNull(),
    widthIn: integer('width_in').notNull(),
    heightIn: integer('height_in').notNull(),
    scaleBand: text('scale_band').notNull(), // intimate | statement | monumental
    valuationBand: text('valuation_band'), // 0-99l | 1l-5l | 5l-plus
    colorPalette: text('color_palette'), // JSON array of strings
    orientation: text('orientation'), // portrait | landscape | square
    weightKg: integer('weight_kg').notNull().default(5), // Shiprocket estimate
    dispatchLeadDays: integer('dispatch_lead_days').default(7),
    // pricing (paise)
    priceExpected: integer('price_expected').notNull(), // seller earnings E
    commissionBps: integer('commission_bps').notNull(),
    roundEnabled: integer('round_enabled', { mode: 'boolean' }).notNull().default(true),
    preGstPrice: integer('pre_gst_price').notNull(), // P — what the customer sees
    gstRateBps: integer('gst_rate_bps').notNull(),
    gstAmount: integer('gst_amount').notNull(),
    customerTotal: integer('customer_total').notNull(), // charged via Razorpay
    // availability / lifecycle
    availability: text('availability', { enum: ['drop_01', 'collector_resale', 'b2b_staged'] })
      .notNull()
      .default('drop_01'),
    status: text('status', { enum: ['draft', 'live', 'sold', 'archived'] })
      .notNull()
      .default('draft'),
    // genesis / COA
    imageUrl: text('image_url'),
    versoScanUrl: text('verso_scan_url'),
    creationYear: text('creation_year'),
    completionDate: text('completion_date'),
    touchDryLockedUntil: text('touch_dry_locked_until'),
    editionDetails: text('edition_details'),
    signatureLocation: text('signature_location'),
    storageAdvice: text('storage_advice'),
    hsnCode: text('hsn_code').default('9701'),
    rating: integer('rating').default(0),
    ratingCount: integer('rating_count').default(0),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
    // Soft delete: non-null rows are hidden from every catalog/listing query.
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('artworks_seller_idx').on(t.sellerId),
    index('artworks_status_idx').on(t.status),
    index('artworks_medium_idx').on(t.mediumTier),
    index('artworks_availability_idx').on(t.availability),
  ],
);

export const orders = sqliteTable(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderNo: text('order_no').notNull().unique(),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    buyerId: text('buyer_id')
      .notNull()
      .references(() => users.clerkId),
    sellerId: text('seller_id')
      .notNull()
      .references(() => users.clerkId),
    quantity: integer('quantity').notNull().default(1),
    // artwork snapshot for buyer/seller dashboards
    artworkTitle: text('artwork_title'),
    artworkImage: text('artwork_image'),
    artworkMediumTier: text('artwork_medium_tier'),
    artworkDimensions: text('artwork_dimensions'),
    // pricing snapshot (paise)
    priceExpected: integer('price_expected').notNull(),
    preGstPrice: integer('pre_gst_price').notNull(),
    gstRateBps: integer('gst_rate_bps').notNull(),
    gstAmount: integer('gst_amount').notNull(),
    customerTotal: integer('customer_total').notNull(),
    gatewayFee: integer('gateway_fee').notNull().default(0), // paid by CN
    shippingCost: integer('shipping_cost').notNull().default(0), // paid by CN
    // payments
    razorpayOrderId: text('razorpay_order_id'),
    razorpayPaymentId: text('razorpay_payment_id'),
    paymentStatus: text('payment_status', { enum: ['pending', 'paid', 'failed', 'refunded'] })
      .notNull()
      .default('pending'),
    // shipment
    shiprocketOrderId: text('shiprocket_order_id'),
    shiprocketShipmentId: text('shiprocket_shipment_id'),
    awb: text('awb'),
    courier: text('courier'),
    trackingNumber: text('tracking_number'),
    // shipping details
    shippingName: text('shipping_name'),
    shippingPhone: text('shipping_phone'),
    shippingAddress: text('shipping_address'),
    shippingCity: text('shipping_city'),
    shippingState: text('shipping_state'),
    shippingPincode: text('shipping_pincode'),
    status: text('status', { enum: ['ordered', 'processing', 'shipped', 'delivered', 'returned'] })
      .notNull()
      .default('ordered'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    deliveredAt: text('delivered_at'),
  },
  (t) => [
    index('orders_buyer_idx').on(t.buyerId),
    index('orders_seller_idx').on(t.sellerId),
    index('orders_razorpay_order_idx').on(t.razorpayOrderId),
  ],
);

export const payouts = sqliteTable(
  'payouts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id),
    sellerId: text('seller_id')
      .notNull()
      .references(() => users.clerkId),
    grossSale: integer('gross_sale').notNull(), // pre-GST price (194O base)
    cnCommission: integer('cn_commission').notNull(),
    gatewayFee: integer('gateway_fee').notNull().default(0),
    shippingCost: integer('shipping_cost').notNull().default(0),
    tdsAmount: integer('tds_amount').notNull().default(0),
    tcsAmount: integer('tcs_amount').notNull().default(0),
    netPayout: integer('net_payout').notNull(),
    status: text('status', { enum: ['held', 'released', 'paid', 'failed'] })
      .notNull()
      .default('held'),
    razorpayTransferId: text('razorpay_transfer_id'),
    releasedAt: text('released_at'),
    paidAt: text('paid_at'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('payouts_seller_idx').on(t.sellerId), index('payouts_status_idx').on(t.status)],
);

export const invoices = sqliteTable('invoices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  invoiceNo: text('invoice_no').notNull().unique(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id),
  sellerId: text('seller_id')
    .notNull()
    .references(() => users.clerkId),
  sellerOfRecord: text('seller_of_record', { enum: ['seller', 'cn'] })
    .notNull()
    .default('seller'),
  sellerGstin: text('seller_gstin'),
  buyerName: text('buyer_name'),
  buyerGstin: text('buyer_gstin'),
  placeOfSupply: text('place_of_supply'),
  lineItems: text('line_items').notNull(), // JSON [{description, hsn, qty, unitRatePaise, gstRateBps, taxablePaise, gstPaise, totalPaise}]
  taxableValue: integer('taxable_value').notNull(),
  gstAmount: integer('gst_amount').notNull(),
  total: integer('total').notNull(),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const customRequests = sqliteTable('custom_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  requestId: text('request_id').notNull().unique(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  category: text('category').notNull().default('Any'),
  budget: text('budget').notNull().default('Flexible'),
  description: text('description').notNull(),
  image: text('image'), // base64 data URL (kept for parity with the original flow)
  submittedAt: text('submitted_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const reviews = sqliteTable(
  'reviews',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    reviewerId: text('reviewer_id'),
    reviewerName: text('reviewer_name').notNull(),
    stars: integer('stars').notNull(),
    comment: text('comment'),
    status: text('status', { enum: ['pending', 'approved', 'rejected'] })
      .notNull()
      .default('pending'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('reviews_artwork_idx').on(t.artworkId)],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(), // JSON-encoded
});

/** Atomic per-year counters (e.g. invoice sequence) — avoids invoice-number races. */
export const sequences = sqliteTable('sequences', {
  name: text('name').primaryKey(),
  value: integer('value').notNull().default(0),
});

/**
 * Artist-issued Certificate of Authenticity — at most one per artwork. The
 * snapshot freezes all printed fields (including artwork/artist details at
 * issue time) so the same PDF can be re-downloaded by the artist later.
 */
export const certificates = sqliteTable(
  'certificates',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .unique()
      .references(() => artworks.id),
    certificateRef: text('certificate_ref').notNull().unique(),
    artistRef: text('artist_ref'),
    orderId: integer('order_id').references(() => orders.id),
    issuedAt: text('issued_at').notNull(),
    snapshotJson: text('snapshot_json').notNull(),
    createdBy: text('created_by').notNull(),
  },
  (t) => [index('certificates_artwork_idx').on(t.artworkId)],
);

/** Idempotency replay cache for state-changing API calls (e.g. order creation). */
export const idempotencyKeys = sqliteTable(
  'idempotency_keys',
  {
    key: text('key').primaryKey(),
    userId: text('user_id').notNull(),
    scope: text('scope').notNull(),
    responseJson: text('response_json').notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('idempotency_user_idx').on(t.userId)],
);
