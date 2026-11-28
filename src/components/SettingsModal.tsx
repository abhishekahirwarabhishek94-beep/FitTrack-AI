import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Calculator,
  Check,
  Crown,
  Download,
  FileSpreadsheet,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  buildCsvReport,
  buildJsonBackupPayload,
  triggerFileDownload,
} from '../utils/dataExport';
import { isWithinQuietHours } from '../utils/nutritionMath';
import { formatDateKey } from '../utils/workoutMath';
import {
  Button,
  ErrorBanner,
  FieldInput,
  FieldSelect,
  ModalSheet,
} from './ui/DesignSystem';
import { PWAInstallButton } from './PWAInstallButton';
import { GoalSetupModal } from './GoalSetupModal';
import { LegalDisclaimerModal } from './LegalDisclaimerModal';

type SettingsSection = 'profile' | 'subscription' | 'health' | 'reminders';

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    theme,
    toggleTheme,
    firebaseUser,
    isLocalPreviewMode,
    isCloudSyncEnabled,
    profile,
    workouts,
    routines,
    meals,
    hydration,
    challenges,
    macroInputs,
    habitsByDate,
    reminders,
    healthSync,
    subscription,
    subscriptionLoading,
    isProActive,
    hasDemoData,
    demoRecordCount,
    demoActionLoading,
    loadDemoData,
    clearDemoData,
    updateProfileSettings,
    saveMacroInputs,
    updateDailyHabits,
    updateReminders,
    updateHealthSync,
    verifySandboxPurchase,
    restoreSubscription,
    simulateSubscriptionExpiry,
    signOutUser,
    exitLocalPreviewMode,
  } = useApp();

  const [section, setSection] = useState<SettingsSection>('profile');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [goalCalcOpen, setGoalCalcOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  // Profile form state synced on open
  const [displayName, setDisplayName] = useState(profile?.displayName ?? 'Athlete');
  const [calorieGoal, setCalorieGoal] = useState(String(profile?.calorieGoal ?? 2200));
  const [proteinGoal, setProteinGoal] = useState(String(profile?.proteinGoalG ?? 150));
  const [carbsGoal, setCarbsGoal] = useState(String(profile?.carbsGoalG ?? 230));
  const [fatGoal, setFatGoal] = useState(String(profile?.fatGoalG ?? 70));
  const [hydrationGoal, setHydrationGoal] = useState(String(profile?.hydrationGoalMl ?? 2500));
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(profile?.weightUnit ?? 'kg');
  const [quietStart, setQuietStart] = useState(profile?.quietHoursStart ?? '22:00');
  const [quietEnd, setQuietEnd] = useState(profile?.quietHoursEnd ?? '07:00');
  const [manualStepsInput, setManualStepsInput] = useState(() => {
    const today = habitsByDate[formatDateKey()];
    return String(today?.manualSteps ?? 0);
  });

  useEffect(() => {
    if (!settingsOpen || !profile) return;
    setDisplayName(profile.displayName);
    setCalorieGoal(String(profile.calorieGoal));
    setProteinGoal(String(profile.proteinGoalG));
    setCarbsGoal(String(profile.carbsGoalG));
    setFatGoal(String(profile.fatGoalG));
    setHydrationGoal(String(profile.hydrationGoalMl));
    setWeightUnit(profile.weightUnit);
    setQuietStart(profile.quietHoursStart);
    setQuietEnd(profile.quietHoursEnd);
    const today = habitsByDate[formatDateKey()];
    setManualStepsInput(String(today?.manualSteps ?? 0));
  }, [settingsOpen, profile, habitsByDate]);

  const nowHHMM = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const quietActiveNow = isWithinQuietHours(nowHHMM, quietStart, quietEnd);

  const notificationPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await updateProfileSettings({
        displayName: displayName.trim() || 'Athlete',
        calorieGoal: Math.min(10000, Math.max(1000, Math.round(Number(calorieGoal) || 2200))),
        proteinGoalG: Math.min(500, Math.max(20, Math.round(Number(proteinGoal) || 150))),
        carbsGoalG: Math.min(1000, Math.max(20, Math.round(Number(carbsGoal) || 230))),
        fatGoalG: Math.min(300, Math.max(10, Math.round(Number(fatGoal) || 70))),
        hydrationGoalMl: Math.min(10000, Math.max(500, Math.round(Number(hydrationGoal) || 2500))),
        weightUnit,
      });
      setNotice('Profile and daily targets saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleDownloadJsonBackup = () => {
    setError(null);
    const payload = buildJsonBackupPayload({
      profile,
      workouts,
      meals,
      hydration,
      routines,
      challenges,
      habitsByDate,
    });
    const stamp = formatDateKey();
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `fittrack-ai-backup-${stamp}.json`,
      'application/json;charset=utf-8'
    );
    setNotice(
      `JSON backup downloaded (${workouts.length} workouts, ${meals.length} meals, ${hydration.length} hydration logs, ${routines.length} routines, ${challenges.length} challenges).`
    );
  };

  const handleDownloadCsvReport = () => {
    setError(null);
    const csv = buildCsvReport(workouts, meals, profile?.weightUnit ?? 'kg');
    const stamp = formatDateKey();
    triggerFileDownload(
      csv,
      `fittrack-ai-report-${stamp}.csv`,
      'text/csv;charset=utf-8'
    );
    setNotice(
      `CSV report downloaded (${workouts.length} workouts and ${meals.length} meals exported).`
    );
  };

  const handleToggleDemoData = async () => {
    setError(null);
    setNotice(null);
    try {
      if (hasDemoData) {
        await clearDemoData();
        setNotice('Sample demo entries cleared. Your real logged records remain untouched.');
      } else {
        await loadDemoData();
        setNotice('Loaded 7 days of sample workouts, Indian meals, hydration logs, and active challenges.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update sample demo data.');
    }
  };

  const handleRequestHealthConnect = () => {
    setNotice(null);
    updateHealthSync({
      permissionState: 'unavailable_web',
      lastCheckedIso: new Date().toISOString(),
      platformMessage:
        'Android Health Connect permissions were requested, but this browser environment does not expose the native Android Health Connect API. External steps and exercise sync remain clearly marked unavailable.',
    });
    setNotice('Health Connect availability checked — native Android API unavailable in browser.');
  };

  const handleRevokeHealthConnect = () => {
    updateHealthSync({
      permissionState: 'revoked',
      lastCheckedIso: new Date().toISOString(),
      platformMessage:
        'Health data sync permission has been revoked. No external health telemetry is read or requested.',
    });
    setNotice('Health sync permission revoked.');
  };

  const handleSaveManualSteps = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const steps = Math.min(200000, Math.max(0, Math.round(Number(manualStepsInput) || 0)));
      await updateDailyHabits(formatDateKey(), {
        manualSteps: steps,
        stepsTarget: steps >= 8000,
      });
      setNotice(`Logged ${steps.toLocaleString()} manual steps for today.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save manual steps.');
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setError('Browser notifications are not supported in this runtime.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotice(`Browser notification permission status: ${result}.`);
    } catch {
      setError('Unable to request notification permission in this browser context.');
    }
  };

  const handleSaveQuietHours = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await updateProfileSettings({
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
      });
      setNotice(`Quiet hours updated (${quietStart} – ${quietEnd}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save quiet hours.');
    }
  };

  return (
    <>
    <ModalSheet
      open={settingsOpen}
      title="Settings, Plans & Integrations"
      subtitle={
        isCloudSyncEnabled
          ? `Signed in as ${firebaseUser?.email} · Firestore sync active`
          : firebaseUser && !firebaseUser.emailVerified
            ? `Signed in as ${firebaseUser.email} · Verify email to enable Firestore cloud sync`
            : 'Local device cache mode · Sign in anytime for cloud sync'
      }
      onClose={() => {
        setNotice(null);
        setError(null);
        setSettingsOpen(false);
      }}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] overflow-x-auto"
        >
          {(
            [
              { id: 'profile', label: 'Profile & Theme', icon: User },
              { id: 'subscription', label: 'Freemium & Pro', icon: Crown },
              { id: 'health', label: 'Health Connect', icon: Activity },
              { id: 'reminders', label: 'Reminders & Quiet Hours', icon: Bell },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={section === item.id}
                onClick={() => {
                  setSection(item.id);
                  setNotice(null);
                  setError(null);
                }}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  section === item.id
                    ? 'bg-white dark:bg-[#192220] text-[#0D1412] dark:text-white'
                    : 'text-[#556961] dark:text-[#8FA39B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
        {notice && (
          <div className="rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/25 dark:border-emerald-400/25 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}

        {/* TAB 1: PROFILE & THEME */}
        {section === 'profile' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211]">
              <div>
                <div className="text-sm font-semibold">Appearance</div>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Current theme: {theme === 'dark' ? 'Obsidian Dark' : 'Alabaster Light'}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={toggleTheme}>
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </Button>
            </div>

            <PWAInstallButton variant="card" />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Dynamic Macro &amp; Hydration Calculator</div>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    Recalculate personalized calories, protein, carbs, fat, and water from your goal, weight, height, and activity.
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setGoalCalcOpen(true)}>
                Open 3-Step Setup
              </Button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FieldInput
                  id="settings-name"
                  label="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                />
                <FieldSelect
                  id="settings-unit"
                  label="Weight unit"
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value === 'lb' ? 'lb' : 'kg')}
                >
                  <option value="kg">Kilograms (kg)</option>
                  <option value="lb">Pounds (lb)</option>
                </FieldSelect>
                <FieldInput
                  id="settings-cal-goal"
                  label="Daily calorie target (kcal)"
                  type="number"
                  min={1000}
                  max={10000}
                  value={calorieGoal}
                  onChange={(e) => setCalorieGoal(e.target.value)}
                />
                <FieldInput
                  id="settings-pro-goal"
                  label="Daily protein target (g)"
                  type="number"
                  min={20}
                  max={500}
                  value={proteinGoal}
                  onChange={(e) => setProteinGoal(e.target.value)}
                />
                <FieldInput
                  id="settings-carb-goal"
                  label="Daily carbs target (g)"
                  type="number"
                  min={20}
                  max={1000}
                  value={carbsGoal}
                  onChange={(e) => setCarbsGoal(e.target.value)}
                />
                <FieldInput
                  id="settings-fat-goal"
                  label="Daily fat target (g)"
                  type="number"
                  min={10}
                  max={300}
                  value={fatGoal}
                  onChange={(e) => setFatGoal(e.target.value)}
                />
                <FieldInput
                  id="settings-hyd-goal"
                  label="Daily hydration target (ml)"
                  type="number"
                  min={500}
                  max={10000}
                  value={hydrationGoal}
                  onChange={(e) => setHydrationGoal(e.target.value)}
                />
              </div>

              <Button type="submit" variant="primary">
                Save Profile Preferences
              </Button>
            </form>

            {/* Export My Data Section */}
            <div className="p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Export My Data</div>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5">
                    Download a full JSON backup (profile, workouts, meals, hydration, routines &amp; challenges) or a spreadsheet-ready CSV report.
                  </p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#556961] dark:text-[#8FA39B] shrink-0">
                  {workouts.length}w · {meals.length}m · {hydration.length}h
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadJsonBackup}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download JSON Backup
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadCsvReport}
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  Download CSV Report
                </Button>
              </div>
            </div>

            {/* Sample Demo Data Toggle Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/8 dark:border-white/8">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Sample Demo Data</div>
                  <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    {hasDemoData
                      ? `${demoRecordCount} sample entries active. Clearing removes only demo records and preserves your real logs.`
                      : 'Preview FitTrack AI with 7 days of sample workouts, Indian meals, hydration, and challenges.'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant={hasDemoData ? 'danger' : 'secondary'}
                size="sm"
                disabled={demoActionLoading}
                onClick={() => void handleToggleDemoData()}
                className="shrink-0"
              >
                {hasDemoData ? (
                  <>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {demoActionLoading ? 'Clearing...' : 'Clear Sample Data'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {demoActionLoading ? 'Loading...' : 'Load Sample Data'}
                  </>
                )}
              </Button>
            </div>

            <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              {isLocalPreviewMode && !firebaseUser ? (
                <Button variant="primary" size="sm" onClick={exitLocalPreviewMode}>
                  Sign in with Firebase Account for Cloud Sync
                </Button>
              ) : (
                <Button variant="danger" size="sm" onClick={() => void signOutUser()}>
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </Button>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FREEMIUM & SERVER-VERIFIED SUBSCRIPTIONS */}
        {section === 'subscription' && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  Current Status:{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {isProActive
                      ? subscription.planId === 'pro_annual'
                        ? 'FitTrack Pro Annual (Verified)'
                        : 'FitTrack Pro Monthly (Verified)'
                      : 'FitTrack Free'}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-[#556961] dark:text-[#8FA39B]">
                  Server verified: {subscription.verifiedByServer ? 'Yes' : 'Checking'}
                </span>
              </div>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                {isProActive && subscription.expiresAtIso
                  ? `Active until ${new Date(subscription.expiresAtIso).toLocaleDateString()}.`
                  : 'Core workout logging, exercise library, nutrition, hydration, and basic charts are always free and never locked.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl border border-black/10 dark:border-white/10 space-y-3">
                <div>
                  <div className="font-display text-base font-semibold">Pro Monthly</div>
                  <div className="font-mono text-2xl font-bold mt-1">
                    $9.99 <span className="text-xs font-normal text-[#556961] dark:text-[#8FA39B]">/ month</span>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs text-[#3A4C45] dark:text-[#A9BCB5]">
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Custom AI workout plans</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Extended AI coach history</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Advanced muscle & 1RM analytics</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Exportable detailed reports</li>
                </ul>
                <Button
                  variant="secondary"
                  fullWidth
                  loading={subscriptionLoading}
                  onClick={async () => {
                    setError(null);
                    try {
                      await verifySandboxPurchase('pro_monthly');
                      setNotice('Server verified Pro Monthly sandbox receipt (30 days).');
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Verification failed.');
                    }
                  }}
                >
                  Verify Sandbox Monthly
                </Button>
              </div>

              <div className="p-4 rounded-xl border border-emerald-600/50 dark:border-emerald-400/50 bg-emerald-600/[0.04] dark:bg-emerald-500/[0.06] space-y-3">
                <div>
                  <div className="font-display text-base font-semibold">Pro Annual</div>
                  <div className="font-mono text-2xl font-bold mt-1">
                    $79.99 <span className="text-xs font-normal text-[#556961] dark:text-[#8FA39B]">/ year · Save 33%</span>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs text-[#3A4C45] dark:text-[#A9BCB5]">
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Everything in Pro Monthly</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Server-signed HMAC entitlement</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Restore & expiry enforcement</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" /> Basic data always unlocked</li>
                </ul>
                <Button
                  variant="primary"
                  fullWidth
                  loading={subscriptionLoading}
                  onClick={async () => {
                    setError(null);
                    try {
                      await verifySandboxPurchase('pro_annual');
                      setNotice('Server verified Pro Annual sandbox receipt (365 days).');
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Verification failed.');
                    }
                  }}
                >
                  Verify Sandbox Annual
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                loading={subscriptionLoading}
                onClick={async () => {
                  setError(null);
                  try {
                    const restored = await restoreSubscription();
                    setNotice(
                      restored
                        ? 'Active subscription restored from server.'
                        : 'No active subscription found on server for this account.'
                    );
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Unable to restore purchases.');
                  }
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Restore Purchases
              </Button>
              {isProActive && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={subscriptionLoading}
                  onClick={async () => {
                    setError(null);
                    try {
                      await simulateSubscriptionExpiry();
                      setNotice(
                        'Subscription marked expired on server. Pro features revoked; your basic workout/nutrition data remains fully accessible.'
                      );
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Unable to run expiry test.');
                    }
                  }}
                >
                  Test Expiry Flow
                </Button>
              )}
            </div>

            <p className="text-[11px] text-[#6B8078] dark:text-[#7F948C]">
              Note: Live Google Play Billing checkout requires the native Android Play Store build.
              In this web runtime, receipts are verified through FitTrack AI&apos;s Express backend
              (`/api/subscription/verify`) using HMAC-signed server entitlements — client-only flags
              are never trusted.
            </p>
          </div>
        )}

        {/* TAB 3: HEALTH CONNECT INTEGRATION */}
        {section === 'health' && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Health Connect Status: {healthSync.permissionState.replace('_', ' ')}
              </div>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B] leading-relaxed">
                {healthSync.platformMessage}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button variant="primary" size="sm" onClick={handleRequestHealthConnect}>
                  Request Health Sync Permission
                </Button>
                <Button variant="secondary" size="sm" onClick={handleRevokeHealthConnect}>
                  Revoke Permission
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-black/8 dark:border-white/8">
                <div className="text-[#556961] dark:text-[#8FA39B]">Synced Steps</div>
                <div className="font-mono text-sm font-semibold mt-1">Unavailable on web</div>
              </div>
              <div className="p-3.5 rounded-xl border border-black/8 dark:border-white/8">
                <div className="text-[#556961] dark:text-[#8FA39B]">External Exercise Sessions</div>
                <div className="font-mono text-sm font-semibold mt-1">Unavailable on web</div>
              </div>
              <div className="p-3.5 rounded-xl border border-black/8 dark:border-white/8">
                <div className="text-[#556961] dark:text-[#8FA39B]">Manual Steps Today</div>
                <div className="font-mono text-sm font-semibold mt-1 tabular-nums text-emerald-700 dark:text-emerald-400">
                  {(habitsByDate[formatDateKey()]?.manualSteps ?? 0).toLocaleString()} steps
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSaveManualSteps}
              className="flex flex-col sm:flex-row sm:items-end gap-3 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]"
            >
              <div className="flex-1">
                <FieldInput
                  id="manual-steps"
                  label="Optional manual daily step log (clearly separate from Health Connect)"
                  type="number"
                  min={0}
                  max={200000}
                  value={manualStepsInput}
                  onChange={(e) => setManualStepsInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary">
                Save Manual Steps
              </Button>
            </form>
          </div>
        )}

        {/* TAB 4: REMINDERS & QUIET HOURS */}
        {section === 'reminders' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211]">
              <div>
                <div className="text-sm font-semibold">
                  Browser Notification Permission: {notificationPermission}
                </div>
                <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                  Respects OS Do Not Disturb, battery optimization, and your quiet hours window.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void handleRequestNotifications()}>
                Enable Notifications
              </Button>
            </div>

            <form onSubmit={handleSaveQuietHours} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">Quiet Hours</div>
                <span className="text-xs font-mono text-[#556961] dark:text-[#8FA39B]">
                  Now {nowHHMM} · {quietActiveNow ? 'Quiet Hours Active' : 'Outside Quiet Hours'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                <FieldInput
                  id="quiet-start"
                  label="Start (24h)"
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                />
                <FieldInput
                  id="quiet-end"
                  label="End (24h)"
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                />
                <Button type="submit" variant="primary" fullWidth>
                  Save Quiet Hours
                </Button>
              </div>
            </form>

            <div className="space-y-2.5 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <div className="text-sm font-semibold">Scheduled Reminders</div>
              {reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="p-3.5 rounded-xl border border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium">{rem.label}</div>
                    <div className="text-xs text-[#556961] dark:text-[#8FA39B] capitalize">
                      {rem.type} reminder
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <label htmlFor={`time-${rem.id}`} className="sr-only">
                      Time for {rem.label}
                    </label>
                    <input
                      id={`time-${rem.id}`}
                      type="time"
                      value={rem.timeHHMM}
                      onChange={(e) =>
                        updateReminders(
                          reminders.map((r) =>
                            r.id === rem.id ? { ...r, timeHHMM: e.target.value } : r
                          )
                        )
                      }
                      className="min-h-[40px] rounded-lg bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/10 px-2.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.enabled}
                      aria-label={`Toggle ${rem.label}`}
                      onClick={() =>
                        updateReminders(
                          reminders.map((r) =>
                            r.id === rem.id ? { ...r, enabled: !r.enabled } : r
                          )
                        )
                      }
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                        rem.enabled
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#04130D]'
                          : 'bg-[#EEF3F1] dark:bg-[#19211F] text-[#556961] dark:text-[#8FA39B]'
                      }`}
                    >
                      {rem.enabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Footer Trust & Legal Link */}
        <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-[#556961] dark:text-[#8FA39B]">
          <span>FitTrack AI · Train Smart. Live Strong.</span>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 hover:underline min-h-[32px] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Privacy &amp; Disclaimer
          </button>
        </div>
      </div>
    </ModalSheet>

    <GoalSetupModal
      open={goalCalcOpen}
      onClose={() => setGoalCalcOpen(false)}
      initialInputs={macroInputs}
      onSave={async (res) => {
        saveMacroInputs(res.inputs);
        await updateProfileSettings({
          calorieGoal: res.targets.calorieGoal,
          proteinGoalG: res.targets.proteinGoalG,
          carbsGoalG: res.targets.carbsGoalG,
          fatGoalG: res.targets.fatGoalG,
          hydrationGoalMl: res.targets.hydrationGoalMl,
        });
        setNotice(
          `Personalized targets applied: ${res.targets.calorieGoal} kcal · P ${res.targets.proteinGoalG}g / C ${res.targets.carbsGoalG}g / F ${res.targets.fatGoalG}g · ${res.targets.hydrationGoalMl} ml water.`
        );
      }}
    />

    <LegalDisclaimerModal open={legalOpen} onClose={() => setLegalOpen(false)} />
    </>
  );
}
