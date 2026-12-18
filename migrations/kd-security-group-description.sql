-- KD Security Group: description update from phone call (2026-12-08).
-- Private one-on-one CCW/firearms training only — typically high-profile /
-- celebrity clients who prefer discreet instruction over public group classes.
UPDATE carry_class_vendor_data
SET
  enrichment_confidence = 'high',
  confidence_notes = 'Manual update 2026-12-08 from instructor call: training is private one-on-one only, typically for high-profile / celebrity clients who do not want public group classes. Protection services remain part of the business.',
  vendor_description = 'KD Security Group is a Los Angeles–area protection and training provider staffed with law enforcement officers and military veterans. CCW and firearms instruction is offered exclusively as private one-on-one training — typically for executives, celebrities, and other high-profile clients who prefer discreet instruction rather than public group classes. The company also provides estate, family, executive, celebrity, and event protection with customized security plans, risk assessment, and tactical response.',
  updated_at = now()
WHERE website_url ILIKE '%kdsecuritygroup%'
  AND (
    enrichment_confidence IS DISTINCT FROM 'high'
    OR vendor_description IS DISTINCT FROM 'KD Security Group is a Los Angeles–area protection and training provider staffed with law enforcement officers and military veterans. CCW and firearms instruction is offered exclusively as private one-on-one training — typically for executives, celebrities, and other high-profile clients who prefer discreet instruction rather than public group classes. The company also provides estate, family, executive, celebrity, and event protection with customized security plans, risk assessment, and tactical response.'
  );
