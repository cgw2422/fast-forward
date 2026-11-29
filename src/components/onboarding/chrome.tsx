'use client';

import type { ReactNode } from 'react';

/** Shared furniture for every wizard step: title, progress, and the footer. */
export function StepShell({
  title,
  intro,
  stepNumber,
  totalSteps,
  children,
  onBack,
  onNext,
  onSkip,
  nextLabel = 'Continue',
  nextDisabled = false,
  busy = false,
}: {
  title: string;
  intro?: ReactNode;
  stepNumber: number;
  totalSteps: number;
  children: ReactNode;
  onBack?: () => void;
  onNext: () => void;
  onSkip?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-20 bg-midnight/95 px-4 pb-3 pt-5 backdrop-blur-xl safe-top">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate">
              Step {stepNumber} of {totalSteps}
            </span>
            {onSkip ? (
              <button
                type="button"
                onClick={onSkip}
                className="text-[12px] font-bold text-slate transition hover:text-cream"
              >
                Skip
              </button>
            ) : null}
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline/[0.1]"
            role="progressbar"
            aria-valuenow={stepNumber}
            aria-valuemin={1}
            aria-valuemax={totalSteps}
            aria-label="Setup progress"
          >
            <div
              className="h-full rounded-full bg-lime transition-all duration-500"
              style={{ width: `${(stepNumber / totalSteps) * 100}%` }}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 pb-40 pt-4">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-cream">{title}</h1>
          {intro ? <div className="mt-2 text-[15px] leading-relaxed text-slate">{intro}</div> : null}
          <div className="mt-6 space-y-4">{children}</div>
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-hairline/[0.08] bg-midnight/95 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-md gap-2">
          {onBack ? (
            <button type="button" onClick={onBack} className="ff-btn-secondary px-5 py-4">
              Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled || busy}
            className="ff-btn-primary flex-1 py-4 text-base"
          >
            {busy ? 'Saving…' : nextLabel}
          </button>
        </div>
      </footer>
    </div>
  );
}

/** A large, thumb-friendly choice. Used everywhere a question has options. */
export function ChoiceCard({
  selected,
  onClick,
  title,
  hint,
  icon,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  hint?: string;
  icon?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition active:scale-[0.99] ${
        selected ? 'border-lime bg-lime/[0.09]' : 'border-hairline/[0.1] bg-surface'
      }`}
    >
      {icon ? <span className="text-xl">{icon}</span> : null}
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-bold ${selected ? 'text-lime' : 'text-cream'}`}>
          {title}
        </span>
        {hint ? <span className="mt-0.5 block text-[12px] leading-snug text-slate">{hint}</span> : null}
      </span>
      <span
        aria-hidden
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
          selected ? 'border-lime bg-lime text-midnight' : 'border-hairline/20 text-transparent'
        }`}
      >
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    </button>
  );
}

/** A labelled field with room for an explanation of why it is asked. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="ff-label mb-1.5 block">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-[12px] leading-snug text-slate">{hint}</span> : null}
    </label>
  );
}

/** The quiet, reassuring note that explains why something is being asked. */
export function PrivacyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-hairline/[0.08] bg-surface/60 p-3.5 text-[12px] leading-relaxed text-slate">
      {children}
    </p>
  );
}
