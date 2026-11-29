import { prisma } from '@/lib/prisma';
import { getParticipantContext, DEFAULT_MODULES } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { TrackingSettings } from '@/components/settings/TrackingSettings';
import { NutrientPicker } from '@/components/settings/NutrientPicker';
import { sanitiseTracked } from '@/lib/nutrients';

export const dynamic = 'force-dynamic';

export default async function TrackingSettingsPage() {
  const ctx = await getParticipantContext();
  const settings = await prisma.moduleSetting.findMany({ where: { userId: ctx.user.id } });
  const enabled = new Map(settings.map((s) => [s.module, s.enabled]));

  return (
    <>
      <PageHeader title="Tracking" subtitle="Turn off what you don't use." backHref="/profile" />
      <TrackingSettings
        modules={DEFAULT_MODULES.map((m) => ({
          module: m.module,
          label: m.label,
          group: m.group,
          enabled: enabled.get(m.module) ?? m.enabled,
        }))}
      />
      <div className="mt-3">
        <NutrientPicker initial={sanitiseTracked(ctx.prefs.trackedNutrients)} />
      </div>
    </>
  );
}
