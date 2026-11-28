export type NavTab = 'home' | 'workout' | 'nutrition' | 'progress' | 'coach' | 'explore';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type EquipmentId =
  | 'full_gym'
  | 'dumbbells'
  | 'barbell'
  | 'bodyweight'
  | 'kettlebells'
  | 'bands'
  | 'machines'
  | 'cardio';

export type WeightUnit = 'kg' | 'lb';

export type ExerciseCategory =
  | 'Chest'
  | 'Back'
  | 'Legs'
  | 'Shoulders'
  | 'Arms'
  | 'Core'
  | 'Cardio'
  | 'Mobility';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface ExerciseDefinition {
  id: string;
  name: string;
  category: ExerciseCategory;
  equipment: EquipmentId;
  primaryMuscle: string;
  secondaryMuscles: string[];
  difficulty: ExperienceLevel;
  instructions: string[];
  formCues: string[];
}

export interface WorkoutSetLog {
  id: string;
  reps: number;
  weight: number;
  completed: boolean;
}

export interface WorkoutExerciseLog {
  exerciseId: string;
  exerciseName: string;
  category: ExerciseCategory;
  sets: WorkoutSetLog[];
}

export interface WorkoutSession {
  id: string;
  userId: string;
  title: string;
  dateKey: string; // YYYY-MM-DD
  durationSeconds: number;
  totalVolume: number;
  completedSets: number;
  exercises: WorkoutExerciseLog[];
  notes: string;
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WorkoutRoutine {
  id: string;
  userId: string;
  name: string;
  description: string;
  exerciseIds: string[];
  defaultSets: number;
  defaultReps: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PersonalRecord {
  exerciseId: string;
  exerciseName: string;
  category: ExerciseCategory;
  maxWeight: number;
  bestRepsAtMaxWeight: number;
  estimated1RM: number;
  bestSetVolume: number;
  achievedDateKey: string;
}

export interface FoodReferenceItem {
  id: string;
  name: string;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sourceNote: string;
}

export interface MealEntry {
  id: string;
  userId: string;
  dateKey: string;
  category: MealCategory;
  name: string;
  servingLabel: string;
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  isEstimated: boolean;
  sourceNote: string;
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HydrationEntry {
  id: string;
  userId: string;
  dateKey: string;
  amountMl: number;
  label: string;
  isDemo?: boolean;
  createdAtMs: number;
}

export interface DailyHabits {
  userId: string;
  dateKey: string;
  sleepTarget: boolean;
  stepsTarget: boolean;
  mobilityDone: boolean;
  proteinTarget: boolean;
  manualSteps: number;
  updatedAtMs: number;
}

export interface ReminderItem {
  id: string;
  type: 'hydration' | 'workout' | 'nutrition';
  label: string;
  timeHHMM: string; // HH:MM
  enabled: boolean;
  days: number[]; // 0=Sun..6=Sat
}

export interface CoachMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  topic: string;
  usedTrackedContext: boolean;
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  experienceLevel: ExperienceLevel;
  equipment: EquipmentId[];
  workoutDaysPerWeek: number;
  preferredSplit: string;
  calorieGoal: number;
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
  hydrationGoalMl: number;
  weightUnit: WeightUnit;
  onboardingCompleted: boolean;
  aiContextConsent: boolean;
  quietHoursStart: string; // HH:MM
  quietHoursEnd: string; // HH:MM
  remindersEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type SubscriptionPlanId = 'free' | 'pro_monthly' | 'pro_annual';

export interface VerifiedSubscriptionStatus {
  active: boolean;
  planId: SubscriptionPlanId;
  expiresAtIso: string | null;
  verifiedByServer: boolean;
  verificationSource: 'server_sandbox' | 'none';
  entitlementToken?: string;
}

export type HealthPermissionState = 'not_requested' | 'unavailable_web' | 'denied' | 'revoked';

export interface HealthSyncStatus {
  permissionState: HealthPermissionState;
  lastCheckedIso: string | null;
  platformMessage: string;
}

export type ChallengeCategory =
  | 'Cardio'
  | 'Core'
  | 'Strength'
  | 'Hydration'
  | 'Mobility'
  | 'Nutrition';

export type ChallengeAutoTrackSource =
  | 'steps'
  | 'hydration'
  | 'workouts'
  | 'mobility'
  | 'protein';

export interface ChallengeDefinition {
  id: string;
  title: string;
  category: ChallengeCategory;
  summary: string;
  dailyTargetLabel: string;
  durationDays: number;
  targetCount: number;
  unitLabel: string;
  autoTrackSource?: ChallengeAutoTrackSource;
}

export interface UserChallengeProgress {
  id: string;
  userId: string;
  challengeId: string;
  joinedDateKey: string; // YYYY-MM-DD
  completedDateKeys: string[]; // unique YYYY-MM-DD dates checked in
  status: 'active' | 'completed';
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GameSession {
  id: string;
  userId: string;
  dateKey: string; // YYYY-MM-DD
  score: number;
  distanceMeters: number;
  orbsCollected: number;
  maxCombo: number;
  durationSeconds: number;
  createdAtMs: number;
}

export type OutdoorSpotCategory = 'gym' | 'park' | 'trail' | 'track';

export interface SavedOutdoorSpot {
  id: string;
  userId: string;
  placeId: string; // Google Maps place_id (ToS-compliant persistent reference)
  customLabel: string;
  category: OutdoorSpotCategory;
  createdAtMs: number;
}
