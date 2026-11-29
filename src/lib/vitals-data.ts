import 'server-only';
import { prisma } from './prisma';
import type { AppContext } from './context';
import { dayKey, dayRange } from './dates';

export type TodayVitals = {
  bloodPressure: { systolic: number; diastolic: number; when: string } | null;
  sleepMinutes: number | null;
  glucose: number | null;
  ketones: number | null;
};

/**
 * The most recent reading of each kind from today, for the dashboard card.
 * Nothing older is pulled forward: a stale number would read as current.
 */
export async function getTodayVitals(ctx: AppContext): Promise<TodayVitals> {
  const now = new Date();
  const { start, end } = dayRange(now, ctx.timezone);
  const window = { gte: start, lt: end };
  // Sleep is stored against a calendar day, not an instant.
  const today = dayKey(now, ctx.timezone);

  const [bp, sleep, glucose, ketones] = await Promise.all([
    ctx.modules.has('BLOOD_PRESSURE')
      ? prisma.bloodPressureEntry.findFirst({
          where: { userId: ctx.user.id, loggedAt: window },
          orderBy: { loggedAt: 'desc' },
        })
      : null,
    ctx.modules.has('SLEEP')
      ? prisma.sleepEntry.findUnique({
          where: { userId_date: { userId: ctx.user.id, date: today } },
        })
      : null,
    ctx.modules.has('BLOOD_GLUCOSE')
      ? prisma.glucoseEntry.findFirst({
          where: { userId: ctx.user.id, loggedAt: window },
          orderBy: { loggedAt: 'desc' },
        })
      : null,
    ctx.modules.has('KETONES')
      ? prisma.ketoneEntry.findFirst({
          where: { userId: ctx.user.id, loggedAt: window },
          orderBy: { loggedAt: 'desc' },
        })
      : null,
  ]);

  return {
    bloodPressure: bp
      ? { systolic: bp.systolic, diastolic: bp.diastolic, when: bp.loggedAt.toISOString() }
      : null,
    sleepMinutes: sleep?.minutes ?? null,
    glucose: glucose?.mgdl ?? null,
    ketones: ketones?.mmol ?? null,
  };
}
