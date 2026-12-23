-- Recompute stored valuation bands for the new price bands:
-- 0-99k (under ₹1,00,000), 1l-5l (₹1,00,000 to <₹5,00,000), 5l-plus (₹5,00,000+).
UPDATE `artworks`
SET `valuation_band` = CASE
	WHEN `pre_gst_price` < 10000000 THEN '0-99k'
	WHEN `pre_gst_price` < 50000000 THEN '1l-5l'
	ELSE '5l-plus'
END;
