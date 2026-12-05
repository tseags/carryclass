-- Manual "good fit" star for /outreach contacts. Sync never writes this column.
-- Apply: npm run migrate:sql -- --file migrations/outreach-starred.sql --target listings

ALTER TABLE "OutreachContact"
  ADD COLUMN IF NOT EXISTS "starred" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "OutreachContact_starred_idx" ON "OutreachContact"("starred");
