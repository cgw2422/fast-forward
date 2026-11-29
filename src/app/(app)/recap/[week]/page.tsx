import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { RecapStory } from '@/components/recap/RecapStory';
import { getOrBuildRecap } from '@/lib/recap-store';
import { fromIso, previousWeek, weekLabel, weekStartFor } from '@/lib/recap-week';
import { firstName } from '@/lib/names';
import type { Recap } from '@/lib/recap';

export const dynamic = 'force-dynamic';

export default async function RecapPage({ params }: { params: Promise<{ week: string }> }) {
  const ctx = await getParticipantContext();
  const { week } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) notFound();

  // Any date in the week resolves to its Monday, so a hand-typed URL works.
  const weekStart = weekStartFor(week);
  const row = await getOrBuildRecap(ctx, weekStart);
  const recap = row.data as unknown as Recap;

  // Opening it is what clears the dashboard card.
  if (!row.seenAt) {
    await prisma.weeklyRecap.update({
      where: { id: row.id },
      data: { seenAt: new Date() },
    });
  }

  const earlier = await prisma.weeklyRecap.findUnique({
    where: {
      userId_weekStart: { userId: ctx.user.id, weekStart: fromIso(previousWeek(weekStart)) },
    },
    select: { intention: true },
  });

  return (
    <>
      <PageHeader title="Weekly recap" subtitle={recap.label} backHref="/progress" />
      <RecapStory
        recap={recap}
        focus={row.focus}
        intention={row.intention}
        previousIntention={
          earlier?.intention
            ? { label: weekLabel(previousWeek(weekStart)), text: earlier.intention }
            : null
        }
        displayName={firstName(ctx.user)}
      />
    </>
  );
}
