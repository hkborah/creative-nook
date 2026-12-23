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

  it('derives valuation bands from pre-GST price in paise', () => {
    expect(valuationBandForPrice(50_00_000)).toBeNull(); // ₹50,000 — below ₹1L
    expect(valuationBandForPrice(1_00_00_000)).toBe('1-3l'); // ₹1L
    expect(valuationBandForPrice(3_00_00_000)).toBe('3-8l'); // ₹3L
    expect(valuationBandForPrice(8_00_00_000)).toBe('8-15l'); // ₹8L
    expect(valuationBandForPrice(13_99_860)).toBeNull();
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
