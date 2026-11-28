import {
  ExerciseCategory,
  PersonalRecord,
  WorkoutExerciseLog,
  WorkoutSession,
  WorkoutSetLog,
} from '../types/fittrack';

export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDaysKeys(days: number, anchor: Date = new Date()): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
    result.push(formatDateKey(dt));
  }
  return result;
}

/**
 * Computes tonnage/volume for a single completed set.
 * Uncompleted sets or negative inputs contribute 0.
 */
export function calculateSetVolume(set: Pick<WorkoutSetLog, 'reps' | 'weight' | 'completed'>): number {
  if (!set.completed) return 0;
  const reps = Number.isFinite(set.reps) && set.reps > 0 ? set.reps : 0;
  const weight = Number.isFinite(set.weight) && set.weight > 0 ? set.weight : 0;
  return Math.round(reps * weight * 100) / 100;
}

export function calculateExerciseVolume(exercise: Pick<WorkoutExerciseLog, 'sets'>): number {
  const sum = exercise.sets.reduce((acc, s) => acc + calculateSetVolume(s), 0);
  return Math.round(sum * 100) / 100;
}

export function calculateWorkoutTotals(exercises: WorkoutExerciseLog[]): {
  totalVolume: number;
  completedSets: number;
  totalReps: number;
} {
  let totalVolume = 0;
  let completedSets = 0;
  let totalReps = 0;

  for (const ex of exercises) {
    for (const set of ex.sets) {
      if (!set.completed) continue;
      completedSets += 1;
      const reps = Number.isFinite(set.reps) && set.reps > 0 ? set.reps : 0;
      totalReps += reps;
      totalVolume += calculateSetVolume(set);
    }
  }

  return {
    totalVolume: Math.round(totalVolume * 100) / 100,
    completedSets,
    totalReps,
  };
}

/**
 * Estimates 1-Rep Max using the standard Epley formula: weight * (1 + reps / 30).
 * Returns weight directly for 1 rep, and 0 for non-positive weight or reps.
 */
export function estimateOneRepMax(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return Math.round(weight * 10) / 10;
  }
  const cappedReps = Math.min(reps, 30);
  return Math.round(weight * (1 + cappedReps / 30) * 10) / 10;
}

/**
 * Aggregates all-time Personal Records across workout history per exerciseId.
 */
export function computePersonalRecords(sessions: WorkoutSession[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();

  // Sort oldest -> newest so deterministic tie-breaking preserves earliest or latest achieved cleanly
  const ordered = [...sessions].sort((a, b) => a.createdAtMs - b.createdAtMs);

  for (const session of ordered) {
    for (const ex of session.exercises) {
      for (const set of ex.sets) {
        if (!set.completed || set.reps <= 0 || set.weight <= 0) continue;

        const est1RM = estimateOneRepMax(set.weight, set.reps);
        const setVol = calculateSetVolume(set);
        const existing = map.get(ex.exerciseId);

        if (!existing) {
          map.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            category: ex.category,
            maxWeight: set.weight,
            bestRepsAtMaxWeight: set.reps,
            estimated1RM: est1RM,
            bestSetVolume: setVol,
            achievedDateKey: session.dateKey,
          });
        } else {
          let updated = { ...existing };
          if (
            set.weight > existing.maxWeight ||
            (set.weight === existing.maxWeight && set.reps > existing.bestRepsAtMaxWeight)
          ) {
            updated.maxWeight = set.weight;
            updated.bestRepsAtMaxWeight = set.reps;
            updated.achievedDateKey = session.dateKey;
          }
          if (est1RM > existing.estimated1RM) {
            updated.estimated1RM = est1RM;
            updated.achievedDateKey = session.dateKey;
          }
          if (setVol > existing.bestSetVolume) {
            updated.bestSetVolume = setVol;
          }
          map.set(ex.exerciseId, updated);
        }
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.estimated1RM - a.estimated1RM);
}

/**
 * Returns names of exercises where the candidate session beat prior PRs.
 */
export function detectNewPersonalRecords(
  candidateSession: WorkoutSession,
  priorSessions: WorkoutSession[]
): string[] {
  const priorPRs = new Map(computePersonalRecords(priorSessions).map((pr) => [pr.exerciseId, pr]));
  const broken = new Set<string>();

  for (const ex of candidateSession.exercises) {
    const prev = priorPRs.get(ex.exerciseId);
    for (const set of ex.sets) {
      if (!set.completed || set.weight <= 0 || set.reps <= 0) continue;
      const est = estimateOneRepMax(set.weight, set.reps);
      if (!prev || set.weight > prev.maxWeight || est > prev.estimated1RM) {
        broken.add(ex.exerciseName);
      }
    }
  }

  return Array.from(broken);
}

export function computeWeeklyWorkoutSeries(
  sessions: WorkoutSession[],
  anchor: Date = new Date()
): { dateKey: string; dayLabel: string; workouts: number; volume: number; sets: number }[] {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const keys = getLastNDaysKeys(7, anchor);

  return keys.map((key) => {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const daySessions = sessions.filter((s) => s.dateKey === key);
    return {
      dateKey: key,
      dayLabel: dayNames[dt.getDay()],
      workouts: daySessions.length,
      volume: Math.round(daySessions.reduce((acc, s) => acc + s.totalVolume, 0)),
      sets: daySessions.reduce((acc, s) => acc + s.completedSets, 0),
    };
  });
}

export function computeVolumeByCategory(
  sessions: WorkoutSession[]
): { category: ExerciseCategory; volume: number; sets: number }[] {
  const map = new Map<ExerciseCategory, { volume: number; sets: number }>();

  for (const session of sessions) {
    for (const ex of session.exercises) {
      const current = map.get(ex.category) ?? { volume: 0, sets: 0 };
      const completed = ex.sets.filter((s) => s.completed);
      current.volume += calculateExerciseVolume(ex);
      current.sets += completed.length;
      map.set(ex.category, current);
    }
  }

  return Array.from(map.entries())
    .map(([category, stats]) => ({
      category,
      volume: Math.round(stats.volume),
      sets: stats.sets,
    }))
    .sort((a, b) => b.volume - a.volume);
}

export function computeWorkoutStreakDays(
  sessions: WorkoutSession[],
  anchor: Date = new Date()
): number {
  const uniqueDates = new Set(sessions.map((s) => s.dateKey));
  if (uniqueDates.size === 0) return 0;

  let streak = 0;
  let cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());

  // If no workout yet today, allow streak continuing from yesterday
  if (!uniqueDates.has(formatDateKey(cursor))) {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }

  while (uniqueDates.has(formatDateKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }

  return streak;
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
