import React, { useMemo, useState } from 'react';
import {
  Bell,
  Droplets,
  Edit3,
  Plus,
  Search,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { FOOD_REFERENCE_DATABASE } from '../data/foods';
import { FoodReferenceItem, MealCategory, MealEntry } from '../types/fittrack';
import {
  scaleNutritionByServings,
  summarizeDailyNutrition,
  summarizeHydration,
} from '../utils/nutritionMath';
import { formatDateKey, getLastNDaysKeys } from '../utils/workoutMath';
import {
  Button,
  EmptyState,
  ErrorBanner,
  FieldInput,
  FieldSelect,
  ModalSheet,
  ProgressBar,
  ProgressRing,
  SurfaceCard,
} from './ui/DesignSystem';

const MEAL_CATEGORIES: { id: MealCategory; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

export function NutritionView() {
  const {
    profile,
    meals,
    hydration,
    logMealEntry,
    updateMealEntry,
    deleteMealEntry,
    logHydrationEntry,
    deleteHydrationEntry,
    updateProfileSettings,
    setSettingsOpen,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateKey());
  const [section, setSection] = useState<'nutrition' | 'hydration'>('nutrition');

  // Food Search & Add Modal
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'search' | 'manual'>('search');
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedRefFood, setSelectedRefFood] = useState<FoodReferenceItem | null>(null);
  const [refServings, setRefServings] = useState('1');
  const [entryCategory, setEntryCategory] = useState<MealCategory>('lunch');

  // Manual / Edit Food Form
  const [editingMeal, setEditingMeal] = useState<MealEntry | null>(null);
  const [foodName, setFoodName] = useState('');
  const [servingLabel, setServingLabel] = useState('1 serving');
  const [servings, setServings] = useState('1');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [isEstimated, setIsEstimated] = useState(false);
  const [sourceNote, setSourceNote] = useState('Nutrition label');
  const [formError, setFormError] = useState<string | null>(null);

  // Hydration custom entry & goal edit
  const [customWaterMl, setCustomWaterMl] = useState('350');
  const [customWaterLabel, setCustomWaterLabel] = useState('Bottle');
  const [goalEditing, setGoalEditing] = useState(false);
  const [goalInputMl, setGoalInputMl] = useState(String(profile?.hydrationGoalMl ?? 2500));

  const dailySummary = useMemo(
    () => summarizeDailyNutrition(meals, selectedDate),
    [meals, selectedDate]
  );
  const dayMeals = useMemo(
    () => meals.filter((m) => m.dateKey === selectedDate),
    [meals, selectedDate]
  );

  const hydrationGoal = profile?.hydrationGoalMl ?? 2500;
  const hydrationSummary = useMemo(
    () => summarizeHydration(hydration, selectedDate, hydrationGoal),
    [hydration, selectedDate, hydrationGoal]
  );
  const dayHydrationEntries = useMemo(
    () => hydration.filter((h) => h.dateKey === selectedDate),
    [hydration, selectedDate]
  );

  const hydration7Day = useMemo(() => {
    const keys = getLastNDaysKeys(7);
    return keys.map((key) => ({
      dateKey: key,
      short: key.slice(5),
      summary: summarizeHydration(hydration, key, hydrationGoal),
    }));
  }, [hydration, hydrationGoal]);

  const filteredFoods = useMemo(() => {
    const q = foodQuery.trim().toLowerCase();
    if (!q) return FOOD_REFERENCE_DATABASE;
    return FOOD_REFERENCE_DATABASE.filter(
      (f) => f.name.toLowerCase().includes(q) || f.servingLabel.toLowerCase().includes(q)
    );
  }, [foodQuery]);

  const openAddFood = (category: MealCategory = 'lunch', mode: 'search' | 'manual' = 'search') => {
    setEditingMeal(null);
    setEntryCategory(category);
    setModalMode(mode);
    setSelectedRefFood(null);
    setRefServings('1');
    setFoodName('');
    setServingLabel('1 serving');
    setServings('1');
    setCalories('');
    setProteinG('');
    setCarbsG('');
    setFatG('');
    setIsEstimated(false);
    setSourceNote('Entered from product label');
    setFormError(null);
    setFoodModalOpen(true);
  };

  const openEditMeal = (meal: MealEntry) => {
    setEditingMeal(meal);
    setModalMode('manual');
    setEntryCategory(meal.category);
    setFoodName(meal.name);
    setServingLabel(meal.servingLabel);
    setServings(String(meal.servings));
    setCalories(String(meal.calories));
    setProteinG(String(meal.proteinG));
    setCarbsG(String(meal.carbsG));
    setFatG(String(meal.fatG));
    setIsEstimated(meal.isEstimated);
    setSourceNote(meal.sourceNote);
    setFormError(null);
    setFoodModalOpen(true);
  };

  const handleAddReferenceFood = async () => {
    if (!selectedRefFood) return;
    const count = Number(refServings);
    if (!Number.isFinite(count) || count <= 0 || count > 50) {
      setFormError('Enter servings between 0.1 and 50.');
      return;
    }
    const scaled = scaleNutritionByServings(selectedRefFood, count);
    await logMealEntry({
      dateKey: selectedDate,
      category: entryCategory,
      name: selectedRefFood.name,
      servingLabel: selectedRefFood.servingLabel,
      servings: count,
      calories: scaled.calories,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
      isEstimated: true,
      sourceNote: selectedRefFood.sourceNote,
    });
    setFoodModalOpen(false);
  };

  const handleSaveManualFood = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cals = Number(calories);
    const pro = Number(proteinG || 0);
    const carb = Number(carbsG || 0);
    const fat = Number(fatG || 0);
    const srv = Number(servings || 1);

    if (!foodName.trim()) {
      setFormError('Enter a food name.');
      return;
    }
    if (!Number.isFinite(cals) || cals < 0 || cals > 10000) {
      setFormError('Enter valid calories (0–10,000 kcal).');
      return;
    }
    if (!Number.isFinite(srv) || srv <= 0 || srv > 50) {
      setFormError('Servings must be between 0.1 and 50.');
      return;
    }

    if (editingMeal) {
      await updateMealEntry({
        ...editingMeal,
        category: entryCategory,
        name: foodName.trim(),
        servingLabel: servingLabel.trim() || '1 serving',
        servings: srv,
        calories: Math.round(cals),
        proteinG: Math.max(0, Math.round(pro * 10) / 10),
        carbsG: Math.max(0, Math.round(carb * 10) / 10),
        fatG: Math.max(0, Math.round(fat * 10) / 10),
        isEstimated,
        sourceNote: sourceNote.trim() || (isEstimated ? 'User estimate' : 'Nutrition label'),
      });
    } else {
      await logMealEntry({
        dateKey: selectedDate,
        category: entryCategory,
        name: foodName.trim(),
        servingLabel: servingLabel.trim() || '1 serving',
        servings: srv,
        calories: Math.round(cals),
        proteinG: Math.max(0, Math.round(pro * 10) / 10),
        carbsG: Math.max(0, Math.round(carb * 10) / 10),
        fatG: Math.max(0, Math.round(fat * 10) / 10),
        isEstimated,
        sourceNote: sourceNote.trim() || (isEstimated ? 'User estimate' : 'Nutrition label'),
      });
    }
    setFoodModalOpen(false);
  };

  const handleSaveHydrationGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(goalInputMl));
    if (!Number.isFinite(parsed) || parsed < 500 || parsed > 10000) return;
    await updateProfileSettings({ hydrationGoalMl: parsed });
    setGoalEditing(false);
  };

  const calorieGoal = profile?.calorieGoal ?? 2200;
  const proteinGoal = profile?.proteinGoalG ?? 150;
  const carbsGoal = profile?.carbsGoalG ?? 230;
  const fatGoal = profile?.fatGoalG ?? 70;

  return (
    <div className="space-y-6">
      {/* Header + Date + Section Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Nutrition & Hydration
          </h1>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
            Transparent calorie & macro tracking · Estimated values clearly labeled and editable
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="nutrition-date" className="sr-only">
              Select log date
            </label>
            <input
              id="nutrition-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || formatDateKey())}
              className="min-h-[40px] rounded-xl bg-white dark:bg-[#131817] border border-black/10 dark:border-white/10 px-3 text-xs font-mono tabular-nums"
            />
          </div>

          <div
            role="tablist"
            aria-label="Nutrition and hydration modules"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'nutrition'}
              onClick={() => setSection('nutrition')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                section === 'nutrition'
                  ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white'
                  : 'text-[#556961] dark:text-[#8FA39B]'
              }`}
            >
              Nutrition
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'hydration'}
              onClick={() => setSection('hydration')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                section === 'hydration'
                  ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white'
                  : 'text-[#556961] dark:text-[#8FA39B]'
              }`}
            >
              Hydration
            </button>
          </div>
        </div>
      </div>

      {/* NUTRITION MODULE */}
      {section === 'nutrition' && (
        <div className="space-y-5">
          {/* Daily Summary Card */}
          <SurfaceCard className="p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-black/[0.07] dark:border-white/[0.07]">
              <div>
                <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Daily Summary · {selectedDate}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-semibold tabular-nums">
                    {dailySummary.totalCalories.toLocaleString()}
                  </span>
                  <span className="text-sm text-[#556961] dark:text-[#8FA39B]">
                    / {calorieGoal.toLocaleString()} kcal
                  </span>
                </div>
                {dailySummary.estimatedCount > 0 && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    Includes {dailySummary.estimatedCount} estimated reference{' '}
                    {dailySummary.estimatedCount === 1 ? 'entry' : 'entries'} — tap Edit on any row to adjust to your package label.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="md" onClick={() => openAddFood('lunch', 'search')}>
                  <Search className="w-4 h-4" />
                  Search Reference Foods
                </Button>
                <Button variant="secondary" size="md" onClick={() => openAddFood('lunch', 'manual')}>
                  <Plus className="w-4 h-4" />
                  Manual Entry
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Protein</span>
                  <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                    {dailySummary.totalProteinG}g / {proteinGoal}g
                  </span>
                </div>
                <ProgressBar percent={Math.round((dailySummary.totalProteinG / proteinGoal) * 100)} tone="emerald" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Carbohydrates</span>
                  <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                    {dailySummary.totalCarbsG}g / {carbsGoal}g
                  </span>
                </div>
                <ProgressBar percent={Math.round((dailySummary.totalCarbsG / carbsGoal) * 100)} tone="mint" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Fat</span>
                  <span className="font-mono tabular-nums text-[#556961] dark:text-[#8FA39B]">
                    {dailySummary.totalFatG}g / {fatGoal}g
                  </span>
                </div>
                <ProgressBar percent={Math.round((dailySummary.totalFatG / fatGoal) * 100)} tone="amber" />
              </div>
            </div>
          </SurfaceCard>

          {/* Meal Category Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {MEAL_CATEGORIES.map((cat) => {
              const items = dayMeals.filter((m) => m.category === cat.id);
              const catKcal = dailySummary.byCategory[cat.id];
              return (
                <SurfaceCard key={cat.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-semibold">{cat.label}</h2>
                        <p className="font-mono text-xs tabular-nums text-[#556961] dark:text-[#8FA39B]">
                          {catKcal.toLocaleString()} kcal · {items.length}{' '}
                          {items.length === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openAddFood(cat.id, 'search')}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </Button>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-xs text-[#6B8078] dark:text-[#788D85] py-3">
                        Nothing logged for {cat.label.toLowerCase()} on {selectedDate}.
                      </p>
                    ) : (
                      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="py-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{item.name}</div>
                              <div className="text-xs text-[#556961] dark:text-[#8FA39B] font-mono tabular-nums mt-0.5">
                                {item.servings} × {item.servingLabel} · {item.calories} kcal · P{' '}
                                {item.proteinG}g / C {item.carbsG}g / F {item.fatG}g
                              </div>
                              <div className="text-[11px] mt-1 text-[#556961] dark:text-[#8FA39B]">
                                {item.isEstimated ? (
                                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                                    Estimated value
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                    Label-verified
                                  </span>
                                )}
                                {item.sourceNote ? ` · ${item.sourceNote}` : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditMeal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#556961] hover:text-emerald-500 cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteMealEntry(item.id)}
                                aria-label={`Delete ${item.name}`}
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#556961] hover:text-red-500 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        </div>
      )}

      {/* HYDRATION MODULE */}
      {section === 'hydration' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-5">
            <SurfaceCard className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Daily Hydration</h2>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    {selectedDate} · Goal {hydrationGoal.toLocaleString()} ml
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setGoalInputMl(String(hydrationGoal));
                      setGoalEditing((v) => !v);
                    }}
                  >
                    Edit Goal
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSettingsOpen(true)}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Reminders
                  </Button>
                </div>
              </div>

              {goalEditing && (
                <form
                  onSubmit={handleSaveHydrationGoal}
                  className="flex items-end gap-2 p-3.5 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211]"
                >
                  <div className="flex-1">
                    <FieldInput
                      id="hydration-goal-ml"
                      label="Custom daily goal (ml)"
                      type="number"
                      min={500}
                      max={10000}
                      step={50}
                      value={goalInputMl}
                      onChange={(e) => setGoalInputMl(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary" size="md">
                    Save
                  </Button>
                </form>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-6">
                <ProgressRing
                  percent={hydrationSummary.percent}
                  size={132}
                  strokeWidth={10}
                  centerValue={`${hydrationSummary.percent}%`}
                  centerLabel={`${hydrationSummary.totalMl} ml`}
                />
                <div className="flex-1 w-full space-y-3">
                  <div className="text-sm font-medium">Quick add water</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { ml: 250, label: 'Glass' },
                      { ml: 500, label: 'Bottle' },
                      { ml: 750, label: 'Shaker' },
                    ].map((preset) => (
                      <Button
                        key={preset.ml}
                        variant="secondary"
                        size="md"
                        onClick={() =>
                          void logHydrationEntry(preset.ml, preset.label, selectedDate)
                        }
                      >
                        <Droplets className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        +{preset.ml}
                      </Button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const amt = Math.round(Number(customWaterMl));
                      if (!Number.isFinite(amt) || amt <= 0) return;
                      void logHydrationEntry(amt, customWaterLabel || 'Water', selectedDate);
                    }}
                    className="grid grid-cols-12 gap-2 pt-2"
                  >
                    <div className="col-span-5">
                      <label htmlFor="custom-water-ml" className="sr-only">
                        Custom amount in ml
                      </label>
                      <input
                        id="custom-water-ml"
                        type="number"
                        min={10}
                        max={5000}
                        value={customWaterMl}
                        onChange={(e) => setCustomWaterMl(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-3 text-sm font-mono tabular-nums"
                        placeholder="ml"
                      />
                    </div>
                    <div className="col-span-4">
                      <label htmlFor="custom-water-label" className="sr-only">
                        Container label
                      </label>
                      <input
                        id="custom-water-label"
                        value={customWaterLabel}
                        onChange={(e) => setCustomWaterLabel(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-3 text-sm"
                        placeholder="Label"
                      />
                    </div>
                    <div className="col-span-3">
                      <Button type="submit" variant="primary" fullWidth>
                        Add
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </SurfaceCard>

            <SurfaceCard className="p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-base font-semibold">7-Day Hydration History</h3>
              <div className="grid grid-cols-7 gap-2 items-end h-36 pt-2">
                {hydration7Day.map((d) => (
                  <div key={d.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono text-[10px] tabular-nums text-[#556961] dark:text-[#8FA39B]">
                      {d.summary.totalMl > 0 ? `${(d.summary.totalMl / 1000).toFixed(1)}L` : '—'}
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg ${
                          d.summary.goalReached
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : d.summary.totalMl > 0
                              ? 'bg-emerald-600/45 dark:bg-emerald-500/45'
                              : 'bg-black/[0.06] dark:bg-white/[0.07]'
                        }`}
                        style={{ height: `${Math.max(5, d.summary.percent)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[#556961] dark:text-[#8FA39B]">
                      {d.short}
                    </span>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          </div>

          <div className="lg:col-span-6">
            <SurfaceCard className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Hydration Log · {selectedDate}</h2>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  {hydrationSummary.entryCount} entries recorded ·{' '}
                  {hydrationSummary.remainingMl > 0
                    ? `${hydrationSummary.remainingMl} ml left`
                    : 'Target achieved'}
                </p>
              </div>

              {dayHydrationEntries.length === 0 ? (
                <EmptyState
                  title="No water logged for this date"
                  description="Tap +250 ml or +500 ml to record your first drink and start tracking hydration."
                  actionLabel="Log +250 ml Now"
                  onAction={() => void logHydrationEntry(250, 'Glass', selectedDate)}
                />
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {dayHydrationEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium">{entry.label}</div>
                        <div className="text-xs text-[#556961] dark:text-[#8FA39B] font-mono tabular-nums">
                          {new Date(entry.createdAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{entry.amountMl} ml
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteHydrationEntry(entry.id)}
                          aria-label={`Remove ${entry.amountMl} ml ${entry.label} entry`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#556961] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* Food Search / Manual Entry / Edit Modal */}
      <ModalSheet
        open={foodModalOpen}
        title={editingMeal ? 'Edit Food Entry' : 'Log Food'}
        subtitle="Estimated reference values are clearly marked — you can always enter exact package numbers"
        onClose={() => setFoodModalOpen(false)}
      >
        <div className="space-y-4">
          {!editingMeal && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setModalMode('search');
                  setFormError(null);
                }}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium cursor-pointer ${
                  modalMode === 'search'
                    ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white'
                    : 'text-[#556961] dark:text-[#8FA39B]'
                }`}
              >
                Search Reference Foods
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalMode('manual');
                  setFormError(null);
                }}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium cursor-pointer ${
                  modalMode === 'manual'
                    ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white'
                    : 'text-[#556961] dark:text-[#8FA39B]'
                }`}
              >
                Manual Entry
              </button>
            </div>
          )}

          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <FieldSelect
            id="meal-category-select"
            label="Meal category"
            value={entryCategory}
            onChange={(e) => setEntryCategory(e.target.value as MealCategory)}
          >
            {MEAL_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </FieldSelect>

          {modalMode === 'search' && !editingMeal ? (
            <div className="space-y-4">
              <FieldInput
                id="food-ref-search"
                label="Search Indian & whole-food reference list (estimated averages)"
                placeholder="e.g. Roti, Paneer, Dal, Soya Chunks, Poha, Chicken, Oats..."
                value={foodQuery}
                onChange={(e) => setFoodQuery(e.target.value)}
              />

              {selectedRefFood ? (
                <div className="rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-emerald-500/40 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">{selectedRefFood.name}</div>
                      <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                        Base serving: {selectedRefFood.servingLabel} · Estimated reference
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedRefFood(null)}>
                      Change
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
                      Quick serving multiplier
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {['0.5', '1', '1.5', '2', '3'].map((mult) => {
                        const active = Number(refServings) === Number(mult);
                        return (
                          <button
                            key={mult}
                            type="button"
                            onClick={() => setRefServings(mult)}
                            className={`min-h-[38px] rounded-xl font-mono text-xs font-medium border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-600/15 dark:bg-emerald-500/20 border-emerald-600 dark:border-emerald-400 text-emerald-800 dark:text-emerald-300'
                                : 'bg-white dark:bg-[#131817] border-black/10 dark:border-white/10 text-[#3A4C45] dark:text-[#A9BCB5] hover:border-emerald-500/40'
                            }`}
                          >
                            {mult}×
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <FieldInput
                    id="ref-servings"
                    label="Custom servings"
                    type="number"
                    step="any"
                    min="0.1"
                    max="50"
                    value={refServings}
                    onChange={(e) => setRefServings(e.target.value)}
                  />

                  {(() => {
                    const preview = scaleNutritionByServings(
                      selectedRefFood,
                      Number(refServings) || 0
                    );
                    return (
                      <div className="text-xs font-mono tabular-nums text-[#3A4C45] dark:text-[#B9CCC5]">
                        Estimated total: <strong>{preview.calories} kcal</strong> · P{' '}
                        {preview.proteinG}g · C {preview.carbsG}g · F {preview.fatG}g
                      </div>
                    );
                  })()}

                  <Button variant="primary" fullWidth onClick={handleAddReferenceFood}>
                    <Utensils className="w-4 h-4" />
                    Add Estimated Entry to {entryCategory}
                  </Button>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {filteredFoods.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedRefFood(item);
                        setRefServings('1');
                      }}
                      className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] hover:border-emerald-500/40 border border-black/8 dark:border-white/8 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-sm font-medium truncate">{item.name}</div>
                        <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                          {item.servingLabel} · Est. P {item.proteinG}g / C {item.carbsG}g / F{' '}
                          {item.fatG}g
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                        ~{item.calories} kcal
                      </span>
                    </button>
                  ))}
                  {filteredFoods.length === 0 && (
                    <div className="py-6 text-center space-y-2">
                      <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                        No reference match. We never invent nutrition facts for unknown items.
                      </p>
                      <Button variant="secondary" size="sm" onClick={() => setModalMode('manual')}>
                        Switch to Manual Entry
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveManualFood} className="space-y-4" noValidate>
              <FieldInput
                id="manual-food-name"
                label="Food name"
                placeholder="e.g. Turkey Sandwich"
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <FieldInput
                  id="manual-serving-label"
                  label="Serving description"
                  placeholder="e.g. 1 bowl (250g)"
                  value={servingLabel}
                  onChange={(e) => setServingLabel(e.target.value)}
                />
                <FieldInput
                  id="manual-servings"
                  label="Servings"
                  type="number"
                  step="any"
                  min="0.1"
                  max="50"
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <FieldInput
                  id="manual-calories"
                  label="Calories (kcal)"
                  type="number"
                  step="any"
                  min="0"
                  max="10000"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  required
                />
                <FieldInput
                  id="manual-protein"
                  label="Protein (g)"
                  type="number"
                  step="any"
                  min="0"
                  max="500"
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                />
                <FieldInput
                  id="manual-carbs"
                  label="Carbs (g)"
                  type="number"
                  step="any"
                  min="0"
                  max="1000"
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                />
                <FieldInput
                  id="manual-fat"
                  label="Fat (g)"
                  type="number"
                  step="any"
                  min="0"
                  max="500"
                  value={fatG}
                  onChange={(e) => setFatG(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#3A4C45] dark:text-[#A9BCB5] cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={isEstimated}
                  onChange={(e) => setIsEstimated(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Mark values as estimated (unchecked = verified from nutrition label)</span>
              </label>

              <FieldInput
                id="manual-source-note"
                label="Source note (optional)"
                placeholder="e.g. Package label or homemade estimate"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                maxLength={120}
              />

              <Button type="submit" variant="primary" fullWidth>
                {editingMeal ? 'Update Entry' : 'Save Food Entry'}
              </Button>
            </form>
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
