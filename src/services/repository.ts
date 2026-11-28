import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CoachMessage,
  DailyHabits,
  GameSession,
  HydrationEntry,
  MealEntry,
  OutdoorSpotCategory,
  SavedOutdoorSpot,
  UserChallengeProgress,
  UserProfile,
  WorkoutRoutine,
  WorkoutSession,
} from '../types/fittrack';

function tsToMs(val: unknown, fallback: number = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return fallback;
}

export function createDefaultProfile(uid: string, displayName: string): UserProfile {
  const now = Date.now();
  return {
    uid,
    displayName: displayName.trim().slice(0, 80) || 'Athlete',
    experienceLevel: 'beginner',
    equipment: ['full_gym'],
    workoutDaysPerWeek: 4,
    preferredSplit: 'Upper / Lower',
    calorieGoal: 2200,
    proteinGoalG: 150,
    carbsGoalG: 230,
    fatGoalG: 70,
    hydrationGoalMl: 2500,
    weightUnit: 'kg',
    onboardingCompleted: false,
    aiContextConsent: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    remindersEnabled: true,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid ?? uid),
      displayName: String(d.displayName ?? 'Athlete'),
      experienceLevel: d.experienceLevel ?? 'beginner',
      equipment: Array.isArray(d.equipment) ? d.equipment : ['full_gym'],
      workoutDaysPerWeek: Number(d.workoutDaysPerWeek ?? 4),
      preferredSplit: String(d.preferredSplit ?? 'Upper / Lower'),
      calorieGoal: Number(d.calorieGoal ?? 2200),
      proteinGoalG: Number(d.proteinGoalG ?? 150),
      carbsGoalG: Number(d.carbsGoalG ?? 230),
      fatGoalG: Number(d.fatGoalG ?? 70),
      hydrationGoalMl: Number(d.hydrationGoalMl ?? 2500),
      weightUnit: d.weightUnit === 'lb' ? 'lb' : 'kg',
      onboardingCompleted: Boolean(d.onboardingCompleted),
      aiContextConsent: Boolean(d.aiContextConsent),
      quietHoursStart: String(d.quietHoursStart ?? '22:00'),
      quietHoursEnd: String(d.quietHoursEnd ?? '07:00'),
      remindersEnabled: Boolean(d.remindersEnabled ?? true),
      createdAtMs: tsToMs(d.createdAt),
      updatedAtMs: tsToMs(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function upsertUserProfile(profile: UserProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  const ref = doc(db, 'users', profile.uid);

  const sanitizedEquipment = profile.equipment.slice(0, 8);
  const baseFields = {
    displayName: profile.displayName.trim().slice(0, 80) || 'Athlete',
    experienceLevel: profile.experienceLevel,
    equipment: sanitizedEquipment,
    workoutDaysPerWeek: Math.min(7, Math.max(1, Math.round(profile.workoutDaysPerWeek))),
    preferredSplit: profile.preferredSplit.trim().slice(0, 60) || 'Upper / Lower',
    calorieGoal: Math.min(10000, Math.max(1000, Math.round(profile.calorieGoal))),
    proteinGoalG: Math.min(500, Math.max(20, Math.round(profile.proteinGoalG))),
    carbsGoalG: Math.min(1000, Math.max(20, Math.round(profile.carbsGoalG))),
    fatGoalG: Math.min(300, Math.max(10, Math.round(profile.fatGoalG))),
    hydrationGoalMl: Math.min(10000, Math.max(500, Math.round(profile.hydrationGoalMl))),
    weightUnit: profile.weightUnit,
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    aiContextConsent: Boolean(profile.aiContextConsent),
    quietHoursStart: profile.quietHoursStart,
    quietHoursEnd: profile.quietHoursEnd,
    remindersEnabled: Boolean(profile.remindersEnabled),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: profile.uid,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, baseFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAllUserCollections(uid: string): Promise<{
  workouts: WorkoutSession[];
  routines: WorkoutRoutine[];
  meals: MealEntry[];
  hydration: HydrationEntry[];
  habitsByDate: Record<string, DailyHabits>;
  coachMessages: CoachMessage[];
  coachDailyUsage: Record<string, number>;
  challenges: UserChallengeProgress[];
  gameSessions: GameSession[];
  savedPlaces: SavedOutdoorSpot[];
}> {
  const loadOwnerList = async (subcollection: string) => {
    const path = `users/${uid}/${subcollection}`;
    try {
      const q = query(collection(db, 'users', uid, subcollection), where('userId', '==', uid));
      return await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [
    workoutsSnap,
    routinesSnap,
    mealsSnap,
    hydrationSnap,
    habitsSnap,
    coachSnap,
    coachUsageSnap,
    challengesSnap,
    gameSessionsSnap,
    savedPlacesSnap,
  ] = await Promise.all([
    loadOwnerList('workouts'),
    loadOwnerList('routines'),
    loadOwnerList('meals'),
    loadOwnerList('hydration'),
    loadOwnerList('habits'),
    loadOwnerList('coachMessages'),
    loadOwnerList('coachUsage'),
    loadOwnerList('challenges'),
    loadOwnerList('gameSessions'),
    loadOwnerList('savedPlaces'),
  ]);

  const workouts: WorkoutSession[] = workoutsSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        title: String(d.title ?? 'Workout'),
        dateKey: String(d.dateKey ?? ''),
        durationSeconds: Number(d.durationSeconds ?? 0),
        totalVolume: Number(d.totalVolume ?? 0),
        completedSets: Number(d.completedSets ?? 0),
        exercises: Array.isArray(d.exercises) ? d.exercises : [],
        notes: String(d.notes ?? ''),
        ...(d.isDemo === true ? { isDemo: true } : {}),
        createdAtMs: tsToMs(d.createdAt),
        updatedAtMs: tsToMs(d.updatedAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const routines: WorkoutRoutine[] = routinesSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        name: String(d.name ?? 'Custom Routine'),
        description: String(d.description ?? ''),
        exerciseIds: Array.isArray(d.exerciseIds) ? d.exerciseIds : [],
        defaultSets: Number(d.defaultSets ?? 3),
        defaultReps: Number(d.defaultReps ?? 10),
        createdAtMs: tsToMs(d.createdAt),
        updatedAtMs: tsToMs(d.updatedAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const meals: MealEntry[] = mealsSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        dateKey: String(d.dateKey ?? ''),
        category: d.category ?? 'lunch',
        name: String(d.name ?? 'Food'),
        servingLabel: String(d.servingLabel ?? '1 serving'),
        servings: Number(d.servings ?? 1),
        calories: Number(d.calories ?? 0),
        proteinG: Number(d.proteinG ?? 0),
        carbsG: Number(d.carbsG ?? 0),
        fatG: Number(d.fatG ?? 0),
        isEstimated: Boolean(d.isEstimated),
        sourceNote: String(d.sourceNote ?? ''),
        ...(d.isDemo === true ? { isDemo: true } : {}),
        createdAtMs: tsToMs(d.createdAt),
        updatedAtMs: tsToMs(d.updatedAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const hydration: HydrationEntry[] = hydrationSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        dateKey: String(d.dateKey ?? ''),
        amountMl: Number(d.amountMl ?? 0),
        label: String(d.label ?? 'Water'),
        ...(d.isDemo === true ? { isDemo: true } : {}),
        createdAtMs: tsToMs(d.createdAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const habitsByDate: Record<string, DailyHabits> = {};
  for (const docSnap of habitsSnap.docs) {
    const d = docSnap.data();
    const key = String(d.dateKey ?? docSnap.id);
    habitsByDate[key] = {
      userId: String(d.userId ?? uid),
      dateKey: key,
      sleepTarget: Boolean(d.sleepTarget),
      stepsTarget: Boolean(d.stepsTarget),
      mobilityDone: Boolean(d.mobilityDone),
      proteinTarget: Boolean(d.proteinTarget),
      manualSteps: Number(d.manualSteps ?? 0),
      updatedAtMs: tsToMs(d.updatedAt),
    };
  }

  const coachMessages: CoachMessage[] = coachSnap.docs
    .map((docSnap): CoachMessage => {
      const d = docSnap.data();
      const role: 'user' | 'assistant' = d.role === 'assistant' ? 'assistant' : 'user';
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        role,
        content: String(d.content ?? ''),
        topic: String(d.topic ?? 'General'),
        usedTrackedContext: Boolean(d.usedTrackedContext),
        createdAtMs: tsToMs(d.createdAt),
      };
    })
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  const challenges: UserChallengeProgress[] = challengesSnap.docs
    .map((docSnap): UserChallengeProgress => {
      const d = docSnap.data();
      const status: 'active' | 'completed' = d.status === 'completed' ? 'completed' : 'active';
      const dates = Array.isArray(d.completedDateKeys)
        ? d.completedDateKeys.filter((x): x is string => typeof x === 'string').slice(0, 365)
        : [];
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        challengeId: String(d.challengeId ?? docSnap.id),
        joinedDateKey: String(d.joinedDateKey ?? ''),
        completedDateKeys: dates,
        status,
        ...(d.isDemo === true ? { isDemo: true } : {}),
        createdAtMs: tsToMs(d.createdAt),
        updatedAtMs: tsToMs(d.updatedAt),
      };
    })
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const gameSessions: GameSession[] = gameSessionsSnap.docs
    .map((docSnap): GameSession => {
      const d = docSnap.data();
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        dateKey: String(d.dateKey ?? ''),
        score: Number(d.score ?? 0),
        distanceMeters: Number(d.distanceMeters ?? 0),
        orbsCollected: Number(d.orbsCollected ?? 0),
        maxCombo: Number(d.maxCombo ?? 0),
        durationSeconds: Number(d.durationSeconds ?? 0),
        createdAtMs: tsToMs(d.createdAt),
      };
    })
    .sort((a, b) => b.score - a.score || b.createdAtMs - a.createdAtMs);

  const validCats: OutdoorSpotCategory[] = ['gym', 'park', 'trail', 'track'];
  const savedPlaces: SavedOutdoorSpot[] = savedPlacesSnap.docs
    .map((docSnap): SavedOutdoorSpot => {
      const d = docSnap.data();
      const cat = validCats.includes(d.category) ? (d.category as OutdoorSpotCategory) : 'gym';
      return {
        id: String(d.id ?? docSnap.id),
        userId: String(d.userId ?? uid),
        placeId: String(d.placeId ?? ''),
        customLabel: String(d.customLabel ?? 'Saved Spot'),
        category: cat,
        createdAtMs: tsToMs(d.createdAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const coachDailyUsage: Record<string, number> = {};
  for (const docSnap of coachUsageSnap.docs) {
    const d = docSnap.data();
    const key = String(d.dateKey ?? docSnap.id);
    coachDailyUsage[key] = Math.max(0, Math.round(Number(d.count ?? 0)));
  }

  return {
    workouts,
    routines,
    meals,
    hydration,
    habitsByDate,
    coachMessages,
    coachDailyUsage,
    challenges,
    gameSessions,
    savedPlaces,
  };
}

export async function saveWorkoutToCloud(session: WorkoutSession): Promise<void> {
  const path = `users/${session.userId}/workouts/${session.id}`;
  try {
    await setDoc(doc(db, 'users', session.userId, 'workouts', session.id), {
      id: session.id,
      userId: session.userId,
      title: session.title.trim().slice(0, 100) || 'Workout',
      dateKey: session.dateKey,
      durationSeconds: Math.min(86400, Math.max(0, Math.round(session.durationSeconds))),
      totalVolume: Math.max(0, Number(session.totalVolume) || 0),
      completedSets: Math.min(500, Math.max(0, Math.round(session.completedSets))),
      exercises: session.exercises.slice(0, 30),
      notes: session.notes.trim().slice(0, 500),
      ...(session.isDemo ? { isDemo: true } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteWorkoutFromCloud(uid: string, workoutId: string): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveRoutineToCloud(routine: WorkoutRoutine): Promise<void> {
  const path = `users/${routine.userId}/routines/${routine.id}`;
  try {
    await setDoc(doc(db, 'users', routine.userId, 'routines', routine.id), {
      id: routine.id,
      userId: routine.userId,
      name: routine.name.trim().slice(0, 80) || 'Custom Routine',
      description: routine.description.trim().slice(0, 240),
      exerciseIds: routine.exerciseIds.slice(0, 25),
      defaultSets: Math.min(12, Math.max(1, Math.round(routine.defaultSets))),
      defaultReps: Math.min(100, Math.max(1, Math.round(routine.defaultReps))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteRoutineFromCloud(uid: string, routineId: string): Promise<void> {
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routines', routineId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveMealToCloud(meal: MealEntry, isUpdate: boolean): Promise<void> {
  const path = `users/${meal.userId}/meals/${meal.id}`;
  const ref = doc(db, 'users', meal.userId, 'meals', meal.id);
  const mutableFields = {
    category: meal.category,
    name: meal.name.trim().slice(0, 120) || 'Food item',
    servingLabel: meal.servingLabel.trim().slice(0, 60) || '1 serving',
    servings: Math.min(50, Math.max(0.1, Number(meal.servings) || 1)),
    calories: Math.min(10000, Math.max(0, Number(meal.calories) || 0)),
    proteinG: Math.min(500, Math.max(0, Number(meal.proteinG) || 0)),
    carbsG: Math.min(1000, Math.max(0, Number(meal.carbsG) || 0)),
    fatG: Math.min(500, Math.max(0, Number(meal.fatG) || 0)),
    isEstimated: Boolean(meal.isEstimated),
    sourceNote: meal.sourceNote.trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: meal.id,
        userId: meal.userId,
        dateKey: meal.dateKey,
        ...mutableFields,
        ...(meal.isDemo ? { isDemo: true } : {}),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMealFromCloud(uid: string, mealId: string): Promise<void> {
  const path = `users/${uid}/meals/${mealId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meals', mealId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveHydrationToCloud(entry: HydrationEntry): Promise<void> {
  const path = `users/${entry.userId}/hydration/${entry.id}`;
  try {
    await setDoc(doc(db, 'users', entry.userId, 'hydration', entry.id), {
      id: entry.id,
      userId: entry.userId,
      dateKey: entry.dateKey,
      amountMl: Math.min(5000, Math.max(1, Math.round(entry.amountMl))),
      label: entry.label.trim().slice(0, 60) || 'Water',
      ...(entry.isDemo ? { isDemo: true } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteHydrationFromCloud(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/hydration/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'hydration', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertDailyHabitsToCloud(habits: DailyHabits): Promise<void> {
  const path = `users/${habits.userId}/habits/${habits.dateKey}`;
  const ref = doc(db, 'users', habits.userId, 'habits', habits.dateKey);
  const fields = {
    sleepTarget: Boolean(habits.sleepTarget),
    stepsTarget: Boolean(habits.stepsTarget),
    mobilityDone: Boolean(habits.mobilityDone),
    proteinTarget: Boolean(habits.proteinTarget),
    manualSteps: Math.min(200000, Math.max(0, Math.round(habits.manualSteps))),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        userId: habits.userId,
        dateKey: habits.dateKey,
        ...fields,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCoachMessageToCloud(msg: CoachMessage): Promise<void> {
  const path = `users/${msg.userId}/coachMessages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', msg.userId, 'coachMessages', msg.id), {
      id: msg.id,
      userId: msg.userId,
      role: msg.role,
      content: msg.content.trim().slice(0, 8000),
      topic: msg.topic.trim().slice(0, 60) || 'General',
      usedTrackedContext: Boolean(msg.usedTrackedContext),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCoachMessageFromCloud(uid: string, messageId: string): Promise<void> {
  const path = `users/${uid}/coachMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'coachMessages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveChallengeProgressToCloud(
  progress: UserChallengeProgress,
  isUpdate: boolean
): Promise<void> {
  const path = `users/${progress.userId}/challenges/${progress.challengeId}`;
  const ref = doc(db, 'users', progress.userId, 'challenges', progress.challengeId);
  const completedDateKeys = Array.from(new Set(progress.completedDateKeys)).slice(0, 365).sort();
  const status: 'active' | 'completed' = progress.status === 'completed' ? 'completed' : 'active';

  try {
    if (isUpdate) {
      await updateDoc(ref, {
        completedDateKeys,
        status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: progress.challengeId,
        userId: progress.userId,
        challengeId: progress.challengeId,
        joinedDateKey: progress.joinedDateKey,
        completedDateKeys,
        status,
        ...(progress.isDemo ? { isDemo: true } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteChallengeProgressFromCloud(
  uid: string,
  challengeId: string
): Promise<void> {
  const path = `users/${uid}/challenges/${challengeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'challenges', challengeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveGameSessionToCloud(session: GameSession): Promise<void> {
  const path = `users/${session.userId}/gameSessions/${session.id}`;
  try {
    await setDoc(doc(db, 'users', session.userId, 'gameSessions', session.id), {
      id: session.id,
      userId: session.userId,
      dateKey: session.dateKey,
      score: Math.min(10000000, Math.max(0, Math.round(session.score))),
      distanceMeters: Math.min(500000, Math.max(0, Math.round(session.distanceMeters))),
      orbsCollected: Math.min(50000, Math.max(0, Math.round(session.orbsCollected))),
      maxCombo: Math.min(10000, Math.max(0, Math.round(session.maxCombo))),
      durationSeconds: Math.min(86400, Math.max(0, Math.round(session.durationSeconds))),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteGameSessionFromCloud(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/gameSessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'gameSessions', sessionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveOutdoorSpotToCloud(spot: SavedOutdoorSpot): Promise<void> {
  const path = `users/${spot.userId}/savedPlaces/${spot.id}`;
  const sanitizedPlaceId = spot.placeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 256);
  try {
    await setDoc(doc(db, 'users', spot.userId, 'savedPlaces', spot.id), {
      id: spot.id,
      userId: spot.userId,
      placeId: sanitizedPlaceId,
      customLabel: spot.customLabel.trim().slice(0, 80) || 'Saved Spot',
      category: spot.category,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteOutdoorSpotFromCloud(uid: string, spotId: string): Promise<void> {
  const path = `users/${uid}/savedPlaces/${spotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedPlaces', spotId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCoachDailyUsageToCloud(
  uid: string,
  dateKey: string,
  count: number
): Promise<void> {
  const path = `users/${uid}/coachUsage/${dateKey}`;
  const ref = doc(db, 'users', uid, 'coachUsage', dateKey);
  const clampedCount = Math.min(100, Math.max(0, Math.round(count)));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingCount = Math.max(0, Math.round(Number(snap.data()?.count ?? 0)));
      const nextCount = Math.min(100, Math.max(existingCount, clampedCount));
      await updateDoc(ref, {
        count: nextCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        dateKey,
        count: clampedCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
