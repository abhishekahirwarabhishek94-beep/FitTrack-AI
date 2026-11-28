import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWithinQuietHours,
  scaleNutritionByServings,
  summarizeDailyNutrition,
  summarizeHydration,
} from './nutritionMath';
import { HydrationEntry, MealEntry } from '../types/fittrack';

test('scaleNutritionByServings multiplies accurately and handles zero', () => {
  const scaled = scaleNutritionByServings(
    { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6 },
    1.5
  );
  assert.deepEqual(scaled, { calories: 248, proteinG: 46.5, carbsG: 0, fatG: 5.4 });
  assert.deepEqual(
    scaleNutritionByServings({ calories: 100, proteinG: 10, carbsG: 10, fatG: 5 }, 0),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  );
});

test('summarizeDailyNutrition aggregates calories, macros, categories, and estimate counts', () => {
  const meals: MealEntry[] = [
    {
      id: 'm1',
      userId: 'u1',
      dateKey: '2026-11-27',
      category: 'breakfast',
      name: 'Oats',
      servingLabel: '1/2 cup',
      servings: 1,
      calories: 150,
      proteinG: 5,
      carbsG: 27,
      fatG: 3,
      isEstimated: true,
      sourceNote: 'Estimated',
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      id: 'm2',
      userId: 'u1',
      dateKey: '2026-11-27',
      category: 'lunch',
      name: 'Chicken',
      servingLabel: '200g',
      servings: 2,
      calories: 330,
      proteinG: 62,
      carbsG: 0,
      fatG: 7.2,
      isEstimated: false,
      sourceNote: 'Package label',
      createdAtMs: 2,
      updatedAtMs: 2,
    },
    {
      id: 'm3',
      userId: 'u1',
      dateKey: '2026-11-26',
      category: 'dinner',
      name: 'Other day',
      servingLabel: '1 bowl',
      servings: 1,
      calories: 500,
      proteinG: 30,
      carbsG: 50,
      fatG: 10,
      isEstimated: true,
      sourceNote: 'Estimated',
      createdAtMs: 3,
      updatedAtMs: 3,
    },
  ];

  const summary = summarizeDailyNutrition(meals, '2026-11-27');
  assert.equal(summary.totalCalories, 480);
  assert.equal(summary.totalProteinG, 67);
  assert.equal(summary.totalCarbsG, 27);
  assert.equal(summary.totalFatG, 10.2);
  assert.equal(summary.entryCount, 2);
  assert.equal(summary.estimatedCount, 1);
  assert.equal(summary.byCategory.breakfast, 150);
  assert.equal(summary.byCategory.lunch, 330);
  assert.equal(
    summary.macroCaloriesSplit.proteinPct +
      summary.macroCaloriesSplit.carbsPct +
      summary.macroCaloriesSplit.fatPct,
    100
  );
});

test('summarizeHydration calculates percentage, cap, and goalReached', () => {
  const entries: HydrationEntry[] = [
    { id: 'h1', userId: 'u1', dateKey: '2026-11-27', amountMl: 500, label: 'Bottle', createdAtMs: 1 },
    { id: 'h2', userId: 'u1', dateKey: '2026-11-27', amountMl: 750, label: 'Gym', createdAtMs: 2 },
  ];
  const half = summarizeHydration(entries, '2026-11-27', 2500);
  assert.equal(half.totalMl, 1250);
  assert.equal(half.remainingMl, 1250);
  assert.equal(half.percent, 50);
  assert.equal(half.goalReached, false);

  const over = summarizeHydration(entries, '2026-11-27', 1000);
  assert.equal(over.percent, 100);
  assert.equal(over.remainingMl, 0);
  assert.equal(over.goalReached, true);
});

test('isWithinQuietHours handles same-day and overnight wrap windows', () => {
  assert.equal(isWithinQuietHours('23:15', '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours('06:59', '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours('07:00', '22:00', '07:00'), false);
  assert.equal(isWithinQuietHours('14:30', '22:00', '07:00'), false);
  assert.equal(isWithinQuietHours('13:30', '13:00', '15:00'), true);
  assert.equal(isWithinQuietHours('invalid', '22:00', '07:00'), false);
});
