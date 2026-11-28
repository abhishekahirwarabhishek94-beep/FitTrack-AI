import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __fittrackMapsQuotaExceeded?: boolean;
  }
}

const MAPS_QUOTA_PATTERN =
  /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|Quota|OverQueryLimitMapError|ApiTargetBlockedMapError|429|rate limit/i;

function notifyMapsQuota(reason: string) {
  window.__fittrackMapsQuotaExceeded = true;
  window.dispatchEvent(new CustomEvent('fittrack:maps-quota', { detail: { reason } }));
}

window.gm_authFailure = () => {
  notifyMapsQuota('Google Maps authentication or daily demo quota limit reached.');
};

window.addEventListener('error', (event) => {
  const msg = String(event?.message ?? '');
  if (MAPS_QUOTA_PATTERN.test(msg) && /maps|google|places|routes/i.test(msg)) {
    notifyMapsQuota(msg);
  }
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  const msg = typeof reason === 'string' ? reason : String(reason?.message ?? '');
  if (MAPS_QUOTA_PATTERN.test(msg) && /maps|google|places|routes/i.test(msg)) {
    notifyMapsQuota(msg);
  }
});

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore service worker registration errors in restricted embedded previews
      },
    });
  } catch {
    // Service worker optional
  }
}

createRoot(document.getElementById('root')!).render(<App />);
