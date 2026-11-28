import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Gamepad2,
  MapPin,
  Plus,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Button, EmptyState, ProgressBar, ProgressRing, SurfaceCard } from './ui/DesignSystem';
import { ChallengesSection } from './ChallengesSection';
import {
  computeWeeklyWorkoutSeries,
  computeWorkoutStreakDays,
  formatDateKey,
  formatDurationMMSS,
} from '../utils/workoutMath';
import { summarizeDailyNutrition, summarizeHydration } from '../utils/nutritionMath';

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardView() {
  const {
    profile,
    workouts,
    meals,
    hydration,
    habitsByDate,
    gameSessions,
    savedPlaces,
    setActiveTab,
    setArenaOpen,
    logHydrationEntry,
    updateDailyHabits,
    demoActionLoading,
    loadDemoData,
  } = useApp();

  const todayKey = useMemo(() => formatDateKey(), []);
  const unit = profile?.weightUnit ?? 'kg';

  const weeklySeries = useMemo(() => computeWeeklyWorkoutSeries(workouts), [workouts]);
  const weeklyWorkoutsCount = useMemo(
    () => weeklySeries.reduce((acc, d) => acc + d.workouts, 0),
    [weeklySeries]
  );
  const weeklyVolume = useMemo(
    () => weeklySeries.reduce((acc, d) => acc + d.volume, 0),
    [weeklySeries]
  );
  const streakDays = useMemo(() => computeWorkoutStreakDays(workouts), [workouts]);
  const maxWeeklyVolume = useMemo(
    () => Math.max(1, ...weeklySeries.map((d) => d.volume)),
    [weeklySeries]
  );

  const todayNutrition = useMemo(() => summarizeDailyNutrition(meals, todayKey), [meals, todayKey]);
  const todayHydration = useMemo(
    () => summarizeHydration(hydration, todayKey, profile?.hydrationGoalMl ?? 2500),
    [hydration, todayKey, profile?.hydrationGoalMl]
  );

  const todayHabits = habitsByDate[todayKey] ?? {
    userId: profile?.uid ?? 'local',
    dateKey: todayKey,
    sleepTarget: false,
    stepsTarget: false,
    mobilityDone: false,
    proteinTarget: false,
    manualSteps: 0,
    updatedAtMs: 0,
  };

  const latestWorkout = workouts[0] ?? null;
  const calorieGoal = profile?.calorieGoal ?? 2200;
  const caloriePct = Math.min(100, Math.round((todayNutrition.totalCalories / calorieGoal) * 100));

  const habitItems: { key: 'sleepTarget' | 'mobilityDone' | 'proteinTarget' | 'stepsTarget'; label: string; detail: string }[] = [
    { key: 'sleepTarget', label: '7–8h quality sleep', detail: 'Recovery foundation' },
    { key: 'mobilityDone', label: '10 min mobility work', detail: 'Joint readiness' },
    { key: 'proteinTarget', label: `Hit ${profile?.proteinGoalG ?? 150}g protein`, detail: 'Muscle repair' },
    { key: 'stepsTarget', label: 'Daily movement goal', detail: 'Active recovery' },
  ];

  const completedHabitsCount = habitItems.filter((h) => todayHabits[h.key]).length;

  return (
    <div className="space-y-6">
      {/* Personalized Greeting & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
            {todayKey} · {profile?.preferredSplit ?? 'Training Plan'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            {getTimeGreeting()}, {profile?.displayName || 'Athlete'}
          </h1>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <Button variant="primary" size="md" onClick={() => setActiveTab('workout')} className="px-2.5 sm:px-4 text-xs sm:text-sm">
            <Dumbbell className="w-4 h-4 shrink-0" />
            <span>Workout</span>
          </Button>
          <Button variant="secondary" size="md" onClick={() => setActiveTab('nutrition')} className="px-2.5 sm:px-4 text-xs sm:text-sm">
            <Utensils className="w-4 h-4 shrink-0" />
            <span>Log Meal</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void logHydrationEntry(250, 'Quick glass', todayKey)}
            className="px-2.5 sm:px-4 text-xs sm:text-sm"
          >
            <Droplets className="w-4 h-4 shrink-0" />
            <span>+250 ml</span>
          </Button>
        </div>
      </div>

      {/* First-Time Empty State Sample Demo Banner */}
      {workouts.length === 0 && meals.length === 0 && (
        <div className="rounded-2xl border border-emerald-600/20 dark:border-emerald-400/20 bg-emerald-600/[0.06] dark:bg-emerald-500/[0.08] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0D1412] dark:text-[#F3F7F5]">
                New here? Preview FitTrack AI with sample fitness data
              </p>
              <p className="text-xs text-[#4A5E56] dark:text-[#96ABA3]">
                Loads 7 days of sample workouts, Indian meals, hydration, and challenges — removable anytime in Settings.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={demoActionLoading}
            onClick={() => void loadDemoData()}
            className="shrink-0 self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {demoActionLoading ? 'Loading...' : 'Load Demo Data'}
          </Button>
        </div>
      )}

      {/* Activity Summary Strip (4 KPI cells) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SurfaceCard className="p-4 sm:p-5">
          <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Workouts (7 days)</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums">
              {weeklyWorkoutsCount}
            </span>
            <span className="text-xs text-[#556961] dark:text-[#8FA39B]">
              / {profile?.workoutDaysPerWeek ?? 4} goal
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar
              percent={Math.round((weeklyWorkoutsCount / (profile?.workoutDaysPerWeek ?? 4)) * 100)}
            />
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-4 sm:p-5">
          <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Weekly Volume</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums">
              {weeklyVolume.toLocaleString()}
            </span>
            <span className="text-xs text-[#556961] dark:text-[#8FA39B]">{unit}</span>
          </div>
          <p className="mt-3 text-xs text-[#556961] dark:text-[#8FA39B]">
            {streakDays > 0 ? `${streakDays}-day active streak` : 'No active streak yet'}
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-4 sm:p-5">
          <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Calories Today</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums">
              {todayNutrition.totalCalories.toLocaleString()}
            </span>
            <span className="text-xs text-[#556961] dark:text-[#8FA39B]">
              / {calorieGoal} kcal
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar percent={caloriePct} tone="mint" />
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-4 sm:p-5">
          <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Hydration Today</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums">
              {todayHydration.totalMl.toLocaleString()}
            </span>
            <span className="text-xs text-[#556961] dark:text-[#8FA39B]">
              / {todayHydration.goalMl} ml
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar percent={todayHydration.percent} tone="emerald" />
          </div>
        </SurfaceCard>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Weekly Activity Chart + Workout Overview */}
        <div className="lg:col-span-7 space-y-5">
          <SurfaceCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Weekly Activity</h2>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Logged training volume across the past 7 days ({unit})
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setActiveTab('progress')}>
                Details
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>

            {weeklyWorkoutsCount === 0 ? (
              <EmptyState
                title="No sessions recorded this week"
                description="Complete a workout session to populate your 7-day volume and consistency chart."
                actionLabel="Start First Workout"
                onAction={() => setActiveTab('workout')}
              />
            ) : (
              <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
                {weeklySeries.map((day) => {
                  const pct = day.volume > 0 ? Math.max(12, Math.round((day.volume / maxWeeklyVolume) * 100)) : 4;
                  return (
                    <div key={day.dateKey} className="flex flex-col items-center gap-2 h-full justify-end">
                      <span className="font-mono text-[11px] tabular-nums text-[#556961] dark:text-[#8FA39B]">
                        {day.volume > 0 ? day.volume : '—'}
                      </span>
                      <div className="w-full max-w-[38px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-lg transition-all ${
                            day.volume > 0
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : 'bg-black/[0.06] dark:bg-white/[0.07]'
                          }`}
                          style={{ height: `${pct}%` }}
                          title={`${day.dateKey}: ${day.volume} ${unit} (${day.workouts} workout)`}
                        />
                      </div>
                      <span className="text-xs font-medium text-[#556961] dark:text-[#8FA39B]">
                        {day.dayLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Latest Workout</h2>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Real record from your workout history
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setActiveTab('workout')}>
                Open Workout Hub
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>

            {!latestWorkout ? (
              <EmptyState
                title="Ready when you are"
                description="Your completed strength and cardio sessions will appear here with total volume, duration, and exercise breakdown."
                actionLabel="Log Workout"
                onAction={() => setActiveTab('workout')}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.07] dark:border-white/[0.07]">
                  <div>
                    <h3 className="font-display text-base font-semibold">{latestWorkout.title}</h3>
                    <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                      {latestWorkout.dateKey} · {formatDurationMMSS(latestWorkout.durationSeconds)} ·{' '}
                      {latestWorkout.completedSets} completed sets
                    </p>
                  </div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {latestWorkout.totalVolume.toLocaleString()} {unit}
                  </div>
                </div>
                <div className="space-y-2">
                  {latestWorkout.exercises.slice(0, 4).map((ex) => (
                    <div
                      key={ex.exerciseId}
                      className="flex items-center justify-between text-sm py-1.5"
                    >
                      <span className="font-medium truncate pr-4">{ex.exerciseName}</span>
                      <span className="font-mono text-xs tabular-nums text-[#556961] dark:text-[#8FA39B] shrink-0">
                        {ex.sets.filter((s) => s.completed).length} sets
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right 5 cols: Hydration Progress, Daily Habits, AI Coach Preview */}
        <div className="lg:col-span-5 space-y-5">
          <SurfaceCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-semibold">Hydration Progress</h2>
              <Button variant="ghost" size="sm" onClick={() => setActiveTab('nutrition')}>
                History
              </Button>
            </div>

            <div className="flex items-center gap-5">
              <ProgressRing
                percent={todayHydration.percent}
                centerValue={`${todayHydration.percent}%`}
                centerLabel="of goal"
              />
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <div className="font-mono text-lg font-semibold tabular-nums">
                    {todayHydration.totalMl.toLocaleString()} / {todayHydration.goalMl.toLocaleString()} ml
                  </div>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
                    {todayHydration.goalReached
                      ? 'Daily hydration goal reached.'
                      : `${todayHydration.remainingMl.toLocaleString()} ml remaining today`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void logHydrationEntry(250, 'Glass', todayKey)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    250 ml
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void logHydrationEntry(500, 'Bottle', todayKey)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    500 ml
                  </Button>
                </div>
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Daily Habits</h2>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B] font-mono tabular-nums">
                  {completedHabitsCount} / {habitItems.length} completed today
                </p>
              </div>
              <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {habitItems.map((item) => {
                const checked = todayHabits[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => void updateDailyHabits(todayKey, { [item.key]: !checked })}
                    className="w-full min-h-[52px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div>
                      <div
                        className={`text-sm font-medium ${
                          checked ? 'line-through text-[#6E827A] dark:text-[#738880]' : ''
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-xs text-[#556961] dark:text-[#8FA39B]">{item.detail}</div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-emerald-600 dark:bg-emerald-500 border-transparent text-white dark:text-[#04130D]'
                          : 'border-black/20 dark:border-white/20'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600/12 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold">FitTrack AI Coach</h2>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Gemini-powered guidance · Context shared only with permission
                </p>
              </div>
            </div>
            <p className="text-sm text-[#4A5E56] dark:text-[#A4B7B0] leading-relaxed">
              Ask for exercise form cues, a tailored weekly training split, recovery education, or a
              review of your tracked progress.
            </p>
            <Button variant="secondary" fullWidth onClick={() => setActiveTab('coach')}>
              Open AI Coach
              <ArrowRight className="w-4 h-4" />
            </Button>
          </SurfaceCard>
        </div>
      </div>

      {/* Interactive Modules: Arena 3D Game & Google Maps Outdoor Explorer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SurfaceCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">FitTrack Arena 3D</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5 leading-relaxed">
                Full-screen Three.js reflex sprint game.{' '}
                {gameSessions.length > 0
                  ? `Best score: ${Math.max(...gameSessions.map((g) => g.score)).toLocaleString()} pts.`
                  : 'Jump hurdles, collect energy orbs, and save high scores to Firestore.'}
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => setArenaOpen(true)} className="shrink-0">
            <span>Launch 3D</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </SurfaceCard>

        <SurfaceCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">Outdoor Routes &amp; Gym Finder</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5 leading-relaxed">
                Google Maps nearby gyms, parks &amp; running routes.{' '}
                {savedPlaces.length > 0
                  ? `${savedPlaces.length} saved training ${savedPlaces.length === 1 ? 'spot' : 'spots'}.`
                  : 'Discover spots and plot live walking or cycling routes.'}
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setActiveTab('explore')} className="shrink-0">
            <span>Open Map</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </SurfaceCard>
      </div>

      {/* Community Fitness Challenges */}
      <ChallengesSection />
    </div>
  );
}
