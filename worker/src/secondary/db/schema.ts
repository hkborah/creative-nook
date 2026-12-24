/**
 * Secondary Exchange schema (own D1 database, binding SECONDARY_DB).
 * Money is stored in integer PAISE. Timestamps are SQLite datetime text.
 * Consignor/buyer identity is linked by Clerk user id (shared customer base)
 * without cross-database foreign keys.
 */
import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const consignors = sqliteTable('consignors', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  clerkUserId: text('clerk_user_id').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  address: text('address'),
  city: text('city'),
  state: text('state'),
  pincode: text('pincode'),
  kycStatus: text('kyc_status').notNull().default('pending'),
  payoutAccountName: text('payout_account_name'),
  payoutAccountNumber: text('payout_account_number'),
  payoutIfsc: text('payout_ifsc'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at'),
});

export const submissions = sqliteTable(
  'submissions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    consignorId: integer('consignor_id').references(() => consignors.id),
    artistName: text('artist_name').notNull(),
    title: text('title').notNull(),
    year: text('year'),
    medium: text('medium'),
    dimensionsText: text('dimensions_text'),
    description: text('description'),
    provenanceSummary: text('provenance_summary'),
    imagesJson: text('images_json'),
    status: text('status').notNull().default('submitted'),
    intakeNotes: text('intake_notes'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_submissions_consignor_idx').on(t.consignorId)],
);

export const artworks = sqliteTable(
  'artworks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    consignorId: integer('consignor_id').references(() => consignors.id),
    artistName: text('artist_name').notNull(),
    title: text('title').notNull(),
    year: text('year'),
    medium: text('medium').notNull(),
    heightIn: real('height_in'),
    widthIn: real('width_in'),
    depthIn: real('depth_in'),
    dimensionsText: text('dimensions_text'),
    category: text('category'),
    editionUniqueness: text('edition_uniqueness'),
    description: text('description'),
    provenanceSummary: text('provenance_summary'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_artworks_consignor_idx').on(t.consignorId)],
);

export const lotImages = sqliteTable(
  'lot_images',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    r2Key: text('r2_key'),
    url: text('url'),
    kind: text('kind').notNull().default('obverse'),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('sec_lot_images_artwork_idx').on(t.artworkId)],
);

/** A lot is one auction listing of an artwork (an artwork can be relisted). */
export const lots = sqliteTable(
  'lots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    lotNo: text('lot_no').notNull().unique(),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    consignorId: integer('consignor_id').references(() => consignors.id),
    /** Minimum price set by the Panel's valuers - bidding opens here. */
    basePricePaise: integer('base_price_paise').notNull(),
    /** Exact amount the seller is contracted to receive, agreed before listing. */
    sellerContractedPaise: integer('seller_contracted_paise').notNull().default(0),
    estimateLowPaise: integer('estimate_low_paise'),
    estimateHighPaise: integer('estimate_high_paise'),
    bidIncrementPaise: integer('bid_increment_paise').notNull().default(10000),
    buyerPremiumBps: integer('buyer_premium_bps').notNull().default(1250),
    sellerCommissionBps: integer('seller_commission_bps').notNull().default(1000),
    opensAt: text('opens_at'),
    closesAt: text('closes_at'),
    /** fixed = closes at closes_at; rolling = closes close_after_days after the latest bid. */
    closeMode: text('close_mode').notNull().default('fixed'),
    closeAfterDays: integer('close_after_days'),
    // draft | review | approved | live | closed | sold | unsold | withdrawn
    status: text('status').notNull().default('draft'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_lots_artwork_idx').on(t.artworkId), index('sec_lots_status_idx').on(t.status)],
);

/** Every bid is stored; highest bid at close wins. */
export const bids = sqliteTable(
  'bids',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    lotId: integer('lot_id')
      .notNull()
      .references(() => lots.id),
    bidderClerkUserId: text('bidder_clerk_user_id').notNull(),
    bidderName: text('bidder_name'),
    amountPaise: integer('amount_paise').notNull(),
    placedAt: text('placed_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    // active | outbid | winning | withdrawn
    status: text('status').notNull().default('active'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index('sec_bids_lot_idx').on(t.lotId),
    index('sec_bids_bidder_idx').on(t.bidderClerkUserId),
  ],
);

export const conditionReports = sqliteTable(
  'condition_reports',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    lotId: integer('lot_id').references(() => lots.id),
    preparedBy: text('prepared_by'),
    examinedAt: text('examined_at'),
    overallGrade: text('overall_grade'),
    notes: text('notes'),
    defects: text('defects'),
    restorationHistory: text('restoration_history'),
    dimensionsVerified: integer('dimensions_verified').notNull().default(0),
    signatureVerified: integer('signature_verified').notNull().default(0),
    reportFileKey: text('report_file_key'),
    status: text('status').notNull().default('draft'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_condition_reports_artwork_idx').on(t.artworkId)],
);

export const valuations = sqliteTable(
  'valuations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    lotId: integer('lot_id').references(() => lots.id),
    basePricePaise: integer('base_price_paise').notNull(),
    estimateLowPaise: integer('estimate_low_paise'),
    estimateHighPaise: integer('estimate_high_paise'),
    reasoning: text('reasoning'),
    valuationDate: text('valuation_date'),
    status: text('status').notNull().default('draft'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_valuations_artwork_idx').on(t.artworkId)],
);

/** Provenance chain; gaps are recorded explicitly with isGap = 1. */
export const provenanceRecords = sqliteTable(
  'provenance_records',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id')
      .notNull()
      .references(() => artworks.id),
    sequenceNo: integer('sequence_no').notNull().default(0),
    periodFrom: text('period_from'),
    periodTo: text('period_to'),
    ownerName: text('owner_name'),
    acquisitionMethod: text('acquisition_method'),
    location: text('location'),
    sourceDocument: text('source_document'),
    isGap: integer('is_gap').notNull().default(0),
    notes: text('notes'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('sec_provenance_artwork_idx').on(t.artworkId)],
);

export const insurancePolicies = sqliteTable(
  'insurance_policies',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // Insurer id refers to the panel/partners database (no cross-DB FK).
    insurerId: integer('insurer_id'),
    artworkId: integer('artwork_id').references(() => artworks.id),
    lotId: integer('lot_id').references(() => lots.id),
    orderId: integer('order_id'),
    coverageType: text('coverage_type').notNull().default('transit'),
    policyNumber: text('policy_number'),
    coverageAmountPaise: integer('coverage_amount_paise'),
    premiumPaise: integer('premium_paise'),
    validFrom: text('valid_from'),
    validTo: text('valid_to'),
    status: text('status').notNull().default('active'),
    documentKey: text('document_key'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('sec_insurance_lot_idx').on(t.lotId)],
);

export const orders = sqliteTable(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    lotId: integer('lot_id')
      .notNull()
      .references(() => lots.id),
    buyerClerkUserId: text('buyer_clerk_user_id').notNull(),
    finalPricePaise: integer('final_price_paise').notNull(),
    buyerPremiumBps: integer('buyer_premium_bps').notNull().default(1250),
    buyerPremiumPaise: integer('buyer_premium_paise').notNull().default(0),
    gstPaise: integer('gst_paise').notNull().default(0),
    totalPaise: integer('total_paise').notNull().default(0),
    sellerCommissionBps: integer('seller_commission_bps').notNull().default(1000),
    sellerCommissionPaise: integer('seller_commission_paise').notNull().default(0),
    netToConsignorPaise: integer('net_to_consignor_paise').notNull().default(0),
    escrowStatus: text('escrow_status').notNull().default('pending'),
    paymentStatus: text('payment_status').notNull().default('pending'),
    paymentRef: text('payment_ref'),
    deliveryQuotePaise: integer('delivery_quote_paise'),
    deliveryInsured: integer('delivery_insured').notNull().default(0),
    shippingName: text('shipping_name'),
    shippingPhone: text('shipping_phone'),
    shippingAddress: text('shipping_address'),
    shippingCity: text('shipping_city'),
    shippingState: text('shipping_state'),
    shippingPincode: text('shipping_pincode'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    settledAt: text('settled_at'),
  },
  (t) => [
    index('sec_orders_buyer_idx').on(t.buyerClerkUserId),
    uniqueIndex('sec_orders_lot_unique').on(t.lotId),
  ],
);

export const shipments = sqliteTable(
  'shipments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id),
    carrier: text('carrier'),
    awb: text('awb'),
    trackingStatus: text('tracking_status'),
    insurancePolicyId: integer('insurance_policy_id'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at'),
  },
  (t) => [index('sec_shipments_order_idx').on(t.orderId)],
);

/** Public provenance/verification ledger - chronological record of each step. */
export const ledgerEvents = sqliteTable(
  'ledger_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    artworkId: integer('artwork_id').references(() => artworks.id),
    lotId: integer('lot_id').references(() => lots.id),
    eventType: text('event_type').notNull(),
    eventAt: text('event_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    title: text('title'),
    description: text('description'),
    actorType: text('actor_type'),
    actorId: text('actor_id'),
    actorName: text('actor_name'),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    isPublic: integer('is_public').notNull().default(1),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index('sec_ledger_artwork_idx').on(t.artworkId), index('sec_ledger_lot_idx').on(t.lotId)],
);

export const secondarySettings = sqliteTable('secondary_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
