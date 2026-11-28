import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Lock, Mail, RefreshCw, User } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  Button,
  ErrorBanner,
  FieldInput,
  FitTrackLogo,
  HERO_IMAGE_PATH,
  SurfaceCard,
} from './ui/DesignSystem';
import { FirstTimeGoalOnboardingCard } from './GoalSetupModal';

const INTRO_SLIDES = [
  {
    step: '01',
    title: 'Precision workout logging',
    body: 'Track sets, reps, load, rest intervals, custom routines, and personal records across 40 structured movements — cached offline and synced to Firestore.',
  },
  {
    step: '02',
    title: 'Transparent nutrition and hydration',
    body: 'Log meals by category with clear labeling on estimated vs. label-verified values, edit any entry anytime, and stay ahead of your daily hydration target.',
  },
  {
    step: '03',
    title: 'Grounded Gemini AI coaching',
    body: 'Ask for exercise form cues, structured schedules, or recovery guidance. Share your tracked logs only when you explicitly grant permission.',
  },
];

const EMAIL_DISABLED_MESSAGE =
  'Email/Password sign-in is not currently enabled in Firebase Console (Authentication > Sign-in method). Use Continue with Google below, or enable Email/Password in your Firebase Console and re-check.';

function formatFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes('auth/operation-not-allowed') ||
    raw.includes('auth/admin-restricted-operation') ||
    raw.includes('PASSWORD_LOGIN_DISABLED')
  ) {
    return EMAIL_DISABLED_MESSAGE;
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please double-check your credentials or reset your password.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found with this email address. Create a new account first.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return 'Sign-in popup was closed before completing authentication. Try again when ready.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'This preview domain is not allowlisted for Google Sign-In in Firebase Console (Authentication > Settings > Authorized domains).';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many sign-in attempts. Wait a moment before trying again.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  return 'Authentication could not be completed. Please try again or use Google Sign-In.';
}

export function AuthOnboarding() {
  const {
    firebaseUser,
    isLocalPreviewMode,
    profile,
    macroInputs,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    enterLocalPreviewMode,
    updateProfileSettings,
    saveMacroInputs,
  } = useApp();

  const [mode, setMode] = useState<'welcome' | 'intro' | 'login' | 'register' | 'reset'>('welcome');
  const [introIdx, setIntroIdx] = useState(0);
  const [heroError, setHeroError] = useState(false);

  // Auth form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [emailPasswordEnabled, setEmailPasswordEnabled] = useState<boolean | null>(null);
  const [firebaseProjectId, setFirebaseProjectId] = useState<string | null>(null);
  const [checkingProvider, setCheckingProvider] = useState(false);

  const checkEmailProviderStatus = useCallback(async (forceRefresh = false): Promise<boolean> => {
    setCheckingProvider(true);
    try {
      const url = forceRefresh ? '/api/auth/providers?refresh=1' : '/api/auth/providers';
      const res = await fetch(url);
      if (!res.ok) return true;
      const data = (await res.json()) as {
        emailPasswordEnabled?: boolean;
        projectId?: string | null;
      };
      const enabled = data.emailPasswordEnabled !== false;
      setEmailPasswordEnabled(enabled);
      setFirebaseProjectId(data.projectId ?? null);
      return enabled;
    } catch {
      // Fallback to allowing client attempt if server probe is unreachable
      return true;
    } finally {
      setCheckingProvider(false);
    }
  }, []);

  useEffect(() => {
    void checkEmailProviderStatus(false);
  }, [checkEmailProviderStatus]);

  const isAuthenticatedOrLocal = Boolean(firebaseUser || isLocalPreviewMode);

  // First-time user onboarding: 3-step Goal -> Weight/Height -> Activity & Dynamic Macro Calculator
  if (isAuthenticatedOrLocal && profile && !profile.onboardingCompleted) {
    return (
      <FirstTimeGoalOnboardingCard
        initialInputs={macroInputs}
        initialDisplayName={profile.displayName || firebaseUser?.displayName || ''}
        onSave={async (res) => {
          saveMacroInputs(res.inputs);
          await updateProfileSettings({
            displayName: res.displayName || profile.displayName || 'Athlete',
            calorieGoal: res.targets.calorieGoal,
            proteinGoalG: res.targets.proteinGoalG,
            carbsGoalG: res.targets.carbsGoalG,
            fatGoalG: res.targets.fatGoalG,
            hydrationGoalMl: res.targets.hydrationGoalMl,
            onboardingCompleted: true,
          });
        }}
        onSkip={() => {
          void updateProfileSettings({ onboardingCompleted: true });
        }}
      />
    );
  }

  // Auth / Welcome handlers
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setAuthError('Enter a valid email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setAuthLoading(true);
    try {
      // Verify server-side whether Email/Password is enabled before issuing client Firebase Auth requests
      const enabled =
        emailPasswordEnabled === null
          ? await checkEmailProviderStatus(false)
          : emailPasswordEnabled;

      if (!enabled) {
        setAuthError(EMAIL_DISABLED_MESSAGE);
        return;
      }

      if (mode === 'reset') {
        await sendPasswordReset(email);
        setAuthNotice('Password reset link sent. Check your inbox and spam folder.');
      } else if (mode === 'register') {
        const res = await registerWithEmail(name, email, password);
        if (res.verificationSent) {
          setAuthNotice('Account created. A verification email has been sent to enable Firestore cloud sync.');
        }
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F8] dark:bg-[#090C0B] text-[#0D1412] dark:text-[#F3F7F5] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Hero Column */}
      <div className="lg:col-span-7 relative flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-[#0D1211] text-[#F3F7F5] overflow-hidden min-h-[360px] lg:min-h-screen">
        {!heroError && (
          <img
            src={HERO_IMAGE_PATH}
            alt="Minimalist obsidian strength training studio with emerald lighting"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#090C0B] via-[#090C0B]/70 to-[#090C0B]/40"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <FitTrackLogo size={40} />
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            FitTrack AI
          </span>
        </div>

        <div className="relative z-10 max-w-xl my-10 lg:my-0 space-y-5">
          <p className="text-sm font-medium text-emerald-300 tracking-wide">
            Train Smart. Live Strong.
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold leading-[1.1] tracking-tight text-white">
            Strength, nutrition, and AI coaching in one disciplined workspace.
          </h1>
          <p className="text-sm sm:text-base text-[#C4D3CD] leading-relaxed">
            Log every set and personal record, verify your macros and hydration honestly, and chat
            with Gemini coaching grounded strictly in your real tracked sessions.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#9BB0A8] pt-2">
            <span>40+ Exercise Library</span>
            <span aria-hidden="true">·</span>
            <span>Firestore Cloud + Offline Cache</span>
            <span aria-hidden="true">·</span>
            <span>Permission-First AI Coach</span>
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#7E928A]">
          FitTrack AI · Real authentication powered by Firebase Auth
        </div>
      </div>

      {/* Right Auth & Intro Column */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {mode === 'welcome' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">Get started</h2>
                <p className="mt-1.5 text-sm text-[#556961] dark:text-[#8FA39B]">
                  Sign in to sync your workouts, meals, and hydration across devices with Firestore.
                </p>
              </div>

              {authError && <ErrorBanner message={authError} onDismiss={() => setAuthError(null)} />}

              <div className="space-y-3">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={authLoading}
                  onClick={handleGoogleSignIn}
                >
                  Continue with Google
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onClick={() => {
                    setAuthError(null);
                    setMode('login');
                  }}
                >
                  <Mail className="w-4 h-4" />
                  Sign in with Email
                </Button>

                <Button
                  variant="ghost"
                  size="md"
                  fullWidth
                  onClick={() => {
                    setAuthError(null);
                    setMode('register');
                  }}
                >
                  Create a new account
                </Button>
              </div>

              <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08] space-y-3">
                <button
                  type="button"
                  onClick={() => setMode('intro')}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-between text-sm font-medium transition-colors cursor-pointer"
                >
                  <span>Take a quick 3-step tour</span>
                  <ChevronRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </button>

                <button
                  type="button"
                  onClick={() => enterLocalPreviewMode(false)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-black/10 dark:border-white/10 hover:border-emerald-500/40 text-xs text-[#556961] dark:text-[#8FA39B] hover:text-[#0D1412] dark:hover:text-white transition-colors cursor-pointer"
                >
                  Try on this device without signing in (local cache only)
                </button>
              </div>
            </div>
          )}

          {mode === 'intro' && (
            <SurfaceCard className="p-6 space-y-6">
              <div className="flex items-center justify-between text-xs text-[#556961] dark:text-[#8FA39B]">
                <span className="font-mono tabular-nums">
                  {INTRO_SLIDES[introIdx].step} / 03
                </span>
                <button
                  type="button"
                  onClick={() => setMode('welcome')}
                  className="min-h-[36px] px-2 hover:text-[#0D1412] dark:hover:text-white cursor-pointer"
                >
                  Skip tour
                </button>
              </div>

              <div className="space-y-3 min-h-[140px]">
                <h2 className="font-display text-2xl font-bold">{INTRO_SLIDES[introIdx].title}</h2>
                <p className="text-sm text-[#556961] dark:text-[#96ABA3] leading-relaxed">
                  {INTRO_SLIDES[introIdx].body}
                </p>
              </div>

              <div className="flex items-center gap-1.5" aria-hidden="true">
                {INTRO_SLIDES.map((s, idx) => (
                  <div
                    key={s.step}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === introIdx
                        ? 'w-8 bg-emerald-600 dark:bg-emerald-400'
                        : 'w-2 bg-black/15 dark:bg-white/15'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={introIdx === 0}
                  onClick={() => setIntroIdx((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                {introIdx < INTRO_SLIDES.length - 1 ? (
                  <Button variant="primary" size="sm" onClick={() => setIntroIdx((i) => i + 1)}>
                    Next
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={() => setMode('welcome')}>
                    Continue to Sign In
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </SurfaceCard>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <form onSubmit={handleEmailSubmit} className="space-y-5" noValidate>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setMode('welcome');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#556961] dark:text-[#8FA39B] hover:text-[#0D1412] dark:hover:text-white min-h-[36px] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to sign-in options
              </button>

              <div>
                <h2 className="font-display text-2xl font-bold">
                  {mode === 'login'
                    ? 'Sign in with email'
                    : mode === 'register'
                      ? 'Create your account'
                      : 'Reset password'}
                </h2>
                <p className="mt-1 text-sm text-[#556961] dark:text-[#8FA39B]">
                  {mode === 'login'
                    ? 'Enter your FitTrack AI credentials.'
                    : mode === 'register'
                      ? 'Your data is secured per-account in Firestore.'
                      : 'We will send a Firebase password recovery link to your email.'}
                </p>
              </div>

              {emailPasswordEnabled === false && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-3 text-xs text-amber-900 dark:text-amber-100">
                  <div className="font-semibold">
                    Email/Password authentication is not yet enabled in Firebase Console
                  </div>
                  <p className="leading-relaxed text-amber-800/90 dark:text-amber-200/90">
                    Google Sign-In is already active and ready to use now. To enable Email/Password
                    sign-in, open Firebase Console
                    {firebaseProjectId ? ` (project: ${firebaseProjectId})` : ''} → Authentication →
                    Sign-in method → enable Email/Password, then re-check below.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={authLoading}
                      onClick={handleGoogleSignIn}
                    >
                      Continue with Google
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={checkingProvider}
                      onClick={async () => {
                        setAuthError(null);
                        const nowEnabled = await checkEmailProviderStatus(true);
                        if (nowEnabled) {
                          setAuthNotice('Email/Password authentication is now enabled. You can sign in below.');
                        } else {
                          setAuthNotice('Still disabled in Firebase Console. Use Google Sign-In or enable Email/Password first.');
                        }
                      }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Re-check status
                    </Button>
                  </div>
                </div>
              )}

              {authError && <ErrorBanner message={authError} onDismiss={() => setAuthError(null)} />}
              {authNotice && (
                <div className="rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/25 dark:border-emerald-400/25 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
                  {authNotice}
                </div>
              )}

              {mode === 'register' && (
                <FieldInput
                  id="auth-name"
                  label="Full name (optional)"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              )}

              <FieldInput
                id="auth-email"
                label="Email address"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />

              {mode !== 'reset' && (
                <FieldInput
                  id="auth-password"
                  label="Password"
                  type="password"
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                />
              )}

              <Button type="submit" variant="primary" size="lg" fullWidth loading={authLoading}>
                {mode === 'login' ? (
                  <>
                    <Lock className="w-4 h-4" />
                    Sign In
                  </>
                ) : mode === 'register' ? (
                  <>
                    <User className="w-4 h-4" />
                    Create Account
                  </>
                ) : (
                  'Send Reset Email'
                )}
              </Button>

              <div className="flex items-center justify-between text-xs text-[#556961] dark:text-[#8FA39B] pt-1">
                {mode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setMode('reset');
                      }}
                      className="min-h-[36px] hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setMode('register');
                      }}
                      className="min-h-[36px] hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      Need an account? Sign up
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setMode('login');
                    }}
                    className="min-h-[36px] hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                  >
                    Already have an account? Sign in
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
