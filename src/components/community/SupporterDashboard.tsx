'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { ProgressBar } from '@/components/ui/ProgressRing';
import { ENCOURAGEMENT_PRESETS } from '@/lib/encouragement';

/**
 * Somebody else's dashboard, as a supporter sees it.
 *
 * Read-only by construction: there is nothing here that writes to their data,
 * and the only thing this page can send is encouragement. Everything shown
 * was granted by them and resolved server-side; a section they did not share
 * is simply absent rather than locked.
 */

export type SupporterDashboardData = {
  person: { id: string; name: string; firstName: string; username: string | null; avatarKey: string | null };
  pacts: {
    id: string;
    name: string;
    goblinName: string;
    goblinStyle: string;
    currentStreak: number;
    longestStreak: number;
    goalSentence: string;
    unitOfTime: 'day' | 'week';
    recordedToday: boolean;
    /** How the week went, oldest first: one entry per day. */
    week: { label: string; state: 'kept' | 'limit' | 'slip' | 'none' }[];
    /** Days met out of days recorded, over the last four weeks. */
    consistency: { met: number; recorded: number } | null;
    milestones: { id: string; label: string; when: string }[];
  }[];
  achievements: { id: string; label: string; when: string }[];
  votes: { cast: number; total: number } | null;
  habits: { id: string; name: string; done: boolean }[];
  walkMinutes: number | null;
  /** Their latest ruck, where rucking is shared. */
  ruck: { pack: string; distance: string | null; duration: number; when: string } | null;
  /** The challenge they are in, which everybody in it already knows about. */
  challengeDay: string | null;
  updates: { id: string; body: string; when: string }[];
  sent: { id: string; body: string; when: string; acknowledged: string | null }[];
  theySent: { id: string; body: string; when: string }[];
  /** What they chose to share, named, for the footer note. */
  shares: string[];
  since: string | null;
};

const DOT: Record<string, string> = {
  kept: 'bg-lime',
  limit: 'bg-mint/70',
  slip: 'bg-coral/60',
  none: 'bg-hairline/[0.08]',
};

export function SupporterDashboard({ data }: { data: SupporterDashboardData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState('');

  async function encourage(body: string) {
    setBusy(true);
    const response = await fetch('/api/family/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerId: data.person.id, body, kind: 'ENCOURAGEMENT' }),
    });
    setBusy(false);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(result?.error ?? 'Could not send that', 'error');
      return;
    }
    toast(`Sent to ${data.person.firstName}`);
    setSending(false);
    setCustom('');
    router.refresh();
  }

  const nothingShared =
    data.pacts.length === 0 &&
    data.achievements.length === 0 &&
    data.votes === null &&
    data.walkMinutes === null &&
    data.updates.length === 0;

  return (
    <div className="animate-fade-up space-y-3 pb-4">
      {/* ------------------------------------------------------- who */}
      <header className="ff-card flex items-center gap-3">
        <Avatar
          name={data.person.name}
          userId={data.person.id}
          avatarKey={data.person.avatarKey}
          size={52}
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[20px] font-extrabold tracking-tight text-cream">
            {data.person.firstName}
          </h1>
          {data.person.username ? (
            <p className="truncate text-[11px] text-slate">@{data.person.username}</p>
          ) : null}
          <p className="text-[11px] text-slate">
            {data.since ? `You have followed them since ${data.since}` : 'You follow them'}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-hairline/[0.08] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate">
          View only
        </span>
      </header>

      {data.challengeDay ? (
        <div className="ff-card border-lime/25 bg-lime/[0.05] py-2.5 text-center">
          <span className="text-[12px] font-bold text-lime">{data.challengeDay}</span>
        </div>
      ) : null}

      {/* ------------------------------------------- encouragement first */}
      <button
        onClick={() => setSending(true)}
        className="ff-btn-primary w-full py-4 text-base"
      >
        Send encouragement
      </button>

      {nothingShared ? (
        <div className="ff-card text-center">
          <p className="text-[13px] leading-relaxed text-slate">
            {data.person.firstName} has not shared anything yet. That is theirs to choose — and
            you can still cheer them on.
          </p>
        </div>
      ) : null}

      {/* ----------------------------------------------------- their pacts */}
      {data.pacts.map((pact) => (
        <section key={pact.id} className="ff-card">
          <div className="flex items-center gap-3">
            <Goblin size={56} mood="smug" style={pact.goblinStyle as GoblinStyle} />
            <div className="min-w-0 flex-1">
              <div className="ff-label text-lime">{pact.goblinName}</div>
              <div className="text-[2rem] font-black leading-none tabular-nums text-cream">
                {pact.currentStreak}
                <span className="ml-1.5 text-sm font-bold text-slate">
                  {pact.unitOfTime}
                  {pact.currentStreak === 1 ? '' : 's'}
                </span>
              </div>
              <p className="truncate text-[12px] font-semibold text-cream">{pact.name}</p>
              <p className="text-[11px] text-slate">{pact.goalSentence}</p>
            </div>
            {pact.recordedToday ? (
              <span className="shrink-0 text-mint" title="Recorded today">
                <Icon name="check" size={16} />
              </span>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1">
            {pact.week.map((day, index) => (
              <div key={`${pact.id}-${index}`} className="flex flex-col items-center gap-0.5">
                <span className="text-[8px] font-bold uppercase text-slate">{day.label}</span>
                <span className={`h-3.5 w-full rounded ${DOT[day.state]}`} />
              </div>
            ))}
          </div>

          {pact.consistency && pact.consistency.recorded > 0 ? (
            <div className="mt-3">
              <div className="mb-1 flex items-baseline justify-between">
                <span className="ff-label">Last four weeks</span>
                <span className="text-[11px] font-bold text-cream">
                  {pact.consistency.met} of {pact.consistency.recorded} recorded{' '}
                  {pact.unitOfTime}s
                </span>
              </div>
              <ProgressBar
                value={pact.consistency.met / pact.consistency.recorded}
                color="#C7F43D"
              />
            </div>
          ) : null}

          {pact.milestones.length > 0 ? (
            <ul className="mt-3 space-y-1.5 border-t border-hairline/[0.07] pt-2.5">
              {pact.milestones.map((milestone) => (
                <li key={milestone.id} className="flex items-center gap-2 text-[12px]">
                  <span>🏅</span>
                  <span className="flex-1 font-semibold text-cream">{milestone.label}</span>
                  <span className="text-[10px] text-slate">{milestone.when}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}

      {/* -------------------------------------------------- today, shared */}
      {data.votes || (data.walkMinutes !== null && data.walkMinutes > 0) ? (
        <div className="grid grid-cols-2 gap-2">
          {data.votes ? (
            <div className="ff-card py-3">
              <div className="ff-label">Today&apos;s votes</div>
              <div className="mt-0.5 text-xl font-extrabold tabular-nums text-cream">
                {data.votes.cast} of {data.votes.total}
              </div>
            </div>
          ) : null}
          {data.walkMinutes !== null && data.walkMinutes > 0 ? (
            <div className="ff-card py-3">
              <div className="ff-label">Walked today</div>
              <div className="mt-0.5 text-xl font-extrabold tabular-nums text-cream">
                {data.walkMinutes} min
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {data.ruck ? (
        <section className="ff-card">
          <div className="ff-label mb-1 text-lime">Pack It Forward</div>
          <p className="text-[14px] font-bold text-cream">
            {data.ruck.pack} pack · {data.ruck.duration} min
            {data.ruck.distance ? ` · ${data.ruck.distance}` : ''}
          </p>
          <p className="text-[11px] text-slate">{data.ruck.when}</p>
        </section>
      ) : null}

      {data.habits.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2">Their tiny wins today</div>
          <ul className="space-y-1.5">
            {data.habits.map((habit) => (
              <li key={habit.id} className="flex items-center gap-2 text-[13px]">
                <span className={habit.done ? 'text-mint' : 'text-slate'}>
                  <Icon name={habit.done ? 'check' : 'close'} size={13} />
                </span>
                <span className={habit.done ? 'text-cream' : 'text-slate'}>{habit.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------------------ their wins */}
      {data.achievements.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2">Achievements</div>
          <ul className="space-y-1.5">
            {data.achievements.map((achievement) => (
              <li key={achievement.id} className="flex items-center gap-2 text-[12px]">
                <span>🏆</span>
                <span className="flex-1 font-semibold text-cream">{achievement.label}</span>
                <span className="text-[10px] text-slate">{achievement.when}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.updates.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2">What they have shared</div>
          <ul className="space-y-2">
            {data.updates.map((update) => (
              <li key={update.id} className="rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2">
                <p className="text-[13px] leading-relaxed text-cream">{update.body}</p>
                <p className="mt-1 text-[10px] text-slate">{update.when}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------- what you have sent */}
      {data.sent.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2">What you have sent</div>
          <ul className="space-y-2">
            {data.sent.map((note) => (
              <li key={note.id} className="rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2">
                <p className="text-[13px] font-semibold leading-relaxed text-cream">
                  &ldquo;{note.body}&rdquo;
                </p>
                <p className="mt-1 text-[10px] text-slate">
                  {note.when}
                  {note.acknowledged ? ` · they said ${note.acknowledged}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.theySent.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2">What they sent you</div>
          <ul className="space-y-2">
            {data.theySent.map((note) => (
              <li key={note.id} className="rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2">
                <p className="text-[13px] font-semibold leading-relaxed text-cream">
                  &ldquo;{note.body}&rdquo;
                </p>
                <p className="mt-1 text-[10px] text-slate">{note.when}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="px-1 text-[11px] leading-relaxed text-slate">
        {data.shares.length > 0
          ? `${data.person.firstName} shares: ${data.shares.join(', ')}. `
          : ''}
        Their weight, progress photos, food, vitals and journal are private and are never shown
        here, whatever is shared.
      </p>

      <Link href="/community" className="ff-btn-secondary block w-full py-3 text-center">
        Manage this connection
      </Link>

      {/* ---------------------------------------------- the encouragement */}
      <Sheet
        open={sending}
        onClose={() => setSending(false)}
        title={`Cheer on ${data.person.firstName}`}
      >
        <div className="space-y-3">
          <div className="grid gap-2">
            {ENCOURAGEMENT_PRESETS.map((preset) => (
              <button
                key={preset}
                disabled={busy}
                onClick={() => encourage(preset)}
                className="rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3 text-left text-[14px] font-semibold text-cream transition active:scale-[0.99] disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>
          <div>
            <span className="ff-label mb-1.5 block">Or say it your way</span>
            <textarea
              className="ff-input min-h-[4.5rem] resize-none"
              placeholder="Something only you would say."
              aria-label="Your own message"
              maxLength={300}
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
            />
            <button
              disabled={busy || !custom.trim()}
              onClick={() => encourage(custom)}
              className="ff-btn-primary mt-2 w-full py-3.5 disabled:opacity-40"
            >
              Send it
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
