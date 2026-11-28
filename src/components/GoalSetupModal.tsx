import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Droplets,
  Flame,
  Scale,
  Target,
} from 'lucide-react';
import {
  ActivityLevel,
  calculatePersonalizedTargets,
  FitnessGoal,
  MacroCalculatorInput,
} from '../utils/macroCalculator';
import { Button, ErrorBanner, FieldInput, FitTrackLogo, ModalSheet, SurfaceCard } from './ui/DesignSystem';

const GOAL_OPTIONS: {
  id: FitnessGoal;
  title: string;
  tag: string;
  description: string;
}[] = [
  {
    id: 'fat_loss',
    title: 'Fat Loss',
    tag: 'Lean Deficit (-18%)',
    description: 'Sustainable calorie deficit with elevated protein (2.0 g/kg) to preserve lean muscle.',
  },
  {
    id: 'muscle_gain',
    title: 'Muscle Gain',
    tag: 'Lean Surplus (+12%)',
    description: 'Controlled surplus paired with high carbohydrates and 1.8 g/kg protein for strength.',
  },
  {
    id: 'recomposition',
    title: 'Body Recomposition',
    tag: 'Maintenance + High Protein',
    description: 'Maintenance calories with 2.0 g/kg protein to build strength while tightening body composition.',
  },
];

const ACTIVITY_OPTIONS: {
  id: ActivityLevel;
  title: string;
  desc: string;
}[] = [
  { id: 'sedentary', title: 'Sedentary', desc: 'Desk job, minimal planned exercise (< 5k steps/day)' },
  { id: 'light', title: 'Lightly Active', desc: 'Light training 1–3 days/week or 6–8k daily steps' },
  { id: 'moderate', title: 'Moderately Active', desc: 'Structured workouts 3–5 days/week' },
  { id: 'active', title: 'Very Active', desc: 'Hard training 5–6 days/week or physically active work' },
  { id: 'very_active', title: 'Athlete / Intense', desc: 'Twice-daily sessions or endurance + strength workload' },
];

export interface GoalSetupResult {
  inputs: MacroCalculatorInput;
  targets: {
    calorieGoal: number;
    proteinGoalG: number;
    carbsGoalG: number;
    fatGoalG: number;
    hydrationGoalMl: number;
  };
  displayName?: string;
}

interface GoalSetupWizardBodyProps {
  initialInputs?: MacroCalculatorInput;
  initialDisplayName?: string;
  showNameField?: boolean;
  onComplete: (result: GoalSetupResult) => Promise<void>;
  onSkip?: () => void;
  submitLabel?: string;
}

function GoalSetupWizardBody({
  initialInputs,
  initialDisplayName,
  showNameField = false,
  onComplete,
  onSkip,
  submitLabel = 'Save Personalized Targets',
}: GoalSetupWizardBodyProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [goal, setGoal] = useState<FitnessGoal>(initialInputs?.goal ?? 'recomposition');
  const [weightKg, setWeightKg] = useState<string>(String(initialInputs?.weightKg ?? 72));
  const [heightCm, setHeightCm] = useState<string>(String(initialInputs?.heightCm ?? 172));
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    initialInputs?.activityLevel ?? 'moderate'
  );
  const [displayName, setDisplayName] = useState<string>(initialDisplayName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedWeight = Number(weightKg);
  const parsedHeight = Number(heightCm);

  const targets = useMemo(
    () =>
      calculatePersonalizedTargets({
        goal,
        weightKg: Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 72,
        heightCm: Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : 172,
        activityLevel,
      }),
    [goal, parsedWeight, parsedHeight, activityLevel]
  );

  const handleNext = () => {
    setError(null);
    if (step === 2) {
      if (!Number.isFinite(parsedWeight) || parsedWeight < 35 || parsedWeight > 250) {
        setError('Enter a valid body weight between 35 kg and 250 kg.');
        return;
      }
      if (!Number.isFinite(parsedHeight) || parsedHeight < 120 || parsedHeight > 230) {
        setError('Enter a valid height between 120 cm and 230 cm.');
        return;
      }
    }
    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await onComplete({
        inputs: {
          goal,
          weightKg: Math.min(250, Math.max(35, Math.round(parsedWeight || 72))),
          heightCm: Math.min(230, Math.max(120, Math.round(parsedHeight || 172))),
          activityLevel,
        },
        targets: {
          calorieGoal: targets.calorieGoal,
          proteinGoalG: targets.proteinGoalG,
          carbsGoalG: targets.carbsGoalG,
          fatGoalG: targets.fatGoalG,
          hydrationGoalMl: targets.hydrationGoalMl,
        },
        displayName: showNameField ? displayName.trim() || undefined : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save personalized targets.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Step Progress Indicator */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {[
            { num: 1, label: 'Goal', icon: Target },
            { num: 2, label: 'Body Stats', icon: Scale },
            { num: 3, label: 'Activity & Plan', icon: Activity },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <div
                key={item.num}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${
                  active
                    ? 'bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                    : done
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#6B8078] dark:text-[#788D85]'
                }`}
              >
                <span className="font-mono">{done ? '✓' : `0${item.num}`}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </div>
            );
          })}
        </div>
        <span className="font-mono text-xs text-[#556961] dark:text-[#8FA39B]">
          Step {step} of 3
        </span>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* STEP 1: GOAL */}
      {step === 1 && (
        <div className="space-y-3.5">
          {showNameField && (
            <FieldInput
              id="goal-setup-name"
              label="Display name (optional)"
              placeholder="e.g. Aarav or Alex"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
            />
          )}

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
              What is your primary training goal?
            </div>
            <div className="space-y-2.5">
              {GOAL_OPTIONS.map((opt) => {
                const selected = goal === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGoal(opt.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-emerald-600/10 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400'
                        : 'bg-[#F3F6F5] dark:bg-[#0D1211] border-black/10 dark:border-white/10 hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold">{opt.title}</span>
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {opt.tag}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#556961] dark:text-[#8FA39B] leading-relaxed">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: WEIGHT & HEIGHT */}
      {step === 2 && (
        <div className="space-y-4">
          <p className="text-xs text-[#556961] dark:text-[#8FA39B] leading-relaxed">
            Used strictly to estimate your daily calorie expenditure, protein intake, and hydration target. You can adjust any target manually anytime.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldInput
              id="macro-weight-kg"
              label="Body Weight (kg)"
              type="number"
              min={35}
              max={250}
              step="0.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              hint="Range: 35–250 kg"
            />
            <FieldInput
              id="macro-height-cm"
              label="Height (cm)"
              type="number"
              min={120}
              max={230}
              step="1"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              hint="Range: 120–230 cm"
            />
          </div>

          <div className="rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8 p-4 flex items-center justify-between gap-3 text-xs">
            <span className="text-[#556961] dark:text-[#8FA39B]">
              Estimated daily maintenance (TDEE)
            </span>
            <span className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">
              ~{targets.estimatedTdee.toLocaleString()} kcal/day
            </span>
          </div>
        </div>
      )}

      {/* STEP 3: ACTIVITY LEVEL & LIVE TARGET PREVIEW */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
              Select your weekly activity level
            </div>
            <div className="space-y-2">
              {ACTIVITY_OPTIONS.map((opt) => {
                const selected = activityLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActivityLevel(opt.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-emerald-600/10 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400'
                        : 'bg-[#F3F6F5] dark:bg-[#0D1211] border-black/10 dark:border-white/10 hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{opt.title}</div>
                      <div className="text-[11px] text-[#556961] dark:text-[#8FA39B] truncate">
                        {opt.desc}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Calculated Dynamic Targets Preview */}
          <div className="rounded-xl bg-[#0D1311] text-[#F3F7F5] border border-emerald-500/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider font-mono">
                Your Personalized Daily Targets
              </span>
              <span className="text-[11px] text-[#8FA39B]">Estimated · Editable</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-2.5 rounded-lg bg-white/[0.05]">
                <div className="text-[10px] text-[#8FA39B] flex items-center gap-1">
                  <Flame className="w-3 h-3 text-emerald-400" /> Calories
                </div>
                <div className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {targets.calorieGoal}
                </div>
                <div className="text-[10px] text-[#8FA39B]">kcal</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.05]">
                <div className="text-[10px] text-[#8FA39B]">Protein</div>
                <div className="font-mono text-base font-bold tabular-nums text-emerald-300 mt-0.5">
                  {targets.proteinGoalG}g
                </div>
                <div className="text-[10px] text-[#8FA39B]">daily</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.05]">
                <div className="text-[10px] text-[#8FA39B]">Carbs</div>
                <div className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {targets.carbsGoalG}g
                </div>
                <div className="text-[10px] text-[#8FA39B]">daily</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.05]">
                <div className="text-[10px] text-[#8FA39B]">Fat</div>
                <div className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {targets.fatGoalG}g
                </div>
                <div className="text-[10px] text-[#8FA39B]">daily</div>
              </div>
              <div className="col-span-2 sm:col-span-1 p-2.5 rounded-lg bg-white/[0.05]">
                <div className="text-[10px] text-[#8FA39B] flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-emerald-400" /> Water
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-emerald-300 mt-0.5">
                  {(targets.hydrationGoalMl / 1000).toFixed(2)}L
                </div>
                <div className="text-[10px] text-[#8FA39B]">{targets.hydrationGoalMl} ml</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3 pt-3 border-t border-black/[0.08] dark:border-white/[0.08]">
        {step > 1 ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
        ) : onSkip ? (
          <Button variant="ghost" size="md" onClick={onSkip}>
            Skip for now
          </Button>
        ) : (
          <div />
        )}

        {step < 3 ? (
          <Button variant="primary" size="md" onClick={handleNext}>
            Continue
            <ArrowRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button variant="primary" size="md" loading={saving} onClick={() => void handleSave()}>
            <Check className="w-4 h-4" />
            {submitLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

interface GoalSetupModalProps {
  open: boolean;
  onClose: () => void;
  initialInputs?: MacroCalculatorInput;
  onSave: (result: GoalSetupResult) => Promise<void>;
}

export function GoalSetupModal({
  open,
  onClose,
  initialInputs,
  onSave,
}: GoalSetupModalProps) {
  return (
    <ModalSheet
      open={open}
      title="Dynamic Macro & Hydration Calculator"
      subtitle="3-step setup to personalize your daily calorie, macro, and water goals"
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <GoalSetupWizardBody
        initialInputs={initialInputs}
        onComplete={async (res) => {
          await onSave(res);
          onClose();
        }}
        submitLabel="Apply Personalized Goals"
      />
    </ModalSheet>
  );
}

interface FirstTimeGoalOnboardingCardProps {
  initialInputs?: MacroCalculatorInput;
  initialDisplayName?: string;
  onSave: (result: GoalSetupResult) => Promise<void>;
  onSkip: () => void;
}

export function FirstTimeGoalOnboardingCard({
  initialInputs,
  initialDisplayName,
  onSave,
  onSkip,
}: FirstTimeGoalOnboardingCardProps) {
  return (
    <div className="min-h-screen bg-[#F7F9F8] dark:bg-[#090C0B] text-[#0D1412] dark:text-[#F3F7F5] flex items-center justify-center p-4 sm:p-8">
      <SurfaceCard className="w-full max-w-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <FitTrackLogo size={40} />
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold">
                Personalize your FitTrack AI goals
              </h1>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Quick 3-step calculator to set your daily calories, protein, carbs, fat, and hydration.
              </p>
            </div>
          </div>
        </div>

        <GoalSetupWizardBody
          initialInputs={initialInputs}
          initialDisplayName={initialDisplayName}
          showNameField
          onComplete={onSave}
          onSkip={onSkip}
          submitLabel="Save Targets & Enter Dashboard"
        />
      </SurfaceCard>
    </div>
  );
}
