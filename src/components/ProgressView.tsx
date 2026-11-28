import React, { useMemo, useState } from 'react';
import { Award, Download, Lock, Share2, TrendingUp } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  computePersonalRecords,
  computeVolumeByCategory,
  computeWeeklyWorkoutSeries,
  computeWorkoutStreakDays,
  estimateOneRepMax,
  formatDateKey,
  getLastNDaysKeys,
} from '../utils/workoutMath';
import { summarizeDailyNutrition, summarizeHydration } from '../utils/nutritionMath';
import { ShareCardPayload } from '../utils/shareCard';
import { ShareProgressModal } from './ShareProgressModal';
import { Button, EmptyState, ProgressBar, SurfaceCard } from './ui/DesignSystem';

export function ProgressView() {
  const {
    profile,
    workouts,
    meals,
    hydration,
    canUseFeature,
    setSettingsOpen,
    setActiveTab,
  } = useApp();

  const unit = profile?.weightUnit ?? 'kg';
  const hasAdvancedAnalytics = canUseFeature('advanced_analytics');
  const hasDetailedReports = canUseFeature('detailed_reports');

  const weeklyWorkouts = useMemo(() => computeWeeklyWorkoutSeries(workouts), [workouts]);
  const maxWeeklyVol = useMemo(
    () => Math.max(1, ...weeklyWorkouts.map((d) => d.volume)),
    [weeklyWorkouts]
  );

  const personalRecords = useMemo(() => computePersonalRecords(workouts), [workouts]);
  const volumeByCategory = useMemo(() => computeVolumeByCategory(workouts), [workouts]);
  const maxCategoryVol = useMemo(
    () => Math.max(1, ...volumeByCategory.map((c) => c.volume)),
    [volumeByCategory]
  );

  const last7Keys = useMemo(() => getLastNDaysKeys(7), []);
  const nutrition7Day = useMemo(
    () =>
      last7Keys.map((key) => ({
        dateKey: key,
        short: key.slice(5),
        summary: summarizeDailyNutrition(meals, key),
      })),
    [last7Keys, meals]
  );
  const maxCalories = useMemo(
    () => Math.max(profile?.calorieGoal ?? 2200, ...nutrition7Day.map((d) => d.summary.totalCalories)),
    [nutrition7Day, profile?.calorieGoal]
  );

  const hydrationGoal = profile?.hydrationGoalMl ?? 2500;
  const hydration7DayAvg = useMemo(() => {
    const totals = last7Keys.map((k) => summarizeHydration(hydration, k, hydrationGoal).totalMl);
    const activeDays = totals.filter((v) => v > 0);
    if (activeDays.length === 0) return 0;
    return Math.round(activeDays.reduce((a, b) => a + b, 0) / activeDays.length);
  }, [last7Keys, hydration, hydrationGoal]);

  // Exercise progression trend (Pro analytics)
  const loggedExercises = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of workouts) {
      for (const ex of w.exercises) {
        map.set(ex.exerciseId, ex.exerciseName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workouts]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const activeExerciseId = selectedExerciseId || loggedExercises[0]?.id || '';

  const exerciseProgression = useMemo(() => {
    if (!activeExerciseId) return [];
    return [...workouts]
      .sort((a, b) => a.createdAtMs - b.createdAtMs)
      .map((w) => {
        const match = w.exercises.find((e) => e.exerciseId === activeExerciseId);
        if (!match) return null;
        let best1RM = 0;
        for (const s of match.sets) {
          if (s.completed && s.weight > 0 && s.reps > 0) {
            best1RM = Math.max(best1RM, estimateOneRepMax(s.weight, s.reps));
          }
        }
        return best1RM > 0 ? { dateKey: w.dateKey, est1RM: best1RM } : null;
      })
      .filter((x): x is { dateKey: string; est1RM: number } => Boolean(x));
  }, [workouts, activeExerciseId]);

  const handleExportReport = () => {
    if (!hasDetailedReports) {
      setSettingsOpen(true);
      return;
    }
    const lines = [
      'FitTrack AI — Detailed Training & Nutrition Report',
      `Athlete: ${profile?.displayName || 'Athlete'}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      `Total Logged Workouts: ${workouts.length}`,
      `All-Time Personal Records Tracked: ${personalRecords.length}`,
      `7-Day Active Hydration Average: ${hydration7DayAvg} ml (Goal ${hydrationGoal} ml)`,
      '',
      '--- Personal Records ---',
      ...(personalRecords.length > 0
        ? personalRecords.map(
            (pr) =>
              `${pr.exerciseName} (${pr.category}): ${pr.maxWeight} ${unit} x ${pr.bestRepsAtMaxWeight} | Est 1RM: ${pr.estimated1RM} ${unit} (${pr.achievedDateKey})`
          )
        : ['No weighted personal records logged yet.']),
      '',
      '--- Volume by Muscle Category ---',
      ...(volumeByCategory.length > 0
        ? volumeByCategory.map(
            (c) => `${c.category}: ${c.volume} ${unit} across ${c.sets} completed sets`
          )
        : ['No category volume recorded yet.']),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fittrack-report-${last7Keys[last7Keys.length - 1]}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const [shareOpen, setShareOpen] = useState(false);

  const streakDays = useMemo(() => computeWorkoutStreakDays(workouts), [workouts]);
  const weeklyVolumeTotal = useMemo(
    () => Math.round(weeklyWorkouts.reduce((acc, d) => acc + d.volume, 0)),
    [weeklyWorkouts]
  );
  const totalAllTimeVolume = useMemo(
    () => Math.round(workouts.reduce((acc, w) => acc + (w.totalVolume || 0), 0)),
    [workouts]
  );

  const progressSharePayload = useMemo<ShareCardPayload>(
    () => ({
      kind: 'progress',
      headline: 'Weekly Training Progress',
      subtitle: `${workouts.length} logged ${workouts.length === 1 ? 'session' : 'sessions'} · ${personalRecords.length} personal records tracked`,
      athleteName: profile?.displayName || 'Athlete',
      dateLabel: formatDateKey(),
      primaryMetricValue: `${(weeklyVolumeTotal > 0 ? weeklyVolumeTotal : totalAllTimeVolume).toLocaleString()} ${unit}`,
      primaryMetricLabel: weeklyVolumeTotal > 0 ? '7-Day Total Volume' : 'All-Time Volume',
      streakDays,
      stats: [
        { label: 'Workouts', value: String(workouts.length) },
        { label: 'PRs Logged', value: String(personalRecords.length) },
        {
          label: '7d Hydration',
          value: hydration7DayAvg > 0 ? `${(hydration7DayAvg / 1000).toFixed(1)}L` : '—',
        },
      ],
      highlights: personalRecords
        .slice(0, 4)
        .map(
          (pr) =>
            `${pr.exerciseName} — ${pr.maxWeight} ${unit} × ${pr.bestRepsAtMaxWeight} (Est 1RM: ${pr.estimated1RM} ${unit})`
        ),
      activeDayDots: weeklyWorkouts.map((d) => d.workouts > 0),
    }),
    [
      workouts.length,
      personalRecords,
      profile?.displayName,
      weeklyVolumeTotal,
      totalAllTimeVolume,
      unit,
      streakDays,
      hydration7DayAvg,
      weeklyWorkouts,
    ]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Progress</h1>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
            Basic charts are always free · Advanced analytics & detailed reports unlock with verified Pro
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="w-4 h-4" />
            Share Progress
          </Button>
          <Button
            variant={hasDetailedReports ? 'primary' : 'secondary'}
            size="md"
            onClick={handleExportReport}
          >
            {hasDetailedReports ? <Download className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {hasDetailedReports ? 'Export Detailed Report' : 'Unlock Detailed Reports'}
          </Button>
        </div>
      </div>

      {/* Free Basic Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold">7-Day Training Volume</h2>
            <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
              Total tonnage lifted per day ({unit})
            </p>
          </div>
          {workouts.length === 0 ? (
            <EmptyState
              title="No workout volume recorded"
              description="Log a workout session to chart your training output."
              actionLabel="Log Workout"
              onAction={() => setActiveTab('workout')}
            />
          ) : (
            <div className="grid grid-cols-7 gap-2 items-end h-44 pt-3">
              {weeklyWorkouts.map((day) => {
                const pct = day.volume > 0 ? Math.max(12, Math.round((day.volume / maxWeeklyVol) * 100)) : 5;
                return (
                  <div key={day.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono text-[10px] tabular-nums text-[#556961] dark:text-[#8FA39B]">
                      {day.volume > 0 ? day.volume : '—'}
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg ${
                          day.volume > 0
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : 'bg-black/[0.06] dark:bg-white/[0.07]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-[#556961] dark:text-[#8FA39B]">{day.dayLabel}</span>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold">7-Day Calorie Intake</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Daily logged intake vs {profile?.calorieGoal ?? 2200} kcal target · Avg active hydration{' '}
                <span className="font-mono tabular-nums">{hydration7DayAvg} ml</span>
              </p>
            </div>
          </div>

          {meals.length === 0 ? (
            <EmptyState
              title="No meals logged yet"
              description="Track breakfast, lunch, dinner, or snacks to visualize your 7-day nutrition consistency."
              actionLabel="Open Nutrition"
              onAction={() => setActiveTab('nutrition')}
            />
          ) : (
            <div className="grid grid-cols-7 gap-2 items-end h-44 pt-3">
              {nutrition7Day.map((d) => {
                const kcal = d.summary.totalCalories;
                const pct = kcal > 0 ? Math.max(10, Math.round((kcal / maxCalories) * 100)) : 5;
                return (
                  <div key={d.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono text-[10px] tabular-nums text-[#556961] dark:text-[#8FA39B]">
                      {kcal > 0 ? kcal : '—'}
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg ${
                          kcal > 0
                            ? 'bg-teal-500 dark:bg-[#6EE7B7]'
                            : 'bg-black/[0.06] dark:bg-white/[0.07]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[#556961] dark:text-[#8FA39B]">
                      {d.short}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Personal Records Summary (Free) */}
      <SurfaceCard className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold">Personal Records</h2>
            <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
              Highest completed load and Epley estimated 1RM per movement
            </p>
          </div>
          <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        </div>

        {personalRecords.length === 0 ? (
          <EmptyState
            title="No personal records yet"
            description="Complete weighted sets inside a workout session to automatically populate your PR leaderboard."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#556961] dark:text-[#8FA39B] border-b border-black/[0.08] dark:border-white/[0.08]">
                  <th className="py-2.5 pr-4 font-medium">Exercise</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 text-right font-medium">Max Lift</th>
                  <th className="py-2.5 px-3 text-right font-medium">Est. 1RM</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {personalRecords.slice(0, 8).map((pr) => (
                  <tr key={pr.exerciseId}>
                    <td className="py-3 pr-4 font-medium">{pr.exerciseName}</td>
                    <td className="py-3 px-3 text-xs text-[#556961] dark:text-[#8FA39B]">
                      {pr.category}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {pr.maxWeight} {unit} × {pr.bestRepsAtMaxWeight}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      {pr.estimated1RM} {unit}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-xs tabular-nums text-[#556961] dark:text-[#8FA39B]">
                      {pr.achievedDateKey}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Advanced Analytics Section (Server-verified Pro) */}
      <SurfaceCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">
              Advanced Muscle Distribution & Overload Trend
            </h2>
            <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
              FitTrack Pro feature · Server-verified subscription required
            </p>
          </div>
          {!hasAdvancedAnalytics && (
            <Button variant="primary" size="sm" onClick={() => setSettingsOpen(true)}>
              <Lock className="w-3.5 h-3.5" />
              Upgrade to Pro
            </Button>
          )}
        </div>

        {!hasAdvancedAnalytics ? (
          <div className="rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold">
                Unlock muscle-group volume balance and per-lift 1RM progression
              </div>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Your core workout, nutrition, and hydration records are always free and never locked.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
              View Plans
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Volume by Muscle Category</h3>
              {volumeByCategory.length === 0 ? (
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Log workouts to analyze volume distribution across muscle groups.
                </p>
              ) : (
                volumeByCategory.map((item) => (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.category}</span>
                      <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                        {item.volume.toLocaleString()} {unit} · {item.sets} sets
                      </span>
                    </div>
                    <ProgressBar percent={Math.round((item.volume / maxCategoryVol) * 100)} />
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  Estimated 1RM Progression
                </h3>
                {loggedExercises.length > 0 && (
                  <select
                    aria-label="Select exercise for 1RM progression"
                    value={activeExerciseId}
                    onChange={(e) => setSelectedExerciseId(e.target.value)}
                    className="min-h-[36px] rounded-lg bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-2.5 text-xs"
                  >
                    {loggedExercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {exerciseProgression.length === 0 ? (
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Complete weighted sessions to track estimated 1RM progression over time.
                </p>
              ) : (
                <div className="space-y-2">
                  {exerciseProgression.slice(-6).map((pt, i) => (
                    <div
                      key={`${pt.dateKey}-${i}`}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-black/[0.06] dark:border-white/[0.06]"
                    >
                      <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                        {pt.dateKey}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {pt.est1RM} {unit} est. 1RM
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SurfaceCard>

      <ShareProgressModal
        open={shareOpen}
        payload={progressSharePayload}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
