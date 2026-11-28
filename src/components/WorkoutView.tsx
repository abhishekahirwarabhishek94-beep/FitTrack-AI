import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Dumbbell,
  Info,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  EXERCISE_CATEGORIES,
  EXERCISE_LIBRARY,
  getExerciseById,
} from '../data/exercises';
import {
  ExerciseCategory,
  ExerciseDefinition,
  WorkoutExerciseLog,
  WorkoutRoutine,
  WorkoutSession,
} from '../types/fittrack';
import {
  calculateExerciseVolume,
  calculateWorkoutTotals,
  computePersonalRecords,
  computeWeeklyWorkoutSeries,
  computeWorkoutStreakDays,
  detectNewPersonalRecords,
  formatDateKey,
  formatDurationMMSS,
} from '../utils/workoutMath';
import { ShareCardPayload } from '../utils/shareCard';
import { ShareProgressModal } from './ShareProgressModal';
import {
  Button,
  EmptyState,
  ErrorBanner,
  FieldInput,
  ModalSheet,
  SurfaceCard,
} from './ui/DesignSystem';

type WorkoutSubTab = 'session' | 'library' | 'routines' | 'history';

const REST_PRESET_SECONDS = [45, 60, 90, 120] as const;

interface SplitTemplate {
  id: string;
  splitGroup: 'Push / Pull / Legs' | 'Upper / Lower' | 'Full Body';
  name: string;
  description: string;
  exerciseIds: string[];
  defaultSets: number;
  defaultReps: number;
}

const STARTER_SPLIT_TEMPLATES: SplitTemplate[] = [
  {
    id: 'tpl-ppl-push',
    splitGroup: 'Push / Pull / Legs',
    name: 'Push Day (PPL)',
    description: 'Chest, shoulders, and triceps compound & isolation focus.',
    exerciseIds: [
      'chest-barbell-bench',
      'chest-incline-db-press',
      'shoulders-overhead-press',
      'shoulders-db-lateral-raise',
      'arms-cable-tricep-pushdown',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
  {
    id: 'tpl-ppl-pull',
    splitGroup: 'Push / Pull / Legs',
    name: 'Pull Day (PPL)',
    description: 'Back width, thickness, rear delts, and biceps.',
    exerciseIds: [
      'back-pullups',
      'back-barbell-row',
      'back-lat-pulldown',
      'back-face-pull',
      'arms-db-bicep-curl',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
  {
    id: 'tpl-ppl-legs',
    splitGroup: 'Push / Pull / Legs',
    name: 'Leg Day (PPL)',
    description: 'Quads, hamstrings, glutes, calves, and core brace.',
    exerciseIds: [
      'legs-barbell-squat',
      'legs-romanian-deadlift',
      'legs-bulgarian-split-squat',
      'legs-standing-calf-raise',
      'core-forearm-plank',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
  {
    id: 'tpl-ul-upper',
    splitGroup: 'Upper / Lower',
    name: 'Upper Body A',
    description: 'Balanced horizontal and vertical upper-body pushing & pulling.',
    exerciseIds: [
      'chest-barbell-bench',
      'back-barbell-row',
      'shoulders-seated-db-press',
      'back-lat-pulldown',
      'arms-db-bicep-curl',
      'arms-cable-tricep-pushdown',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
  {
    id: 'tpl-ul-lower',
    splitGroup: 'Upper / Lower',
    name: 'Lower Body A',
    description: 'Squat and hinge foundation with unilateral leg and core work.',
    exerciseIds: [
      'legs-barbell-squat',
      'legs-romanian-deadlift',
      'legs-goblet-squat',
      'legs-standing-calf-raise',
      'core-hanging-knee-raise',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
  {
    id: 'tpl-full-body',
    splitGroup: 'Full Body',
    name: 'Full Body Strength',
    description: 'Efficient 5-movement total-body session for 3 days/week training.',
    exerciseIds: [
      'legs-goblet-squat',
      'chest-incline-db-press',
      'back-single-arm-db-row',
      'shoulders-db-lateral-raise',
      'core-dead-bug',
    ],
    defaultSets: 3,
    defaultReps: 10,
  },
];

function playTimerChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Crisp subtle double-beep when rest completes
    [
      { freq: 740, start: now, dur: 0.16 },
      { freq: 988, start: now + 0.2, dur: 0.28 },
    ].forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Audio playback optional
  }
}

export function WorkoutView() {
  const {
    profile,
    workouts,
    routines,
    logWorkoutSession,
    deleteWorkoutSession,
    saveWorkoutRoutine,
    deleteWorkoutRoutine,
  } = useApp();

  const unit = profile?.weightUnit ?? 'kg';
  const [subTab, setSubTab] = useState<WorkoutSubTab>('session');

  // Exercise Library search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategory | 'All'>('All');
  const [detailExercise, setDetailExercise] = useState<ExerciseDefinition | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Active Workout Session state
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('Strength Session');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionExercises, setSessionExercises] = useState<WorkoutExerciseLog[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [prBanner, setPrBanner] = useState<string[] | null>(null);
  const [savingSession, setSavingSession] = useState(false);

  // Rest Timer state
  const [restPreset, setRestPreset] = useState(90);
  const [restRemaining, setRestRemaining] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const [customRestSec, setCustomRestSec] = useState('75');
  const restEndChimedRef = useRef(false);

  // Custom Routine Builder modal
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [routineDesc, setRoutineDesc] = useState('');
  const [routineDefaultSets, setRoutineDefaultSets] = useState(3);
  const [routineDefaultReps, setRoutineDefaultReps] = useState(10);
  const [routineSelectedIds, setRoutineSelectedIds] = useState<string[]>([]);
  const [routineError, setRoutineError] = useState<string | null>(null);

  // Share Progress modal state
  const [shareWorkout, setShareWorkout] = useState<WorkoutSession | null>(null);
  const [justFinishedWorkout, setJustFinishedWorkout] = useState<WorkoutSession | null>(null);

  // Session elapsed timer
  useEffect(() => {
    if (!sessionActive) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [sessionActive]);

  // Rest countdown timer
  useEffect(() => {
    if (!restRunning) return;
    restEndChimedRef.current = false;
    const id = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          if (!restEndChimedRef.current) {
            restEndChimedRef.current = true;
            playTimerChime();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXERCISE_LIBRARY.filter((ex) => {
      const catOk = selectedCategory === 'All' || ex.category === selectedCategory;
      const queryOk =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscle.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [searchQuery, selectedCategory]);

  const personalRecords = useMemo(() => computePersonalRecords(workouts), [workouts]);
  const liveTotals = useMemo(() => calculateWorkoutTotals(sessionExercises), [sessionExercises]);

  const workoutStreakDays = useMemo(() => computeWorkoutStreakDays(workouts), [workouts]);
  const weeklyActivityDots = useMemo(
    () => computeWeeklyWorkoutSeries(workouts).map((d) => d.workouts > 0),
    [workouts]
  );

  const sharePayload = useMemo<ShareCardPayload | null>(() => {
    if (!shareWorkout) return null;
    const highlights = shareWorkout.exercises.slice(0, 4).map((ex) => {
      const completed = ex.sets.filter((s) => s.completed);
      if (completed.length === 0) return `${ex.exerciseName} · ${ex.sets.length} sets`;
      const best = completed.reduce(
        (top, cur) => (cur.weight * cur.reps > top.weight * top.reps ? cur : top),
        completed[0]
      );
      return `${ex.exerciseName} — ${best.weight}${unit} × ${best.reps} (${completed.length} sets)`;
    });

    return {
      kind: 'workout',
      headline: shareWorkout.title,
      subtitle: `${shareWorkout.exercises.length} exercises · ${shareWorkout.completedSets} completed sets`,
      athleteName: profile?.displayName?.trim() || 'FitTrack Athlete',
      dateLabel: shareWorkout.dateKey,
      primaryMetricValue: `${shareWorkout.totalVolume.toLocaleString()} ${unit}`,
      primaryMetricLabel: 'Total Workout Volume',
      streakDays: Math.max(1, workoutStreakDays),
      stats: [
        { label: 'Duration', value: formatDurationMMSS(shareWorkout.durationSeconds) },
        { label: 'Sets Done', value: String(shareWorkout.completedSets) },
        { label: 'Exercises', value: String(shareWorkout.exercises.length) },
      ],
      highlights,
      activeDayDots: weeklyActivityDots,
    };
  }, [shareWorkout, unit, profile?.displayName, workoutStreakDays, weeklyActivityDots]);

  const startEmptySession = () => {
    setSessionTitle('Strength Session');
    setSessionNotes('');
    setSessionExercises([]);
    setElapsedSeconds(0);
    setSessionError(null);
    setPrBanner(null);
    setSessionActive(true);
    setSubTab('session');
  };

  const startFromRoutine = (routine: WorkoutRoutine) => {
    const mapped: WorkoutExerciseLog[] = routine.exerciseIds
      .map((id) => getExerciseById(id))
      .filter((e): e is ExerciseDefinition => Boolean(e))
      .map((ex) => ({
        exerciseId: ex.id,
        exerciseName: ex.name,
        category: ex.category,
        sets: Array.from({ length: routine.defaultSets }).map((_, idx) => ({
          id: `${ex.id}_s_${idx}_${Date.now()}`,
          reps: routine.defaultReps,
          weight: 0,
          completed: false,
        })),
      }));

    setSessionTitle(routine.name);
    setSessionNotes(routine.description);
    setSessionExercises(mapped);
    setElapsedSeconds(0);
    setSessionError(null);
    setPrBanner(null);
    setSessionActive(true);
    setSubTab('session');
  };

  const addExerciseToSession = (ex: ExerciseDefinition) => {
    setSessionActive(true);
    setSessionExercises((prev) => {
      if (prev.some((item) => item.exerciseId === ex.id)) return prev;
      return [
        ...prev,
        {
          exerciseId: ex.id,
          exerciseName: ex.name,
          category: ex.category,
          sets: [
            { id: `${ex.id}_s1_${Date.now()}`, reps: 10, weight: 0, completed: false },
            { id: `${ex.id}_s2_${Date.now() + 1}`, reps: 10, weight: 0, completed: false },
            { id: `${ex.id}_s3_${Date.now() + 2}`, reps: 10, weight: 0, completed: false },
          ],
        },
      ];
    });
    setPickerOpen(false);
    setSubTab('session');
  };

  const removeExerciseFromSession = (exerciseId: string) => {
    setSessionExercises((prev) => prev.filter((e) => e.exerciseId !== exerciseId));
  };

  const addSetToExercise = (exerciseId: string) => {
    setSessionExercises((prev) =>
      prev.map((ex) => {
        if (ex.exerciseId !== exerciseId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: `${exerciseId}_s_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              reps: last?.reps ?? 10,
              weight: last?.weight ?? 0,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const updateSetField = (
    exerciseId: string,
    setId: string,
    patch: Partial<{ reps: number; weight: number; completed: boolean }>
  ) => {
    setSessionExercises((prev) =>
      prev.map((ex) => {
        if (ex.exerciseId !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      })
    );
    // Automatically start rest timer when a set is checked off
    if (patch.completed === true) {
      setRestRemaining(restPreset);
      setRestRunning(true);
    }
  };

  const removeSetFromExercise = (exerciseId: string, setId: string) => {
    setSessionExercises((prev) =>
      prev.map((ex) =>
        ex.exerciseId === exerciseId
          ? { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
          : ex
      )
    );
  };

  const handleFinishSession = async () => {
    setSessionError(null);
    if (!sessionTitle.trim()) {
      setSessionError('Please give this workout session a title.');
      return;
    }
    if (sessionExercises.length === 0) {
      setSessionError('Add at least one exercise before finishing.');
      return;
    }
    if (liveTotals.completedSets === 0) {
      setSessionError('Mark at least one set as completed to save this workout.');
      return;
    }

    setSavingSession(true);
    try {
      const candidate = {
        title: sessionTitle.trim(),
        dateKey: formatDateKey(),
        durationSeconds: elapsedSeconds,
        totalVolume: liveTotals.totalVolume,
        completedSets: liveTotals.completedSets,
        exercises: sessionExercises,
        notes: sessionNotes.trim(),
      };
      const nowMs = Date.now();
      const candidateSession: WorkoutSession = {
        ...candidate,
        id: `finished_${nowMs}`,
        userId: profile?.uid ?? 'local',
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };
      const brokenPRs = detectNewPersonalRecords(candidateSession, workouts);

      await logWorkoutSession(candidate);
      setSessionActive(false);
      setSessionExercises([]);
      setElapsedSeconds(0);
      setRestRunning(false);
      setPrBanner(brokenPRs.length > 0 ? brokenPRs : null);
      setJustFinishedWorkout(candidateSession);
      setSubTab('history');
    } finally {
      setSavingSession(false);
    }
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoutineError(null);
    if (!routineName.trim()) {
      setRoutineError('Enter a routine name.');
      return;
    }
    if (routineSelectedIds.length === 0) {
      setRoutineError('Select at least one exercise for this routine.');
      return;
    }

    await saveWorkoutRoutine({
      name: routineName.trim(),
      description: routineDesc.trim(),
      exerciseIds: routineSelectedIds,
      defaultSets: routineDefaultSets,
      defaultReps: routineDefaultReps,
    });
    setRoutineName('');
    setRoutineDesc('');
    setRoutineSelectedIds([]);
    setRoutineModalOpen(false);
  };

  const selectRestPreset = (sec: number, autoStart = false) => {
    const clamped = Math.min(600, Math.max(10, Math.round(sec)));
    setRestPreset(clamped);
    setRestRemaining(clamped);
    setRestRunning(autoStart);
  };

  const handleApplyCustomRest = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(customRestSec));
    if (!Number.isFinite(parsed) || parsed < 10 || parsed > 600) return;
    selectRestPreset(parsed, true);
  };

  const loadTemplateIntoBuilder = (tpl: SplitTemplate) => {
    setRoutineName(tpl.name);
    setRoutineDesc(tpl.description);
    setRoutineDefaultSets(tpl.defaultSets);
    setRoutineDefaultReps(tpl.defaultReps);
    setRoutineSelectedIds(tpl.exerciseIds);
    setRoutineError(null);
    setRoutineModalOpen(true);
  };

  const saveTemplateDirectly = async (tpl: SplitTemplate) => {
    await saveWorkoutRoutine({
      name: tpl.name,
      description: tpl.description,
      exerciseIds: tpl.exerciseIds,
      defaultSets: tpl.defaultSets,
      defaultReps: tpl.defaultReps,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Segmented Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Workouts</h1>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
            Active logging · 40-exercise catalog · Custom routines · History & PRs
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Workout workspace sections"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] self-start md:self-auto overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'session', label: sessionActive ? 'Active Session' : 'Session' },
              { id: 'library', label: 'Exercise Library' },
              { id: 'routines', label: 'Routines' },
              { id: 'history', label: 'History & PRs' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white shadow-xs'
                  : 'text-[#556961] dark:text-[#8FA39B] hover:text-[#0D1412] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {justFinishedWorkout && (
        <div className="rounded-2xl bg-emerald-600/12 dark:bg-emerald-500/15 border border-emerald-600/25 dark:border-emerald-400/25 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">
                {justFinishedWorkout.title} saved · {justFinishedWorkout.totalVolume.toLocaleString()} {unit}
              </div>
              <div className="text-xs text-[#3A4C45] dark:text-[#B9CCC5]">
                {prBanner && prBanner.length > 0
                  ? `New Personal Record: ${prBanner.join(', ')}`
                  : `${justFinishedWorkout.completedSets} completed sets · ${formatDurationMMSS(justFinishedWorkout.durationSeconds)}`}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShareWorkout(justFinishedWorkout)}
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Progress
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setJustFinishedWorkout(null);
                setPrBanner(null);
              }}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {!justFinishedWorkout && prBanner && prBanner.length > 0 && (
        <div className="rounded-2xl bg-emerald-600/12 dark:bg-emerald-500/15 border border-emerald-600/25 dark:border-emerald-400/25 px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">New Personal Record logged</div>
              <div className="text-xs text-[#3A4C45] dark:text-[#B9CCC5]">
                Best lift updated for: {prBanner.join(', ')}
              </div>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setPrBanner(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* SUB-TAB 1: ACTIVE WORKOUT SESSION */}
      {subTab === 'session' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-5">
            {!sessionActive ? (
              <SurfaceCard className="p-6 sm:p-8 space-y-5">
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold">Start a training session</h2>
                  <p className="text-sm text-[#556961] dark:text-[#8FA39B]">
                    Begin with a blank session or launch one of your custom routines. Completed sets
                    automatically calculate tonnage and detect new personal records.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="primary" size="lg" onClick={startEmptySession}>
                    <Play className="w-4 h-4" />
                    Start Empty Workout
                  </Button>
                  <Button variant="secondary" size="lg" onClick={() => setSubTab('library')}>
                    Browse Exercise Library
                  </Button>
                  <Button variant="ghost" size="lg" onClick={() => setRoutineModalOpen(true)}>
                    <Plus className="w-4 h-4" />
                    Create Routine
                  </Button>
                </div>

                {routines.length > 0 && (
                  <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08] space-y-3">
                    <h3 className="text-xs font-medium text-[#556961] dark:text-[#8FA39B]">
                      Quick-start from your saved routines
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {routines.slice(0, 4).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => startFromRoutine(r)}
                          className="text-left p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0E1312] border border-black/10 dark:border-white/10 hover:border-emerald-500/50 transition-colors cursor-pointer"
                        >
                          <div className="font-medium text-sm">{r.name}</div>
                          <div className="text-xs text-[#556961] dark:text-[#8FA39B] mt-1">
                            {r.exerciseIds.length} exercises · {r.defaultSets}×{r.defaultReps}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </SurfaceCard>
            ) : (
              <div className="space-y-4">
                {/* Inline Quick Rest Bar for narrow/mobile viewports while logging sets */}
                <SurfaceCard className="lg:hidden p-3.5 space-y-2.5 border-emerald-600/25 dark:border-emerald-400/25">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-lg font-semibold tabular-nums">
                        {formatDurationMMSS(restRemaining)}
                      </span>
                      <span className="text-[11px] text-[#556961] dark:text-[#8FA39B] truncate">
                        {restRunning ? 'Resting' : restRemaining === 0 ? 'Ready!' : 'Rest Timer'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          if (restRemaining === 0) setRestRemaining(restPreset);
                          setRestRunning((r) => !r);
                        }}
                      >
                        {restRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {restRunning ? 'Pause' : 'Start'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Reset rest timer"
                        onClick={() => {
                          setRestRunning(false);
                          setRestRemaining(restPreset);
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {REST_PRESET_SECONDS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => selectRestPreset(sec, true)}
                        className={`min-h-[34px] rounded-lg font-mono text-xs font-medium border cursor-pointer ${
                          restPreset === sec
                            ? 'bg-emerald-600/12 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400 text-emerald-800 dark:text-emerald-300'
                            : 'bg-[#F3F6F5] dark:bg-[#0D1211] border-black/10 dark:border-white/10'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </SurfaceCard>

                <SurfaceCard className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <label htmlFor="session-title" className="sr-only">
                        Workout title
                      </label>
                      <input
                        id="session-title"
                        value={sessionTitle}
                        onChange={(e) => setSessionTitle(e.target.value)}
                        maxLength={100}
                        className="w-full font-display text-xl font-bold bg-transparent border-b border-transparent focus:border-emerald-500 focus:outline-none pb-1"
                        placeholder="Session Title"
                      />
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#556961] dark:text-[#8FA39B] font-mono tabular-nums mt-1">
                        <span>Elapsed {formatDurationMMSS(elapsedSeconds)}</span>
                        <span>·</span>
                        <span>{liveTotals.completedSets} sets done</span>
                        <span>·</span>
                        <span>
                          {liveTotals.totalVolume.toLocaleString()} {unit} volume
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
                        <Plus className="w-4 h-4" />
                        Add Exercise
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingSession}
                        onClick={handleFinishSession}
                      >
                        Finish & Save
                      </Button>
                    </div>
                  </div>

                  {sessionError && (
                    <ErrorBanner message={sessionError} onDismiss={() => setSessionError(null)} />
                  )}

                  <FieldInput
                    id="session-notes"
                    label="Session notes (optional)"
                    placeholder="Energy level, cues, adjustments..."
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    maxLength={500}
                  />
                </SurfaceCard>

                {sessionExercises.length === 0 ? (
                  <EmptyState
                    title="No exercises added yet"
                    description="Add movements from the 8-category exercise library to start logging sets and reps."
                    actionLabel="Add Exercise"
                    onAction={() => setPickerOpen(true)}
                  />
                ) : (
                  sessionExercises.map((ex) => (
                    <SurfaceCard key={ex.exerciseId} className="p-5 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-semibold">{ex.exerciseName}</h3>
                          <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                            {ex.category} · Volume:{' '}
                            <span className="font-mono tabular-nums">
                              {calculateExerciseVolume(ex).toLocaleString()} {unit}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeExerciseFromSession(ex.exerciseId)}
                          aria-label={`Remove ${ex.exerciseName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#556961] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-[#556961] dark:text-[#8FA39B] px-1">
                          <div className="col-span-2">Set</div>
                          <div className="col-span-4">Weight ({unit})</div>
                          <div className="col-span-3">Reps</div>
                          <div className="col-span-3 text-right">Done</div>
                        </div>

                        {ex.sets.map((s, idx) => (
                          <div
                            key={s.id}
                            className={`grid grid-cols-12 gap-2 items-center rounded-xl px-1.5 py-1.5 ${
                              s.completed
                                ? 'bg-emerald-600/10 dark:bg-emerald-500/12'
                                : 'bg-[#F3F6F5] dark:bg-[#0D1211]'
                            }`}
                          >
                            <div className="col-span-2 font-mono text-xs font-medium pl-1 tabular-nums">
                              #{idx + 1}
                            </div>
                            <div className="col-span-4">
                              <input
                                type="number"
                                min={0}
                                max={2000}
                                step="0.5"
                                aria-label={`${ex.exerciseName} set ${idx + 1} weight in ${unit}`}
                                value={s.weight}
                                onChange={(e) =>
                                  updateSetField(ex.exerciseId, s.id, {
                                    weight: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full min-h-[40px] rounded-lg bg-white dark:bg-[#151C1A] border border-black/10 dark:border-white/10 px-2.5 text-sm font-mono tabular-nums"
                              />
                            </div>
                            <div className="col-span-3">
                              <input
                                type="number"
                                min={0}
                                max={500}
                                aria-label={`${ex.exerciseName} set ${idx + 1} reps`}
                                value={s.reps}
                                onChange={(e) =>
                                  updateSetField(ex.exerciseId, s.id, {
                                    reps: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                  })
                                }
                                className="w-full min-h-[40px] rounded-lg bg-white dark:bg-[#151C1A] border border-black/10 dark:border-white/10 px-2.5 text-sm font-mono tabular-nums"
                              />
                            </div>
                            <div className="col-span-3 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                aria-label={`Mark ${ex.exerciseName} set ${idx + 1} complete`}
                                aria-pressed={s.completed}
                                onClick={() =>
                                  updateSetField(ex.exerciseId, s.id, { completed: !s.completed })
                                }
                                className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                  s.completed
                                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#04130D]'
                                    : 'bg-white dark:bg-[#151C1A] border border-black/12 dark:border-white/12 text-[#556961]'
                                }`}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              {ex.sets.length > 1 && (
                                <button
                                  type="button"
                                  aria-label={`Delete set ${idx + 1} of ${ex.exerciseName}`}
                                  onClick={() => removeSetFromExercise(ex.exerciseId, s.id)}
                                  className="min-h-[40px] min-w-[32px] flex items-center justify-center text-[#7A8E86] hover:text-red-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => addSetToExercise(ex.exerciseId)}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Set
                      </Button>
                    </SurfaceCard>
                  ))
                )}

                <div className="flex justify-end">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setSessionActive(false);
                      setSessionExercises([]);
                      setElapsedSeconds(0);
                      setRestRunning(false);
                    }}
                  >
                    Discard Active Session
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right 4 cols: Interactive Rest Timer */}
          <div className="lg:col-span-4 space-y-5">
            <SurfaceCard className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold">Rest Timer</h2>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    Auto-starts when you check off a set
                  </p>
                </div>
                <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>

              <div className="py-5 rounded-xl bg-[#F3F6F5] dark:bg-[#0C100F] text-center">
                <div
                  className="font-mono text-4xl font-semibold tabular-nums tracking-tight"
                  data-testid="rest-timer-readout"
                >
                  {formatDurationMMSS(restRemaining)}
                </div>
                <div className="mt-1 text-xs text-[#556961] dark:text-[#8FA39B]">
                  {restRunning ? 'Resting...' : restRemaining === 0 ? 'Rest complete — next set' : 'Paused'}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {REST_PRESET_SECONDS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => selectRestPreset(sec, false)}
                    className={`min-h-[40px] rounded-xl font-mono text-xs font-medium border transition-colors cursor-pointer ${
                      restPreset === sec
                        ? 'bg-emerald-600/12 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400 text-emerald-800 dark:text-emerald-300'
                        : 'bg-[#F3F6F5] dark:bg-[#0D1211] border-black/10 dark:border-white/10'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>

              <form onSubmit={handleApplyCustomRest} className="flex items-center gap-2">
                <label htmlFor="custom-rest-sec" className="sr-only">
                  Custom rest seconds
                </label>
                <input
                  id="custom-rest-sec"
                  type="number"
                  min={10}
                  max={600}
                  value={customRestSec}
                  onChange={(e) => setCustomRestSec(e.target.value)}
                  placeholder="Custom sec"
                  className="min-h-[40px] flex-1 min-w-0 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-3 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Set Custom
                </Button>
              </form>

              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  className="flex-1 min-w-0"
                  onClick={() => {
                    if (restRemaining === 0) setRestRemaining(restPreset);
                    setRestRunning((r) => !r);
                  }}
                >
                  {restRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {restRunning ? 'Pause' : 'Start'}
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Add 15 seconds to rest timer"
                  onClick={() => setRestRemaining((r) => r + 15)}
                >
                  +15s
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Reset rest timer"
                  onClick={() => {
                    setRestRunning(false);
                    setRestRemaining(restPreset);
                  }}
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              </div>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: EXERCISE LIBRARY */}
      {subTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B8078]" />
              <label htmlFor="exercise-search" className="sr-only">
                Search exercises
              </label>
              <input
                id="exercise-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by exercise, muscle, or equipment..."
                className="min-h-[44px] w-full rounded-xl bg-white dark:bg-[#131817] border border-black/10 dark:border-white/10 pl-10 pr-4 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['All', ...EXERCISE_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#04130D] border-transparent'
                    : 'bg-white dark:bg-[#131817] border-black/10 dark:border-white/10 text-[#455951] dark:text-[#A4B7B0]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredExercises.map((ex) => (
              <SurfaceCard key={ex.id} className="p-4 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold leading-snug">{ex.name}</h3>
                    <button
                      type="button"
                      onClick={() => setDetailExercise(ex)}
                      aria-label={`View details for ${ex.name}`}
                      className="min-h-[36px] min-w-[36px] -mr-1 -mt-1 flex items-center justify-center rounded-lg text-[#556961] hover:text-emerald-500 cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#556961] dark:text-[#8FA39B]">
                    {ex.category} · {ex.primaryMuscle} · {ex.difficulty}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setDetailExercise(ex)}
                    className="text-xs font-medium text-[#556961] dark:text-[#96ABA3] hover:text-emerald-600 dark:hover:text-emerald-400 min-h-[36px] cursor-pointer"
                  >
                    Form & Cues
                  </button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => addExerciseToSession(ex)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add to Session
                  </Button>
                </div>
              </SurfaceCard>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CUSTOM ROUTINES & SPLITS */}
      {subTab === 'routines' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#556961] dark:text-[#8FA39B]">
              Create, save, and launch reusable training splits synced to local cache & Firestore.
            </p>
            <Button variant="primary" size="sm" onClick={() => setRoutineModalOpen(true)}>
              <Plus className="w-4 h-4" />
              New Custom Routine
            </Button>
          </div>

          {routines.length === 0 ? (
            <EmptyState
              title="No custom routines saved yet"
              description="Build a routine from scratch or save one of the proven starter splits below to launch workouts in one tap."
              actionLabel="Create Custom Routine"
              onAction={() => setRoutineModalOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {routines.map((r) => (
                <SurfaceCard key={r.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold">{r.name}</h3>
                        <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                          {r.exerciseIds.length} exercises · {r.defaultSets} sets × {r.defaultReps} reps
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteWorkoutRoutine(r.id)}
                        aria-label={`Delete routine ${r.name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6A7E76] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {r.description && (
                      <p className="text-sm text-[#4A5E56] dark:text-[#A4B7B0]">{r.description}</p>
                    )}
                    <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                      {r.exerciseIds
                        .map((id) => getExerciseById(id)?.name)
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <Button variant="primary" fullWidth onClick={() => startFromRoutine(r)}>
                    <Play className="w-4 h-4" />
                    Start Routine
                  </Button>
                </SurfaceCard>
              ))}
            </div>
          )}

          {/* Proven Split Templates (Push/Pull/Legs, Upper/Lower, Full Body) */}
          <div className="space-y-3 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
            <div>
              <h2 className="font-display text-base font-semibold">Starter Split Templates</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                One-click Push / Pull / Legs, Upper / Lower, and Full Body templates — customize or save directly to your splits.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {STARTER_SPLIT_TEMPLATES.map((tpl) => {
                const alreadySaved = routines.some(
                  (r) => r.name.toLowerCase() === tpl.name.toLowerCase()
                );
                return (
                  <SurfaceCard key={tpl.id} className="p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          {tpl.splitGroup}
                        </span>
                        <span className="font-mono text-[11px] text-[#556961] dark:text-[#8FA39B]">
                          {tpl.exerciseIds.length} moves
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-semibold">{tpl.name}</h3>
                      <p className="text-xs text-[#556961] dark:text-[#8FA39B] leading-relaxed">
                        {tpl.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        onClick={() => loadTemplateIntoBuilder(tpl)}
                      >
                        Customize
                      </Button>
                      <Button
                        variant={alreadySaved ? 'ghost' : 'primary'}
                        size="sm"
                        className="flex-1"
                        onClick={() => void saveTemplateDirectly(tpl)}
                      >
                        {alreadySaved ? 'Save Copy' : 'Save Split'}
                      </Button>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: HISTORY & PERSONAL RECORDS */}
      {subTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-semibold">Workout History</h2>
            {workouts.length === 0 ? (
              <EmptyState
                title="No completed workouts yet"
                description="Once you finish a workout session, your full set-by-set log will be stored here."
                actionLabel="Start a Workout"
                onAction={startEmptySession}
              />
            ) : (
              workouts.map((w) => (
                <SurfaceCard key={w.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold">{w.title}</h3>
                      <p className="text-xs text-[#556961] dark:text-[#8FA39B] font-mono tabular-nums mt-0.5">
                        {w.dateKey} · {formatDurationMMSS(w.durationSeconds)} · {w.completedSets} sets ·{' '}
                        {w.totalVolume.toLocaleString()} {unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShareWorkout(w)}
                        aria-label={`Share progress for ${w.title} on ${w.dateKey}`}
                        className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Share Progress</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteWorkoutSession(w.id)}
                        aria-label={`Delete workout ${w.title} on ${w.dateKey}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6A7E76] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {w.exercises.map((ex) => (
                      <div key={ex.exerciseId} className="py-2 flex items-center justify-between gap-4 text-sm">
                        <span className="font-medium">{ex.exerciseName}</span>
                        <span className="font-mono text-xs tabular-nums text-[#556961] dark:text-[#8FA39B]">
                          {ex.sets
                            .filter((s) => s.completed)
                            .map((s) => `${s.weight}${unit}×${s.reps}`)
                            .join(', ') || 'No completed sets'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {w.notes && (
                    <p className="text-xs text-[#556961] dark:text-[#8FA39B] pt-1">Note: {w.notes}</p>
                  )}
                </SurfaceCard>
              ))
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-lg font-semibold">Personal Records</h2>
            {personalRecords.length === 0 ? (
              <EmptyState
                title="No personal records yet"
                description="Log weighted sets in any workout to automatically track your heaviest lifts and estimated 1RM."
              />
            ) : (
              <SurfaceCard className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {personalRecords.map((pr) => (
                  <div key={pr.exerciseId} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{pr.exerciseName}</div>
                      <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                        {pr.category} · {pr.achievedDateKey}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        {pr.maxWeight} {unit} × {pr.bestRepsAtMaxWeight}
                      </div>
                      <div className="text-[11px] text-[#556961] dark:text-[#8FA39B]">
                        Est. 1RM {pr.estimated1RM} {unit}
                      </div>
                    </div>
                  </div>
                ))}
              </SurfaceCard>
            )}
          </div>
        </div>
      )}

      {/* Exercise Details Modal */}
      <ModalSheet
        open={Boolean(detailExercise)}
        title={detailExercise?.name ?? 'Exercise Details'}
        subtitle={
          detailExercise
            ? `${detailExercise.category} · ${detailExercise.primaryMuscle} · ${detailExercise.difficulty}`
            : undefined
        }
        onClose={() => setDetailExercise(null)}
      >
        {detailExercise && (
          <div className="space-y-5">
            {detailExercise.secondaryMuscles.length > 0 && (
              <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Secondary muscles: {detailExercise.secondaryMuscles.join(', ')}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-display text-sm font-semibold">Step-by-step execution</h3>
              <ol className="space-y-2 list-decimal list-inside text-sm text-[#3A4C45] dark:text-[#C0D1CB]">
                {detailExercise.instructions.map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-sm font-semibold">Key form cues</h3>
              <ul className="space-y-1.5 text-sm text-[#3A4C45] dark:text-[#C0D1CB]">
                {detailExercise.formCues.map((cue, i) => (
                  <li key={i}>• {cue}</li>
                ))}
              </ul>
            </div>

            <Button
              variant="primary"
              fullWidth
              onClick={() => {
                addExerciseToSession(detailExercise);
                setDetailExercise(null);
              }}
            >
              <Dumbbell className="w-4 h-4" />
              Add to Active Workout
            </Button>
          </div>
        )}
      </ModalSheet>

      {/* Exercise Picker Modal for Active Session */}
      <ModalSheet
        open={pickerOpen}
        title="Add Exercise to Session"
        subtitle="Select from all 8 movement categories"
        onClose={() => setPickerOpen(false)}
      >
        <div className="space-y-4">
          <FieldInput
            id="picker-search"
            label="Filter library"
            placeholder="Type e.g. Bench, Squat, Pull-Up..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredExercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => addExerciseToSession(ex)}
                className="w-full min-h-[54px] px-4 py-2.5 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] hover:border-emerald-500/50 border border-black/8 dark:border-white/8 flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium">{ex.name}</div>
                  <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    {ex.category} · {ex.primaryMuscle}
                  </div>
                </div>
                <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </ModalSheet>

      {/* Create Routine Modal */}
      <ModalSheet
        open={routineModalOpen}
        title="Create Custom Routine"
        subtitle="Combine exercises into a reusable template"
        onClose={() => setRoutineModalOpen(false)}
      >
        <form onSubmit={handleSaveRoutine} className="space-y-4">
          {routineError && <ErrorBanner message={routineError} onDismiss={() => setRoutineError(null)} />}
          <FieldInput
            id="routine-name"
            label="Routine name"
            placeholder="e.g. Upper Push A"
            value={routineName}
            onChange={(e) => setRoutineName(e.target.value)}
            maxLength={80}
            required
          />
          <FieldInput
            id="routine-desc"
            label="Description (optional)"
            placeholder="Chest, shoulders, and triceps focus"
            value={routineDesc}
            onChange={(e) => setRoutineDesc(e.target.value)}
            maxLength={240}
          />
          <div className="grid grid-cols-2 gap-3">
            <FieldInput
              id="routine-sets"
              label="Default sets"
              type="number"
              min={1}
              max={12}
              value={routineDefaultSets}
              onChange={(e) => setRoutineDefaultSets(Math.max(1, Number(e.target.value) || 3))}
            />
            <FieldInput
              id="routine-reps"
              label="Default reps"
              type="number"
              min={1}
              max={100}
              value={routineDefaultReps}
              onChange={(e) => setRoutineDefaultReps(Math.max(1, Number(e.target.value) || 10))}
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
              Select exercises ({routineSelectedIds.length} selected)
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {EXERCISE_LIBRARY.map((ex) => {
                const picked = routineSelectedIds.includes(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() =>
                      setRoutineSelectedIds((prev) =>
                        picked ? prev.filter((id) => id !== ex.id) : [...prev, ex.id]
                      )
                    }
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border flex items-center justify-between text-left text-xs transition-colors cursor-pointer ${
                      picked
                        ? 'bg-emerald-600/12 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400'
                        : 'bg-[#F3F6F5] dark:bg-[#0D1211] border-black/10 dark:border-white/10'
                    }`}
                  >
                    <span>
                      <strong className="font-medium">{ex.name}</strong> · {ex.category}
                    </span>
                    {picked && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" variant="primary" fullWidth>
            Save Routine
          </Button>
        </form>
      </ModalSheet>

      {/* Shareable Workout Progress Card Modal */}
      <ShareProgressModal
        open={Boolean(shareWorkout)}
        payload={sharePayload}
        onClose={() => setShareWorkout(null)}
      />
    </div>
  );
}
