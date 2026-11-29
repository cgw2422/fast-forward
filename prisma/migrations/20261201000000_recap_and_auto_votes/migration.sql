-- Weekly recaps, habits that tick themselves, and dashboard cards that can be
-- pinned or collapsed.
--
-- Additive only. Every new column is nullable or has a default, and the one
-- new table is empty on arrival, so existing rows are untouched and nothing
-- needs backfilling.

-- A habit can name the activity that completes it.
ALTER TABLE "Habit"
  ADD COLUMN IF NOT EXISTS "autoSource" TEXT,
  ADD COLUMN IF NOT EXISTS "autoPactId" TEXT;

-- An automatic tick is marked, so only it is withdrawn when the underlying
-- entry is deleted. A tick someone made by hand is theirs and stays.
ALTER TABLE "HabitCompletion"
  ADD COLUMN IF NOT EXISTS "auto" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "DashboardCard"
  ADD COLUMN IF NOT EXISTS "pinned"    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "collapsed" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "NotificationPreference"
  ADD COLUMN IF NOT EXISTS "weeklyRecapEnabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "WeeklyRecap" (
  "id"          TEXT         NOT NULL,
  "userId"      TEXT         NOT NULL,
  "weekStart"   DATE         NOT NULL,
  "weekEnd"     DATE         NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finalisedAt" TIMESTAMP(3),
  "data"        JSONB        NOT NULL,
  "seenAt"      TIMESTAMP(3),
  "notifiedAt"  TIMESTAMP(3),
  "focus"       TEXT[]       NOT NULL DEFAULT ARRAY[]::TEXT[],
  "intention"   TEXT,
  CONSTRAINT "WeeklyRecap_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyRecap_userId_weekStart_key"
  ON "WeeklyRecap" ("userId", "weekStart");
CREATE INDEX IF NOT EXISTS "WeeklyRecap_userId_weekStart_idx"
  ON "WeeklyRecap" ("userId", "weekStart");

DO $$
BEGIN
  ALTER TABLE "WeeklyRecap"
    ADD CONSTRAINT "WeeklyRecap_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
