'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactElement } from 'react';
import { LogoMark } from '@/components/brand/Logo';

type Tab = { href: string; label: string; match: string[]; icon: () => ReactElement };

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const icons = {
  today: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M9 21v-8h6v8" />
    </svg>
  ),
  log: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  progress: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  community: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.8c2 .8 3 2.6 3 5.2" opacity="0.6" />
    </svg>
  ),
  profile: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />
    </svg>
  ),
  people: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
      <path d="M20.8 8.6a4.8 4.8 0 0 0-8.8-2.4 4.8 4.8 0 1 0-6.4 7l6.4 6.4 6.4-6.4a4.8 4.8 0 0 0 2.4-4.6Z" />
    </svg>
  ),
};

/** Someone tracking their own data gets the full five-tab layout. */
const PARTICIPANT_TABS: Tab[] = [
  {
    href: '/today',
    label: 'Today',
    match: ['/today', '/timeline', '/check-in', '/challenges'],
    icon: icons.today,
  },
  {
    href: '/log',
    label: 'Log',
    match: [
      '/log',
      '/food',
      '/hydration',
      '/electrolytes',
      '/weight',
      '/fast',
      '/habits',
      '/vitals',
      '/workouts',
      '/ruck',
      '/move',
      '/pop-pact',
    ],
    icon: icons.log,
  },
  {
    href: '/progress',
    label: 'Progress',
    match: ['/progress', '/forward-focus', '/achievements', '/reports'],
    icon: icons.progress,
  },
  {
    href: '/community',
    label: 'Community',
    match: ['/community', '/people', '/family-messages'],
    icon: icons.community,
  },
  {
    href: '/profile',
    label: 'Profile',
    match: ['/profile', '/settings', '/admin', '/invitations'],
    icon: icons.profile,
  },
];

/**
 * Supporters have no data of their own, so the tracking tabs would all be dead
 * ends. They get the people they follow, the shared feed and their account.
 */
const SUPPORTER_TABS: Tab[] = [
  { href: '/people', label: 'People', match: ['/people'], icon: icons.people },
  {
    href: '/community',
    label: 'Community',
    match: ['/community', '/family-messages'],
    icon: icons.community,
  },
  {
    href: '/profile',
    label: 'Profile',
    match: ['/profile', '/settings', '/admin', '/invitations'],
    icon: icons.profile,
  },
];

function useActive(tabs: Tab[]) {
  const pathname = usePathname();
  return (tab: Tab) => tab.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

export function AppNav({ isParticipant }: { isParticipant: boolean }) {
  const tabs = isParticipant ? PARTICIPANT_TABS : SUPPORTER_TABS;
  const isActive = useActive(tabs);

  return (
    <>
      {/* Phone: thumb-reach tab bar. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline/[0.08] bg-midnight/95 backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-stretch justify-around px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-2">
          {tabs.map((tab) => {
            const active = isActive(tab);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex min-w-[3.75rem] flex-col items-center gap-1 rounded-xl px-2 py-1.5 transition ${
                  active ? 'text-lime' : 'text-slate'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {tab.icon()}
                <span className="text-[10px] font-bold tracking-wide">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Desktop: a real sidebar instead of a stretched phone screen. */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-hairline/[0.08] bg-surface/40 px-4 py-6 lg:flex">
        <Link href={isParticipant ? '/today' : '/people'} className="mb-8 flex items-center gap-3 px-2">
          <LogoMark size={36} />
          <span className="text-sm font-black uppercase tracking-[0.18em] text-cream">
            Fast
            <br />
            Forward
          </span>
        </Link>
        <div className="flex flex-col gap-1">
          {tabs.map((tab) => {
            const active = isActive(tab);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active ? 'bg-lime/10 text-lime' : 'text-slate hover:bg-hairline/[0.04] hover:text-cream'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {tab.icon()}
                {tab.label}
              </Link>
            );
          })}
        </div>
        <p className="mt-auto px-3 text-[11px] leading-relaxed text-slate/70">
          Small choices.
          <br />
          Kept promises.
          <br />
          More life.
        </p>
      </aside>
    </>
  );
}
