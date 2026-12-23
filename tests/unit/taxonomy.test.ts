import { describe, expect, it } from 'vitest';
import {
  scaleBandForLongestSide,
  valuationBandForPrice,
  mediumTierFor,
  AVAILABILITY_OPTIONS,
  MEDIUM_FILTERS,
} from '../../shared/taxonomy';

describe('taxonomy helpers', () => {
  it('derives scale bands from the longest side', () => {
    expect(scaleBandForLongestSide(12)).toBe('intimate');
    expect(scaleBandForLongestSide(24)).toBe('statement');
    expect(scaleBandForLongestSide(47)).toBe('statement');
    expect(scaleBandForLongestSide(48)).toBe('monumental');
  });

  it('derives the new valuation bands from pre-GST price in paise', () => {
    expect(valuationBandForPrice(0)).toBe('0-99k');
    expect(valuationBandForPrice(50_00_000)).toBe('0-99k'); // ₹50,000
    expect(valuationBandForPrice(9_900_000)).toBe('0-99k'); // ₹99,000
    expect(valuationBandForPrice(10_000_000)).toBe('1l-5l'); // ₹1,00,000
    expect(valuationBandForPrice(49_999_900)).toBe('1l-5l'); // ₹4,99,999
    expect(valuationBandForPrice(50_000_000)).toBe('5l-plus'); // ₹5,00,000
    expect(valuationBandForPrice(500_000_000)).toBe('5l-plus'); // ₹50,00,000
  });

  it('resolves medium tiers by id', () => {
    expect(mediumTierFor('oil')?.label).toBeTruthy();
    expect(mediumTierFor('not-a-medium')).toBeUndefined();
  });

  it('keeps the five catalog filter controls and art-only availability', () => {
    expect(MEDIUM_FILTERS[0].id).toBe('all');
    expect(AVAILABILITY_OPTIONS.map((o) => o.id)).toEqual([
      'drop_01',
      'collector_resale',
      'b2b_staged',
    ]);
  });
});
