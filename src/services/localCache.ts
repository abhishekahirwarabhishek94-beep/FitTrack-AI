import {
  CoachMessage,
  DailyHabits,
  GameSession,
  HealthSyncStatus,
  HydrationEntry,
  MealEntry,
  ReminderItem,
  SavedOutdoorSpot,
  UserChallengeProgress,
  UserProfile,
  WorkoutRoutine,
  WorkoutSession,
} from '../types/fittrack';
import { MacroCalculatorInput } from '../utils/macroCalculator';

const STORAGE_PREFIX = 'fittrack_ai_cache_v1_';

export interface LocalStoreSnapshot {
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  routines: WorkoutRoutine[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  habitsByDate: Record<string, DailyHabits>;
  coachMessages: CoachMessage[];
  challenges: UserChallengeProgress[];
  gameSessions: GameSession[];
  savedPlaces: SavedOutdoorSpot[];
  reminders: ReminderItem[];
  healthSync: HealthSyncStatus;
  coachDailyUsage: Record<string, number>;
  macroInputs?: MacroCalculatorInput;
  entitlementToken?: string;
  pendingSyncCount: number;
}

export const DEFAULT_REMINDERS: ReminderItem[] = [
  {
    id: 'rem-hydration-am',
    type: 'hydration',
    label: 'Mid-morning hydration check',
    timeHHMM: '10:30',
    enabled: true,
    days: [1, 2, 3, 4, 5, 6, 0],
  },
  {
    id: 'rem-hydration-pm',
    type: 'hydration',
    label: 'Afternoon hydration top-up',
    timeHHMM: '15:30',
    enabled: true,
    days: [1, 2, 3, 4, 5, 6, 0],
  },
  {
    id: 'rem-workout',
    type: 'workout',
    label: 'Scheduled training session',
    timeHHMM: '18:00',
    enabled: false,
    days: [1, 3, 5],
  },
];

export const DEFAULT_HEALTH_SYNC: HealthSyncStatus = {
  permissionState: 'not_requested',
  lastCheckedIso: null,
  platformMessage:
    'Health Connect is an Android-native OS framework. On web browsers, external step and exercise sync is unavailable and no synthetic metrics are fabricated.',
};

export function createEmptySnapshot(): LocalStoreSnapshot {
  return {
    profile: null,
    workouts: [],
    routines: [],
    meals: [],
    hydration: [],
    habitsByDate: {},
    coachMessages: [],
    challenges: [],
    gameSessions: [],
    savedPlaces: [],
    reminders: DEFAULT_REMINDERS,
    healthSync: DEFAULT_HEALTH_SYNC,
    coachDailyUsage: {},
    pendingSyncCount: 0,
  };
}

export function loadLocalCache(scopeId: string): LocalStoreSnapshot {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${scopeId}`);
    if (!raw) return createEmptySnapshot();
    const parsed = JSON.parse(raw) as Partial<LocalStoreSnapshot>;
    return {
      ...createEmptySnapshot(),
      ...parsed,
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
      gameSessions: Array.isArray(parsed.gameSessions) ? parsed.gameSessions : [],
      savedPlaces: Array.isArray(parsed.savedPlaces) ? parsed.savedPlaces : [],
      coachDailyUsage:
        parsed.coachDailyUsage && typeof parsed.coachDailyUsage === 'object'
          ? parsed.coachDailyUsage
          : {},
      reminders:
        Array.isArray(parsed.reminders) && parsed.reminders.length > 0
          ? parsed.reminders
          : DEFAULT_REMINDERS,
      healthSync: parsed.healthSync ?? DEFAULT_HEALTH_SYNC,
    };
  } catch {
    return createEmptySnapshot();
  }
}

export function saveLocalCache(scopeId: string, snapshot: LocalStoreSnapshot): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${scopeId}`, JSON.stringify(snapshot));
  } catch (err) {
    console.warn('Local cache write skipped:', err);
  }
}
