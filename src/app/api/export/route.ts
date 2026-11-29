import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { UnauthorizedError } from '@/lib/auth';
import { ForbiddenError } from '@/lib/authz';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Rows out as CSV, with values quoted only where they need to be. */
function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const cell = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const text =
      value instanceof Date
        ? value.toISOString()
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(','), ...rows.map((row) => columns.map((c) => cell(row[c])).join(','))].join('\n');
}

/**
 * Full personal data export — every module, including the ones added in the
 * platform upgrade. It is the person's own data and nobody else's: no row
 * here belongs to another account, and photo bytes are referenced by key
 * rather than inlined so the file stays openable.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
    const table = url.searchParams.get('table');

    const ctx = await getContext();
    const userId = ctx.user.id;

    const [
      fasts,
      waterEntries,
      electrolyteEntries,
      weightEntries,
      walkEntries,
      stepEntries,
      habits,
      habitCompletions,
      checkIns,
      workouts,
      popPact,
      refeeds,
      achievements,
      timeline,
      foodLog,
      foodLibrary,
      savedMeals,
      recipes,
      bloodPressure,
      sleep,
      glucose,
      ketones,
      measurements,
      progressPhotos,
      ruckSessions,
      packWeights,
      familyMessages,
      challenges,
      updates,
      pacts,
    ] = await Promise.all([
      prisma.fast.findMany({ where: { userId }, orderBy: { startAt: 'asc' } }),
      prisma.waterEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.electrolyteEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.weightEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.walkEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.stepEntry.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
      prisma.habit.findMany({ where: { userId } }),
      prisma.habitCompletion.findMany({ where: { habit: { userId } }, orderBy: { date: 'asc' } }),
      prisma.dailyCheckIn.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
      prisma.workout.findMany({
        where: { userId },
        include: { exercises: { include: { exercise: true, sets: true } } },
      }),
      prisma.popPact.findUnique({ where: { userId }, include: { events: true, reasons: true } }),
      prisma.refeedEntry.findMany({ where: { userId }, orderBy: { occurredAt: 'asc' } }),
      prisma.achievement.findMany({ where: { userId } }),
      prisma.timelineEvent.findMany({ where: { userId }, orderBy: { occurredAt: 'asc' } }),
      prisma.foodLogEntry.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
      prisma.foodItem.findMany({ where: { userId } }),
      prisma.savedMeal.findMany({ where: { userId }, include: { items: true } }),
      prisma.recipe.findMany({ where: { userId }, include: { ingredients: true } }),
      prisma.bloodPressureEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.sleepEntry.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
      prisma.glucoseEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.ketoneEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.measurementEntry.findMany({ where: { userId }, orderBy: { loggedAt: 'asc' } }),
      prisma.progressPhoto.findMany({
        where: { userId },
        orderBy: { capturedAt: 'asc' },
        include: { measurements: true },
      }),
      prisma.ruckSession.findMany({ where: { userId }, orderBy: { startedAt: 'asc' } }),
      prisma.packWeightEntry.findMany({ where: { userId }, orderBy: { effectiveFrom: 'asc' } }),
      // Messages addressed to this person, with the sender's display name only.
      prisma.familyMessage.findMany({
        where: { ownerId: userId },
        orderBy: { createdAt: 'asc' },
        include: { sender: { select: { name: true } } },
      }),
      prisma.challengeParticipant.findMany({ where: { userId }, include: { challenge: true } }),
      prisma.participantUpdate.findMany({ where: { authorId: userId }, orderBy: { createdAt: 'asc' } }),
      prisma.pact.findMany({
        where: { userId },
        include: { days: true, events: true, milestones: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const tables: Record<string, Record<string, unknown>[]> = {
      fasts,
      waterEntries,
      electrolyteEntries,
      weightEntries,
      walkEntries,
      stepEntries,
      habits,
      habitCompletions,
      checkIns,
      workouts,
      refeeds,
      achievements,
      timeline,
      foodLog,
      foodLibrary,
      savedMeals,
      recipes,
      bloodPressure,
      sleep,
      glucose,
      ketones,
      measurements,
      progressPhotos,
      ruckSessions,
      packWeights,
      familyMessages,
      challenges,
      updates,
      pacts,
    };

    const stamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      if (!table || !(table in tables)) {
        return NextResponse.json(
          { error: 'Pick a table', tables: Object.keys(tables) },
          { status: 422 }
        );
      }
      return new NextResponse(toCsv(tables[table]!), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="fast-forward-${table}-${stamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      note: 'Volumes are mL, weights are kg, distances are meters. Photo bytes are not included; storageKey identifies each file.',
      profile: {
        name: ctx.user.name,
        email: ctx.user.email,
        timezone: ctx.user.timezone,
        isParticipant: ctx.user.isParticipant,
      },
      preferences: ctx.prefs,
      popPact,
      ...tables,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="fast-forward-export-${stamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}
