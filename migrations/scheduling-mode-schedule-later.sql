-- Per–class-type scheduling mode + unscheduled (schedule-after-booking) bookings.
-- Apply with DATABASE_URL when vendor refs differ (see vendor-data rule):
--   npm run check:vendor-db-env
--   npx prisma db execute --file migrations/scheduling-mode-schedule-later.sql --schema prisma/schema.prisma

-- Onboarding catalog: fixed_slot (default) | instructor_contacts
ALTER TABLE vendor_class_types
  ADD COLUMN IF NOT EXISTS scheduling_mode text NOT NULL DEFAULT 'fixed_slot';

-- Prisma booking path: allow paid bookings without a ClassSession (schedule later).
ALTER TABLE "Booking"
  ALTER COLUMN "classSessionId" DROP NOT NULL;

ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "bookedClassType" TEXT;

ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "schedulingMode" TEXT;

CREATE INDEX IF NOT EXISTS "Booking_bookedClassType_idx" ON "Booking" ("bookedClassType");

-- Fee snapshot may be created before a session exists (schedule-later checkout).
ALTER TABLE "CheckoutFeeSnapshot"
  ALTER COLUMN "classSessionId" DROP NOT NULL;
