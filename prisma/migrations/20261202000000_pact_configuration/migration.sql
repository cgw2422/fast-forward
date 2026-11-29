-- Pacts become a configuration rather than a soda tracker with extra steps.
--
-- Additive only. Existing pacts keep every row they have: the backfill below
-- copies their current settings into the new columns so a soda or energy-drink
-- pact behaves exactly as it did, with the same streaks, savings and history.

-- A third kind of pact: building a good habit rather than cutting one.
ALTER TYPE "PactMode" ADD VALUE IF NOT EXISTS 'BUILD';

ALTER TABLE "Pact"
  ADD COLUMN IF NOT EXISTS "targetAmount" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "targetPeriod" "PactPeriod" NOT NULL DEFAULT 'DAY',
  ADD COLUMN IF NOT EXISTS "unit"         TEXT NOT NULL DEFAULT 'ITEMS',
  ADD COLUMN IF NOT EXISTS "unitLabel"    TEXT;

-- Carry the existing limit over, so a pact that already had one keeps it.
UPDATE "Pact"
   SET "targetAmount" = "limitAmount",
       "targetPeriod" = "limitPeriod"
 WHERE "targetAmount" IS NULL
   AND "limitAmount" IS NOT NULL;

-- The habits that existed before this all counted discrete things, so give
-- them the unit they were really using instead of a generic one.
UPDATE "Pact" SET "unit" = 'DRINKS'
 WHERE "unit" = 'ITEMS' AND "habitKey" IN ('SODA', 'ENERGY_DRINKS', 'ALCOHOL', 'COFFEE');
UPDATE "Pact" SET "unit" = 'CIGARETTES'
 WHERE "unit" = 'ITEMS' AND "habitKey" IN ('SMOKING', 'VAPING');
UPDATE "Pact" SET "unit" = 'MINUTES'
 WHERE "unit" = 'ITEMS' AND "habitKey" IN ('SOCIAL_MEDIA', 'SCREEN_TIME', 'GAMING', 'TV');

CREATE TABLE IF NOT EXISTS "PactEntry" (
  "id"       TEXT             NOT NULL,
  "pactId"   TEXT             NOT NULL,
  "date"     DATE             NOT NULL,
  "amount"   DOUBLE PRECISION NOT NULL,
  "note"     TEXT,
  "loggedAt" TIMESTAMP(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PactEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PactEntry_pactId_date_idx" ON "PactEntry" ("pactId", "date");

DO $$
BEGIN
  ALTER TABLE "PactEntry"
    ADD CONSTRAINT "PactEntry_pactId_fkey"
    FOREIGN KEY ("pactId") REFERENCES "Pact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
