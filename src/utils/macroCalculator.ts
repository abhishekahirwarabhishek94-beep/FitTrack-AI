export type FitnessGoal = 'fat_loss' | 'muscle_gain' | 'recomposition';

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export interface MacroCalculatorInput {
  goal: FitnessGoal;
  weightKg: number;
  heightCm: number;
  activityLevel: ActivityLevel;
}

export interface CalculatedDailyTargets {
  calorieGoal: number;
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
  hydrationGoalMl: number;
  estimatedTdee: number;
}

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const ACTIVITY_HYDRATION_BONUS_ML: Record<ActivityLevel, number> = {
  sedentary: 0,
  light: 200,
  moderate: 400,
  active: 600,
  very_active: 800,
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundToNearest(val: number, step: number): number {
  return Math.round(val / step) * step;
}

/**
 * Estimates daily calorie, macronutrient, and hydration targets using a neutral
 * Mifflin-St Jeor baseline and evidence-based sports nutrition macro ratios.
 * Outputs are strictly clamped to Firestore UserProfile schema bounds.
 */
export function calculatePersonalizedTargets(
  input: MacroCalculatorInput
): CalculatedDailyTargets {
  const weightKg = clamp(Number(input.weightKg) || 70, 35, 250);
  const heightCm = clamp(Number(input.heightCm) || 170, 120, 230);
  const multiplier = ACTIVITY_MULTIPLIERS[input.activityLevel] ?? 1.55;

  // Neutral Mifflin-St Jeor baseline (midpoint between standard constants, reference age 28)
  const bmr = 10 * weightKg + 6.25 * heightCm - 140 - 78;
  const estimatedTdee = Math.max(1200, Math.round(bmr * multiplier));

  let rawCalories = estimatedTdee;
  let proteinPerKg = 2.0;
  let fatPerKg = 0.85;

  if (input.goal === 'fat_loss') {
    rawCalories = Math.max(1300, Math.round(estimatedTdee * 0.82));
    proteinPerKg = 2.0;
    fatPerKg = 0.75;
  } else if (input.goal === 'muscle_gain') {
    rawCalories = Math.round(estimatedTdee * 1.12);
    proteinPerKg = 1.8;
    fatPerKg = 0.9;
  } else {
    // Recomposition: near maintenance with high protein
    rawCalories = estimatedTdee;
    proteinPerKg = 2.0;
    fatPerKg = 0.85;
  }

  const calorieGoal = clamp(roundToNearest(rawCalories, 10), 1200, 10000);
  const proteinGoalG = clamp(Math.round(weightKg * proteinPerKg), 40, 350);
  const fatGoalG = clamp(Math.round(weightKg * fatPerKg), 30, 180);

  const remainingCalsForCarbs = Math.max(
    120,
    calorieGoal - proteinGoalG * 4 - fatGoalG * 9
  );
  const carbsGoalG = clamp(Math.round(remainingCalsForCarbs / 4), 30, 900);

  const hydrationBonus = ACTIVITY_HYDRATION_BONUS_ML[input.activityLevel] ?? 400;
  const hydrationGoalMl = clamp(
    roundToNearest(weightKg * 35 + hydrationBonus, 50),
    1500,
    6000
  );

  return {
    calorieGoal,
    proteinGoalG,
    carbsGoalG,
    fatGoalG,
    hydrationGoalMl,
    estimatedTdee,
  };
}
