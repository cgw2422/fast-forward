-- Encouragement: the same inbox row as a message, with a kind, the phrase it
-- came from, and room for the recipient to say thank you. Additive only, so
-- every message already sent stays exactly as it is and reads as a MESSAGE.
DO $$ BEGIN
  CREATE TYPE "FamilyMessageKind" AS ENUM ('MESSAGE', 'ENCOURAGEMENT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "FamilyMessage"
  ADD COLUMN IF NOT EXISTS "kind" "FamilyMessageKind" NOT NULL DEFAULT 'MESSAGE',
  ADD COLUMN IF NOT EXISTS "preset" TEXT,
  ADD COLUMN IF NOT EXISTS "acknowledgedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reaction" TEXT;

CREATE INDEX IF NOT EXISTS "FamilyMessage_senderId_createdAt_idx"
  ON "FamilyMessage" ("senderId", "createdAt");
