import React, { useMemo, useState } from 'react';
import { Check, Flag, Plus, Trophy, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { COMMUNITY_CHALLENGES } from '../data/challenges';
import { computeChallengeMetrics } from '../utils/challengeMath';
import { formatDateKey } from '../utils/workoutMath';
import { Button, EmptyState, ProgressBar, SurfaceCard } from './ui/DesignSystem';

type ChallengeFilter = 'all' | 'joined' | 'completed';

export function ChallengesSection() {
  const {
    profile,
    workouts,
    meals,
    hydration,
    habitsByDate,
    challenges,
    joinChallenge,
    toggleChallengeCheckIn,
    leaveChallenge,
  } = useApp();

  const [filter, setFilter] = useState<ChallengeFilter>('all');
  const todayKey = useMemo(() => formatDateKey(), []);

  const enrollmentById = useMemo(() => {
    const map = new Map<string, (typeof challenges)[number]>();
    for (const item of challenges) {
      map.set(item.challengeId, item);
    }
    return map;
  }, [challenges]);

  const trackedData = useMemo(
    () => ({ profile, workouts, meals, hydration, habitsByDate }),
    [profile, workouts, meals, hydration, habitsByDate]
  );

  const enriched = useMemo(() => {
    const items = COMMUNITY_CHALLENGES.map((def) => {
      const enrollment = enrollmentById.get(def.id);
      const metrics = computeChallengeMetrics(def, enrollment, trackedData);
      return { def, enrollment, metrics };
    });

    // Surface active joined challenges first so progress stays front and center
    return items.sort((a, b) => Number(b.metrics.joined) - Number(a.metrics.joined));
  }, [enrollmentById, trackedData]);

  const joinedCount = useMemo(() => enriched.filter((c) => c.metrics.joined).length, [enriched]);
  const completedCount = useMemo(
    () => enriched.filter((c) => c.metrics.joined && c.metrics.isCompleted).length,
    [enriched]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'joined') return enriched.filter((c) => c.metrics.joined);
    if (filter === 'completed') return enriched.filter((c) => c.metrics.joined && c.metrics.isCompleted);
    return enriched;
  }, [enriched, filter]);

  return (
    <SurfaceCard className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold tracking-tight">Challenges</h2>
          </div>
          <p className="mt-1 text-xs text-[#556961] dark:text-[#8FA39B]">
            Join community-driven fitness goals and track daily progress ·{' '}
            <span className="font-mono tabular-nums">
              {joinedCount} active{completedCount > 0 ? ` · ${completedCount} completed` : ''}
            </span>
          </p>
        </div>

        {/* Interactive segmented filter tabs */}
        <div
          role="tablist"
          aria-label="Filter challenges"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] self-start sm:self-auto"
        >
          {(
            [
              { id: 'all', label: `All (${COMMUNITY_CHALLENGES.length})` },
              { id: 'joined', label: `Joined (${joinedCount})` },
              { id: 'completed', label: `Completed (${completedCount})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1B2321] text-[#0D1412] dark:text-white shadow-xs'
                    : 'text-[#556961] dark:text-[#8FA39B] hover:text-[#0D1412] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          title={filter === 'completed' ? 'No completed challenges yet' : 'No joined challenges yet'}
          description={
            filter === 'completed'
              ? 'Keep logging daily check-ins on your active challenges to unlock completions here.'
              : 'Pick a community goal like 10k Steps Daily or the 30-Day Plank Challenge to start tracking.'
          }
          actionLabel="Browse All Challenges"
          onAction={() => setFilter('all')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleItems.map(({ def, enrollment, metrics }) => {
            const manualCheckedToday = Boolean(enrollment?.completedDateKeys.includes(todayKey));
            return (
              <div
                key={def.id}
                className={`rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  metrics.joined
                    ? 'bg-emerald-600/[0.06] dark:bg-emerald-500/[0.07] border border-emerald-600/25 dark:border-emerald-400/20'
                    : 'bg-[#F4F7F6] dark:bg-[#0E1312] border border-black/[0.06] dark:border-white/[0.06]'
                }`}
              >
                <div className="space-y-2">
                  {/* Clean unboxed metadata kicker */}
                  <div className="flex items-center justify-between gap-2 text-xs text-[#556961] dark:text-[#8FA39B]">
                    <span className="truncate">
                      {def.category} · {def.durationDays}-day goal
                      {def.autoTrackSource ? ' · Auto-sync' : ''}
                    </span>
                    {metrics.joined && (
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {metrics.isCompleted ? 'Completed' : 'Joined'}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-display text-base font-semibold leading-snug">
                      {def.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#4C6058] dark:text-[#96ABA3] leading-relaxed">
                      {def.summary}
                    </p>
                  </div>
                </div>

                {metrics.joined ? (
                  <div className="space-y-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold tabular-nums text-[#0D1412] dark:text-white">
                          {metrics.completedCount} / {metrics.targetCount} {def.unitLabel}
                        </span>
                        <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                          {metrics.percent}%
                          {metrics.streakDays > 0 ? ` · ${metrics.streakDays}d streak` : ''}
                        </span>
                      </div>
                      <ProgressBar
                        percent={metrics.percent}
                        tone={metrics.isCompleted ? 'mint' : 'emerald'}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {metrics.autoQualifiedToday && !manualCheckedToday ? (
                        <div className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Synced Today</span>
                        </div>
                      ) : (
                        <Button
                          variant={metrics.checkedInToday ? 'secondary' : 'primary'}
                          size="sm"
                          onClick={() => void toggleChallengeCheckIn(def.id, todayKey)}
                          className="flex-1 min-w-0"
                        >
                          {metrics.checkedInToday ? (
                            <>
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>Done Today</span>
                            </>
                          ) : (
                            <>
                              <Flag className="w-3.5 h-3.5 shrink-0" />
                              <span>Log Today</span>
                            </>
                          )}
                        </Button>
                      )}

                      <button
                        type="button"
                        onClick={() => void leaveChallenge(def.id)}
                        aria-label={`Leave ${def.title}`}
                        title={`Leave ${def.title}`}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl text-xs font-medium text-[#556961] dark:text-[#8FA39B] hover:text-red-700 dark:hover:text-red-300 hover:bg-red-500/10 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="sr-only">Leave</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                    <span className="text-xs text-[#556961] dark:text-[#8FA39B] truncate">
                      {def.dailyTargetLabel}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void joinChallenge(def.id)}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Join</span>
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SurfaceCard>
  );
}
