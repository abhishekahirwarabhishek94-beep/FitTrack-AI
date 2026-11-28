import {
  DailyHabits,
  HydrationEntry,
  MealEntry,
  UserChallengeProgress,
  UserProfile,
  WeightUnit,
  WorkoutRoutine,
  WorkoutSession,
} from '../types/fittrack';

export interface FitTrackJsonBackup {
  app: 'FitTrack AI';
  exportVersion: '1.0';
  exportedAtIso: string;
  summary: {
    workoutsCount: number;
    mealsCount: number;
    hydrationCount: number;
    routinesCount: number;
    challengesCount: number;
    demoRecordsCount: number;
  };
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  routines: WorkoutRoutine[];
  challenges: UserChallengeProgress[];
  habitsByDate: Record<string, DailyHabits>;
}

export function buildJsonBackupPayload(params: {
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  routines: WorkoutRoutine[];
  challenges: UserChallengeProgress[];
  habitsByDate: Record<string, DailyHabits>;
}): FitTrackJsonBackup {
  const demoRecordsCount =
    params.workouts.filter((w) => w.isDemo).length +
    params.meals.filter((m) => m.isDemo).length +
    params.hydration.filter((h) => h.isDemo).length +
    params.challenges.filter((c) => c.isDemo).length;

  return {
    app: 'FitTrack AI',
    exportVersion: '1.0',
    exportedAtIso: new Date().toISOString(),
    summary: {
      workoutsCount: params.workouts.length,
      mealsCount: params.meals.length,
      hydrationCount: params.hydration.length,
      routinesCount: params.routines.length,
      challengesCount: params.challenges.length,
      demoRecordsCount,
    },
    profile: params.profile,
    workouts: params.workouts,
    meals: params.meals,
    hydration: params.hydration,
    routines: params.routines,
    challenges: params.challenges,
    habitsByDate: params.habitsByDate,
  };
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Prevent CSV formula injection in spreadsheets while keeping negative numbers intact
  const safe = /^[=+\-@\t\r]/.test(raw) && !/^-\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvReport(
  workouts: WorkoutSession[],
  meals: MealEntry[],
  weightUnit: WeightUnit = 'kg'
): string {
  const header = [
    'Date',
    'Record Type',
    'Category',
    'Title / Food',
    'Exercises / Serving Details',
    'Duration (min)',
    'Completed Sets / Servings',
    `Volume (${weightUnit})`,
    'Calories (kcal)',
    'Protein (g)',
    'Carbs (g)',
    'Fat (g)',
    'Sample Demo',
  ];

  interface CsvRowItem {
    sortKey: string;
    createdAtMs: number;
    cells: (string | number)[];
  }

  const rows: CsvRowItem[] = [];

  for (const w of workouts) {
    const exerciseSummary = w.exercises
      .map((ex) => {
        const done = ex.sets.filter((s) => s.completed);
        if (done.length === 0) return ex.exerciseName;
        const best = done.reduce(
          (top, cur) => (cur.weight * cur.reps > top.weight * top.reps ? cur : top),
          done[0]
        );
        return `${ex.exerciseName} (${done.length} sets, top ${best.weight}${weightUnit}x${best.reps})`;
      })
      .join(' | ');

    rows.push({
      sortKey: w.dateKey,
      createdAtMs: w.createdAtMs,
      cells: [
        w.dateKey,
        'Workout',
        'Strength / Training',
        w.title,
        exerciseSummary || 'Logged workout',
        Math.round((w.durationSeconds / 60) * 10) / 10,
        w.completedSets,
        Math.round(w.totalVolume),
        '',
        '',
        '',
        '',
        w.isDemo ? 'Yes' : 'No',
      ],
    });
  }

  for (const m of meals) {
    rows.push({
      sortKey: m.dateKey,
      createdAtMs: m.createdAtMs,
      cells: [
        m.dateKey,
        'Meal',
        m.category.charAt(0).toUpperCase() + m.category.slice(1),
        m.name,
        `${m.servingLabel}${m.sourceNote ? ` (${m.sourceNote})` : ''}`,
        '',
        m.servings,
        '',
        Math.round(m.calories),
        Math.round(m.proteinG * 10) / 10,
        Math.round(m.carbsG * 10) / 10,
        Math.round(m.fatG * 10) / 10,
        m.isDemo ? 'Yes' : 'No',
      ],
    });
  }

  rows.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return b.sortKey.localeCompare(a.sortKey);
    return b.createdAtMs - a.createdAtMs;
  });

  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.cells.map(escapeCsvCell).join(',')),
  ];

  // UTF-8 BOM ensures Excel and Sheets render units cleanly
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
