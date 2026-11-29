import { getParticipantContext } from '@/lib/context';
import { HABIT_PRESETS } from '@/lib/pacts';
import { todayKey } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { PactForm } from '@/components/pacts/PactForm';
import { emptyDraft } from '@/lib/pact-draft';

export const dynamic = 'force-dynamic';

export default async function NewPactPage() {
  const ctx = await getParticipantContext();
  const today = todayKey(ctx.timezone).toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="New Pact" subtitle="Name the goblin, then beat it" backHref="/pacts" />
      <PactForm presets={HABIT_PRESETS} initial={emptyDraft(today)} mode="create" />
    </>
  );
}
