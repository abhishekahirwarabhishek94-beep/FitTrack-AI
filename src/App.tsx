import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  Dumbbell,
  Gamepad2,
  Home,
  MapPin,
  Moon,
  Settings,
  Sun,
  Utensils,
} from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { AuthOnboarding } from './components/AuthOnboarding';
import { DashboardView } from './components/DashboardView';
import { WorkoutView } from './components/WorkoutView';
import { NutritionView } from './components/NutritionView';
import { ProgressView } from './components/ProgressView';
import { AICoachView } from './components/AICoachView';
import { MapsExploreView } from './components/MapsExploreView';
import { ArenaGameView } from './components/ArenaGameView';
import { SettingsModal } from './components/SettingsModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UndoToast } from './components/UndoToast';
import {
  ErrorBanner,
  ErrorBoundary,
  FitTrackLogo,
  LoadingSkeleton,
  SplashScreen,
} from './components/ui/DesignSystem';
import { NavTab } from './types/fittrack';

const MOBILE_NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'workout', label: 'Workout', icon: Dumbbell },
  { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'coach', label: 'AI Coach', icon: Bot },
];

const DESKTOP_NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  ...MOBILE_NAV_ITEMS,
  { id: 'explore', label: 'Outdoor Map', icon: MapPin },
];

function FitTrackShell() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [showSplash, setShowSplash] = useState(!autostart);

  const {
    authReady,
    firebaseUser,
    isLocalPreviewMode,
    isOnline,
    dataLoading,
    syncError,
    clearSyncError,
    profile,
    activeTab,
    setActiveTab,
    arenaOpen,
    setArenaOpen,
    setSettingsOpen,
    theme,
    toggleTheme,
    isProActive,
  } = useApp();

  if (showSplash || !authReady) {
    return <SplashScreen onDismiss={() => setShowSplash(false)} />;
  }

  const enteredWorkspace =
    Boolean(firebaseUser || isLocalPreviewMode) && Boolean(profile?.onboardingCompleted);

  if (!enteredWorkspace) {
    return <AuthOnboarding />;
  }

  const activeLabel = DESKTOP_NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Home';

  return (
    <div className="min-h-screen bg-[#F7F9F8] dark:bg-[#090C0B] text-[#0D1412] dark:text-[#F3F7F5] flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0E1312] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-black/[0.08] dark:border-white/[0.08]">
          <FitTrackLogo size={34} />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            FitTrack AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary navigation">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'text-[#495D55] dark:text-[#96ABA3] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#0D1412] dark:hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-black/[0.07] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setArenaOpen(true)}
              className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-semibold bg-emerald-600/12 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/20 dark:hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <Gamepad2 className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Arena 3D</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider opacity-80">Play</span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-black/[0.08] dark:border-white/[0.08] space-y-1.5">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-xs font-medium text-[#495D55] dark:text-[#96ABA3] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-xs font-medium text-[#495D55] dark:text-[#96ABA3] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <Settings className="w-4 h-4" />
              Settings & Plans
            </span>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
              {isProActive ? 'Pro' : 'Free'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Compact Top Bar (Mobile: 52px sticky, Desktop: 64px static/clean) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 bg-white/90 dark:bg-[#090C0B]/90 backdrop-blur-md border-b border-black/[0.08] dark:border-white/[0.08]">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="lg:hidden shrink-0">
              <FitTrackLogo size={26} />
            </div>
            <span className="font-display text-[15px] sm:text-base font-semibold tracking-tight truncate">
              <span className="lg:hidden">FitTrack AI</span>
              <span className="hidden lg:inline">{activeLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              aria-label="Open Outdoor Map and Gym Finder"
              className={`lg:hidden h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                activeTab === 'explore'
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                  : 'text-[#495D55] dark:text-[#96ABA3] hover:bg-black/5 dark:hover:bg-white/8'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setArenaOpen(true)}
              aria-label="Play FitTrack Arena 3D"
              className="h-9 w-9 sm:h-10 sm:w-auto sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white dark:text-[#04130D] dark:bg-emerald-400 dark:hover:bg-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Arena 3D</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="lg:hidden h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl text-[#495D55] dark:text-[#96ABA3] hover:bg-black/5 dark:hover:bg-white/8 shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings, Subscription Plans, Health Sync, and Reminders"
              className="h-9 w-9 sm:h-10 sm:w-auto sm:px-3 rounded-xl border border-black/10 dark:border-white/10 bg-[#F3F6F5] dark:bg-[#131817] hover:border-emerald-500/40 text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10 space-y-5">
          {!isOnline && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/25 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              Offline mode — changes are cached locally on this device and will sync once connected.
            </div>
          )}

          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/25 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              Email verification pending — verify your inbox link and reload to enable Firestore cloud sync. Local caching is active now.
            </div>
          )}

          {syncError && <ErrorBanner message={syncError} onDismiss={clearSyncError} />}

          {dataLoading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <>
              {activeTab === 'home' && <DashboardView />}
              {activeTab === 'workout' && <WorkoutView />}
              {activeTab === 'nutrition' && <NutritionView />}
              {activeTab === 'progress' && <ProgressView />}
              {activeTab === 'coach' && <AICoachView />}
              {activeTab === 'explore' && <MapsExploreView />}
            </>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar (5 destinations, 64px height) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#0E1312]/95 backdrop-blur-md border-t border-black/[0.08] dark:border-white/[0.08] grid grid-cols-5 items-center px-1"
        >
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-[#556961] dark:text-[#8FA39B]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] tracking-tight leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <SettingsModal />
      <UndoToast />
      {arenaOpen && <ArenaGameView />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <FitTrackShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
