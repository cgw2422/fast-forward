import { requireUser } from '@/lib/auth';
import { markLogsRead, notificationCentre } from '@/lib/notifications';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { NotificationList } from '@/components/NotificationList';

export const dynamic = 'force-dynamic';

/**
 * Everything that wanted your attention, in one list.
 *
 * Opening it clears the logged notifications; the live ones — an unread
 * message, a request nobody has answered — stay until the thing itself is
 * dealt with, which is the only honest way for that count to behave.
 */
export default async function NotificationsPage() {
  const me = await requireUser();
  const items = await notificationCentre(me.id);
  await markLogsRead(me.id);

  return (
    <>
      <PageHeader title="Notifications" subtitle="Everything you may have missed" backHref="/today" />
      <NotificationList
        items={items.map((item) => ({
          id: item.id,
          kind: item.kind,
          title: item.title,
          body: item.body,
          href: item.href,
          unread: item.unread,
          when: formatDate(item.at, me.timezone, 'MMM d · h:mm a'),
          from: item.from ?? null,
        }))}
      />
    </>
  );
}
