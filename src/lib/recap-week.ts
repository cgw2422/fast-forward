/**
 * Week boundaries for the recap. Monday to Sunday, in the person's own
 * timezone, because a week that ends at midnight UTC ends at 7pm Sunday for
 * someone in Chicago and would cut their Sunday evening off.
 *
 * Dates here are plain yyyy-mm-dd strings: a calendar week has no time of
 * day, and keeping it as a string avoids a whole class of off-by-one-hour
 * mistakes.
 */

const DAY = 86_400_000;

export function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromIso(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function addDaysIso(iso: string, days: number): string {
  return toIso(new Date(fromIso(iso).getTime() + days * DAY));
}

/** The Monday of the week a date falls in. */
export function weekStartFor(iso: string): string {
  const date = fromIso(iso);
  // getUTCDay is 0 for Sunday; Monday-based weeks need Sunday to count as 6.
  const offset = (date.getUTCDay() + 6) % 7;
  return addDaysIso(iso, -offset);
}

/** The Sunday that closes the week starting on `mondayIso`. */
export function weekEndFor(mondayIso: string): string {
  return addDaysIso(mondayIso, 6);
}

export function previousWeek(mondayIso: string): string {
  return addDaysIso(mondayIso, -7);
}

/** Every day of the week, Monday first. */
export function weekDays(mondayIso: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDaysIso(mondayIso, index));
}

/**
 * Whether a week has finished where the person lives.
 *
 * `todayIso` is today in their timezone, so this is true from the first
 * moment of the following Monday — which is exactly when the Sunday evening
 * entries are all in.
 */
export function isWeekOver(mondayIso: string, todayIso: string): boolean {
  return todayIso > weekEndFor(mondayIso);
}

/** The most recent week that has finished, as of `todayIso`. */
export function lastCompleteWeek(todayIso: string): string {
  return previousWeek(weekStartFor(todayIso));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 24 – 30" or "Dec 29 – Jan 4", whichever the dates call for. */
export function weekLabel(mondayIso: string): string {
  const start = fromIso(mondayIso);
  const end = fromIso(weekEndFor(mondayIso));
  const startLabel = `${MONTHS[start.getUTCMonth()]} ${start.getUTCDate()}`;
  const endLabel =
    start.getUTCMonth() === end.getUTCMonth()
      ? `${end.getUTCDate()}`
      : `${MONTHS[end.getUTCMonth()]} ${end.getUTCDate()}`;
  return `${startLabel} – ${endLabel}`;
}
