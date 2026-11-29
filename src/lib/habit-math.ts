/**
 * Pure habit-consistency maths, kept out of the server-only data layer so it
 * can be unit tested and reused on the client.
 */

export type ScheduledHabit = {
  id: string;
  /** Day key (UTC midnight) the habit was created on. */
  createdDay: Date;
  /** Weekday indices (0 = Sunday). Empty means every day. */
  scheduleDays: number[];
};

export type HabitDay = { date: string; done: number; possible: number };

function isDue(habit: ScheduledHabit, day: Date): boolean {
  if (habit.createdDay.getTime() > day.getTime()) return false;
  if (habit.scheduleDays.length === 0) return true;
  return habit.scheduleDays.includes(day.getUTCDay());
}

/**
 * For each day in `dayKeys` (ISO yyyy-mm-dd, UTC), how many habits were due and
 * how many were completed. A completion on a day the habit was not scheduled is
 * ignored rather than counted, so the ratio can never exceed 100%.
 */
export function habitConsistency(
  habits: ScheduledHabit[],
  completions: { date: string; habitId: string }[],
  dayKeys: string[]
): HabitDay[] {
  const dueByDay = new Map<string, Set<string>>();
  const result: HabitDay[] = [];

  for (const key of dayKeys) {
    const day = new Date(`${key}T00:00:00.000Z`);
    const due = habits.filter((h) => isDue(h, day));
    dueByDay.set(key, new Set(due.map((h) => h.id)));
    result.push({ date: key, done: 0, possible: due.length });
  }

  const index = new Map(result.map((r) => [r.date, r]));
  for (const completion of completions) {
    const row = index.get(completion.date);
    if (!row) continue;
    if (!dueByDay.get(completion.date)?.has(completion.habitId)) continue;
    row.done += 1;
  }

  return result;
}

export function habitRate(days: HabitDay[]): number {
  const possible = days.reduce((sum, d) => sum + d.possible, 0);
  if (possible === 0) return 0;
  const done = days.reduce((sum, d) => sum + d.done, 0);
  return done / possible;
}
