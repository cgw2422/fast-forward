'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

type Card = { key: string; label: string; hint: string; visible: boolean };

export function DashboardSettings({ initial }: { initial: Card[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [cards, setCards] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function persist(next: Card[]) {
    const previous = cards;
    setCards(next);
    setSaving(true);
    const response = await fetch('/api/dashboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cards: next.map((c) => ({ key: c.key, visible: c.visible })) }),
    });
    setSaving(false);
    if (!response.ok) {
      setCards(previous);
      toast('Could not save', 'error');
      return;
    }
    router.refresh();
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= cards.length) return;
    const next = [...cards];
    [next[index], next[target]] = [next[target]!, next[index]!];
    void persist(next);
  }

  function toggle(index: number) {
    const next = cards.map((card, i) => (i === index ? { ...card, visible: !card.visible } : card));
    void persist(next);
  }

  return (
    <div className="animate-fade-up pb-4">
      <p className="mb-3 px-1 text-[12px] leading-relaxed text-slate">
        Reorder your dashboard, or hide a card you don&apos;t need. Hiding a card here keeps the
        module and its data — it only changes what you see first.
      </p>

      <ul className="overflow-hidden rounded-2xl border border-white/[0.06] bg-surface">
        {cards.map((card, index) => (
          <li
            key={card.key}
            className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-3 last:border-0"
          >
            <div className="flex flex-col">
              <button
                type="button"
                aria-label={`Move ${card.label} up`}
                disabled={index === 0 || saving}
                onClick={() => move(index, -1)}
                className="rounded px-1.5 text-slate transition hover:text-cream disabled:opacity-25"
              >
                ▲
              </button>
              <button
                type="button"
                aria-label={`Move ${card.label} down`}
                disabled={index === cards.length - 1 || saving}
                onClick={() => move(index, 1)}
                className="rounded px-1.5 text-slate transition hover:text-cream disabled:opacity-25"
              >
                ▼
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-semibold ${card.visible ? 'text-cream' : 'text-slate'}`}>
                {card.label}
              </div>
              <div className="truncate text-[11px] text-slate">{card.hint}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={card.visible}
              aria-label={`Show ${card.label}`}
              disabled={saving}
              onClick={() => toggle(index)}
              className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
                card.visible ? 'bg-lime' : 'bg-white/15'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-midnight transition ${
                  card.visible ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
