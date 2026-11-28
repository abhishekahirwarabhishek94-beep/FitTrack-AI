export interface ShareCardStat {
  label: string;
  value: string;
}

export interface ShareCardPayload {
  kind: 'workout' | 'progress';
  headline: string;
  subtitle: string;
  athleteName: string;
  dateLabel: string;
  primaryMetricValue: string;
  primaryMetricLabel: string;
  streakDays: number;
  stats: ShareCardStat[];
  highlights: string[];
  activeDayDots: boolean[]; // 7 booleans representing last 7 days
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/**
 * Generates a crisp 1080x1350 (4:5 Instagram / WhatsApp friendly) PNG card
 * with FitTrack AI Obsidian + Emerald branding.
 */
export function renderProgressShareCard(payload: ShareCardPayload): HTMLCanvasElement {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Obsidian background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0D1311');
  bg.addColorStop(0.55, '#090C0B');
  bg.addColorStop(1, '#071410');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle emerald radial ambient glow top-right
  const glow = ctx.createRadialGradient(860, 180, 40, 860, 180, 520);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glow.addColorStop(0.6, 'rgba(16, 185, 129, 0.05)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric outer border
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 44);
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top Header: Brand Icon + Title + Date
  drawRoundedRect(ctx, 92, 92, 68, 68, 18);
  ctx.fillStyle = '#131B18';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand F + Chevron stroke inside icon box
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(111, 144);
  ctx.lineTo(111, 108);
  ctx.lineTo(140, 108);
  ctx.moveTo(111, 126);
  ctx.lineTo(132, 126);
  ctx.moveTo(139, 118);
  ctx.lineTo(148, 126);
  ctx.lineTo(139, 134);
  ctx.stroke();

  ctx.fillStyle = '#F3F7F5';
  ctx.font = '700 32px "Outfit", system-ui, -apple-system, sans-serif';
  ctx.fillText('FitTrack AI', 180, 124);
  ctx.fillStyle = '#8FA39B';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    payload.kind === 'workout' ? 'WORKOUT SUMMARY' : 'TRAINING PROGRESS',
    180,
    154
  );

  // Date & Athlete right aligned
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(payload.dateLabel, width - 92, 122);
  ctx.fillStyle = '#8FA39B';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, payload.athleteName || 'Athlete', 300), width - 92, 152);
  ctx.textAlign = 'left';

  // Headline + Subtitle
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Outfit", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, payload.headline, width - 184), 92, 268);

  ctx.fillStyle = '#9BB0A8';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, payload.subtitle, width - 184), 92, 314);

  // Hero Metric Card (Volume + Streak)
  drawRoundedRect(ctx, 92, 368, width - 184, 286, 32);
  const heroGrad = ctx.createLinearGradient(92, 368, width - 92, 654);
  heroGrad.addColorStop(0, '#141D1A');
  heroGrad.addColorStop(1, '#101816');
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(payload.primaryMetricLabel.toUpperCase(), 136, 430);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 84px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, payload.primaryMetricValue, 580), 136, 536);

  // Streak Accent Box on right side of hero card
  drawRoundedRect(ctx, width - 356, 412, 224, 198, 24);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('STREAK', width - 244, 456);
  ctx.fillStyle = '#34D399';
  ctx.font = '700 66px "JetBrains Mono", monospace';
  ctx.fillText(`${payload.streakDays}`, width - 244, 534);
  ctx.fillStyle = '#D1E7DF';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payload.streakDays === 1 ? 'DAY ACTIVE' : 'DAYS ACTIVE', width - 244, 578);
  ctx.textAlign = 'left';

  // 7-day consistency bar inside hero bottom-left
  ctx.fillStyle = '#8FA39B';
  ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('LAST 7 DAYS CONSISTENCY', 136, 586);
  const dots = payload.activeDayDots.slice(-7);
  for (let i = 0; i < 7; i++) {
    const active = Boolean(dots[i]);
    drawRoundedRect(ctx, 136 + i * 54, 602, 42, 12, 6);
    ctx.fillStyle = active ? '#10B981' : 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
  }

  // 3-Column Stats Row
  const stats = payload.stats.slice(0, 3);
  const cardGap = 24;
  const statW = (width - 184 - cardGap * 2) / 3;
  stats.forEach((stat, idx) => {
    const x = 92 + idx * (statW + cardGap);
    const y = 690;
    drawRoundedRect(ctx, x, y, statW, 174, 26);
    ctx.fillStyle = '#131918';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#8FA39B';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, stat.label, statW - 48), x + 28, y + 54);

    ctx.fillStyle = '#F3F7F5';
    ctx.font = '700 40px "JetBrains Mono", monospace';
    ctx.fillText(truncateText(ctx, stat.value, statW - 48), x + 28, y + 124);
  });

  // Highlights / Exercises Card
  drawRoundedRect(ctx, 92, 900, width - 184, 276, 28);
  ctx.fillStyle = '#121817';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(
    payload.kind === 'workout' ? 'SESSION HIGHLIGHTS' : 'TOP PERSONAL RECORDS',
    128,
    952
  );

  const lines = payload.highlights.slice(0, 4);
  if (lines.length === 0) {
    ctx.fillStyle = '#8FA39B';
    ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Consistent training builds lasting strength.', 128, 1020);
  } else {
    lines.forEach((line, idx) => {
      const y = 1006 + idx * 46;
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(136, y - 8, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E5EFEA';
      ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, line, width - 290), 156, y);
    });
  }

  // Branded Footer
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  drawRoundedRect(ctx, 92, 1208, width - 184, 68, 20);
  ctx.fill();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 24px "Outfit", system-ui, sans-serif';
  ctx.fillText('Tracked with FitTrack AI', 124, 1250);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#A9BCB5';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('Train Smart. Live Strong.', width - 124, 1250);
  ctx.textAlign = 'left';

  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Unable to export summary card image.'));
    }, 'image/png');
  });
}
