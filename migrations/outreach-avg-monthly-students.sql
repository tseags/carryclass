-- Per-instructor average monthly students for GMV pipeline projections.
-- Apply: npm run migrate:sql -- --file migrations/outreach-avg-monthly-students.sql --target listings

ALTER TABLE "OutreachContact"
  ADD COLUMN IF NOT EXISTS "avgMonthlyStudents" INTEGER;
