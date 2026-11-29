import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { listPacts } from '@/lib/pacts';
import { vocabularyFor } from '@/lib/pact-config';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { getProgressSummary } from '@/lib/progress';
import { formatDate } from '@/lib/dates';
import { kgToDisplay, weightLabel } from '@/lib/units';
import { preferredName } from '@/lib/names';
import { PageHeader } from '@/components/PageHeader';
import { ShareStudio, type ShareOption } from '@/components/share/ShareStudio';

export const dynamic = 'force-dynamic';

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export default async function SharePage() {
  const ctx = await getParticipantContext();

  const [pacts, membership, summary, photos] = await Promise.all([
    listPacts(ctx.user.id, ctx.timezone),
    getActiveChallenge(ctx.user.id),
    getProgressSummary(ctx, 90),
    prisma.progressPhoto.findMany({
      where: { userId: ctx.user.id },
      orderBy: { capturedAt: 'desc' },
      take: 24,
      select: { id: true, capturedAt: true, angle: true },
    }),
  ]);

  const options: ShareOption[] = [];

  for (const pact of pacts.summaries) {
    if (pact.pact.status !== 'ACTIVE') continue;
    const vocab = vocabularyFor(pact.config);
    const noun = pact.config.habitNoun?.toLowerCase() ?? pact.pact.name.toLowerCase();
    if (pact.streak.currentStreak > 0) {
      options.push({
        id: `pact-${pact.pact.id}`,
        kind: 'pact_milestone',
        label: `${pact.pact.name} streak`,
        headline: `${pact.streak.currentStreak} ${pact.stats.unitOfTime}${
          pact.streak.currentStreak === 1 ? '' : 's'
        }`,
        // What the run actually is: without it, inside the limit, or doing it.
        subhead:
          pact.config.goalType === 'ABSTAIN'
            ? `without ${noun}`
            : pact.config.goalType === 'BUILD'
              ? `of ${noun}`
              : `inside my ${noun} limit`,
        detail: vocab.showMoney && pact.savings.savedTotal > 0
          ? `${money(pact.savings.savedTotal)} saved`
          : null,
      });
    }
    for (const milestone of pact.milestones.slice(-3)) {
      options.push({
        id: `milestone-${milestone.id}`,
        kind: milestone.kind === 'MONEY' ? 'money' : 'pact_milestone',
        label: milestone.label,
        headline: milestone.label,
        subhead: pact.pact.name,
        detail: milestone.message,
      });
    }
    // Only where there is something being avoided and a baseline to measure
    // it against; a reading habit has neither.
    if (pact.config.goalType !== 'BUILD' && (pact.stats.reclaimed ?? 0) >= 10) {
      const reclaimed = Math.round(pact.stats.reclaimed ?? 0);
      options.push({
        id: `items-${pact.pact.id}`,
        kind: 'pact_milestone',
        label:
          pact.config.unit === 'MINUTES' || pact.config.unit === 'HOURS'
            ? 'Time reclaimed'
            : 'What I avoided',
        headline: vocab.amount(reclaimed),
        subhead:
          pact.config.unit === 'MINUTES' || pact.config.unit === 'HOURS'
            ? `reclaimed since starting ${pact.pact.name}`
            : `avoided since starting ${pact.pact.name}`,
      });
    }
  }

  if (membership) {
    const progress = challengeProgress(membership.challenge, ctx.timezone);
    if (progress.hasStarted) {
      options.push({
        id: 'challenge',
        kind: progress.hasEnded ? 'challenge_complete' : 'challenge_progress',
        label: progress.hasEnded ? 'Challenge finished' : 'Challenge progress',
        headline: progress.hasEnded
          ? `${progress.totalDays} days`
          : `Day ${progress.dayNumber} of ${progress.totalDays}`,
        subhead: membership.challenge.name,
        detail: progress.hasEnded ? null : `${progress.daysRemaining} to go`,
      });
    }
  }

  if (summary.participation.daysWithAnyLog >= 7) {
    options.push({
      id: 'consistency',
      kind: 'activity',
      label: 'Showing up',
      headline: `${summary.participation.daysWithAnyLog} days`,
      subhead: 'logged in the last 90',
      detail: `${Math.round(summary.participation.habitRate * 100)}% habit follow-through`,
    });
  }

  const totalWalk = summary.days.reduce((sum, d) => sum + (d.walkMinutes ?? 0), 0);
  if (totalWalk > 0) {
    options.push({
      id: 'walking',
      kind: 'activity',
      label: 'Movement',
      headline: `${Math.round(totalWalk).toLocaleString('en-US')} minutes`,
      subhead: 'walked in the last 90 days',
    });
  }

  // Weight is the one figure that is opt-in per graphic, and it is never
  // visible to anyone inside the app whatever is chosen here.
  if (summary.weight.changeKg !== null && summary.weight.changeKg < 0) {
    const lost = Math.abs(kgToDisplay(summary.weight.changeKg, ctx.prefs.weightUnit));
    options.push({
      id: 'weight',
      kind: 'activity',
      label: 'Weight progress',
      headline: 'Progress',
      subhead: '90 days of showing up',
      detail: `${lost.toFixed(1)} ${weightLabel(ctx.prefs.weightUnit)} down`,
      sensitive: true,
    });
  }

  return (
    <>
      <PageHeader title="Share My Win" subtitle="Yours to post, nobody else's to see" backHref="/progress" />
      <ShareStudio
        options={options}
        displayName={preferredName(ctx.user)}
        challengeName={membership?.challenge.name ?? null}
        todayLabel={formatDate(new Date(), ctx.timezone, 'MMM d, yyyy')}
        photos={photos.map((photo) => ({
          id: photo.id,
          angle: photo.angle,
          label: `${photo.angle[0]}${photo.angle.slice(1).toLowerCase()} · ${formatDate(photo.capturedAt, ctx.timezone, 'MMM d')}`,
        }))}
      />
    </>
  );
}
