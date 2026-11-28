import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePersonalizedTargets } from './macroCalculator';

test('calculatePersonalizedTargets produces deficit for fat loss and surplus for muscle gain', () => {
  const base = { weightKg: 75, heightCm: 175, activityLevel: 'moderate' as const };
  const cut = calculatePersonalizedTargets({ ...base, goal: 'fat_loss' });
  const recomp = calculatePersonalizedTargets({ ...base, goal: 'recomposition' });
  const bulk = calculatePersonalizedTargets({ ...base, goal: 'muscle_gain' });

  assert.ok(cut.calorieGoal < recomp.calorieGoal, 'Fat loss should be below maintenance');
  assert.ok(bulk.calorieGoal > recomp.calorieGoal, 'Muscle gain should be above maintenance');
  assert.ok(cut.proteinGoalG >= 140, 'Fat loss should prioritize high protein');
  assert.ok(recomp.hydrationGoalMl >= 2500 && recomp.hydrationGoalMl <= 4500);
});

test('calculatePersonalizedTargets clamps extreme inputs within Firestore rules bounds', () => {
  const tiny = calculatePersonalizedTargets({
    goal: 'fat_loss',
    weightKg: 20,
    heightCm: 90,
    activityLevel: 'sedentary',
  });
  const huge = calculatePersonalizedTargets({
    goal: 'muscle_gain',
    weightKg: 400,
    heightCm: 260,
    activityLevel: 'very_active',
  });

  for (const res of [tiny, huge]) {
    assert.ok(res.calorieGoal >= 1000 && res.calorieGoal <= 10000);
    assert.ok(res.proteinGoalG >= 20 && res.proteinGoalG <= 500);
    assert.ok(res.carbsGoalG >= 20 && res.carbsGoalG <= 1000);
    assert.ok(res.fatGoalG >= 10 && res.fatGoalG <= 300);
    assert.ok(res.hydrationGoalMl >= 500 && res.hydrationGoalMl <= 10000);
  }
});
