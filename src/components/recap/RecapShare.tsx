'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { Icon } from '@/components/ui/Icon';
import { drawShareGraphic, FORMATS, type ShareFormat, type ShareTheme } from '@/lib/share-graphics';
import type { Recap } from '@/lib/recap';

/**
 * A graphic from the week, built on this device.
 *
 * You choose exactly which lines appear, and only lines the recap marked as
 * shareable are offered at all — weight, measurements, photos, nutrition and
 * vitals are never among them, whatever else is on the page. The canvas never
 * leaves the browser: there is no upload and no public URL.
 */
export function RecapShare({ recap, displayName }: { recap: Recap; displayName: string }) {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [chosen, setChosen] = useState<string[]>(recap.shareable.slice(0, 2).map((item) => item.key));
  const [format, setFormat] = useState<ShareFormat>('SQUARE');
  const [theme, setTheme] = useState<ShareTheme>('DARK');
  const [showName, setShowName] = useState(false);
  const [busy, setBusy] = useState(false);

  const picked = recap.shareable.filter((item) => chosen.includes(item.key));
  const headline = picked[0]?.text ?? recap.headline;
  const subhead = picked[1]?.text ?? recap.label;
  const detail = picked.slice(2).map((item) => item.text).join(' · ') || null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawShareGraphic(canvas, {
      format,
      theme,
      headline,
      subhead,
      detail,
      displayName: showName ? displayName : null,
      dateLabel: recap.label,
      showLogo: true,
    });
  }, [format, theme, headline, subhead, detail, showName, displayName, recap.label]);

  function toggle(key: string) {
    setChosen((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  }

  async function toBlob(): Promise<Blob | null> {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  async function download() {
    setBusy(true);
    const blob = await toBlob();
    setBusy(false);
    if (!blob) {
      toast('Could not make the image', 'error');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fast-forward-${recap.weekStart}.png`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function share() {
    setBusy(true);
    const blob = await toBlob();
    setBusy(false);
    if (!blob) return;
    const file = new File([blob], `fast-forward-${recap.weekStart}.png`, { type: 'image/png' });
    // Not every browser can share a file; the download button always can.
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: headline }).catch(() => {});
    } else {
      toast('Sharing is not available here — download it instead', 'info');
    }
  }

  if (recap.shareable.length === 0) {
    return (
      <section className="ff-card">
        <h2 className="ff-label mb-2">Share a win</h2>
        <p className="text-[12px] leading-relaxed text-slate">
          Nothing from this week is set up to share yet. Streaks, clean pact weeks, money saved,
          movement totals and milestones all turn into a card here once they happen.
        </p>
      </section>
    );
  }

  return (
    <section className="ff-card">
      <h2 className="ff-label mb-1">Share a win</h2>
      <p className="mb-3 text-[11px] leading-relaxed text-slate">
        Pick what goes on the card. Weight, photos, nutrition and vitals are never offered here and
        never appear on it. The image is made on your phone and goes nowhere until you send it.
      </p>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {recap.shareable.map((item) => {
          const on = chosen.includes(item.key);
          return (
            <button
              key={item.key}
              onClick={() => toggle(item.key)}
              aria-pressed={on}
              className={`rounded-full border px-3 py-1.5 text-left text-[11px] font-bold transition ${
                on ? 'border-lime/40 bg-lime/10 text-lime' : 'border-hairline/[0.12] text-slate'
              }`}
            >
              {on ? '✓ ' : ''}
              {item.text}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-hairline/[0.1] bg-midnight p-2">
        <canvas ref={canvasRef} className="mx-auto h-auto w-full max-w-[280px] rounded-lg" />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {(Object.keys(FORMATS) as ShareFormat[]).map((option) => (
          <button
            key={option}
            onClick={() => setFormat(option)}
            aria-pressed={format === option}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              format === option ? 'border-lime bg-lime/10 text-lime' : 'border-hairline/[0.12] text-slate'
            }`}
          >
            {FORMATS[option].label.split(' · ')[0]}
          </button>
        ))}
        <button
          onClick={() => setTheme((current) => (current === 'DARK' ? 'LIGHT' : 'DARK'))}
          className="rounded-lg border border-hairline/[0.12] px-2.5 py-1.5 text-[11px] font-bold text-slate"
        >
          {theme === 'DARK' ? 'Dark' : 'Light'}
        </button>
        <button
          onClick={() => setShowName((on) => !on)}
          aria-pressed={showName}
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
            showName ? 'border-lime bg-lime/10 text-lime' : 'border-hairline/[0.12] text-slate'
          }`}
        >
          {showName ? '✓ My name' : 'Add my name'}
        </button>
      </div>

      <div className="mt-3 flex gap-2">
        <button onClick={download} disabled={busy} className="ff-btn-secondary flex-1 py-3 text-[12px]">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="download" size={14} />
            Download
          </span>
        </button>
        <button onClick={share} disabled={busy} className="ff-btn-primary flex-1 py-3 text-[12px]">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="share" size={14} />
            Share
          </span>
        </button>
      </div>
    </section>
  );
}
