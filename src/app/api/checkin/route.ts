import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { syncAutoVotesQuietly } from '@/lib/habit-sync';
import { handler, fail } from '@/lib/api';
import { logTimeline, removeTimelineFor } from '@/lib/timeline';
import { evaluateParticipation } from '@/lib/achievements';
import { todayKey } from '@/lib/dates';

const rating = z.number().int().min(1).max(5).nullable().optional();

const schema = z.object({
  date: z.string().optional(),
  energy: rating,
  hunger: rating,
  sleep: rating,
  mood: rating,
  stress: rating,
  wellbeing: rating,
  symptoms: z.string().max(1000).nullable().optional(),
  wins: z.string().max(1000).nullable().optional(),
  struggles: z.string().max(1000).nullable().optional(),
  journal: z.string().max(10000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const date = parsed.data.date ? new Date(`${parsed.data.date}T00:00:00.000Z`) : todayKey(ctx.timezone);
    const { energy, hunger, sleep, mood, stress, wellbeing, symptoms, wins, struggles, journal, notes } =
      parsed.data;

    const entry = await prisma.dailyCheckIn.upsert({
      where: { userId_date: { userId: ctx.user.id, date } },
      update: { energy, hunger, sleep, mood, stress, wellbeing, symptoms, wins, struggles, journal, notes },
      create: {
        userId: ctx.user.id,
        date,
        energy,
        hunger,
        sleep,
        mood,
        stress,
        wellbeing,
        symptoms,
        wins,
        struggles,
        journal,
        notes,
      },
    });

    // Replace rather than append, so editing today's check-in doesn't stack rows.
    await removeTimelineFor('CHECKIN', entry.id);
    // Ratings only. Journal, symptoms and free text stay out of the timeline,
    // which is surfaced to viewers when the Timeline module is shared.
    const parts = [
      energy ? `Energy ${energy}/5` : null,
      hunger ? `Hunger ${hunger}/5` : null,
      sleep ? `Sleep ${sleep}/5` : null,
      mood ? `Mood ${mood}/5` : null,
      stress ? `Stress ${stress}/5` : null,
      wellbeing ? `Well-being ${wellbeing}/5` : null,
    ].filter(Boolean);

    await logTimeline({
      userId: ctx.user.id,
      type: 'CHECKIN',
      occurredAt: new Date(),
      title: 'Daily Check-In',
      detail: parts.join(' · ') || null,
      refId: entry.id,
    });

    await syncAutoVotesQuietly({
      userId: ctx.user.id,
      timezone: ctx.timezone,
      source: 'CHECKIN',
      when: new Date(),
    });

    const achievement = await evaluateParticipation(ctx.user.id);
    return { ok: true, achievement };
  });
}
