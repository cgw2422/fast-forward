-- Personal milestones: day counts someone chooses for themselves, alongside
-- the built-in ones. Additive only; existing pacts get an empty list.
ALTER TYPE "PactMilestoneKind" ADD VALUE IF NOT EXISTS 'PERSONAL';

ALTER TABLE "Pact" ADD COLUMN IF NOT EXISTS "milestoneDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
