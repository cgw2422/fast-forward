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
import { FindPeople } from './FindPeople';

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

type Section = 'supporting' | 'supporters' | 'invitations' | 'activity' | 'find';

export function SupportHub({
  supporting,
  supporters,
  received,
  feed,
  invitations,
  canInvite,
  unreadMessages,
  initialSection,
}: {
  supporting: SupportedPersonView[];
  supporters: SupporterView[];
  received: ReceivedView[];
  /** The existing activity feed, rendered as one of the sections. */
  feed: React.ReactNode;
  /** The invitation centre, ready to render. */
  invitations: { node: React.ReactNode; waiting: number };
  canInvite: boolean;
  unreadMessages: number;
  /** Which section to open, when a link or a notification named one. */
  initialSection?: Section | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState<Section>(
    initialSection ??
      (invitations.waiting > 0 ? 'invitations' : supporting.length > 0 ? 'supporting' : 'activity')
  );
  const [encouraging, setEncouraging] = useState<SupportedPersonView | null>(null);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [managing, setManaging] = useState<SupportedPersonView | null>(null);
  const [removing, setRemoving] = useState<SupporterView | null>(null);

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

  const sections: { key: Section; label: string; count: number | null; badge?: boolean }[] = [
    { key: 'supporting', label: 'Following', count: supporting.length || null },
    { key: 'supporters', label: 'Supporters', count: supporters.length || null },
    {
      key: 'invitations',
      label: 'Invitations',
      count: invitations.waiting || null,
      badge: invitations.waiting > 0,
    },
    { key: 'activity', label: 'Activity', count: null },
    { key: 'find', label: 'Find people', count: null },
  ];

  return (
    <div className="animate-fade-up space-y-3 pb-4">
      {/* One section at a time, scrollable sideways on a narrow phone. */}
      <div
        className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Community sections"
      >
        {sections.map((section) => (
          <button
            key={section.key}
            role="tab"
            onClick={() => setOpen(section.key)}
            aria-selected={open === section.key}
            className={`shrink-0 rounded-xl px-3 py-2 text-[12px] font-bold leading-tight transition ${
              open === section.key
                ? 'bg-lime text-midnight'
                : section.badge
                  ? 'bg-lime/15 text-lime'
                  : 'bg-surface text-slate'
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
              You are not following anyone yet. Find someone already here, or send a link to
              someone who is not.
            </p>
            <button
              onClick={() => setOpen('find')}
              className="ff-btn-primary mt-3 px-5 py-2.5 text-xs"
            >
              Find people
            </button>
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
                  href={`/people/${person.id}`}
                  className="ff-btn-secondary px-4 py-3 text-[13px]"
                >
                  Open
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
                <button
                  onClick={() => setOpen('find')}
                  className="ff-btn-primary mt-3 px-5 py-2.5 text-xs"
                >
                  Find people
                </button>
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
                    <button
                      onClick={() => setRemoving(supporter)}
                      aria-label={`Manage ${supporter.firstName}`}
                      className="p-1.5 text-slate transition hover:text-cream"
                    >
                      <Icon name="pencil" size={16} />
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate">
                    {supporter.shares.length > 0
                      ? `Can see: ${supporter.shares.join(', ')}`
                      : 'Can see nothing yet — you have shared no modules with them.'}
                  </p>
                </section>
              ))}
              {canInvite ? (
                <button
                  onClick={() => setOpen('find')}
                  className="ff-btn-secondary w-full py-3.5 text-center"
                >
                  Add more people
                </button>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* ---------------------------------------------- community activity */}
      {open === 'activity' ? <div>{feed}</div> : null}

      {/* -------------------------------------------------- invitations */}
      {open === 'invitations' ? <div>{invitations.node}</div> : null}

      {/* -------------------------------------------------- find people */}
      {open === 'find' ? <FindPeople canBeFollowed={canInvite} /> : null}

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

      {/* ------------------------------------------------ one supporter */}
      <Sheet
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={removing ? `${removing.firstName} supports you` : 'Supporter'}
      >
        {removing ? (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-slate">
              They can see: {removing.shares.length > 0 ? removing.shares.join(', ') : 'nothing yet'}
              . Choose exactly what that is in Family View, or remove them here.
            </p>
            <Link
              href="/settings/family"
              className="ff-btn-primary block w-full py-3.5 text-center"
              onClick={() => setRemoving(null)}
            >
              Change what they can see
            </Link>
            <button
              disabled={busy}
              onClick={async () => {
                const done = await post(
                  '/api/connections',
                  { action: 'remove_follower', userId: removing.id },
                  `${removing.firstName} no longer follows you`
                );
                if (done) setRemoving(null);
              }}
              className="ff-btn-secondary w-full py-3.5"
            >
              Remove {removing.firstName}
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                const done = await post(
                  '/api/connections',
                  { action: 'block', userId: removing.id },
                  `${removing.firstName} is blocked`
                );
                if (done) setRemoving(null);
              }}
              className="ff-btn-ghost w-full py-2 text-xs text-coral"
            >
              Block them instead
            </button>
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
                  '/api/connections',
                  { action: 'unfollow', userId: managing.id },
                  `You no longer follow ${managing.firstName}`
                );
                if (done) setManaging(null);
              }}
              className="ff-btn-secondary w-full py-3.5"
            >
              Stop following {managing.firstName}
            </button>

            <div className="border-t border-hairline/[0.08] pt-4">
              <p className="mb-2 text-[11px] leading-relaxed text-slate">
                Blocking ends it in both directions and stops either of you finding or asking the
                other again. Nothing either of you has already written is deleted.
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  const done = await post(
                    '/api/connections',
                    { action: 'block', userId: managing.id },
                    `${managing.firstName} is blocked`
                  );
                  if (done) setManaging(null);
                }}
                className="ff-btn-secondary w-full py-3 text-coral"
              >
                Block {managing.firstName}
              </button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
