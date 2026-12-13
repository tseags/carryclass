-- Gibb Tactical: pricing from website store (2026-12-12).
-- 16 Hour CCW Course $350; CCW Renewal 8 Hour Course $164.
UPDATE carry_class_vendor_data
SET
  price_16hr_full = '350',
  price_8hr_renewal = '164',
  enrichment_confidence = 'high',
  confidence_notes = 'Manual update 2026-12-12 from gibbtactical.com store: 16-hour CCW course $350; 8-hour CCW renewal $164.',
  updated_at = now()
WHERE website_url ILIKE '%gibbtactical%'
  AND (
    price_16hr_full IS DISTINCT FROM '350'
    OR price_8hr_renewal IS DISTINCT FROM '164'
  );
