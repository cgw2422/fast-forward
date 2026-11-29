'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ProgressBar } from '@/components/ui/ProgressRing';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

type Participant = {
  id: string;
  userId: string;
  name: string;
  isMe: boolean;
  paused: boolean;
  left: boolean;
  calorieGoal: number | null;
  daysLogged: number;
  habitRate: number;
  checkIns: number;
};

export function ChallengeDetailView({
  challengeId,
  name,
  description,
  isOwner,
  isMember,
  myPaused,
  myGoals,
  range,
  progress,
  participants,
}: {
  challengeId: string;
  name: string;
  description: string | null;
  isOwner: boolean;
  isMember: boolean;
  myPaused: boolean;
  myGoals: { calorieGoal: number | null; proteinGoal: number | null; habitGoalPerDay: number | null };
  range: string;
  progress: {
    totalDays: number;
    dayNumber: number;
    daysRemaining: number;
    progress: number;
    hasStarted: boolean;
    hasEnded: boolean;
  };
  participants: Participant[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [goals, setGoals] = useState({
    calorieGoal: myGoals.calorieGoal ? String(myGoals.calorieGoal) : '',
    proteinGoal: myGoals.proteinGoal ? String(myGoals.proteinGoal) : '',
    habitGoalPerDay: myGoals.habitGoalPerDay ? String(myGoals.habitGoalPerDay) : '',
  });
  const [invite, setInvite] = useState({ name: '', email: '', kind: 'PARTICIPANT' as 'PARTICIPANT' | 'SUPPORTER' });
  const [busy, setBusy] = useState(false);

  async function post(body: Record<string, unknown>, success?: string) {
    setBusy(true);
    const response = await fetch('/api/challenges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, id: challengeId }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      toast(data.error ?? 'Could not save', 'error');
      return null;
    }
    if (success) toast(success);
    router.refresh();
    return data;
  }

  const inviteLink = (code: string) =>
    typeof window === 'undefined' ? '' : `${window.location.origin}/signup?invite=${code}`;

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      <div className="ff-card">
        <div className="ff-label text-lime">
          {progress.hasEnded
            ? 'Challenge complete'
            : progress.hasStarted
              ? `Day ${progress.dayNumber} of ${progress.totalDays}`
              : 'Not started yet'}
        </div>
        {progress.hasStarted && !progress.hasEnded ? (
          <div className="mt-1 text-[2.4rem] font-black leading-none text-cream">
            {progress.daysRemaining}
            <span className="ml-2 text-base font-bold text-slate">days remaining</span>
          </div>
        ) : null}
        <ProgressBar value={progress.progress} className="mt-3" />
        <p className="mt-2 text-xs text-slate">{range}</p>
        {description ? <p className="mt-3 text-sm leading-relaxed text-cream/85">{description}</p> : null}
      </div>

      {isMember ? (
        <div className="flex gap-2">
          <button onClick={() => setGoalsOpen(true)} className="ff-btn-secondary flex-1 py-3 text-xs">
            My goals
          </button>
          <button
            onClick={() => post({ action: 'set_paused', paused: !myPaused }, myPaused ? 'Resumed' : 'Paused')}
            className="ff-btn-secondary flex-1 py-3 text-xs"
          >
            {myPaused ? 'Resume' : 'Pause my goals'}
          </button>
        </div>
      ) : (
        <button
          onClick={() => post({ action: 'join' }, 'Joined')}
          className="ff-btn-primary w-full py-3.5"
        >
          Join this challenge
        </button>
      )}

      {myPaused ? (
        <p className="px-1 text-xs text-slate">
          Your goals are paused — personal goals apply instead. Your history is untouched.
        </p>
      ) : null}

      {/* Participation, framed as consistency rather than a weight-loss ranking. */}
      <div className="ff-card">
        <div className="ff-label mb-3">Participants</div>
        <ul className="space-y-3">
          {participants.map((p) => (
            <li key={p.id} className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-midnight text-sm font-bold text-lime">
                {p.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-cream">
                    {p.name}
                    {p.isMe ? ' (you)' : ''}
                  </span>
                  {p.paused ? (
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold text-slate">
                      PAUSED
                    </span>
                  ) : null}
                  {p.left ? (
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold text-slate">
                      LEFT
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Chip>{p.daysLogged} days logged</Chip>
                  <Chip>{Math.round(p.habitRate * 100)}% habits</Chip>
                  <Chip>{p.checkIns} check-ins</Chip>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] text-slate">
          Shown by participation, not weight. Seeing someone&apos;s detailed health data still needs them to
          share it with you.
        </p>
      </div>

      {isOwner ? (
        <button onClick={() => setInviteOpen(true)} className="ff-btn-primary w-full py-3.5">
          + Invite someone
        </button>
      ) : null}

      <Link href={`/reports?challenge=${challengeId}`} className="ff-btn-secondary block w-full py-3 text-center text-xs">
        View progress report
      </Link>

      {/* ------------------------------------------------------- my goals */}
      <Sheet open={goalsOpen} onClose={() => setGoalsOpen(false)} title="My goals for this challenge">
        <div className="space-y-3">
          <div>
            <label className="ff-label mb-1.5 block">Daily calories</label>
            <input
              className="ff-input text-xl font-extrabold"
              type="number"
              inputMode="numeric"
              placeholder="Personal goal"
              value={goals.calorieGoal}
              onChange={(e) => setGoals({ ...goals, calorieGoal: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ff-label mb-1.5 block">Protein (g)</label>
              <input
                className="ff-input"
                type="number"
                placeholder="Optional"
                value={goals.proteinGoal}
                onChange={(e) => setGoals({ ...goals, proteinGoal: e.target.value })}
              />
            </div>
            <div>
              <label className="ff-label mb-1.5 block">Habits / day</label>
              <input
                className="ff-input"
                type="number"
                placeholder="Optional"
                value={goals.habitGoalPerDay}
                onChange={(e) => setGoals({ ...goals, habitGoalPerDay: e.target.value })}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate">
            Leave a field blank to fall back to your personal goal. These apply only inside this challenge.
          </p>
          <button
            disabled={busy}
            onClick={async () => {
              const num = (v: string) => (v.trim() === '' ? null : Number(v));
              if (
                await post(
                  {
                    action: 'set_goals',
                    calorieGoal: num(goals.calorieGoal),
                    proteinGoal: num(goals.proteinGoal),
                    habitGoalPerDay: num(goals.habitGoalPerDay),
                  },
                  'Goals updated'
                )
              ) {
                setGoalsOpen(false);
              }
            }}
            className="ff-btn-primary w-full py-3.5"
          >
            Save goals
          </button>
        </div>
      </Sheet>

      {/* --------------------------------------------------------- invite */}
      <Sheet
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setNewCode(null);
        }}
        title="Invite to this challenge"
      >
        {newCode ? (
          <div className="space-y-4">
            <p className="text-sm text-slate">Send them this link. It works once and expires in 14 days.</p>
            <code className="block select-all break-all rounded-xl bg-midnight px-4 py-3 text-xs font-bold text-lime">
              {inviteLink(newCode)}
            </code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(inviteLink(newCode));
                  toast('Link copied');
                } catch {
                  toast('Long-press the link to copy it', 'info');
                }
              }}
              className="ff-btn-primary w-full py-3"
            >
              Copy link
            </button>
            <button onClick={() => setNewCode(null)} className="ff-btn-ghost w-full text-xs">
              Invite someone else
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="ff-label mb-1.5 block">Their name</label>
              <input
                className="ff-input"
                value={invite.name}
                onChange={(e) => setInvite({ ...invite, name: e.target.value })}
                autoFocus
              />
            </div>
            <div>
              <label className="ff-label mb-2 block">Joining as</label>
              <div className="space-y-2">
                {(['PARTICIPANT', 'SUPPORTER'] as const).map((kind) => (
                  <button
                    key={kind}
                    onClick={() => setInvite({ ...invite, kind })}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      invite.kind === kind ? 'border-lime bg-lime/[0.08]' : 'border-white/10 bg-midnight'
                    }`}
                  >
                    <div className={`text-sm font-bold ${invite.kind === kind ? 'text-lime' : 'text-cream'}`}>
                      {kind === 'PARTICIPANT' ? 'Participant' : 'Supporter'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate">
                      {kind === 'PARTICIPANT'
                        ? 'Tracks their own health data and joins the challenge.'
                        : 'Follows and encourages. Sees only what you share.'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <button
              disabled={busy || !invite.name.trim()}
              onClick={async () => {
                const data = await post({
                  action: 'invite',
                  name: invite.name.trim(),
                  email: invite.email || undefined,
                  kind: invite.kind,
                });
                if (data?.code) setNewCode(data.code);
              }}
              className="ff-btn-primary w-full py-3.5"
            >
              Create invite
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate">
      {children}
    </span>
  );
}
