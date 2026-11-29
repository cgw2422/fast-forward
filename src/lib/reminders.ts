import 'server-only';
import { prisma } from './prisma';
import { sendOnce, pushConfigured } from './push';
import { dayRange, isWithinWindow, minutesOfDay, parseHHMM, todayKey, weekdayIndex, ymd, formatTime } from './dates';
import { formatVolume, formatDurationShort, mlToDisplay } from './units';
import {
  waterReminderBody,
  SMART_WATER,
  MOVE_COPY,
  POP_COPY,
  FAST_COPY,
  FAST_MILESTONE_HOURS,
  EVENING_COPY,
  type NagLevel,
  type Personality,
} from './copy';
import { streakDays, earnedMilestones } from './poppact';
import { unlockAchievement } from './achievements';
import { evaluateWaterReminder } from './water-logic';
import { challengeProgress } from './challenge';
import { preferredName } from './names';

/* ------------------------------------------------------------------ helpers */

function inQuietHours(now: Date, timezone: string, quietStart: string, quietEnd: string): boolean {
  return isWithinWindow(minutesOfDay(now, timezone), parseHHMM(quietStart), parseHHMM(quietEnd));
}

/** "Has this clock time passed today?" — used by the fixed-time reminders. */
function timeHasPassed(now: Date, timezone: string, hhmm: string): boolean {
  return minutesOfDay(now, timezone) >= parseHHMM(hhmm);
}

export type WaterState = {
  goalMl: number;
  totalMl: number;
  lastAt: Date | null;
  nextReminderAt: Date | null;
  goalReached: boolean;
};

/**
 * The heart of the water engine: the next reminder is always
 * `lastWaterLoggedAt + interval`, never `lastNotificationSentAt + interval`.
 * Logging water at 1:45 with a 60-minute interval moves the next nudge to 2:45.
 */
export async function computeWaterState(
  userId: string,
  timezone: string,
  goalMl: number,
  intervalMinutes: number,
  windowStart: string,
  now = new Date()
): Promise<WaterState> {
  const { start, end } = dayRange(now, timezone);
  const entries = await prisma.waterEntry.findMany({
    where: { userId, loggedAt: { gte: start, lt: end } },
    orderBy: { loggedAt: 'desc' },
  });

  const totalMl = entries.reduce((sum, e) => sum + e.volumeMl, 0);
  const lastAt = entries[0]?.loggedAt ?? null;

  const evaluation = evaluateWaterReminder({
    now,
    dayStart: start,
    lastWaterAt: lastAt,
    totalMl,
    goalMl,
    intervalMinutes,
    windowStartMinutes: parseHHMM(windowStart),
    idleMinutes: 0,
    stopAfterGoal: false,
  });

  return {
    goalMl,
    totalMl,
    lastAt,
    nextReminderAt: evaluation.nextReminderAt,
    goalReached: evaluation.goalReached,
  };
}

/* ---------------------------------------------------------------- the tick */

export type TickResult = { checked: number; sent: number; details: string[] };

/**
 * Idempotent by construction: every send goes through `sendOnce` with a dedupe
 * key containing the calendar day (and, for water, the reminder slot), so a
 * every-minute cron and a manual trigger cannot double-send.
 */
export async function runReminderTick(now = new Date()): Promise<TickResult> {
  const result: TickResult = { checked: 0, sent: 0, details: [] };
  if (!(await pushConfigured())) {
    result.details.push('VAPID keys not configured — skipping.');
    return result;
  }

  const users = await prisma.user.findMany({
    where: { notificationPref: { enabled: true }, pushSubscriptions: { some: {} } },
    include: { notificationPref: true, preference: true, popPact: true },
  });

  for (const user of users) {
    const pref = user.notificationPref;
    const settings = user.preference;
    if (!pref || !settings) continue;

    result.checked += 1;
    const tz = user.timezone;
    const day = ymd(now, tz);
    const nowMinutes = minutesOfDay(now, tz);
    const quiet = inQuietHours(now, tz, pref.quietStart, pref.quietEnd);
    const level = Math.min(5, Math.max(1, pref.nagLevel)) as NagLevel;
    const personality = pref.personality as Personality;
    const firstName = preferredName(user);

    /* ---------------------------------------------------------- water */
    if (pref.waterEnabled && !quiet) {
      const inWindow = isWithinWindow(nowMinutes, parseHHMM(pref.waterWindowStart), parseHHMM(pref.waterWindowEnd));
      if (inWindow) {
        const state = await computeWaterState(
          user.id,
          tz,
          settings.dailyWaterMl,
          pref.waterIntervalMinutes,
          pref.waterWindowStart,
          now
        );

        const { start: dayStart } = dayRange(now, tz);
        const eligibility = evaluateWaterReminder({
          now,
          dayStart,
          lastWaterAt: state.lastAt,
          totalMl: state.totalMl,
          goalMl: state.goalMl,
          intervalMinutes: pref.waterIntervalMinutes,
          windowStartMinutes: parseHHMM(pref.waterWindowStart),
          idleMinutes: pref.waterIdleMinutes,
          stopAfterGoal: pref.waterStopAfterGoal,
        });

        if (eligibility.shouldNotify) {
          const remainingMl = Math.max(0, state.goalMl - state.totalMl);
          const pctDone = state.goalMl > 0 ? state.totalMl / state.goalMl : 0;
          const unit = settings.volumeUnit;

          let body: string;
          if (state.totalMl === 0 && nowMinutes >= 11 * 60) {
            body = SMART_WATER.noneByLateMorning;
          } else if (pctDone >= 0.85) {
            body = SMART_WATER.nearlyDone(formatVolume(remainingMl, unit));
          } else if (pctDone < 0.35 && nowMinutes >= 14 * 60) {
            body = SMART_WATER.behindPace;
          } else {
            body = waterReminderBody(personality, level, nowMinutes, firstName);
          }

          // Slot the dedupe key so at most one nudge lands per interval bucket.
          const slot = Math.floor(nowMinutes / Math.max(15, pref.waterIntervalMinutes));
          const sent = await sendOnce(user.id, `water:${day}:${slot}`, {
            kind: 'water',
            title: 'Hydration Station',
            body,
            url: '/hydration',
            tag: 'ff-water',
            renotify: true,
          });
          if (sent) {
            result.sent += 1;
            result.details.push(`water -> ${user.email}`);
          }
        }
      }
    }

    /* -------------------------------------------------------- pop pact */
    if (pref.popEnabled && !quiet && user.popPact && timeHasPassed(now, tz, pref.popTime)) {
      const days = streakDays(user.popPact, tz);
      const sent = await sendOnce(user.id, `pop:${day}`, {
        kind: 'pop',
        title: POP_COPY.dailyTitle(days),
        body: POP_COPY.dailyBody,
        url: '/pop-pact',
        tag: 'ff-pop',
      });
      if (sent) {
        result.sent += 1;
        result.details.push(`pop -> ${user.email}`);
      }
    }

    /* ------------------------------------------------------- movement */
    if (pref.moveEnabled && !quiet && timeHasPassed(now, tz, pref.moveTime)) {
      const { start, end } = dayRange(now, tz);
      const walks = await prisma.walkEntry.aggregate({
        where: { userId: user.id, loggedAt: { gte: start, lt: end } },
        _sum: { minutes: true },
      });
      const minutes = walks._sum.minutes ?? 0;
      const goal = settings.dailyWalkMinutes;

      if (minutes === 0) {
        const sent = await sendOnce(user.id, `move:${day}`, {
          kind: 'move',
          title: 'Walk This Weigh',
          body: MOVE_COPY.notStarted,
          url: '/move',
          tag: 'ff-move',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`move -> ${user.email}`);
        }
      } else if (minutes < goal) {
        const sent = await sendOnce(user.id, `move:${day}`, {
          kind: 'move',
          title: 'Walk This Weigh',
          body: MOVE_COPY.tinyWinNudge(settings.tinyWalkMinutes),
          url: '/move',
          tag: 'ff-move',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`move-tiny -> ${user.email}`);
        }
      }
    }

    /* ------------------------------------------------ fast milestones */
    if (pref.fastMilestonesEnabled) {
      const activeFast = await prisma.fast.findFirst({
        where: { userId: user.id, status: 'ACTIVE' },
        include: { milestones: true },
      });
      if (activeFast) {
        const elapsedHours = (now.getTime() - activeFast.startAt.getTime()) / 3_600_000;

        // Milestones stop at the target the person set for this fast. Beyond
        // it the app records the time but says nothing: celebrating an hour
        // nobody chose is encouragement to fast longer, which is not ours to
        // give. With no target, only the shortest standard marks are used.
        const ceiling = activeFast.targetHours ?? 24;
        const targets = new Set<number>(FAST_MILESTONE_HOURS.filter((h) => h <= ceiling));
        if (activeFast.targetHours) targets.add(activeFast.targetHours);

        for (const hours of Array.from(targets).sort((a, b) => a - b)) {
          if (elapsedHours < hours) continue;
          if (activeFast.milestones.some((m) => m.hours === hours)) continue;

          await prisma.fastMilestone.create({
            data: {
              fastId: activeFast.id,
              hours,
              reachedAt: new Date(activeFast.startAt.getTime() + hours * 3_600_000),
              notified: true,
            },
          });
          await prisma.timelineEvent.create({
            data: {
              userId: user.id,
              type: 'FAST_MILESTONE',
              occurredAt: new Date(activeFast.startAt.getTime() + hours * 3_600_000),
              title: `${hours}-hour milestone reached`,
              detail: FAST_COPY.milestoneBody,
              refId: activeFast.id,
            },
          });

          // Informational only — never encouragement to keep going.
          if (!quiet) {
            const sent = await sendOnce(user.id, `fast:${activeFast.id}:${hours}`, {
              kind: 'fast_milestone',
              title: FAST_COPY.milestoneTitle(hours),
              body: FAST_COPY.milestoneBody,
              url: '/fast',
              tag: 'ff-fast',
            });
            if (sent) {
              result.sent += 1;
              result.details.push(`fast ${hours}h -> ${user.email}`);
            }
          }
        }
      }
    }

    /* ----------------------------------------------- habit stack rules */
    if (pref.habitStackEnabled && !quiet) {
      const sentStacks = await evaluateHabitStacks(user.id, tz, day, now);
      result.sent += sentStacks;
    }

    /* ------------------------------------------------ habit reminders */
    const habits = await prisma.habit.findMany({
      where: { userId: user.id, active: true, reminderEnabled: true, reminderTime: { not: null } },
    });
    if (habits.length > 0 && !quiet) {
      const todayDate = todayKey(tz);
      const dow = weekdayIndex(now, tz);

      for (const habit of habits) {
        if (!habit.scheduleDays.includes(dow)) continue;
        if (!timeHasPassed(now, tz, habit.reminderTime as string)) continue;

        // Already voted today — nothing to nudge about.
        const done = await prisma.habitCompletion.findUnique({
          where: { habitId_date: { habitId: habit.id, date: todayDate } },
        });
        if (done && done.status !== 'SKIPPED') continue;

        // Late in the day, offer the minimum version rather than the full goal.
        const lateInDay = nowMinutes >= 18 * 60;
        const body =
          lateInDay && habit.tinyGoalLabel
            ? `Not feeling the whole thing? ${habit.tinyGoalLabel} still counts.`
            : habit.goalLabel
              ? `${habit.goalLabel} — one vote for the person you're becoming.`
              : 'One vote for the person you\'re becoming.';

        const sent = await sendOnce(user.id, `habit:${habit.id}:${day}`, {
          kind: 'habit',
          title: habit.name,
          body,
          url: '/habits',
          tag: `ff-habit-${habit.id}`,
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`habit ${habit.name} -> ${user.email}`);
        }
      }
    }

    /* ------------------------------------------ pop pact milestones */
    if (user.popPact) {
      const days = streakDays(user.popPact, tz);
      for (const milestone of earnedMilestones(days)) {
        const label = await unlockAchievement({
          userId: user.id,
          key: milestone.key,
          category: 'pop_pact',
          label: milestone.label,
        });
        if (label && !quiet) {
          const sent = await sendOnce(user.id, `pop_milestone:${milestone.key}`, {
            kind: 'pop_milestone',
            title: label,
            body: `${milestone.days} days pop-free. Promise kept.`,
            url: '/pop-pact',
            tag: 'ff-pop-milestone',
          });
          if (sent) result.sent += 1;
        }
      }
    }

    /* ------------------------------------------------------- food log */
    // A nudge to record the day, never a comment on what or how much was eaten.
    if (pref.foodLogEnabled && !quiet && timeHasPassed(now, tz, pref.foodLogTime)) {
      const logged = await prisma.foodLogEntry.count({
        where: { userId: user.id, date: todayKey(tz) },
      });
      if (logged === 0) {
        const sent = await sendOnce(user.id, `food:${day}`, {
          kind: 'food',
          title: 'Log today while you remember',
          body: `Nothing recorded yet, ${firstName}. A rough entry beats a blank day.`,
          url: '/food',
          tag: 'ff-food',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`food -> ${user.email}`);
        }
      }
    }

    /* -------------------------------------------------------- weigh-in */
    // Honour the cadence chosen in setup: a weekly weigher should not be
    // asked every morning, and someone who said never is never asked.
    const weighInDue =
      settings.weighInFrequency === 'DAILY' ||
      (settings.weighInFrequency === 'WEEKLY' && weekdayIndex(now, tz) === 1);

    if (pref.weighInEnabled && weighInDue && !quiet && timeHasPassed(now, tz, pref.weighInTime)) {
      const { start, end } = dayRange(now, tz);
      const weighed = await prisma.weightEntry.count({
        where: { userId: user.id, loggedAt: { gte: start, lt: end } },
      });
      if (weighed === 0) {
        const sent = await sendOnce(user.id, `weighin:${day}`, {
          kind: 'weighin',
          title: 'Step on the scale',
          body: 'One number, no verdict. The trend is what matters.',
          url: '/weight',
          tag: 'ff-weighin',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`weighin -> ${user.email}`);
        }
      }
    }

    /* --------------------------------------------------- progress photo */
    // Weekly, on the same weekday the person started, so it never becomes daily.
    const photoInterval = settings.photoIntervalDays;
    if (
      pref.photoReminderEnabled &&
      photoInterval > 0 &&
      !quiet &&
      weekdayIndex(now, tz) === 0 &&
      nowMinutes >= 10 * 60
    ) {
      const since = new Date(now.getTime() - (photoInterval - 1) * 86_400_000);
      const recent = await prisma.progressPhoto.count({
        where: { userId: user.id, capturedAt: { gte: since } },
      });
      if (recent === 0) {
        const sent = await sendOnce(user.id, `photo:${day}`, {
          kind: 'photo',
          title: 'Time for this week\u2019s photo',
          body: 'Same spot, same light. Future you will want the comparison.',
          url: '/forward-focus',
          tag: 'ff-photo',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`photo -> ${user.email}`);
        }
      }
    }

    /* ------------------------------------------------------- check-in */
    if (pref.checkInEnabled && !quiet && timeHasPassed(now, tz, pref.checkInTime)) {
      const done = await prisma.dailyCheckIn.count({
        where: { userId: user.id, date: todayKey(tz) },
      });
      if (done === 0) {
        const sent = await sendOnce(user.id, `checkin:${day}`, {
          kind: 'checkin',
          title: 'How did today actually go?',
          body: 'Two taps and a sentence. That is the whole check-in.',
          url: '/check-in',
          tag: 'ff-checkin',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`checkin -> ${user.email}`);
        }
      }
    }

    /* ---------------------------------------------------- weekly report */
    // Monday morning, covering the week that just finished.
    if (pref.weeklyReportEnabled && !quiet && weekdayIndex(now, tz) === 1 && nowMinutes >= 8 * 60) {
      const sent = await sendOnce(user.id, `weekly:${day}`, {
        kind: 'weekly',
        title: 'Your week in review',
        body: 'Here is how consistently you showed up.',
        url: '/reports',
        tag: 'ff-weekly',
      });
      if (sent) {
        result.sent += 1;
        result.details.push(`weekly -> ${user.email}`);
      }
    }

    /* ------------------------------------------------ challenge milestone */
    if (pref.challengeMilestonesEnabled && !quiet && nowMinutes >= 9 * 60) {
      const milestone = await challengeMilestoneFor(user.id, tz);
      if (milestone) {
        const sent = await sendOnce(user.id, `challenge:${milestone.key}`, {
          kind: 'challenge',
          title: milestone.title,
          body: milestone.body,
          url: '/challenges',
          tag: 'ff-challenge',
        });
        if (sent) {
          result.sent += 1;
          result.details.push(`challenge -> ${user.email}`);
        }
      }
    }

    /* ------------------------------------------------- evening recap */
    if (pref.eveningCheckEnabled && timeHasPassed(now, tz, pref.eveningCheckTime)) {
      const summary = await buildEveningSummary(user.id, tz, now);
      const sent = await sendOnce(user.id, `evening:${day}`, {
        kind: 'evening',
        title: EVENING_COPY.title,
        body: summary,
        url: '/today',
        tag: 'ff-evening',
      });
      if (sent) {
        result.sent += 1;
        result.details.push(`evening -> ${user.email}`);
      }
    }
  }

  return result;
}


/* ------------------------------------------------------ challenge milestones */

/**
 * Milestones mark where someone is in the challenge — day one, a quarter in,
 * halfway, the final week, the last day. Deliberately about time elapsed, not
 * weight lost or days fasted, and never comparative.
 */
export async function challengeMilestoneFor(
  userId: string,
  timezone: string
): Promise<{ key: string; title: string; body: string } | null> {
  const membership = await prisma.challengeParticipant.findFirst({
    where: { userId, leftAt: null, paused: false, challenge: { status: 'ACTIVE' } },
    include: { challenge: true },
    orderBy: { joinedAt: 'desc' },
  });
  if (!membership) return null;

  const { dayNumber, totalDays, daysRemaining, hasStarted, hasEnded } = challengeProgress(
    membership.challenge,
    timezone
  );
  if (!hasStarted || hasEnded) return null;

  const name = membership.challenge.name;
  const base = `${membership.challengeId}:${dayNumber}`;

  if (dayNumber === 1) {
    return { key: base, title: `${name} starts today`, body: 'Day 1. Log one thing and you are already in it.' };
  }
  if (dayNumber === Math.round(totalDays * 0.25)) {
    return { key: base, title: 'A quarter of the way', body: `Day ${dayNumber} of ${totalDays}. Keep the habit, the rest follows.` };
  }
  if (dayNumber === Math.round(totalDays * 0.5)) {
    return { key: base, title: 'Halfway', body: `Day ${dayNumber} of ${totalDays}. Same again and you are done.` };
  }
  if (daysRemaining === 7) {
    return { key: base, title: 'Final week', body: 'Seven days left. Finish the way you started.' };
  }
  if (daysRemaining === 0) {
    return { key: base, title: 'Last day', body: `Day ${totalDays} of ${totalDays}. Your report is waiting tomorrow.` };
  }
  return null;
}

/* --------------------------------------------------------- habit stacking */

/**
 * Event-based rather than time-based: "you did part 1, finish the stack".
 * Fires only once the trigger has happened and the target still has not,
 * within the configured window.
 */
async function evaluateHabitStacks(userId: string, timezone: string, day: string, now: Date): Promise<number> {
  const rules = await prisma.habitStackRule.findMany({ where: { userId, enabled: true } });
  if (rules.length === 0) return 0;

  const { start, end } = dayRange(now, timezone);
  let sent = 0;

  for (const rule of rules) {
    const triggerAt = await latestEventAt(userId, rule.trigger, start, end);
    if (!triggerAt) continue;

    const elapsedMinutes = (now.getTime() - triggerAt.getTime()) / 60_000;
    if (elapsedMinutes < rule.withinMinutes) continue;
    // Don't nag about a stack from many hours ago.
    if (elapsedMinutes > rule.withinMinutes + 120) continue;

    const targetAt = await latestEventAt(userId, rule.target, triggerAt, end);
    if (targetAt) continue;

    const didSend = await sendOnce(userId, `stack:${rule.id}:${day}`, {
      kind: 'habit_stack',
      title: 'Finish the stack',
      body: rule.message,
      url: '/today',
      tag: 'ff-stack',
    });
    if (didSend) sent += 1;
  }

  return sent;
}

type AnyEventKind =
  | 'WEIGHT_LOGGED'
  | 'WATER_LOGGED'
  | 'WALK_LOGGED'
  | 'FAST_STARTED'
  | 'FAST_ENDED'
  | 'ELECTROLYTES_LOGGED'
  | 'CHECKIN_LOGGED'
  | 'HABIT_COMPLETED';

async function latestEventAt(userId: string, kind: AnyEventKind, from: Date, to: Date): Promise<Date | null> {
  const range = { gte: from, lt: to };
  switch (kind) {
    case 'WEIGHT_LOGGED': {
      const row = await prisma.weightEntry.findFirst({
        where: { userId, loggedAt: range },
        orderBy: { loggedAt: 'desc' },
      });
      return row?.loggedAt ?? null;
    }
    case 'WATER_LOGGED': {
      const row = await prisma.waterEntry.findFirst({
        where: { userId, loggedAt: range },
        orderBy: { loggedAt: 'desc' },
      });
      return row?.loggedAt ?? null;
    }
    case 'WALK_LOGGED': {
      const row = await prisma.walkEntry.findFirst({
        where: { userId, loggedAt: range },
        orderBy: { loggedAt: 'desc' },
      });
      return row?.loggedAt ?? null;
    }
    case 'ELECTROLYTES_LOGGED': {
      const row = await prisma.electrolyteEntry.findFirst({
        where: { userId, loggedAt: range },
        orderBy: { loggedAt: 'desc' },
      });
      return row?.loggedAt ?? null;
    }
    case 'FAST_STARTED': {
      const row = await prisma.fast.findFirst({ where: { userId, startAt: range }, orderBy: { startAt: 'desc' } });
      return row?.startAt ?? null;
    }
    case 'FAST_ENDED': {
      const row = await prisma.fast.findFirst({
        where: { userId, endAt: range },
        orderBy: { endAt: 'desc' },
      });
      return row?.endAt ?? null;
    }
    case 'CHECKIN_LOGGED': {
      const row = await prisma.dailyCheckIn.findFirst({
        where: { userId, createdAt: range },
        orderBy: { createdAt: 'desc' },
      });
      return row?.createdAt ?? null;
    }
    case 'HABIT_COMPLETED': {
      const row = await prisma.habitCompletion.findFirst({
        where: { habit: { userId }, completedAt: range },
        orderBy: { completedAt: 'desc' },
      });
      return row?.completedAt ?? null;
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------- evening summary */

export async function buildEveningSummary(userId: string, timezone: string, now = new Date()): Promise<string> {
  const { start, end } = dayRange(now, timezone);
  const range = { gte: start, lt: end };

  const [prefs, pact, water, walks, electrolytes, activeFast, habits, completions] = await Promise.all([
    prisma.userPreference.findUnique({ where: { userId } }),
    prisma.popPact.findUnique({ where: { userId } }),
    prisma.waterEntry.aggregate({ where: { userId, loggedAt: range }, _sum: { volumeMl: true } }),
    prisma.walkEntry.aggregate({ where: { userId, loggedAt: range }, _sum: { minutes: true } }),
    prisma.electrolyteEntry.count({ where: { userId, loggedAt: range } }),
    prisma.fast.findFirst({ where: { userId, status: 'ACTIVE' } }),
    prisma.habit.findMany({ where: { userId, active: true } }),
    prisma.habitCompletion.findMany({
      where: { habit: { userId }, date: todayKey(timezone) },
    }),
  ]);

  if (!prefs) return 'Daily check ready.';

  const lines: string[] = [];

  if (pact) {
    const days = streakDays(pact, timezone);
    lines.push(`🤝 Pop Pact — ${days} day${days === 1 ? '' : 's'}`);
  }

  const totalMl = water._sum.volumeMl ?? 0;
  lines.push(
    `💧 Water — ${formatVolume(totalMl, prefs.volumeUnit, false)} / ${formatVolume(prefs.dailyWaterMl, prefs.volumeUnit)}`
  );

  const minutes = walks._sum.minutes ?? 0;
  lines.push(`🚶 Walk — ${minutes} / ${prefs.dailyWalkMinutes} min`);

  if (activeFast) {
    lines.push(`⏱ Fast — ${formatDurationShort(now.getTime() - activeFast.startAt.getTime())}`);
  }
  if (electrolytes > 0) lines.push('⚡ Electrolytes — Logged');

  const done = completions.filter((c) => c.status !== 'SKIPPED').length;
  if (habits.length > 0) lines.push(`${done} of ${habits.length} votes cast today.`);

  const remainingMl = Math.max(0, prefs.dailyWaterMl - totalMl);
  if (remainingMl > 0 && mlToDisplay(remainingMl, prefs.volumeUnit) >= 1) {
    lines.push(EVENING_COPY.closingLine(formatVolume(remainingMl, prefs.volumeUnit)));
  } else {
    lines.push(EVENING_COPY.allDone);
  }

  return lines.join('\n');
}

