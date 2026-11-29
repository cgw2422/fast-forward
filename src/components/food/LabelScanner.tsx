'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { NutritionConfirm, ParseFailure } from '@/components/food/NutritionConfirm';
import { draftFromParsed, draftsToPayload, type DraftFood, type MealSlotKey } from '@/lib/nutrition-draft';
import { parseLabelText } from '@/lib/nutrition-parse';
import {
  FULL_CROP,
  ensureReadableSize,
  fileToCanvas,
  preprocess,
  type Crop,
} from '@/lib/image-preprocess';

type Stage = 'pick' | 'adjust' | 'reading' | 'confirm' | 'failed';

/**
 * Photograph a nutrition label, read it on the device, then confirm what was
 * read.
 *
 * The picture is never uploaded. Preprocessing and OCR both happen on this
 * canvas, in this browser, with no API key and no per-scan cost.
 */
export function LabelScanner({
  date,
  slot,
  onDone,
  onCancel,
}: {
  date: string;
  slot: MealSlotKey;
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [stage, setStage] = useState<Stage>('pick');
  const [original, setOriginal] = useState<HTMLCanvasElement | null>(null);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [crop, setCrop] = useState<Crop>(FULL_CROP);
  const [threshold, setThreshold] = useState(false);
  const [progress, setProgress] = useState({ ratio: 0, label: '' });
  const [drafts, setDrafts] = useState<DraftFood[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rawText, setRawText] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [busy, setBusy] = useState(false);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  /** Redraws the preview whenever an adjustment changes. */
  const paint = useCallback(() => {
    const host = previewRef.current;
    if (!host || !original) return;
    const canvas = preprocess(original, { rotation, crop, enhance: true, threshold });
    canvas.className = 'mx-auto max-h-[46vh] w-auto max-w-full rounded-xl';
    host.replaceChildren(canvas);
  }, [original, rotation, crop, threshold]);

  useEffect(() => {
    if (stage === 'adjust') paint();
  }, [stage, paint]);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('That file is not an image', 'error');
      return;
    }
    try {
      const canvas = await fileToCanvas(file);
      setOriginal(canvas);
      setRotation(0);
      setCrop(FULL_CROP);
      setThreshold(false);
      setStage('adjust');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not open that image', 'error');
    }
  }

  async function read() {
    if (!original) return;
    setStage('reading');
    setProgress({ ratio: 0, label: 'Getting ready' });
    try {
      const { readImage } = await import('@/lib/ocr');
      const prepared = ensureReadableSize(
        preprocess(original, { rotation, crop, enhance: true, threshold })
      );
      const result = await readImage(prepared, (ratio, label) => setProgress({ ratio, label }));
      setRawText(result.text);

      const parsed = parseLabelText(result.text);
      const found = Object.keys(parsed.nutrients).length;

      if (found === 0) {
        setWarnings([
          ...parsed.warnings,
          threshold
            ? 'High contrast did not help either. You can paste the numbers in instead, or type them by hand.'
            : 'Try the high-contrast switch, or crop tighter so the panel fills the frame.',
        ]);
        setStage('failed');
        return;
      }

      const confidenceNote =
        result.confidence > 0 && result.confidence < 60
          ? ['The photo was hard to read, so check every value before saving.']
          : [];
      setWarnings([...confidenceNote, ...parsed.warnings]);
      setDrafts([draftFromParsed(parsed, slot)]);
      setStage('confirm');
    } catch (error) {
      setWarnings([
        error instanceof Error ? error.message : 'The reader could not start.',
        'The reader downloads about 6 MB the first time. Check your connection and try again, or paste the numbers in instead.',
      ]);
      setStage('failed');
    }
  }

  async function save() {
    setBusy(true);
    const response = await fetch('/api/food/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ foods: draftsToPayload(drafts), date, source: 'scan' }),
    });
    setBusy(false);
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      toast(data.achievement ? `🏆 ${data.achievement}` : `+${data.calories ?? 0} cal`);
      router.refresh();
      onDone();
    } else {
      const data = await response.json().catch(() => ({}));
      toast(data.error ?? 'Could not save that', 'error');
    }
  }

  /* --------------------------------------------------------------- views */

  if (stage === 'pick') {
    return (
      <div className="space-y-3">
        <p className="text-[12px] leading-relaxed text-slate">
          Point the camera at the nutrition panel so it fills the frame, with the text upright and
          the light even. The picture is read on your phone and never leaves it.
        </p>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => pickFile(event.target.files?.[0])}
        />
        <input
          ref={uploadRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => pickFile(event.target.files?.[0])}
        />

        <button onClick={() => cameraRef.current?.click()} className="ff-btn-primary w-full py-3.5">
          📷 Take a photo
        </button>
        <button onClick={() => uploadRef.current?.click()} className="ff-btn-secondary w-full py-3.5">
          🖼 Choose a picture or screenshot
        </button>
        <button onClick={onCancel} className="w-full py-2 text-[12px] font-bold text-slate">
          Cancel
        </button>
      </div>
    );
  }

  if (stage === 'adjust') {
    return (
      <div className="space-y-3">
        <div ref={previewRef} className="rounded-xl bg-midnight p-2" />

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setRotation((r) => (((r + 270) % 360) as 0 | 90 | 180 | 270))}
            className="ff-btn-secondary py-2.5 text-[12px]"
          >
            ↺ Rotate left
          </button>
          <button
            onClick={() => setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))}
            className="ff-btn-secondary py-2.5 text-[12px]"
          >
            ↻ Rotate right
          </button>
        </div>

        <CropControls crop={crop} onChange={setCrop} />

        <button
          onClick={() => setThreshold((on) => !on)}
          aria-pressed={threshold}
          className={`w-full rounded-xl border px-3 py-2.5 text-[12px] font-bold transition ${
            threshold
              ? 'border-lime bg-lime/10 text-lime'
              : 'border-hairline/[0.12] bg-midnight text-cream'
          }`}
        >
          {threshold ? '✓ High contrast on' : 'High contrast (for shadows or glare)'}
        </button>

        <div className="flex gap-2">
          <button onClick={() => setStage('pick')} className="ff-btn-secondary flex-1 py-3 text-[13px]">
            Retake
          </button>
          <button onClick={read} className="ff-btn-primary flex-[2] py-3 text-[13px]">
            Read the label
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'reading') {
    return (
      <div className="ff-card space-y-3 py-8 text-center">
        <div className="text-2xl">🔍</div>
        <p className="text-[13px] font-bold text-cream">{progress.label}…</p>
        <div className="mx-auto h-1.5 w-48 overflow-hidden rounded-full bg-hairline/[0.08]">
          <div
            className="h-full rounded-full bg-lime transition-[width] duration-300"
            style={{ width: `${Math.round(Math.max(0.03, progress.ratio) * 100)}%` }}
          />
        </div>
        <p className="text-[11px] leading-relaxed text-slate">
          Running on your phone. The first scan downloads the reader, which takes a moment; after
          that it is instant and works offline.
        </p>
      </div>
    );
  }

  if (stage === 'failed') {
    return (
      <div className="space-y-3">
        <ParseFailure messages={warnings} onRetry={() => setStage('adjust')} />
        {rawText.trim() ? (
          <div className="ff-card">
            <button
              onClick={() => setShowRaw((on) => !on)}
              aria-expanded={showRaw}
              className="text-[11px] font-bold text-lime"
            >
              {showRaw ? 'Hide what was read' : 'Show what was read'}
            </button>
            {showRaw ? (
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate">
                {rawText}
              </pre>
            ) : null}
          </div>
        ) : null}
        <button onClick={onCancel} className="w-full py-2 text-[12px] font-bold text-slate">
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <NutritionConfirm
        drafts={drafts}
        onChange={setDrafts}
        warnings={warnings}
        busy={busy}
        onSave={save}
        onCancel={() => setStage('adjust')}
      />
      {rawText.trim() ? (
        <div className="ff-card">
          <button
            onClick={() => setShowRaw((on) => !on)}
            aria-expanded={showRaw}
            className="text-[11px] font-bold text-slate"
          >
            {showRaw ? 'Hide what was read' : 'Show what was read'}
          </button>
          {showRaw ? (
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate">
              {rawText}
            </pre>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- crop */

/**
 * Edge sliders rather than a drag box: on a phone, dragging a crop handle
 * inside a scrolling sheet fights the scroll. Four sliders always work.
 */
function CropControls({ crop, onChange }: { crop: Crop; onChange: (next: Crop) => void }) {
  const [open, setOpen] = useState(false);
  const cropped = crop.x > 0 || crop.y > 0 || crop.width < 1 || crop.height < 1;

  const edges = [
    { key: 'left', value: crop.x, max: 0.6 },
    { key: 'right', value: 1 - (crop.x + crop.width), max: 0.6 },
    { key: 'top', value: crop.y, max: 0.6 },
    { key: 'bottom', value: 1 - (crop.y + crop.height), max: 0.6 },
  ] as const;

  function setEdge(key: (typeof edges)[number]['key'], amount: number) {
    const next = { ...crop };
    if (key === 'left') {
      const right = crop.x + crop.width;
      next.x = Math.min(amount, right - 0.1);
      next.width = right - next.x;
    } else if (key === 'right') {
      next.width = Math.max(0.1, 1 - amount - crop.x);
    } else if (key === 'top') {
      const bottom = crop.y + crop.height;
      next.y = Math.min(amount, bottom - 0.1);
      next.height = bottom - next.y;
    } else {
      next.height = Math.max(0.1, 1 - amount - crop.y);
    }
    onChange(next);
  }

  return (
    <div className="rounded-xl border border-hairline/[0.1] bg-midnight p-2.5">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setOpen((on) => !on)}
          aria-expanded={open}
          className="text-[12px] font-bold text-cream"
        >
          ✂️ Crop {cropped ? '· adjusted' : ''}
        </button>
        {cropped ? (
          <button onClick={() => onChange(FULL_CROP)} className="text-[11px] font-bold text-slate">
            Reset
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-2 space-y-2">
          {edges.map((edge) => (
            <label key={edge.key} className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate">
                {edge.key}
              </span>
              <input
                type="range"
                min={0}
                max={edge.max}
                step={0.01}
                value={edge.value}
                onChange={(event) => setEdge(edge.key, Number(event.target.value))}
                className="h-1.5 w-full accent-lime"
              />
            </label>
          ))}
          <p className="text-[10px] leading-snug text-slate">
            Trim away everything but the nutrition panel — the fewer words on the page, the better
            the reading.
          </p>
        </div>
      ) : null}
    </div>
  );
}
