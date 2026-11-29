/**
 * The shape of the setup wizard's answers, shared by the client and the
 * server. Kept free of `server-only` and of Prisma so the wizard can hold a
 * draft in React state and post exactly the same object it autosaves.
 */

import type { ActivityLevel, MetabolicSex } from './energy';

/** Bumping this asks everyone to confirm their setup again, keeping answers. */
export const ONBOARDING_VERSION = 1;

export type Role = 'PARTICIPANT' | 'SUPPORTER' | 'BOTH';

export type CalorieChoice = 'RECOMMENDED' | 'CUSTOM' | 'CLINICIAN' | 'SKIP';

export const GOALS: { value: string; label: string; icon: string }[] = [
  { value: 'LOSE_WEIGHT', label: 'Lose weight', icon: '⚖️' },
  { value: 'MAINTAIN_WEIGHT', label: 'Maintain weight', icon: '🪴' },
  { value: 'GAIN_MUSCLE', label: 'Gain muscle', icon: '💪' },
  { value: 'IMPROVE_HEALTH', label: 'Improve overall health', icon: '❤️' },
  { value: 'MORE_ACTIVE', label: 'Become more active', icon: '🚶' },
  { value: 'EATING_HABITS', label: 'Improve eating habits', icon: '🥗' },
  { value: 'DRINK_WATER', label: 'Drink more water', icon: '💧' },
  { value: 'IMPROVE_SLEEP', label: 'Improve sleep', icon: '😴' },
  { value: 'BUILD_HABITS', label: 'Build better habits', icon: '✅' },
  { value: 'SUPPORT_OTHERS', label: 'Support friends and family', icon: '🤝' },
];

/** Modules a goal makes obvious sense of, pre-ticked when it is chosen. */
export const GOAL_MODULE_HINTS: Record<string, string[]> = {
  LOSE_WEIGHT: ['CALORIES', 'WEIGHT', 'PHOTOS'],
  MAINTAIN_WEIGHT: ['WEIGHT'],
  GAIN_MUSCLE: ['PROTEIN', 'WORKOUTS', 'WEIGHT'],
  IMPROVE_HEALTH: ['DAILY_CHECKIN', 'WALKING'],
  MORE_ACTIVE: ['WALKING', 'STEPS', 'WORKOUTS'],
  EATING_HABITS: ['CALORIES'],
  DRINK_WATER: ['WATER'],
  IMPROVE_SLEEP: ['SLEEP'],
  BUILD_HABITS: ['HABITS'],
  SUPPORT_OTHERS: [],
};

export type SharingKey =
  | 'CHALLENGE'
  | 'WEIGHT'
  | 'FOOD'
  | 'WATER'
  | 'HABITS'
  | 'ACTIVITY'
  | 'PHOTOS'
  | 'HEALTH_READINGS'
  | 'UPDATES';

export const SHARING_OPTIONS: { value: SharingKey; label: string; hint: string }[] = [
  { value: 'CHALLENGE', label: 'Challenge participation', hint: 'That you are in it, and the day count' },
  { value: 'WEIGHT', label: 'Weight progress', hint: 'How much you have lost, not the number on the scale' },
  { value: 'FOOD', label: 'Food logging', hint: 'That you logged, not what you ate' },
  { value: 'WATER', label: 'Water tracking', hint: 'Daily totals against your goal' },
  { value: 'HABITS', label: 'Habit completion', hint: 'Which tiny wins you ticked off' },
  { value: 'ACTIVITY', label: 'Activity', hint: 'Walks, steps, workouts and rucks' },
  { value: 'PHOTOS', label: 'Progress photos', hint: 'Only photos you mark as shareable' },
  { value: 'HEALTH_READINGS', label: 'Health readings', hint: 'Blood pressure, glucose, sleep and the rest' },
  { value: 'UPDATES', label: 'Personal updates', hint: 'What you post to the community feed' },
];

/**
 * Nothing is shared by default. The wizard starts every switch off, and the
 * summary says so, because the safe default for health data is private.
 */
export const DEFAULT_SHARING: SharingKey[] = [];

export type OnboardingDraft = {
  /** The furthest step reached, so resuming lands in the right place. */
  step: number;

  // Step 1 — welcome
  displayName?: string;
  role?: Role;

  // Step 2 — about you
  birthYear?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  metabolicSex?: MetabolicSex | null;
  activityLevel?: ActivityLevel;
  weightUnit?: 'LB' | 'KG';
  volumeUnit?: 'OZ' | 'ML' | 'L';
  distanceUnit?: 'MI' | 'KM';

  // Step 3 — goals
  goals?: string[];
  startWeightKg?: number | null;
  goalWeightKg?: number | null;
  goalTargetDate?: string | null;
  weeklyWeightDeltaKg?: number | null;

  // Step 4 — calories
  calorieChoice?: CalorieChoice;
  calorieGoal?: number | null;
  /** Declared so the app can withhold an automated recommendation. */
  isMinor?: boolean;
  isPregnantOrNursing?: boolean;

  // Step 5 — modules
  modules?: string[];

  // Step 6 — daily goals
  proteinGoal?: number | null;
  waterMl?: number | null;
  stepGoal?: number | null;
  walkMinutes?: number | null;
  weeklyWorkoutGoal?: number | null;
  sleepMinutes?: number | null;
  photoIntervalDays?: number | null;
  weighInFrequency?: 'DAILY' | 'WEEKLY' | 'OCCASIONALLY' | 'NEVER';
  habits?: string[];

  // Step 7 — challenge, sharing, reminders
  sharing?: SharingKey[];
  remindersEnabled?: boolean;
  quietStart?: string;
  quietEnd?: string;
  reminderTime?: string;
};

export const TOTAL_STEPS = 7;

/** Supporters skip the health setup entirely; they see three steps. */
export function stepsFor(role: Role | undefined): number[] {
  if (role === 'SUPPORTER') return [1, 7, 8];
  return [1, 2, 3, 4, 5, 6, 7, 8];
}

export const STEP_TITLES: Record<number, string> = {
  1: 'Welcome',
  2: 'About you',
  3: 'Your goals',
  4: 'Calories',
  5: 'What to track',
  6: 'Daily goals',
  7: 'Sharing & reminders',
  8: 'All set',
};
