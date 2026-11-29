import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { UnitSettings } from '@/components/settings/UnitSettings';

export const dynamic = 'force-dynamic';

export default async function UnitSettingsPage() {
  const ctx = await getParticipantContext();
  return (
    <>
      <PageHeader title="Units & Appearance" backHref="/profile" />
      <UnitSettings
        weightUnit={ctx.prefs.weightUnit}
        volumeUnit={ctx.prefs.volumeUnit}
        distanceUnit={ctx.prefs.distanceUnit}
        use24Hour={ctx.prefs.use24Hour}
        theme={ctx.user.theme}
      />
    </>
  );
}
