'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SettingsGroup, Row } from './Controls';
import { useToast } from '@/components/ui/Toast';

/** A short list covering the common US zones plus whatever the device reports. */
function timezoneOptions(current: string): string[] {
  const base = [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Phoenix',
    'America/Los_Angeles',
    'America/Anchorage',
    'Pacific/Honolulu',
    'UTC',
  ];
  const detected = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;
  return Array.from(new Set([current, detected, ...base].filter(Boolean) as string[]));
}

export function ProfileSettings({
  name,
  email,
  timezone,
  username,
  discoverable,
  findableByEmail,
}: {
  name: string;
  email: string;
  timezone: string;
  /** Their handle, or null when they have not chosen one. */
  username: string | null;
  discoverable: boolean;
  findableByEmail: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [draftName, setDraftName] = useState(name);
  const [draftTz, setDraftTz] = useState(timezone);
  const [handle, setHandle] = useState(username ?? '');
  const [findable, setFindable] = useState({ discoverable, findableByEmail });
  const [busy, setBusy] = useState(false);

  /** Discoverability saves on the spot: it is a switch, not a form. */
  async function setFinding(change: Partial<typeof findable>) {
    const next = { ...findable, ...change };
    setFindable(next);
    const response = await fetch('/api/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_discoverability', ...change }),
    });
    if (!response.ok) {
      setFindable(findable);
      toast('Could not save that', 'error');
      return;
    }
    router.refresh();
  }

  async function saveHandle() {
    setBusy(true);
    const response = await fetch('/api/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_username', username: handle.trim() || null }),
    });
    setBusy(false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not save that', 'error');
      return;
    }
    setHandle(data.username ?? '');
    toast(data.username ? 'Handle saved' : 'Handle removed');
    router.refresh();
  }

  async function save() {
    setBusy(true);
    const response = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'profile', name: draftName.trim(), timezone: draftTz }),
    });
    setBusy(false);
    if (response.ok) {
      toast('Profile saved');
      router.refresh();
    } else {
      toast('Could not save', 'error');
    }
  }

  return (
    <div className="animate-fade-up pb-4">
      <SettingsGroup title="You">
        <Row>
          <div className="flex-1 text-sm font-semibold text-cream">Name</div>
          <input
            className="w-40 rounded-lg border border-white/10 bg-midnight px-3 py-2 text-right text-sm font-semibold text-cream outline-none focus:border-lime/60"
            value={draftName}
            aria-label="Name"
            onChange={(e) => setDraftName(e.target.value)}
          />
        </Row>
        <Row>
          <div className="flex-1 text-sm font-semibold text-cream">Email</div>
          <span className="truncate text-sm text-slate">{email}</span>
        </Row>
        <Row>
          <div className="flex-1 text-sm font-semibold text-cream">Time zone</div>
          <select
            value={draftTz}
            aria-label="Time zone"
            onChange={(e) => setDraftTz(e.target.value)}
            className="max-w-[10rem] rounded-lg border border-white/10 bg-midnight px-3 py-2 text-sm font-semibold text-cream outline-none focus:border-lime/60"
          >
            {timezoneOptions(timezone).map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </Row>
      </SettingsGroup>

      <p className="mt-3 px-1 text-[11px] leading-relaxed text-slate">
        Your time zone decides when days roll over and when reminder windows open — worth getting right if you travel.
      </p>

      <SettingsGroup title="Being found">
        <Row>
          <div className="flex-1">
            <div className="text-sm font-semibold text-cream">Handle</div>
            <div className="text-[11px] text-slate">How people search for you</div>
          </div>
          <input
            className="w-36 rounded-lg border border-white/10 bg-midnight px-3 py-2 text-right text-sm font-semibold text-cream outline-none focus:border-lime/60"
            value={handle}
            placeholder="optional"
            aria-label="Handle"
            autoCapitalize="none"
            onChange={(event) => setHandle(event.target.value)}
            onBlur={() => {
              if ((handle.trim() || null) !== username) void saveHandle();
            }}
          />
        </Row>
        <Row>
          <div className="flex-1">
            <div className="text-sm font-semibold text-cream">Findable by name</div>
            <div className="text-[11px] text-slate">Turn off and only an exact email finds you</div>
          </div>
          <input
            type="checkbox"
            className="h-5 w-5 accent-lime"
            aria-label="Findable by name"
            checked={findable.discoverable}
            onChange={(event) => void setFinding({ discoverable: event.target.checked })}
          />
        </Row>
        <Row>
          <div className="flex-1">
            <div className="text-sm font-semibold text-cream">Findable by email</div>
            <div className="text-[11px] text-slate">
              Only an exact address, and it is never shown to anyone
            </div>
          </div>
          <input
            type="checkbox"
            className="h-5 w-5 accent-lime"
            aria-label="Findable by email"
            checked={findable.findableByEmail}
            onChange={(event) => void setFinding({ findableByEmail: event.target.checked })}
          />
        </Row>
      </SettingsGroup>

      <p className="mt-3 px-1 text-[11px] leading-relaxed text-slate">
        Being found is not being followed. Somebody who finds you can ask to connect, and nothing
        of yours is shared unless you say yes and choose what.
      </p>

      <button disabled={busy} onClick={save} className="ff-btn-primary mt-4 w-full py-3.5">
        Save
      </button>
    </div>
  );
}
