import React, { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button, ModalSheet } from './ui/DesignSystem';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'card';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstalled, isIOS, canNativePrompt, triggerInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canNativePrompt) {
      const outcome = await triggerInstall();
      if (outcome !== 'unavailable') return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-600/10 dark:bg-emerald-500/12 hover:bg-emerald-600/15 dark:hover:bg-emerald-500/18 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5">
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Install App</span>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider opacity-80">PWA</span>
        </button>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F3F6F5] dark:bg-[#0D1211] border border-emerald-600/20 dark:border-emerald-400/20">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-semibold">Install FitTrack AI on Your Device</div>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Launch full-screen from your Android or iOS home screen with offline workout caching.
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => void handleClick()}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {canNativePrompt ? 'Install Now' : 'Add to Home Screen'}
          </Button>
        </div>
      )}

      <ModalSheet
        open={guideOpen}
        title="Install FitTrack AI"
        subtitle="Add FitTrack AI to your home screen for a native full-screen app experience"
        onClose={() => setGuideOpen(false)}
      >
        <div className="space-y-4 text-sm">
          {isIOS ? (
            <ol className="space-y-3 text-xs text-[#3A4C45] dark:text-[#B9CCC5] list-decimal list-inside leading-relaxed">
              <li>
                Open FitTrack AI in <strong>Safari</strong> on your iPhone or iPad.
              </li>
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <Share className="w-3.5 h-3.5 inline" aria-hidden="true" /> Share
                </span>{' '}
                button in the Safari toolbar.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-xs text-[#3A4C45] dark:text-[#B9CCC5] list-decimal list-inside leading-relaxed">
              <li>
                Open FitTrack AI directly in <strong>Chrome</strong>, <strong>Edge</strong>, or your Android browser.
              </li>
              <li>
                Tap the browser menu (<strong>⋮</strong>) or the install icon in the address bar.
              </li>
              <li>
                Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> to launch FitTrack AI standalone.
              </li>
            </ol>
          )}

          <div className="pt-2">
            <Button variant="secondary" fullWidth onClick={() => setGuideOpen(false)}>
              Got it
            </Button>
          </div>
        </div>
      </ModalSheet>
    </>
  );
}
