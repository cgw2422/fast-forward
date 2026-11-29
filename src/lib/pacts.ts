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
  projectSavings,
  summariseStreak,
  unlockedStages,
  type RecordedDay,
} from './pact-math';
import type { Pact, PactMilestoneKind } from '@prisma/client';

/** The habits offered as presets, each with a goblin to match. */
export const HABIT_PRESETS: {
  key: string;
  label: string;
  goblinName: string;
  goblinStyle: string;
  icon: string;
  /** Most of these cost money; a few do not. */
  costly: boolean;
}[] = [
  { key: 'SODA', label: 'Soda', goblinName: 'The Pop Goblin', goblinStyle: 'CUP', icon: '🥤', costly: true },
  { key: 'ENERGY_DRINKS', label: 'Energy drinks', goblinName: 'The Buzz Goblin', goblinStyle: 'CAN', icon: '⚡', costly: true },
  { key: 'CANDY', label: 'Candy and sweets', goblinName: 'The Sugar Goblin', goblinStyle: 'CANDY', icon: '🍬', costly: true },
  { key: 'FAST_FOOD', label: 'Fast food', goblinName: 'The Drive-Thru Goblin', goblinStyle: 'BURGER', icon: '🍔', costly: true },
  { key: 'JUNK_FOOD', label: 'Junk food', goblinName: 'The Snack Goblin', goblinStyle: 'BAG', icon: '🍟', costly: true },
  { key: 'LATE_NIGHT', label: 'Late-night snacking', goblinName: 'The Midnight Goblin', goblinStyle: 'MOON', icon: '🌙', costly: false },
  { key: 'MINDLESS_SNACKING', label: 'Mindless snacking', goblinName: 'The Autopilot Goblin', goblinStyle: 'BAG', icon: '🍿', costly: false },
  { key: 'CAFFEINE', label: 'Excessive caffeine', goblinName: 'The Jitter Goblin', goblinStyle: 'MUG', icon: '☕', costly: true },
  { key: 'SOCIAL_MEDIA', label: 'Social media', goblinName: 'The Scroll Goblin', goblinStyle: 'PHONE', icon: '📱', costly: false },
  { key: 'CUSTOM', label: 'Something else', goblinName: 'My Goblin', goblinStyle: 'CUP', icon: '👾', costly: false },
];

export function presetFor(key: string) {
  return HABIT_PRESETS.find((p) => p.key === key) ?? HABIT_PRESETS[HABIT_PRESETS.length - 1]!;
}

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
  const streak = summariseStreak(
    recorded,
    ymd(pact.startDate, 'UTC'),
    ymd(pact.streakStart, 'UTC'),
    todayString,
    pact.longestStreakDays
  );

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

  return {
    pact,
    savings,
    projection,
    streak,
    milestones: stored,
    next: nextMilestone(streak, savings, pact.trackMoney),
    goblin: goblinStage(streak.currentStreak),
    unlockedGoblins: unlockedStages(streak.longestStreak),
    recordedToday: days.some((d) => ymd(d.date, 'UTC') === todayString),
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
  const due = earnedMilestones(summary.streak, summary.savings, pact.trackMoney);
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
    if (created) fresh.push(created);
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
export async function recordDay(
  pact: Pact,
  date: Date,
  itemsConsumed: number,
  note: string | null,
  timezone: string
) {
  const baselinePerDay = perDay(pact.baselineAmount, pact.baselinePeriod);
  const allowedPerDay = pact.mode === 'REDUCE' ? perDay(pact.limitAmount, pact.limitPeriod) : 0;

  const status =
    itemsConsumed <= 0 ? 'CLEAN' : itemsConsumed <= allowedPerDay ? 'WITHIN_LIMIT' : 'SLIP';

  const day = dayKey(date, timezone);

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

export function milestoneDefinition(key: string) {
  return ALL_MILESTONES.find((m) => m.key === key) ?? null;
}


/**
 * Ensures someone running the Pop Pact module has at least one pact. Used by
 * signup and by setup, and never creates a second one.
 */
export async function ensureDefaultPact(userId: string, timezone: string) {
  const existing = await prisma.pact.findFirst({ where: { userId } });
  if (existing) return existing;

  const preset = presetFor('SODA');
  const start = todayKey(timezone);
  return prisma.pact.create({
    data: {
      userId,
      name: 'The Pop Pact',
      habitKey: preset.key,
      goblinName: preset.goblinName,
      goblinStyle: preset.goblinStyle,
      goblinIcon: preset.icon,
      startDate: start,
      streakStart: start,
      trackMoney: false,
    },
  });
}
