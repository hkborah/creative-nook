-- Canonical valuation band ids: 0-99l (under ₹1,00,000), 1l-5l (₹1,00,000 to <₹5,00,000), 5l-plus (₹5,00,000+).
-- Recomputes every artwork from its price so any stale band id (e.g. 0-99k / 1-3l) is overwritten.
UPDATE `artworks`
SET `valuation_band` = CASE
	WHEN `pre_gst_price` < 10000000 THEN '0-99l'
	WHEN `pre_gst_price` < 50000000 THEN '1l-5l'
	ELSE '5l-plus'
END;
