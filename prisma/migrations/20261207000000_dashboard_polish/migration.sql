-- Three small additions for the dashboard polish: an unread marker for the
-- notification centre, a "More" group for trackers used less often, and a
-- dismissal for the weekly recap card. Additive only; every existing row
-- keeps the behaviour it has now.
ALTER TABLE "NotificationLog" ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMP(3);
ALTER TABLE "DashboardCard" ADD COLUMN IF NOT EXISTS "inMore" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WeeklyRecap" ADD COLUMN IF NOT EXISTS "dismissedAt" TIMESTAMP(3);

-- Notifications sent before the centre existed are not a pile of unread
-- badges on first open: they are history.
UPDATE "NotificationLog" SET "readAt" = "sentAt" WHERE "readAt" IS NULL;

CREATE INDEX IF NOT EXISTS "NotificationLog_userId_readAt_idx"
  ON "NotificationLog" ("userId", "readAt");
