import 'server-only';
import { prisma } from './prisma';
import { ymd, minutesOfDay } from './dates';
import { sendOnce } from './push';
import { fromIso, lastCompleteWeek, weekLabel } from './recap-week';
import { saveRecap } from './recap-store';
import { getContextFor } from './context';
import type { Recap } from './recap';

/**
 * Building and announcing the weekly recap.
 *
 * It becomes available on Sunday evening in the person's own timezone, which
 * is the point of doing this per user rather than on one global clock. The
 * row is also rebuilt on Monday so the last entries of Sunday night are in it.
 *
 * Duplicate notifications are prevented twice over: `notifiedAt` on the recap
 * row, and the dedupe key on the push itself.
 */

/** Sunday, at or after this hour locally. */
const AVAILABLE_FROM_HOUR = 18;

export type RecapTickResult = { built: number; notified: number };

export async function runRecapTick(now = new Date()): Promise<RecapTickResult> {
  const result: RecapTickResult = { built: 0, notified: 0 };

  const users = await prisma.user.findMany({
    where: { isParticipant: true },
    select: { id: true, timezone: true, notificationPref: true },
  });

  for (const user of users) {
    const todayIso = ymd(now, user.timezone);
    const localDay = fromIso(todayIso).getUTCDay();
    const hour = Math.floor(minutesOfDay(now, user.timezone) / 60);

    // Sunday evening shows the week that is ending; from Monday on, the
    // finished week. Either way the recap is rebuilt so it stays current.
    const sunday = localDay === 0 && hour >= AVAILABLE_FROM_HOUR;
    const week = sunday ? weekStartOfToday(todayIso) : lastCompleteWeek(todayIso);
    if (!sunday && localDay === 0) continue; // Sunday before the evening: wait.

    let recap: Recap;
    try {
      const ctx = await getContextFor(user.id);
      const row = await saveRecap(ctx, week);
      recap = row.data as unknown as Recap;
      result.built += 1;
    } catch (error) {
      console.error('[recap] could not build a week', error);
      continue;
    }

    // Nothing recorded all week: there is no recap worth announcing, and
    // pinging someone about an empty week would be the app nagging.
    if (recap.activeDays === 0) continue;

    const pref = user.notificationPref;
    if (!pref?.enabled || !pref.weeklyRecapEnabled) continue;

    const row = await prisma.weeklyRecap.findUnique({
      where: { userId_weekStart: { userId: user.id, weekStart: fromIso(week) } },
      select: { id: true, notifiedAt: true },
    });
    if (!row || row.notifiedAt) continue;

    const sent = await sendOnce(user.id, `recap:${week}`, {
      kind: 'weekly_recap',
      title: 'Your weekly recap is ready',
      body: `${weekLabel(week)} — ${recap.headline.toLowerCase()}.`,
      url: `/recap/${week}`,
      tag: 'ff-recap',
    });

    // Marked whether or not the push landed: the dashboard card is the real
    // delivery, and a failed push must not mean a daily retry.
    await prisma.weeklyRecap.update({ where: { id: row.id }, data: { notifiedAt: new Date() } });
    if (sent) result.notified += 1;
  }

  return result;
}

function weekStartOfToday(todayIso: string): string {
  const date = fromIso(todayIso);
  const offset = (date.getUTCDay() + 6) % 7;
  return new Date(date.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
}
