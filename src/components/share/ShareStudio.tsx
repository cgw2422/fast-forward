'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import {
  drawShareGraphic,
  FORMATS,
  suggestedCaption,
  type ShareFormat,
  type ShareSpec,
  type ShareTheme,
} from '@/lib/share-graphics';

export type ShareOption = {
  id: string;
  kind: string;
  label: string;
  headline: string;
  subhead: string;
  detail?: string | null;
  /** Weight figures are opt-in, per graphic, and never pre-selected. */
  sensitive?: boolean;
};

export type SharePhoto = { id: string; label: string; angle: string };

export function ShareStudio({
  options,
  photos,
  displayName,
  challengeName,
  todayLabel,
}: {
  options: ShareOption[];
  photos: SharePhoto[];
  displayName: string;
  challengeName: string | null;
  todayLabel: string;
}) {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? '');
  const [format, setFormat] = useState<ShareFormat>('SQUARE');
  const [theme, setTheme] = useState<ShareTheme>('DARK');
  const [showLogo, setShowLogo] = useState(true);
  const [showName, setShowName] = useState(false);
  const [showChallenge, setShowChallenge] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [includeSensitive, setIncludeSensitive] = useState(false);
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [captionTouched, setCaptionTouched] = useState(false);
  const [loaded, setLoaded] = useState<HTMLImageElement[]>([]);
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () => options.find((o) => o.id === selectedId) ?? options[0] ?? null,
    [options, selectedId]
  );

  // Load any chosen photos into memory. They are fetched through the same
  // authenticated route as everywhere else; nothing becomes public.
  useEffect(() => {
    let cancelled = false;
    if (photoIds.length === 0) {
      setLoaded([]);
      return;
    }
    Promise.all(
      photoIds.map(
        (id) =>
          new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('load failed'));
            img.src = `/api/photos/${id}/file`;
          })
      )
    )
      .then((images) => {
        if (!cancelled) setLoaded(images);
      })
      .catch(() => {
        if (!cancelled) toast('Could not load that photo', 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [photoIds, toast]);

  const spec: ShareSpec | null = useMemo(() => {
    if (!selected) return null;
    return {
      format,
      theme,
      headline: selected.headline,
      subhead: selected.subhead,
      detail: selected.sensitive && !includeSensitive ? null : (selected.detail ?? null),
      caption: caption || null,
      displayName: showName ? displayName : null,
      challengeName: showChallenge ? challengeName : null,
      dateLabel: showDate ? todayLabel : null,
      showLogo,
      photos: loaded,
      photoLabels: photoIds.map((id) => photos.find((p) => p.id === id)?.label ?? ''),
    };
  }, [
    selected,
    format,
    theme,
    includeSensitive,
    caption,
    showName,
    displayName,
    showChallenge,
    challengeName,
    showDate,
    todayLabel,
    showLogo,
    loaded,
    photoIds,
    photos,
  ]);

  useEffect(() => {
    if (canvasRef.current && spec) drawShareGraphic(canvasRef.current, spec);
  }, [spec]);

  useEffect(() => {
    if (!selected || captionTouched) return;
    setCaption(
      suggestedCaption({
        kind: selected.kind,
        headline: selected.headline,
        subhead: selected.subhead,
        detail: selected.sensitive && !includeSensitive ? null : selected.detail,
      })
    );
  }, [selected, captionTouched, includeSensitive]);

  async function toBlob(): Promise<Blob | null> {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  async function download() {
    setBusy(true);
    const blob = await toBlob();
    setBusy(false);
    if (!blob) {
      toast('Could not build the image', 'error');
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `fast-forward-${selected?.kind ?? 'win'}.png`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast('Saved to your downloads');
  }

  async function share() {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], 'fast-forward.png', { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], text: caption });
      } catch {
        // A cancelled share is not an error worth shouting about.
      }
      return;
    }
    await download();
    toast('Sharing is not available here, so the image was downloaded instead', 'info');
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      toast('Caption copied');
    } catch {
      toast('Long-press the caption to copy it', 'info');
    }
  }

  function togglePhoto(id: string) {
    setPhotoIds((current) => {
      if (current.includes(id)) return current.filter((p) => p !== id);
      // Two at most: before and after.
      return current.length >= 2 ? [current[1]!, id] : [...current, id];
    });
  }

  if (!selected) {
    return (
      <div className="ff-card text-sm text-slate">
        Nothing to brag about just yet. Log a few days and your wins show up here.
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-4 pb-8 pt-2 lg:grid lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="lg:sticky lg:top-4">
        <div className="overflow-hidden rounded-2xl border border-hairline/[0.08] bg-surface p-3">
          <canvas
            ref={canvasRef}
            className="mx-auto block h-auto w-full max-w-[320px] rounded-xl"
            aria-label="Preview of the graphic you are about to share"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={share} className="ff-btn-primary py-3.5">
            Share
          </button>
          <button type="button" disabled={busy} onClick={download} className="ff-btn-secondary py-3.5">
            Download
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <section>
          <h2 className="ff-label mb-2">What are you sharing?</h2>
          <div className="space-y-2">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setSelectedId(option.id);
                  setCaptionTouched(false);
                }}
                aria-pressed={option.id === selectedId}
                className={`w-full rounded-2xl border p-3 text-left transition ${
                  option.id === selectedId ? 'border-lime bg-lime/[0.09]' : 'border-hairline/[0.1] bg-surface'
                }`}
              >
                <span className="block text-[14px] font-bold text-cream">{option.label}</span>
                <span className="block text-[11px] text-slate">
                  {option.headline} · {option.subhead}
                </span>
              </button>
            ))}
          </div>
        </section>

        {selected.sensitive ? (
          <label className="flex items-start gap-3 rounded-2xl border border-coral/25 bg-coral/[0.06] p-3.5">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-coral"
              checked={includeSensitive}
              onChange={(e) => setIncludeSensitive(e.target.checked)}
            />
            <span className="text-[13px] leading-snug text-cream">
              Include my weight on this graphic
              <span className="mt-0.5 block text-[11px] text-slate">
                Off by default. Nobody inside Fast Forward can see your weight either way — this
                only affects the image you are about to export.
              </span>
            </span>
          </label>
        ) : null}

        {photos.length > 0 ? (
          <section>
            <h2 className="ff-label mb-2">Add a photo (optional)</h2>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => togglePhoto(photo.id)}
                  aria-pressed={photoIds.includes(photo.id)}
                  className={`shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    photoIds.includes(photo.id) ? 'border-lime' : 'border-transparent'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/photos/${photo.id}/file`}
                    alt={photo.label}
                    className="h-24 w-[72px] object-cover"
                  />
                  <span className="block bg-surface px-1 py-0.5 text-[9px] text-slate">{photo.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate">
              Pick one, or two for a before and after. The image is built on your device — your
              photos are never uploaded anywhere or made public by doing this.
            </p>
          </section>
        ) : null}

        <section>
          <h2 className="ff-label mb-2">Size</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(FORMATS) as ShareFormat[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFormat(key)}
                aria-pressed={format === key}
                className={`rounded-xl border px-2 py-2.5 text-[11px] font-bold transition ${
                  format === key ? 'border-lime bg-lime/10 text-lime' : 'border-hairline/[0.1] text-slate'
                }`}
              >
                {FORMATS[key].label.split(' · ')[0]}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="ff-label mb-2">Look</h2>
          <div className="grid grid-cols-2 gap-2">
            {(['DARK', 'LIGHT'] as ShareTheme[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTheme(key)}
                aria-pressed={theme === key}
                className={`rounded-xl border px-3 py-2.5 text-[12px] font-bold transition ${
                  theme === key ? 'border-lime bg-lime/10 text-lime' : 'border-hairline/[0.1] text-slate'
                }`}
              >
                {key === 'DARK' ? 'Midnight' : 'Daylight'}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <h2 className="ff-label mb-1">Include</h2>
          {[
            ['Fast Forward logo', showLogo, setShowLogo] as const,
            ['My name', showName, setShowName] as const,
            ['Challenge name', showChallenge, setShowChallenge] as const,
            ["Today's date", showDate, setShowDate] as const,
          ].map(([label, value, set]) =>
            label === 'Challenge name' && !challengeName ? null : (
              <label
                key={label}
                className="flex items-center justify-between rounded-xl border border-hairline/[0.08] bg-surface px-3.5 py-2.5"
              >
                <span className="text-[13px] text-cream">{label}</span>
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-lime"
                  checked={value}
                  onChange={(e) => set(e.target.checked)}
                />
              </label>
            )
          )}
        </section>

        <section>
          <h2 className="ff-label mb-2">Caption</h2>
          <textarea
            className="ff-input min-h-[5rem] resize-none"
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value);
              setCaptionTouched(true);
            }}
          />
          <button type="button" onClick={copyCaption} className="ff-btn-secondary mt-2 w-full py-2.5 text-xs">
            Copy caption
          </button>
        </section>

        <p className="rounded-2xl border border-hairline/[0.08] bg-surface/60 p-3.5 text-[11px] leading-relaxed text-slate">
          Once you share this outside Fast Forward, it is out of our hands — we cannot control who
          sees it, saves it or passes it on. Nothing here changes what anyone can see inside the
          app, and your weight and photos stay private to you regardless.
        </p>
      </div>
    </div>
  );
}
