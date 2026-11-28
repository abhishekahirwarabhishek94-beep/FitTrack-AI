import { HydrationEntry, MealCategory, MealEntry } from '../types/fittrack';

export interface ScaledNutrition {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export function scaleNutritionByServings(
  perServing: ScaledNutrition,
  servings: number
): ScaledNutrition {
  const factor = Number.isFinite(servings) && servings > 0 ? servings : 0;
  return {
    calories: Math.round(Math.max(0, perServing.calories) * factor),
    proteinG: Math.round(Math.max(0, perServing.proteinG) * factor * 10) / 10,
    carbsG: Math.round(Math.max(0, perServing.carbsG) * factor * 10) / 10,
    fatG: Math.round(Math.max(0, perServing.fatG) * factor * 10) / 10,
  };
}

export interface DailyNutritionSummary {
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  entryCount: number;
  estimatedCount: number;
  byCategory: Record<MealCategory, number>;
  macroCaloriesSplit: {
    proteinPct: number;
    carbsPct: number;
    fatPct: number;
  };
}

export function summarizeDailyNutrition(meals: MealEntry[], dateKey: string): DailyNutritionSummary {
  const dayMeals = meals.filter((m) => m.dateKey === dateKey);
  const byCategory: Record<MealCategory, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snacks: 0,
  };

  let totalCalories = 0;
  let totalProteinG = 0;
  let totalCarbsG = 0;
  let totalFatG = 0;
  let estimatedCount = 0;

  for (const m of dayMeals) {
    totalCalories += Math.max(0, m.calories);
    totalProteinG += Math.max(0, m.proteinG);
    totalCarbsG += Math.max(0, m.carbsG);
    totalFatG += Math.max(0, m.fatG);
    byCategory[m.category] += Math.max(0, m.calories);
    if (m.isEstimated) estimatedCount += 1;
  }

  const proteinKcal = totalProteinG * 4;
  const carbsKcal = totalCarbsG * 4;
  const fatKcal = totalFatG * 9;
  const macroSumKcal = proteinKcal + carbsKcal + fatKcal;

  const macroCaloriesSplit =
    macroSumKcal > 0
      ? {
          proteinPct: Math.round((proteinKcal / macroSumKcal) * 100),
          carbsPct: Math.round((carbsKcal / macroSumKcal) * 100),
          fatPct: Math.max(
            0,
            100 -
              Math.round((proteinKcal / macroSumKcal) * 100) -
              Math.round((carbsKcal / macroSumKcal) * 100)
          ),
        }
      : { proteinPct: 0, carbsPct: 0, fatPct: 0 };

  return {
    totalCalories: Math.round(totalCalories),
    totalProteinG: Math.round(totalProteinG * 10) / 10,
    totalCarbsG: Math.round(totalCarbsG * 10) / 10,
    totalFatG: Math.round(totalFatG * 10) / 10,
    entryCount: dayMeals.length,
    estimatedCount,
    byCategory: {
      breakfast: Math.round(byCategory.breakfast),
      lunch: Math.round(byCategory.lunch),
      dinner: Math.round(byCategory.dinner),
      snacks: Math.round(byCategory.snacks),
    },
    macroCaloriesSplit,
  };
}

export function summarizeHydration(
  entries: HydrationEntry[],
  dateKey: string,
  goalMl: number
): {
  totalMl: number;
  goalMl: number;
  remainingMl: number;
  percent: number;
  goalReached: boolean;
  entryCount: number;
} {
  const safeGoal = Math.max(500, Math.round(goalMl));
  const dayEntries = entries.filter((e) => e.dateKey === dateKey);
  const totalMl = dayEntries.reduce((acc, e) => acc + Math.max(0, e.amountMl), 0);
  const remainingMl = Math.max(0, safeGoal - totalMl);
  const percent = Math.min(100, Math.round((totalMl / safeGoal) * 100));

  return {
    totalMl,
    goalMl: safeGoal,
    remainingMl,
    percent,
    goalReached: totalMl >= safeGoal,
    entryCount: dayEntries.length,
  };
}

function parseHHMMToMinutes(hhmm: string): number | null {
  const match = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(hhmm);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Determines whether a given time (HH:MM) falls within a quiet hours range.
 * Correctly handles overnight spans such as 22:00 to 07:00.
 */
export function isWithinQuietHours(
  currentHHMM: string,
  quietStartHHMM: string,
  quietEndHHMM: string
): boolean {
  const current = parseHHMMToMinutes(currentHHMM);
  const start = parseHHMMToMinutes(quietStartHHMM);
  const end = parseHHMMToMinutes(quietEndHHMM);

  if (current === null || start === null || end === null) return false;
  if (start === end) return false;

  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight wrap (e.g., 22:00 -> 07:00)
  return current >= start || current < end;
}
