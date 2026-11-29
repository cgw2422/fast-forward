'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, EmptyState, SectionHeader } from '@/components/ui/Card';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

type Reaction = { emoji: string; count: number; mine: boolean };
type Comment = { id: string; author: string; isMine: boolean; body: string; when: string };
export type Update = {
  id: string;
  authorId: string;
  author: string;
  isMine: boolean;
  body: string;
  photoId: string | null;
  when: string;
  reactions: Reaction[];
  comments: Comment[];
};

/** Encouragement, not scoring. Deliberately no counters that rank people. */
const EMOJI = ['👏', '💪', '🔥', '❤️', '🙌'];

const VISIBILITY: { value: 'SUPPORTERS' | 'PARTICIPANTS' | 'EVERYONE'; label: string; hint: string }[] = [
  { value: 'SUPPORTERS', label: 'My people', hint: 'Everyone who follows you' },
  { value: 'PARTICIPANTS', label: 'Participants only', hint: 'Only people tracking alongside you' },
  { value: 'EVERYONE', label: 'Everyone connected', hint: 'Participants and supporters' },
];

export function CommunityFeed({
  canPost,
  unreadMessages,
  updates,
}: {
  canPost: boolean;
  unreadMessages: number;
  updates: Update[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'SUPPORTERS' | 'PARTICIPANTS' | 'EVERYONE'>('SUPPORTERS');
  const [busy, setBusy] = useState(false);
  const [commentFor, setCommentFor] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState('');

  async function send(payload: Record<string, unknown>, success?: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/community', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data?.error ?? 'Something went wrong', 'error');
        return false;
      }
      if (success) toast(success, 'success');
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function post() {
    if (!body.trim()) return;
    const ok = await send({ action: 'post', body: body.trim(), visibility }, 'Posted');
    if (ok) {
      setBody('');
      setComposing(false);
    }
  }

  async function toggleReaction(update: Update, emoji: string) {
    const mine = update.reactions.find((r) => r.emoji === emoji)?.mine;
    await send({ action: mine ? 'unreact' : 'react', updateId: update.id, emoji });
  }

  async function comment() {
    if (!commentFor || !commentBody.trim()) return;
    const ok = await send({ action: 'comment', updateId: commentFor, body: commentBody.trim() });
    if (ok) {
      setCommentBody('');
      setCommentFor(null);
    }
  }

  return (
    <div className="space-y-3 pb-28 lg:max-w-2xl">
      <div className="grid grid-cols-2 gap-2">
        <Card href="/settings/family" className="py-3">
          <div className="ff-label">People</div>
          <div className="mt-1 text-sm font-semibold text-cream">Who I follow</div>
        </Card>
        <Card href="/family-messages" className="py-3">
          <div className="ff-label">Messages</div>
          <div className="mt-1 text-sm font-semibold text-cream">
            {unreadMessages > 0 ? `${unreadMessages} unread` : 'Inbox'}
          </div>
        </Card>
      </div>

      {canPost ? (
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="ff-card ff-pressable flex w-full items-center gap-3 text-left"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-lime/15 text-base">✍️</span>
          <span className="text-sm text-slate">Share an update with your people…</span>
        </button>
      ) : (
        <Card className="text-sm text-slate">
          You&apos;re here as a supporter. Cheer people on with reactions and comments — the
          encouragement is the whole point.
        </Card>
      )}

      <SectionHeader title="Recent" />

      {updates.length === 0 ? (
        <EmptyState
          icon="🤝"
          message={
            canPost
              ? 'No updates yet. Post the first one, or follow someone to see theirs.'
              : 'Nothing shared yet. Updates from the people you follow will show up here.'
          }
          action={
            <Link href="/settings/family" className="ff-btn-ghost">
              Manage people
            </Link>
          }
        />
      ) : (
        updates.map((update) => (
          <Card key={update.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-cream">
                  {update.isMine ? 'You' : update.author}
                </div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-slate/70">{update.when}</div>
              </div>
              {update.isMine ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send({ action: 'delete', updateId: update.id }, 'Deleted')}
                  className="rounded-full px-2 py-1 text-[11px] uppercase tracking-[0.12em] text-slate transition hover:text-lime"
                >
                  Delete
                </button>
              ) : null}
            </div>

            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-cream/90">{update.body}</p>

            {update.photoId ? (
              /* Photos stay behind the authenticated route; visibility is checked server-side. */
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/photos/${update.photoId}/file`}
                alt="Progress photo"
                className="mt-3 w-full rounded-2xl border border-white/[0.06] object-cover"
              />
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {EMOJI.map((emoji) => {
                const found = update.reactions.find((r) => r.emoji === emoji);
                return (
                  <button
                    key={emoji}
                    type="button"
                    disabled={busy}
                    onClick={() => toggleReaction(update, emoji)}
                    aria-pressed={found?.mine ?? false}
                    className={`rounded-full border px-2.5 py-1 text-sm transition ${
                      found?.mine
                        ? 'border-lime/50 bg-lime/15 text-cream'
                        : 'border-white/[0.08] text-slate hover:text-cream'
                    }`}
                  >
                    {emoji}
                    {found ? <span className="ml-1 text-[11px] tabular-nums">{found.count}</span> : null}
                  </button>
                );
              })}
            </div>

            {update.comments.length > 0 ? (
              <ul className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
                {update.comments.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-2 text-sm">
                    <p className="text-cream/85">
                      <span className="font-semibold text-cream">{c.isMine ? 'You' : c.author}</span>{' '}
                      {c.body}
                    </p>
                    {c.isMine || update.isMine ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label="Delete comment"
                        onClick={() => send({ action: 'delete_comment', commentId: c.id })}
                        className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-slate transition hover:text-lime"
                      >
                        ×
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setCommentFor(update.id);
                setCommentBody('');
              }}
              className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate transition hover:text-cream"
            >
              Say something
            </button>
          </Card>
        ))
      )}

      <Sheet open={composing} onClose={() => setComposing(false)} title="Share an update">
        <div className="space-y-4">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            maxLength={2000}
            placeholder="How's it going? What went well today?"
            className="ff-input w-full resize-none"
          />
          <div>
            <div className="ff-label mb-2">Who can see this</div>
            <div className="space-y-1.5">
              {VISIBILITY.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setVisibility(option.value)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                    visibility === option.value
                      ? 'border-lime/50 bg-lime/10'
                      : 'border-white/[0.08]'
                  }`}
                >
                  <span>
                    <span className="block text-sm font-semibold text-cream">{option.label}</span>
                    <span className="block text-[11px] text-slate">{option.hint}</span>
                  </span>
                  {visibility === option.value ? <span className="text-lime">✓</span> : null}
                </button>
              ))}
            </div>
          </div>
          <button type="button" disabled={busy || !body.trim()} onClick={post} className="ff-btn-primary w-full">
            {busy ? 'Posting…' : 'Post update'}
          </button>
        </div>
      </Sheet>

      <Sheet open={commentFor !== null} onClose={() => setCommentFor(null)} title="Say something">
        <div className="space-y-4">
          <textarea
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Encouragement goes a long way."
            className="ff-input w-full resize-none"
          />
          <button
            type="button"
            disabled={busy || !commentBody.trim()}
            onClick={comment}
            className="ff-btn-primary w-full"
          >
            {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
