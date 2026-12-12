-- Add the "Interested - lost" stage for people who showed interest then decided not to move forward.
-- Fresh installs get it from migrations/outreach-crm.sql.
-- Apply: npm run migrate:sql -- --file migrations/outreach-interested-lost.sql --target listings

ALTER TYPE "OutreachStage" ADD VALUE IF NOT EXISTS 'interested_lost' AFTER 'interested';
