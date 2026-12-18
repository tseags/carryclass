-- Add Gryphon Gun Works / Uncle Ed's Outfitters course fees from atascaderogunshop.com.
-- Pricing was on the site but never initially scraped (confirmed 2026-12-15).
-- Initial training (2 day): $250. Renewal training (1 day): $150.
UPDATE carry_class_vendor_data
SET
  price_16hr_full = '250',
  price_8hr_renewal = '150',
  enrichment_confidence = 'high',
  confidence_notes = 'Pricing confirmed 2026-12-15 from atascaderogunshop.com (Uncle Ed''s Outfitters): 2-day initial training $250; 1-day renewal training $150. Previously missing from scrape.',
  updated_at = now()
WHERE vendor_name ILIKE 'Gryphon Gun Works'
  AND website_url ILIKE '%atascaderogunshop%'
  AND (
    price_16hr_full IS DISTINCT FROM '250'
    OR price_8hr_renewal IS DISTINCT FROM '150'
  );
