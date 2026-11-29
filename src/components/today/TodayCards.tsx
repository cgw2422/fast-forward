'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useState } from 'react';
import { ProgressBar } from '@/components/ui/ProgressRing';
import { FastClock } from '@/components/LiveClock';
import { formatVolume, formatWeight, formatDistance, weightLabel, kgToDisplay } from '@/lib/units';
import type { VolumeUnit, WeightUnit, DistanceUnit } from '@/lib/units';
import { POP_COPY, MOVE_COPY } from '@/lib/copy';
import { useToast } from '@/components/ui/Toast';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';

type Snapshot = {
  fast: { id: string; startIso: string; targetHours: number | null; presetLabel: string | null } | null;
  pact: {
    id: string;
    name: string;
    goblinStyle: string;
    mood: 'smug' | 'angry' | 'defeated';
    currentStreak: number;
    recordedToday: boolean;
    savedLabel: string | null;
  } | null;
  water: { totalMl: number; goalMl: number; progress: number; lastAt: Date | string | null };
  walk: {
    minutes: number;
    goalMinutes: number;
    tinyMinutes: number;
    meters: number;
    steps: number;
    stepGoal: number;
    progress: number;
  };
  weight: { current: number | null; trend: number | null; change: number | null; compareDays: number };
  electrolyteCount: number;
  habits: { id: string; name: string; identityStatement: string | null; status: string | null }[];
  votesCast: number;
  votesTotal: number;
  hasCheckIn: boolean;
  unreadMessages: number;
  pinnedMessage: { id: string; body: string; sender: string } | null;
  photoReminderDue: boolean;
  hasPhotos: boolean;
  ruck: { packWeightKg: number; distanceMeters: number | null; durationMinutes: number } | null;
  packCurrentKg: number | null;
  lostKg: number | null;
  percentOfLoss: number | null;
  calories: { total: number; goal: number; entries: number; protein: number | null; proteinGoal: number | null };
  challenge: { name: string; day: number; totalDays: number; daysRemaining: number } | null;
  vitals: {
    bloodPressure: { systolic: number; diastolic: number; when: string } | null;
    sleepMinutes: number | null;
    glucose: number | null;
    ketones: number | null;
  };
};

type Prefs = { volumeUnit: VolumeUnit; weightUnit: WeightUnit; distanceUnit: DistanceUnit; use24Hour: boolean };

type Modules = {
  fasting: boolean;
  water: boolean;
  walking: boolean;
  steps: boolean;
  weight: boolean;
  popPact: boolean;
  habits: boolean;
  checkIn: boolean;
  electrolytes: boolean;
  calories: boolean;
  rucking: boolean;
  vitals: boolean;
};

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0 text-slate">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function StatCard({
  href,
  label,
  accent,
  icon,
  children,
  progress,
  progressColor,
}: {
  href: string;
  label: string;
  accent: string;
  icon: string;
  children: React.ReactNode;
  progress?: number;
  progressColor?: string;
}) {
  return (
    <Link href={href} className="ff-card ff-pressable block">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="ff-label" style={{ color: accent }}>
            {label}
          </div>
          {children}
        </div>
        <Chevron />
      </div>
      {progress !== undefined ? (
        <ProgressBar value={progress} color={progressColor ?? accent} className="mt-3" />
      ) : null}
    </Link>
  );
}

export function TodayCards({
  snapshot,
  prefs,
  modules,
  lastWaterLabel,
  layout,
}: {
  snapshot: Snapshot;
  prefs: Prefs;
  modules: Modules;
  lastWaterLabel: string | null;
  /** Card keys in the person's chosen order; hidden cards are already removed. */
  layout: string[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busyHabit, setBusyHabit] = useState<string | null>(null);

  const fastTargetProgress =
    snapshot.fast && snapshot.fast.targetHours
      ? (Date.now() - new Date(snapshot.fast.startIso).getTime()) / (snapshot.fast.targetHours * 3_600_000)
      : 0;

  async function toggleHabit(habitId: string, current: string | null) {
    setBusyHabit(habitId);
    const next = current === 'DONE' ? null : 'DONE';
    const response = await fetch('/api/habits/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ habitId, status: next }),
    });
    setBusyHabit(null);
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data.achievement) toast(`🏆 ${data.achievement}`);
      else if (next) toast('Vote cast. ⏩');
      router.refresh();
    } else {
      toast('Could not save that', 'error');
    }
  }

  const cards: Record<string, React.ReactNode> = {};

  cards.challenge = (
    <>
      {snapshot.challenge ? (
        <Link href="/challenges" className="ff-card ff-pressable block">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="ff-label text-lime">{snapshot.challenge.name}</div>
              <div className="ff-metric">
                Day {snapshot.challenge.day}
                <span className="text-base font-bold text-slate"> of {snapshot.challenge.totalDays}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate">
                {snapshot.challenge.daysRemaining === 0
                  ? 'Last day — finish it out.'
                  : `${snapshot.challenge.daysRemaining} day${snapshot.challenge.daysRemaining === 1 ? '' : 's'} to go`}
              </p>
            </div>
            <Chevron />
          </div>
          <ProgressBar
            value={snapshot.challenge.day / snapshot.challenge.totalDays}
            color="#C7F43D"
            className="mt-3"
          />
        </Link>
      ) : null}
    </>
  );

  cards.calories = (
    <>
      {modules.calories ? (
        <StatCard
          href="/food"
          label="Food"
          accent="#C7F43D"
          icon="🍽"
          progress={snapshot.calories.goal > 0 ? snapshot.calories.total / snapshot.calories.goal : 0}
          progressColor="#C7F43D"
        >
          <div className="ff-metric">
            {Math.round(snapshot.calories.total)}
            <span className="text-base font-bold text-slate"> / {snapshot.calories.goal} cal</span>
          </div>
          <p className="mt-0.5 text-xs text-slate">
            {snapshot.calories.entries === 0
              ? 'Nothing logged yet today'
              : snapshot.calories.total > snapshot.calories.goal
                ? `${Math.round(snapshot.calories.total - snapshot.calories.goal)} over target · ${snapshot.calories.entries} item${snapshot.calories.entries === 1 ? '' : 's'}`
                : `${Math.round(snapshot.calories.goal - snapshot.calories.total)} left today · ${snapshot.calories.entries} item${snapshot.calories.entries === 1 ? '' : 's'}`}
            {snapshot.calories.protein !== null && snapshot.calories.proteinGoal
              ? ` · ${Math.round(snapshot.calories.protein)}g of ${snapshot.calories.proteinGoal}g protein`
              : ''}
          </p>
        </StatCard>
      ) : null}
    </>
  );

  cards.vitals = (
    <>
      {modules.vitals &&
      (snapshot.vitals.bloodPressure ||
        snapshot.vitals.sleepMinutes !== null ||
        snapshot.vitals.glucose !== null ||
        snapshot.vitals.ketones !== null) ? (
        <Link href="/vitals" className="ff-card ff-pressable block">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">🩺</span>
            <div className="min-w-0 flex-1">
              <div className="ff-label">Vitals</div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm font-bold text-cream">
                {snapshot.vitals.bloodPressure ? (
                  <span>
                    {snapshot.vitals.bloodPressure.systolic}/{snapshot.vitals.bloodPressure.diastolic}
                    <span className="ml-1 text-[11px] font-semibold text-slate">mmHg</span>
                  </span>
                ) : null}
                {snapshot.vitals.sleepMinutes !== null ? (
                  <span>
                    {Math.floor(snapshot.vitals.sleepMinutes / 60)}h {snapshot.vitals.sleepMinutes % 60}m
                    <span className="ml-1 text-[11px] font-semibold text-slate">sleep</span>
                  </span>
                ) : null}
                {snapshot.vitals.glucose !== null ? (
                  <span>
                    {snapshot.vitals.glucose}
                    <span className="ml-1 text-[11px] font-semibold text-slate">mg/dL</span>
                  </span>
                ) : null}
                {snapshot.vitals.ketones !== null ? (
                  <span>
                    {snapshot.vitals.ketones}
                    <span className="ml-1 text-[11px] font-semibold text-slate">mmol</span>
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-[11px] text-slate">Latest readings · informational only</p>
            </div>
            <Chevron />
          </div>
        </Link>
      ) : null}
    </>
  );

  cards.fasting = (
    <>
      {modules.fasting ? (
        snapshot.fast ? (
          <Link href="/fast" className="ff-card ff-pressable block">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">🏃</span>
              <div className="min-w-0 flex-1">
                <div className="ff-label text-lime">The Fast Lane</div>
                <FastClock startIso={snapshot.fast.startIso} className="ff-metric" />
                {snapshot.fast.targetHours ? (
                  <p className="mt-0.5 text-xs text-slate">
                    {Math.round(Math.min(1, fastTargetProgress) * 100)}% of {snapshot.fast.targetHours}h target
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate">No target — tracking only</p>
                )}
              </div>
              <Chevron />
            </div>
            {snapshot.fast.targetHours ? (
              <ProgressBar value={fastTargetProgress} color="#FF655D" className="mt-3" />
            ) : null}
          </Link>
        ) : (
          <StatCard href="/fast" label="The Fast Lane" accent="#C7F43D" icon="🏃">
            <div className="ff-metric text-cream/70">Not fasting</div>
            <p className="mt-0.5 text-xs text-slate">Tap to start a fast</p>
          </StatCard>
        )
      ) : null}
    </>
  );

  cards.popPact = (
    <>
      {modules.popPact && snapshot.pact ? (
        <Link href={`/pacts/${snapshot.pact.id}`} className="ff-card ff-pressable block">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="ff-label text-coral">{snapshot.pact.name}</div>
              <div className="ff-metric">
                {snapshot.pact.currentStreak} day{snapshot.pact.currentStreak === 1 ? '' : 's'}
              </div>
              <p className="mt-0.5 text-xs text-slate">
                {snapshot.pact.recordedToday
                  ? snapshot.pact.savedLabel ?? 'Today is recorded.'
                  : 'Tap to record today.'}
              </p>
            </div>
            <Goblin size={54} mood={snapshot.pact.mood} style={snapshot.pact.goblinStyle as GoblinStyle} />
          </div>
        </Link>
      ) : modules.popPact ? (
        <Link href="/pacts/new" className="ff-card ff-pressable flex items-center gap-3">
          <Goblin size={44} mood="smug" />
          <div className="min-w-0 flex-1">
            <div className="ff-label text-coral">My Pacts</div>
            <div className="text-sm font-bold text-cream">Choose a goblin to beat</div>
            <p className="mt-0.5 text-[11px] text-slate">Soda, energy drinks, scrolling — your call.</p>
          </div>
          <Chevron />
        </Link>
      ) : null}
    </>
  );

  cards.water = (
    <>
      {modules.water ? (
        <StatCard
          href="/hydration"
          label="Hydration Station"
          accent="#4D8DFF"
          icon="💧"
          progress={snapshot.water.progress}
        >
          <div className="ff-metric">
            {formatVolume(snapshot.water.totalMl, prefs.volumeUnit, false)}
            <span className="text-base font-bold text-slate">
              {' '}
              / {formatVolume(snapshot.water.goalMl, prefs.volumeUnit)}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate">
            {lastWaterLabel ? `Last water ${lastWaterLabel}` : 'Nothing logged yet today'}
          </p>
        </StatCard>
      ) : null}
    </>
  );

  cards.walking = (
    <>
      {modules.walking ? (
        <StatCard
          href="/move"
          label="Walk This Weigh"
          accent="#3DDC97"
          icon="🚶"
          progress={snapshot.walk.progress}
        >
          <div className="ff-metric">
            {snapshot.walk.minutes}
            <span className="text-base font-bold text-slate"> / {snapshot.walk.goalMinutes} min</span>
          </div>
          <p className="mt-0.5 text-xs text-slate">
            {snapshot.walk.meters > 0 ? `${formatDistance(snapshot.walk.meters, prefs.distanceUnit)} · ` : ''}
            {modules.steps && snapshot.walk.steps > 0
              ? `${snapshot.walk.steps.toLocaleString()} steps`
              : snapshot.walk.minutes === 0
                ? MOVE_COPY.motto
                : 'Keep it moving'}
          </p>
        </StatCard>
      ) : null}
    </>
  );

  cards.weight = (
    <>
      {modules.weight ? (
        <StatCard href="/weight" label="Weight" accent="#C7F43D" icon="⚖️">
          {snapshot.weight.current !== null ? (
            <>
              <div className="ff-metric">{formatWeight(snapshot.weight.current, prefs.weightUnit)}</div>
              <p className="mt-0.5 text-xs text-slate">
                {snapshot.weight.trend !== null
                  ? `Trend ${formatWeight(snapshot.weight.trend, prefs.weightUnit)}`
                  : ''}
                {snapshot.weight.change !== null ? (
                  <span className={snapshot.weight.change <= 0 ? 'text-mint' : 'text-slate'}>
                    {' · '}
                    {snapshot.weight.change > 0 ? '+' : ''}
                    {(
                      snapshot.weight.change * (prefs.weightUnit === 'LB' ? 2.2046226218 : 1)
                    ).toFixed(1)}{' '}
                    {weightLabel(prefs.weightUnit)} / {snapshot.weight.compareDays}d
                  </span>
                ) : null}
              </p>
            </>
          ) : (
            <>
              <div className="ff-metric text-cream/70">—</div>
              <p className="mt-0.5 text-xs text-slate">Log your first weigh-in</p>
            </>
          )}
        </StatCard>
      ) : null}
    </>
  );

  cards.habits = (
    <>
      {modules.habits && snapshot.habits.length > 0 ? (
        <div className="ff-card">
          <div className="mb-3 flex items-center justify-between">
            <div className="ff-label text-lime">Today&apos;s Votes</div>
            <span className="text-xs font-bold text-slate">
              {snapshot.votesCast} of {snapshot.votesTotal}
            </span>
          </div>
          <ul className="space-y-1">
            {snapshot.habits.map((habit) => {
              const done = habit.status === 'DONE' || habit.status === 'TINY';
              return (
                <li key={habit.id}>
                  <button
                    onClick={() => toggleHabit(habit.id, habit.status)}
                    disabled={busyHabit === habit.id}
                    className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition active:scale-[0.99] disabled:opacity-60"
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 transition ${
                        done ? 'border-mint bg-mint text-midnight' : 'border-white/15 text-transparent'
                      }`}
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold ${done ? 'text-cream' : 'text-cream/85'}`}>
                        {habit.name}
                        {habit.status === 'TINY' ? <span className="ml-2 text-[10px] font-bold text-lime">TINY WIN</span> : null}
                      </span>
                      {habit.identityStatement ? (
                        <span className="block truncate text-[11px] text-slate">{habit.identityStatement}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate">
            {snapshot.votesCast} of {snapshot.votesTotal} votes cast today.
          </p>
        </div>
      ) : null}
    </>
  );

  cards.ruck = (
    <>
      {modules.rucking ? (
        <Link href="/ruck" className="ff-card ff-pressable block">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">🎒</span>
            <div className="min-w-0 flex-1">
              <div className="ff-label text-lime">Pack It Forward</div>
              <div className="ff-metric">
                {snapshot.packCurrentKg !== null
                  ? `${Math.round(kgToDisplay(snapshot.packCurrentKg, prefs.weightUnit))} ${weightLabel(prefs.weightUnit)}`
                  : '—'}
                <span className="text-base font-bold text-slate"> pack</span>
              </div>
              {snapshot.ruck ? (
                <p className="mt-0.5 text-xs text-slate">
                  Last ruck{' '}
                  {snapshot.ruck.distanceMeters
                    ? `${formatDistance(snapshot.ruck.distanceMeters, prefs.distanceUnit)} · `
                    : ''}
                  {snapshot.ruck.durationMinutes} min
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-slate">Tap to log a ruck</p>
              )}
            </div>
            <Chevron />
          </div>
          {snapshot.percentOfLoss !== null && snapshot.lostKg && snapshot.lostKg > 0 ? (
            <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-cream/80">
              <span className="font-bold text-lime">{snapshot.percentOfLoss}%</span> of the{' '}
              {formatWeight(snapshot.lostKg, prefs.weightUnit)} you&apos;ve lost is weight you now choose to carry.
            </p>
          ) : null}
        </Link>
      ) : null}
    </>
  );

  cards.messages = (
    <>
      {snapshot.pinnedMessage ? (
        <Link href="/family-messages" className="ff-card ff-pressable block border-lime/25 bg-lime/[0.04]">
          <div className="ff-label mb-2 text-lime">📌 From {snapshot.pinnedMessage.sender}</div>
          <p className="text-[15px] font-semibold leading-relaxed text-cream">
            &ldquo;{snapshot.pinnedMessage.body}&rdquo;
          </p>
        </Link>
      ) : null}

      {snapshot.unreadMessages > 0 ? (
        <Link href="/family-messages" className="ff-card ff-pressable flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">💚</span>
          <div className="min-w-0 flex-1">
            <div className="ff-label">Family Messages</div>
            <div className="text-lg font-extrabold text-cream">
              {snapshot.unreadMessages} new cheer{snapshot.unreadMessages === 1 ? '' : 's'}
            </div>
          </div>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-lime" />
          <Chevron />
        </Link>
      ) : null}
    </>
  );

  cards.photos = (
    <>
      {!snapshot.hasPhotos || snapshot.photoReminderDue ? (
        <Link href="/forward-focus" className="ff-card ff-pressable flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-midnight text-lg">📸</span>
          <div className="min-w-0 flex-1">
            <div className="ff-label">Forward Focus</div>
            <div className="text-sm font-bold text-cream">
              {snapshot.hasPhotos ? 'Time for a new progress photo' : 'Take the picture now.'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate">
              {snapshot.hasPhotos
                ? "It's been over a month since the last one."
                : 'Someday you may be glad you have it.'}
            </p>
          </div>
          <Chevron />
        </Link>
      ) : null}
    </>
  );

  cards.quickLinks = (
    <>
      <div className="grid grid-cols-2 gap-3 pt-1">
        {modules.electrolytes ? (
          <Link href="/electrolytes" className="ff-card ff-pressable flex items-center gap-2 py-3">
            <span className="text-lg">⚡</span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-cream">Electrolytes</div>
              <div className="text-[11px] text-slate">
                {snapshot.electrolyteCount > 0 ? `${snapshot.electrolyteCount} logged` : 'Not logged'}
              </div>
            </div>
          </Link>
        ) : null}
        {modules.checkIn ? (
          <Link href="/check-in" className="ff-card ff-pressable flex items-center gap-2 py-3">
            <span className="text-lg">📝</span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-cream">Check-In</div>
              <div className="text-[11px] text-slate">{snapshot.hasCheckIn ? 'Done' : 'How was today?'}</div>
            </div>
          </Link>
        ) : null}
        <Link href="/timeline" className="ff-card ff-pressable col-span-2 flex items-center justify-between py-3">
          <span className="flex items-center gap-2">
            <span className="text-lg">📋</span>
            <span className="text-sm font-bold text-cream">Today&apos;s Timeline</span>
          </span>
          <Chevron />
        </Link>
      </div>
    </>
  );

  return (
    <div className="space-y-3">
      {layout.map((key) => (
        <Fragment key={key}>{cards[key] ?? null}</Fragment>
      ))}
    </div>
  );
}
