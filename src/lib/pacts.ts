import 'server-only';
import { prisma } from './prisma';
import { dayKey, todayKey, ymd } from './dates';
import {
  ALL_MILESTONES,
  computeSavings,
  combineSavings,
  earnedMilestones,
  goblinStage,
  nextMilestone,
  perDay,
  personalMilestones,
  type MilestoneOptions,
  projectSavings,
  unlockedStages,
  type RecordedDay,
} from './pact-math';
import { pactStats, weekKey } from './pact-stats';
import { notifySharedWin } from './connection-notify';
import {
  PACT_PRESETS,
  habitNounFor,
  presetFor,
  vocabularyFor,
  type PactConfig,
} from './pact-config';
import type { Pact, PactMilestoneKind } from '@prisma/client';

/**
 * One list of presets for the whole app. These are starting points: the goal
 * type, unit, target and wording all stay editable afterwards, and the older
 * keys are kept so an existing pact still resolves to something sensible.
 */
export const HABIT_PRESETS = PACT_PRESETS.map((preset) => ({
  key: preset.key,
  label: preset.label,
  goblinName: preset.goblinName,
  goblinStyle: preset.goblinStyle,
  icon: preset.icon,
  /** Some of these cost money; many do not. */
  costly: preset.trackMoney,
}));

export { presetFor, PACT_PRESETS };

function toRecordedDays(
  days: { date: Date; status: string; itemsConsumed: number; baselinePerDay: number; costPerItem: number }[]
): RecordedDay[] {
  return days.map((d) => ({
    date: ymd(d.date, 'UTC'),
    status: d.status as RecordedDay['status'],
    itemsConsumed: d.itemsConsumed,
    baselinePerDay: d.baselinePerDay,
    costPerItem: d.costPerItem,
  }));
}

function weekStartKey(today: Date): string {
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  return ymd(start, 'UTC');
}

function monthStartKey(today: Date): string {
  return `${ymd(today, 'UTC').slice(0, 7)}-01`;
}

/**
 * The stored row, read as a configuration.
 *
 * `mode` ELIMINATE is the old name for abstinence, and `limitAmount` is where
 * a target lived before `targetAmount` existed. Reading both here means no
 * other file has to know that.
 */
export function configFor(pact: Pact): PactConfig {
  return {
    name: pact.name,
    habitNoun: habitNounFor(pact.habitKey, pact.name),
    goblinName: pact.goblinName,
    goalType: pact.mode === 'BUILD' ? 'BUILD' : pact.mode === 'REDUCE' ? 'REDUCE' : 'ABSTAIN',
    unit: (pact.unit as PactConfig['unit']) ?? 'ITEMS',
    unitLabel: pact.unitLabel,
    target: pact.targetAmount ?? pact.limitAmount ?? null,
    targetPeriod: (pact.targetPeriod === 'WEEK' ? 'WEEK' : 'DAY') as 'DAY' | 'WEEK',
    baseline: pact.baselineAmount,
    baselinePeriod: (pact.baselinePeriod === 'WEEK' ? 'WEEK' : 'DAY') as 'DAY' | 'WEEK',
    costPerUnit: pact.costPerItem,
    trackMoney: pact.trackMoney,
  };
}

export type PactSummary = Awaited<ReturnType<typeof summarisePact>>;

/** Everything the dashboard needs for one pact, in one place. */
export async function summarisePact(pact: Pact, timezone: string) {
  const today = todayKey(timezone);
  const todayString = ymd(today, 'UTC');

  const days = await prisma.pactDay.findMany({
    where: { pactId: pact.id },
    orderBy: { date: 'asc' },
  });
  const recorded = toRecordedDays(days);

  const savings = computeSavings(
    recorded,
    todayString,
    weekStartKey(today),
    monthStartKey(today)
  );
  // Statistics follow the pact's own rules: a limit is judged against the
  // limit, a target against the target, and a day nobody recorded counts as
  // neither a win nor a loss.
  const config = configFor(pact);
  const stats = pactStats(
    config,
    // The stored status travels with each day so a finished day keeps the
    // verdict it was recorded with, whatever the goal says now.
    recorded.map((day) => ({
      date: day.date,
      amount: day.itemsConsumed,
      status: day.status,
    })),
    ymd(pact.startDate, 'UTC'),
    todayString,
    pact.longestStreakDays
  );
  const streak = {
    currentStreak: stats.currentStreak,
    longestStreak: stats.longestStreak,
    successfulDays: stats.successfulDays,
    daysSinceStart: stats.totalDays,
  };

  const projection = projectSavings(
    pact.baselineAmount,
    pact.baselinePeriod,
    pact.costPerItem,
    pact.mode,
    pact.limitAmount,
    pact.limitPeriod
  );

  const stored = await prisma.pactMilestone.findMany({
    where: { pactId: pact.id },
    orderBy: { earnedAt: 'asc' },
  });

  // Today's individual entries, so the recorder can show and correct them.
  const todayEntries = await prisma.pactEntry.findMany({
    where: { pactId: pact.id, date: today },
    orderBy: { loggedAt: 'asc' },
  });
  const todayDay = days.find((d) => ymd(d.date, 'UTC') === todayString) ?? null;

  // A weekly target is measured over its week, not over today: three sessions
  // a week means three by Sunday, whatever any single day holds.
  const weekStart = weekKey(todayString);
  const weekRows = recorded.filter((day) => weekKey(day.date) === weekStart);
  const periodAmount =
    config.targetPeriod === 'WEEK'
      ? weekRows.length > 0
        ? weekRows.reduce((sum, day) => sum + day.itemsConsumed, 0)
        : null
      : todayDay
        ? todayDay.itemsConsumed
        : null;

  return {
    pact,
    config,
    stats,
    savings,
    projection,
    streak,
    milestones: stored,
    next: nextMilestone(streak, savings, milestoneOptions(pact, config)),
    goblin: goblinStage(streak.currentStreak),
    unlockedGoblins: unlockedStages(streak.longestStreak),
    recordedToday: todayDay !== null,
    todayAmount: todayDay ? todayDay.itemsConsumed : null,
    /**
     * The figure the interface should show against the goal: today for a
     * daily goal, the week so far for a weekly one. Null when the period
     * holds no record at all.
     */
    periodAmount,
    todayEntries: todayEntries.map((entry) => ({
      id: entry.id,
      amount: entry.amount,
      note: entry.note,
      at: entry.loggedAt.toISOString(),
    })),
    days: recorded,
  };
}

/**
 * Awards any milestone the pact has newly reached and returns them, so the UI
 * can celebrate once. Idempotent: the unique index does the deduping, and an
 * earned milestone is never removed, including after a slip.
 */
export async function awardMilestones(pact: Pact, timezone: string) {
  const summary = await summarisePact(pact, timezone);
  const due = earnedMilestones(
    summary.streak,
    summary.savings,
    milestoneOptions(pact, summary.config)
  );
  const already = new Set(summary.milestones.map((m) => m.key));

  const fresh = [];
  for (const milestone of due) {
    if (already.has(milestone.key)) continue;
    const created = await prisma.pactMilestone
      .create({
        data: {
          pactId: pact.id,
          key: milestone.key,
          kind: milestone.kind as PactMilestoneKind,
          label: milestone.label,
          message: milestone.message,
        },
      })
      .catch(() => null);
    if (created) {
      fresh.push(created);
      // Anyone this pact is shared with hears about it, if they asked to.
      if (pact.shareWithSupporters) {
        await notifySharedWin(pact.userId, {
          label: created.label,
          message: created.message,
          key: created.key,
        }).catch(() => undefined);
      }
    }
  }

  // Keep the stored longest streak in step so it survives a slip.
  if (summary.streak.longestStreak > pact.longestStreakDays) {
    await prisma.pact.update({
      where: { id: pact.id },
      data: { longestStreakDays: summary.streak.longestStreak },
    });
  }

  return fresh;
}

/**
 * Records a day. Baseline and price are snapshotted onto the row, which is
 * what lets someone correct their numbers later without rewriting savings
 * they have already banked.
 */
/**
 * The stored day status for an amount, judged by the pact's own rules.
 *
 * CLEAN / WITHIN_LIMIT / SLIP are the column's values; what they mean depends
 * on the goal. For a target, reaching it is CLEAN and falling short is SLIP —
 * a shortfall is not a moral failure, it is just a day that did not meet the
 * goal, and nothing in the interface calls it anything harsher.
 */
export function statusFor(config: PactConfig, amount: number): 'CLEAN' | 'WITHIN_LIMIT' | 'SLIP' {
  if (config.goalType === 'BUILD') {
    return amount >= (config.target ?? 0) ? 'CLEAN' : 'SLIP';
  }
  if (config.goalType === 'ABSTAIN') {
    return amount <= 0 ? 'CLEAN' : 'SLIP';
  }
  const limit = config.target ?? 0;
  if (amount <= 0) return 'CLEAN';
  return amount <= limit ? 'WITHIN_LIMIT' : 'SLIP';
}

/**
 * Rewrites a day's total from its individual entries.
 *
 * Entries are the record; the day row is a running total kept beside them so
 * every existing query keeps working. Called after any entry is added,
 * edited or removed.
 */
export async function recomputeDay(pact: Pact, day: Date, timezone: string) {
  const entries = await prisma.pactEntry.findMany({
    where: { pactId: pact.id, date: day },
    select: { amount: true },
  });

  // No entries left means the day is unrecorded again, not a zero.
  if (entries.length === 0) {
    await prisma.pactDay.deleteMany({ where: { pactId: pact.id, date: day } });
    return null;
  }

  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  return recordDay(pact, day, total, null, timezone);
}

/**
 * Writes one day's total.
 *
 * `day` must already be a day key — midnight UTC for the person's own
 * calendar day, as `dayKey`/`todayKey` return. It used to be normalised again
 * in here, which silently moved every recomputed day one day earlier for
 * anyone west of UTC.
 */
export async function recordDay(
  pact: Pact,
  day: Date,
  itemsConsumed: number,
  note: string | null,
  timezone: string
) {
  const baselinePerDay = perDay(pact.baselineAmount, pact.baselinePeriod);
  const config = configFor(pact);

  // The stored status is the pact's own verdict on the day, so a BUILD pact
  // that reached its target reads as kept rather than as a slip for having a
  // number above zero.
  const status = statusFor(config, itemsConsumed);

  await prisma.pactDay.upsert({
    where: { pactId_date: { pactId: pact.id, date: day } },
    create: {
      pactId: pact.id,
      date: day,
      status,
      itemsConsumed,
      baselinePerDay,
      costPerItem: pact.trackMoney ? (pact.costPerItem ?? 0) : 0,
      note,
    },
    update: {
      status,
      itemsConsumed,
      note,
      // The snapshot is only refreshed when the day is re-recorded, which is
      // the one moment the person is looking at today's numbers.
      baselinePerDay,
      costPerItem: pact.trackMoney ? (pact.costPerItem ?? 0) : 0,
    },
  });

  // A slip restarts the streak from tomorrow and keeps everything else.
  if (status === 'SLIP') {
    const tomorrow = new Date(day);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const summary = await summarisePact(pact, timezone);
    await prisma.pact.update({
      where: { id: pact.id },
      data: {
        streakStart: tomorrow,
        longestStreakDays: Math.max(pact.longestStreakDays, summary.streak.longestStreak),
      },
    });
    await prisma.pactEvent.create({
      data: { pactId: pact.id, type: 'SLIP', note },
    });
  }

  const refreshed = await prisma.pact.findUniqueOrThrow({ where: { id: pact.id } });
  return { status, newMilestones: await awardMilestones(refreshed, timezone) };
}

/** Every active pact, summarised, plus the combined figures. */
export async function listPacts(userId: string, timezone: string) {
  const pacts = await prisma.pact.findMany({
    where: { userId },
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
  });

  const summaries = await Promise.all(pacts.map((pact) => summarisePact(pact, timezone)));
  const active = summaries.filter((s) => s.pact.status === 'ACTIVE');

  const combined = combineSavings(
    active
      .filter((s) => s.pact.trackMoney)
      .map((s) => ({ habitKey: s.pact.habitKey, savings: s.savings }))
  );

  return {
    summaries,
    combined,
    totalMilestones: summaries.reduce((sum, s) => sum + s.milestones.length, 0),
    bestStreak: summaries.reduce((best, s) => Math.max(best, s.streak.longestStreak), 0),
  };
}

/**
 * Keeps a day recorded before entries existed from being thrown away by the
 * first entry added to it.
 *
 * Days used to be stored only as a total. If somebody with such a day taps
 * "+1" today, recomputing the day from its entries alone would silently
 * replace the total they already recorded. So the existing total becomes an
 * entry of its own first, and nothing is lost.
 */
export async function carryForwardDayTotal(pact: Pact, day: Date) {
  const [existing, entryCount] = await Promise.all([
    prisma.pactDay.findUnique({
      where: { pactId_date: { pactId: pact.id, date: day } },
      select: { itemsConsumed: true, note: true },
    }),
    prisma.pactEntry.count({ where: { pactId: pact.id, date: day } }),
  ]);

  if (!existing || entryCount > 0 || existing.itemsConsumed <= 0) return null;

  return prisma.pactEntry.create({
    data: {
      pactId: pact.id,
      date: day,
      amount: existing.itemsConsumed,
      note: existing.note ?? 'Recorded before this was itemised',
    },
  });
}

/**
 * The words that identify someone's pacts: the pact name, the goblin's name
 * and the habit noun. Used to link a tiny-win habit to the right pact without
 * guessing from a hardcoded list of habits.
 */
export async function pactWordsFor(userId: string): Promise<string[]> {
  const pacts = await prisma.pact.findMany({
    where: { userId, status: { not: 'ARCHIVED' } },
    select: { name: true, goblinName: true, habitKey: true },
  });
  const words = new Set<string>();
  for (const pact of pacts) {
    words.add(pact.name);
    words.add(pact.goblinName);
    words.add(habitNounFor(pact.habitKey, pact.name));
  }
  return [...words].filter((word) => word.trim().length >= 3);
}

export function milestoneDefinition(key: string) {
  const personal = /^personal_(\d+)$/.exec(key);
  if (personal) return personalMilestones([Number(personal[1])])[0] ?? null;
  return ALL_MILESTONES.find((m) => m.key === key) ?? null;
}

/** How this pact's milestones are judged: its goal, its price, its own days. */
function milestoneOptions(pact: Pact, config: PactConfig): MilestoneOptions {
  const vocab = vocabularyFor(config);
  // Time comes back to you; servings and cigarettes are avoided.
  const verb = config.unit === 'MINUTES' || config.unit === 'HOURS' ? 'reclaimed' : 'avoided';
  return {
    trackMoney: pact.trackMoney && (pact.costPerItem ?? 0) > 0,
    goalType: config.goalType,
    personalDays: pact.milestoneDays,
    amountLabel: (count) => ({
      label: `${vocab.amount(count)} ${verb}`,
      message:
        verb === 'reclaimed'
          ? `${vocab.amount(count)} you spent on something else.`
          : `${vocab.amount(count)} you decided against, one at a time.`,
    }),
  };
}


