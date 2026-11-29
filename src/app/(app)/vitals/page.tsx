import { prisma } from '@/lib/prisma';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { VitalsView } from '@/components/vitals/VitalsView';

export const dynamic = 'force-dynamic';

export default async function VitalsPage() {
  const ctx = await getParticipantContext();

  const [bp, sleep, glucose, ketones, measurements] = await Promise.all([
    prisma.bloodPressureEntry.findMany({
      where: { userId: ctx.user.id },
      orderBy: { loggedAt: 'desc' },
      take: 90,
    }),
    prisma.sleepEntry.findMany({ where: { userId: ctx.user.id }, orderBy: { date: 'desc' }, take: 90 }),
    prisma.glucoseEntry.findMany({ where: { userId: ctx.user.id }, orderBy: { loggedAt: 'desc' }, take: 90 }),
    prisma.ketoneEntry.findMany({ where: { userId: ctx.user.id }, orderBy: { loggedAt: 'desc' }, take: 90 }),
    prisma.measurementEntry.findMany({
      where: { userId: ctx.user.id },
      orderBy: { loggedAt: 'desc' },
      take: 200,
    }),
  ]);

  return (
    <>
      <PageHeader title="Health Log" subtitle="Vitals, sleep and measurements." backHref="/profile" />
      <VitalsView
        enabled={{
          bloodPressure: moduleOn(ctx, 'BLOOD_PRESSURE'),
          sleep: moduleOn(ctx, 'SLEEP'),
          glucose: moduleOn(ctx, 'BLOOD_GLUCOSE'),
          ketones: moduleOn(ctx, 'KETONES'),
          measurements: moduleOn(ctx, 'MEASUREMENTS'),
          restingHeartRate: moduleOn(ctx, 'RESTING_HEART_RATE'),
        }}
        bloodPressure={bp.map((e) => ({
          id: e.id,
          systolic: e.systolic,
          diastolic: e.diastolic,
          pulse: e.pulse,
          when: formatDate(e.loggedAt, ctx.timezone, 'MMM d · h:mm a'),
          sortKey: e.loggedAt.getTime(),
          label: formatDate(e.loggedAt, ctx.timezone, 'MMM d'),
        }))}
        sleep={sleep.map((e) => ({
          id: e.id,
          minutes: e.minutes,
          quality: e.quality,
          when: formatDate(e.date, 'UTC', 'EEE, MMM d'),
          sortKey: e.date.getTime(),
          label: formatDate(e.date, 'UTC', 'MMM d'),
        }))}
        glucose={glucose.map((e) => ({
          id: e.id,
          mgdl: Math.round(e.mgdl),
          context: e.context,
          when: formatDate(e.loggedAt, ctx.timezone, 'MMM d · h:mm a'),
          sortKey: e.loggedAt.getTime(),
          label: formatDate(e.loggedAt, ctx.timezone, 'MMM d'),
        }))}
        ketones={ketones.map((e) => ({
          id: e.id,
          mmol: e.mmol,
          when: formatDate(e.loggedAt, ctx.timezone, 'MMM d · h:mm a'),
          sortKey: e.loggedAt.getTime(),
          label: formatDate(e.loggedAt, ctx.timezone, 'MMM d'),
        }))}
        measurements={measurements.map((e) => ({
          id: e.id,
          name: e.name,
          value: e.value,
          unit: e.unit,
          when: formatDate(e.loggedAt, ctx.timezone, 'MMM d, yyyy'),
          sortKey: e.loggedAt.getTime(),
        }))}
      />
    </>
  );
}
