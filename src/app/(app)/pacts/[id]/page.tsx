import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { summarisePact } from '@/lib/pacts';
import { vocabularyFor } from '@/lib/pact-config';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { PactDashboard } from '@/components/pacts/PactDashboard';
import { PactConsistency } from '@/components/pacts/PactConsistency';

export const dynamic = 'force-dynamic';

const PERIOD_WORD: Record<string, string> = { DAY: 'a day', WEEK: 'a week', MONTH: 'a month' };

export default async function PactPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getParticipantContext();
  const { id } = await params;

  const pact = await prisma.pact.findFirst({ where: { id, userId: ctx.user.id } });
  if (!pact) notFound();

  const summary = await summarisePact(pact, ctx.timezone);
  const byDate = new Map(summary.days.map((d) => [d.date, d.status]));

  // Eight weeks ending today, so the grid always starts on a Sunday column.
  const calendar: { date: string; status: string | null; label: string }[] = [];
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  for (let i = 55; i >= 0; i -= 1) {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - i);
    const key = day.toISOString().slice(0, 10);
    calendar.push({
      date: key,
      status: byDate.get(key) ?? null,
      label: formatDate(day, 'UTC', 'MMM d'),
    });
  }

  // One point per recorded day: 100 kept, 0 slipped. Unrecorded days are left
  // out entirely rather than counted against the person.
  const consistency = summary.days
    .map((day) => ({
      date: day.date,
      label: formatDate(new Date(`${day.date}T00:00:00.000Z`), 'UTC', 'MMM d'),
      value: day.status === 'SLIP' ? 0 : 100,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const recordedDays = summary.days.length;
  const keptDays = summary.streak.successfulDays;

  return (
    <>
      <PageHeader title={pact.name} subtitle={pact.goblinName} backHref="/pacts" />
      <PactDashboard
        pact={{
          id: pact.id,
          name: pact.name,
          goblinName: pact.goblinName,
          goblinStyle: pact.goblinStyle,
          motivation: pact.motivation,
          reasons: pact.reasons,
          mode: pact.mode,
          status: pact.status,
          trackMoney: pact.trackMoney,
          limitLabel: summary.config.target
            ? `${summary.config.target} ${PERIOD_WORD[summary.config.targetPeriod]}`
            : null,
          shareWithSupporters: pact.shareWithSupporters,
        }}
        data={{
          currentStreak: summary.streak.currentStreak,
          longestStreak: summary.streak.longestStreak,
          successfulDays: summary.streak.successfulDays,
          daysSinceStart: summary.streak.daysSinceStart,
          savedTotal: summary.savings.savedTotal,
          savedToday: summary.savings.savedToday,
          savedThisWeek: summary.savings.savedThisWeek,
          savedThisMonth: summary.savings.savedThisMonth,
          itemsAvoided: summary.savings.itemsAvoided,
          daysRecorded: summary.savings.daysRecorded,
          projection: summary.projection,
          goblin: {
            name: summary.goblin.name,
            mood: summary.goblin.mood,
            blurb: summary.goblin.blurb,
            level: summary.goblin.level,
          },
          unlockedGoblins: summary.unlockedGoblins.map((g) => ({
            name: g.name,
            mood: g.mood,
            atDays: g.atDays,
            level: g.level,
          })),
          next: summary.next
            ? {
                label: summary.next.definition.label,
                current: summary.next.current,
                remaining: summary.next.remaining,
                fraction: summary.next.fraction,
                kind: summary.next.definition.kind,
              }
            : null,
          milestones: summary.milestones.map((m) => ({
            id: m.id,
            key: m.key,
            label: m.label,
            message: m.message,
            when: formatDate(m.earnedAt, ctx.timezone, 'MMM d'),
          })),
          calendar,
          recordedToday: summary.recordedToday,
          config: summary.config,
          stats: {
            successRate: summary.stats.successRate,
            recordedDays: summary.stats.recordedDays,
            unitOfTime: summary.stats.unitOfTime,
            totalAmount: summary.stats.totalAmount,
            averagePerRecordedDay: summary.stats.averagePerRecordedDay,
            peak: summary.stats.peak,
            best: summary.stats.best,
            reclaimed: summary.stats.reclaimed,
          },
          todayAmount: summary.todayAmount,
          periodAmount: summary.periodAmount,
          entries: summary.todayEntries,
        }}
      />

      <div className="mt-3">
        <PactConsistency
          successWord={vocabularyFor(summary.config).successWord}
          unitOfTime={summary.stats.unitOfTime}
          days={consistency}
          successRate={recordedDays > 0 ? keptDays / recordedDays : null}
          keptDays={keptDays}
          recordedDays={recordedDays}
        />
      </div>
    </>
  );
}
