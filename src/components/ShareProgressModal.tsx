import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Share2 } from 'lucide-react';
import {
  canvasToPngBlob,
  renderProgressShareCard,
  ShareCardPayload,
} from '../utils/shareCard';
import { Button, ModalSheet } from './ui/DesignSystem';

interface ShareProgressModalProps {
  open: boolean;
  payload: ShareCardPayload | null;
  onClose: () => void;
}

export function ShareProgressModal({ open, payload, onClose }: ShareProgressModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!open || !payload) {
      setPreviewUrl(null);
      setPngBlob(null);
      setStatusNote(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    const canvas = renderProgressShareCard(payload);
    canvasToPngBlob(canvas)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPngBlob(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setStatusNote('Unable to render preview card.');
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, payload]);

  const fileName = payload
    ? `fittrack-${payload.kind}-${payload.dateLabel.replace(/[^a-zA-Z0-9_-]/g, '')}.png`
    : 'fittrack-progress.png';

  const shareCaption = payload
    ? `${payload.headline} — ${payload.primaryMetricValue} (${payload.primaryMetricLabel}) · ${payload.streakDays}-day streak. Tracked with FitTrack AI!`
    : 'Tracked with FitTrack AI!';

  const handleDownload = () => {
    if (!pngBlob) return;
    const url = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusNote('PNG card saved — ready to share on WhatsApp or Instagram.');
  };

  const handleNativeShare = async () => {
    if (!pngBlob) return;
    setSharing(true);
    setStatusNote(null);
    try {
      const file = new File([pngBlob], fileName, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: 'FitTrack AI Progress',
          text: shareCaption,
          files: [file],
        });
        setStatusNote('Shared successfully!');
        return;
      }

      // Fallback: download image + copy caption
      handleDownload();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareCaption).catch(() => {});
        setStatusNote('Card downloaded & caption copied for WhatsApp / Instagram.');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        handleDownload();
      }
    } finally {
      setSharing(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareCaption);
        setStatusNote('Caption copied to clipboard.');
      }
    } catch {
      setStatusNote('Clipboard access unavailable in this browser.');
    }
  };

  return (
    <ModalSheet
      open={open}
      title="Share Your Progress"
      subtitle="4:5 high-resolution card formatted for WhatsApp Status & Instagram Stories"
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-[#090C0B] flex items-center justify-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="FitTrack AI shareable progress summary card"
              className="w-full max-h-[440px] object-contain"
            />
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-[#8FA39B]">
              Rendering summary card...
            </div>
          )}
        </div>

        {statusNote && (
          <div className="rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/25 dark:border-emerald-400/25 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusNote}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button
            variant="primary"
            fullWidth
            loading={sharing}
            disabled={!pngBlob}
            onClick={() => void handleNativeShare()}
          >
            <Share2 className="w-4 h-4" />
            Share Card
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={!pngBlob}
            onClick={handleDownload}
          >
            <Download className="w-4 h-4" />
            Download PNG
          </Button>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyCaption()}
          className="w-full min-h-[38px] rounded-xl text-xs text-[#556961] dark:text-[#8FA39B] hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy share caption
        </button>
      </div>
    </ModalSheet>
  );
}
