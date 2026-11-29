'use client';

import { useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { Sheet } from '@/components/ui/Sheet';

const CSV_TABLES: { value: string; label: string }[] = [
  { value: 'foodLog', label: 'Food log' },
  { value: 'weightEntries', label: 'Weigh-ins' },
  { value: 'waterEntries', label: 'Water' },
  { value: 'habitCompletions', label: 'Habit completions' },
  { value: 'checkIns', label: 'Daily check-ins' },
  { value: 'fasts', label: 'Fasts' },
  { value: 'walkEntries', label: 'Walks' },
  { value: 'workouts', label: 'Workouts' },
  { value: 'bloodPressure', label: 'Blood pressure' },
  { value: 'sleep', label: 'Sleep' },
  { value: 'glucose', label: 'Blood glucose' },
  { value: 'ketones', label: 'Ketones' },
  { value: 'measurements', label: 'Body measurements' },
  { value: 'ruckSessions', label: 'Rucks' },
  { value: 'progressPhotos', label: 'Progress photos (metadata)' },
  { value: 'timeline', label: 'Timeline' },
];

export function CsvExport() {
  const [table, setTable] = useState(CSV_TABLES[0]!.value);

  return (
    <div className="px-4 py-4">
      <p className="text-[12px] leading-relaxed text-slate">
        One table at a time, as a spreadsheet-ready CSV.
      </p>
      <div className="mt-3 flex gap-2">
        <select
          value={table}
          onChange={(e) => setTable(e.target.value)}
          aria-label="Table to export"
          className="ff-input flex-1 py-2.5"
        >
          {CSV_TABLES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <a href={`/api/export?format=csv&table=${table}`} download className="ff-btn-secondary shrink-0">
          CSV
        </a>
      </div>
    </div>
  );
}

export function DeleteAccount() {
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function deleteAccount() {
    setBusy(true);
    const response = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', confirm: confirmText, password }),
    });
    setBusy(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      toast(data?.error ?? 'Could not delete the account', 'error');
      return;
    }
    window.location.href = '/login';
  }

  return (
    <>
      <div className="px-4 py-4">
        <p className="text-[12px] leading-relaxed text-slate">
          Deleting your account removes every entry, photo and message addressed to you, along with
          anyone&apos;s access to your data. It cannot be undone, so export first if you want a copy.
        </p>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="ff-btn-danger mt-3 w-full py-3"
        >
          Delete my account
        </button>
      </div>

      <Sheet open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Delete your account">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-cream/85">
            This permanently deletes your account and everything in it. Type{' '}
            <span className="font-bold text-coral">DELETE MY ACCOUNT</span> to confirm.
          </p>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE MY ACCOUNT"
            aria-label="Confirmation"
            className="ff-input"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            aria-label="Password"
            className="ff-input"
          />
          <button
            type="button"
            disabled={busy || confirmText !== 'DELETE MY ACCOUNT' || password.length === 0}
            onClick={deleteAccount}
            className="ff-btn-danger w-full py-3"
          >
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </Sheet>
    </>
  );
}
