'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogoMark, Wordmark, Tagline } from '@/components/brand/Logo';

const BENEFITS = [
  { icon: '⚡', title: 'Build better habits.' },
  { icon: '❤️', title: 'More energy for what matters.' },
  { icon: '👨‍👦', title: 'Be there for the moments.' },
];

export function AuthForm({
  mode,
  invite,
  inviteProblem,
}: {
  mode: 'login' | 'signup';
  invite?: { code: string; ownerName: string; name: string; role: string; kind?: string } | null;
  inviteProblem?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(invite?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignup = mode === 'signup';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const response = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        isSignup ? { email, password, name, timezone, inviteCode: invite?.code } : { email, password }
      ),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error ?? 'Something went wrong');
      setBusy(false);
      return;
    }

    // Signing in with an invitation in hand goes to the invitation, not to
    // the dashboard: the code is why they are here.
    if (!isSignup && invite?.code) {
      router.push(`/invitations?code=${encodeURIComponent(invite.code)}`);
    } else {
      router.push(invite && invite.kind !== 'PARTICIPANT' ? '/community' : '/today');
    }
    router.refresh();
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between px-6 pb-10 pt-14">
      <div className="animate-fade-up">
        <div className="flex items-center gap-3">
          <LogoMark size={48} />
          <Wordmark className="min-w-0 flex-1" />
        </div>
        <Tagline className="mt-4" />

        {inviteProblem ? (
          <div className="mt-6 rounded-2xl border border-coral/30 bg-coral/[0.08] p-4">
            <p className="text-sm font-semibold text-coral">{inviteProblem}</p>
            <p className="mt-1 text-xs text-slate">Ask whoever invited you to send a fresh link.</p>
          </div>
        ) : null}

        {invite ? (
          <div className="mt-6 rounded-2xl border border-lime/25 bg-lime/[0.07] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lime">You&apos;ve been invited</p>
            <p className="mt-1.5 text-[15px] font-semibold text-cream">
              {invite.kind === 'PARTICIPANT'
                ? `${invite.ownerName} invited you to track alongside them.`
                : `${invite.ownerName} wants you to follow their progress.`}
            </p>
            <p className="mt-1 text-xs text-slate">
              {invite.kind === 'PARTICIPANT'
                ? 'You\u2019ll track your own health data and share only what you choose.'
                : 'You\u2019ll see what they choose to share \u2014 and you can cheer them on.'}
            </p>
          </div>
        ) : null}

        <ul className="mt-8 space-y-4">
          {(invite ? BENEFITS.slice(1) : BENEFITS).map((b) => (
            <li key={b.title} className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-raised text-base">{b.icon}</span>
              <span className="text-[15px] font-semibold text-cream">{b.title}</span>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={submit} className="mt-10 space-y-3">
        {isSignup ? (
          <input
            className="ff-input"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        ) : null}
        <input
          className="ff-input"
          type="email"
          inputMode="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <input
          className="ff-input"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          required
        />

        {error ? (
          <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm font-medium text-coral">{error}</p>
        ) : null}

        <button type="submit" disabled={busy} className="ff-btn-primary w-full py-4 text-base">
          {busy ? 'One sec…' : isSignup ? 'Create account' : "Let's Go ⏩"}
        </button>

        <p className="pt-2 text-center text-sm text-slate">
          {isSignup ? (
            <>
              Already have an account?{' '}
              {/* The code travels with them, so signing in still redeems it. */}
              <Link
                href={invite?.code ? `/login?invite=${encodeURIComponent(invite.code)}` : '/login'}
                className="font-bold text-lime"
              >
                Sign in
              </Link>
            </>
          ) : invite ? (
            'Sign in and the invitation is waiting for you.'
          ) : (
            'Fast Forward is invite-only. Ask someone to send you a link.'
          )}
        </p>
        <p className="pt-3 text-center text-xs text-slate">
          A healthier you for a more awesome tomorrow.
        </p>
      </form>
    </main>
  );
}
