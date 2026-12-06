import type { AspectRatio, BrandReference, TemplatePreset } from '../types/news';

export const BM_EMBLEM_URL = '/src/assets/images/bm_news_emblem_1796587278703.jpg';
export const DEFAULT_BACKDROP_URL = '/src/assets/images/editorial_backdrop_default_1796587279481.jpg';
export const HERO_NEWSROOM_URL = '/src/assets/images/hero_newsroom_desk_1796587280141.jpg';

export interface GraphicRenderInput {
  headline: string;
  subheadline: string;
  category: string;
  region: string;
  sourceAttribution: string;
  aspectRatio: AspectRatio;
  templatePreset: TemplatePreset;
  styleRef?: BrandReference | null;
  backdropUrl?: string | null;
  dateLabel?: string;
}

export function getCanvasDimensions(ratio: AspectRatio): { width: number; height: number } {
  if (ratio === '4:5') return { width: 1080, height: 1350 };
  if (ratio === '16:9') return { width: 1280, height: 720 };
  return { width: 1080, height: 1080 };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.width / img.height;
  const targetRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  } else if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 4) {
      last = last.slice(0, -1).trimEnd();
    }
    if (words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

/**
 * Renders a crisp, publication-grade BM NEWS graphic directly onto an HTML5 Canvas.
 * Respects uploaded Brand Reference color palettes & layout presets.
 */
export async function renderBmNewsGraphic(
  canvas: HTMLCanvasElement,
  input: GraphicRenderInput
): Promise<string> {
  const { width, height } = getCanvasDimensions(input.aspectRatio);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = input.styleRef?.backgroundColor || '#070D19';
  const primary = input.styleRef?.primaryColor || '#0E1729';
  const accent = input.styleRef?.accentColor || '#D4AF37';
  const textCol = input.styleRef?.textColor || '#F8FAFC';

  const pad = Math.round(width * 0.068);
  const dateText =
    input.dateLabel ||
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  // Base fill
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const [backdropImg, emblemImg] = await Promise.all([
    loadImage(input.backdropUrl || DEFAULT_BACKDROP_URL),
    loadImage(BM_EMBLEM_URL),
  ]);

  if (input.templatePreset === 'broadcast-split') {
    // Upper or left media pane + solid editorial typography pane
    const isWide = input.aspectRatio === '16:9';
    if (isWide) {
      const splitX = Math.round(width * 0.48);
      if (backdropImg) {
        drawCoverImage(ctx, backdropImg, splitX, 0, width - splitX, height);
        const fade = ctx.createLinearGradient(splitX, 0, splitX + 120, 0);
        fade.addColorStop(0, bg);
        fade.addColorStop(1, 'rgba(7,13,25,0)');
        ctx.fillStyle = fade;
        ctx.fillRect(splitX, 0, 120, height);
      }
      ctx.fillStyle = primary;
      ctx.fillRect(0, 0, splitX, height);
      ctx.fillStyle = accent;
      ctx.fillRect(splitX - 2, 0, 2, height);
    } else {
      const splitY = Math.round(height * 0.44);
      if (backdropImg) {
        drawCoverImage(ctx, backdropImg, 0, 0, width, splitY);
        const scrim = ctx.createLinearGradient(0, 0, 0, splitY);
        scrim.addColorStop(0, 'rgba(7,13,25,0.55)');
        scrim.addColorStop(0.65, 'rgba(7,13,25,0.18)');
        scrim.addColorStop(1, bg);
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, splitY);
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, splitY, width, height - splitY);
      ctx.fillStyle = accent;
      ctx.fillRect(pad, splitY, width - pad * 2, 2);
    }
  } else {
    // Full-bleed atmospheric backdrop with measured contrast scrim
    if (backdropImg) {
      ctx.save();
      ctx.globalAlpha = input.templatePreset === 'quote-card' ? 0.34 : 0.72;
      drawCoverImage(ctx, backdropImg, 0, 0, width, height);
      ctx.restore();
    }

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    if (input.templatePreset === 'breaking-wire') {
      grad.addColorStop(0, 'rgba(7, 13, 25, 0.76)');
      grad.addColorStop(0.35, 'rgba(7, 13, 25, 0.42)');
      grad.addColorStop(0.75, 'rgba(7, 13, 25, 0.90)');
      grad.addColorStop(1, bg);
    } else if (input.templatePreset === 'quote-card') {
      grad.addColorStop(0, 'rgba(7, 13, 25, 0.72)');
      grad.addColorStop(0.5, 'rgba(7, 13, 25, 0.65)');
      grad.addColorStop(1, 'rgba(7, 13, 25, 0.92)');
    } else {
      grad.addColorStop(0, 'rgba(7, 13, 25, 0.65)');
      grad.addColorStop(0.4, 'rgba(7, 13, 25, 0.25)');
      grad.addColorStop(0.72, 'rgba(7, 13, 25, 0.86)');
      grad.addColorStop(1, bg);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle architectural outer hairline frame
  ctx.strokeStyle = `${accent}44`;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top gold hairline bar
  ctx.fillStyle = accent;
  ctx.fillRect(24, 24, width - 48, input.templatePreset === 'breaking-wire' ? 8 : 4);

  // Top masthead lockup (Emblem + BM NEWS + date)
  const mastY = pad - 4;
  const emblemSize = 46;
  if (emblemImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pad + emblemSize / 2, mastY + emblemSize / 2, emblemSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    drawCoverImage(ctx, emblemImg, pad, mastY, emblemSize, emblemSize);
    ctx.restore();
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pad + emblemSize / 2, mastY + emblemSize / 2, emblemSize / 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const textStartX = pad + (emblemImg ? emblemSize + 16 : 0);
  ctx.fillStyle = textCol;
  ctx.font = '700 28px "Playfair Display", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('BM NEWS', textStartX, mastY + 18);

  ctx.fillStyle = accent;
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GLOBAL DISPATCH', textStartX, mastY + 40);

  // Right date stamp
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = `${textCol}B3`;
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText(dateText, width - pad, mastY + 24);
  ctx.restore();

  // Compute text content zone based on template preset
  const isWideSplit = input.templatePreset === 'broadcast-split' && input.aspectRatio === '16:9';
  const maxTextWidth = isWideSplit ? Math.round(width * 0.48) - pad * 1.6 : width - pad * 2;
  const headlineSize =
    input.aspectRatio === '16:9'
      ? isWideSplit
        ? 44
        : 54
      : input.templatePreset === 'quote-card'
        ? 56
        : 60;
  const lineHeight = Math.round(headlineSize * 1.18);

  const displayHeadline = (input.headline || 'Select a story to compose your BM NEWS graphic').trim();
  const displaySub = (input.subheadline || '').trim();

  ctx.font = `${input.templatePreset === 'quote-card' ? 'italic ' : ''}700 ${headlineSize}px "Playfair Display", Georgia, serif`;
  const headlineLines = wrapText(ctx, displayHeadline, maxTextWidth, input.aspectRatio === '4:5' ? 5 : 4);

  const subSize = input.aspectRatio === '16:9' ? 21 : 24;
  ctx.font = `400 ${subSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const subLines = displaySub ? wrapText(ctx, displaySub, maxTextWidth, 3) : [];

  const blockHeight =
    40 + // kicker
    headlineLines.length * lineHeight +
    (subLines.length ? 22 + subLines.length * Math.round(subSize * 1.45) : 0);

  let contentY: number;
  if (input.templatePreset === 'quote-card') {
    contentY = Math.round((height - blockHeight) / 2) + 10;
  } else if (input.templatePreset === 'broadcast-split' && !isWideSplit) {
    contentY = Math.round(height * 0.44) + 54;
  } else {
    contentY = height - pad - 86 - blockHeight;
  }

  // Kicker line (Breaking / Category · Region)
  const kickerPrefix = input.templatePreset === 'breaking-wire' ? 'BREAKING  ·  ' : '';
  const kickerText = `${kickerPrefix}${input.category || 'World'}  ·  ${input.region || 'Global'}`.toUpperCase();

  if (input.templatePreset === 'breaking-wire') {
    ctx.fillStyle = accent;
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    const kw = ctx.measureText(kickerText).width + 26;
    ctx.fillRect(pad, contentY - 14, kw, 30);
    ctx.fillStyle = '#070D19';
    ctx.textBaseline = 'middle';
    ctx.fillText(kickerText, pad + 13, contentY + 1);
  } else {
    ctx.fillStyle = accent;
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(kickerText, pad, contentY);
  }

  // Quote mark flourish for quote-card
  if (input.templatePreset === 'quote-card') {
    ctx.fillStyle = `${accent}66`;
    ctx.font = '700 120px "Playfair Display", Georgia, serif';
    ctx.fillText('“', pad - 6, contentY - 46);
  }

  // Headline lines
  ctx.fillStyle = textCol;
  ctx.font = `${input.templatePreset === 'quote-card' ? 'italic ' : ''}700 ${headlineSize}px "Playfair Display", Georgia, serif`;
  ctx.textBaseline = 'top';
  let cursorY = contentY + 26;
  for (const line of headlineLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += lineHeight;
  }

  // Subheadline deck
  if (subLines.length > 0) {
    cursorY += 18;
    ctx.fillStyle = `${textCol}CC`;
    ctx.font = `400 ${subSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    for (const line of subLines) {
      ctx.fillText(line, pad, cursorY);
      cursorY += Math.round(subSize * 1.45);
    }
  }

  // Footer attribution bar
  const footerY = height - pad - 20;
  ctx.strokeStyle = `${textCol}26`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - 24);
  ctx.lineTo(isWideSplit ? pad + maxTextWidth : width - pad, footerY - 24);
  ctx.stroke();

  ctx.fillStyle = `${textCol}99`;
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.textBaseline = 'middle';
  const sourceLabel = input.sourceAttribution
    ? `SOURCE: ${input.sourceAttribution.toUpperCase()}`
    : 'BM NEWS GLOBAL DESK';
  ctx.fillText(sourceLabel, pad, footerY);

  if (!isWideSplit) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('bmnews.global', width - pad, footerY);
    ctx.restore();
  }

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}
