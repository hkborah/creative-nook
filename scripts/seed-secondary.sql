-- Secondary Exchange demo seed: two live sample lots.
-- Apply after the initial secondary migration:
--   npx wrangler d1 execute creativenook-secondary-db --local  --file=scripts/seed-secondary.sql
--   npx wrangler d1 execute creativenook-secondary-db --remote --file=scripts/seed-secondary.sql

-- Sample artworks (no consignor attached: these are demonstration lots).
INSERT INTO artworks
  (id, artist_name, title, year, medium, height_in, width_in, dimensions_text, category, edition_uniqueness, description, provenance_summary)
VALUES
  (
    1, 'Prabhakar Barwe', 'The Cloud Series', '1994',
    'Oil on canvas', 36, 45, '36 × 45 in (91.4 × 114.3 cm)',
    'painting', 'unique',
    'A meditative composition from Barwe''s cloud series, built from quiet geometric volumes and soft, luminous colour fields. The surface shows the artist''s characteristic care for edge, texture and the interior life of ordinary form.',
    'Artist''s estate. Private collection, Mumbai. Exhibited in a posthumous survey; catalogued and condition-verified by the Panel in 2026.'
  ),
  (
    2, 'V. S. Gaitonde', 'Untitled', '1968',
    'Ink and wash on paper', 22, 30, '22 × 30 in (55.9 × 76.2 cm)',
    'work_on_paper', 'unique',
    'A rare early paper work from Gaitonde''s non-objective period. Layered washes and calligraphic marks hover between form and emptiness - the contemplative register the artist''s later canvases would make his signature.',
    'Private collection, New Delhi, acquired directly from the artist. Documented in a 1968 exhibition catalogue. Condition report and provenance file completed by the Panel in 2026.'
  );

--> statement-breakpoint

-- Lot imagery (served from public/secondary/lots/*.svg).
INSERT INTO lot_images (artwork_id, url, kind, caption, sort_order)
VALUES
  (1, '/secondary/lots/barwe.svg', 'obverse', 'The Cloud Series, 1994 - oil on canvas', 0),
  (2, '/secondary/lots/gaitonde.svg', 'obverse', 'Untitled, 1968 - ink and wash on paper', 0);

--> statement-breakpoint

-- Two live auction lots. base_price_paise is the reserve set by the Panel's valuers.
-- Conventions: 1250 bps = 12.5% buyer premium. seller_contracted_paise is the exact payout agreed with the consignor before listing (seller_commission_bps is retained for legacy compatibility only).
INSERT INTO lots
  (id, lot_no, artwork_id, base_price_paise, seller_contracted_paise, estimate_low_paise, estimate_high_paise, bid_increment_paise, buyer_premium_bps, seller_commission_bps, opens_at, closes_at, close_mode, close_after_days, status)
VALUES
  (
    1, 'SE-001', 1,
    120000000, 108000000, 120000000, 180000000,
    500000, 1250, 1000,
    strftime('%Y-%m-%dT%H:%M:%SZ','now'),
    strftime('%Y-%m-%dT%H:%M:%SZ','now','+7 days'),
    'fixed', NULL,
    'live'
  ),
  (
    2, 'SE-002', 2,
    240000000, 216000000, 240000000, 320000000,
    10000000, 1250, 1000,
    strftime('%Y-%m-%dT%H:%M:%SZ','now'),
    strftime('%Y-%m-%dT%H:%M:%SZ','now','+7 days'),
    'fixed', NULL,
    'live'
  );

--> statement-breakpoint

-- Valuer's minimum-price rationale (approved).
INSERT INTO valuations
  (artwork_id, lot_id, base_price_paise, estimate_low_paise, estimate_high_paise, reasoning, valuation_date, status)
VALUES
  (
    1, 1, 120000000, 120000000, 180000000,
    'Barwe''s larger canvases from the 1990s have shown consistent demand at auction. The reserve reflects the calibre of the series and the work''s documented exhibition history; the estimate range allows room above the minimum.',
    date('now'), 'approved'
  ),
  (
    2, 2, 240000000, 240000000, 320000000,
    'Early Gaitonde works on paper are scarce, and this example carries strong catalogue provenance. The reserve is set at the lower estimate to encourage competitive bidding.',
    date('now'), 'approved'
  );

--> statement-breakpoint

-- Public ledger events for the sample lots.
INSERT INTO ledger_events (artwork_id, lot_id, event_type, title, description, actor_type, actor_name, is_public)
VALUES
  (1, 1, 'condition_reported', 'Condition report filed', 'Examined by the Panel; dimensions and signature verified.', 'panel', 'The Panel', 1),
  (1, 1, 'provenance_verified', 'Provenance verified', 'Ownership chain and exhibition record checked against source documents.', 'panel', 'The Panel', 1),
  (1, 1, 'insured', 'Transit cover arranged', 'Lot brought under the Panel''s transit insurance for the sale period.', 'system', 'Creative Nook', 1),
  (2, 2, 'condition_reported', 'Condition report filed', 'Examined by the Panel; paper and media stable, no restoration observed.', 'panel', 'The Panel', 1),
  (2, 2, 'provenance_verified', 'Provenance verified', 'Acquisition history and 1968 catalogue reference confirmed.', 'panel', 'The Panel', 1),
  (2, 2, 'insured', 'Transit cover arranged', 'Lot brought under the Panel''s transit insurance for the sale period.', 'system', 'Creative Nook', 1);

--> statement-breakpoint

-- Default financial settings (also serve as fallback if no row exists).
INSERT INTO secondary_settings (key, value)
VALUES
  ('currency', 'INR'),
  ('buyer_premium_bps', '1250'),
  ('seller_commission_bps', '1000');

