'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

/**
 * Finding somebody who is already here.
 *
 * Three asks, kept separate because they mean different things: follow them,
 * ask them to follow you, or both. What each person shares is still theirs to
 * decide — this only opens the conversation.
 */

type Person = {
  id: string;
  name: string;
  username: string | null;
  avatarKey: string | null;
  matchedBy: 'username' | 'name' | 'email';
  iFollow: boolean;
  theyFollow: boolean;
  mutual: boolean;
  outgoing: string[];
  incoming: string[];
};

const ASKS: { kind: 'FOLLOW' | 'BE_FOLLOWED' | 'MUTUAL'; label: string; hint: string }[] = [
  {
    kind: 'FOLLOW',
    label: 'Request to follow',
    hint: 'You want to support them. They choose what you see.',
  },
  {
    kind: 'BE_FOLLOWED',
    label: 'Invite to follow me',
    hint: 'You want them to support you. You choose what they see.',
  },
  {
    kind: 'MUTUAL',
    label: 'Request mutual support',
    hint: 'Both ways. You each choose what the other sees.',
  },
];

export function FindPeople({ canBeFollowed }: { canBeFollowed: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [asking, setAsking] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const search = useCallback(async (text: string) => {
    const term = text.trim();
    if (term.length < 2) {
      setResults(null);
      return;
    }
    const ticket = latest.current + 1;
    latest.current = ticket;
    setSearching(true);
    try {
      const response = await fetch(`/api/connections?q=${encodeURIComponent(term)}`);
      const data = await response.json().catch(() => ({}));
      // Ignore an answer that arrived after a newer search started.
      if (ticket !== latest.current) return;
      setResults(response.ok ? (data.people ?? []) : []);
    } finally {
      if (ticket === latest.current) setSearching(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void search(query), 350);
    return () => clearTimeout(timer);
  }, [query, search]);

  async function ask(person: Person, kind: string) {
    setBusy(true);
    const response = await fetch('/api/connections', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'request', userId: person.id, kind }),
    });
    setBusy(false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not send that', 'error');
      return;
    }
    toast(`Asked ${person.name}`);
    setAsking(null);
    void search(query);
    router.refresh();
  }

  const status = (person: Person): string | null => {
    if (person.mutual) return 'You support each other';
    if (person.iFollow && person.theyFollow) return 'You support each other';
    if (person.iFollow) return 'You follow them';
    if (person.theyFollow) return 'They follow you';
    if (person.incoming.length > 0) return 'They have asked you — see Invitations';
    if (person.outgoing.length > 0) return 'Asked, waiting on them';
    return null;
  };

  const asksFor = (person: Person) =>
    ASKS.filter((option) => {
      if (person.incoming.length > 0) return false;
      if (option.kind === 'FOLLOW') return !person.iFollow && !person.outgoing.includes('FOLLOW');
      if (option.kind === 'BE_FOLLOWED') {
        return canBeFollowed && !person.theyFollow && !person.outgoing.includes('BE_FOLLOWED');
      }
      return (
        canBeFollowed &&
        !(person.iFollow && person.theyFollow) &&
        !person.outgoing.includes('MUTUAL')
      );
    });

  return (
    <div className="space-y-3">
      {/* Two ways to add somebody, said plainly, because they are different
          things: one needs an account, the other creates one. */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-lime/30 bg-lime/[0.06] px-3 py-2.5">
          <div className="text-[13px] font-bold text-lime">Find existing members</div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate">
            They already use Fast Forward
          </p>
        </div>
        <Link
          href="/settings/family"
          className="rounded-2xl border border-hairline/[0.12] bg-surface px-3 py-2.5 transition active:scale-[0.99]"
        >
          <span className="block text-[13px] font-bold text-cream">Invite someone new</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-slate">
            Send them a sign-up link
          </span>
        </Link>
      </div>

      <div className="ff-card">
        <label htmlFor="find-people" className="ff-label mb-1.5 block">
          Find someone already here
        </label>
        <input
          id="find-people"
          className="ff-input"
          placeholder="Name, handle, or their exact email"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate">
          A name or handle finds people who chose to be findable. An email has to be exact, and no
          email address is ever shown in the results.
        </p>
      </div>

      {searching ? <p className="px-1 text-[12px] text-slate">Looking…</p> : null}

      {results !== null && !searching && results.length === 0 ? (
        <div className="ff-card text-center">
          <p className="text-[13px] leading-relaxed text-slate">
            Nobody matched that. They may not be here yet, or may have chosen not to be found.
          </p>
          <Link href="/settings/family" className="ff-btn-secondary mt-3 inline-block px-5 py-2.5 text-xs">
            Invite someone new instead
          </Link>
        </div>
      ) : null}

      {(results ?? []).map((person) => {
        const line = status(person);
        const available = asksFor(person);
        return (
          <section key={person.id} className="ff-card flex items-center gap-3">
            <Avatar name={person.name} userId={person.id} avatarKey={person.avatarKey} size={40} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-bold text-cream">{person.name}</div>
              {person.username ? (
                <div className="truncate text-[11px] text-slate">@{person.username}</div>
              ) : null}
              {line ? <div className="text-[11px] font-semibold text-lime">{line}</div> : null}
            </div>
            {available.length > 0 ? (
              <button
                onClick={() => setAsking(person)}
                className="shrink-0 rounded-lg border border-lime bg-lime px-3 py-2 text-[11px] font-bold text-midnight transition active:scale-[0.97]"
              >
                Connect
              </button>
            ) : (
              <Icon name="check" size={16} className="shrink-0 text-mint" />
            )}
          </section>
        );
      })}

      <Sheet
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={asking ? `Connect with ${asking.name}` : 'Connect'}
      >
        {asking ? (
          <div className="space-y-2">
            {asksFor(asking).map((option) => (
              <button
                key={option.kind}
                disabled={busy}
                onClick={() => void ask(asking, option.kind)}
                className="block w-full rounded-2xl border border-hairline/[0.1] bg-surface p-4 text-left transition active:scale-[0.99] disabled:opacity-50"
              >
                <span className="block text-[15px] font-bold text-cream">{option.label}</span>
                <span className="mt-0.5 block text-[12px] leading-relaxed text-slate">
                  {option.hint}
                </span>
              </button>
            ))}
            <p className="px-1 pt-1 text-[11px] leading-relaxed text-slate">
              Nothing is shared until they say yes, and even then only what each of you chooses.
              Weight, photos, food, vitals and your journal are never shared with anyone.
            </p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
