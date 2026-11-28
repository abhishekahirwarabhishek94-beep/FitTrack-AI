import React, { useMemo, useRef, useState } from 'react';
import { Bot, Lock, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { FREE_AI_HISTORY_LIMIT } from '../utils/subscriptionLogic';
import { computePersonalRecords, formatDateKey } from '../utils/workoutMath';
import { summarizeDailyNutrition, summarizeHydration } from '../utils/nutritionMath';
import { LegalDisclaimerModal } from './LegalDisclaimerModal';
import { Button, ErrorBanner, SurfaceCard } from './ui/DesignSystem';

interface CoachingPreset {
  id: string;
  topic: string;
  label: string;
  prompt: string;
  proOnly?: boolean;
}

const COACHING_PRESETS: CoachingPreset[] = [
  {
    id: 'explain',
    topic: 'Exercise Explanation',
    label: 'Exercise form breakdown',
    prompt: 'Explain proper form, breathing, and common mistakes for Romanian Deadlifts.',
  },
  {
    id: 'beginner',
    topic: 'Beginner Workout',
    label: 'Beginner full-body starter',
    prompt: 'Suggest a safe, balanced 3-day beginner full-body workout with sets, reps, and rest times.',
  },
  {
    id: 'schedule',
    topic: 'Workout Schedule Generation',
    label: 'Custom weekly schedule',
    prompt: 'Generate a structured 4-day Upper/Lower weekly workout schedule tailored to my preferences.',
    proOnly: true,
  },
  {
    id: 'recovery',
    topic: 'Recovery Education',
    label: 'Recovery & soreness guide',
    prompt: 'Explain evidence-based recovery habits between strength sessions (sleep, deloads, and soreness).',
  },
  {
    id: 'nutrition',
    topic: 'Nutrition Education',
    label: 'Protein & meal timing',
    prompt: 'Explain practical, sustainable daily protein and carbohydrate habits to support strength training.',
  },
  {
    id: 'summary',
    topic: 'Fitness History Summary',
    label: 'Summarize my tracked logs',
    prompt: 'Review my actual tracked workout, nutrition, and hydration records and highlight 2 actionable next steps.',
  },
];

export function AICoachView() {
  const {
    profile,
    workouts,
    meals,
    hydration,
    coachMessages,
    coachMessagesUsedToday,
    coachMessagesRemainingToday,
    coachDailyLimit,
    appendCoachMessages,
    recordCoachMessageUsage,
    clearCoachHistory,
    updateProfileSettings,
    canUseFeature,
    setSettingsOpen,
  } = useApp();

  const [input, setInput] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('General Coaching');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const dailyLimitReached = coachMessagesRemainingToday <= 0;
  const consentGranted = Boolean(profile?.aiContextConsent);
  const hasExtendedHistory = canUseFeature('extended_ai_history');
  const hasCustomPlans = canUseFeature('custom_ai_plans');

  const visibleMessages = useMemo(() => {
    if (hasExtendedHistory) return coachMessages;
    return coachMessages.slice(-FREE_AI_HISTORY_LIMIT);
  }, [coachMessages, hasExtendedHistory]);

  const hiddenHistoryCount = Math.max(0, coachMessages.length - visibleMessages.length);

  // Build strictly factual, non-fabricated structured context ONLY when user opted in
  const buildTrackedContext = () => {
    const todayKey = formatDateKey();
    const todayNutrition = summarizeDailyNutrition(meals, todayKey);
    const todayHydration = summarizeHydration(
      hydration,
      todayKey,
      profile?.hydrationGoalMl ?? 2500
    );
    const prs = computePersonalRecords(workouts).slice(0, 6);

    return {
      profilePreferences: {
        experienceLevel: profile?.experienceLevel ?? 'beginner',
        equipment: profile?.equipment ?? ['full_gym'],
        workoutDaysPerWeek: profile?.workoutDaysPerWeek ?? 4,
        preferredSplit: profile?.preferredSplit ?? 'Upper / Lower',
        weightUnit: profile?.weightUnit ?? 'kg',
      },
      trackedWorkoutsCount: workouts.length,
      recentWorkouts: workouts.slice(0, 5).map((w) => ({
        dateKey: w.dateKey,
        title: w.title,
        completedSets: w.completedSets,
        totalVolume: w.totalVolume,
        exercises: w.exercises.map((e) => e.exerciseName),
      })),
      personalRecords: prs.map((p) => ({
        exercise: p.exerciseName,
        maxWeight: p.maxWeight,
        reps: p.bestRepsAtMaxWeight,
        estimated1RM: p.estimated1RM,
      })),
      todayNutrition: {
        dateKey: todayKey,
        entriesLogged: todayNutrition.entryCount,
        totalCalories: todayNutrition.totalCalories,
        proteinG: todayNutrition.totalProteinG,
        carbsG: todayNutrition.totalCarbsG,
        fatG: todayNutrition.totalFatG,
        estimatedEntries: todayNutrition.estimatedCount,
      },
      todayHydration: {
        totalMl: todayHydration.totalMl,
        goalMl: todayHydration.goalMl,
        percent: todayHydration.percent,
      },
    };
  };

  const sendMessage = async (messageText: string, topicOverride?: string) => {
    const trimmed = messageText.trim();
    if (!trimmed || sending) return;

    if (dailyLimitReached) {
      setError(
        `Daily AI Coach limit reached (${coachDailyLimit}/${coachDailyLimit} messages used today). Your limit resets tomorrow — all workout, nutrition, and hydration tracking remains unlimited.`
      );
      return;
    }

    const topic = topicOverride ?? selectedTopic;
    setError(null);
    setSending(true);
    setInput('');

    try {
      const response = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          topic,
          consentGranted,
          trackedContext: consentGranted ? buildTrackedContext() : undefined,
          history: visibleMessages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'FitTrack AI Coach is unavailable right now.');
      }

      await recordCoachMessageUsage();
      await appendCoachMessages([
        {
          role: 'user',
          content: trimmed,
          topic,
          usedTrackedContext: consentGranted,
        },
        {
          role: 'assistant',
          content: String(data.reply),
          topic,
          usedTrackedContext: Boolean(data.usedTrackedContext),
        },
      ]);

      window.setTimeout(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach FitTrack AI Coach.');
    } finally {
      setSending(false);
    }
  };

  const handlePresetClick = (preset: CoachingPreset) => {
    if (preset.proOnly && !hasCustomPlans) {
      setSettingsOpen(true);
      return;
    }
    setSelectedTopic(preset.topic);
    void sendMessage(preset.prompt, preset.topic);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            FitTrack AI Coach
          </h1>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
            Powered by Gemini · Educational coaching only, never medical diagnosis
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`px-3 py-1.5 rounded-xl border text-xs font-mono tabular-nums ${
              dailyLimitReached
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                : coachMessagesRemainingToday <= 4
                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-200'
                  : 'bg-[#F3F6F5] dark:bg-[#131817] border-black/10 dark:border-white/10 text-[#3A4C45] dark:text-[#A9BCB5]'
            }`}
          >
            {coachMessagesUsedToday} / {coachDailyLimit} daily messages
          </div>
          {coachMessages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void clearCoachHistory()}>
              <Trash2 className="w-4 h-4" />
              Clear Chat
            </Button>
          )}
        </div>
      </div>

      {dailyLimitReached && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          You have used all {coachDailyLimit} AI Coach messages for today. Your daily limit resets
          automatically tomorrow — all workout logging, nutrition, hydration, and progress tracking
          features remain unlimited.
        </div>
      )}

      {/* Explicit Context Permission Card */}
      <SurfaceCard className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div>
            <div className="text-sm font-semibold">
              Share tracked workout, nutrition & hydration data with AI Coach
            </div>
            <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
              {consentGranted
                ? `Permission granted · Sending ${workouts.length} workouts, today's nutrition, and hydration summary when you ask a question.`
                : 'Off by default · AI Coach receives zero personal records and gives general educational guidance only.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={consentGranted}
          aria-label="Share tracked fitness context with AI Coach"
          onClick={() => void updateProfileSettings({ aiContextConsent: !consentGranted })}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            consentGranted
              ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#04130D]'
              : 'bg-[#EEF3F1] dark:bg-[#19211F] text-[#3A4C45] dark:text-[#A9BCB5] border border-black/10 dark:border-white/10'
          }`}
        >
          {consentGranted ? 'Context Shared: ON' : 'Context Shared: OFF'}
        </button>
      </SurfaceCard>

      {/* Coaching Topic Quick Starters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {COACHING_PRESETS.map((preset) => {
          const locked = Boolean(preset.proOnly && !hasCustomPlans);
          return (
            <button
              key={preset.id}
              type="button"
              disabled={sending || dailyLimitReached}
              onClick={() => handlePresetClick(preset)}
              className="text-left p-3.5 rounded-xl bg-white dark:bg-[#131817] border border-black/[0.08] dark:border-white/[0.08] hover:border-emerald-500/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0D1412] dark:text-white">
                  {preset.label}
                </span>
                {locked && <Lock className="w-3.5 h-3.5 text-[#6B8078] shrink-0" />}
              </div>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-1 line-clamp-2">
                {preset.topic}
                {locked ? ' · Pro Plan' : ''}
              </p>
            </button>
          );
        })}
      </div>

      {/* Chat Workspace */}
      <SurfaceCard className="flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 space-y-4 min-h-[340px] max-h-[520px] overflow-y-auto">
          {hiddenHistoryCount > 0 && (
            <div className="rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8 px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <span className="text-[#556961] dark:text-[#8FA39B]">
                {hiddenHistoryCount} older messages archived (Free shows the latest {FREE_AI_HISTORY_LIMIT} messages).
              </span>
              <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
                Unlock Extended History
              </Button>
            </div>
          )}

          {visibleMessages.length === 0 ? (
            <div className="py-12 text-center max-w-md mx-auto space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Bot className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold">Ask FitTrack AI Coach</h2>
              <p className="text-sm text-[#556961] dark:text-[#8FA39B]">
                Pick a topic above or type your question below. Responses clearly separate AI
                suggestions from your actual tracked logs.
              </p>
            </div>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#04130D] font-medium'
                      : 'bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/[0.07] dark:border-white/[0.08] text-[#0D1412] dark:text-[#EAF1EE]'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mb-2">
                      AI Suggestion (Not Medical Advice) ·{' '}
                      {msg.usedTrackedContext
                        ? 'Used your shared tracked context'
                        : 'General guidance only'}
                    </div>
                  )}
                  <div>{msg.content}</div>
                </div>
                <span className="mt-1 text-[11px] text-[#6B8078] dark:text-[#788D85] font-mono tabular-nums px-1">
                  {msg.topic} ·{' '}
                  {new Date(msg.createdAtMs).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start">
              <div className="rounded-2xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/[0.07] dark:border-white/[0.08] px-4 py-3 text-xs text-[#556961] dark:text-[#8FA39B]">
                FitTrack AI Coach is composing a response...
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {error && (
          <div className="px-4 pb-3">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3.5 sm:p-4 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center gap-2.5 bg-white dark:bg-[#131817]"
        >
          <label htmlFor="coach-prompt-input" className="sr-only">
            Ask FitTrack AI Coach a question
          </label>
          <input
            id="coach-prompt-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              dailyLimitReached
                ? `Daily limit reached (${coachDailyLimit}/${coachDailyLimit}) — resets tomorrow`
                : 'Ask about form cues, splits, recovery, or nutrition...'
            }
            maxLength={2000}
            disabled={sending || dailyLimitReached}
            className="flex-1 min-h-[44px] rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-4 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={sending}
            disabled={!input.trim() || dailyLimitReached}
          >
            <Send className="w-4 h-4" />
            Send
          </Button>
        </form>

        <div className="px-4 py-2.5 border-t border-black/[0.06] dark:border-white/[0.06] bg-[#F7F9F8] dark:bg-[#0D1211] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#556961] dark:text-[#8FA39B]">
          <span>AI guidance is for educational fitness purposes only, not medical advice.</span>
          <button
            type="button"
            onClick={() => setDisclaimerOpen(true)}
            className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Privacy &amp; Disclaimer
          </button>
        </div>
      </SurfaceCard>

      <LegalDisclaimerModal
        open={disclaimerOpen}
        onClose={() => setDisclaimerOpen(false)}
      />
    </div>
  );
}
