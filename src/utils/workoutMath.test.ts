import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSetVolume,
  calculateWorkoutTotals,
  computePersonalRecords,
  computeVolumeByCategory,
  computeWeeklyWorkoutSeries,
  computeWorkoutStreakDays,
  detectNewPersonalRecords,
  estimateOneRepMax,
  formatDurationMMSS,
} from './workoutMath';
import { WorkoutSession } from '../types/fittrack';

const makeSession = (overrides: Partial<WorkoutSession>): WorkoutSession => ({
  id: 'w1',
  userId: 'u1',
  title: 'Upper Body',
  dateKey: '2026-11-27',
  durationSeconds: 2400,
  totalVolume: 0,
  completedSets: 0,
  exercises: [],
  notes: '',
  createdAtMs: 1700000000000,
  updatedAtMs: 1700000000000,
  ...overrides,
});

test('calculateSetVolume ignores uncompleted and negative values', () => {
  assert.equal(calculateSetVolume({ reps: 10, weight: 80, completed: true }), 800);
  assert.equal(calculateSetVolume({ reps: 10, weight: 80, completed: false }), 0);
  assert.equal(calculateSetVolume({ reps: -5, weight: 80, completed: true }), 0);
  assert.equal(calculateSetVolume({ reps: 8, weight: 62.5, completed: true }), 500);
});

test('calculateWorkoutTotals aggregates completed sets, reps, and volume', () => {
  const totals = calculateWorkoutTotals([
    {
      exerciseId: 'chest-barbell-bench',
      exerciseName: 'Barbell Bench Press',
      category: 'Chest',
      sets: [
        { id: 's1', reps: 8, weight: 60, completed: true },
        { id: 's2', reps: 8, weight: 65, completed: true },
        { id: 's3', reps: 8, weight: 70, completed: false },
      ],
    },
  ]);

  assert.equal(totals.completedSets, 2);
  assert.equal(totals.totalReps, 16);
  assert.equal(totals.totalVolume, 1000);
});

test('estimateOneRepMax uses Epley formula and edge cases cleanly', () => {
  assert.equal(estimateOneRepMax(100, 1), 100);
  assert.equal(estimateOneRepMax(100, 6), 120);
  assert.equal(estimateOneRepMax(0, 10), 0);
  assert.equal(estimateOneRepMax(100, 0), 0);
});

test('computePersonalRecords and detectNewPersonalRecords identify new PRs accurately', () => {
  const s1 = makeSession({
    id: 'w1',
    dateKey: '2026-11-20',
    createdAtMs: 1000,
    exercises: [
      {
        exerciseId: 'chest-barbell-bench',
        exerciseName: 'Barbell Bench Press',
        category: 'Chest',
        sets: [{ id: 'a', reps: 5, weight: 80, completed: true }],
      },
    ],
  });

  const s2 = makeSession({
    id: 'w2',
    dateKey: '2026-11-27',
    createdAtMs: 2000,
    exercises: [
      {
        exerciseId: 'chest-barbell-bench',
        exerciseName: 'Barbell Bench Press',
        category: 'Chest',
        sets: [{ id: 'b', reps: 5, weight: 85, completed: true }],
      },
    ],
  });

  const broken = detectNewPersonalRecords(s2, [s1]);
  assert.deepEqual(broken, ['Barbell Bench Press']);

  const prs = computePersonalRecords([s1, s2]);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].maxWeight, 85);
  assert.equal(prs[0].achievedDateKey, '2026-11-27');
});

test('computeWeeklyWorkoutSeries and computeWorkoutStreakDays align on anchor dates', () => {
  const anchor = new Date(2026, 10, 27); // 2026-11-27
  const sessions = [
    makeSession({ id: 'w1', dateKey: '2026-11-25', totalVolume: 1200, completedSets: 6 }),
    makeSession({ id: 'w2', dateKey: '2026-11-26', totalVolume: 1500, completedSets: 8 }),
    makeSession({ id: 'w3', dateKey: '2026-11-27', totalVolume: 2000, completedSets: 10 }),
  ];

  assert.equal(computeWorkoutStreakDays(sessions, anchor), 3);
  const series = computeWeeklyWorkoutSeries(sessions, anchor);
  assert.equal(series.length, 7);
  assert.equal(series[6].dateKey, '2026-11-27');
  assert.equal(series[6].volume, 2000);
});

test('computeVolumeByCategory groups volume cleanly and formatDurationMMSS pads zeroes', () => {
  const s = makeSession({
    exercises: [
      {
        exerciseId: 'legs-barbell-squat',
        exerciseName: 'Barbell Back Squat',
        category: 'Legs',
        sets: [{ id: '1', reps: 5, weight: 100, completed: true }],
      },
    ],
  });
  const byCat = computeVolumeByCategory([s]);
  assert.equal(byCat[0].category, 'Legs');
  assert.equal(byCat[0].volume, 500);
  assert.equal(formatDurationMMSS(95), '01:35');
  assert.equal(formatDurationMMSS(-10), '00:00');
});
