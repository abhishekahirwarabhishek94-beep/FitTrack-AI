import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ArenaGameEngine, ArenaHudSnapshot } from '../game/ArenaGameEngine';
import { formatDateKey } from '../utils/workoutMath';

const INITIAL_HUD: ArenaHudSnapshot = {
  phase: 'title',
  score: 0,
  distanceMeters: 0,
  orbsCollected: 0,
  combo: 0,
  maxCombo: 0,
  shields: 3,
  speedKmh: 28,
  durationSeconds: 0,
  muted: false,
};

export function ArenaGameView() {
  const { setArenaOpen, gameSessions, logGameSession } = useApp();

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArenaGameEngine | null>(null);
  const logGameSessionRef = useRef(logGameSession);
  logGameSessionRef.current = logGameSession;

  const [hud, setHud] = useState<ArenaHudSnapshot>(INITIAL_HUD);
  const [controlsDockOpen, setControlsDockOpen] = useState(false);
  const [newRecordAchieved, setNewRecordAchieved] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const personalBest = useMemo(() => {
    if (gameSessions.length === 0) return 0;
    return Math.max(...gameSessions.map((s) => s.score));
  }, [gameSessions]);

  const personalBestRef = useRef(personalBest);
  personalBestRef.current = personalBest;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: ArenaGameEngine | null = null;
    try {
      engine = new ArenaGameEngine(
        mount,
        (snapshot) => {
          setHud(snapshot);
        },
        (finalSummary) => {
          const isNewBest = finalSummary.score > personalBestRef.current && finalSummary.score > 0;
          setNewRecordAchieved(isNewBest);
          void logGameSessionRef.current({
            dateKey: formatDateKey(),
            score: finalSummary.score,
            distanceMeters: finalSummary.distanceMeters,
            orbsCollected: finalSummary.orbsCollected,
            maxCombo: finalSummary.maxCombo,
            durationSeconds: finalSummary.durationSeconds,
          });
        }
      );
      engineRef.current = engine;
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    setNewRecordAchieved(false);
    engineRef.current?.startRun();
  };

  const handleResume = () => {
    engineRef.current?.resume();
  };

  const handlePauseToggle = () => {
    engineRef.current?.togglePause();
  };

  const handleMuteToggle = () => {
    engineRef.current?.toggleMute();
  };

  const handleExit = () => {
    setArenaOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 w-screen h-screen overflow-hidden bg-[#060908] text-[#F3F7F5] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="FitTrack Arena 3D Reflex Sprint"
    >
      {/* Full-bleed WebGL Canvas */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#070D0B]">
          <div className="max-w-sm w-full rounded-2xl border border-white/12 bg-[#111816] p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-bold">3D Graphics Unavailable</h2>
            <p className="text-sm text-[#9DB0A8]">{webglError}</p>
            <button
              type="button"
              onClick={handleExit}
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-[#04130D] font-semibold text-sm cursor-pointer"
            >
              Return to FitTrack AI
            </button>
          </div>
        </div>
      )}

      {/* Top Exit & Utility Row (always accessible, zero backdrop-filter over canvas) */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 p-4 sm:p-5 flex items-start justify-between gap-4 z-20">
        {hud.phase === 'playing' || hud.phase === 'paused' ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-[#0B1210]/90 border border-white/12 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8FA39B]">Score</div>
              <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-emerald-400 leading-tight">
                {hud.score.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl bg-[#0B1210]/90 border border-white/12 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8FA39B]">Distance</div>
              <div className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-white leading-tight">
                {hud.distanceMeters} m
              </div>
            </div>

            {hud.combo > 1 && (
              <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-emerald-300">Combo</div>
                <div className="font-mono text-lg font-bold tabular-nums text-emerald-300 leading-tight">
                  x{hud.combo}
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleExit}
            className="pointer-events-auto min-h-[42px] px-3.5 rounded-xl bg-[#0B1210]/92 border border-white/15 hover:border-emerald-400/50 text-xs font-medium inline-flex items-center gap-2 text-[#D5E3DD] cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Back to FitTrack</span>
          </button>
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <div
              className="rounded-xl bg-[#0B1210]/90 border border-white/12 px-3 py-2 flex items-center gap-1.5"
              aria-label={`${hud.shields} shields remaining`}
            >
              {[0, 1, 2].map((idx) => (
                <Shield
                  key={idx}
                  className={`w-4 h-4 ${
                    idx < hud.shields ? 'text-emerald-400 fill-emerald-400/30' : 'text-white/20'
                  }`}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleMuteToggle}
            aria-label={hud.muted ? 'Unmute game audio' : 'Mute game audio'}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B1210]/92 border border-white/15 hover:border-emerald-400/50 flex items-center justify-center text-[#D5E3DD] cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <button
              type="button"
              onClick={handlePauseToggle}
              aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B1210]/92 border border-white/15 hover:border-emerald-400/50 flex items-center justify-center text-[#D5E3DD] cursor-pointer"
            >
              {hud.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && !webglError && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between py-16 px-4 z-10">
          <div className="mt-4 flex flex-col items-center text-center">
            {/* Bespoke SVG Title Lockup */}
            <svg
              width="340"
              height="74"
              viewBox="0 0 340 74"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="max-w-full h-auto"
              aria-label="FitTrack Arena 3D"
            >
              <defs>
                <linearGradient id="arenaTitleGrad" x1="0" y1="0" x2="340" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="65%" stopColor="#A7F3D0" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
              <rect x="64" y="6" width="212" height="2" rx="1" fill="#10B981" fillOpacity="0.65" />
              <text
                x="170"
                y="42"
                textAnchor="middle"
                fill="url(#arenaTitleGrad)"
                fontFamily="Space Grotesk, Inter, system-ui, sans-serif"
                fontWeight="800"
                fontSize="34"
                letterSpacing="3"
              >
                ARENA 3D
              </text>
              <text
                x="170"
                y="62"
                textAnchor="middle"
                fill="#8FD5BC"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fontSize="11"
                letterSpacing="4"
              >
                REFLEX SPRINT
              </text>
            </svg>

            {personalBest > 0 && (
              <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#0B1210]/90 border border-emerald-500/35 px-3.5 py-1.5 text-xs font-mono tabular-nums text-emerald-300">
                <Trophy className="w-3.5 h-3.5" />
                <span>Personal Best: {personalBest.toLocaleString()}</span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3 mb-2">
            <button
              type="button"
              onClick={handleStart}
              className="min-h-[52px] px-9 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-[#04130D] font-display font-bold text-base tracking-wide inline-flex items-center gap-2.5 shadow-lg shadow-emerald-950/60 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Start Sprint</span>
            </button>
            <p className="text-xs text-[#A5B8B0] bg-[#0B1210]/85 border border-white/10 rounded-xl px-4 py-1.5">
              A / D or Arrows to Switch Lanes · Space to Jump · Esc to Pause
            </p>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE BOTTOM TOUCH / QUICK CONTROL DOCK (Playing only) */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex flex-col items-center gap-2 px-4 z-20">
          {controlsDockOpen && (
            <div className="pointer-events-auto flex items-center gap-2.5 bg-[#0B1210]/92 border border-white/12 rounded-2xl p-2">
              <button
                type="button"
                onClick={() => engineRef.current?.shiftLane(-1)}
                aria-label="Move left lane"
                className="min-h-[48px] min-w-[58px] rounded-xl bg-[#16201D] hover:bg-[#1E2C28] active:bg-emerald-500 active:text-[#04130D] flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.triggerJump()}
                aria-label="Jump hurdle"
                className="min-h-[48px] px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04130D] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
                <span>JUMP</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.shiftLane(1)}
                aria-label="Move right lane"
                className="min-h-[48px] min-w-[58px] rounded-xl bg-[#16201D] hover:bg-[#1E2C28] active:bg-emerald-500 active:text-[#04130D] flex items-center justify-center cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setControlsDockOpen((v) => !v)}
            className="pointer-events-auto min-h-[34px] px-3.5 rounded-xl bg-[#0B1210]/88 border border-white/12 text-[11px] font-medium text-[#A5B8B0] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{controlsDockOpen ? 'Hide Controls' : 'Touch Controls'}</span>
            {controlsDockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* PAUSED MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4 z-30">
          <div className="w-full max-w-sm rounded-2xl bg-[#0F1614] border border-white/12 p-6 space-y-5">
            <div className="text-center space-y-1">
              <h2 className="font-display text-2xl font-bold">Sprint Paused</h2>
              <p className="text-xs text-[#94AAA1] font-mono tabular-nums">
                Score {hud.score.toLocaleString()} · {hud.distanceMeters} m · {hud.orbsCollected} orbs
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04130D] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Sprint</span>
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="w-full min-h-[44px] rounded-xl bg-[#182320] hover:bg-[#1F2D29] text-white font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="w-full min-h-[44px] rounded-xl border border-white/12 hover:bg-white/5 text-[#C1D2CB] font-medium text-sm cursor-pointer"
              >
                Back to FitTrack AI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 bg-black/72 flex items-center justify-center p-4 z-30">
          <div className="w-full max-w-md rounded-2xl bg-[#0F1614] border border-white/12 p-6 space-y-5">
            <div className="text-center space-y-1.5">
              {newRecordAchieved && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>New Personal Best</span>
                </div>
              )}
              <h2 className="font-display text-2xl font-bold">Sprint Complete</h2>
              <div className="font-mono text-4xl font-bold tabular-nums text-emerald-400">
                {hud.score.toLocaleString()}
              </div>
              <p className="text-xs text-[#8FA39B]">Score saved to your FitTrack profile</p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#151F1C] border border-white/8 p-3 text-center">
                <div className="text-[10px] uppercase text-[#8FA39B]">Distance</div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                  {hud.distanceMeters} m
                </div>
              </div>
              <div className="rounded-xl bg-[#151F1C] border border-white/8 p-3 text-center">
                <div className="text-[10px] uppercase text-[#8FA39B]">Orbs</div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5 text-emerald-300">
                  {hud.orbsCollected}
                </div>
              </div>
              <div className="rounded-xl bg-[#151F1C] border border-white/8 p-3 text-center">
                <div className="text-[10px] uppercase text-[#8FA39B]">Max Combo</div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                  x{hud.maxCombo}
                </div>
              </div>
            </div>

            {gameSessions.length > 0 && (
              <div className="rounded-xl bg-[#131C19] border border-white/8 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#8FA39B]">
                  <span className="font-medium text-[#D2E0DA]">Top Personal Runs</span>
                  <span className="font-mono">Best: {Math.max(personalBest, hud.score).toLocaleString()}</span>
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {gameSessions.slice(0, 4).map((run, idx) => (
                    <div
                      key={run.id}
                      className="flex items-center justify-between text-xs font-mono tabular-nums py-1 border-t border-white/6 first:border-t-0"
                    >
                      <span className="text-[#9DB0A8]">
                        #{idx + 1} · {run.dateKey}
                      </span>
                      <span className="text-white font-semibold">
                        {run.score.toLocaleString()} pts · {run.distanceMeters}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04130D] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="min-h-[46px] rounded-xl border border-white/15 hover:bg-white/6 text-[#D2E0DA] font-medium text-sm cursor-pointer"
              >
                Back to FitTrack
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
