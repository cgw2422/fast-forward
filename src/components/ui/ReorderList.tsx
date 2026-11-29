'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

export type ReorderItem = { key: string; label: string; hint?: string };

/**
 * A drag-to-reorder list that works the same with a thumb and with a mouse.
 *
 * Pointer events rather than HTML5 drag-and-drop, because HTML5 drag does not
 * fire on touch at all. The drag starts from a handle, not the row, so the
 * list can still be scrolled with a finger.
 */
export function ReorderList({
  items,
  onReorder,
  renderActions,
}: {
  items: ReorderItem[];
  onReorder: (keys: string[]) => void;
  renderActions?: (key: string) => ReactNode;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const order = useRef<string[]>(items.map((item) => item.key));
  order.current = items.map((item) => item.key);

  /** The row the pointer is currently over, by its midpoint. */
  const indexAt = useCallback((clientY: number) => {
    const positions = order.current
      .map((key) => {
        const node = rowRefs.current.get(key);
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return { key, middle: box.top + box.height / 2 };
      })
      .filter((entry): entry is { key: string; middle: number } => entry !== null);

    let index = positions.length;
    for (let i = 0; i < positions.length; i += 1) {
      if (clientY < positions[i].middle) {
        index = i;
        break;
      }
    }
    return index;
  }, []);

  function start(key: string, event: React.PointerEvent) {
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    setDragging(key);
    setOverIndex(order.current.indexOf(key));
  }

  function move(event: React.PointerEvent) {
    if (!dragging) return;
    event.preventDefault();
    setOverIndex(indexAt(event.clientY));
  }

  function end() {
    if (!dragging || overIndex === null) {
      setDragging(null);
      setOverIndex(null);
      return;
    }
    const current = [...order.current];
    const from = current.indexOf(dragging);
    current.splice(from, 1);
    // Removing the row first shifts every later target up by one.
    const to = Math.max(0, Math.min(current.length, overIndex > from ? overIndex - 1 : overIndex));
    current.splice(to, 0, dragging);
    setDragging(null);
    setOverIndex(null);
    if (current.join() !== order.current.join()) onReorder(current);
  }

  /** Keyboard equivalent, because a drag handle is useless without one. */
  function nudge(key: string, direction: -1 | 1) {
    const current = [...order.current];
    const from = current.indexOf(key);
    const to = from + direction;
    if (to < 0 || to >= current.length) return;
    [current[from], current[to]] = [current[to], current[from]];
    onReorder(current);
  }

  return (
    <ul className="space-y-1.5" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {items.map((item, index) => (
        <li
          key={item.key}
          ref={(node) => {
            if (node) rowRefs.current.set(item.key, node);
            else rowRefs.current.delete(item.key);
          }}
          className={`flex items-center gap-2 rounded-xl border bg-midnight px-2.5 py-2 transition ${
            dragging === item.key
              ? 'border-lime/50 opacity-90 shadow-card'
              : 'border-hairline/[0.08]'
          } ${dragging && overIndex === index && dragging !== item.key ? 'border-t-2 border-t-lime' : ''}`}
        >
          <button
            onPointerDown={(event) => start(item.key, event)}
            aria-label={`Move ${item.label}`}
            className="cursor-grab touch-none p-1 text-slate active:cursor-grabbing"
          >
            <Icon name="drag" size={16} />
          </button>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-bold text-cream">{item.label}</span>
            {item.hint ? (
              <span className="block truncate text-[10px] text-slate">{item.hint}</span>
            ) : null}
          </span>

          <span className="flex shrink-0 items-center gap-0.5">
            <button
              onClick={() => nudge(item.key, -1)}
              disabled={index === 0}
              aria-label={`Move ${item.label} up`}
              className="rounded-md p-1 text-slate transition hover:text-cream disabled:opacity-30"
            >
              <Icon name="chevronDown" size={14} className="rotate-180" />
            </button>
            <button
              onClick={() => nudge(item.key, 1)}
              disabled={index === items.length - 1}
              aria-label={`Move ${item.label} down`}
              className="rounded-md p-1 text-slate transition hover:text-cream disabled:opacity-30"
            >
              <Icon name="chevronDown" size={14} />
            </button>
            {renderActions?.(item.key)}
          </span>
        </li>
      ))}
    </ul>
  );
}
