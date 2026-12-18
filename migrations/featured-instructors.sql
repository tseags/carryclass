-- Add `featured` flag to public vendor listings and feature claimed/published instructors.
-- Safe to re-run: ADD COLUMN IF NOT EXISTS + idempotent UPDATEs.

ALTER TABLE carry_class_vendor_data
  ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT false;

UPDATE carry_class_vendor_data
SET featured = true, updated_at = now()
WHERE profile_slug IN (
  'mcbride-s-firearms-safety-proficiency-training-13d8ceb198',
  'paladin-defense-group-5195cb82fd',
  'clubb-1-investigations-llc-287cb947fd'
);

UPDATE "Vendor"
SET featured = true
WHERE slug IN (
  'mcbride-s-firearms-safety-proficiency-training-13d8ceb198',
  'paladin-defense-group-5195cb82fd',
  'clubb-1-investigations-llc-287cb947fd'
);
