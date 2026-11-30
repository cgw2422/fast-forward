'use client';

import Link from 'next/link';
import { Avatar } from '@/components/ui/Avatar';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Icon } from '@/components/ui/Icon';

/**
 * A row of faces at the top of the dashboard: mine, then everyone I follow,
 * then a way to add more.
 *
 * It switches the *view*, not the account. Tapping somebody opens their
 * supporter-facing dashboard, which is read-only by construction — there is
 * no path from here to editing their records, and the pages it leads to go
 * through the same permission checks as everything else.
 */

export type SwitcherPerson = {
  id: string;
  name: string;
  avatarKey: string | null;
  /** Their goblin, where they share a pact — a face beats initials. */
  goblinStyle: string | null;
  /** Something new since you last looked: a win, or encouragement they sent. */
  hasNews: boolean;
  /** What the dot means, for a screen reader. */
  newsLabel: string | null;
};

export function DashboardSwitcher({
  me,
  people,
  /** The id being viewed, or null for my own dashboard. */
  viewing = null,
}: {
  me: { name: string; id: string; avatarKey: string | null };
  people: SwitcherPerson[];
  viewing?: string | null;
}) {
  return (
    <nav
      aria-label="Whose dashboard to show"
      className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <Link
        href="/today"
        aria-current={viewing === null ? 'page' : undefined}
        className="flex w-[4.2rem] shrink-0 flex-col items-center gap-1"
      >
        <span
          className={`grid h-14 w-14 place-items-center rounded-full ${
            viewing === null ? 'bg-lime/15 ring-2 ring-lime' : 'ring-1 ring-hairline/[0.14]'
          }`}
        >
          <Avatar name={me.name} userId={me.id} avatarKey={me.avatarKey} size={48} />
        </span>
        <span
          className={`w-full truncate text-center text-[10px] font-bold ${
            viewing === null ? 'text-lime' : 'text-slate'
          }`}
        >
          You
        </span>
      </Link>

      {people.map((person) => {
        const active = viewing === person.id;
        return (
          <Link
            key={person.id}
            href={`/people/${person.id}`}
            aria-current={active ? 'page' : undefined}
            className="flex w-[4.2rem] shrink-0 flex-col items-center gap-1"
          >
            <span className="relative">
              <span
                className={`grid h-14 w-14 place-items-center rounded-full ${
                  active
                    ? 'bg-lime/15 ring-2 ring-lime'
                    : person.hasNews
                      ? 'ring-2 ring-coral'
                      : 'ring-1 ring-hairline/[0.14]'
                }`}
              >
                {person.goblinStyle ? (
                  <Goblin size={42} mood="smug" style={person.goblinStyle as GoblinStyle} />
                ) : (
                  <Avatar
                    name={person.name}
                    userId={person.id}
                    avatarKey={person.avatarKey}
                    size={48}
                  />
                )}
              </span>
              {person.hasNews ? (
                <span
                  className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-midnight bg-coral"
                  title={person.newsLabel ?? 'Something new'}
                />
              ) : null}
            </span>
            <span
              className={`w-full truncate text-center text-[10px] font-bold ${
                active ? 'text-lime' : person.hasNews ? 'text-cream' : 'text-slate'
              }`}
            >
              {person.name}
            </span>
          </Link>
        );
      })}

      <Link
        href="/community?section=find"
        className="flex w-[4.2rem] shrink-0 flex-col items-center gap-1"
      >
        <span className="grid h-14 w-14 place-items-center rounded-full border border-dashed border-hairline/[0.25] text-slate">
          <Icon name="plus" size={20} />
        </span>
        <span className="w-full truncate text-center text-[10px] font-bold text-slate">
          Add people
        </span>
      </Link>
    </nav>
  );
}
