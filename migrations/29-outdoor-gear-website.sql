-- Point 29 Outdoor Gear / Threat Scenarios listings at their training booking site.
UPDATE carry_class_vendor_data
SET
  website_url = 'https://threatscenarios.com/',
  updated_at = now()
WHERE (
    vendor_name ILIKE '%29 Outdoor Gear%'
    OR vendor_name ILIKE '%Threat Scenarios%'
    OR website_url ILIKE '%29outdoorgear.com%'
    OR website_url ILIKE '%29og.com%'
  )
  AND website_url IS DISTINCT FROM 'https://threatscenarios.com/';
