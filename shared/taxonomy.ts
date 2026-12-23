/**
 * Creative Nook institutional taxonomy.
 * Primary segregation: Medium (5 tiers). Secondary: substrate / panel format /
 * framing state. Curatorial movement tags + derived scale & valuation bands.
 * (The "Explicit Exclusion List" has been removed per product decision —
 *  no mediums are hard-blocked at listing time.)
 */

export interface MediumTier {
  id: string;
  label: string;
  positioning: string;
  subvariants: string[];
}

export const MEDIUM_TIERS: MediumTier[] = [
  {
    id: 'oil',
    label: 'Oil on Canvas / Linen',
    positioning: 'The Flagship Tier',
    subvariants: ['Traditional Oil', 'Oil & Cold Wax', 'Heavy Impasto'],
  },
  {
    id: 'acrylic',
    label: 'Acrylic on Canvas',
    positioning: 'The Contemporary Workhorse',
    subvariants: ['Standard Acrylic', 'Acrylic & Gel Mediums', 'Acrylic Stain'],
  },
  {
    id: 'mixed_media',
    label: 'Mixed Media & Textured Works',
    positioning: 'High-Alpha Emerging Tier',
    subvariants: [
      'Mineral Pigments',
      'Gold / Silver Leaf',
      'Sealed Charcoal',
      'Sand & Textile Fibers',
      'Regional Organic Materials',
    ],
  },
  {
    id: 'works_on_paper',
    label: 'Works on Paper',
    positioning: "The Collector's Entry Tier",
    subvariants: ['Watercolor', 'Gouache', 'Ink', 'Tempera'],
  },
  {
    id: 'natural_pigment',
    label: 'Natural Pigment & Regional Heritage',
    positioning: 'Our Unfair Moat',
    subvariants: ['Mineral Pigments', 'Earth Tones', 'Vegetable Dyes', 'Traditional Tempera'],
  },
];

export interface Option {
  id: string;
  label: string;
}

export const SUBSTRATES: Option[] = [
  { id: 'stretched_linen', label: 'Stretched Linen' },
  { id: 'stretched_cotton', label: 'Stretched Cotton Canvas' },
  { id: 'archival_cotton_paper', label: 'Archival Cotton Paper' },
  { id: 'wood_birch_panel', label: 'Wood / Birch Panel' },
];

export const PANEL_FORMATS: Option[] = [
  { id: 'single', label: 'Single Panel (Monolith)' },
  { id: 'diptych', label: 'Diptych (2-Panel Set)' },
  { id: 'triptych_polyptych', label: 'Triptych / Polyptych (3+ Panel Set)' },
];

export const FRAMING_STATES: Option[] = [
  { id: 'gallery_wrap', label: 'Gallery Wrap (Unframed)' },
  { id: 'open_face_float', label: 'Open-Face Float Frame' },
  { id: 'museum_glazed', label: 'Museum-Glazed Frame' },
];

export const MOVEMENT_TAGS: Option[] = [
  { id: 'neo_abstract_minimalist', label: 'Neo-Abstract & Minimalist' },
  { id: 'contemporary_figurative', label: 'Contemporary Figurative & Narrative' },
  { id: 'neo_traditional_regional', label: 'Neo-Traditional & Regional Modernism' },
  { id: 'architectural_landscape', label: 'Architectural & Landscape Abstraction' },
];

/* ---- Catalog filter controls (exactly 5) ---- */

export const MEDIUM_FILTERS: Option[] = [
  { id: 'all', label: 'All Paintings' },
  { id: 'oil', label: 'Oil' },
  { id: 'acrylic', label: 'Acrylic' },
  { id: 'mixed_media', label: 'Mixed Media' },
  { id: 'works_on_paper', label: 'Works on Paper' },
  { id: 'natural_pigment', label: 'Natural Pigments' },
];

export const FORMAT_FILTERS: Option[] = [
  { id: 'single', label: 'Single Canvas' },
  { id: 'diptych', label: 'Diptych' },
  { id: 'triptych_polyptych', label: 'Triptych' },
];

export interface ValuationBand {
  id: string;
  label: string;
  minPaise: number; // inclusive
  maxPaise: number | null; // exclusive; null = open
}

export const VALUATION_BANDS: ValuationBand[] = [
  // Boundaries are contiguous: under ₹1,00,000 · ₹1,00,000–<₹5,00,000 · ₹5,00,000 and above.
  { id: '0-99k', label: '₹0 – ₹99,000', minPaise: 0, maxPaise: 10000000 },
  { id: '1l-5l', label: '₹1,00,000 – ₹4,99,999', minPaise: 10000000, maxPaise: 50000000 },
  { id: '5l-plus', label: 'Over ₹5,00,000', minPaise: 50000000, maxPaise: null },
];

export interface ScaleBand {
  id: string;
  label: string;
  minIn: number; // longest side, inches — inclusive
  maxIn: number | null; // exclusive
}

export const SCALE_BANDS: ScaleBand[] = [
  { id: 'intimate', label: 'Intimate (< 24")', minIn: 0, maxIn: 24 },
  { id: 'statement', label: 'Statement (24" – 48")', minIn: 24, maxIn: 48 },
  { id: 'monumental', label: 'Monumental (48"+)', minIn: 48, maxIn: null },
];

export const AVAILABILITY_OPTIONS: Option[] = [
  { id: 'drop_01', label: 'Live in Drop 01' },
  { id: 'collector_resale', label: 'Collector Resale' },
  { id: 'b2b_staged', label: 'B2B Staged' },
];

/* ---- Genesis guardrail helpers ---- */

// Touch-dry window (hours) before a work may go live, per medium tier.
export const TOUCH_DRY_HOURS: Record<string, number> = {
  oil: 24 * 14, // 14 days
  acrylic: 48,
  works_on_paper: 48,
  mixed_media: 48,
  natural_pigment: 48,
};

/** Map the longest artwork side (inches) to Intimate/Statement/Monumental. */
export function scaleBandForLongestSide(longestInches: number): string {
  if (longestInches < 24) return 'intimate';
  if (longestInches < 48) return 'statement';
  return 'monumental';
}

/** Map a pre-GST price (paise) to a valuation band id, or null when out of range. */
export function valuationBandForPrice(preGstPricePaise: number): string | null {
  for (const band of VALUATION_BANDS) {
    if (
      preGstPricePaise >= band.minPaise &&
      (band.maxPaise === null || preGstPricePaise < band.maxPaise)
    ) {
      return band.id;
    }
  }
  return null;
}

/** Look up an option label by id, falling back to the id itself. */
export function labelFor(id: string, list: Option[]): string {
  return list.find((o) => o.id === id)?.label ?? id;
}

/** Find a medium tier definition by id. */
export function mediumTierFor(id: string): MediumTier | undefined {
  return MEDIUM_TIERS.find((t) => t.id === id);
}
