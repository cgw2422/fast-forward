-- Personalised onboarding: a metabolic profile good enough to estimate energy
-- needs, the goals someone chose, and the wizard's own state. Additive only;
-- every new column is nullable or defaulted, so existing rows keep working
-- untouched and nothing anyone has logged is affected.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "MetabolicSex" AS ENUM ('FEMALE', 'MALE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ActivityLevel" AS ENUM (
    'SEDENTARY', 'LIGHTLY_ACTIVE', 'MODERATELY_ACTIVE', 'VERY_ACTIVE', 'EXTREMELY_ACTIVE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "WeighInFrequency" AS ENUM ('DAILY', 'WEEKLY', 'OCCASIONALLY', 'NEVER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CalorieGoalSource" AS ENUM ('DEFAULT', 'CALCULATED', 'CUSTOM', 'CLINICIAN', 'NOT_TRACKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AlterEnum: macros and wellbeing become modules of their own, so someone can
-- count protein without carbs, or log mood without a full check-in.
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'PROTEIN';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'CARBS';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'FAT';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'FIBER';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'SODIUM';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'PHOTOS';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'RESTING_HEART_RATE';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'MOOD';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'ENERGY';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'JOURNALING';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'PRAYER';
ALTER TYPE "TrackingModule" ADD VALUE IF NOT EXISTS 'BIBLE_READING';

-- AlterTable: profile and wizard state.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "displayName" TEXT,
  ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "onboardingVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "onboardingDraft" JSONB;

-- AlterTable: metabolic profile, goals and the extra daily targets.
ALTER TABLE "UserPreference"
  ADD COLUMN IF NOT EXISTS "dailyCarbGoal" INTEGER,
  ADD COLUMN IF NOT EXISTS "dailyFatGoal" INTEGER,
  ADD COLUMN IF NOT EXISTS "dailyFiberGoal" INTEGER,
  ADD COLUMN IF NOT EXISTS "dailySodiumGoal" INTEGER,
  ADD COLUMN IF NOT EXISTS "weeklyWorkoutGoal" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "photoIntervalDays" INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS "weighInFrequency" "WeighInFrequency" NOT NULL DEFAULT 'DAILY',
  ADD COLUMN IF NOT EXISTS "birthYear" INTEGER,
  ADD COLUMN IF NOT EXISTS "heightCm" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "metabolicSex" "MetabolicSex",
  ADD COLUMN IF NOT EXISTS "activityLevel" "ActivityLevel" NOT NULL DEFAULT 'LIGHTLY_ACTIVE',
  ADD COLUMN IF NOT EXISTS "goals" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "startWeightKg" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "goalTargetDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "weeklyWeightDeltaKg" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "calorieGoalSource" "CalorieGoalSource" NOT NULL DEFAULT 'DEFAULT';

-- Existing accounts already chose a calorie goal implicitly by using the app,
-- so their number is marked as their own rather than something the app may
-- recalculate underneath them.
UPDATE "UserPreference" SET "calorieGoalSource" = 'CUSTOM'
WHERE "calorieGoalSource" = 'DEFAULT' AND "dailyCalorieGoal" <> 2000;
