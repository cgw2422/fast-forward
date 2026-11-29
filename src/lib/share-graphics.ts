/**
 * Draws a shareable graphic on a canvas.
 *
 * Pure browser drawing, deliberately: the image is produced on the device,
 * from data already on screen, and never round-trips through the server. That
 * means no public URL is ever minted for a progress photo, and nothing a
 * person exports for themselves becomes visible inside Fast Forward.
 */

export type ShareFormat = 'SQUARE' | 'STORY' | 'LANDSCAPE';
export type ShareTheme = 'DARK' | 'LIGHT';

export const FORMATS: Record<ShareFormat, { width: number; height: number; label: string }> = {
  SQUARE: { width: 1080, height: 1080, label: 'Square · 1080×1080' },
  STORY: { width: 1080, height: 1920, label: 'Story · 1080×1920' },
  LANDSCAPE: { width: 1200, height: 630, label: 'Landscape · 1200×630' },
};

export const THEMES: Record<ShareTheme, { bg: string; ink: string; muted: string; accent: string }> = {
  DARK: { bg: '#101828', ink: '#F7F6F1', muted: '#8B93A3', accent: '#C7F43D' },
  LIGHT: { bg: '#F7F7F5', ink: '#101828', muted: '#5E6778', accent: '#5C780A' },
};

export type ShareSpec = {
  format: ShareFormat;
  theme: ShareTheme;
  /** The big line, e.g. "30 days". */
  headline: string;
  /** What it is, e.g. "without energy drinks". */
  subhead: string;
  /** Optional supporting line, e.g. "$180 saved". */
  detail?: string | null;
  caption?: string | null;
  displayName?: string | null;
  challengeName?: string | null;
  dateLabel?: string | null;
  showLogo: boolean;
  /** Already-loaded images: one for a single photo, two for before/after. */
  photos?: HTMLImageElement[];
  photoLabels?: string[];
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Picks the largest font size at which the text still fits the width. Without
 * this a long headline runs off the edge of the canvas.
 */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startPx: number,
  weight = 900
): number {
  let size = startPx;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  while (size > 24 && ctx.measureText(text).width > maxWidth) {
    size -= 4;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  }
  return size;
}

/**
 * Wraps text to a width and returns how tall it ended up. `maxLines` keeps a
 * long caption from running off the bottom of a crowded graphic; the overflow
 * is marked with an ellipsis rather than silently cut.
 */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 12
): number {
  const words = text.split(/\s+/);
  let line = '';
  let drawn = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      if (drawn + 1 >= maxLines) {
        ctx.fillText(`${line}…`, x, y + drawn * lineHeight);
        return (drawn + 1) * lineHeight;
      }
      ctx.fillText(line, x, y + drawn * lineHeight);
      drawn += 1;
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + drawn * lineHeight);
    drawn += 1;
  }
  return drawn * lineHeight;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.save();
  roundRect(ctx, x, y, w, h, 24);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/** Renders the graphic onto a canvas the caller owns. */
export function drawShareGraphic(canvas: HTMLCanvasElement, spec: ShareSpec): void {
  const { width, height } = FORMATS[spec.format];
  const palette = THEMES[spec.theme];
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pad = Math.round(width * 0.08);
  const contentWidth = width - pad * 2;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // A quiet accent bar, so the graphic reads as Fast Forward without shouting.
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 0, width, Math.round(height * 0.012));

  let y = pad + Math.round(height * 0.02);

  if (spec.showLogo) {
    ctx.fillStyle = palette.accent;
    ctx.font = `900 ${Math.round(width * 0.032)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('FAST FORWARD', pad, y + width * 0.03);
    y += Math.round(width * 0.062);
  }

  // Photos, when the person chose to include them.
  const photos = spec.photos ?? [];
  if (photos.length > 0) {
    const gap = Math.round(width * 0.025);
    const boxHeight =
      spec.format === 'STORY'
        ? Math.round(height * 0.42)
        : spec.format === 'LANDSCAPE'
          ? Math.round(height * 0.5)
          : Math.round(height * 0.4);
    const boxWidth =
      photos.length > 1 ? Math.round((contentWidth - gap) / 2) : Math.round(contentWidth * 0.62);

    photos.slice(0, 2).forEach((img, index) => {
      const x = pad + index * (boxWidth + gap);
      drawCoverImage(ctx, img, x, y, boxWidth, boxHeight);
      const label = spec.photoLabels?.[index];
      if (label) {
        ctx.fillStyle = palette.muted;
        ctx.font = `700 ${Math.round(width * 0.022)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(label, x + boxWidth / 2, y + boxHeight + Math.round(width * 0.045));
      }
    });
    y += boxHeight + Math.round(width * 0.08);
  }

  ctx.textAlign = 'left';

  // Measure the text block first so it can sit in the middle of the space
  // that is left, rather than clinging to the top of a tall story canvas.
  const headlineSize = fitFont(ctx, spec.headline, contentWidth, Math.round(width * 0.14));
  const headlineLine = Math.round(headlineSize * 1.1);
  ctx.font = `800 ${Math.round(width * 0.042)}px system-ui, sans-serif`;
  const subheadLine = Math.round(width * 0.055);
  const detailLine = Math.round(width * 0.048);
  const captionLine = Math.round(width * 0.04);

  const measure = (text: string, font: string, lineHeight: number) => {
    ctx.font = font;
    const words = text.split(/\s+/);
    let line = '';
    let lines = 1;
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width > contentWidth && line) {
        lines += 1;
        line = word;
      } else {
        line = candidate;
      }
    }
    return lines * lineHeight;
  };

  const blockHeight =
    measure(spec.headline, `900 ${headlineSize}px system-ui, sans-serif`, headlineLine) +
    Math.round(width * 0.03) +
    measure(spec.subhead, `800 ${Math.round(width * 0.042)}px system-ui, sans-serif`, subheadLine) +
    (spec.detail
      ? Math.round(width * 0.04) +
        measure(spec.detail, `700 ${Math.round(width * 0.036)}px system-ui, sans-serif`, detailLine)
      : 0) +
    (spec.caption
      ? Math.round(width * 0.05) +
        measure(spec.caption, `500 ${Math.round(width * 0.028)}px system-ui, sans-serif`, captionLine)
      : 0);

  const available = height - pad - y - Math.round(height * 0.08);
  if (available > blockHeight) y += Math.round((available - blockHeight) / 2);

  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${headlineSize}px system-ui, sans-serif`;
  y += wrap(ctx, spec.headline, pad, y + headlineSize * 0.85, contentWidth, headlineLine);

  ctx.fillStyle = palette.accent;
  ctx.font = `800 ${Math.round(width * 0.042)}px system-ui, sans-serif`;
  y += wrap(ctx, spec.subhead, pad, y + width * 0.03, contentWidth, subheadLine);

  if (spec.detail) {
    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${Math.round(width * 0.036)}px system-ui, sans-serif`;
    y += wrap(ctx, spec.detail, pad, y + width * 0.04, contentWidth, detailLine);
  }

  if (spec.caption) {
    // Whatever space is left after everything above, and no more.
    const roomLeft = height - pad - (y + width * 0.05);
    const lines = Math.max(1, Math.floor(roomLeft / captionLine));
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${Math.round(width * 0.028)}px system-ui, sans-serif`;
    y += wrap(ctx, spec.caption, pad, y + width * 0.05, contentWidth, captionLine, lines);
  }

  // Footer: who and when, only if they asked for it.
  const footer = [spec.displayName, spec.challengeName, spec.dateLabel].filter(Boolean).join('  ·  ');
  if (footer) {
    ctx.fillStyle = palette.muted;
    ctx.font = `600 ${Math.round(width * 0.026)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(footer, pad, height - pad);
  }
}

export function suggestedCaption(spec: {
  kind: string;
  headline: string;
  subhead: string;
  detail?: string | null;
}): string {
  switch (spec.kind) {
    case 'pact_milestone':
      return spec.detail
        ? `I've officially gone ${spec.headline.toLowerCase()} ${spec.subhead.toLowerCase()} and saved an estimated ${spec.detail.replace(' saved', '')}!`
        : `I've officially gone ${spec.headline.toLowerCase()} ${spec.subhead.toLowerCase()}!`;
    case 'money':
      return `I just reached ${spec.headline} in estimated savings by sticking to my Pact!`;
    case 'challenge_progress':
      return `${spec.headline} down. I'm staying consistent with my Fast Forward challenge.`;
    case 'challenge_complete':
      return '90 days of showing up, building better habits and making progress!';
    case 'activity':
      return `${spec.headline} ${spec.subhead.toLowerCase()}. Small choices, kept promises.`;
    default:
      return `${spec.headline} — ${spec.subhead}`;
  }
}
