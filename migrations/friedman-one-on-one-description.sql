-- Friedman Firearms Training: clarify exclusive 1:1 training (2026-12-12).
-- Source: https://www.friedmanfirearmstraining.com/mobile-ccw-training
-- Instructor states: "I do not conduct group classes! I train one-on-one for a better outcome!"

UPDATE carry_class_vendor_data
SET
  enrichment_confidence = 'high',
  confidence_notes = 'Manual update 2026-12-12 from instructor website: training is exclusively one-on-one — no group classes. Mobile CCW training available. Approved by Contra Costa County Sheriff and several Bay Area police departments.',
  vendor_description = 'Friedman Firearms Training offers CCW instruction exclusively as private one-on-one sessions — no group classes. Based in Pleasant Hill, instructor Peter M. Friedman provides mobile training that meets California PC 26165 / SB2 requirements for both initial (16-hour) and renewal (8-hour) applicants. Classroom work can be done at his Pleasant Hill office or at the student''s location (travel may apply), with live-fire at a local range. He is approved by the Contra Costa County Sheriff and by police departments including Gilroy, Palo Alto, Pleasant Hill, Los Altos, and San Leandro. Course completion certificates are issued upon finishing required training. Appointments are scheduled by phone or email.',
  updated_at = now()
WHERE website_url ILIKE '%friedmanfirearmstraining%'
  AND (
    enrichment_confidence IS DISTINCT FROM 'high'
    OR vendor_description IS DISTINCT FROM 'Friedman Firearms Training offers CCW instruction exclusively as private one-on-one sessions — no group classes. Based in Pleasant Hill, instructor Peter M. Friedman provides mobile training that meets California PC 26165 / SB2 requirements for both initial (16-hour) and renewal (8-hour) applicants. Classroom work can be done at his Pleasant Hill office or at the student''s location (travel may apply), with live-fire at a local range. He is approved by the Contra Costa County Sheriff and by police departments including Gilroy, Palo Alto, Pleasant Hill, Los Altos, and San Leandro. Course completion certificates are issued upon finishing required training. Appointments are scheduled by phone or email.'
  );
