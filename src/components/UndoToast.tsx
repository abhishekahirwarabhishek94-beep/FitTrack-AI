import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export function UndoToast() {
  const { undoToast, triggerUndo, dismissUndoToast } = useApp();
  const [undoing, setUndoing] = useState(false);
  const [remainingPct, setRemainingPct] = useState(100);

  useEffect(() => {
    if (!undoToast) {
      setUndoing(false);
      setRemainingPct(100);
      return;
    }

    setUndoing(false);
    setRemainingPct(100);
    const start = Date.now();
    const duration = undoToast.durationMs;

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.max(0, 100 - (elapsed / duration) * 100);
      setRemainingPct(pct);
    }, 50);

    return () => window.clearInterval(interval);
  }, [undoToast]);

  if (!undoToast) return null;

  const handleUndo = async () => {
    if (undoing) return;
    setUndoing(true);
    try {
      await triggerUndo();
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-auto"
    >
      <div className="relative overflow-hidden rounded-2xl bg-[#101715]/95 dark:bg-[#17211E]/95 text-white border border-emerald-500/25 shadow-2xl shadow-black/35 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-medium text-[#EEF5F2] leading-snug truncate">
            {undoToast.message}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={undoing}
              onClick={() => void handleUndo()}
              className="min-h-[34px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04130D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {undoing ? 'Reverting...' : 'Undo'}
            </button>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissUndoToast}
              className="min-h-[34px] min-w-[34px] rounded-xl text-[#8FA39B] hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="h-[3px] w-full bg-white/10">
          <div
            className="h-full bg-emerald-400 transition-[width] duration-75 ease-linear"
            style={{ width: `${remainingPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
