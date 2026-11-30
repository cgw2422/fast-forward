'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/ui/Avatar';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

/**
 * Every pending connection in one place: what people have asked of you, what
 * you have asked of them, and what came of it.
 *
 * Accepting is where consent happens, so it says plainly what the other
 * person will be able to see before anything is granted.
 */

export type RequestView = {
  id: string;
  kind: 'FOLLOW' | 'BE_FOLLOWED' | 'MUTUAL';
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  message: string | null;
  when: string;
  /** The other person, whichever side of it they are on. */
  person: { id: string; name: string; username: string | null; avatarKey: string | null };
  /** What they are offering to share with you, named. */
  offers: string[];
  direction: 'incoming' | 'outgoing';
};

/** A code invitation addressed to this account, from the older flow. */
export type CodeInvitationView = {
  id: string;
  from: string;
  grants: string[];
  linksAccount: boolean;
  expires: string;
};

const ASKED: Record<RequestView['kind'], { incoming: string; outgoing: string }> = {
  FOLLOW: {
    incoming: 'wants to support you',
    outgoing: 'you asked to support them',
  },
  BE_FOLLOWED: {
    incoming: 'has asked you to support them',
    outgoing: 'you asked them to support you',
  },
  MUTUAL: {
    incoming: 'wants to support each other',
    outgoing: 'you asked to support each other',
  },
};

export function InvitationCentre({
  incoming,
  outgoing,
  settled,
  codeInvitations,
  canShare,
}: {
  incoming: RequestView[];
  outgoing: RequestView[];
  settled: RequestView[];
  codeInvitations: CodeInvitationView[];
  /** False for an account with nothing of its own to share yet. */
  canShare: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [answering, setAnswering] = useState<RequestView | null>(null);

  async function post(url: string, payload: Record<string, unknown>, success: string) {
    setBusy(true);
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not do that', 'error');
      return false;
    }
    toast(success);
    setAnswering(null);
    router.refresh();
    return true;
  }

  const nothing =
    incoming.length === 0 &&
    outgoing.length === 0 &&
    settled.length === 0 &&
    codeInvitations.length === 0;

  return (
    <div className="space-y-3">
      {nothing ? (
        <div className="ff-card text-center">
          <p className="text-[13px] leading-relaxed text-slate">
            No invitations waiting. Find someone already here, or send a link to someone who is
            not.
          </p>
        </div>
      ) : null}

      {/* --------------------------------------------- waiting on you */}
      {incoming.length > 0 || codeInvitations.length > 0 ? (
        <section>
          <h2 className="ff-label mb-2 px-1">Waiting on you</h2>
          <div className="space-y-2">
            {incoming.map((request) => (
              <article key={request.id} className="ff-card">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={request.person.name}
                    userId={request.person.id}
                    avatarKey={request.person.avatarKey}
                    size={40}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-bold text-cream">
                      {request.person.name}
                    </div>
                    <div className="text-[12px] text-slate">{ASKED[request.kind].incoming}</div>
                    <div className="text-[10px] text-slate">{request.when}</div>
                  </div>
                </div>
                {request.message ? (
                  <p className="mt-2 rounded-xl border border-hairline/[0.08] bg-midnight px-3 py-2 text-[12px] italic text-cream">
                    &ldquo;{request.message}&rdquo;
                  </p>
                ) : null}
                {request.offers.length > 0 ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-slate">
                    They would share: {request.offers.join(', ')}.
                  </p>
                ) : null}
                <div className="mt-2.5 flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => setAnswering(request)}
                    className="ff-btn-primary flex-1 py-2.5 text-[13px]"
                  >
                    Accept
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      post(
                        '/api/connections',
                        { action: 'decline', requestId: request.id },
                        'Declined'
                      )
                    }
                    className="ff-btn-secondary px-4 py-2.5 text-[13px]"
                  >
                    Decline
                  </button>
                </div>
              </article>
            ))}

            {codeInvitations.map((invitation) => (
              <article key={invitation.id} className="ff-card">
                <div className="text-[14px] font-bold text-cream">From {invitation.from}</div>
                <p className="mt-0.5 text-[12px] text-slate">
                  {invitation.linksAccount
                    ? 'An invitation to follow their progress'
                    : 'An invitation to track alongside them'}{' '}
                  · expires {invitation.expires}
                </p>
                {invitation.grants.length > 0 ? (
                  <p className="mt-1.5 text-[11px] text-slate">
                    They would share: {invitation.grants.join(', ')}.
                  </p>
                ) : null}
                <div className="mt-2.5 flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() =>
                      post(
                        '/api/invitations',
                        { action: 'accept_pending', invitationId: invitation.id },
                        'Accepted'
                      )
                    }
                    className="ff-btn-primary flex-1 py-2.5 text-[13px]"
                  >
                    Accept
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      post(
                        '/api/invitations',
                        { action: 'decline', invitationId: invitation.id },
                        'Declined'
                      )
                    }
                    className="ff-btn-secondary px-4 py-2.5 text-[13px]"
                  >
                    Decline
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------------- your asks */}
      {outgoing.length > 0 ? (
        <section>
          <h2 className="ff-label mb-2 px-1">Waiting on them</h2>
          <div className="space-y-2">
            {outgoing.map((request) => (
              <article key={request.id} className="ff-card flex items-center gap-3">
                <Avatar
                  name={request.person.name}
                  userId={request.person.id}
                  avatarKey={request.person.avatarKey}
                  size={36}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold text-cream">
                    {request.person.name}
                  </div>
                  <div className="text-[11px] text-slate">{ASKED[request.kind].outgoing}</div>
                  <div className="text-[10px] text-slate">{request.when}</div>
                </div>
                <button
                  disabled={busy}
                  onClick={() =>
                    post('/api/connections', { action: 'cancel', requestId: request.id }, 'Cancelled')
                  }
                  className="ff-btn-secondary shrink-0 px-3 py-2 text-[11px]"
                >
                  Cancel
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------- what happened */}
      {settled.length > 0 ? (
        <section>
          <h2 className="ff-label mb-2 px-1">Already answered</h2>
          <ul className="ff-card space-y-2">
            {settled.map((request) => (
              <li key={request.id} className="flex items-center gap-2 text-[12px]">
                <span className="flex-1 truncate text-cream">
                  {request.person.name}
                  <span className="ml-1.5 text-slate">
                    {request.direction === 'incoming'
                      ? ASKED[request.kind].incoming
                      : ASKED[request.kind].outgoing}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    request.status === 'ACCEPTED'
                      ? 'bg-lime/15 text-lime'
                      : 'bg-hairline/[0.1] text-slate'
                  }`}
                >
                  {request.status.toLowerCase()}
                </span>
                <span className="shrink-0 text-[10px] text-slate">{request.when}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link href="/settings/family" className="ff-btn-secondary block w-full py-3.5 text-center">
        Invite someone who is not here yet
      </Link>

      {/* --------------------------------------------- accepting, explained */}
      <Sheet
        open={answering !== null}
        onClose={() => setAnswering(null)}
        title={answering ? `Accept from ${answering.person.name}` : 'Accept'}
      >
        {answering ? (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-cream">
              {answering.kind === 'BE_FOLLOWED'
                ? `You will be able to see what ${answering.person.name} shares. Nothing of yours is shared by accepting.`
                : canShare
                  ? `${answering.person.name} will be able to see your streaks, milestones and the activity you share — and nothing else. You can change exactly what they see afterwards, or remove them entirely.`
                  : `${answering.person.name} will be able to see what you share. You are not tracking anything yet, so that is nothing for now.`}
            </p>
            <p className="text-[12px] leading-relaxed text-slate">
              Your weight, progress photos, food, vitals and journal are never shared with anyone,
              whatever you accept here.
            </p>
            <button
              disabled={busy}
              onClick={() =>
                post('/api/connections', { action: 'accept', requestId: answering.id }, 'Connected')
              }
              className="ff-btn-primary w-full py-3.5"
            >
              Yes, connect us
            </button>
            <button
              disabled={busy}
              onClick={() => setAnswering(null)}
              className="ff-btn-ghost w-full py-2 text-xs"
            >
              Not now
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
