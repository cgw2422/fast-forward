'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { ACKNOWLEDGEMENTS, ENCOURAGEMENT_PRESETS } from '@/lib/encouragement';

/**
 * The Community tab, in three sections: the people you support, the people
 * supporting you, and what everyone has shared.
 *
 * Both roles are capabilities, so this renders for a participant, a supporter
 * or somebody who is both. Nothing here switches "mode": a dual-role account
 * sees every section that applies to it, at once.
 */

export type SupportedPersonView = {
  id: string;
  firstName: string;
  avatarKey: string | null;
  /** What they chose to share, already filtered on the server. */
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
  }[];
  milestones: { id: string; label: string; when: string }[];
  achievements: { id: string; label: string; when: string }[];
  votes: { cast: number; total: number } | null;
  walkMinutes: number | null;
  sharedNothing: boolean;
  lastEncouraged: string | null;
};

export type SupporterView = {
  relationshipId: string;
  id: string;
  firstName: string;
  avatarKey: string | null;
  roleLabel: string;
  since: string;
  shares: string[];
  encouragementCount: number;
  mutual: boolean;
};

export type ReceivedView = {
  id: string;
  from: string;
  body: string;
  kind: 'MESSAGE' | 'ENCOURAGEMENT';
  when: string;
  reaction: string | null;
};

type Section = 'supporting' | 'supporters' | 'activity';

export function SupportHub({
  supporting,
  supporters,
  received,
  feed,
  canInvite,
  unreadMessages,
}: {
  supporting: SupportedPersonView[];
  supporters: SupporterView[];
  received: ReceivedView[];
  /** The existing activity feed, rendered as the third section. */
  feed: React.ReactNode;
  canInvite: boolean;
  unreadMessages: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState<Section | null>(
    supporting.length > 0 ? 'supporting' : 'activity'
  );
  const [encouraging, setEncouraging] = useState<SupportedPersonView | null>(null);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [managing, setManaging] = useState<SupportedPersonView | null>(null);

  async function post(url: string, payload: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not do that', 'error');
        return false;
      }
      toast(success);
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function patch(payload: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      const response = await fetch('/api/family/messages', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        toast('Could not do that', 'error');
        return;
      }
      toast(success);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function encourage(person: SupportedPersonView, body: string) {
    const sent = await post(
      '/api/family/messages',
      { ownerId: person.id, body, kind: 'ENCOURAGEMENT' },
      `Sent to ${person.firstName}`
    );
    if (sent) {
      setEncouraging(null);
      setCustom('');
    }
  }

  const sections: { key: Section; label: string; count: number | null }[] = [
    { key: 'supporting', label: 'People I support', count: supporting.length || null },
    { key: 'supporters', label: 'My supporters', count: supporters.length || null },
    { key: 'activity', label: 'Community activity', count: null },
  ];

  return (
    <div className="animate-fade-up space-y-3 pb-4">
      {/* Three sections, one open at a time: the whole tab stays one screen. */}
      <div className="flex gap-1 rounded-xl bg-surface p-1">
        {sections.map((section) => (
          <button
            key={section.key}
            onClick={() => setOpen(section.key)}
            aria-pressed={open === section.key}
            className={`flex-1 rounded-lg px-2 py-2 text-[11px] font-bold leading-tight transition ${
              open === section.key ? 'bg-lime text-midnight' : 'text-slate'
            }`}
          >
            {section.label}
            {section.count ? ` (${section.count})` : ''}
          </button>
        ))}
      </div>

      {/* ------------------------------------------------ people I support */}
      {open === 'supporting' ? (
        supporting.length === 0 ? (
          <div className="ff-card text-center">
            <p className="text-[13px] leading-relaxed text-slate">
              You are not supporting anyone yet. When someone invites you to follow their
              progress, they will appear here.
            </p>
          </div>
        ) : (
          supporting.map((person) => (
            <section key={person.id} className="ff-card space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={person.firstName} userId={person.id} avatarKey={person.avatarKey} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-extrabold text-cream">
                    {person.firstName}
                  </div>
                  <p className="text-[11px] text-slate">
                    {person.lastEncouraged
                      ? `You last cheered them on ${person.lastEncouraged}`
                      : 'You have not sent them anything yet'}
                  </p>
                </div>
                <button
                  onClick={() => setManaging(person)}
                  aria-label={`Manage how you follow ${person.firstName}`}
                  className="p-1.5 text-slate transition hover:text-cream"
                >
                  <Icon name="pencil" size={16} />
                </button>
              </div>

              {person.sharedNothing ? (
                <p className="rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2.5 text-[12px] leading-relaxed text-slate">
                  {person.firstName} has not shared anything with you yet. That is theirs to
                  choose — you can still send encouragement.
                </p>
              ) : null}

              {person.pacts.map((pact) => (
                <div
                  key={pact.id}
                  className="flex items-center gap-3 rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2.5"
                >
                  <Goblin size={34} mood="smug" style={pact.goblinStyle as GoblinStyle} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold text-cream">{pact.name}</div>
                    <p className="text-[11px] text-slate">
                      {pact.currentStreak} {pact.unitOfTime}
                      {pact.currentStreak === 1 ? '' : 's'} running · best {pact.longestStreak}
                    </p>
                    <p className="text-[11px] text-slate">{pact.goalSentence}</p>
                  </div>
                  {pact.recordedToday ? (
                    <span className="shrink-0 text-mint" title="Recorded today">
                      <Icon name="check" size={14} />
                    </span>
                  ) : null}
                </div>
              ))}

              {person.milestones.length > 0 || person.achievements.length > 0 ? (
                <div>
                  <div className="ff-label mb-1.5">Shared wins</div>
                  <ul className="space-y-1">
                    {[...person.milestones, ...person.achievements].slice(0, 4).map((win) => (
                      <li key={win.id} className="flex items-center gap-2 text-[12px]">
                        <span className="text-sm">🏅</span>
                        <span className="flex-1 font-semibold text-cream">{win.label}</span>
                        <span className="text-[10px] text-slate">{win.when}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {person.votes || person.walkMinutes !== null ? (
                <div className="flex gap-2">
                  {person.votes ? (
                    <div className="flex-1 rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2">
                      <div className="ff-label">Today&apos;s votes</div>
                      <div className="text-sm font-bold text-cream">
                        {person.votes.cast} of {person.votes.total}
                      </div>
                    </div>
                  ) : null}
                  {person.walkMinutes !== null ? (
                    <div className="flex-1 rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2">
                      <div className="ff-label">Walked today</div>
                      <div className="text-sm font-bold text-cream">{person.walkMinutes} min</div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex gap-2">
                <button
                  onClick={() => setEncouraging(person)}
                  className="ff-btn-primary flex-1 py-3 text-[13px]"
                >
                  Send encouragement
                </button>
                <Link
                  href={`/people?owner=${person.id}`}
                  className="ff-btn-secondary px-4 py-3 text-[13px]"
                >
                  More
                </Link>
              </div>
            </section>
          ))
        )
      ) : null}

      {/* -------------------------------------------------- my supporters */}
      {open === 'supporters' ? (
        <>
          {received.length > 0 ? (
            <section className="ff-card">
              <div className="ff-label mb-2">Encouragement you have been sent</div>
              <ul className="space-y-2">
                {received.slice(0, 8).map((note) => (
                  <li
                    key={note.id}
                    className="rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2.5"
                  >
                    <p className="text-[13px] font-semibold leading-relaxed text-cream">
                      &ldquo;{note.body}&rdquo;
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="flex-1 text-[11px] text-slate">
                        {note.from} · {note.when}
                      </span>
                      {ACKNOWLEDGEMENTS.map((ack) => {
                        const mine = note.reaction === ack.emoji;
                        return (
                          <button
                            key={ack.emoji}
                            disabled={busy}
                            aria-label={mine ? `Remove ${ack.label}` : ack.label}
                            aria-pressed={mine}
                            onClick={() =>
                              mine
                                ? patch(
                                    { action: 'unacknowledge', messageId: note.id },
                                    'Taken back'
                                  )
                                : patch(
                                    {
                                      action: 'acknowledge',
                                      messageId: note.id,
                                      reaction: ack.emoji,
                                    },
                                    'Thanks sent'
                                  )
                            }
                            className={`rounded-lg border px-2 py-1 text-[13px] transition ${
                              mine
                                ? 'border-lime bg-lime/15'
                                : 'border-hairline/[0.12] opacity-60 hover:opacity-100'
                            }`}
                          >
                            {ack.emoji}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
              {unreadMessages > 0 ? (
                <Link
                  href="/family-messages"
                  className="mt-2.5 block text-[12px] font-bold text-lime"
                >
                  {unreadMessages} unread in your inbox →
                </Link>
              ) : null}
            </section>
          ) : null}

          {supporters.length === 0 ? (
            <div className="ff-card text-center">
              <p className="text-[13px] leading-relaxed text-slate">
                Nobody is supporting you yet. Inviting one person who will notice when you go
                quiet changes the odds more than any feature here.
              </p>
              {canInvite ? (
                <Link href="/settings/family" className="ff-btn-primary mt-3 inline-block px-5 py-2.5 text-xs">
                  Invite someone
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              {supporters.map((supporter) => (
                <section key={supporter.relationshipId} className="ff-card">
                  <div className="flex items-center gap-3">
                    <Avatar name={supporter.firstName} userId={supporter.id} avatarKey={supporter.avatarKey} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-bold text-cream">
                          {supporter.firstName}
                        </span>
                        {supporter.mutual ? (
                          <span className="rounded-full bg-lime/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-lime">
                            Both ways
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-slate">
                        {supporter.roleLabel} · since {supporter.since}
                      </p>
                      <p className="text-[11px] text-slate">
                        {supporter.encouragementCount > 0
                          ? `${supporter.encouragementCount} note${
                              supporter.encouragementCount === 1 ? '' : 's'
                            } sent to you`
                          : 'Nothing sent yet'}
                      </p>
                    </div>
                    <Link
                      href="/settings/family"
                      aria-label={`Manage what ${supporter.firstName} can see`}
                      className="p-1.5 text-slate transition hover:text-cream"
                    >
                      <Icon name="pencil" size={16} />
                    </Link>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate">
                    {supporter.shares.length > 0
                      ? `Can see: ${supporter.shares.join(', ')}`
                      : 'Can see nothing yet — you have shared no modules with them.'}
                  </p>
                </section>
              ))}
              {canInvite ? (
                <Link href="/settings/family" className="ff-btn-secondary block w-full py-3.5 text-center">
                  Invite someone else
                </Link>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* ---------------------------------------------- community activity */}
      {open === 'activity' ? <div>{feed}</div> : null}

      {/* -------------------------------------------- encouragement sheet */}
      <Sheet
        open={encouraging !== null}
        onClose={() => setEncouraging(null)}
        title={encouraging ? `Cheer on ${encouraging.firstName}` : 'Send encouragement'}
      >
        {encouraging ? (
          <div className="space-y-3">
            <div className="grid gap-2">
              {ENCOURAGEMENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  disabled={busy}
                  onClick={() => encourage(encouraging, preset)}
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
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                maxLength={300}
              />
              <button
                disabled={busy || !custom.trim()}
                onClick={() => encourage(encouraging, custom)}
                className="ff-btn-primary mt-2 w-full py-3.5 disabled:opacity-40"
              >
                Send it
              </button>
            </div>
          </div>
        ) : null}
      </Sheet>

      {/* -------------------------------------------- manage relationship */}
      <Sheet
        open={managing !== null}
        onClose={() => setManaging(null)}
        title={managing ? `Following ${managing.firstName}` : 'Manage'}
      >
        {managing ? (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-slate">
              {managing.firstName} decides what you can see, and can change it at any time. You
              can stop following them whenever you like — it does not delete anything of theirs.
            </p>
            <button
              disabled={busy}
              onClick={async () => {
                const done = await post(
                  '/api/family',
                  { action: 'stop_supporting', ownerId: managing.id },
                  `You no longer follow ${managing.firstName}`
                );
                if (done) setManaging(null);
              }}
              className="ff-btn-secondary w-full py-3.5 text-coral"
            >
              Stop following {managing.firstName}
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
