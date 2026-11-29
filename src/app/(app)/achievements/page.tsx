import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { MOVE_ACHIEVEMENTS } from '@/lib/copy';
import { listPacts } from '@/lib/pacts';
import { PARTICIPATION_ACHIEVEMENTS, REFLECTION_ACHIEVEMENTS } from '@/lib/achievements';

export const dynamic = 'force-dynamic';

export default async function AchievementsPage() {
  const ctx = await getParticipantContext();

  const [unlocked, pacts] = await Promise.all([
    prisma.achievement.findMany({ where: { userId: ctx.user.id }, orderBy: { unlockedAt: 'desc' } }),
    listPacts(ctx.user.id, ctx.timezone),
  ]);

  // Pact milestones live with their pact; they are listed here too so the
  // achievements screen is the one place that shows everything earned.
  const pactMilestones = pacts.summaries.flatMap((summary) =>
    summary.milestones.map((milestone) => ({
      id: milestone.id,
      label: `${milestone.label} — ${summary.pact.name}`,
      category: 'pact',
      unlockedAt: milestone.earnedAt,
    }))
  );

  const unlockedKeys = new Set(unlocked.map((a) => a.key));
  const everything = [
    ...unlocked.map((a) => ({ id: a.id, label: a.label, category: a.category, unlockedAt: a.unlockedAt })),
    ...pactMilestones,
  ].sort(
    (a, b) => b.unlockedAt.getTime() - a.unlockedAt.getTime()
  );
  // Movement unlocks are recorded per day ("move_goal_2026-11-29"), so the
  // catalogue has to match on the prefix rather than the exact key.
  const hasMovement = (key: string) => unlocked.some((a) => a.key.startsWith(`${key}_`));
  const locked = [
    ...PARTICIPATION_ACHIEVEMENTS.filter((m) => !unlockedKeys.has(m.key)).map((m) => ({
      label: m.label,
      hint: `${m.daysLogged} day${m.daysLogged === 1 ? '' : 's'} with something logged`,
    })),
    ...REFLECTION_ACHIEVEMENTS.filter((m) => !unlockedKeys.has(m.key)).map((m) => ({
      label: m.label,
      hint: `${m.checkIns} check-in${m.checkIns === 1 ? '' : 's'} written`,
    })),
    ...MOVE_ACHIEVEMENTS.slice(1)
      .filter((m) => !hasMovement(m.key))
      .map((m) => ({
        label: m.label,
        hint: `${m.minutes} minutes of movement in a day`,
      })),
  ];

  return (
    <>
      <PageHeader title="Achievements" backHref="/profile" />
      <div className="animate-fade-up space-y-3 pt-2 pb-4">
        <div className="ff-card">
          <div className="ff-label mb-3">Unlocked ({everything.length})</div>
          {everything.length === 0 ? (
            <p className="py-3 text-sm text-slate">
              Nothing yet. The first one shows up faster than you&apos;d think.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {everything.map((achievement) => (
                <li key={achievement.id} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime/12 text-base">🏆</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-cream">{achievement.label}</div>
                    <div className="text-[11px] capitalize text-slate">
                      {achievement.category.replace('_', ' ')} ·{' '}
                      {formatDate(achievement.unlockedAt, ctx.timezone, 'MMM d, yyyy')}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ff-card">
          <div className="ff-label mb-3">Still locked</div>
          <ul className="space-y-2.5">
            {locked.map((item, index) => (
              <li key={index} className="flex items-center gap-3 opacity-55">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-base">
                  🔒
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-cream">{item.label}</div>
                  <div className="text-[11px] text-slate">{item.hint}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
