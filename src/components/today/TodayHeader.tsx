'use client';

import Link from 'next/link';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';

/**
 * The top of the dashboard: who you are, what day it is, what is waiting,
 * and the way into arranging the page.
 *
 * Deliberately one row. The greeting used to sit under a band of empty space
 * with the arrange control buried at the very bottom of the page; both are
 * now within a thumb's reach of the top.
 */
export function TodayHeader({
  greeting,
  firstName,
  dateLabel,
  user,
  unread,
  onArrange,
}: {
  greeting: string;
  firstName: string;
  dateLabel: string;
  user: { id: string; name: string; avatarKey: string | null };
  /** Unread notifications. Hidden entirely at zero rather than shown as 0. */
  unread: number;
  onArrange: () => void;
}) {
  return (
    <header className="flex items-center gap-2 pb-2 pt-3 safe-top">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[21px] font-extrabold leading-tight tracking-tight text-cream">
          {greeting}, {firstName}.
        </h1>
        <p className="text-[11px] font-semibold text-slate">{dateLabel}</p>
      </div>

      <Link
        href="/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-hairline/20 bg-raised text-slate transition active:scale-[0.96]"
      >
        <Icon name="bell" size={17} />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-midnight bg-lime px-1 text-[10px] font-black leading-none text-midnight">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </Link>

      <button
        type="button"
        onClick={onArrange}
        aria-label="Arrange your dashboard"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-hairline/20 bg-raised text-slate transition active:scale-[0.96]"
      >
        <Icon name="drag" size={16} />
      </button>

      <Link href="/settings/profile" aria-label="Profile" className="shrink-0">
        <Avatar name={firstName} userId={user.id} avatarKey={user.avatarKey} size={36} />
      </Link>
    </header>
  );
}
