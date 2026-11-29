-- Fields added while building out the upgraded modules, after the main
-- platform migration was written. Additive only: new enum values, new
-- nullable columns, and new columns with defaults. Nothing is dropped and no
-- existing row changes meaning.

-- AlterEnum: new timeline entry kinds.
ALTER TYPE "TimelineType" ADD VALUE IF NOT EXISTS 'FOOD';
ALTER TYPE "TimelineType" ADD VALUE IF NOT EXISTS 'BLOOD_PRESSURE';
ALTER TYPE "TimelineType" ADD VALUE IF NOT EXISTS 'SLEEP';
ALTER TYPE "TimelineType" ADD VALUE IF NOT EXISTS 'GLUCOSE';
ALTER TYPE "TimelineType" ADD VALUE IF NOT EXISTS 'KETONES';

-- AlterEnum: rucking becomes a module people can switch on or off.
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'RUCKING';

-- AlterTable: the check-in grew a journal and a few more ratings.
ALTER TABLE "DailyCheckIn"
  ADD COLUMN IF NOT EXISTS "stress" INTEGER,
  ADD COLUMN IF NOT EXISTS "wellbeing" INTEGER,
  ADD COLUMN IF NOT EXISTS "symptoms" TEXT,
  ADD COLUMN IF NOT EXISTS "wins" TEXT,
  ADD COLUMN IF NOT EXISTS "struggles" TEXT,
  ADD COLUMN IF NOT EXISTS "journal" TEXT;

-- AlterTable: per-category reminder switches. Everything that could nag is
-- off by default; only the weekly summary and shared updates start on.
ALTER TABLE "NotificationPreference"
  ADD COLUMN IF NOT EXISTS "sharedUpdatesEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "foodLogEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "foodLogTime" TEXT NOT NULL DEFAULT '19:30',
  ADD COLUMN IF NOT EXISTS "weighInEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "weighInTime" TEXT NOT NULL DEFAULT '07:00',
  ADD COLUMN IF NOT EXISTS "photoReminderEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "weeklyReportEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "checkInEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "checkInTime" TEXT NOT NULL DEFAULT '20:30',
  ADD COLUMN IF NOT EXISTS "challengeMilestonesEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: personal goals for the new modules.
ALTER TABLE "UserPreference"
  ADD COLUMN IF NOT EXISTS "dailyCalorieGoal" INTEGER NOT NULL DEFAULT 2000,
  ADD COLUMN IF NOT EXISTS "dailyProteinGoal" INTEGER,
  ADD COLUMN IF NOT EXISTS "dailySleepMinutes" INTEGER NOT NULL DEFAULT 480;

-- AlterTable: remember which sharing role an invitation was issued for.
ALTER TABLE "Invitation" ADD COLUMN IF NOT EXISTS "role" "FamilyRole";
