'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LogoMark, Wordmark, Tagline } from '@/components/brand/Logo';

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError('Those passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    const response = await fetch('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? 'Could not reset the password');
      return;
    }
    setDone(true);
    setTimeout(() => router.push('/login'), 1800);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-14">
      <div className="flex items-center gap-3">
        <LogoMark size={48} />
        <Wordmark className="min-w-0 flex-1" />
      </div>
      <Tagline className="mt-4" />

      {!token ? (
        <div className="mt-8 rounded-2xl border border-coral/30 bg-coral/[0.08] p-4">
          <p className="text-sm font-semibold text-coral">This reset link is incomplete.</p>
          <p className="mt-1 text-xs text-slate">Ask an administrator to generate a fresh one.</p>
        </div>
      ) : done ? (
        <div className="mt-8 rounded-2xl border border-mint/30 bg-mint/[0.08] p-4">
          <p className="text-sm font-semibold text-mint">Password updated.</p>
          <p className="mt-1 text-xs text-slate">
            You have been signed out everywhere else. Taking you to sign in…
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-3">
          <h1 className="text-lg font-extrabold text-cream">Choose a new password</h1>
          <input
            className="ff-input"
            type="password"
            placeholder="New password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
          <input
            className="ff-input"
            type="password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
          />
          {error ? (
            <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm font-medium text-coral">{error}</p>
          ) : null}
          <button disabled={busy} type="submit" className="ff-btn-primary w-full py-4 text-base">
            {busy ? 'Saving…' : 'Set new password'}
          </button>
        </form>
      )}

      <p className="pt-6 text-center text-sm text-slate">
        <Link href="/login" className="font-bold text-lime">
          Back to sign in
        </Link>
      </p>
    </main>
  );
}
