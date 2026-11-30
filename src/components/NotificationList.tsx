'use client';

import Link from 'next/link';
import { Avatar } from '@/components/ui/Avatar';
import { IconBadge, type IconName } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/Card';

type Item = {
  id: string;
  kind: 'message' | 'encouragement' | 'cheer' | 'connection' | 'win' | 'recap' | 'other';
  title: string;
  body: string | null;
  href: string;
  unread: boolean;
  when: string;
  from: { id: string; name: string; avatarKey: string | null } | null;
};

/** A colour and a glyph per kind, so the list scans without reading it. */
const LOOK: Record<Item['kind'], { icon: IconName; colour: string }> = {
  message: { icon: 'message', colour: 'rgb(var(--c-mint))' },
  encouragement: { icon: 'cheer', colour: 'rgb(var(--c-coral))' },
  cheer: { icon: 'cheer', colour: 'rgb(var(--c-coral))' },
  connection: { icon: 'cheer', colour: 'rgb(var(--c-lime))' },
  win: { icon: 'trophy', colour: 'rgb(var(--c-lime))' },
  recap: { icon: 'sparkle', colour: 'rgb(var(--c-lime))' },
  other: { icon: 'bell', colour: 'rgb(var(--c-slate))' },
};

export function NotificationList({ items }: { items: Item[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon="🔔"
        message="Nothing waiting. Cheers, messages and requests all land here."
      />
    );
  }

  return (
    <ul className="animate-fade-up space-y-1.5 pt-2 pb-4">
      {items.map((item) => {
        const look = LOOK[item.kind];
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              className={`ff-card ff-pressable flex items-start gap-2.5 !p-3 ${
                item.unread ? 'border-lime/25 bg-lime/[0.04]' : ''
              }`}
            >
              {item.from ? (
                <Avatar
                  name={item.from.name}
                  userId={item.from.id}
                  avatarKey={item.from.avatarKey}
                  size={32}
                />
              ) : (
                <IconBadge name={look.icon} color={look.colour} size={32} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold leading-snug text-cream">
                  {item.title}
                </span>
                {item.body ? (
                  <span className="mt-0.5 block line-clamp-2 text-[12px] leading-snug text-slate">
                    {item.body}
                  </span>
                ) : null}
                <span className="mt-0.5 block text-[10px] text-slate">{item.when}</span>
              </span>
              {item.unread ? (
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-lime" aria-label="Unread" />
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
