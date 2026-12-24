/**
 * Pricing engine unit tests - the plan's verification examples, executable.
 * Run: npx tsx scripts/pricing.test.ts
 */
import { computePayout, computePricing, DEFAULT_SETTINGS } from '../shared/pricing';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${name}  (${actual} ${ok ? '==' : '!= expected ' + expected})`,
  );
}

const s = DEFAULT_SETTINGS;

// E = ₹10,000 → P = ₹14,000, GST 12% = ₹1,680, total = ₹15,680
const a = computePricing(10_00_000, s, true);
check('E=10000 → preGstPrice', a.preGstPrice, 14_00_000);
check('E=10000 → gstAmount', a.gstAmount, 1_68_000);
check('E=10000 → customerTotal', a.customerTotal, 15_68_000);
check('E=10000 → commissionAmount', a.commissionAmount, 4_00_000);
check('E=10000 → roundingDelta', a.roundingDelta, 0);

// E = ₹9,999 → P = ceil(13,998.60 / 100) × 100 = ₹14,000
const b = computePricing(9_99_900, s, true);
check('E=9999 → preGstPrice rounds up', b.preGstPrice, 14_00_000);
check('E=9999 → roundingDelta', b.roundingDelta, 140); // ₹1.40
check('E=9999 → customerTotal', b.customerTotal, 15_68_000);

// Rounding off → exact value (13998.60)
const c = computePricing(9_99_900, { ...s, roundTo100Enabled: true }, false);
check('rounding off → preGstPrice exact', c.preGstPrice, 13_99_860);
check('rounding off → roundingDelta 0', c.roundingDelta, 0);

// Payout: TDS 1% of P, net = E − TDS; TCS 0.1% of P (ledger)
const p = computePayout(10_00_000, 14_00_000, s);
check('payout → grossSale', p.grossSale, 14_00_000);
check('payout → tdsAmount (1%)', p.tdsAmount, 14_000);
check('payout → tcsAmount (0.1%)', p.tcsAmount, 1_400);
check('payout → netPayout = E − TDS', p.netPayout, 9_86_000);

if (failures > 0) {
  console.log(`\n${failures} test(s) FAILED`);
  process.exit(1);
} else {
  console.log('\nAll pricing tests passed.');
}
