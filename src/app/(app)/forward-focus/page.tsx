import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { formatDate, localDateTimeInputValue } from '@/lib/dates';
import { kgToDisplay } from '@/lib/units';
import { PageHeader } from '@/components/PageHeader';
import { getActiveChallenge, challengeDayFor } from '@/lib/challenge';
import { ForwardFocusView } from '@/components/photos/ForwardFocusView';

export const dynamic = 'force-dynamic';

export default async function ForwardFocusPage() {
  const ctx = await getParticipantContext();

  const [photos, latestWeight, membership] = await Promise.all([
    prisma.progressPhoto.findMany({
      where: { userId: ctx.user.id },
      orderBy: { capturedAt: 'desc' },
      take: 300,
    }),
    prisma.weightEntry.findFirst({ where: { userId: ctx.user.id }, orderBy: { loggedAt: 'desc' } }),
    getActiveChallenge(ctx.user.id),
  ]);

  // Day numbers make a sequence of photos legible at a glance; without a
  // challenge there is nothing to count from, so the label is simply absent.
  const dayLabelFor = (capturedAt: Date): string | null => {
    if (!membership) return null;
    const day = challengeDayFor(membership.challenge, capturedAt);
    return day === null ? null : `Day ${day}`;
  };

  return (
    <>
      <PageHeader
        title="Forward Focus"
        subtitle="Progress Photos"
        backHref="/profile"
        action={
          photos.length >= 2 ? (
            <Link href="/forward-focus/compare" className="text-xs font-bold text-lime">
              Compare
            </Link>
          ) : null
        }
      />
      <ForwardFocusView
        weightUnit={ctx.prefs.weightUnit}
        nowInput={localDateTimeInputValue(new Date(), ctx.timezone)}
        suggestedWeight={
          latestWeight ? Number(kgToDisplay(latestWeight.weightKg, ctx.prefs.weightUnit).toFixed(1)) : null
        }
        photos={photos.map((p) => ({
          id: p.id,
          angle: p.angle,
          customAngle: p.customAngle,
          visibility: p.visibility,
          isMilestone: p.isMilestone,
          isFavorite: p.isFavorite,
          notes: p.notes,
          when: formatDate(p.capturedAt, ctx.timezone, 'MMM d, yyyy'),
          dateKey: formatDate(p.capturedAt, ctx.timezone, 'yyyy-MM-dd'),
          weight: p.weightKg !== null ? Number(kgToDisplay(p.weightKg, ctx.prefs.weightUnit).toFixed(1)) : null,
          dayLabel: dayLabelFor(p.capturedAt),
        }))}
        challengeName={membership?.challenge.name ?? null}
      />
    </>
  );
}
