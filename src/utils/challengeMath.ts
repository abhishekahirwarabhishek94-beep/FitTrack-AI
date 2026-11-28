import {
  ChallengeDefinition,
  DailyHabits,
  HydrationEntry,
  MealEntry,
  UserChallengeProgress,
  UserProfile,
  WorkoutSession,
} from '../types/fittrack';
import { formatDateKey } from './workoutMath';

export interface ChallengeTrackedData {
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  habitsByDate: Record<string, DailyHabits>;
}

export interface ComputedChallengeMetrics {
  joined: boolean;
  completedCount: number;
  targetCount: number;
  percent: number;
  isCompleted: boolean;
  checkedInToday: boolean;
  autoQualifiedToday: boolean;
  streakDays: number;
  effectiveDateKeys: string[];
}

function getAutoQualifiedDates(
  challenge: ChallengeDefinition,
  joinedDateKey: string,
  data: ChallengeTrackedData
): Set<string> {
  const qualified = new Set<string>();
  const source = challenge.autoTrackSource;
  if (!source) return qualified;

  if (source === 'workouts') {
    for (const w of data.workouts) {
      if (w.dateKey && w.dateKey >= joinedDateKey && w.completedSets > 0) {
        qualified.add(w.dateKey);
      }
    }
    return qualified;
  }

  if (source === 'hydration') {
    const goalMl = data.profile?.hydrationGoalMl ?? 2500;
    const totalsByDate = new Map<string, number>();
    for (const entry of data.hydration) {
      if (entry.dateKey && entry.dateKey >= joinedDateKey) {
        totalsByDate.set(entry.dateKey, (totalsByDate.get(entry.dateKey) ?? 0) + entry.amountMl);
      }
    }
    for (const [dateKey, total] of totalsByDate.entries()) {
      if (total >= goalMl) qualified.add(dateKey);
    }
    return qualified;
  }

  if (source === 'steps') {
    for (const [dateKey, habit] of Object.entries(data.habitsByDate)) {
      if (dateKey >= joinedDateKey && (habit.manualSteps ?? 0) >= 10000) {
        qualified.add(dateKey);
      }
    }
    return qualified;
  }

  if (source === 'mobility') {
    for (const [dateKey, habit] of Object.entries(data.habitsByDate)) {
      if (dateKey >= joinedDateKey && habit.mobilityDone) {
        qualified.add(dateKey);
      }
    }
    return qualified;
  }

  if (source === 'protein') {
    const proteinGoal = data.profile?.proteinGoalG ?? 150;
    const proteinByDate = new Map<string, number>();
    for (const meal of data.meals) {
      if (meal.dateKey && meal.dateKey >= joinedDateKey) {
        proteinByDate.set(meal.dateKey, (proteinByDate.get(meal.dateKey) ?? 0) + meal.proteinG);
      }
    }
    for (const [dateKey, totalProtein] of proteinByDate.entries()) {
      if (totalProtein >= proteinGoal) qualified.add(dateKey);
    }
    return qualified;
  }

  return qualified;
}

export function computeChallengeStreak(dateKeys: Set<string>, anchorDate: Date = new Date()): number {
  if (dateKeys.size === 0) return 0;

  const cursor = new Date(anchorDate);
  cursor.setHours(0, 0, 0, 0);

  if (!dateKeys.has(formatDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (dateKeys.has(formatDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeChallengeMetrics(
  challenge: ChallengeDefinition,
  enrollment: UserChallengeProgress | undefined,
  data: ChallengeTrackedData,
  anchorDate: Date = new Date()
): ComputedChallengeMetrics {
  const todayKey = formatDateKey(anchorDate);
  if (!enrollment) {
    return {
      joined: false,
      completedCount: 0,
      targetCount: challenge.targetCount,
      percent: 0,
      isCompleted: false,
      checkedInToday: false,
      autoQualifiedToday: false,
      streakDays: 0,
      effectiveDateKeys: [],
    };
  }

  const autoDates = getAutoQualifiedDates(challenge, enrollment.joinedDateKey, data);
  const combined = new Set<string>([...enrollment.completedDateKeys, ...autoDates]);
  const effectiveDateKeys = Array.from(combined).sort();
  const completedCount = Math.min(challenge.targetCount, combined.size);
  const percent =
    challenge.targetCount > 0
      ? Math.min(100, Math.round((completedCount / challenge.targetCount) * 100))
      : 0;

  return {
    joined: true,
    completedCount,
    targetCount: challenge.targetCount,
    percent,
    isCompleted: completedCount >= challenge.targetCount,
    checkedInToday: combined.has(todayKey),
    autoQualifiedToday: autoDates.has(todayKey),
    streakDays: computeChallengeStreak(combined, anchorDate),
    effectiveDateKeys,
  };
}

export function toggleDateInChallenge(
  enrollment: UserChallengeProgress,
  dateKey: string,
  targetCount: number
): UserChallengeProgress {
  const exists = enrollment.completedDateKeys.includes(dateKey);
  const nextDates = exists
    ? enrollment.completedDateKeys.filter((d) => d !== dateKey)
    : [...enrollment.completedDateKeys, dateKey].slice(-365).sort();

  const status: 'active' | 'completed' = nextDates.length >= targetCount ? 'completed' : 'active';
  return {
    ...enrollment,
    completedDateKeys: nextDates,
    status,
    updatedAtMs: Date.now(),
  };
}
