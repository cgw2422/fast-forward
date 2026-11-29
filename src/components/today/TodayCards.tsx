'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Sparkline, StatRing } from '@/components/charts';
import { FastClock } from '@/components/LiveClock';
import { Icon, IconBadge, type IconName } from '@/components/ui/Icon';
import { GoblinCard, type PactCardData } from '@/components/today/GoblinCard';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Avatar } from '@/components/ui/Avatar';
import { ENCOURAGEMENT_PRESETS } from '@/lib/encouragement';
import { formatVolume, formatWeight, formatDistance, weightLabel, kgToDisplay } from '@/lib/units';
import type { VolumeUnit, WeightUnit, DistanceUnit } from '@/lib/units';
import { useToast } from '@/components/ui/Toast';
import type { CategoryKey } from '@/lib/chart-theme';

/* ------------------------------------------------------------------ types */

type Snapshot = {
  fast: { id: string; startIso: string; targetHours: number | null; presetLabel: string | null } | null;
  pact: PactCardData | null;
  water: { totalMl: number; goalMl: number; progress: number };
  walk: {
    minutes: number;
    goalMinutes: number;
    meters: number;
    steps: number;
    stepGoal: number;
    progress: number;
  };
  weight: { current: number | null; trend: number | null; change: number | null; compareDays: number };
  electrolyteCount: number;
  habits: { id: string; name: string; identityStatement: string | null; status: string | null; auto: boolean }[];
  votesCast: number;
  votesTotal: number;
  hasCheckIn: boolean;
  unreadMessages: number;
  pinnedMessage: { id: string; body: string; sender: string } | null;
  cheers: { id: string; who: string; what: string; when: string }[];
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
  recap: { weekLabel: string; href: string } | null;
  /** The people this account supports. Empty for most accounts. */
  supporting: {
    id: string;
    name: string;
    streak: number | null;
    unitOfTime: 'day' | 'week';
    goblinStyle: string | null;
    /** Their most recent shared win, if they shared one. */
    latest: string | null;
  }[];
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

/** Fourteen days per tracker, oldest first, nulls where nothing was logged. */
export type Trends = Partial<Record<'calories' | 'water' | 'walk' | 'weight' | 'steps' | 'votes', (number | null)[]>>;

export type CardState = { key: string; pinned: boolean; collapsed: boolean };

export type WaterPresetChip = { id: string; label: string; volumeMl: number };

/* ----------------------------------------------------------------- pieces */

/**
 * A dashboard tile.
 *
 * The whole surface is the link to that tracker's page; the quick actions sit
 * in a footer outside it, because a button inside a link is a trap on touch.
 */
function Tile({
  href,
  label,
  icon,
  accent,
  children,
  footer,
  wide = false,
  collapsed = false,
  headline,
  pinned = false,
  className = '',
}: {
  href?: string;
  label: string;
  icon: IconName;
  accent: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  collapsed?: boolean;
  /** One line shown in place of the body when collapsed. */
  headline?: ReactNode;
  pinned?: boolean;
  className?: string;
}) {
  const span = wide ? 'col-span-2 lg:col-span-3' : '';
  const head = (
    <div className="flex items-center gap-2">
      <IconBadge name={icon} color={accent} size={24} />
      <span className="ff-label min-w-0 flex-1 truncate" style={{ color: accent }}>
        {label}
      </span>
      {pinned ? <Icon name="pin" size={11} className="text-slate" /> : null}
      {collapsed ? <span className="text-[11px] font-bold text-cream">{headline}</span> : null}
      <Icon name="chevronRight" size={13} className="text-slate" />
    </div>
  );

  return (
    <section className={`ff-card flex flex-col !gap-0 !p-2.5 ${span} ${className}`}>
      {href ? (
        <Link href={href} className="ff-pressable block">
          {head}
          {!collapsed ? <div className="mt-1.5">{children}</div> : null}
        </Link>
      ) : (
        <div>
          {head}
          {!collapsed ? <div className="mt-1.5">{children}</div> : null}
        </div>
      )}
      {footer && !collapsed ? <div className="mt-2 flex gap-1.5">{footer}</div> : null}
    </section>
  );
}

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
      : 'border-hairline/[0.14] bg-midnight text-cream hover:border-hairline/30'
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

/** Ring, figure and sparkline in one row — the shape most tiles use. */
function RingRow({
  value,
  primary,
  secondary,
  category,
  caption,
  trend,
  over = false,
}: {
  value: number;
  primary: string;
  secondary: string;
  category: CategoryKey;
  caption?: ReactNode;
  trend?: (number | null)[];
  over?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <StatRing
        value={value}
        label=""
        primary={primary}
        secondary={secondary}
        category={category}
        size={62}
        stroke={6}
        over={over}
      />
      <div className="min-w-0 flex-1">
        {trend ? <Sparkline values={trend} category={category} width={76} height={18} /> : null}
        {caption ? <p className="mt-0.5 text-[10px] leading-snug text-slate">{caption}</p> : null}
      </div>
    </div>
  );
}

function Figure({ value, suffix }: { value: ReactNode; suffix?: ReactNode }) {
  return (
    <div className="text-[19px] font-extrabold leading-none tabular-nums text-cream">
      {value}
      {suffix ? <span className="ml-1 text-[10px] font-bold text-slate">{suffix}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------- grid */

export function TodayCards({
  snapshot,
  prefs,
  modules,
  layout,
  waterPresets,
  trends,
  onArrange,
  onToggleCollapse,
}: {
  snapshot: Snapshot;
  prefs: Prefs;
  modules: Modules;
  /** Visible cards in order, with their pinned and collapsed state. */
  layout: CardState[];
  waterPresets: WaterPresetChip[];
  trends: Trends;
  onArrange: () => void;
  onToggleCollapse: (key: string) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [justLogged, setJustLogged] = useState<string | null>(null);
  const [hideDone, setHideDone] = useState(false);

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
    const next = current === 'DONE' || current === 'TINY' ? null : 'DONE';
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

  const fastProgress =
    snapshot.fast && snapshot.fast.targetHours
      ? (Date.now() - new Date(snapshot.fast.startIso).getTime()) / (snapshot.fast.targetHours * 3_600_000)
      : 0;

  const pulse = (key: string) => (justLogged === key ? 'animate-nudge' : '');
  // The pact card is full width once there is a pact to show; the invitation
  // to create one is just another tile.
  const WIDE_KEYS = new Set(ALWAYS_WIDE);
  if (snapshot.pact) WIDE_KEYS.add('popPact');
  const stateOf = (key: string) => layout.find((card) => card.key === key);
  const isCollapsed = (key: string) => Boolean(stateOf(key)?.collapsed);
  const isPinned = (key: string) => Boolean(stateOf(key)?.pinned);

  const cards: Record<string, ReactNode> = {};

  /* ----------------------------------------------------------- the recap */
  cards.recap = snapshot.recap ? (
    <Link
      href={snapshot.recap.href}
      className="ff-card ff-pressable col-span-2 flex items-center gap-2.5 border-lime/30 bg-lime/[0.06] !p-3 lg:col-span-3"
    >
      <IconBadge name="sparkle" color="rgb(var(--c-lime))" size={30} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-extrabold text-cream">Your weekly recap is ready</span>
        <span className="block truncate text-[11px] text-slate">{snapshot.recap.weekLabel}</span>
      </span>
      <Icon name="chevronRight" size={16} className="text-lime" />
    </Link>
  ) : null;

  /* ------------------------------------------------- people I support */
  // Deliberately one compact row per person: a dual-role account should not
  // have to scroll through a second dashboard to cheer someone on.
  cards.supporting =
    snapshot.supporting.length > 0 ? (
      <section className="ff-card col-span-2 !p-3 lg:col-span-3">
        <div className="mb-1.5 flex items-center gap-2">
          <IconBadge name="cheer" color="rgb(var(--c-lime))" size={22} />
          <span className="ff-label flex-1 text-lime">People I support</span>
          <Link href="/community" className="text-[11px] font-bold text-lime">
            View all
          </Link>
        </div>
        <ul className="divide-y divide-hairline/[0.06]">
          {snapshot.supporting.slice(0, 3).map((person) => (
            <li key={person.id} className="flex items-center gap-2 py-1.5">
              {person.goblinStyle ? (
                <Goblin size={26} mood="smug" style={person.goblinStyle as GoblinStyle} />
              ) : (
                <Avatar name={person.name} userId={person.id} size={26} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-bold text-cream">
                  {person.name}
                  {person.streak !== null ? (
                    <span className="ml-1.5 font-semibold text-slate">
                      {person.streak} {person.unitOfTime}
                      {person.streak === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </span>
                {person.latest ? (
                  <span className="block truncate text-[10px] text-slate">{person.latest}</span>
                ) : null}
              </span>
              <button
                disabled={busy === `cheer-${person.id}`}
                onClick={() =>
                  quick(
                    `cheer-${person.id}`,
                    '/api/family/messages',
                    {
                      ownerId: person.id,
                      kind: 'ENCOURAGEMENT',
                      body: ENCOURAGEMENT_PRESETS[0],
                    },
                    `Sent to ${person.name}`
                  )
                }
                className="shrink-0 rounded-lg border border-lime/40 bg-lime/10 px-2.5 py-1.5 text-[11px] font-bold text-lime transition active:scale-[0.97] disabled:opacity-50"
              >
                Cheer
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  /* ---------------------------------------------------------- the cheers */
  cards.messages = (
    <>
      {snapshot.pinnedMessage ? (
        <Link
          href="/family-messages"
          className="ff-card ff-pressable col-span-2 block border-lime/25 bg-lime/[0.04] !p-3 lg:col-span-3"
        >
          <div className="mb-1 flex items-center gap-1.5">
            <Icon name="pin" size={12} className="text-lime" />
            <span className="ff-label text-lime">From {snapshot.pinnedMessage.sender}</span>
          </div>
          <p className="text-[13px] font-semibold leading-relaxed text-cream">
            &ldquo;{snapshot.pinnedMessage.body}&rdquo;
          </p>
        </Link>
      ) : null}

      {snapshot.cheers.length > 0 || snapshot.unreadMessages > 0 ? (
        <Link
          href={snapshot.unreadMessages > 0 ? '/family-messages' : '/community'}
          className="ff-card ff-pressable col-span-2 flex items-center gap-2.5 !p-2.5 lg:col-span-3"
        >
          <IconBadge name="cheer" color="rgb(var(--c-coral))" size={24} />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-cream">
              {snapshot.unreadMessages > 0
                ? `${snapshot.unreadMessages} new cheer${snapshot.unreadMessages === 1 ? '' : 's'}`
                : `${snapshot.cheers.length} cheer${snapshot.cheers.length === 1 ? '' : 's'} this week`}
            </span>
            {snapshot.cheers[0] ? (
              <span className="block truncate text-[10px] text-slate">
                {snapshot.cheers[0].who} {snapshot.cheers[0].what}
              </span>
            ) : null}
          </span>
          {snapshot.unreadMessages > 0 ? (
            <span className="h-2 w-2 shrink-0 rounded-full bg-lime" />
          ) : null}
          <Icon name="chevronRight" size={14} className="text-slate" />
        </Link>
      ) : null}
    </>
  );

  /* ------------------------------------------------------------- challenge */
  cards.challenge = snapshot.challenge ? (
    <Tile
      href="/challenges"
      label={snapshot.challenge.name}
      icon="target"
      accent="rgb(var(--c-lime))"
      wide
      collapsed={isCollapsed('challenge')}
      pinned={isPinned('challenge')}
      headline={`Day ${snapshot.challenge.day}`}
    >
      <div className="flex items-end justify-between gap-3">
        <Figure value={`Day ${snapshot.challenge.day}`} suffix={`of ${snapshot.challenge.totalDays}`} />
        <span className="text-[10px] font-bold text-slate">
          {snapshot.challenge.daysRemaining === 0 ? 'Last day' : `${snapshot.challenge.daysRemaining} to go`}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
        <div
          className="h-full rounded-full bg-lime transition-[width] duration-700"
          style={{ width: `${(snapshot.challenge.day / snapshot.challenge.totalDays) * 100}%` }}
        />
      </div>
    </Tile>
  ) : null;

  /* ------------------------------------------------------------------ pact */
  cards.popPact = modules.popPact ? (
    snapshot.pact ? (
      <section
        className={`ff-card col-span-2 !p-2.5 lg:col-span-3 ${pulse('pact')}`}
      >
        <div className="mb-1.5 flex items-center gap-2">
          <IconBadge name="pact" color="rgb(var(--c-coral))" size={22} />
          <span className="ff-label flex-1 text-coral">My pact</span>
          {isPinned('popPact') ? <Icon name="pin" size={11} className="text-slate" /> : null}
          <button
            onClick={() => onToggleCollapse('popPact')}
            aria-label={isCollapsed('popPact') ? 'Expand' : 'Collapse'}
            aria-expanded={!isCollapsed('popPact')}
            className="p-0.5 text-slate transition hover:text-cream"
          >
            <Icon name="chevronDown" size={14} className={isCollapsed('popPact') ? '-rotate-90' : ''} />
          </button>
        </div>
        <GoblinCard
          pact={snapshot.pact}
          collapsed={isCollapsed('popPact')}
          busy={busy === 'pact'}
          onRecord={(amount) =>
            quick(
              'pact',
              '/api/pacts',
              amount === null
                ? { action: 'record_day', id: snapshot.pact?.id, itemsConsumed: 0 }
                : { action: 'add_entry', id: snapshot.pact?.id, amount },
              amount === null ? 'Day recorded. ⏩' : 'Logged. ⏩'
            )
          }
        />
      </section>
    ) : (
      <Tile href="/pacts/new" label="My pacts" icon="pact" accent="rgb(var(--c-coral))">
        <Figure value="Pick a goblin" />
        <p className="mt-0.5 text-[10px] text-slate">Anything you can measure — your call.</p>
      </Tile>
    )
  ) : null;

  /* ----------------------------------------------------------------- votes */
  const doneHabits = snapshot.habits.filter((h) => h.status === 'DONE' || h.status === 'TINY');
  const openHabits = snapshot.habits.filter((h) => h.status !== 'DONE' && h.status !== 'TINY');
  const shownHabits = hideDone ? openHabits : snapshot.habits;

  cards.habits =
    modules.habits && snapshot.habits.length > 0 ? (
      <section className="ff-card col-span-2 !p-3 lg:col-span-3">
        <div className="mb-2 flex items-center gap-2">
          <IconBadge name="habits" color="rgb(var(--c-lime))" size={24} />
          <span className="flex-1 text-[13px] font-extrabold text-cream">Today&apos;s votes</span>
          <span className="text-[11px] font-bold tabular-nums text-slate">
            {snapshot.votesCast}/{snapshot.votesTotal}
          </span>
          {isPinned('habits') ? <Icon name="pin" size={11} className="text-slate" /> : null}
        </div>

        <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
          <div
            className="h-full rounded-full bg-lime transition-[width] duration-500"
            style={{
              width: `${snapshot.votesTotal > 0 ? (snapshot.votesCast / snapshot.votesTotal) * 100 : 0}%`,
            }}
          />
        </div>

        <ul className="grid gap-0.5 sm:grid-cols-2">
          {shownHabits.map((habit) => {
            const done = habit.status === 'DONE' || habit.status === 'TINY';
            return (
              <li key={habit.id}>
                <button
                  onClick={() => toggleHabit(habit.id, habit.status)}
                  disabled={busy === habit.id}
                  aria-pressed={done}
                  className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left transition active:scale-[0.99] disabled:opacity-60"
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
                      done ? 'border-mint bg-mint text-midnight' : 'border-hairline/30 text-transparent'
                    }`}
                  >
                    <Icon name="check" size={11} strokeWidth={3.2} />
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${
                      done ? 'text-cream' : 'text-cream'
                    }`}
                  >
                    {habit.name}
                  </span>
                  {done && habit.auto ? (
                    <span
                      className="shrink-0 rounded px-1 py-0.5 text-[8px] font-bold uppercase tracking-wide text-mint"
                      title="Ticked for you when you logged it"
                    >
                      auto
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>

        {doneHabits.length > 0 ? (
          <button
            onClick={() => setHideDone((on) => !on)}
            aria-expanded={!hideDone}
            className="mt-1.5 text-[11px] font-bold text-slate transition hover:text-cream"
          >
            {hideDone
              ? `Show ${doneHabits.length} done`
              : `Hide ${doneHabits.length} done`}
          </button>
        ) : null}
      </section>
    ) : null;

  /* ------------------------------------------------------------------ food */
  cards.calories = modules.calories ? (
    <Tile
      href="/food"
      label="Food"
      icon="food"
      accent="rgb(var(--c-lime))"
      className={pulse('food')}
      collapsed={isCollapsed('calories')}
      pinned={isPinned('calories')}
      headline={`${Math.round(snapshot.calories.total)} cal`}
      footer={
        <Quick href="/food" tone="primary">
          Log food
        </Quick>
      }
    >
      <RingRow
        value={snapshot.calories.goal > 0 ? snapshot.calories.total / snapshot.calories.goal : 0}
        primary={Math.round(snapshot.calories.total).toLocaleString()}
        secondary={`of ${snapshot.calories.goal.toLocaleString()}`}
        category="calories"
        over={snapshot.calories.total > snapshot.calories.goal * 1.05}
        trend={trends.calories}
        caption={
          snapshot.calories.protein !== null && snapshot.calories.proteinGoal
            ? `${Math.round(snapshot.calories.protein)}/${snapshot.calories.proteinGoal}g protein`
            : snapshot.calories.entries === 0
              ? 'Nothing logged yet'
              : `${snapshot.calories.entries} item${snapshot.calories.entries === 1 ? '' : 's'}`
        }
      />
    </Tile>
  ) : null;

  /* ------------------------------------------------------------- hydration */
  cards.water = modules.water ? (
    <Tile
      href="/hydration"
      label="Hydration"
      icon="water"
      accent="rgb(var(--c-electric))"
      className={pulse('water')}
      collapsed={isCollapsed('water')}
      pinned={isPinned('water')}
      headline={formatVolume(snapshot.water.totalMl, prefs.volumeUnit)}
      footer={
        <>
          {waterPresets.slice(0, 2).map((preset) => (
            <Quick
              key={preset.id}
              busy={busy === `water-${preset.id}`}
              onClick={() =>
                quick(`water-${preset.id}`, '/api/water', { presetId: preset.id }, `${preset.label} logged`)
              }
            >
              + {preset.label}
            </Quick>
          ))}
          {waterPresets.length === 0 ? <Quick href="/hydration">+ Add water</Quick> : null}
        </>
      }
    >
      <RingRow
        value={snapshot.water.progress}
        primary={formatVolume(snapshot.water.totalMl, prefs.volumeUnit, false)}
        secondary={`of ${formatVolume(snapshot.water.goalMl, prefs.volumeUnit)}`}
        category="water"
        trend={trends.water}
      />
    </Tile>
  ) : null;

  /* -------------------------------------------------------------- movement */
  cards.walking = modules.walking ? (
    <Tile
      href="/move"
      label="Movement"
      icon="walk"
      accent="rgb(var(--c-mint))"
      className={pulse('walk')}
      collapsed={isCollapsed('walking')}
      pinned={isPinned('walking')}
      headline={`${snapshot.walk.minutes} min`}
      footer={
        <>
          {[10, 20].map((minutes) => (
            <Quick
              key={minutes}
              busy={busy === `walk-${minutes}`}
              onClick={() => quick(`walk-${minutes}`, '/api/walk', { minutes }, `${minutes} min logged`)}
            >
              + {minutes}m
            </Quick>
          ))}
        </>
      }
    >
      <RingRow
        value={snapshot.walk.progress}
        primary={String(snapshot.walk.minutes)}
        secondary={`of ${snapshot.walk.goalMinutes}m`}
        category="activity"
        trend={trends.walk}
        caption={
          snapshot.walk.meters > 0
            ? formatDistance(snapshot.walk.meters, prefs.distanceUnit)
            : modules.steps && snapshot.walk.steps > 0
              ? `${snapshot.walk.steps.toLocaleString()} steps`
              : undefined
        }
      />
    </Tile>
  ) : null;

  /* --------------------------------------------------------------- fasting */
  cards.fasting = modules.fasting ? (
    <Tile
      href="/fast"
      label="The Fast Lane"
      icon="fast"
      accent="rgb(var(--c-coral))"
      collapsed={isCollapsed('fasting')}
      pinned={isPinned('fasting')}
      headline={snapshot.fast ? 'Fasting' : 'Not fasting'}
      footer={<Quick href="/fast">{snapshot.fast ? 'End fast' : 'Start a fast'}</Quick>}
    >
      {snapshot.fast ? (
        <>
          <FastClock
            startIso={snapshot.fast.startIso}
            className="text-[19px] font-extrabold leading-none tabular-nums text-cream"
          />
          <p className="mt-0.5 text-[10px] text-slate">
            {snapshot.fast.targetHours
              ? `${Math.round(Math.min(1, fastProgress) * 100)}% of ${snapshot.fast.targetHours}h`
              : 'Tracking only'}
          </p>
          {snapshot.fast.targetHours ? (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
              <div
                className="h-full rounded-full bg-coral transition-[width] duration-700"
                style={{ width: `${Math.min(100, fastProgress * 100)}%` }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <>
          <Figure value="Not fasting" />
          <p className="mt-0.5 text-[10px] text-slate">Tap to start one</p>
        </>
      )}
    </Tile>
  ) : null;

  /* ---------------------------------------------------------------- weight */
  cards.weight = modules.weight ? (
    <Tile
      href="/weight"
      label="Weight"
      icon="scale"
      accent="rgb(var(--c-cream))"
      collapsed={isCollapsed('weight')}
      pinned={isPinned('weight')}
      headline={
        snapshot.weight.current !== null
          ? formatWeight(snapshot.weight.current, prefs.weightUnit)
          : '—'
      }
      footer={<Quick href="/weight">+ Weigh in</Quick>}
    >
      {snapshot.weight.current !== null ? (
        <div className="flex items-end justify-between gap-2">
          <div>
            <Figure
              value={formatWeight(snapshot.weight.current, prefs.weightUnit, false)}
              suffix={weightLabel(prefs.weightUnit)}
            />
            <p className="mt-0.5 text-[10px] text-slate">
              {snapshot.weight.change !== null ? (
                <span className={snapshot.weight.change <= 0 ? 'text-mint' : undefined}>
                  {snapshot.weight.change > 0 ? '+' : '−'}
                  {Math.abs(kgToDisplay(snapshot.weight.change, prefs.weightUnit)).toFixed(1)} /{' '}
                  {snapshot.weight.compareDays}d
                </span>
              ) : (
                'Building a trend'
              )}
            </p>
          </div>
          <Sparkline values={trends.weight ?? []} category="weight" width={62} height={20} />
        </div>
      ) : (
        <>
          <Figure value="—" />
          <p className="mt-0.5 text-[10px] text-slate">Log your first weigh-in</p>
        </>
      )}
    </Tile>
  ) : null;

  /* ---------------------------------------------------------------- vitals */
  const hasVitals =
    snapshot.vitals.bloodPressure ||
    snapshot.vitals.sleepMinutes !== null ||
    snapshot.vitals.glucose !== null ||
    snapshot.vitals.ketones !== null;

  cards.vitals = modules.vitals ? (
    <Tile
      href="/vitals"
      label="Vitals"
      icon="vitals"
      accent="#B98CFF"
      collapsed={isCollapsed('vitals')}
      pinned={isPinned('vitals')}
      headline={hasVitals ? 'Recorded' : '—'}
      footer={<Quick href="/vitals">+ Add reading</Quick>}
    >
      {hasVitals ? (
        <>
          <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px] font-extrabold tabular-nums text-cream">
            {snapshot.vitals.bloodPressure ? (
              <span>
                {snapshot.vitals.bloodPressure.systolic}/{snapshot.vitals.bloodPressure.diastolic}
                <span className="ml-0.5 text-[9px] font-bold text-slate">mmHg</span>
              </span>
            ) : null}
            {snapshot.vitals.sleepMinutes !== null ? (
              <span>
                {Math.floor(snapshot.vitals.sleepMinutes / 60)}h {snapshot.vitals.sleepMinutes % 60}m
                <span className="ml-0.5 text-[9px] font-bold text-slate">sleep</span>
              </span>
            ) : null}
            {snapshot.vitals.glucose !== null ? (
              <span>
                {snapshot.vitals.glucose}
                <span className="ml-0.5 text-[9px] font-bold text-slate">mg/dL</span>
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[10px] text-slate">Latest · informational only</p>
        </>
      ) : (
        <>
          <Figure value="—" />
          <p className="mt-0.5 text-[10px] text-slate">Nothing recorded lately</p>
        </>
      )}
    </Tile>
  ) : null;

  /* ------------------------------------------------------------------ ruck */
  cards.ruck = modules.rucking ? (
    <Tile
      href="/ruck"
      label="Rucking"
      icon="ruck"
      accent="rgb(var(--c-lime))"
      collapsed={isCollapsed('ruck')}
      pinned={isPinned('ruck')}
      headline={
        snapshot.packCurrentKg !== null
          ? `${Math.round(kgToDisplay(snapshot.packCurrentKg, prefs.weightUnit))} ${weightLabel(prefs.weightUnit)}`
          : '—'
      }
      footer={<Quick href="/ruck">+ Log a ruck</Quick>}
    >
      <Figure
        value={
          snapshot.packCurrentKg !== null
            ? Math.round(kgToDisplay(snapshot.packCurrentKg, prefs.weightUnit))
            : '—'
        }
        suffix={`${weightLabel(prefs.weightUnit)} pack`}
      />
      <p className="mt-0.5 text-[10px] text-slate">
        {snapshot.ruck
          ? `Last ${snapshot.ruck.durationMinutes} min`
          : 'Tap to log a ruck'}
      </p>
    </Tile>
  ) : null;

  /* ----------------------------------------------------------- electrolytes */
  cards.electrolytes = modules.electrolytes ? (
    <Tile
      href="/electrolytes"
      label="Electrolytes"
      icon="electrolytes"
      accent="#E0B33C"
      className={pulse('electrolytes')}
      collapsed={isCollapsed('electrolytes')}
      pinned={isPinned('electrolytes')}
      headline={`${snapshot.electrolyteCount}`}
      footer={
        <Quick
          busy={busy === 'electrolytes'}
          onClick={() =>
            quick('electrolytes', '/api/electrolytes', { name: 'Electrolytes', servings: 1 }, 'Serving logged')
          }
        >
          + 1 serving
        </Quick>
      }
    >
      <Figure
        value={snapshot.electrolyteCount}
        suffix={snapshot.electrolyteCount === 1 ? 'serving' : 'servings'}
      />
      <p className="mt-0.5 text-[10px] text-slate">
        {snapshot.electrolyteCount > 0 ? 'Logged today' : 'Nothing yet today'}
      </p>
    </Tile>
  ) : null;

  /* --------------------------------------------------------------- checkIn */
  cards.checkIn = modules.checkIn ? (
    <Tile
      href="/check-in"
      label="Check-in"
      icon="checkIn"
      accent="rgb(var(--c-mint))"
      collapsed={isCollapsed('checkIn')}
      pinned={isPinned('checkIn')}
      headline={snapshot.hasCheckIn ? 'Done' : 'Open'}
      footer={<Quick href="/check-in">{snapshot.hasCheckIn ? 'Review' : 'Write it down'}</Quick>}
    >
      <Figure value={snapshot.hasCheckIn ? 'Done' : 'Open'} />
      <p className="mt-0.5 text-[10px] text-slate">
        {snapshot.hasCheckIn ? 'Today is written down' : 'How did today go?'}
      </p>
    </Tile>
  ) : null;

  /* ---------------------------------------------------------------- photos */
  cards.photos =
    !snapshot.hasPhotos || snapshot.photoReminderDue ? (
      <Tile
        href="/forward-focus"
        label="Forward Focus"
        icon="photo"
        accent="#7FD4FF"
        collapsed={isCollapsed('photos')}
        pinned={isPinned('photos')}
        headline="Due"
        footer={<Quick href="/forward-focus">+ Take a photo</Quick>}
      >
        <Figure value={snapshot.hasPhotos ? 'Due' : 'First one'} />
        <p className="mt-0.5 text-[10px] leading-snug text-slate">
          {snapshot.hasPhotos ? 'It has been over a month' : 'Someday you may be glad you have it.'}
        </p>
      </Tile>
    ) : null;

  /* ------------------------------------------------------------ quicklinks */
  cards.quickLinks = (
    <Link
      href="/timeline"
      className="ff-card ff-pressable col-span-2 flex items-center gap-2 !py-2.5 lg:col-span-3"
    >
      <IconBadge name="timeline" color="rgb(var(--c-slate))" size={22} />
      <span className="flex-1 text-[12px] font-bold text-cream">Today&apos;s timeline</span>
      <Icon name="chevronRight" size={14} className="text-slate" />
    </Link>
  );

  /* ---------------------------------------------------------------- render */

  // Half-width tiles pair up between the full-width ones. A run with an odd
  // number of tiles would leave a hole beside its last card, so that card is
  // widened to fill the row. Done per run, not across the whole list, because
  // a full-width card in the middle starts the pairing again.
  const rendered = layout.map((card) => ({ key: card.key, node: cards[card.key] ?? null }));
  const present = rendered.filter((entry) => entry.node !== null);

  const widen = new Set<string>();
  let run: string[] = [];
  const closeRun = () => {
    if (run.length % 2 === 1) widen.add(run[run.length - 1]);
    run = [];
  };
  for (const entry of present) {
    if (WIDE_KEYS.has(entry.key)) closeRun();
    else run.push(entry.key);
  }
  closeRun();

  return (
    <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {present.map((entry) => (
          <div
            key={entry.key}
            className={
              WIDE_KEYS.has(entry.key)
                ? 'col-span-2 lg:col-span-3'
                : widen.has(entry.key)
                  ? 'col-span-2 lg:col-span-1'
                  : ''
            }
          >
            {entry.node}
          </div>
        ))}
      </div>

      <button
        onClick={onArrange}
        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-hairline/[0.1] py-2.5 text-[11px] font-bold text-slate transition hover:text-cream"
      >
        <Icon name="drag" size={13} />
        Arrange your dashboard
      </button>
    </>
  );
}

/** Cards that always take the full width. */
const ALWAYS_WIDE = new Set([
  'recap',
  'messages',
  'challenge',
  'habits',
  'quickLinks',
  'supporting',
]);
