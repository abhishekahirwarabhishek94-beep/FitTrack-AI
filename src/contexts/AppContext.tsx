import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase';
import {
  createEmptySnapshot,
  loadLocalCache,
  LocalStoreSnapshot,
  saveLocalCache,
} from '../services/localCache';
import {
  createDefaultProfile,
  deleteChallengeProgressFromCloud,
  deleteCoachMessageFromCloud,
  deleteGameSessionFromCloud,
  deleteHydrationFromCloud,
  deleteMealFromCloud,
  deleteOutdoorSpotFromCloud,
  deleteRoutineFromCloud,
  deleteWorkoutFromCloud,
  fetchAllUserCollections,
  fetchUserProfile,
  saveChallengeProgressToCloud,
  saveCoachMessageToCloud,
  saveGameSessionToCloud,
  saveHydrationToCloud,
  saveMealToCloud,
  saveOutdoorSpotToCloud,
  saveRoutineToCloud,
  saveWorkoutToCloud,
  upsertCoachDailyUsageToCloud,
  upsertDailyHabitsToCloud,
  upsertUserProfile,
} from '../services/repository';
import { MacroCalculatorInput } from '../utils/macroCalculator';
import {
  CoachMessage,
  DailyHabits,
  GameSession,
  HealthSyncStatus,
  HydrationEntry,
  MealEntry,
  NavTab,
  OutdoorSpotCategory,
  ReminderItem,
  SavedOutdoorSpot,
  SubscriptionPlanId,
  UserChallengeProgress,
  UserProfile,
  VerifiedSubscriptionStatus,
  WorkoutRoutine,
  WorkoutSession,
} from '../types/fittrack';
import { getChallengeById } from '../data/challenges';
import { generateDemoDataset } from '../data/demoData';
import { toggleDateInChallenge } from '../utils/challengeMath';
import { formatDateKey } from '../utils/workoutMath';
import { hasFeatureAccess, isSubscriptionCurrentlyActive, FeatureKey } from '../utils/subscriptionLogic';

const THEME_KEY = 'fittrack_ai_theme';
const LOCAL_MODE_KEY = 'fittrack_ai_local_mode';
const LOCAL_ACCOUNT_ID = 'local_device_athlete';
export const DAILY_AI_COACH_LIMIT = 20;
const UNDO_TOAST_DURATION_MS = 5000;

export interface UndoToastItem {
  id: string;
  message: string;
  durationMs: number;
  onUndo: () => Promise<void>;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function describeHabitPatch(patch: Partial<DailyHabits>): string {
  if (typeof patch.sleepTarget === 'boolean') {
    return patch.sleepTarget ? 'Checked off 7–8h sleep habit' : 'Unchecked 7–8h sleep habit';
  }
  if (typeof patch.mobilityDone === 'boolean') {
    return patch.mobilityDone ? 'Checked off 10 min mobility habit' : 'Unchecked 10 min mobility habit';
  }
  if (typeof patch.proteinTarget === 'boolean') {
    return patch.proteinTarget ? 'Checked off daily protein habit' : 'Unchecked daily protein habit';
  }
  if (typeof patch.stepsTarget === 'boolean') {
    return patch.stepsTarget ? 'Checked off daily movement goal' : 'Unchecked daily movement goal';
  }
  if (typeof patch.manualSteps === 'number') {
    return `Updated manual steps to ${patch.manualSteps.toLocaleString()}`;
  }
  return 'Updated daily habits';
}

export interface AppContextValue {
  // Navigation & Theme
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  arenaOpen: boolean;
  setArenaOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;

  // Auth & Sync State
  authReady: boolean;
  firebaseUser: User | null;
  isLocalPreviewMode: boolean;
  isCloudSyncEnabled: boolean;
  isOnline: boolean;
  dataLoading: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  enterLocalPreviewMode: (skipOnboarding?: boolean) => void;
  exitLocalPreviewMode: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<{ verificationSent: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;

  // Core Data
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  routines: WorkoutRoutine[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  habitsByDate: Record<string, DailyHabits>;
  coachMessages: CoachMessage[];
  coachMessagesUsedToday: number;
  coachMessagesRemainingToday: number;
  coachDailyLimit: number;
  challenges: UserChallengeProgress[];
  gameSessions: GameSession[];
  savedPlaces: SavedOutdoorSpot[];
  macroInputs?: MacroCalculatorInput;
  reminders: ReminderItem[];
  healthSync: HealthSyncStatus;

  // Data Actions
  updateProfileSettings: (patch: Partial<UserProfile>) => Promise<void>;
  saveMacroInputs: (inputs: MacroCalculatorInput) => void;
  logWorkoutSession: (session: Omit<WorkoutSession, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>) => Promise<WorkoutSession>;
  deleteWorkoutSession: (workoutId: string) => Promise<void>;
  saveWorkoutRoutine: (routine: Omit<WorkoutRoutine, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>) => Promise<WorkoutRoutine>;
  deleteWorkoutRoutine: (routineId: string) => Promise<void>;
  logMealEntry: (meal: Omit<MealEntry, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>) => Promise<MealEntry>;
  updateMealEntry: (meal: MealEntry) => Promise<void>;
  deleteMealEntry: (mealId: string) => Promise<void>;
  logHydrationEntry: (amountMl: number, label: string, dateKey?: string) => Promise<HydrationEntry>;
  deleteHydrationEntry: (entryId: string) => Promise<void>;
  updateDailyHabits: (dateKey: string, patch: Partial<DailyHabits>) => Promise<void>;
  appendCoachMessages: (messages: Omit<CoachMessage, 'id' | 'userId' | 'createdAtMs'>[]) => Promise<void>;
  recordCoachMessageUsage: () => Promise<number>;
  clearCoachHistory: () => Promise<void>;
  joinChallenge: (challengeId: string) => Promise<void>;
  toggleChallengeCheckIn: (challengeId: string, dateKey?: string) => Promise<void>;
  leaveChallenge: (challengeId: string) => Promise<void>;
  logGameSession: (session: Omit<GameSession, 'id' | 'userId' | 'createdAtMs'>) => Promise<GameSession>;
  deleteGameSession: (sessionId: string) => Promise<void>;
  saveOutdoorSpot: (placeId: string, customLabel: string, category: OutdoorSpotCategory) => Promise<SavedOutdoorSpot | null>;
  deleteOutdoorSpot: (spotId: string) => Promise<void>;
  updateReminders: (reminders: ReminderItem[]) => void;
  updateHealthSync: (next: HealthSyncStatus) => void;

  // Sample Demo Data Controls
  hasDemoData: boolean;
  demoRecordCount: number;
  demoActionLoading: boolean;
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;

  // Global Action Undo Toast
  undoToast: UndoToastItem | null;
  dismissUndoToast: () => void;
  triggerUndo: () => Promise<void>;

  // Freemium Subscription (server-verified)
  subscription: VerifiedSubscriptionStatus;
  subscriptionLoading: boolean;
  isProActive: boolean;
  canUseFeature: (feature: FeatureKey) => boolean;
  verifySandboxPurchase: (planId: Exclude<SubscriptionPlanId, 'free'>) => Promise<void>;
  restoreSubscription: () => Promise<boolean>;
  simulateSubscriptionExpiry: () => Promise<void>;
  refreshSubscription: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [arenaOpen, setArenaOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isLocalPreviewMode, setIsLocalPreviewMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (autostart) return true;
    return window.localStorage.getItem(LOCAL_MODE_KEY) === '1';
  });

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [dataLoading, setDataLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [store, setStore] = useState<LocalStoreSnapshot>(() => createEmptySnapshot());

  const [subscription, setSubscription] = useState<VerifiedSubscriptionStatus>({
    active: false,
    planId: 'free',
    expiresAtIso: null,
    verifiedByServer: false,
    verificationSource: 'none',
  });
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [demoActionLoading, setDemoActionLoading] = useState(false);
  const [undoToast, setUndoToast] = useState<UndoToastItem | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const dismissUndoToast = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
  }, []);

  const showUndoToast = useCallback(
    (message: string, onUndo: () => Promise<void>) => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      const id = generateId('undo');
      setUndoToast({ id, message, durationMs: UNDO_TOAST_DURATION_MS, onUndo });
      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null;
        setUndoToast((cur) => (cur?.id === id ? null : cur));
      }, UNDO_TOAST_DURATION_MS);
    },
    []
  );

  const triggerUndo = useCallback(async () => {
    const active = undoToast;
    if (!active) return;
    dismissUndoToast();
    await active.onUndo();
  }, [undoToast, dismissUndoToast]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const activeAccountId = firebaseUser?.uid ?? (isLocalPreviewMode ? LOCAL_ACCOUNT_ID : null);
  const isCloudSyncEnabled = Boolean(firebaseUser && firebaseUser.emailVerified && isOnline);

  // Sync theme to documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Online / offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Startup Firestore connectivity check + Firebase Auth listener
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        if (user) {
          setIsLocalPreviewMode(false);
          window.localStorage.removeItem(LOCAL_MODE_KEY);
        }
        setAuthReady(true);
      },
      () => {
        setAuthReady(true);
      }
    );
    return () => unsub();
  }, []);

  // Persist local cache whenever store updates for an active scope
  const commitStore = useCallback(
    (updater: (prev: LocalStoreSnapshot) => LocalStoreSnapshot) => {
      setStore((prev) => {
        const next = updater(prev);
        if (activeAccountId) {
          saveLocalCache(activeAccountId, next);
        }
        return next;
      });
    },
    [activeAccountId]
  );

  // Load local cache + cloud data whenever activeAccountId changes
  useEffect(() => {
    if (!authReady) return;
    if (!activeAccountId) {
      setStore(createEmptySnapshot());
      return;
    }

    const cached = loadLocalCache(activeAccountId);

    // Ensure a valid local profile exists when entering local preview or autostart
    if (!firebaseUser && isLocalPreviewMode) {
      const profile =
        cached.profile ??
        {
          ...createDefaultProfile(LOCAL_ACCOUNT_ID, 'Athlete'),
          onboardingCompleted: autostart ? true : false,
        };
      if (autostart && !profile.onboardingCompleted) {
        profile.onboardingCompleted = true;
      }
      const next = { ...cached, profile };
      saveLocalCache(LOCAL_ACCOUNT_ID, next);
      setStore(next);
      return;
    }

    // Authenticated Firebase user: hydrate from cache immediately, then sync from Firestore
    setStore(cached);
    if (!firebaseUser) return;

    if (!firebaseUser.emailVerified) {
      const fallbackProfile =
        cached.profile ??
        createDefaultProfile(firebaseUser.uid, firebaseUser.displayName || 'Athlete');
      setStore({ ...cached, profile: fallbackProfile });
      return;
    }

    let cancelled = false;
    setDataLoading(true);
    setSyncError(null);

    (async () => {
      try {
        let profile = await fetchUserProfile(firebaseUser.uid);
        if (!profile) {
          profile = createDefaultProfile(
            firebaseUser.uid,
            firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Athlete'
          );
          await upsertUserProfile(profile);
        }
        const collections = await fetchAllUserCollections(firebaseUser.uid);
        if (cancelled) return;
        const mergedCoachUsage: Record<string, number> = { ...(cached.coachDailyUsage ?? {}) };
        for (const [k, v] of Object.entries(collections.coachDailyUsage)) {
          mergedCoachUsage[k] = Math.max(mergedCoachUsage[k] ?? 0, v);
        }

        const merged: LocalStoreSnapshot = {
          ...cached,
          profile,
          workouts: collections.workouts,
          routines: collections.routines,
          meals: collections.meals,
          hydration: collections.hydration,
          habitsByDate: collections.habitsByDate,
          coachMessages: collections.coachMessages,
          coachDailyUsage: mergedCoachUsage,
          challenges: collections.challenges,
          gameSessions: collections.gameSessions,
          savedPlaces: collections.savedPlaces,
          pendingSyncCount: 0,
        };
        saveLocalCache(firebaseUser.uid, merged);
        setStore(merged);
      } catch (err) {
        if (!cancelled) {
          setSyncError(
            err instanceof Error
              ? 'Cloud sync paused — showing locally cached data.'
              : 'Unable to sync with Firestore right now.'
          );
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, activeAccountId, firebaseUser, isLocalPreviewMode, autostart]);

  // Verify subscription strictly from backend server
  const refreshSubscription = useCallback(async () => {
    if (!activeAccountId) return;
    setSubscriptionLoading(true);
    try {
      const cached = loadLocalCache(activeAccountId);
      const headers: Record<string, string> = {};
      if (cached.entitlementToken) {
        headers.Authorization = `Bearer ${cached.entitlementToken}`;
      }
      const res = await fetch(
        `/api/subscription/status?accountId=${encodeURIComponent(activeAccountId)}`,
        { headers }
      );
      if (!res.ok) throw new Error('Unable to verify subscription status.');
      const data = (await res.json()) as VerifiedSubscriptionStatus;
      setSubscription(data);
    } catch {
      setSubscription({
        active: false,
        planId: 'free',
        expiresAtIso: null,
        verifiedByServer: false,
        verificationSource: 'none',
      });
    } finally {
      setSubscriptionLoading(false);
    }
  }, [activeAccountId]);

  useEffect(() => {
    if (activeAccountId) {
      void refreshSubscription();
    }
  }, [activeAccountId, refreshSubscription]);

  const verifySandboxPurchase = useCallback(
    async (planId: Exclude<SubscriptionPlanId, 'free'>) => {
      if (!activeAccountId) return;
      setSubscriptionLoading(true);
      try {
        const res = await fetch('/api/subscription/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountId: activeAccountId,
            planId,
            sandboxReceipt: `sandbox_play_${planId}_${Date.now()}`,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Purchase verification failed.');
        setSubscription(data as VerifiedSubscriptionStatus);
        if (data.entitlementToken) {
          commitStore((prev) => ({ ...prev, entitlementToken: data.entitlementToken }));
        }
      } finally {
        setSubscriptionLoading(false);
      }
    },
    [activeAccountId, commitStore]
  );

  const restoreSubscription = useCallback(async (): Promise<boolean> => {
    if (!activeAccountId) return false;
    setSubscriptionLoading(true);
    try {
      const res = await fetch('/api/subscription/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          entitlementToken: store.entitlementToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed.');
      setSubscription(data as VerifiedSubscriptionStatus);
      return Boolean(data.restored);
    } finally {
      setSubscriptionLoading(false);
    }
  }, [activeAccountId, store.entitlementToken]);

  const simulateSubscriptionExpiry = useCallback(async () => {
    if (!activeAccountId) return;
    setSubscriptionLoading(true);
    try {
      const res = await fetch('/api/subscription/expire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: activeAccountId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Expiry check failed.');
      setSubscription(data as VerifiedSubscriptionStatus);
      commitStore((prev) => ({ ...prev, entitlementToken: undefined }));
    } finally {
      setSubscriptionLoading(false);
    }
  }, [activeAccountId, commitStore]);

  // Auth methods
  const enterLocalPreviewMode = useCallback((skipOnboarding = false) => {
    window.localStorage.setItem(LOCAL_MODE_KEY, '1');
    const cached = loadLocalCache(LOCAL_ACCOUNT_ID);
    const profile =
      cached.profile ??
      {
        ...createDefaultProfile(LOCAL_ACCOUNT_ID, 'Athlete'),
        onboardingCompleted: skipOnboarding,
      };
    if (skipOnboarding) {
      profile.onboardingCompleted = true;
    }
    const next = { ...cached, profile };
    saveLocalCache(LOCAL_ACCOUNT_ID, next);
    setStore(next);
    setIsLocalPreviewMode(true);
  }, []);

  const exitLocalPreviewMode = useCallback(() => {
    window.localStorage.removeItem(LOCAL_MODE_KEY);
    setIsLocalPreviewMode(false);
    setActiveTab('home');
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<{ verificationSent: boolean }> => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
      }
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
      return { verificationSent };
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOutUser = useCallback(async () => {
    window.localStorage.removeItem(LOCAL_MODE_KEY);
    setIsLocalPreviewMode(false);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Clear local session state even if remote sign-out fails
      }
    }
    setSettingsOpen(false);
    setActiveTab('home');
  }, []);

  // Data mutations (local cache immediately + Firestore cloud sync when verified & online)
  const updateProfileSettings = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!activeAccountId) return;
      const base =
        store.profile ?? createDefaultProfile(activeAccountId, firebaseUser?.displayName || 'Athlete');
      const nextProfile: UserProfile = {
        ...base,
        ...patch,
        uid: activeAccountId,
        updatedAtMs: Date.now(),
      };
      commitStore((prev) => ({ ...prev, profile: nextProfile }));
      if (isCloudSyncEnabled) {
        try {
          await upsertUserProfile(nextProfile);
        } catch {
          setSyncError('Profile saved locally; cloud sync will retry when available.');
        }
      }
    },
    [activeAccountId, store.profile, firebaseUser, commitStore, isCloudSyncEnabled]
  );

  const saveMacroInputs = useCallback(
    (inputs: MacroCalculatorInput) => {
      commitStore((prev) => ({ ...prev, macroInputs: inputs }));
    },
    [commitStore]
  );

  const logWorkoutSession = useCallback(
    async (
      input: Omit<WorkoutSession, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>
    ): Promise<WorkoutSession> => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const now = Date.now();
      const session: WorkoutSession = {
        ...input,
        id: generateId('wrk'),
        userId: uid,
        createdAtMs: now,
        updatedAtMs: now,
      };
      commitStore((prev) => ({
        ...prev,
        workouts: [session, ...prev.workouts],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveWorkoutToCloud(session);
        } catch {
          setSyncError('Workout cached locally; Firestore write failed.');
        }
      }
      return session;
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const deleteWorkoutSession = useCallback(
    async (workoutId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const target = store.workouts.find((w) => w.id === workoutId);
      commitStore((prev) => ({
        ...prev,
        workouts: prev.workouts.filter((w) => w.id !== workoutId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteWorkoutFromCloud(uid, workoutId);
        } catch {
          setSyncError('Removed locally; Firestore delete could not complete.');
        }
      }
      if (target) {
        showUndoToast(`Deleted workout "${target.title}"`, async () => {
          commitStore((prev) => ({
            ...prev,
            workouts: [target, ...prev.workouts.filter((w) => w.id !== target.id)].sort(
              (a, b) => b.createdAtMs - a.createdAtMs
            ),
          }));
          if (isCloudSyncEnabled) {
            try {
              await saveWorkoutToCloud(target);
            } catch {
              setSyncError('Restored locally; Firestore sync failed.');
            }
          }
        });
      }
    },
    [activeAccountId, store.workouts, commitStore, isCloudSyncEnabled, showUndoToast]
  );

  const saveWorkoutRoutine = useCallback(
    async (
      input: Omit<WorkoutRoutine, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>
    ): Promise<WorkoutRoutine> => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const now = Date.now();
      const routine: WorkoutRoutine = {
        ...input,
        id: generateId('rtn'),
        userId: uid,
        createdAtMs: now,
        updatedAtMs: now,
      };
      commitStore((prev) => ({
        ...prev,
        routines: [routine, ...prev.routines],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveRoutineToCloud(routine);
        } catch {
          setSyncError('Routine saved locally; cloud sync failed.');
        }
      }
      return routine;
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const deleteWorkoutRoutine = useCallback(
    async (routineId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      commitStore((prev) => ({
        ...prev,
        routines: prev.routines.filter((r) => r.id !== routineId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteRoutineFromCloud(uid, routineId);
        } catch {
          setSyncError('Routine removed locally; cloud delete failed.');
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const logMealEntry = useCallback(
    async (
      input: Omit<MealEntry, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>
    ): Promise<MealEntry> => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const now = Date.now();
      const entry: MealEntry = {
        ...input,
        id: generateId('meal'),
        userId: uid,
        createdAtMs: now,
        updatedAtMs: now,
      };
      commitStore((prev) => ({
        ...prev,
        meals: [entry, ...prev.meals],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveMealToCloud(entry, false);
        } catch {
          setSyncError('Meal saved locally; Firestore sync failed.');
        }
      }
      return entry;
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const updateMealEntry = useCallback(
    async (meal: MealEntry) => {
      const updated: MealEntry = { ...meal, updatedAtMs: Date.now() };
      commitStore((prev) => ({
        ...prev,
        meals: prev.meals.map((m) => (m.id === updated.id ? updated : m)),
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveMealToCloud(updated, true);
        } catch {
          setSyncError('Meal update saved locally; Firestore sync failed.');
        }
      }
    },
    [commitStore, isCloudSyncEnabled]
  );

  const deleteMealEntry = useCallback(
    async (mealId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const target = store.meals.find((m) => m.id === mealId);
      commitStore((prev) => ({
        ...prev,
        meals: prev.meals.filter((m) => m.id !== mealId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteMealFromCloud(uid, mealId);
        } catch {
          setSyncError('Meal deleted locally; Firestore delete failed.');
        }
      }
      if (target) {
        showUndoToast(`Deleted meal "${target.name}"`, async () => {
          commitStore((prev) => ({
            ...prev,
            meals: [target, ...prev.meals.filter((m) => m.id !== target.id)].sort(
              (a, b) => b.createdAtMs - a.createdAtMs
            ),
          }));
          if (isCloudSyncEnabled) {
            try {
              await saveMealToCloud(target, false);
            } catch {
              setSyncError('Meal restored locally; Firestore sync failed.');
            }
          }
        });
      }
    },
    [activeAccountId, store.meals, commitStore, isCloudSyncEnabled, showUndoToast]
  );

  const logHydrationEntry = useCallback(
    async (amountMl: number, label: string, dateKey: string = formatDateKey()): Promise<HydrationEntry> => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const entry: HydrationEntry = {
        id: generateId('hyd'),
        userId: uid,
        dateKey,
        amountMl: Math.min(5000, Math.max(1, Math.round(amountMl))),
        label: label.trim().slice(0, 60) || 'Water',
        createdAtMs: Date.now(),
      };
      commitStore((prev) => ({
        ...prev,
        hydration: [entry, ...prev.hydration],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveHydrationToCloud(entry);
        } catch {
          setSyncError('Hydration saved locally; Firestore sync failed.');
        }
      }
      showUndoToast(`Added +${entry.amountMl} ml (${entry.label})`, async () => {
        commitStore((prev) => ({
          ...prev,
          hydration: prev.hydration.filter((h) => h.id !== entry.id),
        }));
        if (isCloudSyncEnabled) {
          try {
            await deleteHydrationFromCloud(uid, entry.id);
          } catch {
            setSyncError('Hydration undo saved locally; Firestore delete failed.');
          }
        }
      });
      return entry;
    },
    [activeAccountId, commitStore, isCloudSyncEnabled, showUndoToast]
  );

  const deleteHydrationEntry = useCallback(
    async (entryId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      commitStore((prev) => ({
        ...prev,
        hydration: prev.hydration.filter((h) => h.id !== entryId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteHydrationFromCloud(uid, entryId);
        } catch {
          setSyncError('Hydration entry removed locally; Firestore sync failed.');
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const updateDailyHabits = useCallback(
    async (dateKey: string, patch: Partial<DailyHabits>) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const existing = store.habitsByDate[dateKey] ?? {
        userId: uid,
        dateKey,
        sleepTarget: false,
        stepsTarget: false,
        mobilityDone: false,
        proteinTarget: false,
        manualSteps: 0,
        updatedAtMs: Date.now(),
      };
      const previousSnapshot: DailyHabits = { ...existing };
      const next: DailyHabits = {
        ...existing,
        ...patch,
        userId: uid,
        dateKey,
        updatedAtMs: Date.now(),
      };
      commitStore((prev) => ({
        ...prev,
        habitsByDate: {
          ...prev.habitsByDate,
          [dateKey]: next,
        },
      }));
      if (isCloudSyncEnabled) {
        try {
          await upsertDailyHabitsToCloud(next);
        } catch {
          setSyncError('Habits saved locally; Firestore sync failed.');
        }
      }
      showUndoToast(describeHabitPatch(patch), async () => {
        const reverted: DailyHabits = { ...previousSnapshot, updatedAtMs: Date.now() };
        commitStore((prev) => ({
          ...prev,
          habitsByDate: {
            ...prev.habitsByDate,
            [dateKey]: reverted,
          },
        }));
        if (isCloudSyncEnabled) {
          try {
            await upsertDailyHabitsToCloud(reverted);
          } catch {
            setSyncError('Habit reverted locally; Firestore sync failed.');
          }
        }
      });
    },
    [activeAccountId, store.habitsByDate, commitStore, isCloudSyncEnabled, showUndoToast]
  );

  const appendCoachMessages = useCallback(
    async (items: Omit<CoachMessage, 'id' | 'userId' | 'createdAtMs'>[]) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const baseTime = Date.now();
      const created: CoachMessage[] = items.map((item, idx) => ({
        ...item,
        id: generateId(`msg${idx}`),
        userId: uid,
        createdAtMs: baseTime + idx,
      }));
      commitStore((prev) => ({
        ...prev,
        coachMessages: [...prev.coachMessages, ...created],
      }));
      if (isCloudSyncEnabled) {
        for (const msg of created) {
          try {
            await saveCoachMessageToCloud(msg);
          } catch {
            setSyncError('AI Coach message cached locally; Firestore sync failed.');
          }
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const todayKeyForUsage = formatDateKey();
  const coachMessagesUsedToday = useMemo(() => {
    const trackedCount = store.coachDailyUsage?.[todayKeyForUsage] ?? 0;
    const msgCountToday = store.coachMessages.filter(
      (m) => m.role === 'user' && formatDateKey(new Date(m.createdAtMs)) === todayKeyForUsage
    ).length;
    return Math.max(trackedCount, msgCountToday);
  }, [store.coachDailyUsage, store.coachMessages, todayKeyForUsage]);

  const coachMessagesRemainingToday = Math.max(0, DAILY_AI_COACH_LIMIT - coachMessagesUsedToday);

  const recordCoachMessageUsage = useCallback(async (): Promise<number> => {
    const dateKey = formatDateKey();
    const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
    const nextCount = Math.min(100, coachMessagesUsedToday + 1);
    commitStore((prev) => ({
      ...prev,
      coachDailyUsage: {
        ...(prev.coachDailyUsage ?? {}),
        [dateKey]: nextCount,
      },
    }));
    if (isCloudSyncEnabled) {
      try {
        await upsertCoachDailyUsageToCloud(uid, dateKey, nextCount);
      } catch {
        // Local count still enforces daily guardrail
      }
    }
    return nextCount;
  }, [activeAccountId, coachMessagesUsedToday, commitStore, isCloudSyncEnabled]);

  const clearCoachHistory = useCallback(async () => {
    const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
    const toDelete = store.coachMessages;
    commitStore((prev) => ({ ...prev, coachMessages: [] }));
    if (isCloudSyncEnabled) {
      for (const msg of toDelete) {
        try {
          await deleteCoachMessageFromCloud(uid, msg.id);
        } catch {
          // best effort cleanup
        }
      }
    }
  }, [activeAccountId, store.coachMessages, commitStore, isCloudSyncEnabled]);

  const joinChallenge = useCallback(
    async (challengeId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      if (store.challenges.some((c) => c.challengeId === challengeId)) return;
      const now = Date.now();
      const entry: UserChallengeProgress = {
        id: challengeId,
        userId: uid,
        challengeId,
        joinedDateKey: formatDateKey(),
        completedDateKeys: [],
        status: 'active',
        createdAtMs: now,
        updatedAtMs: now,
      };
      commitStore((prev) => ({
        ...prev,
        challenges: [entry, ...prev.challenges],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveChallengeProgressToCloud(entry, false);
        } catch {
          setSyncError('Challenge joined locally; Firestore sync failed.');
        }
      }
    },
    [activeAccountId, store.challenges, commitStore, isCloudSyncEnabled]
  );

  const toggleChallengeCheckIn = useCallback(
    async (challengeId: string, dateKey: string = formatDateKey()) => {
      const existing = store.challenges.find((c) => c.challengeId === challengeId);
      if (!existing) return;
      const def = getChallengeById(challengeId);
      const updated = toggleDateInChallenge(existing, dateKey, def?.targetCount ?? 14);
      commitStore((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) => (c.challengeId === challengeId ? updated : c)),
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveChallengeProgressToCloud(updated, true);
        } catch {
          setSyncError('Challenge progress saved locally; Firestore sync failed.');
        }
      }
    },
    [store.challenges, commitStore, isCloudSyncEnabled]
  );

  const leaveChallenge = useCallback(
    async (challengeId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      commitStore((prev) => ({
        ...prev,
        challenges: prev.challenges.filter((c) => c.challengeId !== challengeId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteChallengeProgressFromCloud(uid, challengeId);
        } catch {
          setSyncError('Left challenge locally; Firestore delete failed.');
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const logGameSession = useCallback(
    async (input: Omit<GameSession, 'id' | 'userId' | 'createdAtMs'>): Promise<GameSession> => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const session: GameSession = {
        ...input,
        id: generateId('gms'),
        userId: uid,
        score: Math.min(10000000, Math.max(0, Math.round(input.score))),
        distanceMeters: Math.min(500000, Math.max(0, Math.round(input.distanceMeters))),
        orbsCollected: Math.min(50000, Math.max(0, Math.round(input.orbsCollected))),
        maxCombo: Math.min(10000, Math.max(0, Math.round(input.maxCombo))),
        durationSeconds: Math.min(86400, Math.max(0, Math.round(input.durationSeconds))),
        createdAtMs: Date.now(),
      };
      commitStore((prev) => ({
        ...prev,
        gameSessions: [session, ...prev.gameSessions]
          .sort((a, b) => b.score - a.score || b.createdAtMs - a.createdAtMs)
          .slice(0, 50),
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveGameSessionToCloud(session);
        } catch {
          setSyncError('3D Arena score saved locally; Firestore sync failed.');
        }
      }
      return session;
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const deleteGameSession = useCallback(
    async (sessionId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      commitStore((prev) => ({
        ...prev,
        gameSessions: prev.gameSessions.filter((s) => s.id !== sessionId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteGameSessionFromCloud(uid, sessionId);
        } catch {
          setSyncError('Score removed locally; Firestore delete failed.');
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const saveOutdoorSpot = useCallback(
    async (
      placeId: string,
      customLabel: string,
      category: OutdoorSpotCategory
    ): Promise<SavedOutdoorSpot | null> => {
      const cleanPlaceId = placeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 256);
      if (!cleanPlaceId) return null;
      const existing = store.savedPlaces.find((p) => p.placeId === cleanPlaceId);
      if (existing) return existing;

      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      const spot: SavedOutdoorSpot = {
        id: generateId('spot'),
        userId: uid,
        placeId: cleanPlaceId,
        customLabel: customLabel.trim().slice(0, 80) || 'Saved Spot',
        category,
        createdAtMs: Date.now(),
      };
      commitStore((prev) => ({
        ...prev,
        savedPlaces: [spot, ...prev.savedPlaces],
      }));
      if (isCloudSyncEnabled) {
        try {
          await saveOutdoorSpotToCloud(spot);
        } catch {
          setSyncError('Spot bookmarked locally; Firestore sync failed.');
        }
      }
      return spot;
    },
    [activeAccountId, store.savedPlaces, commitStore, isCloudSyncEnabled]
  );

  const deleteOutdoorSpot = useCallback(
    async (spotId: string) => {
      const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
      commitStore((prev) => ({
        ...prev,
        savedPlaces: prev.savedPlaces.filter((p) => p.id !== spotId),
      }));
      if (isCloudSyncEnabled) {
        try {
          await deleteOutdoorSpotFromCloud(uid, spotId);
        } catch {
          setSyncError('Spot removed locally; Firestore delete failed.');
        }
      }
    },
    [activeAccountId, commitStore, isCloudSyncEnabled]
  );

  const updateReminders = useCallback(
    (reminders: ReminderItem[]) => {
      commitStore((prev) => ({ ...prev, reminders }));
    },
    [commitStore]
  );

  const updateHealthSync = useCallback(
    (healthSync: HealthSyncStatus) => {
      commitStore((prev) => ({ ...prev, healthSync }));
    },
    [commitStore]
  );

  const demoRecordCount = useMemo(
    () =>
      store.workouts.filter((w) => w.isDemo).length +
      store.meals.filter((m) => m.isDemo).length +
      store.hydration.filter((h) => h.isDemo).length +
      store.challenges.filter((c) => c.isDemo).length,
    [store.workouts, store.meals, store.hydration, store.challenges]
  );
  const hasDemoData = demoRecordCount > 0;

  const loadDemoData = useCallback(async () => {
    const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
    const unit = store.profile?.weightUnit ?? 'kg';
    setDemoActionLoading(true);
    try {
      const demo = generateDemoDataset(uid, unit);
      // Avoid overwriting any real (non-demo) challenge enrollment with the same challengeId
      const realChallengeIds = new Set(
        store.challenges.filter((c) => !c.isDemo).map((c) => c.challengeId)
      );
      const demoChallengesToAdd = demo.challenges.filter(
        (c) => !realChallengeIds.has(c.challengeId)
      );

      commitStore((prev) => {
        const realWorkouts = prev.workouts.filter((w) => !w.isDemo);
        const realMeals = prev.meals.filter((m) => !m.isDemo);
        const realHydration = prev.hydration.filter((h) => !h.isDemo);
        const realChallenges = prev.challenges.filter((c) => !c.isDemo);

        return {
          ...prev,
          workouts: [...demo.workouts, ...realWorkouts].sort(
            (a, b) => b.createdAtMs - a.createdAtMs
          ),
          meals: [...demo.meals, ...realMeals].sort((a, b) => b.createdAtMs - a.createdAtMs),
          hydration: [...demo.hydration, ...realHydration].sort(
            (a, b) => b.createdAtMs - a.createdAtMs
          ),
          challenges: [...demoChallengesToAdd, ...realChallenges].sort(
            (a, b) => b.updatedAtMs - a.updatedAtMs
          ),
        };
      });

      if (isCloudSyncEnabled) {
        try {
          await Promise.all([
            ...demo.workouts.map((w) => saveWorkoutToCloud(w)),
            ...demo.meals.map((m) => saveMealToCloud(m, false)),
            ...demo.hydration.map((h) => saveHydrationToCloud(h)),
            ...demoChallengesToAdd.map((c) => saveChallengeProgressToCloud(c, false)),
          ]);
        } catch {
          setSyncError('Sample demo data loaded locally; some cloud sync writes were skipped.');
        }
      }
    } finally {
      setDemoActionLoading(false);
    }
  }, [activeAccountId, store.profile?.weightUnit, store.challenges, commitStore, isCloudSyncEnabled]);

  const clearDemoData = useCallback(async () => {
    const uid = activeAccountId ?? LOCAL_ACCOUNT_ID;
    setDemoActionLoading(true);
    try {
      const demoWorkoutIds = store.workouts.filter((w) => w.isDemo).map((w) => w.id);
      const demoMealIds = store.meals.filter((m) => m.isDemo).map((m) => m.id);
      const demoHydrationIds = store.hydration.filter((h) => h.isDemo).map((h) => h.id);
      const demoChallengeIds = store.challenges.filter((c) => c.isDemo).map((c) => c.challengeId);

      commitStore((prev) => ({
        ...prev,
        workouts: prev.workouts.filter((w) => !w.isDemo),
        meals: prev.meals.filter((m) => !m.isDemo),
        hydration: prev.hydration.filter((h) => !h.isDemo),
        challenges: prev.challenges.filter((c) => !c.isDemo),
      }));

      if (isCloudSyncEnabled) {
        try {
          await Promise.all([
            ...demoWorkoutIds.map((id) => deleteWorkoutFromCloud(uid, id)),
            ...demoMealIds.map((id) => deleteMealFromCloud(uid, id)),
            ...demoHydrationIds.map((id) => deleteHydrationFromCloud(uid, id)),
            ...demoChallengeIds.map((id) => deleteChallengeProgressFromCloud(uid, id)),
          ]);
        } catch {
          setSyncError('Sample demo data cleared locally; some cloud deletes could not complete.');
        }
      }
    } finally {
      setDemoActionLoading(false);
    }
  }, [
    activeAccountId,
    store.workouts,
    store.meals,
    store.hydration,
    store.challenges,
    commitStore,
    isCloudSyncEnabled,
  ]);

  const isProActive = useMemo(() => isSubscriptionCurrentlyActive(subscription), [subscription]);

  const canUseFeature = useCallback(
    (feature: FeatureKey) => hasFeatureAccess(feature, subscription),
    [subscription]
  );

  const value: AppContextValue = {
    activeTab,
    setActiveTab,
    arenaOpen,
    setArenaOpen,
    settingsOpen,
    setSettingsOpen,
    theme,
    toggleTheme,
    authReady,
    firebaseUser,
    isLocalPreviewMode,
    isCloudSyncEnabled,
    isOnline,
    dataLoading,
    syncError,
    clearSyncError: () => setSyncError(null),
    enterLocalPreviewMode,
    exitLocalPreviewMode,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    signOutUser,
    profile: store.profile,
    workouts: store.workouts,
    routines: store.routines,
    meals: store.meals,
    hydration: store.hydration,
    habitsByDate: store.habitsByDate,
    coachMessages: store.coachMessages,
    coachMessagesUsedToday,
    coachMessagesRemainingToday,
    coachDailyLimit: DAILY_AI_COACH_LIMIT,
    challenges: store.challenges,
    gameSessions: store.gameSessions,
    savedPlaces: store.savedPlaces,
    macroInputs: store.macroInputs,
    reminders: store.reminders,
    healthSync: store.healthSync,
    updateProfileSettings,
    saveMacroInputs,
    logWorkoutSession,
    deleteWorkoutSession,
    saveWorkoutRoutine,
    deleteWorkoutRoutine,
    logMealEntry,
    updateMealEntry,
    deleteMealEntry,
    logHydrationEntry,
    deleteHydrationEntry,
    updateDailyHabits,
    appendCoachMessages,
    recordCoachMessageUsage,
    clearCoachHistory,
    joinChallenge,
    toggleChallengeCheckIn,
    leaveChallenge,
    logGameSession,
    deleteGameSession,
    saveOutdoorSpot,
    deleteOutdoorSpot,
    updateReminders,
    updateHealthSync,
    hasDemoData,
    demoRecordCount,
    demoActionLoading,
    loadDemoData,
    clearDemoData,
    undoToast,
    dismissUndoToast,
    triggerUndo,
    subscription,
    subscriptionLoading,
    isProActive,
    canUseFeature,
    verifySandboxPurchase,
    restoreSubscription,
    simulateSubscriptionExpiry,
    refreshSubscription,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
