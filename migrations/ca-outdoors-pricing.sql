-- Correct CA Outdoors course fees from caoutdoors360.com (2026-11-10).
-- Listed tuition is $199 initial / $99 renewal. Each course also has a $25 range fee.
UPDATE carry_class_vendor_data
SET
  price_16hr_full = '199',
  price_8hr_renewal = '99',
  enrichment_confidence = 'high',
  confidence_notes = 'Confirmed 2026-11-10 from caoutdoors360.com: 16-hour initial CCW course $199 + $25 range fee; 8-hour renewal CCW course $99 + $25 range fee.',
  vendor_description = 'CA Outdoors is a San Bernardino County Sheriff Department and Riverside County Sheriff''s Office approved CCW training vendor located in Fontana. They partner with West End Gun Club to provide professional firearms training. The 16-hour initial CCW course is $199 and the 8-hour renewal CCW course is $99, each plus a $25 range fee. The company is staffed by DOJ, P.O.S.T., BSIS, BCI, and NRA certified firearms training instructors and serves many law enforcement professionals.',
  updated_at = now()
WHERE vendor_name ILIKE 'CA Outdoors'
  AND website_url ILIKE '%caoutdoors360.com%'
  AND (
    price_16hr_full IS DISTINCT FROM '199'
    OR price_8hr_renewal IS DISTINCT FROM '99'
  );
