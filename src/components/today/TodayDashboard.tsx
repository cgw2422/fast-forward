'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DayHero, type WeekDay } from '@/components/today/DayHero';
import { TodayCards, type CardState, type Trends, type WaterPresetChip } from '@/components/today/TodayCards';
import { ArrangeSheet, type ArrangeCard } from '@/components/today/ArrangeSheet';

/**
 * The client half of the dashboard: it owns the arrange sheet and the
 * collapse toggles, so the page itself can stay a server component and keep
 * rendering fresh data on every visit.
 */
export function TodayDashboard({
  hero,
  cards,
  arrange,
  ...rest
}: {
  hero: { percent: number; met: number; total: number; basis: 'votes' | 'trackers' | 'none'; week: WeekDay[] };
  cards: CardState[];
  arrange: ArrangeCard[];
  snapshot: React.ComponentProps<typeof TodayCards>['snapshot'];
  prefs: React.ComponentProps<typeof TodayCards>['prefs'];
  modules: React.ComponentProps<typeof TodayCards>['modules'];
  waterPresets: WaterPresetChip[];
  trends: Trends;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState<CardState[]>(cards);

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
        })),
      }),
    }).catch(() => {});
    router.refresh();
  }

  return (
    <>
      <div className="mb-2">
        <DayHero {...hero} />
      </div>

      <TodayCards
        {...rest}
        layout={local}
        onArrange={() => setOpen(true)}
        onToggleCollapse={toggleCollapse}
      />

      <ArrangeSheet open={open} onClose={() => setOpen(false)} cards={arrange} />
    </>
  );
}
