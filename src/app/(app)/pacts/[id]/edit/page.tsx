import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { HABIT_PRESETS } from '@/lib/pacts';
import { PageHeader } from '@/components/PageHeader';
import { PactForm } from '@/components/pacts/PactForm';

export const dynamic = 'force-dynamic';

export default async function EditPactPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getParticipantContext();
  const { id } = await params;

  const pact = await prisma.pact.findFirst({ where: { id, userId: ctx.user.id } });
  if (!pact) notFound();

  return (
    <>
      <PageHeader title="Edit Pact" subtitle={pact.name} backHref={`/pacts/${pact.id}`} />
      <PactForm
        presets={HABIT_PRESETS}
        mode="edit"
        initial={{
          id: pact.id,
          name: pact.name,
          habitKey: pact.habitKey,
          goblinName: pact.goblinName,
          goblinStyle: pact.goblinStyle,
          motivation: pact.motivation ?? '',
          mode: pact.mode,
          startDate: pact.startDate.toISOString().slice(0, 10),
          endDate: pact.endDate ? pact.endDate.toISOString().slice(0, 10) : '',
          limitAmount: pact.limitAmount !== null ? String(pact.limitAmount) : '',
          limitPeriod: pact.limitPeriod,
          baselineAmount: pact.baselineAmount !== null ? String(pact.baselineAmount) : '',
          baselinePeriod: pact.baselinePeriod,
          costPerItem: pact.costPerItem !== null ? String(pact.costPerItem) : '',
          trackMoney: pact.trackMoney,
          shareWithSupporters: pact.shareWithSupporters,
        }}
      />
      <p className="px-1 pb-8 text-[11px] leading-relaxed text-slate">
        Changing your baseline or the price only affects days you record from now on. Savings you
        have already banked keep the numbers they were recorded with.
      </p>
    </>
  );
}
