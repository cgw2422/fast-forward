'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DayHero } from '@/components/today/DayHero';
import { TodayHeader } from '@/components/today/TodayHeader';
import { TodayCards, type CardState, type Trends, type WaterPresetChip } from '@/components/today/TodayCards';
import { ArrangeSheet, type ArrangeCard } from '@/components/today/ArrangeSheet';

/**
 * The client half of the dashboard: it owns the arrange sheet and the
 * collapse toggles, so the page itself can stay a server component and keep
 * rendering fresh data on every visit.
 */
export function TodayDashboard({
  hero,
  header,
  cards,
  arrange,
  ...rest
}: {
  hero: React.ComponentProps<typeof DayHero>;
  /** Everything the header shows, so it can open the arrange sheet. */
  header: Omit<React.ComponentProps<typeof TodayHeader>, 'onArrange'>;
  cards: CardState[];
  arrange: ArrangeCard[];
  /** The profile switcher, rendered between the header and the hero. */
  switcher?: React.ReactNode;
  snapshot: React.ComponentProps<typeof TodayCards>['snapshot'];
  prefs: React.ComponentProps<typeof TodayCards>['prefs'];
  modules: React.ComponentProps<typeof TodayCards>['modules'];
  waterPresets: WaterPresetChip[];
  trends: Trends;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState<CardState[]>(cards);
  const { switcher, ...cardProps } = rest;

  /** Collapsing from the card itself saves straight away — it is one bit. */
  async function toggleCollapse(key: string) {
    const next = local.map((card) =>
      card.key === key ? { ...card, collapsed: !card.collapsed } : card
    );
    setLocal(next);
    const byKey = new Map(next.map((card) => [card.key, card]));
    await fetch('/api/dashboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cards: arrange.map((card) => ({
          key: card.key,
          visible: card.visible,
          pinned: card.pinned,
          collapsed: byKey.get(card.key)?.collapsed ?? card.collapsed,
          inMore: card.inMore,
        })),
      }),
    }).catch(() => {});
    router.refresh();
  }

  return (
    <>
      <TodayHeader {...header} onArrange={() => setOpen(true)} />

      {switcher}

      <div className="mb-2 mt-2">
        <DayHero {...hero} />
      </div>

      <TodayCards {...cardProps} layout={local} onToggleCollapse={toggleCollapse} />

      <ArrangeSheet open={open} onClose={() => setOpen(false)} cards={arrange} />
    </>
  );
}
