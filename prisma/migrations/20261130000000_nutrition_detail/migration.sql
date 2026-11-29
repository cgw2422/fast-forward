-- Full nutrition panels: the rest of the nutrients a label carries, plus the
-- per-person choice of which ones to show.
--
-- Additive only. Every column is nullable or has a default, so existing rows
-- are untouched and nothing needs backfilling: a nutrient that was never
-- recorded stays NULL, which is not the same as zero.

ALTER TABLE "FoodItem"
  ADD COLUMN IF NOT EXISTS "saturatedFat" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "transFat"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "sugar"        DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "addedSugar"   DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "cholesterol"  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "potassium"    DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "calcium"      DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "iron"         DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminD"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminA"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminC"     DOUBLE PRECISION;

ALTER TABLE "FoodLogEntry"
  ADD COLUMN IF NOT EXISTS "saturatedFat" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "transFat"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "sugar"        DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "addedSugar"   DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "cholesterol"  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "potassium"    DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "calcium"      DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "iron"         DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminD"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminA"     DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitaminC"     DOUBLE PRECISION;

ALTER TABLE "UserPreference"
  ADD COLUMN IF NOT EXISTS "trackedNutrients" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
