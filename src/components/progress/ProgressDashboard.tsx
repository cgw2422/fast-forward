'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  CalendarHeatmap,
  ChartCard,
  ChartEmpty,
  LineSeries,
  StatRing,
  StatTile,
} from '@/components/charts';
import { TrackerAnalytics } from '@/components/charts/TrackerAnalytics';
import type { DayValue } from '@/lib/series';

type Enabled = {
  calories: boolean;
  protein: boolean;
  water: boolean;
  walking: boolean;
  steps: boolean;
  weight: boolean;
  habits: boolean;
  checkIn: boolean;
  pacts: boolean;
  photos: boolean;
  fasting: boolean;
};

export type RecapRow = {
  weekStart: string;
  label: string;
  headline: string;
  activeDays: number;
  votePercent: number | null;
  unread: boolean;
  intention: string | null;
  isNewest: boolean;
};

type PactRow = {
  id: string;
  name: string;
  currentStreak: number;
  longestStreak: number;
  successfulDays: number;
  recordedDays: number;
  savedTotal: number | null;
  milestones: number;
  status: string;
};

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** Section heading used between blocks within a tab. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate">{title}</h2>
      {children}
    </section>
  );
}

export function ProgressDashboard({
  windowDays,
  enabled,
  overall,
  heatmap,
  participation,
  body,
  nutrition,
  hydration,
  activity,
  habits,
  pacts,
  achievements,
  recaps,
  photos,
}: {
  windowDays: number;
  enabled: Enabled;
  overall: {
    averageCompletion: number;
    currentStreak: number;
    longestStreak: number;
    activeDays: number;
    totalDays: number;
  };
  heatmap: { date: string; label: string; level: number; detail: string }[];
  participation: {
    daysWithAnyLog: number;
    daysLoggedFood: number;
    checkIns: number;
    habitRate: number;
    weighIns: number;
    photos: number;
  };
  body: {
    start: number | null;
    current: number | null;
    goal: number | null;
    lost: number | null;
    remaining: number | null;
    percent: number | null;
    unit: string;
    points: { label: string; value: number | null }[];
  };
  nutrition: {
    calories: DayValue[];
    protein: DayValue[];
    calorieGoal: number;
    proteinGoal: number | null;
  };
  hydration: { days: DayValue[]; goal: number; unit: string };
  activity: {
    minutes: DayValue[];
    steps: DayValue[];
    minutesGoal: number;
    stepGoal: number;
  };
  habits: { days: DayValue[] };
  pacts: PactRow[];
  achievements: { id: string; label: string; category: string; when: string }[];
  recaps: RecapRow[];
  photos: { count: number; latest: string | null };
}) {
  const tabs = [
    { key: 'overview', label: 'Overview', show: true },
    { key: 'body', label: 'Body', show: enabled.weight },
    { key: 'food', label: 'Nutrition', show: enabled.calories || enabled.protein },
    { key: 'move', label: 'Activity', show: enabled.water || enabled.walking || enabled.steps },
    { key: 'pacts', label: 'Pacts', show: enabled.pacts && pacts.length > 0 },
    { key: 'recaps', label: 'Weekly recaps', show: true },
    { key: 'photos', label: 'Photos', show: enabled.photos },
  ].filter((tab) => tab.show);

  const [tab, setTab] = useState('overview');
  const active = tabs.some((option) => option.key === tab) ? tab : 'overview';

  return (
    <div className="animate-fade-up space-y-4">
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-midnight p-1" aria-label="Progress sections">
        {tabs.map((option) => (
          <button
            key={option.key}
            onClick={() => setTab(option.key)}
            aria-pressed={active === option.key}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-bold transition ${
              active === option.key ? 'bg-lime text-midnight' : 'text-slate hover:text-cream'
            }`}
          >
            {option.label}
          </button>
        ))}
      </nav>

      {/* ------------------------------------------------------- overview */}
      {active === 'overview' ? (
        <div className="space-y-4">
          <Group title="The last 90 days">
            <section className="ff-card flex items-center gap-4">
              <StatRing
                value={overall.averageCompletion / 100}
                label="Average day"
                primary={`${overall.averageCompletion}%`}
                secondary="complete"
                category="habits"
                size={104}
                stroke={9}
              />
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                <StatTile label="Current streak" value={`${overall.currentStreak}`} hint="days" />
                <StatTile label="Longest streak" value={`${overall.longestStreak}`} hint="days" />
                <StatTile
                  label="Active days"
                  value={`${overall.activeDays}`}
                  hint={`of ${overall.totalDays}`}
                />
                <StatTile
                  label="Showed up"
                  value={`${
                    overall.totalDays > 0
                      ? Math.round((overall.activeDays / overall.totalDays) * 100)
                      : 0
                  }%`}
                  hint="of the window"
                />
              </div>
            </section>

            <ChartCard
              title="Daily completion"
              hint="Each square is a day. Empty means nothing was recorded, not a bad day."
            >
              {heatmap.length > 0 ? (
                <CalendarHeatmap
                  days={heatmap}
                  category="habits"
                  legend={['Nothing', 'Full day']}
                />
              ) : (
                <ChartEmpty message="Log anything at all and this fills in day by day." />
              )}
            </ChartCard>
          </Group>

          <Group title="Showing up">
            <section className="ff-card grid grid-cols-2 gap-2 sm:grid-cols-3">
              <StatTile label="Days with a log" value={participation.daysWithAnyLog} />
              {enabled.calories ? (
                <StatTile label="Days of food" value={participation.daysLoggedFood} />
              ) : null}
              {enabled.checkIn ? <StatTile label="Check-ins" value={participation.checkIns} /> : null}
              {enabled.habits ? (
                <StatTile
                  label="Vote follow-through"
                  value={`${Math.round(participation.habitRate * 100)}%`}
                />
              ) : null}
              {enabled.weight ? <StatTile label="Weigh-ins" value={participation.weighIns} /> : null}
              {enabled.photos ? <StatTile label="Photos" value={participation.photos} /> : null}
            </section>
          </Group>

          {enabled.habits ? (
            <Group title="Daily votes">
              <TrackerAnalytics
                title="Vote consistency"
                href="/habits"
                days={habits.days}
                goal={100}
                yMax={100}
                unit="%"
                category="habits"
                name="Votes kept"
                emptyMessage="Add a habit and your day-by-day follow-through charts here."
              />
            </Group>
          ) : null}

          <Group title="Achievements">
            <section className="ff-card">
              {achievements.length === 0 ? (
                <p className="py-2 text-[12px] leading-relaxed text-slate">
                  Nothing unlocked yet. They arrive on their own as you keep showing up — there is
                  nothing to buy or grind for.
                </p>
              ) : (
                <ol className="relative space-y-3 border-l border-hairline/[0.1] pl-4">
                  {achievements.map((item) => (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-lime" />
                      <div className="text-[13px] font-bold text-cream">{item.label}</div>
                      <div className="text-[11px] text-slate">
                        {item.when} · {item.category.toLowerCase()}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </Group>
        </div>
      ) : null}

      {/* ----------------------------------------------------------- body */}
      {active === 'body' ? (
        <div className="space-y-4">
          <Group title="Weight journey">
            <section className="ff-card">
              {body.current === null ? (
                <ChartEmpty
                  message="No weigh-ins yet. One entry sets your starting point and this page starts tracking the journey."
                  action={
                    <Link href="/weight" className="ff-btn-primary px-4 py-2 text-xs">
                      Log a weigh-in
                    </Link>
                  }
                />
              ) : (
                <>
                  {body.percent !== null ? (
                    <div className="mb-3">
                      <div className="mb-1.5 flex items-baseline justify-between text-[11px]">
                        <span className="font-bold text-cream">{body.percent}% of goal</span>
                        <span className="text-slate">
                          {body.start} → {body.goal} {body.unit}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
                        <div
                          className="h-full rounded-full bg-lime transition-[width] duration-700"
                          style={{ width: `${body.percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <StatTile label="Start" value={body.start ?? '—'} hint={body.unit} />
                    <StatTile label="Now" value={body.current ?? '—'} hint={body.unit} />
                    <StatTile
                      label="Change"
                      value={
                        body.lost === null || body.lost === 0
                          ? '—'
                          : `${body.lost > 0 ? '−' : '+'}${Math.abs(body.lost)}`
                      }
                      hint={body.unit}
                      tone={body.lost && body.lost > 0 ? 'good' : 'default'}
                    />
                    <StatTile label="To goal" value={body.remaining ?? '—'} hint={body.unit} />
                  </div>
                </>
              )}
            </section>

            {body.points.some((point) => point.value !== null) ? (
              <ChartCard title={`Weight, last ${windowDays} days`} href="/weight">
                <LineSeries
                  data={body.points}
                  category="weight"
                  unit={body.unit}
                  name="Weight"
                  height={200}
                  references={body.goal !== null ? [{ value: body.goal, label: 'Goal' }] : []}
                />
                <p className="mt-2 text-[11px] text-slate">
                  Full history, milestones and an estimated goal date live on the{' '}
                  <Link href="/weight" className="font-bold text-lime">
                    weight page
                  </Link>
                  .
                </p>
              </ChartCard>
            ) : null}
          </Group>
        </div>
      ) : null}

      {/* ------------------------------------------------------- nutrition */}
      {active === 'food' ? (
        <div className="space-y-4">
          <Group title="Nutrition">
            {enabled.calories ? (
              <TrackerAnalytics
                title="Calories"
                href="/food"
                days={nutrition.calories}
                goal={nutrition.calorieGoal}
                unit="cal"
                category="calories"
                name="Calories"
                overIsNeutral
                emptyMessage="No food logged in this window yet."
              />
            ) : null}
            {enabled.protein ? (
              <TrackerAnalytics
                title="Protein"
                href="/food"
                days={nutrition.protein}
                goal={nutrition.proteinGoal}
                unit="g"
                category="protein"
                name="Protein"
                emptyMessage="No protein recorded in this window yet."
              />
            ) : null}
          </Group>
        </div>
      ) : null}

      {/* -------------------------------------------------------- activity */}
      {active === 'move' ? (
        <div className="space-y-4">
          {enabled.water ? (
            <Group title="Hydration">
              <TrackerAnalytics
                title="Water"
                href="/hydration"
                days={hydration.days}
                goal={hydration.goal}
                unit={hydration.unit}
                category="water"
                name="Water"
                emptyMessage="No water logged in this window yet."
              />
            </Group>
          ) : null}
          {enabled.walking || enabled.steps ? (
            <Group title="Movement">
              {enabled.walking ? (
                <TrackerAnalytics
                  title="Minutes moving"
                  days={activity.minutes}
                  goal={activity.minutesGoal}
                  unit="min"
                  category="activity"
                  name="Minutes"
                  emptyMessage="No movement logged in this window yet."
                />
              ) : null}
              {enabled.steps && activity.stepGoal > 0 ? (
                <TrackerAnalytics
                  title="Steps"
                href="/move"
                  days={activity.steps}
                  goal={activity.stepGoal}
                  unit="steps"
                  category="steps"
                  name="Steps"
                  emptyMessage="No steps recorded in this window yet."
                />
              ) : null}
            </Group>
          ) : null}
        </div>
      ) : null}

      {/* ----------------------------------------------------------- pacts */}
      {active === 'pacts' ? (
        <div className="space-y-3">
          {pacts.map((pact) => {
            const rate = pact.recordedDays > 0 ? pact.successfulDays / pact.recordedDays : null;
            return (
              <Link key={pact.id} href={`/pacts/${pact.id}`} className="ff-card ff-pressable block">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-extrabold text-cream">{pact.name}</span>
                  {pact.status !== 'ACTIVE' ? (
                    <span className="shrink-0 rounded-full border border-hairline/[0.12] px-2 py-0.5 text-[10px] font-bold uppercase text-slate">
                      {pact.status.toLowerCase()}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatTile label="Current" value={pact.currentStreak} hint="days" />
                  <StatTile label="Longest" value={pact.longestStreak} hint="days" />
                  <StatTile
                    label="Success rate"
                    value={rate === null ? '—' : `${Math.round(rate * 100)}%`}
                    hint={`${pact.successfulDays} of ${pact.recordedDays}`}
                  />
                  {pact.savedTotal !== null ? (
                    <StatTile label="Saved" value={money(pact.savedTotal)} hint="recorded days only" />
                  ) : (
                    <StatTile label="Milestones" value={pact.milestones} />
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* --------------------------------------------------------- recaps */}
      {active === 'recaps' ? (
        <div className="space-y-3">
          <Group title="Your weeks">
            {recaps.length === 0 ? (
              <section className="ff-card">
                <ChartEmpty message="Your first recap arrives on Sunday evening. It is built from whatever you have logged — there is nothing to set up." />
              </section>
            ) : (
              <div className="space-y-2">
                {recaps.map((week) => (
                  <Link
                    key={week.weekStart}
                    href={`/recap/${week.weekStart}`}
                    className={`ff-card ff-pressable flex items-center gap-3 !p-3 ${
                      week.unread ? 'border-lime/30 bg-lime/[0.04]' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-extrabold text-cream">
                          {week.headline}
                        </span>
                        {week.unread ? (
                          <span className="shrink-0 rounded-full bg-lime px-1.5 py-0.5 text-[8px] font-bold uppercase text-midnight">
                            New
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate">
                        {week.label} · {week.activeDays} active {week.activeDays === 1 ? 'day' : 'days'}
                        {week.votePercent !== null ? ` · ${week.votePercent}% of votes` : ''}
                      </div>
                      {week.intention ? (
                        <div className="mt-0.5 truncate text-[10px] italic text-slate">
                          &ldquo;{week.intention}&rdquo;
                        </div>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] font-bold text-lime">Open</span>
                  </Link>
                ))}
              </div>
            )}
          </Group>

          {recaps.length >= 2 ? (
            <Group title="Week on week">
              <section className="ff-card">
                <div className="space-y-1.5">
                  {recaps.slice(0, 8).map((week) => (
                    <div key={week.weekStart} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 text-[10px] text-slate">{week.label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-hairline/[0.08]">
                        <div
                          className="h-full rounded-full bg-lime"
                          style={{ width: `${Math.round((week.activeDays / 7) * 100)}%` }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right text-[10px] font-bold tabular-nums text-cream">
                        {week.activeDays}/7
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-slate">
                  Days you recorded something, week by week. Consistency over time is the thing
                  this app is actually measuring.
                </p>
              </section>
            </Group>
          ) : null}
        </div>
      ) : null}

      {/* ---------------------------------------------------------- photos */}
      {active === 'photos' ? (
        <div className="space-y-3">
          <section className="ff-card">
            <div className="ff-label mb-2">Progress photos</div>
            {photos.count === 0 ? (
              <ChartEmpty
                message="No photos yet. Take the first one — someday you may be glad you have it."
                action={
                  <Link href="/forward-focus" className="ff-btn-primary px-4 py-2 text-xs">
                    Take a photo
                  </Link>
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <StatTile label="Photos" value={photos.count} />
                  <StatTile label="Most recent" value={photos.latest ?? '—'} />
                </div>
                <div className="mt-3 flex gap-2">
                  <Link href="/forward-focus" className="ff-btn-secondary flex-1 py-2.5 text-[12px]">
                    Timeline
                  </Link>
                  <Link
                    href="/forward-focus/compare"
                    className="ff-btn-secondary flex-1 py-2.5 text-[12px]"
                  >
                    Side by side
                  </Link>
                </div>
              </>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-slate">
              Photos are stored privately and are never shown to supporters, family members or
              administrators.
            </p>
          </section>
        </div>
      ) : null}
    </div>
  );
}
