-- Connecting two accounts that both already exist: a request in one of three
-- directions, and a block to stop one being sent at all. Additive only — no
-- existing relationship, permission or invitation is touched.

DO $$ BEGIN
  CREATE TYPE "ConnectionKind" AS ENUM ('FOLLOW', 'BE_FOLLOWED', 'MUTUAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Being findable, and by what.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "username" TEXT,
  ADD COLUMN IF NOT EXISTS "discoverable" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "findableByEmail" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User" ("username");

CREATE TABLE IF NOT EXISTS "ConnectionRequest" (
  "id"           TEXT NOT NULL,
  "fromUserId"   TEXT NOT NULL,
  "toUserId"     TEXT NOT NULL,
  "kind"         "ConnectionKind" NOT NULL,
  "status"       "ConnectionStatus" NOT NULL DEFAULT 'PENDING',
  "message"      TEXT,
  "grantModules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "role"         "FamilyRole",
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt"  TIMESTAMP(3),
  CONSTRAINT "ConnectionRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConnectionRequest_toUserId_status_idx"
  ON "ConnectionRequest" ("toUserId", "status");
CREATE INDEX IF NOT EXISTS "ConnectionRequest_fromUserId_status_idx"
  ON "ConnectionRequest" ("fromUserId", "status");

-- One pending request of a kind between two people, enforced by the database
-- rather than only by the code that writes it.
CREATE UNIQUE INDEX IF NOT EXISTS "ConnectionRequest_pending_unique"
  ON "ConnectionRequest" ("fromUserId", "toUserId", "kind")
  WHERE "status" = 'PENDING';

DO $$ BEGIN
  ALTER TABLE "ConnectionRequest"
    ADD CONSTRAINT "ConnectionRequest_fromUserId_fkey"
    FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ConnectionRequest"
    ADD CONSTRAINT "ConnectionRequest_toUserId_fkey"
    FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Block" (
  "id"        TEXT NOT NULL,
  "blockerId" TEXT NOT NULL,
  "blockedId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Block_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Block_blockerId_blockedId_key"
  ON "Block" ("blockerId", "blockedId");
CREATE INDEX IF NOT EXISTS "Block_blockedId_idx" ON "Block" ("blockedId");

DO $$ BEGIN
  ALTER TABLE "Block"
    ADD CONSTRAINT "Block_blockerId_fkey"
    FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Block"
    ADD CONSTRAINT "Block_blockedId_fkey"
    FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Notification choices for the new events.
ALTER TABLE "NotificationPreference"
  ADD COLUMN IF NOT EXISTS "connectionRequestsEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sharedWinsEnabled" BOOLEAN NOT NULL DEFAULT true;
