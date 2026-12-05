-- Coach K's Training: pricing + scheduling details from phone call (2026-12-05).
-- Initial CCW $375, add-a-gun $25. Small classes (3–5). Inquiry-only scheduling.
-- Classroom locally; live fire at a private law-enforcement range.
UPDATE carry_class_vendor_data
SET
  price_16hr_full = '375',
  price_add_a_gun = '25',
  booking_capability = 'inquiry_only',
  email = COALESCE(NULLIF(TRIM(email), ''), 'kealii@coachkstraining.com'),
  enrichment_confidence = 'high',
  confidence_notes = 'Manual update 2026-12-05 from instructor call: initial CCW $375, $25/gun; class size up to 3–5; schedule by phone or email; local classroom + private LE shooting range. No renewal price confirmed.',
  vendor_description = 'Coach K''s Training is an Orange County–based firearms and skills training provider offering CCW instruction in small classes of up to 3–5 students. Classroom instruction is held locally, with live-fire qualification at a private law enforcement shooting range. The initial CCW course is $375, plus $25 per additional gun. Classes are scheduled by phone or email — reach out to set a time.',
  updated_at = now()
WHERE website_url ILIKE '%coachkstraining.com%'
  AND (
    price_16hr_full IS DISTINCT FROM '375'
    OR price_add_a_gun IS DISTINCT FROM '25'
    OR booking_capability IS DISTINCT FROM 'inquiry_only'
    OR enrichment_confidence IS DISTINCT FROM 'high'
    OR vendor_description IS DISTINCT FROM 'Coach K''s Training is an Orange County–based firearms and skills training provider offering CCW instruction in small classes of up to 3–5 students. Classroom instruction is held locally, with live-fire qualification at a private law enforcement shooting range. The initial CCW course is $375, plus $25 per additional gun. Classes are scheduled by phone or email — reach out to set a time.'
  );
