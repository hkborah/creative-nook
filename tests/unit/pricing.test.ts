import { describe, expect, it } from 'vitest';
import { computePayout, computePricing, DEFAULT_SETTINGS } from '../../shared/pricing';

const s = DEFAULT_SETTINGS;

describe('pricing engine', () => {
  it('adds 40% commission and 12% GST and rounds up to ₹100 by default', () => {
    // E = ₹10,000 → P = ₹14,000, GST 12% = ₹1,680, total = ₹15,680
    const p = computePricing(10_00_000, s, true);
    expect(p.preGstPrice).toBe(14_00_000);
    expect(p.gstAmount).toBe(1_68_000);
    expect(p.customerTotal).toBe(15_68_000);
    expect(p.commissionAmount).toBe(4_00_000);
    expect(p.roundingDelta).toBe(0);
  });

  it('rounds E=₹9,999 up to the next ₹100', () => {
    const p = computePricing(9_99_900, s, true);
    expect(p.preGstPrice).toBe(14_00_000);
    expect(p.roundingDelta).toBe(140);
    expect(p.customerTotal).toBe(15_68_000);
  });

  it('keeps the exact value when rounding is disabled', () => {
    const p = computePricing(9_99_900, s, false);
    expect(p.preGstPrice).toBe(13_99_860);
    expect(p.roundingDelta).toBe(0);
  });

  it('computes payouts with TDS 1% and TCS 0.1% ledger entry', () => {
    // E = ₹10,000, P = ₹14,000
    const p = computePayout(10_00_000, 14_00_000, s);
    expect(p.grossSale).toBe(14_00_000);
    expect(p.tdsAmount).toBe(14_000);
    expect(p.tcsAmount).toBe(1_400);
    expect(p.netPayout).toBe(9_86_000);
  });
});
