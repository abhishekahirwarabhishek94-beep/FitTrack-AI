import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';

export const LOGO_IMAGE_PATH = '/src/assets/images/fittrack_logo_mark_1795704598650.jpg';
export const HERO_IMAGE_PATH = '/src/assets/images/hero_training_dark_1795704596641.jpg';

export function FitTrackLogo({ size = 36 }: { size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M5 19V5h12M5 12h9m3-3 3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={LOGO_IMAGE_PATH}
      alt="FitTrack AI emblem"
      referrerPolicy="no-referrer"
      width={size}
      height={size}
      onError={() => setImgFailed(true)}
      className="rounded-xl object-cover shrink-0 border border-black/10 dark:border-white/10"
      style={{ width: size, height: size }}
    />
  );
}

export function SplashScreen({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 900);
    return () => window.clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090C0B] text-[#F3F7F5] px-6">
      <div className="flex flex-col items-center gap-5 max-w-xs text-center">
        <FitTrackLogo size={72} />
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">FitTrack AI</h1>
          <p className="mt-1.5 text-sm text-emerald-300/90 tracking-wide">Train Smart. Live Strong.</p>
        </div>
        <div className="w-36 h-1 rounded-full bg-white/10 overflow-hidden mt-2" aria-hidden="true">
          <div className="h-full w-2/3 bg-emerald-500 rounded-full animate-pulse" />
        </div>
      </div>
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#090C0B] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer';

  const sizes: Record<ButtonSize, string> = {
    sm: 'min-h-[40px] px-3.5 py-2 text-xs',
    md: 'min-h-[44px] px-4 py-2.5 text-sm',
    lg: 'min-h-[48px] px-5 py-3 text-sm',
  };

  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#04130D] font-semibold',
    secondary:
      'bg-[#EEF3F1] hover:bg-[#E2EBE7] text-[#0D1412] border border-black/10 dark:bg-[#19211F] dark:hover:bg-[#222D2A] dark:text-[#F3F7F5] dark:border-white/10',
    ghost:
      'bg-transparent hover:bg-black/5 text-[#364841] dark:hover:bg-white/6 dark:text-[#B9C9C3]',
    danger:
      'bg-red-600/10 hover:bg-red-600/20 text-red-700 border border-red-600/20 dark:bg-red-500/15 dark:hover:bg-red-500/25 dark:text-red-300 dark:border-red-400/25',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function SurfaceCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-white dark:bg-[#131817] border border-black/[0.08] dark:border-white/[0.08] ${className}`}
    >
      {children}
    </div>
  );
}

export function ProgressRing({
  percent,
  size = 112,
  strokeWidth = 9,
  centerValue,
  centerLabel,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  centerValue: string;
  centerLabel: string;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-black/[0.08] dark:text-white/[0.09]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="text-emerald-600 dark:text-emerald-400 transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="font-mono text-lg font-semibold tabular-nums text-[#0D1412] dark:text-white leading-none">
          {centerValue}
        </span>
        <span className="mt-1 text-[11px] text-[#556961] dark:text-[#8FA39B] leading-none">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

export function ProgressBar({
  percent,
  tone = 'emerald',
}: {
  percent: number;
  tone?: 'emerald' | 'mint' | 'amber' | 'slate';
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const fills = {
    emerald: 'bg-emerald-600 dark:bg-emerald-400',
    mint: 'bg-teal-500 dark:bg-[#6EE7B7]',
    amber: 'bg-amber-500 dark:bg-amber-400',
    slate: 'bg-slate-600 dark:bg-slate-400',
  };

  return (
    <div className="h-2 w-full rounded-full bg-black/[0.07] dark:bg-white/[0.08] overflow-hidden">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${fills[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

interface FieldInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  hint?: string;
  error?: string;
}

export function FieldInput({ label, id, hint, error, className = '', ...rest }: FieldInputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
        {label}
      </label>
      <input
        id={id}
        className={`min-h-[44px] w-full rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border ${
          error
            ? 'border-red-500 dark:border-red-400'
            : 'border-black/10 dark:border-white/12 focus:border-emerald-600 dark:focus:border-emerald-400'
        } px-3.5 py-2.5 text-sm text-[#0D1412] dark:text-[#F3F7F5] placeholder:text-[#7A8E86] dark:placeholder:text-[#63766F] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#5E726A] dark:text-[#7E928A]">{hint}</p>
      ) : null}
    </div>
  );
}

interface FieldSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  id: string;
}

export function FieldSelect({ label, id, className = '', children, ...rest }: FieldSelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-[#3A4C45] dark:text-[#A9BCB5]">
        {label}
      </label>
      <select
        id={id}
        className={`min-h-[44px] w-full rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-black/10 dark:border-white/12 px-3.5 py-2.5 text-sm text-[#0D1412] dark:text-[#F3F7F5] focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/25 ${className}`}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-black/12 dark:border-white/12 bg-[#F3F6F5]/70 dark:bg-[#101614] px-6 py-8 text-center flex flex-col items-center justify-center gap-3">
      <h3 className="font-display text-base font-semibold text-[#0D1412] dark:text-white">{title}</h3>
      <p className="text-sm text-[#556961] dark:text-[#8FA39B] max-w-md">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 rounded-2xl bg-black/[0.05] dark:bg-white/[0.05] animate-pulse"
        />
      ))}
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-600/25 dark:border-red-400/25 px-4 py-3 text-sm text-red-800 dark:text-red-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-300" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error message"
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-red-500/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function ModalSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121716] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-black/[0.08] dark:border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#0D1412] dark:text-white truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#556961] dark:text-[#8FA39B]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#556961] dark:text-[#8FA39B] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#090C0B] text-white p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#131817] border border-white/10 p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#8FA39B] break-words">{this.state.message}</p>
            <Button onClick={() => window.location.reload()} fullWidth>
              Reload FitTrack AI
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
