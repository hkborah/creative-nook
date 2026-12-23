/**
 * Creative Nook pricing engine — SINGLE SOURCE OF TRUTH.
 *
 * Business rules (confirmed):
 *  - Seller enters expected earnings E.
 *  - Creative Nook adds a 40% commission on top of E.
 *  - Optional round-up of the pre-GST price to the nearest ₹100 (default ON).
 *  - GST (GoI norms: 12% for original artworks, HSN 9701) is added on top and
 *    borne by the customer.
 *  - CN pays Razorpay gateway fees and Shiprocket shipping out of its 40%.
 *  - Customer sees only: price (pre-GST), GST, total.
 *  - Seller payout is deferred until after delivery; TDS (194O) is withheld on
 *    the gross sale and TCS (206C(1H)) is recorded as a platform ledger entry.
 *
 * All amounts are integer PAISE to avoid floating-point drift in invoices.
 */

export const DEFAULT_SETTINGS = {
  commissionBps: 4000, // 40%
  gstRateBps: 1200, // 12% — original artworks, HSN 9701 (Govt. of India norm)
  tdsRateBps: 100, // 1% — TDS u/s 194O on gross sale, deducted from seller payout
  tcsRateBps: 10, // 0.1% — TCS u/s 206C(1H), recorded on buyer receipts (platform ledger)
  roundTo100Default: true,
  roundTo100Enabled: true,
  holdDaysAfterDelivery: 0, // payout released immediately after delivery confirmation
};

export interface PricingSettings {
  commissionBps: number;
  gstRateBps: number;
  tdsRateBps: number;
  tcsRateBps: number;
  roundTo100Enabled: boolean;
}

export interface PricingBreakdown {
  expectedEarnings: number; // paise — what the seller typed
  commissionAmount: number; // paise — 40% of expectedEarnings
  preGstPriceRaw: number; // paise — before rounding
  roundingDelta: number; // paise — added by ₹100 round-up (0 when disabled)
  preGstPrice: number; // paise — what the customer sees as "price"
  gstAmount: number; // paise
  customerTotal: number; // paise — amount actually charged via Razorpay
}

/** Compute seller-facing pricing from expected earnings (40% commission, GST, optional ₹100 round-up). */
export function computePricing(
  expectedEarningsPaise: number,
  settings: PricingSettings,
  roundTo100: boolean,
): PricingBreakdown {
  const E = Math.max(0, Math.round(expectedEarningsPaise));
  const commissionAmount = Math.round((E * settings.commissionBps) / 10000);
  const preGstPriceRaw = E + commissionAmount;
  let preGstPrice = preGstPriceRaw;
  let roundingDelta = 0;
  if (roundTo100 && settings.roundTo100Enabled) {
    // ₹100 = 10,000 paise
    preGstPrice = Math.ceil(preGstPriceRaw / 10000) * 10000;
    roundingDelta = preGstPrice - preGstPriceRaw;
  }
  const gstAmount = Math.round((preGstPrice * settings.gstRateBps) / 10000);
  const customerTotal = preGstPrice + gstAmount;
  return {
    expectedEarnings: E,
    commissionAmount,
    preGstPriceRaw,
    roundingDelta,
    preGstPrice,
    gstAmount,
    customerTotal,
  };
}

export interface PayoutBreakdown {
  grossSale: number; // paise — pre-GST price (TDS/TCS base per 194O)
  cnCommission: number; // paise — preGstPrice - expectedEarnings
  tdsAmount: number; // paise — withheld from seller payout
  tcsAmount: number; // paise — platform ledger entry (not deducted from seller)
  netPayout: number; // paise — E - TDS
}

/** Compute the seller payout breakdown (gross, commission, TDS, TCS, net). */
export function computePayout(
  expectedEarningsPaise: number,
  preGstPricePaise: number,
  settings: Pick<PricingSettings, 'tdsRateBps' | 'tcsRateBps'>,
): PayoutBreakdown {
  const E = Math.max(0, Math.round(expectedEarningsPaise));
  const P = Math.max(0, Math.round(preGstPricePaise));
  const tdsAmount = Math.round((P * settings.tdsRateBps) / 10000);
  const tcsAmount = Math.round((P * settings.tcsRateBps) / 10000);
  return {
    grossSale: P,
    cnCommission: P - E,
    tdsAmount,
    tcsAmount,
    netPayout: E - tdsAmount,
  };
}

/* ---------- formatting helpers ---------- */

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(rupees);
}

/** Convert integer paise to rupees. */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}
