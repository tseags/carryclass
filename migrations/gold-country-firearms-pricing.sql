-- Gold Country Firearms: pricing from gcfguns.com/california-permit (2026-12-12).
-- Initial Permit $225; Renewal Permit $125.
UPDATE carry_class_vendor_data
SET
  price_16hr_full = '225',
  price_8hr_renewal = '125',
  enrichment_confidence = 'high',
  confidence_notes = 'Manual update 2026-12-12 from gcfguns.com/california-permit: Initial Permit $225; Renewal Permit $125. Class size limited to 12; $50 non-refundable deposit. Location: Foothill Firearm Supply, Jackson.',
  updated_at = now()
WHERE website_url ILIKE '%gcfguns%'
  AND (
    price_16hr_full IS DISTINCT FROM '225'
    OR price_8hr_renewal IS DISTINCT FROM '125'
  );
