'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useState, type ReactNode } from 'react';
import { StatRing } from '@/components/charts';
import { FastClock } from '@/components/LiveClock';
import { formatVolume, formatWeight, formatDistance, weightLabel, kgToDisplay } from '@/lib/units';
import type { VolumeUnit, WeightUnit, DistanceUnit } from '@/lib/units';
import { MOVE_COPY } from '@/lib/copy';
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
    longestStreak: number;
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

export type WaterPresetChip = { id: string; label: string; volumeMl: number };

/* --------------------------------------------------------------- pieces */

/** A compact dashboard tile. Half a phone screen wide, never taller than it
 *  needs to be. */
function Tile({
  href,
  label,
  accent,
  children,
  footer,
  wide = false,
  className = '',
}: {
  href?: string;
  label: string;
  accent?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const span = wide ? 'col-span-2 lg:col-span-3' : '';
  const body = (
    <>
      <div className="ff-label mb-1.5 truncate" style={accent ? { color: accent } : undefined}>
        {label}
      </div>
      {children}
    </>
  );

  // Quick-action buttons can't live inside a Link, so the footer sits outside.
  return (
    <section className={`ff-card flex flex-col !p-3.5 ${span} ${className}`}>
      {href ? (
        <Link href={href} className="ff-pressable block flex-1">
          {body}
        </Link>
      ) : (
        <div className="flex-1">{body}</div>
      )}
      {footer ? <div className="mt-2.5 flex gap-1.5">{footer}</div> : null}
    </section>
  );
}

/** A small pill button used for one-tap logging. */
function Quick({
  onClick,
  href,
  children,
  busy,
  tone = 'default',
}: {
  onClick?: () => void;
  href?: string;
  children: ReactNode;
  busy?: boolean;
  tone?: 'default' | 'primary';
}) {
  const classes = `flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition active:scale-[0.97] disabled:opacity-50 ${
    tone === 'primary'
      ? 'border-lime bg-lime text-midnight'
      : 'border-hairline/[0.12] bg-midnight text-cream hover:border-hairline/25'
  }`;
  if (href) {
    return (
      <Link href={href} className={`${classes} text-center`}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={busy} className={classes}>
      {children}
    </button>
  );
}

function Metric({ value, suffix }: { value: ReactNode; suffix?: ReactNode }) {
  return (
    <div className="text-[22px] font-extrabold leading-none tabular-nums text-cream">
      {value}
      {suffix ? <span className="ml-1 text-[11px] font-bold text-slate">{suffix}</span> : null}
    </div>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-[11px] leading-snug text-slate">{children}</p>;
}

/* ----------------------------------------------------------------- grid */

export function TodayCards({
  snapshot,
  prefs,
  modules,
  lastWaterLabel,
  layout,
  waterPresets,
}: {
  snapshot: Snapshot;
  prefs: Prefs;
  modules: Modules;
  lastWaterLabel: string | null;
  /** Card keys in the person's chosen order; hidden cards are already removed. */
  layout: string[];
  waterPresets: WaterPresetChip[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [justLogged, setJustLogged] = useState<string | null>(null);

  /** Every quick action goes through here so the feedback is consistent. */
  async function quick(key: string, url: string, body: unknown, success: string) {
    setBusy(key);
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(null);
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      // A milestone earns its own shout; otherwise the plain confirmation.
      const milestone = Array.isArray(data.milestones) ? data.milestones[0] : null;
      if (milestone?.label) toast(`🏆 ${milestone.label}`);
      else if (data.achievement) toast(`🏆 ${data.achievement}`);
      else toast(success);
      setJustLogged(key);
      setTimeout(() => setJustLogged((current) => (current === key ? null : current)), 900);
      router.refresh();
    } else {
      toast('Could not save that', 'error');
    }
  }

  async function toggleHabit(habitId: string, current: string | null) {
    setBusy(habitId);
    const next = current === 'DONE' ? null : 'DONE';
    const response = await fetch('/api/habits/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ habitId, status: next }),
    });
    setBusy(null);
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data.achievement) toast(`🏆 ${data.achievement}`);
      else if (next) toast('Vote cast. ⏩');
      router.refresh();
    } else {
      toast('Could not save that', 'error');
    }
  }

  const fastTargetProgress =
    snapshot.fast && snapshot.fast.targetHours
      ? (Date.now() - new Date(snapshot.fast.startIso).getTime()) / (snapshot.fast.targetHours * 3_600_000)
      : 0;

  const pulse = (key: string) => (justLogged === key ? 'animate-nudge' : '');

  const cards: Record<string, ReactNode> = {};

  /* ------------------------------------------------------------ challenge */
  cards.challenge = snapshot.challenge ? (
    <Tile href="/challenges" label={snapshot.challenge.name} accent="rgb(var(--c-lime))" wide>
      <div className="flex items-end justify-between gap-3">
        <Metric value={`Day ${snapshot.challenge.day}`} suffix={`of ${snapshot.challenge.totalDays}`} />
        <span className="text-[11px] font-bold text-slate">
          {snapshot.challenge.daysRemaining === 0
            ? 'Last day'
            : `${snapshot.challenge.daysRemaining} to go`}
        </span>
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
        <div
          className="h-full rounded-full bg-lime transition-[width] duration-700"
          style={{ width: `${(snapshot.challenge.day / snapshot.challenge.totalDays) * 100}%` }}
        />
      </div>
    </Tile>
  ) : null;

  /* ----------------------------------------------------------------- food */
  cards.calories = modules.calories ? (
    <Tile
      href="/food"
      label="Food"
      accent="rgb(var(--c-lime))"
      className={pulse('food')}
      footer={
        <Quick href="/food" tone="primary">
          + Log food
        </Quick>
      }
    >
      <div className="flex items-center gap-3">
        <StatRing
          value={snapshot.calories.goal > 0 ? snapshot.calories.total / snapshot.calories.goal : 0}
          label=""
          primary={Math.round(snapshot.calories.total).toLocaleString()}
          secondary={`of ${snapshot.calories.goal.toLocaleString()}`}
          category="calories"
          size={78}
          stroke={7}
          over={snapshot.calories.total > snapshot.calories.goal * 1.05}
        />
        <div className="min-w-0 flex-1">
          {snapshot.calories.protein !== null && snapshot.calories.proteinGoal ? (
            <>
              <div className="text-[11px] font-bold text-slate">Protein</div>
              <div className="text-sm font-extrabold tabular-nums text-cream">
                {Math.round(snapshot.calories.protein)}
                <span className="text-[11px] font-bold text-slate">
                  /{snapshot.calories.proteinGoal}g
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
                <div
                  className="h-full rounded-full bg-mint transition-[width] duration-500"
                  style={{
                    width: `${Math.min(100, (snapshot.calories.protein / snapshot.calories.proteinGoal) * 100)}%`,
                  }}
                />
              </div>
            </>
          ) : null}
          <Caption>
            {snapshot.calories.entries === 0
              ? 'Nothing logged yet'
              : `${snapshot.calories.entries} item${snapshot.calories.entries === 1 ? '' : 's'}`}
          </Caption>
        </div>
      </div>
    </Tile>
  ) : null;

  /* ------------------------------------------------------------ hydration */
  cards.water = modules.water ? (
    <Tile
      href="/hydration"
      label="Hydration"
      accent="rgb(var(--c-electric))"
      className={pulse('water')}
      footer={
        <>
          {waterPresets.slice(0, 2).map((preset) => (
            <Quick
              key={preset.id}
              busy={busy === `water-${preset.id}`}
              onClick={() =>
                quick(
                  `water-${preset.id}`,
                  '/api/water',
                  { presetId: preset.id },
                  `${preset.label} logged 💧`
                )
              }
            >
              + {preset.label}
            </Quick>
          ))}
          {waterPresets.length === 0 ? <Quick href="/hydration">+ Add water</Quick> : null}
        </>
      }
    >
      <div className="flex items-center gap-3">
        <StatRing
          value={snapshot.water.progress}
          label=""
          primary={formatVolume(snapshot.water.totalMl, prefs.volumeUnit, false)}
          secondary={`of ${formatVolume(snapshot.water.goalMl, prefs.volumeUnit)}`}
          category="water"
          size={78}
          stroke={7}
        />
        <div className="min-w-0 flex-1">
          <Caption>{lastWaterLabel ? `Last at ${lastWaterLabel}` : 'Nothing yet today'}</Caption>
        </div>
      </div>
    </Tile>
  ) : null;

  /* -------------------------------------------------------------- walking */
  cards.walking = modules.walking ? (
    <Tile
      href="/move"
      label="Movement"
      accent="rgb(var(--c-mint))"
      className={pulse('walk')}
      footer={
        <>
          {[10, 20].map((minutes) => (
            <Quick
              key={minutes}
              busy={busy === `walk-${minutes}`}
              onClick={() => quick(`walk-${minutes}`, '/api/walk', { minutes }, `${minutes} min logged 🚶`)}
            >
              + {minutes}m
            </Quick>
          ))}
        </>
      }
    >
      <div className="flex items-center gap-3">
        <StatRing
          value={snapshot.walk.progress}
          label=""
          primary={String(snapshot.walk.minutes)}
          secondary={`of ${snapshot.walk.goalMinutes}m`}
          category="activity"
          size={78}
          stroke={7}
        />
        <div className="min-w-0 flex-1">
          <Caption>
            {snapshot.walk.meters > 0
              ? formatDistance(snapshot.walk.meters, prefs.distanceUnit)
              : null}
            {modules.steps && snapshot.walk.steps > 0 ? (
              <>
                {snapshot.walk.meters > 0 ? ' · ' : ''}
                {snapshot.walk.steps.toLocaleString()} steps
              </>
            ) : null}
            {snapshot.walk.meters === 0 && snapshot.walk.steps === 0 ? MOVE_COPY.motto : null}
          </Caption>
        </div>
      </div>
    </Tile>
  ) : null;

  /* --------------------------------------------------------------- fasting */
  cards.fasting = modules.fasting ? (
    <Tile
      href="/fast"
      label="The Fast Lane"
      accent="rgb(var(--c-coral))"
      footer={<Quick href="/fast">{snapshot.fast ? 'End fast' : 'Start a fast'}</Quick>}
    >
      {snapshot.fast ? (
        <>
          <FastClock startIso={snapshot.fast.startIso} className="text-[22px] font-extrabold leading-none tabular-nums text-cream" />
          <Caption>
            {snapshot.fast.targetHours
              ? `${Math.round(Math.min(1, fastTargetProgress) * 100)}% of ${snapshot.fast.targetHours}h`
              : 'No target — tracking only'}
          </Caption>
          {snapshot.fast.targetHours ? (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
              <div
                className="h-full rounded-full bg-coral transition-[width] duration-700"
                style={{ width: `${Math.min(100, fastTargetProgress * 100)}%` }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <>
          <Metric value="Not fasting" />
          <Caption>Tap to start one</Caption>
        </>
      )}
    </Tile>
  ) : null;

  /* ---------------------------------------------------------------- weight */
  cards.weight = modules.weight ? (
    <Tile
      href="/weight"
      label="Weight"
      accent="rgb(var(--c-cream))"
      footer={<Quick href="/weight">+ Weigh in</Quick>}
    >
      {snapshot.weight.current !== null ? (
        <>
          <Metric
            value={formatWeight(snapshot.weight.current, prefs.weightUnit, false)}
            suffix={weightLabel(prefs.weightUnit)}
          />
          <Caption>
            {snapshot.weight.trend !== null
              ? `Trend ${formatWeight(snapshot.weight.trend, prefs.weightUnit)}`
              : 'Building a trend'}
            {snapshot.weight.change !== null ? (
              <span className={snapshot.weight.change <= 0 ? 'text-mint' : undefined}>
                {' · '}
                {snapshot.weight.change > 0 ? '+' : '−'}
                {Math.abs(kgToDisplay(snapshot.weight.change, prefs.weightUnit)).toFixed(1)}/
                {snapshot.weight.compareDays}d
              </span>
            ) : null}
          </Caption>
        </>
      ) : (
        <>
          <Metric value="—" />
          <Caption>Log your first weigh-in</Caption>
        </>
      )}
    </Tile>
  ) : null;

  /* ------------------------------------------------------------------ pact */
  cards.popPact = modules.popPact ? (
    snapshot.pact ? (
      <Tile
        href={`/pacts/${snapshot.pact.id}`}
        label={snapshot.pact.name}
        accent="rgb(var(--c-coral))"
        className={pulse('pact')}
        footer={
          snapshot.pact.recordedToday ? (
            <div className="flex-1 rounded-lg border border-mint/25 bg-mint/[0.07] px-2 py-1.5 text-center text-[11px] font-bold text-mint">
              ✓ Today recorded
            </div>
          ) : (
            <Quick
              tone="primary"
              busy={busy === 'pact'}
              onClick={() =>
                quick(
                  'pact',
                  '/api/pacts',
                  { action: 'record_day', id: snapshot.pact?.id, itemsConsumed: 0 },
                  'Day recorded. ⏩'
                )
              }
            >
              Record today
            </Quick>
          )
        }
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Metric
              value={snapshot.pact.currentStreak}
              suffix={snapshot.pact.currentStreak === 1 ? 'day' : 'days'}
            />
            <Caption>
              {snapshot.pact.longestStreak > snapshot.pact.currentStreak
                ? `Best ${snapshot.pact.longestStreak}`
                : 'Your best run yet'}
              {snapshot.pact.savedLabel ? ` · ${snapshot.pact.savedLabel}` : ''}
            </Caption>
          </div>
          <Goblin size={44} mood={snapshot.pact.mood} style={snapshot.pact.goblinStyle as GoblinStyle} />
        </div>
      </Tile>
    ) : (
      <Tile
        href="/pacts/new"
        label="My Pacts"
        accent="rgb(var(--c-coral))"
        footer={<Quick href="/pacts/new">Create a pact</Quick>}
      >
        <div className="flex items-center gap-2">
          <Goblin size={40} mood="smug" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-cream">Pick a goblin</div>
            <Caption>Soda, scrolling — your call.</Caption>
          </div>
        </div>
      </Tile>
    )
  ) : null;

  /* ---------------------------------------------------------------- vitals */
  const hasVitals =
    snapshot.vitals.bloodPressure ||
    snapshot.vitals.sleepMinutes !== null ||
    snapshot.vitals.glucose !== null ||
    snapshot.vitals.ketones !== null;

  cards.vitals = modules.vitals ? (
    <Tile href="/vitals" label="Vitals" footer={<Quick href="/vitals">+ Add reading</Quick>}>
      {hasVitals ? (
        <>
          <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-sm font-extrabold tabular-nums text-cream">
            {snapshot.vitals.bloodPressure ? (
              <span>
                {snapshot.vitals.bloodPressure.systolic}/{snapshot.vitals.bloodPressure.diastolic}
                <span className="ml-0.5 text-[10px] font-bold text-slate">mmHg</span>
              </span>
            ) : null}
            {snapshot.vitals.sleepMinutes !== null ? (
              <span>
                {Math.floor(snapshot.vitals.sleepMinutes / 60)}h {snapshot.vitals.sleepMinutes % 60}m
                <span className="ml-0.5 text-[10px] font-bold text-slate">sleep</span>
              </span>
            ) : null}
            {snapshot.vitals.glucose !== null ? (
              <span>
                {snapshot.vitals.glucose}
                <span className="ml-0.5 text-[10px] font-bold text-slate">mg/dL</span>
              </span>
            ) : null}
            {snapshot.vitals.ketones !== null ? (
              <span>
                {snapshot.vitals.ketones}
                <span className="ml-0.5 text-[10px] font-bold text-slate">mmol</span>
              </span>
            ) : null}
          </div>
          <Caption>Latest readings · informational only</Caption>
        </>
      ) : (
        <>
          <Metric value="—" />
          <Caption>Nothing recorded lately</Caption>
        </>
      )}
    </Tile>
  ) : null;

  /* ------------------------------------------------------------------ ruck */
  cards.ruck = modules.rucking ? (
    <Tile
      href="/ruck"
      label="Pack It Forward"
      accent="rgb(var(--c-lime))"
      footer={<Quick href="/ruck">+ Log a ruck</Quick>}
    >
      <Metric
        value={
          snapshot.packCurrentKg !== null
            ? Math.round(kgToDisplay(snapshot.packCurrentKg, prefs.weightUnit))
            : '—'
        }
        suffix={`${weightLabel(prefs.weightUnit)} pack`}
      />
      <Caption>
        {snapshot.ruck
          ? `Last ${snapshot.ruck.distanceMeters ? `${formatDistance(snapshot.ruck.distanceMeters, prefs.distanceUnit)} · ` : ''}${snapshot.ruck.durationMinutes} min`
          : 'Tap to log a ruck'}
      </Caption>
      {snapshot.percentOfLoss !== null && snapshot.lostKg && snapshot.lostKg > 0 ? (
        <p className="mt-2 text-[10px] leading-snug text-cream/70">
          <span className="font-bold text-lime">{snapshot.percentOfLoss}%</span> of what you have
          lost is weight you now choose to carry.
        </p>
      ) : null}
    </Tile>
  ) : null;

  /* ----------------------------------------------------------- electrolytes */
  cards.electrolytes = modules.electrolytes ? (
    <Tile
      href="/electrolytes"
      label="Electrolytes"
      accent="#E0B33C"
      className={pulse('electrolytes')}
      footer={
        <Quick
          busy={busy === 'electrolytes'}
          onClick={() =>
            quick(
              'electrolytes',
              '/api/electrolytes',
              { name: 'Electrolytes', servings: 1 },
              'Serving logged ⚡'
            )
          }
        >
          + 1 serving
        </Quick>
      }
    >
      <Metric
        value={snapshot.electrolyteCount}
        suffix={snapshot.electrolyteCount === 1 ? 'serving' : 'servings'}
      />
      <Caption>{snapshot.electrolyteCount > 0 ? 'Logged today' : 'Nothing yet today'}</Caption>
    </Tile>
  ) : null;

  /* --------------------------------------------------------------- check-in */
  cards.checkIn = modules.checkIn ? (
    <Tile
      href="/check-in"
      label="Check-in"
      footer={<Quick href="/check-in">{snapshot.hasCheckIn ? 'Review' : 'Write it down'}</Quick>}
    >
      <Metric value={snapshot.hasCheckIn ? 'Done' : 'Open'} />
      <Caption>{snapshot.hasCheckIn ? 'Today is written down' : 'How did today go?'}</Caption>
    </Tile>
  ) : null;

  /* ----------------------------------------------------------------- votes */
  cards.habits =
    modules.habits && snapshot.habits.length > 0 ? (
      <Tile label="Today's Votes" accent="rgb(var(--c-lime))" wide>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate">
            {snapshot.votesCast} of {snapshot.votesTotal} cast
          </span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-hairline/[0.08]">
            <div
              className="h-full rounded-full bg-lime transition-[width] duration-500"
              style={{
                width: `${snapshot.votesTotal > 0 ? (snapshot.votesCast / snapshot.votesTotal) * 100 : 0}%`,
              }}
            />
          </div>
        </div>
        <ul className="grid gap-0.5 sm:grid-cols-2">
          {snapshot.habits.map((habit) => {
            const done = habit.status === 'DONE' || habit.status === 'TINY';
            return (
              <li key={habit.id}>
                <button
                  onClick={() => toggleHabit(habit.id, habit.status)}
                  disabled={busy === habit.id}
                  aria-pressed={done}
                  className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1.5 text-left transition active:scale-[0.99] disabled:opacity-60"
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
                      done ? 'border-mint bg-mint text-midnight' : 'border-hairline/25 text-transparent'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] font-semibold ${done ? 'text-cream' : 'text-cream/85'}`}>
                      {habit.name}
                      {habit.status === 'TINY' ? (
                        <span className="ml-1.5 text-[9px] font-bold text-lime">TINY WIN</span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Tile>
    ) : null;

  /* -------------------------------------------------------------- messages */
  cards.messages = (
    <>
      {snapshot.pinnedMessage ? (
        <Link
          href="/family-messages"
          className="ff-card ff-pressable col-span-2 block border-lime/25 bg-lime/[0.04] !p-3.5 lg:col-span-3"
        >
          <div className="ff-label mb-1.5 text-lime">📌 From {snapshot.pinnedMessage.sender}</div>
          <p className="text-[14px] font-semibold leading-relaxed text-cream">
            &ldquo;{snapshot.pinnedMessage.body}&rdquo;
          </p>
        </Link>
      ) : null}
      {snapshot.unreadMessages > 0 ? (
        <Link
          href="/family-messages"
          className="ff-card ff-pressable col-span-2 flex items-center gap-2.5 !p-3.5 lg:col-span-3"
        >
          <span className="text-lg">💚</span>
          <span className="min-w-0 flex-1 text-sm font-bold text-cream">
            {snapshot.unreadMessages} new cheer{snapshot.unreadMessages === 1 ? '' : 's'}
          </span>
          <span className="h-2 w-2 shrink-0 rounded-full bg-lime" />
        </Link>
      ) : null}
    </>
  );

  /* ---------------------------------------------------------------- photos */
  cards.photos =
    !snapshot.hasPhotos || snapshot.photoReminderDue ? (
      <Tile
        href="/forward-focus"
        label="Forward Focus"
        footer={<Quick href="/forward-focus">+ Take a photo</Quick>}
      >
        <Metric value="📸" />
        <Caption>
          {snapshot.hasPhotos ? 'Time for a new progress photo' : 'Take the picture now.'}
        </Caption>
      </Tile>
    ) : null;

  /* ------------------------------------------------------------ quicklinks */
  cards.quickLinks = (
    <Link
      href="/timeline"
      className="ff-card ff-pressable col-span-2 flex items-center justify-between !py-3 lg:col-span-3"
    >
      <span className="flex items-center gap-2">
        <span className="text-base">📋</span>
        <span className="text-[13px] font-bold text-cream">Today&apos;s timeline</span>
      </span>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-slate">
        <path d="m9 18 6-6-6-6" />
      </svg>
    </Link>
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
      {layout.map((key) => (
        <Fragment key={key}>{cards[key] ?? null}</Fragment>
      ))}
    </div>
  );
}
