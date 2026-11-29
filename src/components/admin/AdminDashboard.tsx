'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sheet, ConfirmDialog } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { SettingsGroup, Row, Toggle } from '@/components/settings/Controls';

type User = {
  id: string;
  name: string;
  email: string;
  isParticipant: boolean;
  isAdmin: boolean;
  isActive: boolean;
  joined: string;
  lastSeen: string | null;
};

export function AdminDashboard({
  meId,
  users,
  invites,
  challenges,
  stats,
  storage,
  openRegistration,
}: {
  meId: string;
  users: User[];
  invites: { id: string; name: string; kind: string; createdBy: string; expires: string; forExisting: boolean }[];
  challenges: { id: string; name: string; status: string; participants: number; range: string }[];
  stats: Record<string, number>;
  storage: { driver: string; dir: string; persistent: boolean; detail: string };
  openRegistration: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<'users' | 'invites' | 'challenges' | 'instance'>('users');
  const [editing, setEditing] = useState<User | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', kind: 'SUPPORTER' as 'PARTICIPANT' | 'SUPPORTER' });
  const [code, setCode] = useState<string | null>(null);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => void } | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(body: Record<string, unknown>, success?: string) {
    setBusy(true);
    const response = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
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

  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface p-1">
        {(['users', 'invites', 'challenges', 'instance'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold capitalize transition ${
              tab === t ? 'bg-lime text-midnight' : 'text-slate'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ------------------------------------------------------------ users */}
      {tab === 'users' ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Accounts" value={stats.users} />
            <Stat label="Participants" value={stats.participants} />
            <Stat label="Supporters" value={stats.supporters} />
          </div>
          <ul className="space-y-2">
            {users.map((u) => (
              <li key={u.id} className="ff-card">
                <button onClick={() => setEditing(u)} className="flex w-full items-center gap-3 text-left">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${
                      u.isActive ? 'bg-midnight text-lime' : 'bg-white/[0.04] text-slate'
                    }`}
                  >
                    {u.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-cream">{u.name}</span>
                      {u.isAdmin ? <Badge tone="lime">ADMIN</Badge> : null}
                      {!u.isActive ? <Badge>OFF</Badge> : null}
                    </span>
                    <span className="block truncate text-[11px] text-slate">{u.email}</span>
                    <span className="block text-[11px] text-slate">
                      {u.isParticipant ? 'Participant' : 'Supporter'} · joined {u.joined}
                      {u.lastSeen ? ` · seen ${u.lastSeen}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* ---------------------------------------------------------- invites */}
      {tab === 'invites' ? (
        <>
          <button onClick={() => setInviteOpen(true)} className="ff-btn-primary w-full py-3.5">
            + Create invitation
          </button>
          {invites.length === 0 ? (
            <div className="ff-card py-8 text-center">
              <p className="text-sm text-slate">No pending invitations.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {invites.map((i) => (
                <li key={i.id} className="ff-card">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-sm font-bold text-cream">{i.name}</span>
                    <Badge tone={i.kind === 'PARTICIPANT' ? 'lime' : undefined}>{i.kind}</Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate">
                    from {i.createdBy} · expires {i.expires}
                    {i.forExisting ? ' · for an existing account' : ''}
                  </p>
                  <button
                    onClick={() => post({ action: 'revoke_invite', id: i.id }, 'Revoked')}
                    className="mt-1.5 text-[11px] font-bold text-slate hover:text-coral"
                  >
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}

      {/* ------------------------------------------------------- challenges */}
      {tab === 'challenges' ? (
        <>
          <Link href="/challenges/new" className="ff-btn-primary block w-full py-3.5 text-center">
            + New challenge
          </Link>
          {challenges.map((c) => (
            <Link key={c.id} href={`/challenges/${c.id}`} className="ff-card ff-pressable block">
              <div className="flex items-center gap-2">
                <span className="flex-1 truncate text-sm font-bold text-cream">{c.name}</span>
                <Badge tone={c.status === 'ACTIVE' ? 'lime' : undefined}>{c.status}</Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-slate">
                {c.range} · {c.participants} participant{c.participants === 1 ? '' : 's'}
              </p>
            </Link>
          ))}
        </>
      ) : null}

      {/* --------------------------------------------------------- instance */}
      {tab === 'instance' ? (
        <>
          <SettingsGroup title="Registration">
            <Toggle
              label="Open registration"
              hint="Off means invitation-only, which is the recommended setting."
              checked={openRegistration}
              onChange={(v) =>
                post({ action: 'set_registration', open: v }, v ? 'Registration opened' : 'Invite-only')
              }
            />
          </SettingsGroup>

          <SettingsGroup title="Photo storage">
            <Row>
              <span className="flex-1 text-sm font-semibold text-cream">Driver</span>
              <span className="text-sm text-slate">{storage.driver}</span>
            </Row>
            <Row>
              <span className="flex-1 text-sm font-semibold text-cream">Location</span>
              <span className="truncate text-xs text-slate">{storage.dir}</span>
            </Row>
            <Row>
              <span className="flex-1 text-sm font-semibold text-cream">Persistent</span>
              <span className={`text-sm font-bold ${storage.persistent ? 'text-mint' : 'text-coral'}`}>
                {storage.persistent ? 'Yes' : 'No'}
              </span>
            </Row>
          </SettingsGroup>
          <div
            className={`rounded-2xl border p-4 ${
              storage.persistent ? 'border-white/[0.06] bg-surface' : 'border-coral/25 bg-coral/[0.07]'
            }`}
          >
            <p className="text-[13px] leading-relaxed text-cream/90">{storage.detail}</p>
          </div>

          <SettingsGroup title="Usage">
            {[
              ['Food entries', stats.foodCount],
              ['Weigh-ins', stats.weightCount],
              ['Water entries', stats.waterCount],
              ['Habit completions', stats.habitCount],
              ['Progress photos', stats.photoCount],
              ['Photo storage (MB)', stats.photoMb],
              ['Push devices', stats.pushCount],
            ].map(([label, value]) => (
              <Row key={String(label)}>
                <span className="flex-1 text-sm font-semibold text-cream">{label}</span>
                <span className="text-sm font-bold tabular-nums text-slate">{Number(value).toLocaleString()}</span>
              </Row>
            ))}
          </SettingsGroup>
        </>
      ) : null}

      {/* ------------------------------------------------------ user sheet */}
      <Sheet
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          setResetLink(null);
        }}
        title={editing?.name ?? ''}
      >
        {editing ? (
          <div className="space-y-3">
            <p className="text-xs text-slate">{editing.email}</p>

            <SettingsGroup title="Capabilities">
              <Toggle
                label="Participant"
                hint="Can track their own health data. Turning this on never removes relationships."
                checked={editing.isParticipant}
                onChange={async (v) => {
                  await post({ action: 'set_participant', userId: editing.id, isParticipant: v });
                  setEditing({ ...editing, isParticipant: v });
                }}
              />
              <Toggle
                label="Administrator"
                hint="Manages accounts and invitations. Gains no access to health data."
                checked={editing.isAdmin}
                onChange={async (v) => {
                  await post({ action: 'set_admin', userId: editing.id, isAdmin: v });
                  setEditing({ ...editing, isAdmin: v });
                }}
              />
              <Toggle
                label="Active"
                hint="Deactivating signs them out everywhere and keeps all their data."
                checked={editing.isActive}
                disabled={editing.id === meId}
                onChange={async (v) => {
                  await post({ action: 'set_active', userId: editing.id, isActive: v });
                  setEditing({ ...editing, isActive: v });
                }}
              />
            </SettingsGroup>

            {resetLink ? (
              <div className="rounded-2xl border border-lime/25 bg-lime/[0.06] p-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-lime">One-time reset link</p>
                <code className="mt-2 block select-all break-all text-xs text-cream">
                  {origin}/reset?token={resetLink}
                </code>
                <p className="mt-2 text-[11px] text-slate">
                  Valid for 60 minutes and usable once. Send it however you like — no email service is
                  configured.
                </p>
              </div>
            ) : (
              <button
                disabled={busy}
                onClick={async () => {
                  const data = await post({ action: 'reset_password', userId: editing.id });
                  if (data?.token) setResetLink(data.token);
                }}
                className="ff-btn-secondary w-full py-3 text-xs"
              >
                Generate password reset link
              </button>
            )}
          </div>
        ) : null}
      </Sheet>

      {/* ---------------------------------------------------- invite sheet */}
      <Sheet
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setCode(null);
        }}
        title="Create invitation"
      >
        {code ? (
          <div className="space-y-4">
            <code className="block select-all break-all rounded-xl bg-midnight px-4 py-3 text-xs font-bold text-lime">
              {origin}/signup?invite={code}
            </code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${origin}/signup?invite=${code}`);
                  toast('Copied');
                } catch {
                  toast('Long-press to copy', 'info');
                }
              }}
              className="ff-btn-primary w-full py-3"
            >
              Copy link
            </button>
            <button onClick={() => setCode(null)} className="ff-btn-ghost w-full text-xs">
              Create another
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              className="ff-input"
              placeholder="Their name"
              value={invite.name}
              onChange={(e) => setInvite({ ...invite, name: e.target.value })}
              autoFocus
            />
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
                      ? 'Tracks their own data.'
                      : 'Follows and encourages only.'}
                  </div>
                </button>
              ))}
            </div>
            <button
              disabled={busy || !invite.name.trim()}
              onClick={async () => {
                const data = await post({
                  action: 'invite',
                  kind: invite.kind,
                  name: invite.name.trim(),
                  email: invite.email || undefined,
                });
                if (data?.code) setCode(data.code);
                else if (data?.forExistingAccount) {
                  setInviteOpen(false);
                  toast('They already have an account — the invitation is waiting in their app');
                }
              }}
              className="ff-btn-primary w-full py-3.5"
            >
              Create
            </button>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.run();
          setConfirm(null);
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="ff-card py-3 text-center">
      <div className="text-xl font-extrabold text-cream">{value}</div>
      <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate">{label}</div>
    </div>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone?: 'lime' }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
        tone === 'lime' ? 'bg-lime/15 text-lime' : 'bg-white/[0.06] text-slate'
      }`}
    >
      {children}
    </span>
  );
}
