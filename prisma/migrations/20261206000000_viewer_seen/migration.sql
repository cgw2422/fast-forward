-- When a supporter last looked, so "something new" is a fact rather than a
-- guess. Nullable: never looked is a real state, and every existing row
-- starts there.
ALTER TABLE "FamilyRelationship" ADD COLUMN IF NOT EXISTS "viewerSeenAt" TIMESTAMP(3);
