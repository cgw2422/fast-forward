'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BarSeries, CalendarHeatmap, LineSeries, StatRing, StatTile } from '@/components/charts';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Icon } from '@/components/ui/Icon';
import type { Recap, RecapSection } from '@/lib/recap';
import { NextWeekFocus } from '@/components/recap/NextWeekFocus';
import { RecapShare } from '@/components/recap/RecapShare';

/**
 * The recap, one card at a time.
 *
 * Swipe or tap through it, or skip straight to the whole thing on one page.
 * Figures count up when their card arrives, which is the only animation here
 * that is not a fade — anything more would get tiring by the fourth week.
 */
export function RecapStory({
  recap,
  focus,
  intention,
  previousIntention,
  displayName,
}: {
  recap: Recap;
  focus: string[];
  intention: string | null;
  previousIntention: { label: string; text: string } | null;
  displayName: string;
}) {
  const [index, setIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const slides: { key: string; node: React.ReactNode }[] = [
    { key: 'cover', node: <Cover recap={recap} name={displayName} /> },
    ...recap.sections.map((section) => ({
      key: section.kind,
      node: <SectionCard section={section} />,
    })),
    {
      key: 'focus',
      node: (
        <NextWeekFocus
          weekStart={recap.weekStart}
          focus={focus}
          intention={intention}
          previousIntention={previousIntention}
        />
      ),
    },
    { key: 'share', node: <RecapShare recap={recap} displayName={displayName} /> },
  ];

  const total = slides.length;
  const go = (next: number) => setIndex(Math.max(0, Math.min(total - 1, next)));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') go(index + 1);
      if (event.key === 'ArrowLeft') go(index - 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (showAll) {
    return (
      <div className="animate-fade-up space-y-3 pb-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-bold text-cream">The whole week</h2>
          <button onClick={() => setShowAll(false)} className="text-[12px] font-bold text-lime">
            Back to the cards
          </button>
        </div>
        <Cover recap={recap} name={displayName} />
        {recap.sections.map((section) => (
          <SectionCard key={section.kind} section={section} />
        ))}
        <NextWeekFocus
          weekStart={recap.weekStart}
          focus={focus}
          intention={intention}
          previousIntention={previousIntention}
        />
        <RecapShare recap={recap} displayName={displayName} />
      </div>
    );
  }

  return (
    <div className="animate-fade-up pb-6">
      {/* Progress pips, the way a story does it. */}
      <div className="mb-2.5 flex gap-1">
        {slides.map((slide, position) => (
          <button
            key={slide.key}
            onClick={() => go(position)}
            aria-label={`Card ${position + 1} of ${total}`}
            className={`h-1 flex-1 rounded-full transition ${
              position <= index ? 'bg-lime' : 'bg-hairline/[0.14]'
            }`}
          />
        ))}
      </div>

      <div
        onTouchStart={(event) => {
          touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        }}
        onTouchEnd={(event) => {
          if (!touch.current) return;
          const dx = event.changedTouches[0].clientX - touch.current.x;
          const dy = event.changedTouches[0].clientY - touch.current.y;
          // Horizontal intent only, so a vertical scroll never flips the card.
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
          touch.current = null;
        }}
        className="min-h-[60vh]"
      >
        <div key={slides[index].key} className="animate-fade-up">
          {slides[index].node}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={() => go(index - 1)}
          disabled={index === 0}
          aria-label="Previous"
          className="ff-btn-secondary px-4 py-3 disabled:opacity-40"
        >
          <Icon name="chevronLeft" size={16} />
        </button>
        {index < total - 1 ? (
          <button onClick={() => go(index + 1)} className="ff-btn-primary flex-1 py-3 text-[13px]">
            Next
          </button>
        ) : (
          <Link href="/progress" className="ff-btn-primary flex-1 py-3 text-center text-[13px]">
            Done
          </Link>
        )}
      </div>

      <button
        onClick={() => setShowAll(true)}
        className="mt-2 w-full py-2 text-[12px] font-bold text-slate transition hover:text-cream"
      >
        Skip to the full summary
      </button>
    </div>
  );
}

/* ----------------------------------------------------------------- cover */

function Cover({ recap, name }: { recap: Recap; name: string }) {
  return (
    <section className="ff-card relative overflow-hidden border-lime/25 bg-lime/[0.05] py-8 text-center">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-lime/15 text-lime">
        <Icon name="sparkle" size={24} />
      </div>
      <p className="ff-label text-lime">{recap.label}</p>
      <h1 className="mt-1 text-[30px] font-black leading-tight tracking-tight text-cream">
        {recap.headline}
      </h1>
      <p className="mx-auto mt-2 max-w-[22rem] text-[13px] leading-relaxed text-slate">
        {recap.subhead}
      </p>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-slate">
        {name}&apos;s week
      </p>
      {!recap.complete ? (
        <p className="mx-auto mt-3 max-w-[20rem] rounded-xl border border-hairline/[0.12] px-3 py-2 text-[11px] leading-relaxed text-slate">
          This week is still running, so these numbers will keep moving until Sunday is over.
        </p>
      ) : null}
    </section>
  );
}

/* --------------------------------------------------------------- numbers */

/** A figure that counts up once, when its card appears. */
function CountUp({ value, places = 0 }: { value: number; places?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const steps = 22;
    const tick = () => {
      frame += 1;
      // Ease out, so it slows into the real number rather than stopping dead.
      const progress = 1 - Math.pow(1 - frame / steps, 3);
      setShown(value * progress);
      if (frame < steps) requestAnimationFrame(tick);
      else setShown(value);
    };
    const id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <>{shown.toFixed(places)}</>;
}

function Big({ value, unit, places = 0 }: { value: number | null; unit?: string; places?: number }) {
  if (value === null) return <span className="text-[28px] font-black text-slate">—</span>;
  return (
    <span className="text-[30px] font-black leading-none tabular-nums text-cream">
      <CountUp value={value} places={places} />
      {unit ? <span className="ml-1 text-[13px] font-bold text-slate">{unit}</span> : null}
    </span>
  );
}

function TrendLine({ trend }: { trend: { text: string } | null }) {
  if (!trend) return null;
  return <p className="mt-1.5 text-[11px] text-slate">{trend.text}</p>;
}

/* -------------------------------------------------------------- sections */

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ff-card">
      <h2 className="ff-label mb-2.5">{title}</h2>
      {children}
    </section>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 rounded-xl border border-hairline/[0.1] bg-midnight px-3 py-2.5 text-[12px] leading-relaxed text-cream">
      {children}
    </p>
  );
}

function SectionCard({ section }: { section: RecapSection }) {
  if (section.kind === 'weight') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Started" value={d.startKg ?? '—'} hint={d.unit} />
          <StatTile label="Ended" value={d.endKg ?? '—'} hint={d.unit} />
          <StatTile
            label="This week"
            value={d.weekChange === null ? '—' : `${d.weekChange > 0 ? '+' : ''}${d.weekChange}`}
            hint={d.unit}
            tone={d.weekChange !== null && d.weekChange < 0 ? 'good' : 'default'}
          />
          <StatTile
            label="Since starting"
            value={d.totalChange === null ? '—' : `${d.totalChange > 0 ? '+' : ''}${d.totalChange}`}
            hint={d.unit}
            tone={d.totalChange !== null && d.totalChange < 0 ? 'good' : 'default'}
          />
        </div>
        {d.nextMilestone ? (
          <div className="mt-3">
            <div className="mb-1 flex items-baseline justify-between text-[11px]">
              <span className="font-bold text-cream">Next milestone at {d.nextMilestone.at}</span>
              <span className="text-slate">{d.nextMilestone.toGo} to go</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
              <div
                className="h-full rounded-full bg-lime transition-[width] duration-700"
                style={{ width: `${Math.round(d.nextMilestone.fraction * 100)}%` }}
              />
            </div>
          </div>
        ) : null}
        {d.weighIns >= 2 ? (
          <div className="mt-3">
            <LineSeries
              data={d.series.map((point) => ({ label: point.date.slice(5), value: point.value }))}
              category="weight"
              unit={d.unit}
              name="Weight"
              height={150}
            />
          </div>
        ) : null}
        {d.paceNote ? (
          <p className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-cream">
            {d.paceNote}
          </p>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'nutrition') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="flex items-center gap-4">
          <div>
            <div className="ff-label mb-0.5">Average day</div>
            <Big value={d.averageCalories} unit="cal" />
            <TrendLine trend={d.comparison} />
          </div>
          <div className="ml-auto text-right">
            <div className="ff-label mb-0.5">Protein</div>
            <Big value={d.averageProtein} unit="g" />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <StatTile label="Days logged" value={d.daysLogged} hint="of 7" />
          <StatTile
            label="Days within goal"
            value={d.daysWithinCalorieGoal ?? '—'}
            hint={d.calorieGoal ? `goal ${d.calorieGoal} cal` : undefined}
          />
        </div>
        {d.daysLogged > 0 ? (
          <div className="mt-3">
            <BarSeries
              data={d.series.map((point) => ({ label: point.date.slice(5), value: point.calories }))}
              category="calories"
              unit="cal"
              name="Calories"
              goal={d.calorieGoal}
              height={140}
            />
          </div>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'hydration') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="flex items-center gap-4">
          <StatRing
            value={d.daysLogged > 0 ? d.daysAtGoal / 7 : 0}
            label="At goal"
            primary={`${d.daysAtGoal}/7`}
            secondary="days"
            category="water"
            size={84}
            stroke={8}
          />
          <div className="min-w-0 flex-1">
            <div className="ff-label mb-0.5">Total this week</div>
            <Big value={d.totalMl} unit={d.unit} />
            <p className="mt-1 text-[11px] text-slate">
              {d.averageMl === null ? 'Nothing logged' : `${d.averageMl} ${d.unit} a day on average`}
            </p>
            <TrendLine trend={d.comparison} />
          </div>
        </div>
        {d.electrolyteServings !== null ? (
          <p className="mt-2.5 text-[11px] text-slate">
            {d.electrolyteServings} electrolyte servings this week.
          </p>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'movement') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="ff-label mb-0.5">Minutes moving</div>
        <Big value={d.totalWalkMinutes} unit="min" />
        <TrendLine trend={d.comparison} />
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Workouts" value={d.totalWorkouts} />
          <StatTile label="Days at goal" value={d.daysAtGoal} hint={`of ${d.daysLogged} logged`} />
          <StatTile label="Steps" value={d.totalSteps === null ? '—' : d.totalSteps.toLocaleString()} />
          <StatTile label="Rucking" value={d.totalRuckMinutes || '—'} hint="min" />
        </div>
        {d.mostActiveDay ? (
          <p className="mt-2.5 text-[11px] text-slate">
            Most active day: {d.mostActiveDay.date} with {d.mostActiveDay.minutes} minutes.
          </p>
        ) : null}
        {d.records.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {d.records.map((record) => (
              <span
                key={record.label}
                className="rounded-full border border-hairline/[0.12] px-2.5 py-1 text-[10px] font-bold text-slate"
              >
                {record.label}: <span className="text-cream">{record.value}</span>
              </span>
            ))}
          </div>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'pacts') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="space-y-3">
          {d.pacts.map((pact) => (
            <div key={pact.id} className="rounded-xl border border-hairline/[0.1] bg-midnight p-2.5">
              <div className="flex items-center gap-2.5">
                <Goblin size={36} mood={pact.keptDays === 7 ? 'defeated' : 'smug'} style={pact.goblinStyle as GoblinStyle} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-extrabold text-cream">{pact.name}</div>
                  <div className="text-[11px] text-slate">
                    {pact.keptDays} of {pact.recordedDays || 7} days kept · {pact.currentStreak} day
                    streak · best {pact.longestStreak}
                  </div>
                </div>
                {pact.savedThisWeek ? (
                  <span className="shrink-0 text-[12px] font-bold text-lime">
                    ${Math.round(pact.savedThisWeek)}
                  </span>
                ) : null}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-1">
                {pact.week.map((day) => (
                  <span
                    key={day.date}
                    title={day.date}
                    className="h-3 rounded"
                    style={{
                      backgroundColor:
                        day.status === 'kept'
                          ? 'rgb(var(--c-lime))'
                          : day.status === 'limit'
                            ? 'rgb(var(--c-mint))'
                            : day.status === 'slip'
                              ? 'rgb(var(--c-coral))'
                              : 'rgb(var(--c-hairline) / 0.1)',
                    }}
                  />
                ))}
              </div>
              {pact.milestones.length > 0 ? (
                <p className="mt-2 text-[11px] font-bold text-lime">
                  {pact.milestones.map((milestone) => milestone.label).join(' · ')}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        {d.totalSavedEver ? (
          <p className="mt-2.5 text-[11px] text-slate">
            ${d.totalSavedEver} saved since you started keeping these.
          </p>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'votes') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="flex items-center gap-4">
          <StatRing
            value={(d.percent ?? 0) / 100}
            label="Of the week"
            primary={d.percent === null ? '—' : `${d.percent}%`}
            secondary={`${d.votesCompleted}/${d.votesPossible}`}
            category="habits"
            size={88}
            stroke={8}
          />
          <div className="min-w-0 flex-1">
            {d.bestDay ? (
              <p className="text-[11px] text-slate">
                Best day: <span className="font-bold text-cream">{d.bestDay.date}</span> at{' '}
                {d.bestDay.percent}%.
              </p>
            ) : null}
            <TrendLine trend={d.comparison} />
          </div>
        </div>

        {d.heatmap.some((day) => day.possible > 0) ? (
          <div className="mt-3">
            <CalendarHeatmap
              days={d.heatmap.map((day) => ({
                date: day.date,
                label: day.date,
                level:
                  day.possible === 0
                    ? 0
                    : day.percent === null
                      ? 0
                      : day.percent >= 100
                        ? 4
                        : day.percent >= 66
                          ? 3
                          : day.percent >= 33
                            ? 2
                            : 1,
                detail: `${day.done} of ${day.possible}`,
              }))}
              category="habits"
              cell={22}
              legend={['None', 'All']}
            />
          </div>
        ) : null}

        {d.strongest.length > 0 ? (
          <div className="mt-3">
            <div className="ff-label mb-1">Most consistent</div>
            {d.strongest.map((habit) => (
              <div key={habit.name} className="flex items-baseline justify-between text-[12px]">
                <span className="text-cream">{habit.name}</span>
                <span className="font-bold tabular-nums text-mint">
                  {habit.done}/{habit.possible}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {d.needsAttention.length > 0 ? (
          <div className="mt-2.5">
            <div className="ff-label mb-1">Could use more attention</div>
            {d.needsAttention.map((habit) => (
              <div key={habit.name} className="flex items-baseline justify-between text-[12px]">
                <span className="text-cream">{habit.name}</span>
                <span className="font-bold tabular-nums text-slate">
                  {habit.done}/{habit.possible}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <Message>{d.message}</Message>
      </Shell>
    );
  }

  if (section.kind === 'community') {
    const d = section.data;
    return (
      <Shell title={section.title}>
        <div className="grid grid-cols-2 gap-2">
          <StatTile label="Cheers received" value={d.received} />
          <StatTile label="Cheers given" value={d.given} />
        </div>
        {d.from.length > 0 ? (
          <p className="mt-2.5 text-[11px] text-slate">From {d.from.join(', ')}.</p>
        ) : null}
        <Message>{d.message}</Message>
      </Shell>
    );
  }

  const d = section.data;
  return (
    <Shell title={section.title}>
      {d.milestones.length === 0 && d.achievements.length === 0 && d.improvements.length === 0 ? (
        <p className="text-[12px] leading-relaxed text-slate">
          Nothing unlocked this week. Badges arrive on their own; the showing up is the part that
          moves anything.
        </p>
      ) : (
        <ul className="space-y-2">
          {[...d.milestones, ...d.achievements].map((item) => (
            <li key={item.label} className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-lime/15 text-lime">
                <Icon name="trophy" size={14} />
              </span>
              <span className="min-w-0 flex-1 text-[13px] font-bold text-cream">{item.label}</span>
              <span className="shrink-0 text-[10px] text-slate">{item.when}</span>
            </li>
          ))}
          {d.improvements.map((line) => (
            <li key={line} className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-mint/15 text-mint">
                <Icon name="chart" size={14} />
              </span>
              <span className="text-[12px] text-cream">{line}</span>
            </li>
          ))}
        </ul>
      )}
      {d.records.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {d.records.map((record) => (
            <span
              key={record.label}
              className="rounded-full border border-hairline/[0.12] px-2.5 py-1 text-[10px] font-bold text-slate"
            >
              {record.label}: <span className="text-cream">{record.value}</span>
            </span>
          ))}
        </div>
      ) : null}
      <Message>{d.message}</Message>
    </Shell>
  );
}
