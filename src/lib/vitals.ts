/**
 * Informational banding only. Fast Forward is a tracker: it never diagnoses a
 * condition, names one, or suggests a medication change. These bands mirror
 * widely published categories so a reading can be flagged as worth discussing
 * with a clinician — nothing more.
 */

export type BPBand = {
  key: 'low' | 'normal' | 'elevated' | 'high1' | 'high2' | 'urgent';
  label: string;
  tone: 'mint' | 'lime' | 'coral' | 'electric';
  advice: string | null;
};

export function classifyBloodPressure(systolic: number, diastolic: number): BPBand {
  if (systolic >= 180 || diastolic >= 120) {
    return {
      key: 'urgent',
      label: 'Very high',
      tone: 'coral',
      advice:
        'This reading is very high. If you have symptoms such as chest pain, shortness of breath or vision changes, seek medical care now. Otherwise contact your doctor promptly.',
    };
  }
  if (systolic >= 140 || diastolic >= 90) {
    return {
      key: 'high2',
      label: 'High',
      tone: 'coral',
      advice: 'Readings in this range are worth discussing with your doctor.',
    };
  }
  if (systolic >= 130 || diastolic >= 80) {
    return {
      key: 'high1',
      label: 'Raised',
      tone: 'coral',
      advice: 'Worth mentioning at your next appointment if it keeps up.',
    };
  }
  if (systolic >= 120) {
    return { key: 'elevated', label: 'Elevated', tone: 'lime', advice: null };
  }
  if (systolic < 90 || diastolic < 60) {
    return {
      key: 'low',
      label: 'Low',
      tone: 'electric',
      advice: 'If you feel dizzy or faint with readings like this, mention it to your doctor.',
    };
  }
  return { key: 'normal', label: 'Normal', tone: 'mint', advice: null };
}

/**
 * Resting heart rate is stored as a measurement so it inherits the existing
 * history and charting, but it has its own module and its own screen — it is
 * a health reading, not a tape measure.
 */
export const RESTING_HR_NAME = 'Resting heart rate';
export const RESTING_HR_UNIT = 'bpm';

export const MEASUREMENT_PRESETS = [
  'Waist',
  'Chest',
  'Neck',
  'Hips',
  'Left arm',
  'Right arm',
  'Left thigh',
  'Right thigh',
] as const;

export function formatSleep(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** mg/dL <-> mmol/L for display. Storage stays mg/dL. */
export const MMOL_TO_MGDL = 18.0182;
export function mgdlToMmol(mgdl: number): number {
  return mgdl / MMOL_TO_MGDL;
}
