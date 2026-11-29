'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SettingsGroup, SegmentedRow, Toggle } from './Controls';
import { useToast } from '@/components/ui/Toast';

const THEMES: { value: 'dark' | 'light'; label: string; hint: string; swatch: string; swatchBorder: string }[] = [
  {
    value: 'dark',
    label: 'Midnight',
    hint: 'The signature look',
    swatch: 'linear-gradient(135deg, #101828 0%, #182230 100%)',
    swatchBorder: 'rgba(255,255,255,0.12)',
  },
  {
    value: 'light',
    label: 'Daylight',
    hint: 'Easier in bright sun',
    swatch: 'linear-gradient(135deg, #F7F7F5 0%, #FFFFFF 100%)',
    swatchBorder: 'rgba(16,24,40,0.14)',
  },
];

export function UnitSettings({
  weightUnit,
  volumeUnit,
  distanceUnit,
  use24Hour,
  theme,
}: {
  weightUnit: string;
  volumeUnit: string;
  distanceUnit: string;
  use24Hour: boolean;
  theme: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [state, setState] = useState({ weightUnit, volumeUnit, distanceUnit, use24Hour });
  const [themeState, setThemeState] = useState(theme === 'light' ? 'light' : 'dark');
  const [savingTheme, setSavingTheme] = useState(false);

  async function setTheme(next: 'dark' | 'light') {
    if (next === themeState) return;
    const previous = themeState;
    setThemeState(next);
    setSavingTheme(true);
    // Flip it locally first so the change is instant, then persist it.
    document.documentElement.setAttribute('data-theme', next);
    const response = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'profile', theme: next }),
    });
    setSavingTheme(false);
    if (!response.ok) {
      setThemeState(previous);
      document.documentElement.setAttribute('data-theme', previous);
      toast('Could not save', 'error');
      return;
    }
    router.refresh();
  }

  async function patch(changes: Partial<typeof state>) {
    const previous = state;
    setState({ ...state, ...changes });
    const response = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'preferences', ...changes }),
    });
    if (!response.ok) {
      setState(previous);
      toast('Could not save', 'error');
      return;
    }
    router.refresh();
  }

  return (
    <div className="animate-fade-up pb-4">
      <SettingsGroup title="Units">
        <SegmentedRow
          label="Weight"
          value={state.weightUnit}
          options={[
            { value: 'LB', label: 'lb' },
            { value: 'KG', label: 'kg' },
          ]}
          onChange={(v) => patch({ weightUnit: v })}
        />
        <SegmentedRow
          label="Volume"
          value={state.volumeUnit}
          options={[
            { value: 'OZ', label: 'oz' },
            { value: 'ML', label: 'mL' },
            { value: 'L', label: 'L' },
          ]}
          onChange={(v) => patch({ volumeUnit: v })}
        />
        <SegmentedRow
          label="Distance"
          value={state.distanceUnit}
          options={[
            { value: 'MI', label: 'miles' },
            { value: 'KM', label: 'km' },
          ]}
          onChange={(v) => patch({ distanceUnit: v })}
        />
      </SettingsGroup>

      <SettingsGroup title="Time">
        <Toggle
          label="24-hour time"
          hint={state.use24Hour ? '18:42' : '6:42 PM'}
          checked={state.use24Hour}
          onChange={(v) => patch({ use24Hour: v })}
        />
      </SettingsGroup>

      <SettingsGroup title="Appearance">
        <div className="px-4 py-4">
          <div className="grid grid-cols-2 gap-2">
            {THEMES.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={savingTheme}
                onClick={() => setTheme(option.value)}
                aria-pressed={themeState === option.value}
                className={`rounded-2xl border p-3 text-left transition ${
                  themeState === option.value
                    ? 'border-lime/60 bg-lime/10'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <span
                  className="mb-2 block h-10 rounded-xl border"
                  style={{ background: option.swatch, borderColor: option.swatchBorder }}
                />
                <span className="block text-sm font-semibold text-cream">{option.label}</span>
                <span className="block text-[11px] text-slate">{option.hint}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate">
            Saved to your account, so it follows you to any device you sign in on.
          </p>
        </div>
      </SettingsGroup>

      <p className="mt-4 px-1 text-[11px] leading-relaxed text-slate">
        Changing units converts everything already recorded — your history is stored in a neutral format, so nothing
        is lost or re-typed.
      </p>
    </div>
  );
}
