import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMUNITY_CHALLENGES } from '../data/challenges';
import {
  computeChallengeMetrics,
  computeChallengeStreak,
  toggleDateInChallenge,
} from './challengeMath';
import { UserChallengeProgress } from '../types/fittrack';

const emptyData = {
  profile: null,
  workouts: [],
  meals: [],
  hydration: [],
  habitsByDate: {},
};

test('computeChallengeMetrics returns clean unjoined state when enrollment is absent', () => {
  const plank = COMMUNITY_CHALLENGES.find((c) => c.id === '30-day-plank')!;
  const res = computeChallengeMetrics(plank, undefined, emptyData, new Date('2026-11-27T12:00:00'));
  assert.equal(res.joined, false);
  assert.equal(res.completedCount, 0);
  assert.equal(res.percent, 0);
  assert.equal(res.checkedInToday, false);
});

test('computeChallengeMetrics merges manual check-ins and auto-tracked hydration without double-counting', () => {
  const hydrationChallenge = COMMUNITY_CHALLENGES.find((c) => c.id === 'hydration-streak-14')!;
  const enrollment: UserChallengeProgress = {
    id: hydrationChallenge.id,
    userId: 'u1',
    challengeId: hydrationChallenge.id,
    joinedDateKey: '2026-11-25',
    completedDateKeys: ['2026-11-25', '2026-11-26'],
    status: 'active',
    createdAtMs: 1,
    updatedAtMs: 1,
  };

  const res = computeChallengeMetrics(
    hydrationChallenge,
    enrollment,
    {
      ...emptyData,
      hydration: [
        // Before join date — should be ignored
        { id: 'h0', userId: 'u1', dateKey: '2026-11-20', amountMl: 3000, label: 'Water', createdAtMs: 1 },
        // Same day as manual check-in — must not double-count
        { id: 'h1', userId: 'u1', dateKey: '2026-11-26', amountMl: 2600, label: 'Water', createdAtMs: 2 },
        // Today auto-qualified
        { id: 'h2', userId: 'u1', dateKey: '2026-11-27', amountMl: 2500, label: 'Water', createdAtMs: 3 },
      ],
    },
    new Date('2026-11-27T12:00:00')
  );

  assert.equal(res.joined, true);
  assert.equal(res.completedCount, 3);
  assert.equal(res.checkedInToday, true);
  assert.equal(res.autoQualifiedToday, true);
  assert.equal(res.streakDays, 3);
  assert.equal(res.percent, Math.round((3 / 14) * 100));
});

test('toggleDateInChallenge adds and removes today cleanly and marks completed when target reached', () => {
  const base: UserChallengeProgress = {
    id: '30-day-plank',
    userId: 'u1',
    challengeId: '30-day-plank',
    joinedDateKey: '2026-11-27',
    completedDateKeys: ['2026-11-26'],
    status: 'active',
    createdAtMs: 1,
    updatedAtMs: 1,
  };

  const added = toggleDateInChallenge(base, '2026-11-27', 2);
  assert.deepEqual(added.completedDateKeys, ['2026-11-26', '2026-11-27']);
  assert.equal(added.status, 'completed');

  const removed = toggleDateInChallenge(added, '2026-11-27', 2);
  assert.deepEqual(removed.completedDateKeys, ['2026-11-26']);
  assert.equal(removed.status, 'active');
});

test('computeChallengeStreak counts consecutive days ending today or yesterday', () => {
  const streak = computeChallengeStreak(
    new Set(['2026-11-24', '2026-11-25', '2026-11-26']),
    new Date('2026-11-27T09:00:00')
  );
  assert.equal(streak, 3);
});
