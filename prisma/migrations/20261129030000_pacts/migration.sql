-- Generalises the Pop Pact into "My Pacts": any habit, any goblin, as many as
-- someone wants. Purely additive — the original PopPact tables are left in
-- place and their contents are copied across, not moved.

-- CreateEnum
CREATE TYPE "PactMode" AS ENUM ('ELIMINATE', 'REDUCE');

-- CreateEnum
CREATE TYPE "PactPeriod" AS ENUM ('DAY', 'WEEK', 'MONTH');

-- CreateEnum
CREATE TYPE "PactStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PactDayStatus" AS ENUM ('CLEAN', 'WITHIN_LIMIT', 'SLIP');

-- CreateEnum
CREATE TYPE "PactMilestoneKind" AS ENUM ('STREAK', 'CUMULATIVE', 'MONEY', 'ITEMS');

-- CreateTable
CREATE TABLE "Pact" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "habitKey" TEXT NOT NULL DEFAULT 'CUSTOM',
    "goblinName" TEXT NOT NULL,
    "goblinStyle" TEXT NOT NULL DEFAULT 'CUP',
    "goblinIcon" TEXT,
    "motivation" TEXT,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mode" "PactMode" NOT NULL DEFAULT 'ELIMINATE',
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "status" "PactStatus" NOT NULL DEFAULT 'ACTIVE',
    "streakStart" DATE NOT NULL,
    "longestStreakDays" INTEGER NOT NULL DEFAULT 0,
    "limitAmount" DOUBLE PRECISION,
    "limitPeriod" "PactPeriod" NOT NULL DEFAULT 'DAY',
    "baselineAmount" DOUBLE PRECISION,
    "baselinePeriod" "PactPeriod" NOT NULL DEFAULT 'DAY',
    "costPerItem" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "trackMoney" BOOLEAN NOT NULL DEFAULT false,
    "shareWithSupporters" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PactDay" (
    "id" TEXT NOT NULL,
    "pactId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "PactDayStatus" NOT NULL DEFAULT 'CLEAN',
    "itemsConsumed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "baselinePerDay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costPerItem" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PactDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PactEvent" (
    "id" TEXT NOT NULL,
    "pactId" TEXT NOT NULL,
    "type" "PopPactEventType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "PactEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PactMilestone" (
    "id" TEXT NOT NULL,
    "pactId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" "PactMilestoneKind" NOT NULL,
    "label" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PactMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Pact_userId_status_idx" ON "Pact"("userId", "status");

-- CreateIndex
CREATE INDEX "PactDay_pactId_date_idx" ON "PactDay"("pactId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PactDay_pactId_date_key" ON "PactDay"("pactId", "date");

-- CreateIndex
CREATE INDEX "PactEvent_pactId_occurredAt_idx" ON "PactEvent"("pactId", "occurredAt");

-- CreateIndex
CREATE INDEX "PactMilestone_pactId_earnedAt_idx" ON "PactMilestone"("pactId", "earnedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PactMilestone_pactId_key_key" ON "PactMilestone"("pactId", "key");

-- AddForeignKey
ALTER TABLE "Pact" ADD CONSTRAINT "Pact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PactDay" ADD CONSTRAINT "PactDay_pactId_fkey" FOREIGN KEY ("pactId") REFERENCES "Pact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PactEvent" ADD CONSTRAINT "PactEvent_pactId_fkey" FOREIGN KEY ("pactId") REFERENCES "Pact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PactMilestone" ADD CONSTRAINT "PactMilestone_pactId_fkey" FOREIGN KEY ("pactId") REFERENCES "Pact"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Migrate every existing Pop Pact into the new system, keeping its start
-- date, streak anchor, longest streak and motivation exactly as they are.
-- The original rows stay untouched as a safety net.
-- ---------------------------------------------------------------------------
INSERT INTO "Pact" (
  "id", "userId", "name", "habitKey", "goblinName", "goblinStyle", "motivation",
  "reasons", "mode", "startDate", "status", "streakStart", "longestStreakDays",
  "limitPeriod", "baselinePeriod", "currency", "trackMoney", "shareWithSupporters",
  "createdAt", "updatedAt"
)
SELECT
  'migrated-' || p."id",
  p."userId",
  'The Pop Pact',
  'SODA',
  'The Pop Goblin',
  'CUP',
  p."reason",
  COALESCE(
    (SELECT array_agg(r."text" ORDER BY r."sortOrder")
     FROM "PopPactReason" r WHERE r."pactId" = p."id"),
    ARRAY[]::text[]
  ),
  'ELIMINATE',
  p."startDate",
  CASE WHEN p."active" THEN 'ACTIVE' ELSE 'ARCHIVED' END::"PactStatus",
  p."streakStart",
  p."longestStreakDays",
  'DAY', 'DAY', 'USD', false, false,
  p."createdAt",
  p."updatedAt"
FROM "PopPact" p
WHERE NOT EXISTS (SELECT 1 FROM "Pact" x WHERE x."id" = 'migrated-' || p."id");

-- Carry the event history across so slips and resisted cravings are not lost.
INSERT INTO "PactEvent" ("id", "pactId", "type", "occurredAt", "note")
SELECT
  'migrated-' || e."id",
  'migrated-' || e."pactId",
  e."type",
  e."occurredAt",
  e."note"
FROM "PopPactEvent" e
WHERE EXISTS (SELECT 1 FROM "Pact" x WHERE x."id" = 'migrated-' || e."pactId")
  AND NOT EXISTS (SELECT 1 FROM "PactEvent" y WHERE y."id" = 'migrated-' || e."id");

-- ---------------------------------------------------------------------------
-- Weight, body measurements and progress photos become private to their
-- owner, with no way to share them inside Fast Forward. Existing grants are
-- switched off here as well as ignored on read, so the stored state matches
-- the rule rather than merely being overridden by it.
--
-- The rows are disabled rather than deleted: nothing is destroyed, and the
-- history of what was once granted remains inspectable.
-- ---------------------------------------------------------------------------
UPDATE "ViewerModulePermission"
SET "enabled" = false
WHERE "module" IN ('WEIGHT', 'WEIGHT_TREND', 'MEASUREMENTS', 'PROGRESS_PHOTOS');
