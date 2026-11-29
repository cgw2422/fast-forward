'use client';

import { CATEGORY } from '@/lib/chart-theme';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import {
  classifyBloodPressure,
  formatSleep,
  MEASUREMENT_PRESETS,
  mgdlToMmol,
  RESTING_HR_NAME,
  RESTING_HR_UNIT,
} from '@/lib/vitals';

type BP = { id: string; systolic: number; diastolic: number; pulse: number | null; when: string; sortKey: number; label: string };
type Sleep = { id: string; minutes: number; quality: number | null; when: string; sortKey: number; label: string };
type Glucose = { id: string; mgdl: number; context: string | null; when: string; sortKey: number; label: string };
type Ketone = { id: string; mmol: number; when: string; sortKey: number; label: string };
type Measurement = { id: string; name: string; value: number; unit: string; when: string; sortKey: number };

const CHART_STYLE = {
  background: 'rgb(var(--c-raised))',
  border: '1px solid rgb(var(--c-hairline) / 0.14)',
  borderRadius: 12,
  fontSize: 12,
};

export function VitalsView({
  enabled,
  bloodPressure,
  sleep,
  glucose,
  ketones,
  measurements,
}: {
  enabled: {
    bloodPressure: boolean;
    sleep: boolean;
    glucose: boolean;
    ketones: boolean;
    measurements: boolean;
    restingHeartRate: boolean;
  };
  bloodPressure: BP[];
  sleep: Sleep[];
  glucose: Glucose[];
  ketones: Ketone[];
  measurements: Measurement[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [sheet, setSheet] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [bpForm, setBpForm] = useState({ systolic: '', diastolic: '', pulse: '', note: '' });
  const [sleepForm, setSleepForm] = useState({ hours: '7', minutes: '30', quality: 0, note: '' });
  const [glucoseForm, setGlucoseForm] = useState({ value: '', unit: 'MGDL', context: '' });
  const [ketoneForm, setKetoneForm] = useState({ mmol: '', method: '' });
  const [measureForm, setMeasureForm] = useState({ name: 'Waist', value: '', unit: 'in' });
  const [heartRate, setHeartRate] = useState('');

  // Resting heart rate shares the measurement table, so it is filtered out of
  // the body-measurement lists and given its own screen.
  const restingHeartRates = measurements.filter((m) => m.name === RESTING_HR_NAME);
  const bodyMeasurements = measurements.filter((m) => m.name !== RESTING_HR_NAME);

  const tabs = [
    enabled.bloodPressure && { key: 'bp', label: 'BP' },
    enabled.sleep && { key: 'sleep', label: 'Sleep' },
    enabled.restingHeartRate && { key: 'rhr', label: 'Heart rate' },
    enabled.measurements && { key: 'measure', label: 'Measure' },
    enabled.glucose && { key: 'glucose', label: 'Glucose' },
    enabled.ketones && { key: 'ketones', label: 'Ketones' },
  ].filter(Boolean) as { key: string; label: string }[];

  const [tab, setTab] = useState(tabs[0]?.key ?? 'bp');

  async function post(body: Record<string, unknown>, success: string) {
    setBusy(true);
    const response = await fetch('/api/vitals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      toast(data.error ?? 'Could not save', 'error');
      return false;
    }
    toast(success);
    setSheet(null);
    router.refresh();
    return true;
  }

  async function remove(kind: string, id: string) {
    const response = await fetch(`/api/vitals?kind=${kind}&id=${id}`, { method: 'DELETE' });
    if (response.ok) {
      toast('Removed', 'info');
      router.refresh();
    }
  }

  if (tabs.length === 0) {
    return (
      <div className="animate-fade-up pt-2">
        <div className="ff-card py-10 text-center">
          <p className="text-sm text-slate">
            No health modules are switched on. Turn some on in Settings → Tracking.
          </p>
        </div>
      </div>
    );
  }

  const latestBp = bloodPressure[0];
  const band = latestBp ? classifyBloodPressure(latestBp.systolic, latestBp.diastolic) : null;

  const chartData = <T extends { sortKey: number; label: string }>(rows: T[]) =>
    [...rows].sort((a, b) => a.sortKey - b.sortKey).slice(-30);

  const avg = (nums: number[]) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);
  const last7 = <T extends { sortKey: number }>(rows: T[]) => {
    const cutoff = Date.now() - 7 * 86_400_000;
    return rows.filter((r) => r.sortKey >= cutoff);
  };

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
              tab === t.key ? 'bg-lime text-midnight' : 'text-slate'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ------------------------------------------------- blood pressure */}
      {tab === 'bp' ? (
        <>
          {latestBp && band ? (
            <div className="ff-card">
              <div className="ff-label">Latest</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[2.4rem] font-black leading-none text-cream">
                  {latestBp.systolic}/{latestBp.diastolic}
                </span>
                <span className={`text-sm font-bold text-${band.tone}`}>{band.label}</span>
              </div>
              <p className="mt-1 text-xs text-slate">
                {latestBp.when}
                {latestBp.pulse ? ` · ${latestBp.pulse} bpm` : ''}
              </p>
              {band.advice ? (
                <div className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.07] p-3">
                  <p className="text-[13px] leading-relaxed text-cream/90">{band.advice}</p>
                </div>
              ) : null}
              {last7(bloodPressure).length > 0 ? (
                <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate">
                  7-day average {Math.round(avg(last7(bloodPressure).map((e) => e.systolic)))}/
                  {Math.round(avg(last7(bloodPressure).map((e) => e.diastolic)))}
                </p>
              ) : null}
            </div>
          ) : null}

          {bloodPressure.length >= 2 ? (
            <div className="ff-card">
              <div className="ff-label mb-3">Trend</div>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData(bloodPressure)} margin={{ top: 6, right: 6, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke="rgb(var(--c-hairline) / 0.07)" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={26} tick={{ fill: CATEGORY.neutral, fontSize: 10 }} />
                    <YAxis tickLine={false} axisLine={false} width={34} tick={{ fill: CATEGORY.neutral, fontSize: 10 }} />
                    <Tooltip contentStyle={CHART_STYLE} labelStyle={{ color: 'rgb(var(--c-cream))' }} />
                    <Line type="monotone" dataKey="systolic" name="Systolic" stroke={CATEGORY.pact} strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="diastolic" name="Diastolic" stroke={CATEGORY.water} strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          <button onClick={() => setSheet('bp')} className="ff-btn-primary w-full py-4 text-base">
            Log blood pressure
          </button>

          <HistoryList
            rows={bloodPressure.map((e) => ({
              id: e.id,
              primary: `${e.systolic}/${e.diastolic}`,
              secondary: `${e.when}${e.pulse ? ` · ${e.pulse} bpm` : ''}`,
            }))}
            onDelete={(id) => remove('blood_pressure', id)}
            empty="No readings yet."
          />
        </>
      ) : null}

      {/* ------------------------------------------------------------ sleep */}
      {tab === 'sleep' ? (
        <>
          {sleep.length > 0 ? (
            <div className="ff-card">
              <div className="ff-label">Last night</div>
              <div className="mt-1 text-[2.4rem] font-black leading-none text-cream">
                {formatSleep(sleep[0].minutes)}
              </div>
              <p className="mt-1 text-xs text-slate">
                {sleep[0].when}
                {sleep[0].quality ? ` · quality ${sleep[0].quality}/5` : ''}
              </p>
              {last7(sleep).length > 0 ? (
                <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate">
                  7-night average {formatSleep(Math.round(avg(last7(sleep).map((e) => e.minutes))))}
                </p>
              ) : null}
            </div>
          ) : null}

          {sleep.length >= 2 ? (
            <div className="ff-card">
              <div className="ff-label mb-3">Hours slept</div>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData(sleep).map((s) => ({ ...s, hours: Math.round((s.minutes / 60) * 10) / 10 }))}
                    margin={{ top: 6, right: 6, bottom: 0, left: -20 }}
                  >
                    <CartesianGrid stroke="rgb(var(--c-hairline) / 0.07)" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={26} tick={{ fill: CATEGORY.neutral, fontSize: 10 }} />
                    <YAxis tickLine={false} axisLine={false} width={30} tick={{ fill: CATEGORY.neutral, fontSize: 10 }} />
                    <Tooltip contentStyle={CHART_STYLE} labelStyle={{ color: 'rgb(var(--c-cream))' }} formatter={(v: number) => [`${v} h`, 'Slept']} />
                    <Line type="monotone" dataKey="hours" stroke={CATEGORY.water} strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          <button onClick={() => setSheet('sleep')} className="ff-btn-primary w-full py-4 text-base">
            Log sleep
          </button>

          <HistoryList
            rows={sleep.map((e) => ({
              id: e.id,
              primary: formatSleep(e.minutes),
              secondary: `${e.when}${e.quality ? ` · ${e.quality}/5` : ''}`,
            }))}
            onDelete={(id) => remove('sleep', id)}
            empty="No sleep logged yet."
          />
        </>
      ) : null}

      {/* ----------------------------------------------------- measurements */}
      {tab === 'measure' ? (
        <>
          <button onClick={() => setSheet('measure')} className="ff-btn-primary w-full py-4 text-base">
            Log a measurement
          </button>
          {MEASUREMENT_PRESETS.map((name) => {
            const rows = bodyMeasurements.filter((m) => m.name === name);
            if (rows.length === 0) return null;
            const latest = rows[0];
            const first = rows[rows.length - 1];
            const change = latest.value - first.value;
            return (
              <div key={name} className="ff-card flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="ff-label">{name}</div>
                  <div className="mt-1 text-xl font-extrabold text-cream">
                    {latest.value} {latest.unit}
                  </div>
                  <p className="text-[11px] text-slate">{latest.when}</p>
                </div>
                {rows.length > 1 ? (
                  <div className="text-right">
                    <div className={`text-sm font-bold ${change < 0 ? 'text-mint' : 'text-cream'}`}>
                      {change > 0 ? '+' : ''}
                      {change.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-slate">since start</div>
                  </div>
                ) : null}
              </div>
            );
          })}
          <HistoryList
            rows={bodyMeasurements.map((m) => ({
              id: m.id,
              primary: `${m.name} — ${m.value} ${m.unit}`,
              secondary: m.when,
            }))}
            onDelete={(id) => remove('measurement', id)}
            empty="No measurements yet."
          />
        </>
      ) : null}

      {/* ----------------------------------------------- resting heart rate */}
      {tab === 'rhr' ? (
        <>
          <div className="ff-card">
            <div className="ff-label">Resting heart rate</div>
            <p className="mt-1 text-[12px] leading-relaxed text-slate">
              Easiest first thing in the morning, before you get up. It is a number to watch over
              weeks, not days.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                className="ff-input flex-1"
                type="number"
                inputMode="numeric"
                placeholder="58"
                aria-label="Resting heart rate in beats per minute"
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
              />
              <button
                type="button"
                disabled={busy || !heartRate}
                onClick={async () => {
                  const value = Number(heartRate);
                  if (!value) return;
                  await post(
                    { kind: 'measurement', name: RESTING_HR_NAME, value, unit: RESTING_HR_UNIT },
                    'Logged'
                  );
                  setHeartRate('');
                }}
                className="ff-btn-primary px-5"
              >
                Log
              </button>
            </div>
          </div>

          {restingHeartRates.length > 1 ? (
            <div className="ff-card">
              <div className="ff-label mb-2">Trend</div>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart
                  data={[...restingHeartRates].reverse().map((m) => ({ when: m.when, value: m.value }))}
                  margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="when" tick={{ fontSize: 10, fill: 'rgb(var(--c-slate))' }} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis domain={['dataMin - 4', 'dataMax + 4']} tick={{ fontSize: 10, fill: 'rgb(var(--c-slate))' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} bpm`, 'Resting']} />
                  <Line dataKey="value" stroke="rgb(var(--c-coral))" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : null}

          <HistoryList
            rows={restingHeartRates.map((m) => ({
              id: m.id,
              primary: `${m.value} bpm`,
              secondary: m.when,
            }))}
            onDelete={(id) => remove('measurement', id)}
            empty="No readings yet."
          />
        </>
      ) : null}

      {/* ---------------------------------------------------------- glucose */}
      {tab === 'glucose' ? (
        <>
          <button onClick={() => setSheet('glucose')} className="ff-btn-primary w-full py-4 text-base">
            Log blood glucose
          </button>
          <HistoryList
            rows={glucose.map((e) => ({
              id: e.id,
              primary: `${e.mgdl} mg/dL · ${mgdlToMmol(e.mgdl).toFixed(1)} mmol/L`,
              secondary: `${e.when}${e.context ? ` · ${e.context}` : ''}`,
            }))}
            onDelete={(id) => remove('glucose', id)}
            empty="No readings yet."
          />
        </>
      ) : null}

      {/* ---------------------------------------------------------- ketones */}
      {tab === 'ketones' ? (
        <>
          <button onClick={() => setSheet('ketones')} className="ff-btn-primary w-full py-4 text-base">
            Log ketones
          </button>
          <HistoryList
            rows={ketones.map((e) => ({ id: e.id, primary: `${e.mmol} mmol/L`, secondary: e.when }))}
            onDelete={(id) => remove('ketones', id)}
            empty="No readings yet."
          />
        </>
      ) : null}

      <p className="px-1 text-[11px] leading-relaxed text-slate">
        Fast Forward records what you enter. It does not diagnose conditions or advise on medication — take
        anything concerning to a clinician.
      </p>

      {/* ----------------------------------------------------------- sheets */}
      <Sheet open={sheet === 'bp'} onClose={() => setSheet(null)} title="Blood pressure">
        <div className="grid grid-cols-3 gap-3">
          {(['systolic', 'diastolic', 'pulse'] as const).map((key) => (
            <div key={key}>
              <label className="ff-label mb-1.5 block">{key === 'pulse' ? 'Pulse' : key.slice(0, 3)}</label>
              <input
                className="ff-input text-center text-xl font-extrabold"
                type="number"
                inputMode="numeric"
                placeholder={key === 'systolic' ? '120' : key === 'diastolic' ? '80' : '—'}
                value={bpForm[key]}
                onChange={(e) => setBpForm({ ...bpForm, [key]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <button
          disabled={busy}
          onClick={() =>
            post(
              {
                kind: 'blood_pressure',
                systolic: Number(bpForm.systolic),
                diastolic: Number(bpForm.diastolic),
                pulse: bpForm.pulse ? Number(bpForm.pulse) : null,
                note: bpForm.note || undefined,
              },
              'Reading saved'
            )
          }
          className="ff-btn-primary mt-4 w-full py-3.5"
        >
          Save reading
        </button>
      </Sheet>

      <Sheet open={sheet === 'sleep'} onClose={() => setSheet(null)} title="Sleep">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="ff-label mb-1.5 block">Hours</label>
            <input
              className="ff-input text-center text-xl font-extrabold"
              type="number"
              inputMode="numeric"
              value={sleepForm.hours}
              onChange={(e) => setSleepForm({ ...sleepForm, hours: e.target.value })}
            />
          </div>
          <div>
            <label className="ff-label mb-1.5 block">Minutes</label>
            <input
              className="ff-input text-center text-xl font-extrabold"
              type="number"
              inputMode="numeric"
              value={sleepForm.minutes}
              onChange={(e) => setSleepForm({ ...sleepForm, minutes: e.target.value })}
            />
          </div>
        </div>
        <label className="ff-label mb-2 mt-4 block">Quality</label>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => setSleepForm({ ...sleepForm, quality: sleepForm.quality === n ? 0 : n })}
              className={`h-11 flex-1 rounded-xl text-sm font-bold transition ${
                sleepForm.quality === n ? 'bg-lime text-midnight' : 'bg-midnight text-slate'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <button
          disabled={busy}
          onClick={() =>
            post(
              {
                kind: 'sleep',
                minutes: (Number(sleepForm.hours) || 0) * 60 + (Number(sleepForm.minutes) || 0),
                quality: sleepForm.quality || null,
                note: sleepForm.note || undefined,
              },
              'Sleep saved'
            )
          }
          className="ff-btn-primary mt-4 w-full py-3.5"
        >
          Save
        </button>
      </Sheet>

      <Sheet open={sheet === 'measure'} onClose={() => setSheet(null)} title="Measurement">
        <label className="ff-label mb-2 block">What</label>
        <div className="mb-3 flex flex-wrap gap-2">
          {MEASUREMENT_PRESETS.map((name) => (
            <button
              key={name}
              onClick={() => setMeasureForm({ ...measureForm, name })}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                measureForm.name === name ? 'bg-lime text-midnight' : 'bg-midnight text-slate'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <input
          className="ff-input mb-3"
          placeholder="Or type a custom name"
          value={measureForm.name}
          onChange={(e) => setMeasureForm({ ...measureForm, name: e.target.value })}
        />
        <div className="flex items-center gap-2">
          <input
            className="ff-input flex-1 text-2xl font-extrabold"
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="0"
            value={measureForm.value}
            onChange={(e) => setMeasureForm({ ...measureForm, value: e.target.value })}
          />
          <select
            className="ff-input w-24"
            value={measureForm.unit}
            onChange={(e) => setMeasureForm({ ...measureForm, unit: e.target.value })}
          >
            <option value="in">in</option>
            <option value="cm">cm</option>
          </select>
        </div>
        <button
          disabled={busy}
          onClick={() =>
            post(
              {
                kind: 'measurement',
                name: measureForm.name,
                value: Number(measureForm.value),
                unit: measureForm.unit,
              },
              'Measurement saved'
            )
          }
          className="ff-btn-primary mt-4 w-full py-3.5"
        >
          Save
        </button>
      </Sheet>

      <Sheet open={sheet === 'glucose'} onClose={() => setSheet(null)} title="Blood glucose">
        <div className="flex items-center gap-2">
          <input
            className="ff-input flex-1 text-2xl font-extrabold"
            type="number"
            inputMode="decimal"
            step="any"
            value={glucoseForm.value}
            onChange={(e) => setGlucoseForm({ ...glucoseForm, value: e.target.value })}
          />
          <select
            className="ff-input w-28"
            value={glucoseForm.unit}
            onChange={(e) => setGlucoseForm({ ...glucoseForm, unit: e.target.value })}
          >
            <option value="MGDL">mg/dL</option>
            <option value="MMOL">mmol/L</option>
          </select>
        </div>
        <input
          className="ff-input mt-3"
          placeholder="Context (fasting, post-meal…)"
          value={glucoseForm.context}
          onChange={(e) => setGlucoseForm({ ...glucoseForm, context: e.target.value })}
        />
        <button
          disabled={busy}
          onClick={() =>
            post(
              {
                kind: 'glucose',
                value: Number(glucoseForm.value),
                unit: glucoseForm.unit,
                context: glucoseForm.context || null,
              },
              'Reading saved'
            )
          }
          className="ff-btn-primary mt-4 w-full py-3.5"
        >
          Save
        </button>
      </Sheet>

      <Sheet open={sheet === 'ketones'} onClose={() => setSheet(null)} title="Ketones">
        <input
          className="ff-input text-2xl font-extrabold"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder="0.0"
          value={ketoneForm.mmol}
          onChange={(e) => setKetoneForm({ ...ketoneForm, mmol: e.target.value })}
        />
        <p className="mt-2 text-xs text-slate">mmol/L</p>
        <button
          disabled={busy}
          onClick={() => post({ kind: 'ketones', mmol: Number(ketoneForm.mmol) }, 'Reading saved')}
          className="ff-btn-primary mt-4 w-full py-3.5"
        >
          Save
        </button>
      </Sheet>
    </div>
  );
}

function HistoryList({
  rows,
  onDelete,
  empty,
}: {
  rows: { id: string; primary: string; secondary: string }[];
  onDelete: (id: string) => void;
  empty: string;
}) {
  return (
    <div className="ff-card">
      <div className="ff-label mb-3">History</div>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-slate">{empty}</p>
      ) : (
        <ul className="divide-y divide-white/[0.05]">
          {rows.slice(0, 40).map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-cream">{row.primary}</span>
                <span className="block text-[11px] text-slate">{row.secondary}</span>
              </span>
              <button
                onClick={() => onDelete(row.id)}
                aria-label="Delete"
                className="p-1 text-slate transition hover:text-coral"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
