/**
 * The weekly recap, computed from what was already recorded.
 *
 * Pure: everything here takes plain inputs and returns plain data, so the
 * wording and the arithmetic can both be tested without a database, and the
 * same function can recompute an old week when someone corrects their history.
 *
 * The rules it holds to:
 *
 *  - **Missing is not zero.** A day nobody logged is left out of an average
 *    rather than dragging it down. "No data" and "none" are different
 *    sentences.
 *  - **Nothing judgemental.** A quiet week gets an honest number and a kind
 *    line. There is no copy anywhere that says someone failed.
 *  - **Consistency is the achievement.** Weight loss is reported, never
 *    celebrated harder than showing up, and a fast or a deficit is never
 *    praised for being large.
 *  - **Only what is switched on.** A section with no enabled tracker behind
 *    it is absent, not empty.
 */

import { weekDays, weekLabel } from './recap-week';

/* --------------------------------------------------------------- inputs */

export type RecapDay = {
  /** yyyy-mm-dd */
  date: string;
  calories: number | null;
  protein: number | null;
  waterMl: number | null;
  weightKg: number | null;
  electrolytes: number | null;
  walkMinutes: number | null;
  steps: number | null;
  workouts: number;
  ruckMinutes: number | null;
  habitsDone: number;
  habitsPossible: number;
  checkedIn: boolean;
};

export type RecapPact = {
  id: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  /** What a good day means here: avoiding it, staying under, or reaching it. */
  goalType: 'ABSTAIN' | 'REDUCE' | 'BUILD';
  /** "Up to 30 minutes a day", in the person's own words. */
  goalSentence: string;
  /** Whether this pact is judged by the day or by the week. */
  unitOfTime: 'day' | 'week';
  /** One entry per day of the week, Monday first. */
  days: { date: string; status: 'kept' | 'limit' | 'slip' | 'none' }[];
  currentStreak: number;
  longestStreak: number;
  savedThisWeek: number | null;
  savedTotal: number | null;
  milestones: { label: string; when: string }[];
};

export type RecapHabit = {
  id: string;
  name: string;
  done: number;
  possible: number;
};

export type RecapInput = {
  weekStart: string;
  /** Today where the person lives, so an unfinished week can say so. */
  todayIso: string;
  enabled: {
    weight: boolean;
    calories: boolean;
    protein: boolean;
    water: boolean;
    electrolytes: boolean;
    walking: boolean;
    steps: boolean;
    workouts: boolean;
    rucking: boolean;
    pacts: boolean;
    habits: boolean;
  };
  goals: {
    calorieGoal: number | null;
    proteinGoal: number | null;
    waterGoalMl: number;
    walkGoalMinutes: number;
    stepGoal: number;
    goalWeightKg: number | null;
    /** Weight at the very first weigh-in, for "since starting". */
    startWeightKg: number | null;
    /**
     * The fastest weekly loss the app considers sustainable, in the same
     * display unit as every other weight here. The caller converts it, so
     * nothing in this file has to know whether it is reading pounds or kilos.
     */
    maxWeeklyLoss: number;
  };
  days: RecapDay[];
  /** The week before, for the comparison. Empty when there isn't one. */
  previousDays: RecapDay[];
  pacts: RecapPact[];
  habits: RecapHabit[];
  community: { received: number; given: number; from: string[] };
  achievements: { label: string; when: string }[];
  records: { label: string; value: string }[];
  /** Weight before this week began, for the weekly change. */
  weightBeforeWeek: number | null;
  /** Display units, applied by the caller before building. */
  units: { weight: string; volume: string; distance: string };
  /** Milestones on the weight journey, already in display units. */
  nextWeightMilestone: { at: number; toGo: number; fraction: number } | null;
};

/* -------------------------------------------------------------- outputs */

export type Trend = { direction: 'up' | 'down' | 'same' | 'new'; delta: number | null; text: string };

export type RecapSection =
  | { kind: 'weight'; title: string; data: WeightSection }
  | { kind: 'nutrition'; title: string; data: NutritionSection }
  | { kind: 'hydration'; title: string; data: HydrationSection }
  | { kind: 'movement'; title: string; data: MovementSection }
  | { kind: 'pacts'; title: string; data: PactSection }
  | { kind: 'votes'; title: string; data: VoteSection }
  | { kind: 'community'; title: string; data: CommunitySection }
  | { kind: 'wins'; title: string; data: WinsSection };

export type WeightSection = {
  startKg: number | null;
  endKg: number | null;
  weekChange: number | null;
  totalChange: number | null;
  unit: string;
  weighIns: number;
  series: { date: string; value: number | null }[];
  nextMilestone: { at: number; toGo: number; fraction: number } | null;
  /** Shown when the week's loss is faster than a sustainable pace. */
  paceNote: string | null;
  message: string;
};

export type NutritionSection = {
  averageCalories: number | null;
  averageProtein: number | null;
  daysLogged: number;
  daysWithinCalorieGoal: number | null;
  calorieGoal: number | null;
  proteinGoal: number | null;
  series: { date: string; calories: number | null; protein: number | null }[];
  comparison: Trend | null;
  message: string;
};

export type HydrationSection = {
  totalMl: number;
  averageMl: number | null;
  unit: string;
  daysAtGoal: number;
  daysLogged: number;
  goalMl: number;
  electrolyteServings: number | null;
  series: { date: string; value: number | null }[];
  comparison: Trend | null;
  message: string;
};

export type MovementSection = {
  totalWalkMinutes: number;
  totalWorkouts: number;
  totalRuckMinutes: number;
  totalSteps: number | null;
  mostActiveDay: { date: string; minutes: number } | null;
  daysAtGoal: number;
  daysLogged: number;
  goalMinutes: number;
  records: { label: string; value: string }[];
  series: { date: string; value: number | null }[];
  comparison: Trend | null;
  message: string;
};

export type PactSection = {
  pacts: {
    id: string;
    name: string;
    goblinName: string;
    goblinStyle: string;
    goalType: 'ABSTAIN' | 'REDUCE' | 'BUILD';
    /** "Up to 30 minutes a day", in the person's own words. */
    goalSentence: string;
    /** Whether this pact is judged by the day or by the week. */
    unitOfTime: 'day' | 'week';
    keptDays: number;
    recordedDays: number;
    currentStreak: number;
    longestStreak: number;
    savedThisWeek: number | null;
    savedTotal: number | null;
    milestones: { label: string; when: string }[];
    week: { date: string; status: 'kept' | 'limit' | 'slip' | 'none' }[];
  }[];
  totalSavedThisWeek: number | null;
  totalSavedEver: number | null;
  message: string;
};

export type VoteSection = {
  votesCompleted: number;
  votesPossible: number;
  percent: number | null;
  strongest: { name: string; done: number; possible: number }[];
  needsAttention: { name: string; done: number; possible: number }[];
  bestDay: { date: string; percent: number } | null;
  heatmap: { date: string; done: number; possible: number; percent: number | null }[];
  comparison: Trend | null;
  message: string;
};

export type CommunitySection = {
  received: number;
  given: number;
  from: string[];
  message: string;
};

export type WinsSection = {
  milestones: { label: string; when: string }[];
  achievements: { label: string; when: string }[];
  records: { label: string; value: string }[];
  improvements: string[];
  message: string;
};

export type Recap = {
  weekStart: string;
  weekEnd: string;
  label: string;
  /** False while the week is still running. */
  complete: boolean;
  /** Days in the week that carry any entry at all. */
  activeDays: number;
  headline: string;
  subhead: string;
  sections: RecapSection[];
  /** Short lines for the share-graphic picker. Never private data. */
  shareable: { key: string; text: string }[];
};

/* -------------------------------------------------------------- helpers */

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round(value: number | null, places = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function present<T>(values: (T | null)[]): T[] {
  return values.filter((value): value is T => value !== null);
}

/** A plain-language comparison that never scolds. */
function compare(
  current: number | null,
  previous: number | null,
  unit: string,
  options: { higherIsBetter?: boolean; places?: number } = {}
): Trend | null {
  if (current === null) return null;
  if (previous === null) {
    return { direction: 'new', delta: null, text: 'First week with this recorded.' };
  }
  const delta = round(current - previous, options.places ?? 0) ?? 0;
  if (Math.abs(delta) < (options.places ? 0.1 : 1)) {
    return { direction: 'same', delta: 0, text: 'About the same as last week.' };
  }
  const up = delta > 0;
  const size = Math.abs(delta).toLocaleString();
  return {
    direction: up ? 'up' : 'down',
    delta,
    text: `${up ? 'Up' : 'Down'} ${size}${unit} on last week.`,
  };
}

const plural = (count: number, one: string, many = `${one}s`) => (count === 1 ? one : many);

/* ------------------------------------------------------------ the build */

export function buildRecap(input: RecapInput): Recap {
  const { weekStart, days, enabled, goals, units } = input;
  const dates = weekDays(weekStart);
  const byDate = new Map(days.map((day) => [day.date, day]));
  const ordered = dates.map(
    (date) =>
      byDate.get(date) ?? {
        date,
        calories: null,
        protein: null,
        waterMl: null,
        weightKg: null,
        electrolytes: null,
        walkMinutes: null,
        steps: null,
        workouts: 0,
        ruckMinutes: null,
        habitsDone: 0,
        habitsPossible: 0,
        checkedIn: false,
      }
  );

  const complete = input.todayIso > dates[6];
  const activeDays = ordered.filter(
    (day) =>
      day.calories !== null ||
      day.waterMl !== null ||
      day.weightKg !== null ||
      day.walkMinutes !== null ||
      day.steps !== null ||
      day.workouts > 0 ||
      day.habitsDone > 0 ||
      day.checkedIn
  ).length;

  const sections: RecapSection[] = [];
  const shareable: { key: string; text: string }[] = [];

  if (enabled.weight) sections.push(buildWeight(input, ordered));
  if (enabled.calories || enabled.protein) sections.push(buildNutrition(input, ordered));
  if (enabled.water) sections.push(buildHydration(input, ordered));
  if (enabled.walking || enabled.steps || enabled.workouts || enabled.rucking) {
    sections.push(buildMovement(input, ordered, shareable));
  }
  if (enabled.pacts && input.pacts.length > 0) sections.push(buildPacts(input, shareable));
  if (enabled.habits && input.habits.length > 0) sections.push(buildVotes(input, ordered, shareable));
  if (input.community.received > 0 || input.community.given > 0) {
    sections.push(buildCommunity(input));
  }
  sections.push(buildWins(input, ordered, shareable));

  const { headline, subhead } = openingLines(activeDays, complete, sections);

  return {
    weekStart,
    weekEnd: dates[6],
    label: weekLabel(weekStart),
    complete,
    activeDays,
    headline,
    subhead,
    sections,
    shareable,
  };
}

/* ---------------------------------------------------------------- weight */

function buildWeight(input: RecapInput, days: RecapDay[]): RecapSection {
  const series = days.map((day) => ({ date: day.date, value: day.weightKg }));
  const weighed = present(days.map((day) => day.weightKg));
  const startKg = input.weightBeforeWeek ?? weighed[0] ?? null;
  const endKg = weighed.length > 0 ? weighed[weighed.length - 1] : null;

  const weekChange = startKg !== null && endKg !== null ? endKg - startKg : null;
  const totalChange =
    input.goals.startWeightKg !== null && endKg !== null ? endKg - input.goals.startWeightKg : null;

  // Faster than a sustainable pace is worth a quiet word, never a cheer.
  const paceNote =
    weekChange !== null && weekChange < -input.goals.maxWeeklyLoss - 0.05
      ? 'That is quicker than the steady pace the app aims for. Fast weeks are mostly water, and they are hard to hold — there is no prize here for going faster.'
      : null;

  let message: string;
  if (weighed.length === 0) {
    message = 'No weigh-ins this week. The scale is only one measure, and it will be there when you are.';
  } else if (weighed.length === 1) {
    message = 'One weigh-in this week. A second gives the line something to connect to.';
  } else if (weekChange !== null && weekChange < -0.05) {
    message = `Down over the week, across ${weighed.length} ${plural(weighed.length, 'weigh-in')}. Steady is the point.`;
  } else if (weekChange !== null && weekChange > 0.05) {
    message = 'Up a little this week. Weight moves for a dozen reasons — the trend is what matters, not a week.';
  } else {
    message = 'Holding steady. Maintaining is a result too.';
  }

  return {
    kind: 'weight',
    title: 'Your weight journey',
    data: {
      startKg: round(startKg, 1),
      endKg: round(endKg, 1),
      weekChange: round(weekChange, 1),
      totalChange: round(totalChange, 1),
      unit: input.units.weight,
      weighIns: weighed.length,
      series: series.map((point) => ({ date: point.date, value: round(point.value, 1) })),
      nextMilestone: input.nextWeightMilestone,
      paceNote,
      message,
    },
  };
}

/* ------------------------------------------------------------- nutrition */

function buildNutrition(input: RecapInput, days: RecapDay[]): RecapSection {
  const calories = present(days.map((day) => day.calories));
  const protein = present(days.map((day) => day.protein));
  const goal = input.goals.calorieGoal;

  const previousCalories = mean(present(input.previousDays.map((day) => day.calories)));
  const average = mean(calories);

  const withinGoal =
    goal && goal > 0 ? calories.filter((value) => value <= goal).length : null;

  let message: string;
  if (calories.length === 0) {
    message = 'Nothing logged this week. Logging a single day tells you more than guessing at seven.';
  } else if (calories.length >= 6) {
    message = `Food logged on ${calories.length} of 7 days. That consistency is the hard part, and you did it.`;
  } else {
    message = `Food logged on ${calories.length} of 7 ${plural(calories.length, 'day')}. Every logged day is one you can learn from.`;
  }

  return {
    kind: 'nutrition',
    title: 'Nutrition',
    data: {
      averageCalories: round(average),
      averageProtein: round(mean(protein)),
      daysLogged: calories.length,
      daysWithinCalorieGoal: withinGoal,
      calorieGoal: goal,
      proteinGoal: input.goals.proteinGoal,
      series: days.map((day) => ({
        date: day.date,
        calories: round(day.calories),
        protein: round(day.protein),
      })),
      comparison: compare(average, previousCalories, ' cal'),
      message,
    },
  };
}

/* ------------------------------------------------------------- hydration */

function buildHydration(input: RecapInput, days: RecapDay[]): RecapSection {
  const logged = present(days.map((day) => day.waterMl));
  const total = logged.reduce((sum, value) => sum + value, 0);
  const average = mean(logged);
  const goal = input.goals.waterGoalMl;
  const daysAtGoal = logged.filter((value) => value >= goal).length;
  const electrolytes = present(days.map((day) => day.electrolytes));

  const previousAverage = mean(present(input.previousDays.map((day) => day.waterMl)));

  let message: string;
  if (logged.length === 0) {
    message = 'No water logged this week. One tap a day is enough to see the pattern.';
  } else if (daysAtGoal >= 5) {
    message = `You hit your hydration goal on ${daysAtGoal} ${plural(daysAtGoal, 'day')}. That is a habit, not luck.`;
  } else if (daysAtGoal > 0) {
    message = `${daysAtGoal} ${plural(daysAtGoal, 'day')} at goal, and water logged on ${logged.length}. Both of those count.`;
  } else {
    message = `Water logged on ${logged.length} ${plural(logged.length, 'day')}. Showing up to log it is the first half.`;
  }

  return {
    kind: 'hydration',
    title: 'Hydration',
    data: {
      totalMl: Math.round(total),
      averageMl: round(average),
      unit: input.units.volume,
      daysAtGoal,
      daysLogged: logged.length,
      goalMl: goal,
      electrolyteServings:
        input.enabled.electrolytes && electrolytes.length > 0
          ? round(electrolytes.reduce((sum, value) => sum + value, 0), 1)
          : null,
      series: days.map((day) => ({ date: day.date, value: round(day.waterMl) })),
      comparison: compare(average, previousAverage, ` ${input.units.volume}`),
      message,
    },
  };
}

/* -------------------------------------------------------------- movement */

function buildMovement(
  input: RecapInput,
  days: RecapDay[],
  shareable: { key: string; text: string }[]
): RecapSection {
  const minutes = present(days.map((day) => day.walkMinutes));
  const totalMinutes = minutes.reduce((sum, value) => sum + value, 0);
  const steps = present(days.map((day) => day.steps));
  const workouts = days.reduce((sum, day) => sum + day.workouts, 0);
  const ruck = present(days.map((day) => day.ruckMinutes)).reduce((sum, value) => sum + value, 0);
  const goal = input.goals.walkGoalMinutes;
  const daysAtGoal = minutes.filter((value) => value >= goal).length;

  let mostActive: { date: string; minutes: number } | null = null;
  for (const day of days) {
    if (day.walkMinutes === null) continue;
    if (!mostActive || day.walkMinutes > mostActive.minutes) {
      mostActive = { date: day.date, minutes: day.walkMinutes };
    }
  }

  const previousTotal = present(input.previousDays.map((day) => day.walkMinutes)).reduce(
    (sum, value) => sum + value,
    0
  );

  if (totalMinutes > 0) {
    shareable.push({
      key: 'walk-minutes',
      text: `${totalMinutes} minutes of walking this week.`,
    });
  }
  if (workouts > 0) {
    shareable.push({
      key: 'workouts',
      text: `${workouts} ${plural(workouts, 'workout')} done this week.`,
    });
  }

  let message: string;
  if (totalMinutes === 0 && workouts === 0) {
    message = 'A quiet week for movement. Ten minutes tomorrow is a whole week ahead of nothing.';
  } else if (daysAtGoal >= 5) {
    message = `${totalMinutes} minutes moving, and your goal met on ${daysAtGoal} days. That is the week doing its job.`;
  } else {
    message = `${totalMinutes} minutes moving across ${minutes.length} ${plural(minutes.length, 'day')}. It adds up exactly like this.`;
  }

  return {
    kind: 'movement',
    title: 'Movement',
    data: {
      totalWalkMinutes: totalMinutes,
      totalWorkouts: workouts,
      totalRuckMinutes: Math.round(ruck),
      totalSteps: steps.length > 0 ? steps.reduce((sum, value) => sum + value, 0) : null,
      mostActiveDay: mostActive,
      daysAtGoal,
      daysLogged: minutes.length,
      goalMinutes: goal,
      records: input.records,
      series: days.map((day) => ({ date: day.date, value: day.walkMinutes })),
      comparison: compare(totalMinutes || null, previousTotal || null, ' min'),
      message,
    },
  };
}

/* ----------------------------------------------------------------- pacts */

function buildPacts(input: RecapInput, shareable: { key: string; text: string }[]): RecapSection {
  const pacts = input.pacts.map((pact) => {
    const recordedDays = pact.days.filter((day) => day.status !== 'none').length;
    // "kept" covers all three goals: avoided it, stayed under, or reached it.
    const keptDays = pact.days.filter((day) => day.status === 'kept' || day.status === 'limit').length;
    return {
      id: pact.id,
      name: pact.name,
      goblinName: pact.goblinName,
      goblinStyle: pact.goblinStyle,
      goalType: pact.goalType,
      goalSentence: pact.goalSentence,
      unitOfTime: pact.unitOfTime,
      keptDays,
      recordedDays,
      currentStreak: pact.currentStreak,
      longestStreak: pact.longestStreak,
      savedThisWeek: pact.savedThisWeek,
      savedTotal: pact.savedTotal,
      milestones: pact.milestones,
      week: pact.days,
    };
  });

  const savedWeek = pacts.reduce((sum, pact) => sum + (pact.savedThisWeek ?? 0), 0);
  const savedEver = pacts.reduce((sum, pact) => sum + (pact.savedTotal ?? 0), 0);
  const perfect = pacts.filter((pact) =>
    pact.unitOfTime === 'week'
      ? pact.recordedDays > 0 && pact.keptDays === pact.recordedDays
      : pact.keptDays === 7
  );

  for (const pact of perfect) {
    shareable.push({
      key: `pact-${pact.id}`,
      text:
        pact.goalType === 'BUILD'
          ? `A full week of ${pact.name.toLowerCase()}.`
          : `Seven days of keeping my ${pact.name} promise.`,
    });
  }
  if (savedWeek > 0) {
    shareable.push({
      key: 'pact-saved',
      text: `$${Math.round(savedWeek)} saved this week by keeping my word.`,
    });
  }
  for (const pact of pacts) {
    if (pact.currentStreak >= 7) {
      shareable.push({
        key: `pact-streak-${pact.id}`,
        text: `${pact.currentStreak} days running on ${pact.name}.`,
      });
    }
  }

  let message: string;
  if (perfect.length > 1) {
    message = `A full week on ${perfect.length} pacts.`;
  } else if (perfect.length === 1) {
    const only = perfect[0]!;
    message =
      only.goalType === 'BUILD'
        ? `A full week of ${only.name.toLowerCase()}. Every day you said you would.`
        : `A clean week on ${only.name}. Seven for seven.`;
  } else {
    const best = pacts.reduce((top, pact) => (pact.keptDays > top.keptDays ? pact : top), pacts[0]);
    message = best
      ? best.recordedDays === 0
        ? `Nothing recorded on ${best.name} this week. The days are still there to record.`
        : best.goalType === 'BUILD'
          ? `${best.keptDays} ${plural(best.keptDays, 'day')} on target for ${best.name.toLowerCase()}. Showing up counts.`
          : `${best.keptDays} ${plural(best.keptDays, 'day')} kept on ${best.name}. A slip is a day, not the promise.`
      : 'Record a day and the goblin starts paying attention.';
  }

  return {
    kind: 'pacts',
    title: 'Your pacts',
    data: {
      pacts,
      totalSavedThisWeek: savedWeek > 0 ? Math.round(savedWeek) : null,
      totalSavedEver: savedEver > 0 ? Math.round(savedEver) : null,
      message,
    },
  };
}

/* ----------------------------------------------------------------- votes */

function buildVotes(
  input: RecapInput,
  days: RecapDay[],
  shareable: { key: string; text: string }[]
): RecapSection {
  const completed = days.reduce((sum, day) => sum + day.habitsDone, 0);
  const possible = days.reduce((sum, day) => sum + day.habitsPossible, 0);
  const percent = possible > 0 ? Math.round((completed / possible) * 100) : null;

  const ranked = [...input.habits]
    .filter((habit) => habit.possible > 0)
    .sort((a, b) => b.done / b.possible - a.done / a.possible);

  const strongest = ranked.filter((habit) => habit.done / habit.possible >= 0.7).slice(0, 3);
  // "Could use more attention" is as negative as this gets, deliberately.
  const needsAttention = ranked
    .filter((habit) => habit.done / habit.possible < 0.5)
    .slice(-3)
    .reverse();

  let bestDay: { date: string; percent: number } | null = null;
  for (const day of days) {
    if (day.habitsPossible === 0) continue;
    const dayPercent = Math.round((day.habitsDone / day.habitsPossible) * 100);
    if (!bestDay || dayPercent > bestDay.percent) bestDay = { date: day.date, percent: dayPercent };
  }

  const previousCompleted = input.previousDays.reduce((sum, day) => sum + day.habitsDone, 0);
  const previousPossible = input.previousDays.reduce((sum, day) => sum + day.habitsPossible, 0);
  const previousPercent =
    previousPossible > 0 ? Math.round((previousCompleted / previousPossible) * 100) : null;

  if (percent !== null && percent >= 80) {
    shareable.push({ key: 'votes', text: `${percent}% of my daily habits completed this week.` });
  }

  let message: string;
  if (possible === 0) {
    message = 'No votes scheduled this week. Adding one small habit gives the week a shape.';
  } else if (percent !== null && percent >= 90) {
    message = `${completed} of ${possible} votes cast. That is who you are becoming, one tick at a time.`;
  } else if (percent !== null && percent >= 50) {
    message = `${completed} of ${possible} votes cast. More than half the week went your way.`;
  } else {
    message = `${completed} of ${possible} votes cast. Every one of them still counted.`;
  }

  return {
    kind: 'votes',
    title: 'Daily votes',
    data: {
      votesCompleted: completed,
      votesPossible: possible,
      percent,
      strongest: strongest.map((habit) => ({ name: habit.name, done: habit.done, possible: habit.possible })),
      needsAttention: needsAttention.map((habit) => ({
        name: habit.name,
        done: habit.done,
        possible: habit.possible,
      })),
      bestDay,
      heatmap: days.map((day) => ({
        date: day.date,
        done: day.habitsDone,
        possible: day.habitsPossible,
        percent: day.habitsPossible > 0 ? Math.round((day.habitsDone / day.habitsPossible) * 100) : null,
      })),
      comparison: compare(percent, previousPercent, '%'),
      message,
    },
  };
}

/* ------------------------------------------------------------- community */

function buildCommunity(input: RecapInput): RecapSection {
  const { received, given, from } = input.community;
  const names = from.slice(0, 3).join(', ');

  let message: string;
  if (received > 0 && given > 0) {
    message = `${received} ${plural(received, 'cheer')} in, ${given} out. That is what the people around you are for.`;
  } else if (received > 0) {
    message = `${received} ${plural(received, 'cheer')}${names ? ` from ${names}` : ''}. Someone is watching, and they are glad.`;
  } else {
    message = `You sent ${given} ${plural(given, 'cheer')} this week. Being that person counts too.`;
  }

  return { kind: 'community', title: 'Your people', data: { received, given, from, message } };
}

/* ------------------------------------------------------------------ wins */

function buildWins(
  input: RecapInput,
  days: RecapDay[],
  shareable: { key: string; text: string }[]
): RecapSection {
  const milestones = input.pacts.flatMap((pact) => pact.milestones);
  const improvements: string[] = [];

  // Comparisons against last week, each phrased as something gained.
  const loggedNow = days.filter((day) => day.calories !== null || day.waterMl !== null).length;
  const loggedBefore = input.previousDays.filter(
    (day) => day.calories !== null || day.waterMl !== null
  ).length;
  if (input.previousDays.length > 0 && loggedNow > loggedBefore) {
    improvements.push(
      `You logged on ${loggedNow} days, up from ${loggedBefore} last week.`
    );
  }

  const votesNow = days.reduce((sum, day) => sum + day.habitsDone, 0);
  const votesBefore = input.previousDays.reduce((sum, day) => sum + day.habitsDone, 0);
  if (input.previousDays.length > 0 && votesNow > votesBefore) {
    improvements.push(`${votesNow} votes cast, up from ${votesBefore}.`);
  }

  const minutesNow = present(days.map((day) => day.walkMinutes)).reduce((sum, value) => sum + value, 0);
  const minutesBefore = present(input.previousDays.map((day) => day.walkMinutes)).reduce(
    (sum, value) => sum + value,
    0
  );
  if (input.previousDays.length > 0 && minutesNow > minutesBefore) {
    improvements.push(`${minutesNow} minutes moving, up from ${minutesBefore}.`);
  }

  for (const milestone of milestones) {
    shareable.push({ key: `milestone-${milestone.label}`, text: `${milestone.label} — milestone unlocked.` });
  }
  for (const achievement of input.achievements) {
    shareable.push({ key: `achievement-${achievement.label}`, text: `${achievement.label}.` });
  }

  const count = milestones.length + input.achievements.length + input.records.length;
  const message =
    count > 0
      ? `${count} ${plural(count, 'thing')} worth keeping from this week.`
      : improvements.length > 0
        ? 'Quietly better than last week, which is the only comparison that matters.'
        : 'No badges this week. Showing up is still the whole game.';

  return {
    kind: 'wins',
    title: 'Worth keeping',
    data: {
      milestones,
      achievements: input.achievements,
      records: input.records,
      improvements,
      message,
    },
  };
}

/* ------------------------------------------------------------- the cover */

function openingLines(
  activeDays: number,
  complete: boolean,
  sections: RecapSection[]
): { headline: string; subhead: string } {
  // A week that is still running always says so, however much is in it.
  if (!complete) {
    return {
      headline: 'This week so far',
      subhead:
        activeDays === 0
          ? 'Nothing recorded yet. The full recap lands once Sunday is over.'
          : `${activeDays} ${plural(activeDays, 'day')} in. The full recap lands once Sunday is over.`,
    };
  }

  if (activeDays === 0) {
    return {
      headline: 'A quiet week',
      subhead: 'Nothing recorded, and that is allowed. The app will be here when you come back.',
    };
  }

  const votes = sections.find((section) => section.kind === 'votes');
  const percent = votes?.kind === 'votes' ? votes.data.percent : null;

  if (activeDays === 7) {
    return {
      headline: 'Seven for seven',
      subhead:
        percent !== null
          ? `You showed up every day and cast ${percent}% of your votes.`
          : 'You showed up every single day this week.',
    };
  }
  if (activeDays >= 5) {
    return {
      headline: 'A strong week',
      subhead: `${activeDays} days of showing up. That is the habit taking hold.`,
    };
  }
  return {
    headline: 'Your week',
    subhead: `${activeDays} ${plural(activeDays, 'day')} recorded. Each one of them counted.`,
  };
}
