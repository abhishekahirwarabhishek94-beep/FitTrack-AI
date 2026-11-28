import {
  HydrationEntry,
  MealEntry,
  UserChallengeProgress,
  WeightUnit,
  WorkoutExerciseLog,
  WorkoutSession,
} from '../types/fittrack';
import { calculateWorkoutTotals, formatDateKey } from '../utils/workoutMath';

export interface DemoDataset {
  workouts: WorkoutSession[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  challenges: UserChallengeProgress[];
}

function getPastDateKey(daysAgo: number, anchor: Date = new Date()): string {
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - daysAgo);
  return formatDateKey(d);
}

function makeExercise(
  exerciseId: string,
  exerciseName: string,
  category: WorkoutExerciseLog['category'],
  sets: Array<{ weight: number; reps: number }>
): WorkoutExerciseLog {
  return {
    exerciseId,
    exerciseName,
    category,
    sets: sets.map((s, idx) => ({
      id: `demo_${exerciseId}_s${idx + 1}`,
      weight: s.weight,
      reps: s.reps,
      completed: true,
    })),
  };
}

/**
 * Generates realistic 7-day sample workouts, Indian fitness meals, hydration logs,
 * and active community challenge progress — every entry tagged with `isDemo: true`.
 */
export function generateDemoDataset(
  userId: string,
  weightUnit: WeightUnit = 'kg',
  anchor: Date = new Date()
): DemoDataset {
  const wScale = weightUnit === 'lb' ? 2.2 : 1;
  const wRound = (kg: number) => Math.round((kg * wScale) / 2.5) * 2.5;
  const baseNow = anchor.getTime();

  const workoutSpecs: Array<{
    id: string;
    daysAgo: number;
    title: string;
    durationSeconds: number;
    notes: string;
    exercises: WorkoutExerciseLog[];
  }> = [
    {
      id: 'demo_wrk_day0_push',
      daysAgo: 0,
      title: 'Push Day (Chest & Shoulders)',
      durationSeconds: 3120,
      notes: 'Clean tempo on bench press and strong lockouts on overhead press.',
      exercises: [
        makeExercise('chest-barbell-bench', 'Barbell Bench Press', 'Chest', [
          { weight: wRound(60), reps: 10 },
          { weight: wRound(70), reps: 8 },
          { weight: wRound(75), reps: 6 },
          { weight: wRound(75), reps: 6 },
        ]),
        makeExercise('chest-incline-db-press', 'Incline Dumbbell Press', 'Chest', [
          { weight: wRound(22.5), reps: 10 },
          { weight: wRound(25), reps: 10 },
          { weight: wRound(25), reps: 8 },
        ]),
        makeExercise('shoulders-overhead-press', 'Standing Barbell Overhead Press', 'Shoulders', [
          { weight: wRound(40), reps: 8 },
          { weight: wRound(45), reps: 8 },
          { weight: wRound(45), reps: 6 },
        ]),
        makeExercise('shoulders-lateral-raise', 'Dumbbell Lateral Raise', 'Shoulders', [
          { weight: wRound(10), reps: 15 },
          { weight: wRound(10), reps: 15 },
          { weight: wRound(12.5), reps: 12 },
        ]),
      ],
    },
    {
      id: 'demo_wrk_day1_pull',
      daysAgo: 1,
      title: 'Pull Day (Back & Biceps)',
      durationSeconds: 2940,
      notes: 'Focused on full lat stretch and controlled rows.',
      exercises: [
        makeExercise('back-barbell-row', 'Barbell Bent-Over Row', 'Back', [
          { weight: wRound(60), reps: 10 },
          { weight: wRound(65), reps: 8 },
          { weight: wRound(70), reps: 8 },
        ]),
        makeExercise('back-lat-pulldown', 'Lat Pulldown', 'Back', [
          { weight: wRound(55), reps: 10 },
          { weight: wRound(60), reps: 10 },
          { weight: wRound(60), reps: 8 },
        ]),
        makeExercise('back-seated-cable-row', 'Seated Cable Row', 'Back', [
          { weight: wRound(50), reps: 12 },
          { weight: wRound(55), reps: 10 },
          { weight: wRound(55), reps: 10 },
        ]),
        makeExercise('arms-db-curl', 'Alternating Dumbbell Curl', 'Arms', [
          { weight: wRound(12.5), reps: 12 },
          { weight: wRound(15), reps: 10 },
          { weight: wRound(15), reps: 10 },
        ]),
      ],
    },
    {
      id: 'demo_wrk_day3_legs',
      daysAgo: 3,
      title: 'Leg Day (Quads & Glutes)',
      durationSeconds: 3480,
      notes: 'Deep parallel squats and controlled RDLs.',
      exercises: [
        makeExercise('legs-barbell-squat', 'Barbell Back Squat', 'Legs', [
          { weight: wRound(80), reps: 8 },
          { weight: wRound(90), reps: 8 },
          { weight: wRound(95), reps: 6 },
          { weight: wRound(95), reps: 6 },
        ]),
        makeExercise('legs-romanian-deadlift', 'Romanian Deadlift (RDL)', 'Legs', [
          { weight: wRound(70), reps: 10 },
          { weight: wRound(80), reps: 8 },
          { weight: wRound(80), reps: 8 },
        ]),
        makeExercise('legs-walking-lunge', 'Dumbbell Walking Lunge', 'Legs', [
          { weight: wRound(20), reps: 12 },
          { weight: wRound(20), reps: 12 },
          { weight: wRound(20), reps: 12 },
        ]),
      ],
    },
    {
      id: 'demo_wrk_day4_upper',
      daysAgo: 4,
      title: 'Upper Body Hypertrophy',
      durationSeconds: 2760,
      notes: 'Superset push-pull accessories with 60s rest.',
      exercises: [
        makeExercise('chest-barbell-bench', 'Barbell Bench Press', 'Chest', [
          { weight: wRound(65), reps: 8 },
          { weight: wRound(70), reps: 8 },
          { weight: wRound(70), reps: 8 },
        ]),
        makeExercise('back-lat-pulldown', 'Lat Pulldown', 'Back', [
          { weight: wRound(55), reps: 12 },
          { weight: wRound(55), reps: 10 },
          { weight: wRound(60), reps: 10 },
        ]),
        makeExercise('arms-tricep-pushdown', 'Cable Tricep Pushdown', 'Arms', [
          { weight: wRound(25), reps: 12 },
          { weight: wRound(30), reps: 12 },
          { weight: wRound(30), reps: 10 },
        ]),
      ],
    },
    {
      id: 'demo_wrk_day6_full',
      daysAgo: 6,
      title: 'Full Body Strength Starter',
      durationSeconds: 3000,
      notes: 'Baseline strength check across compound movements.',
      exercises: [
        makeExercise('legs-barbell-squat', 'Barbell Back Squat', 'Legs', [
          { weight: wRound(75), reps: 8 },
          { weight: wRound(85), reps: 8 },
          { weight: wRound(85), reps: 8 },
        ]),
        makeExercise('chest-incline-db-press', 'Incline Dumbbell Press', 'Chest', [
          { weight: wRound(20), reps: 10 },
          { weight: wRound(22.5), reps: 10 },
          { weight: wRound(22.5), reps: 10 },
        ]),
        makeExercise('back-barbell-row', 'Barbell Bent-Over Row', 'Back', [
          { weight: wRound(55), reps: 10 },
          { weight: wRound(60), reps: 10 },
          { weight: wRound(60), reps: 8 },
        ]),
      ],
    },
  ];

  const workouts: WorkoutSession[] = workoutSpecs.map((spec, idx) => {
    const totals = calculateWorkoutTotals(spec.exercises);
    const ts = baseNow - spec.daysAgo * 86_400_000 - idx * 1000;
    return {
      id: spec.id,
      userId,
      title: spec.title,
      dateKey: getPastDateKey(spec.daysAgo, anchor),
      durationSeconds: spec.durationSeconds,
      totalVolume: totals.totalVolume,
      completedSets: totals.completedSets,
      exercises: spec.exercises,
      notes: spec.notes,
      isDemo: true,
      createdAtMs: ts,
      updatedAtMs: ts,
    };
  });

  const mealSpecs: Array<{
    id: string;
    daysAgo: number;
    category: MealEntry['category'];
    name: string;
    servingLabel: string;
    servings: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }> = [
    // Today (day 0) — balanced high-protein Indian home meals
    {
      id: 'demo_meal_d0_b1',
      daysAgo: 0,
      category: 'breakfast',
      name: 'Poha with Peanuts',
      servingLabel: '1 bowl (200g cooked)',
      servings: 1,
      calories: 250,
      proteinG: 5,
      carbsG: 42,
      fatG: 7,
    },
    {
      id: 'demo_meal_d0_b2',
      daysAgo: 0,
      category: 'breakfast',
      name: 'Boiled Whole Eggs',
      servingLabel: '1 large egg',
      servings: 3,
      calories: 216,
      proteinG: 18.9,
      carbsG: 1.2,
      fatG: 14.4,
    },
    {
      id: 'demo_meal_d0_l1',
      daysAgo: 0,
      category: 'lunch',
      name: 'Whole Wheat Roti (Chapati)',
      servingLabel: '1 medium roti (35g)',
      servings: 2,
      calories: 208,
      proteinG: 6.4,
      carbsG: 42,
      fatG: 1.6,
    },
    {
      id: 'demo_meal_d0_l2',
      daysAgo: 0,
      category: 'lunch',
      name: 'Paneer (Low-Fat / Home Style)',
      servingLabel: '100g',
      servings: 1.5,
      calories: 398,
      proteinG: 27,
      carbsG: 4.5,
      fatG: 30,
    },
    {
      id: 'demo_meal_d0_l3',
      daysAgo: 0,
      category: 'lunch',
      name: 'Toor Dal (Cooked)',
      servingLabel: '1 katori (150g)',
      servings: 1,
      calories: 145,
      proteinG: 8.5,
      carbsG: 21,
      fatG: 3,
    },
    {
      id: 'demo_meal_d0_s1',
      daysAgo: 0,
      category: 'snacks',
      name: 'Whey Protein Isolate Scoop',
      servingLabel: '1 scoop (30g)',
      servings: 1,
      calories: 120,
      proteinG: 25,
      carbsG: 2,
      fatG: 1,
    },
    {
      id: 'demo_meal_d0_s2',
      daysAgo: 0,
      category: 'snacks',
      name: 'Banana (Medium)',
      servingLabel: '1 medium (118g)',
      servings: 1,
      calories: 105,
      proteinG: 1.3,
      carbsG: 27,
      fatG: 0.4,
    },
    {
      id: 'demo_meal_d0_d1',
      daysAgo: 0,
      category: 'dinner',
      name: 'Grilled Chicken Breast',
      servingLabel: '100g cooked',
      servings: 1.5,
      calories: 248,
      proteinG: 46.5,
      carbsG: 0,
      fatG: 5.4,
    },
    {
      id: 'demo_meal_d0_d2',
      daysAgo: 0,
      category: 'dinner',
      name: 'Steamed White Rice',
      servingLabel: '1 katori (150g cooked)',
      servings: 1,
      calories: 195,
      proteinG: 4.1,
      carbsG: 42.3,
      fatG: 0.5,
    },
    // Yesterday (day 1)
    {
      id: 'demo_meal_d1_b1',
      daysAgo: 1,
      category: 'breakfast',
      name: 'Rolled Oats (Cooked with Milk)',
      servingLabel: '50g dry oats + 200ml milk',
      servings: 1,
      calories: 320,
      proteinG: 13.5,
      carbsG: 44,
      fatG: 9.5,
    },
    {
      id: 'demo_meal_d1_l1',
      daysAgo: 1,
      category: 'lunch',
      name: 'Soya Chunks Curry Bowl',
      servingLabel: '50g dry chunks cooked',
      servings: 1,
      calories: 215,
      proteinG: 26,
      carbsG: 18,
      fatG: 3.5,
    },
    {
      id: 'demo_meal_d1_d1',
      daysAgo: 1,
      category: 'dinner',
      name: 'Idli (Steamed) with Sambar',
      servingLabel: '3 idlis + 1 bowl sambar',
      servings: 1,
      calories: 310,
      proteinG: 11,
      carbsG: 56,
      fatG: 4,
    },
    // 2 days ago (day 2)
    {
      id: 'demo_meal_d2_b1',
      daysAgo: 2,
      category: 'breakfast',
      name: 'Egg Whites (Boiled) & Toast',
      servingLabel: '5 egg whites + 2 toast',
      servings: 1,
      calories: 265,
      proteinG: 24,
      carbsG: 30,
      fatG: 3,
    },
    {
      id: 'demo_meal_d2_l1',
      daysAgo: 2,
      category: 'lunch',
      name: 'Moong Dal Khichdi & Curd (Dahi)',
      servingLabel: '1 bowl khichdi + 100g curd',
      servings: 1,
      calories: 410,
      proteinG: 17.5,
      carbsG: 62,
      fatG: 9,
    },
    // 4 days ago (day 4)
    {
      id: 'demo_meal_d4_l1',
      daysAgo: 4,
      category: 'lunch',
      name: 'Whole Wheat Roti, Paneer & Dal Plate',
      servingLabel: '2 rotis + 100g paneer + 1 dal',
      servings: 1,
      calories: 618,
      proteinG: 33,
      carbsG: 66,
      fatG: 24.5,
    },
  ];

  const meals: MealEntry[] = mealSpecs.map((spec, idx) => {
    const ts = baseNow - spec.daysAgo * 86_400_000 - (idx + 1) * 1000;
    return {
      id: spec.id,
      userId,
      dateKey: getPastDateKey(spec.daysAgo, anchor),
      category: spec.category,
      name: spec.name,
      servingLabel: spec.servingLabel,
      servings: spec.servings,
      calories: spec.calories,
      proteinG: spec.proteinG,
      carbsG: spec.carbsG,
      fatG: spec.fatG,
      isEstimated: false,
      sourceNote: 'Sample Demo Data',
      isDemo: true,
      createdAtMs: ts,
      updatedAtMs: ts,
    };
  });

  const hydrationSpecs: Array<{
    id: string;
    daysAgo: number;
    amountMl: number;
    label: string;
  }> = [
    { id: 'demo_hyd_d0_1', daysAgo: 0, amountMl: 500, label: 'Morning water' },
    { id: 'demo_hyd_d0_2', daysAgo: 0, amountMl: 500, label: 'Pre-workout bottle' },
    { id: 'demo_hyd_d0_3', daysAgo: 0, amountMl: 500, label: 'Post-workout electrolytes' },
    { id: 'demo_hyd_d0_4', daysAgo: 0, amountMl: 250, label: 'Afternoon glass' },
    { id: 'demo_hyd_d1_1', daysAgo: 1, amountMl: 1000, label: 'Morning hydration' },
    { id: 'demo_hyd_d1_2', daysAgo: 1, amountMl: 1500, label: 'Training & evening water' },
    { id: 'demo_hyd_d2_1', daysAgo: 2, amountMl: 2500, label: 'Daily bottles' },
    { id: 'demo_hyd_d3_1', daysAgo: 3, amountMl: 2750, label: 'Leg day hydration' },
    { id: 'demo_hyd_d4_1', daysAgo: 4, amountMl: 2500, label: 'Daily hydration' },
    { id: 'demo_hyd_d5_1', daysAgo: 5, amountMl: 2250, label: 'Daily hydration' },
  ];

  const hydration: HydrationEntry[] = hydrationSpecs.map((spec, idx) => ({
    id: spec.id,
    userId,
    dateKey: getPastDateKey(spec.daysAgo, anchor),
    amountMl: spec.amountMl,
    label: spec.label,
    isDemo: true,
    createdAtMs: baseNow - spec.daysAgo * 86_400_000 - (idx + 1) * 500,
  }));

  const last6Days = [5, 4, 3, 2, 1, 0].map((d) => getPastDateKey(d, anchor));
  const last5Days = [4, 3, 2, 1, 0].map((d) => getPastDateKey(d, anchor));
  const joinedKey = getPastDateKey(6, anchor);

  const challenges: UserChallengeProgress[] = [
    {
      id: '10k-steps-daily',
      userId,
      challengeId: '10k-steps-daily',
      joinedDateKey: joinedKey,
      completedDateKeys: last6Days,
      status: 'active',
      isDemo: true,
      createdAtMs: baseNow - 6 * 86_400_000,
      updatedAtMs: baseNow,
    },
    {
      id: '30-day-plank',
      userId,
      challengeId: '30-day-plank',
      joinedDateKey: joinedKey,
      completedDateKeys: last5Days,
      status: 'active',
      isDemo: true,
      createdAtMs: baseNow - 6 * 86_400_000,
      updatedAtMs: baseNow,
    },
    {
      id: 'hydration-streak-14',
      userId,
      challengeId: 'hydration-streak-14',
      joinedDateKey: joinedKey,
      completedDateKeys: [5, 4, 3, 2, 1].map((d) => getPastDateKey(d, anchor)),
      status: 'active',
      isDemo: true,
      createdAtMs: baseNow - 6 * 86_400_000,
      updatedAtMs: baseNow,
    },
  ];

  return { workouts, meals, hydration, challenges };
}
