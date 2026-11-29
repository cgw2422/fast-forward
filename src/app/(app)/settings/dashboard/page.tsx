import { getParticipantContext } from '@/lib/context';
import { DASHBOARD_CARDS, getDashboardLayout } from '@/lib/dashboard';
import { PageHeader } from '@/components/PageHeader';
import { DashboardSettings } from '@/components/settings/DashboardSettings';

export const dynamic = 'force-dynamic';

export default async function DashboardSettingsPage() {
  const ctx = await getParticipantContext();
  const layout = await getDashboardLayout(ctx);
  const byKey = new Map(DASHBOARD_CARDS.map((card) => [card.key, card]));

  return (
    <>
      <PageHeader title="Dashboard" subtitle="What you see first" backHref="/profile" />
      <DashboardSettings
        initial={layout.map((entry) => ({
          key: entry.key,
          label: byKey.get(entry.key)?.label ?? entry.key,
          hint: byKey.get(entry.key)?.hint ?? '',
          visible: entry.visible,
        }))}
      />
    </>
  );
}
