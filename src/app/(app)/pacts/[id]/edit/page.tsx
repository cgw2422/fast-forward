import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { HABIT_PRESETS, configFor } from '@/lib/pacts';
import { PageHeader } from '@/components/PageHeader';
import { PactForm } from '@/components/pacts/PactForm';

export const dynamic = 'force-dynamic';

export default async function EditPactPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getParticipantContext();
  const { id } = await params;

  const pact = await prisma.pact.findFirst({ where: { id, userId: ctx.user.id } });
  if (!pact) notFound();

  const config = configFor(pact);

  return (
    <>
      <PageHeader title="Edit Pact" subtitle={pact.name} backHref={`/pacts/${pact.id}`} />
      <PactForm
        presets={HABIT_PRESETS}
        mode="edit"
        initial={{
          id: pact.id,
          habitKey: pact.habitKey,
          name: pact.name,
          goblinName: pact.goblinName,
          goblinStyle: pact.goblinStyle,
          goblinIcon: pact.goblinIcon ?? '',
          motivation: pact.motivation ?? '',
          goalType: config.goalType,
          unit: config.unit,
          unitLabel: config.unitLabel ?? '',
          targetAmount: config.target !== null ? String(config.target) : '',
          targetPeriod: config.targetPeriod,
          baselineAmount: config.baseline !== null ? String(config.baseline) : '',
          baselinePeriod: config.baselinePeriod,
          costPerUnit: config.costPerUnit !== null ? String(config.costPerUnit) : '',
          trackMoney: config.trackMoney,
          milestoneDays: pact.milestoneDays,
          startDate: pact.startDate.toISOString().slice(0, 10),
          endDate: pact.endDate ? pact.endDate.toISOString().slice(0, 10) : '',
          shareWithSupporters: pact.shareWithSupporters,
        }}
      />
      <p className="px-1 pb-8 text-[11px] leading-relaxed text-slate">
        Changing your goal, baseline or price applies from now on. Days you have already recorded
        keep the numbers they were recorded with, and renaming anything never touches your
        progress.
      </p>
    </>
  );
}
