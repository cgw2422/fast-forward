import 'server-only';
import type { AppContext } from './context';
import { getProgressSummary, type ProgressSummary } from './progress';
import { getActiveChallenge, challengeProgress } from './challenge';
import { prisma } from './prisma';
import { todayKey, ymd } from './dates';
import { kgToDisplay, mlToDisplay, volumeLabel, weightLabel } from './units';

export type ReportLine = { label: string; value: string; hint?: string };

export type Report = {
  kind: 'week' | 'challenge';
  title: string;
  rangeLabel: string;
  windowDays: number;
  /** Participation first, deliberately: it is the part someone controls. */
  consistency: ReportLine[];
  averages: ReportLine[];
  body: ReportLine[];
  /** Plain-language encouragement, never a ranking or a verdict. */
  note: string;
  summary: ProgressSummary;
};

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/**
 * The end of the most recent complete week, or `offset` weeks before that.
 * Weeks run Monday–Sunday.
 */
export function weekEnding(timezone: string, offset = 0): Date {
  const today = todayKey(timezone);
  // getUTCDay: 0 = Sunday. Shift so Sunday closes the week.
  const daysSinceSunday = today.getUTCDay();
  const lastSunday = addDays(today, -daysSinceSunday);
  return addDays(lastSunday, -7 * offset);
}

function lines(ctx: AppContext, summary: ProgressSummary, windowDays: number) {
  const weightUnit = ctx.prefs.weightUnit;
  const volumeUnit = ctx.prefs.volumeUnit;

  const avgCalories = average(summary.days.map((d) => d.calories));
  const avgWater = average(summary.days.map((d) => d.waterMl));
  const avgWalk = average(summary.days.map((d) => d.walkMinutes));
  const avgSteps = average(summary.days.map((d) => d.steps));
  const fastDays = summary.days.filter((d) => d.fastingHours !== null);

  const consistency: ReportLine[] = [
    {
      label: 'Days you logged something',
      value: `${summary.participation.daysWithAnyLog} of ${windowDays}`,
      hint: pct(summary.participation.daysWithAnyLog / windowDays),
    },
  ];
  if (ctx.modules.has('CALORIES')) {
    consistency.push({
      label: 'Days you tracked food',
      value: `${summary.participation.daysLoggedFood} of ${windowDays}`,
    });
  }
  if (ctx.modules.has('HABITS')) {
    consistency.push({
      label: 'Tiny wins completed',
      value: pct(summary.participation.habitRate),
      hint: 'Of the ones scheduled',
    });
  }
  if (ctx.modules.has('DAILY_CHECKIN')) {
    consistency.push({ label: 'Check-ins written', value: String(summary.participation.checkIns) });
  }
  if (ctx.modules.has('WEIGHT')) {
    consistency.push({ label: 'Weigh-ins', value: String(summary.participation.weighIns) });
  }
  consistency.push({ label: 'Progress photos', value: String(summary.participation.photos) });

  const averages: ReportLine[] = [];
  if (ctx.modules.has('CALORIES') && avgCalories !== null) {
    averages.push({
      label: 'Calories per logged day',
      value: `${Math.round(avgCalories)}`,
      hint: `Target ${summary.calorieGoal}`,
    });
  }
  if (ctx.modules.has('WATER') && avgWater !== null) {
    averages.push({
      label: 'Water per day',
      value: `${Math.round(mlToDisplay(avgWater, volumeUnit))} ${volumeLabel(volumeUnit)}`,
      hint: `Goal ${Math.round(mlToDisplay(summary.waterGoalMl, volumeUnit))}`,
    });
  }
  if (ctx.modules.has('WALKING') && avgWalk !== null) {
    averages.push({ label: 'Minutes walked per day', value: `${Math.round(avgWalk)}` });
  }
  if (ctx.modules.has('STEPS') && avgSteps !== null) {
    averages.push({ label: 'Steps per day', value: `${Math.round(avgSteps).toLocaleString('en-US')}` });
  }
  if (ctx.modules.has('FASTING') && fastDays.length > 0) {
    averages.push({
      label: 'Fasts completed',
      value: String(fastDays.length),
      hint: 'Length is your call, not a score',
    });
  }

  const body: ReportLine[] = [];
  if (ctx.modules.has('WEIGHT')) {
    if (summary.weight.latestKg !== null) {
      body.push({
        label: 'Latest weigh-in',
        value: `${kgToDisplay(summary.weight.latestKg, weightUnit).toFixed(1)} ${weightLabel(weightUnit)}`,
      });
    }
    if (summary.weight.changeKg !== null) {
      const change = kgToDisplay(summary.weight.changeKg, weightUnit);
      body.push({
        label: 'Change across this window',
        value: `${change > 0 ? '+' : ''}${change.toFixed(1)} ${weightLabel(weightUnit)}`,
        hint: 'Day-to-day swings are mostly water and food in transit',
      });
    }
  }

  return { consistency, averages, body };
}

function encouragement(summary: ProgressSummary, windowDays: number): string {
  const rate = summary.participation.daysWithAnyLog / windowDays;
  if (summary.participation.daysWithAnyLog === 0) {
    return 'Nothing logged this time. A single entry tomorrow is enough to restart the streak — no catching up required.';
  }
  if (rate >= 0.85) {
    return 'You showed up nearly every day. That consistency is the whole point, and it is the part that keeps working after the challenge ends.';
  }
  if (rate >= 0.5) {
    return 'Solid middle. More than half the days got logged, and the gaps are just gaps — not a reason to start over.';
  }
  return 'A few days landed. Pick the one habit that felt easiest and aim for that alone next week.';
}

export async function buildWeeklyReport(ctx: AppContext, offset = 0): Promise<Report> {
  const end = weekEnding(ctx.timezone, offset);
  const start = addDays(end, -6);
  const summary = await getProgressSummary(ctx, 7, end);
  const { consistency, averages, body } = lines(ctx, summary, 7);

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(d);

  return {
    kind: 'week',
    title: offset === 0 ? 'Last week' : `Week of ${fmt(start)}`,
    rangeLabel: `${fmt(start)} – ${fmt(end)}`,
    windowDays: 7,
    consistency,
    averages,
    body,
    note: encouragement(summary, 7),
    summary,
  };
}

/**
 * The 90-day (or however long) wrap-up. Uses the challenge's own dates so the
 * window matches what everyone signed up for.
 */
export async function buildChallengeReport(ctx: AppContext, challengeId?: string): Promise<Report | null> {
  const membership = challengeId
    ? await prisma.challengeParticipant.findFirst({
        where: { userId: ctx.user.id, challengeId },
        include: { challenge: true },
      })
    : await getActiveChallenge(ctx.user.id);
  if (!membership) return null;

  const challenge = membership.challenge;
  const progress = challengeProgress(challenge, ctx.timezone);
  const today = todayKey(ctx.timezone);
  const end = progress.hasEnded ? challenge.endDate : today;
  const windowDays = Math.max(
    1,
    Math.round((end.getTime() - challenge.startDate.getTime()) / 86_400_000) + 1
  );

  const summary = await getProgressSummary(ctx, windowDays, end);
  const { consistency, averages, body } = lines(ctx, summary, windowDays);

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(d);

  return {
    kind: 'challenge',
    title: progress.hasEnded ? `${challenge.name} — final report` : `${challenge.name} — so far`,
    rangeLabel: progress.hasEnded
      ? `${fmt(challenge.startDate)} – ${fmt(challenge.endDate)}`
      : `Day ${progress.dayNumber} of ${progress.totalDays} · ${fmt(challenge.startDate)} – ${fmt(end)}`,
    windowDays,
    consistency,
    averages,
    body,
    note: encouragement(summary, windowDays),
    summary,
  };
}

/** Markdown, so it can be saved, printed or pasted anywhere. */
export function reportToMarkdown(report: Report, who: string): string {
  const out: string[] = [
    `# ${report.title}`,
    '',
    `**${who}** · ${report.rangeLabel}`,
    '',
    '## Showing up',
    '',
  ];
  for (const line of report.consistency) {
    out.push(`- **${line.label}:** ${line.value}${line.hint ? ` (${line.hint})` : ''}`);
  }
  if (report.averages.length > 0) {
    out.push('', '## Averages', '');
    for (const line of report.averages) {
      out.push(`- **${line.label}:** ${line.value}${line.hint ? ` (${line.hint})` : ''}`);
    }
  }
  if (report.body.length > 0) {
    out.push('', '## Body', '');
    for (const line of report.body) {
      out.push(`- **${line.label}:** ${line.value}${line.hint ? ` — ${line.hint}` : ''}`);
    }
  }
  out.push('', '## Note', '', report.note, '');
  return out.join('\n');
}

/** Day-by-day CSV of the same window, for spreadsheets. */
export function reportToCsv(report: Report): string {
  const header = [
    'date',
    'calories',
    'protein_g',
    'water_ml',
    'weight_kg',
    'habits_done',
    'habits_scheduled',
    'fasting_hours',
    'walk_minutes',
    'steps',
    'checked_in',
  ];
  const rows = report.summary.days.map((d) =>
    [
      d.date,
      d.calories ?? '',
      d.protein ?? '',
      d.waterMl ?? '',
      d.weightKg ?? '',
      d.habitsDone,
      d.habitsPossible,
      d.fastingHours ?? '',
      d.walkMinutes ?? '',
      d.steps ?? '',
      d.checkedIn ? 'yes' : 'no',
    ].join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

/** A short, shareable line-up that never includes weight or restriction. */
export function reportHighlights(report: Report): string[] {
  const picks = report.consistency.filter((l) =>
    ['Days you logged something', 'Tiny wins completed', 'Check-ins written'].includes(l.label)
  );
  return picks.map((l) => `${l.label}: ${l.value}`);
}

export function reportFilename(report: Report, extension: string): string {
  const slug = report.kind === 'week' ? `week-${ymd(new Date(), 'UTC')}` : 'challenge';
  return `fast-forward-${slug}.${extension}`;
}
