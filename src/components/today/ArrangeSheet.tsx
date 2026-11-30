'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { ReorderList } from '@/components/ui/ReorderList';
import { Icon } from '@/components/ui/Icon';

export type ArrangeCard = {
  key: string;
  label: string;
  hint: string;
  visible: boolean;
  pinned: boolean;
  collapsed: boolean;
  /** In the "More" group rather than on the first screen. */
  inMore: boolean;
};

/**
 * Arranging the dashboard: drag to reorder, pin to the top, collapse to a
 * single line, or hide outright.
 *
 * Saving replaces the whole layout in one call, so the order on screen and
 * the order stored are never half-applied.
 */
export function ArrangeSheet({
  open,
  onClose,
  cards,
}: {
  open: boolean;
  onClose: () => void;
  cards: ArrangeCard[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = useState<ArrangeCard[]>(cards);
  const [busy, setBusy] = useState(false);

  // Pinned cards live at the top of the list, as they do on the dashboard.
  const ordered = [...draft].sort((a, b) => Number(b.pinned) - Number(a.pinned));

  function patch(key: string, change: Partial<ArrangeCard>) {
    setDraft((current) =>
      current.map((card) => (card.key === key ? { ...card, ...change } : card))
    );
  }

  function reorder(keys: string[]) {
    setDraft((current) => {
      const byKey = new Map(current.map((card) => [card.key, card]));
      return keys.map((key) => byKey.get(key)).filter((card): card is ArrangeCard => Boolean(card));
    });
  }

  async function save() {
    setBusy(true);
    const response = await fetch('/api/dashboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cards: ordered.map((card) => ({
          key: card.key,
          visible: card.visible,
          pinned: card.pinned,
          collapsed: card.collapsed,
          inMore: card.inMore,
        })),
      }),
    });
    setBusy(false);
    if (response.ok) {
      toast('Dashboard saved');
      router.refresh();
      onClose();
    } else {
      toast('Could not save that', 'error');
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Arrange your dashboard">
      <p className="mb-3 text-[11px] leading-relaxed text-slate">
        Drag to reorder, pin what matters most to the top, collapse what you only glance at, move
        the occasional ones into More, and hide what you do not use. None of this deletes anything
        you have logged.
      </p>

      <ReorderList
        items={ordered.map((card) => ({
          key: card.key,
          label: card.label,
          hint: [card.pinned ? 'Pinned' : null, card.inMore ? 'In More' : null, card.hint]
            .filter(Boolean)
            .join(' · '),
        }))}
        onReorder={reorder}
        renderActions={(key) => {
          const card = draft.find((entry) => entry.key === key);
          if (!card) return null;
          return (
            <>
              <button
                onClick={() => patch(key, { pinned: !card.pinned, inMore: false })}
                aria-pressed={card.pinned}
                aria-label={card.pinned ? `Unpin ${card.label}` : `Pin ${card.label}`}
                className={`rounded-md p-1 transition ${card.pinned ? 'text-lime' : 'text-slate hover:text-cream'}`}
              >
                <Icon name="pin" size={14} />
              </button>
              <button
                onClick={() => patch(key, { collapsed: !card.collapsed })}
                aria-pressed={card.collapsed}
                aria-label={card.collapsed ? `Expand ${card.label}` : `Collapse ${card.label}`}
                className={`rounded-md p-1 transition ${card.collapsed ? 'text-lime' : 'text-slate hover:text-cream'}`}
              >
                <Icon name="chevronDown" size={14} className={card.collapsed ? '-rotate-90' : ''} />
              </button>
              <button
                onClick={() => patch(key, { inMore: !card.inMore, pinned: false })}
                aria-pressed={card.inMore}
                aria-label={
                  card.inMore ? `Move ${card.label} to the top level` : `Move ${card.label} to More`
                }
                className={`rounded-md p-1 transition ${card.inMore ? 'text-lime' : 'text-slate hover:text-cream'}`}
              >
                <Icon name="chevronRight" size={14} />
              </button>
              <button
                onClick={() => patch(key, { visible: !card.visible })}
                aria-pressed={!card.visible}
                aria-label={card.visible ? `Hide ${card.label}` : `Show ${card.label}`}
                className={`rounded-md p-1 transition ${card.visible ? 'text-slate hover:text-cream' : 'text-coral'}`}
              >
                <Icon name={card.visible ? 'check' : 'close'} size={14} />
              </button>
            </>
          );
        }}
      />

      <div className="mt-4 flex gap-2">
        <button onClick={onClose} className="ff-btn-secondary flex-1 py-3 text-[13px]">
          Cancel
        </button>
        <button
          onClick={save}
          disabled={busy}
          className="ff-btn-primary flex-[2] py-3 text-[13px] disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save layout'}
        </button>
      </div>
    </Sheet>
  );
}
