import Link from 'next/link';
import type { TrackingModule } from '@prisma/client';
import { getParticipantContext } from '@/lib/context';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { SectionHeader } from '@/components/ui/Card';

export const dynamic = 'force-dynamic';

type Entry = {
  href: string;
  label: string;
  hint: string;
  icon: string;
  /** Hidden when the module is switched off; always shown when absent. */
  module?: TrackingModule;
};

const GROUPS: { title: string; entries: Entry[] }[] = [
  {
    title: 'Fuel',
    entries: [
      { href: '/food', label: 'Food & calories', hint: "Log what you ate", icon: '🍽', module: 'CALORIES' },
      { href: '/hydration', label: 'Water', hint: 'Hydration Station', icon: '💧', module: 'WATER' },
      { href: '/electrolytes', label: 'Electrolytes', hint: 'Sodium, potassium, magnesium', icon: '⚡', module: 'ELECTROLYTES' },
      { href: '/fast', label: 'Fasting', hint: 'Start, stop, review', icon: '⏱', module: 'FASTING' },
      { href: '/pacts', label: 'My Pacts', hint: 'The goblins you are beating', icon: '👾', module: 'POP_PACT' },
    ],
  },
  {
    title: 'Body',
    entries: [
      { href: '/weight', label: 'Weight', hint: 'Weigh-in and trend', icon: '⚖️', module: 'WEIGHT' },
      { href: '/vitals', label: 'Vitals & more', hint: 'BP, heart rate, sleep, glucose, ketones', icon: '🩺' },
      { href: '/forward-focus', label: 'Progress photos', hint: 'Forward Focus', icon: '📸', module: 'PHOTOS' },
    ],
  },
  {
    title: 'Move',
    entries: [
      { href: '/move', label: 'Walking & steps', hint: 'Daily movement', icon: '🚶', module: 'WALKING' },
      { href: '/workouts', label: 'Workouts', hint: 'Strength and cardio', icon: '🏋️', module: 'WORKOUTS' },
      { href: '/ruck', label: 'Pack It Forward', hint: 'Rucking', icon: '🎒', module: 'RUCKING' },
    ],
  },
  {
    title: 'Mind',
    entries: [
      { href: '/habits', label: 'Tiny Wins', hint: 'Habits and streaks', icon: '✅', module: 'HABITS' },
      { href: '/check-in', label: 'Daily check-in', hint: 'How the day actually went', icon: '📝', module: 'DAILY_CHECKIN' },
    ],
  },
];

export default async function LogPage() {
  const ctx = await getParticipantContext();
  const membership = await getActiveChallenge(ctx.user.id);
  const progress = membership ? challengeProgress(membership.challenge, ctx.timezone) : null;

  // Vitals is a doorway to five separate modules, so it is only worth showing
  // when at least one of them is switched on.
  const anyVitals = (
    ['BLOOD_PRESSURE', 'RESTING_HEART_RATE', 'SLEEP', 'BLOOD_GLUCOSE', 'KETONES', 'MEASUREMENTS'] as const
  ).some((m) => ctx.modules.has(m));

  const groups = GROUPS.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => {
      if (entry.href === '/vitals') return anyVitals;
      return !entry.module || ctx.modules.has(entry.module);
    }),
  })).filter((group) => group.entries.length > 0);

  return (
    <div className="animate-fade-up pb-4">
      <header className="pb-4 pt-7 safe-top">
        <h1 className="text-2xl font-extrabold tracking-tight text-cream">Log</h1>
        <p className="mt-1 text-sm text-slate">
          {progress?.hasStarted && !progress.hasEnded
            ? `Day ${progress.dayNumber} of ${progress.totalDays} — everything you can record.`
            : 'Everything you can record, in one place.'}
        </p>
      </header>

      {groups.map((group) => (
        <section key={group.title}>
          <SectionHeader title={group.title} />
          <div className="grid gap-2 sm:grid-cols-2">
            {group.entries.map((entry) => (
              <Link
                key={entry.href}
                href={entry.href}
                className="ff-card ff-pressable flex items-center gap-3"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-base">
                  {entry.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-cream">{entry.label}</span>
                  <span className="block truncate text-[11px] text-slate">{entry.hint}</span>
                </span>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0 text-slate">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <p className="mt-8 px-1 text-[11px] leading-relaxed text-slate">
        Only tracking what you care about?{' '}
        <Link href="/settings/tracking" className="font-semibold text-lime">
          Turn modules on or off
        </Link>{' '}
        — anything switched off disappears from here and from your dashboard.
      </p>
    </div>
  );
}
