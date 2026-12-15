-- Admin-only internal notes on tickets (never shown to the client). Additive
-- only, nothing existing is changed or dropped.

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN "internal_notes" TEXT;
