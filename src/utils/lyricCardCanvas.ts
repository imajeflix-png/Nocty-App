import { AmbientPalette, Track } from '../types/music';
import { formatDuration } from './audioUtils';
import { drawAppleEmojiOnCanvas, loadAppleEmojiCanvasImage } from './appleEmojiCanvas';

export type LyricCardStyle = 'glass-player' | 'big-lyrics' | 'editorial-poster';
export type LyricCardBgMode = 'dynamic-cover' | 'custom-photo' | 'dark-glass' | 'aura-gradient';
export type LyricCardFont = 'jakarta' | 'playfair' | 'system';

export interface LyricCardRenderOptions {
  track: Track;
  lines: string[];
  palette: AmbientPalette;
  cardStyle?: LyricCardStyle;
  bgMode?: LyricCardBgMode;
  fontChoice?: LyricCardFont;
  customPhotoUrl?: string | null;
  progressRatio?: number;
  currentTimeSec?: number;
  durationSec?: number;
}

export interface LyricCardRenderResult {
  blob: Blob;
  dataUrl: string;
}

function getFontStack(fontChoice: LyricCardFont): {
  display: string;
  body: string;
  isSerif: boolean;
} {
  if (fontChoice === 'playfair') {
    return {
      display: '"Playfair Display", Georgia, "Times New Roman", serif',
      body: '"Playfair Display", Georgia, "Times New Roman", serif',
      isSerif: true,
    };
  }
  if (fontChoice === 'system') {
    return {
      display: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif',
      body: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif',
      isSerif: false,
    };
  }
  return {
    display: '"Plus Jakarta Sans", Inter, system-ui, sans-serif',
    body: '"DM Sans", "Plus Jakarta Sans", Inter, system-ui, sans-serif',
    isSerif: false,
  };
}

async function loadCorsSafeImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;

  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  const tryDirect = () =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const direct = await tryDirect();
  if (direct) return direct;

  try {
    const resp = await fetch(src, { mode: 'cors' });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = objUrl;
    });
    URL.revokeObjectURL(objUrl);
    return img;
  } catch {
    return null;
  }
}

function drawCoverFit(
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
  } else if (imgRatio < targetRatio) {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedRectPath(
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function drawArtworkOrFallback(
  ctx: CanvasRenderingContext2D,
  coverImg: HTMLImageElement | null,
  track: Track,
  palette: AmbientPalette,
  x: number,
  y: number,
  size: number,
  radius: number
) {
  const { primary, secondary } = palette;

  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, radius);
  ctx.clip();

  if (coverImg) {
    drawCoverFit(ctx, coverImg, x, y, size, size);
  } else {
    const fallbackGrad = ctx.createLinearGradient(x, y, x + size, y + size);
    fallbackGrad.addColorStop(0, `rgb(${primary.r}, ${primary.g}, ${primary.b})`);
    fallbackGrad.addColorStop(1, `rgb(${secondary.r}, ${secondary.g}, ${secondary.b})`);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(x, y, size, size);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 ${Math.round(size * 0.34)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((track.title.trim()[0] || 'N').toUpperCase(), x + size / 2, y + size / 2);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, radius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bgMode: LyricCardBgMode,
  palette: AmbientPalette,
  coverImg: HTMLImageElement | null,
  customPhotoImg: HTMLImageElement | null
) {
  const { primary, secondary } = palette;

  ctx.fillStyle = '#09090C';
  ctx.fillRect(0, 0, width, height);

  if (bgMode === 'custom-photo' && customPhotoImg) {
    drawCoverFit(ctx, customPhotoImg, 0, 0, width, height);
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, 'rgba(8, 8, 12, 0.42)');
    scrim.addColorStop(0.5, 'rgba(8, 8, 12, 0.26)');
    scrim.addColorStop(1, 'rgba(8, 8, 12, 0.62)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (bgMode === 'dynamic-cover' && coverImg) {
    ctx.save();
    ctx.filter = 'blur(54px) brightness(0.62) saturate(1.38)';
    // Scale slightly larger so blurred edges don't darken corners
    drawCoverFit(ctx, coverImg, -80, -80, width + 160, height + 160);
    ctx.restore();

    const softGlow = ctx.createRadialGradient(
      width * 0.3,
      height * 0.25,
      30,
      width * 0.3,
      height * 0.25,
      width * 0.85
    );
    softGlow.addColorStop(0, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.36)`);
    softGlow.addColorStop(1, 'rgba(9, 9, 12, 0)');
    ctx.fillStyle = softGlow;
    ctx.fillRect(0, 0, width, height);

    const vignette = ctx.createLinearGradient(0, 0, 0, height);
    vignette.addColorStop(0, 'rgba(9, 9, 12, 0.34)');
    vignette.addColorStop(0.5, 'rgba(9, 9, 12, 0.18)');
    vignette.addColorStop(1, 'rgba(9, 9, 12, 0.68)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (bgMode === 'dark-glass') {
    const slateOrb1 = ctx.createRadialGradient(
      width * 0.2,
      height * 0.18,
      40,
      width * 0.2,
      height * 0.18,
      width * 0.85
    );
    slateOrb1.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
    slateOrb1.addColorStop(0.6, 'rgba(148, 163, 184, 0.04)');
    slateOrb1.addColorStop(1, 'rgba(9, 9, 12, 0)');
    ctx.fillStyle = slateOrb1;
    ctx.fillRect(0, 0, width, height);

    const slateOrb2 = ctx.createRadialGradient(
      width * 0.82,
      height * 0.78,
      40,
      width * 0.82,
      height * 0.78,
      width * 0.9
    );
    slateOrb2.addColorStop(0, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.22)`);
    slateOrb2.addColorStop(1, 'rgba(9, 9, 12, 0)');
    ctx.fillStyle = slateOrb2;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // 'aura-gradient' (or fallback when dynamic-cover has no cover image)
  const topGlow = ctx.createRadialGradient(
    width * 0.24,
    height * 0.22,
    40,
    width * 0.24,
    height * 0.22,
    width * 0.95
  );
  topGlow.addColorStop(0, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.78)`);
  topGlow.addColorStop(0.55, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.24)`);
  topGlow.addColorStop(1, 'rgba(9, 9, 12, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(
    width * 0.78,
    height * 0.76,
    40,
    width * 0.78,
    height * 0.76,
    width * 0.95
  );
  bottomGlow.addColorStop(0, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.68)`);
  bottomGlow.addColorStop(0.55, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.20)`);
  bottomGlow.addColorStop(1, 'rgba(9, 9, 12, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  const centerAura = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    20,
    width * 0.5,
    height * 0.45,
    width * 0.72
  );
  centerAura.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  centerAura.addColorStop(1, 'rgba(9, 9, 12, 0)');
  ctx.fillStyle = centerAura;
  ctx.fillRect(0, 0, width, height);
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  headphoneImg: HTMLImageElement | null,
  sparkleImg: HTMLImageElement | null,
  fontStack: string
) {
  ctx.save();
  const wmText = 'Nocty • Intimate Music';
  ctx.font = `600 26px ${fontStack}`;
  const wmW = ctx.measureText(wmText).width;
  const emojiSz = 28;
  const totalWmW = emojiSz + 12 + wmW + 12 + emojiSz;
  const startWmX = width / 2 - totalWmW / 2;
  const wmY = height - 112;

  drawAppleEmojiOnCanvas(ctx, headphoneImg, '1f3a7', startWmX, wmY - emojiSz / 2, emojiSz);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText(wmText, startWmX + emojiSz + 12, wmY);
  drawAppleEmojiOnCanvas(
    ctx,
    sparkleImg,
    '2728',
    startWmX + emojiSz + 12 + wmW + 12,
    wmY - emojiSz / 2,
    emojiSz
  );
  ctx.restore();
}

export async function renderLyricCardPng({
  track,
  lines,
  palette,
  cardStyle = 'glass-player',
  bgMode = 'dynamic-cover',
  fontChoice = 'jakarta',
  customPhotoUrl = null,
  progressRatio = 0.36,
  currentTimeSec = 58,
  durationSec,
}: LyricCardRenderOptions): Promise<LyricCardRenderResult> {
  const width = 1080;
  const height = 1920;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  const fonts = getFontStack(fontChoice);
  const cleanLines = (lines.length > 0 ? lines : [track.title]).slice(0, 4);

  const [coverImg, customPhotoImg, headphoneEmojiImg, sparkleEmojiImg] = await Promise.all([
    loadCorsSafeImage(track.coverUrl),
    bgMode === 'custom-photo' && customPhotoUrl ? loadCorsSafeImage(customPhotoUrl) : Promise.resolve(null),
    loadAppleEmojiCanvasImage('1f3a7'),
    loadAppleEmojiCanvasImage('2728'),
  ]);

  // 1. Background (4 options)
  drawBackgroundLayer(ctx, width, height, bgMode, palette, coverImg, customPhotoImg);

  // 2. Card Style (3 options)
  if (cardStyle === 'glass-player') {
    // Style 1: Auvalys / iOS 26 Floating Liquid Glass Player Widget
    const cardX = 86;
    const cardW = width - cardX * 2;
    const cardY = 350;
    const cardH = 1160;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.46)';
    ctx.shadowBlur = 58;
    ctx.shadowOffsetY = 26;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 54);
    const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    glassGrad.addColorStop(0, 'rgba(24, 24, 30, 0.62)');
    glassGrad.addColorStop(0.5, 'rgba(18, 18, 24, 0.50)');
    glassGrad.addColorStop(1, 'rgba(14, 14, 18, 0.64)');
    ctx.fillStyle = glassGrad;
    ctx.fill();
    ctx.restore();

    // Specular Caustic Glass Border
    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 54);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cardX + 54, cardY + 2);
    ctx.lineTo(cardX + cardW - 54, cardY + 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    const padX = 56;
    const innerLeft = cardX + padX;
    const innerRight = cardX + cardW - padX;
    const innerW = innerRight - innerLeft;

    // Header Row inside Glass Player: Cover Thumbnail + Track/Artist + Equalizer Glyph
    const thumbSz = 128;
    const thumbY = cardY + 56;
    drawArtworkOrFallback(ctx, coverImg, track, palette, innerLeft, thumbY, thumbSz, 24);

    const metaX = innerLeft + thumbSz + 28;
    const metaMaxW = innerRight - metaX - 64;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 36px ${fonts.display}`;
    ctx.fillText(fitSingleLineText(ctx, track.title, metaMaxW), metaX, thumbY + 22);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `${fonts.isSerif ? 'italic ' : ''}500 26px ${fonts.body}`;
    ctx.fillText(fitSingleLineText(ctx, track.artist, metaMaxW), metaX, thumbY + 72);

    // Subtle 4-bar waveform glyph on top-right
    const eqX = innerRight - 42;
    const eqBaseY = thumbY + 78;
    const eqHeights = [22, 38, 28, 18];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    eqHeights.forEach((bh, i) => {
      drawRoundedRectPath(ctx, eqX + i * 10, eqBaseY - bh, 6, bh, 3);
      ctx.fill();
    });

    // Divider line
    const divY = thumbY + thumbSz + 40;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerLeft, divY);
    ctx.lineTo(innerRight, divY);
    ctx.stroke();

    // Synced Lyrics Zone inside Glass Player
    const lyricsTop = divY + 44;
    const lyricsBottom = cardY + cardH - 254;
    const lyricsMaxH = lyricsBottom - lyricsTop;

    let fontSize = cleanLines.length <= 2 ? 54 : cleanLines.length === 3 ? 47 : 42;
    let wrappedParagraphs: string[][] = [];
    let lineHeight = fontSize * 1.32;
    let paragraphGap = 24;

    while (fontSize >= 28) {
      ctx.font = `700 ${fontSize}px ${fonts.display}`;
      lineHeight = fontSize * 1.32;
      paragraphGap = Math.round(fontSize * 0.42);
      wrappedParagraphs = cleanLines.map((line) => wrapTextLines(ctx, line, innerW - 12));
      const totalLines = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
      const totalH =
        totalLines * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
      if (totalH <= lyricsMaxH) break;
      fontSize -= 3;
    }

    const totalLinesCount = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
    const totalBlockH =
      totalLinesCount * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
    let cursorY = lyricsTop + Math.max(0, (lyricsMaxH - totalBlockH) / 2);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${fontSize}px ${fonts.display}`;

    for (let pIdx = 0; pIdx < wrappedParagraphs.length; pIdx++) {
      const grp = wrappedParagraphs[pIdx];
      // Apple Music active/echo contrast: middle lines bright white, trailing gentle glow
      ctx.fillStyle = pIdx === wrappedParagraphs.length - 1 && wrappedParagraphs.length >= 3
        ? 'rgba(255, 255, 255, 0.80)'
        : '#FFFFFF';
      for (const wrappedLine of grp) {
        ctx.fillText(wrappedLine, innerLeft, cursorY);
        cursorY += lineHeight;
      }
      if (pIdx < wrappedParagraphs.length - 1) {
        cursorY += paragraphGap;
      }
    }

    // Bottom Player Scrubber & Transport Controls
    const barY = cardY + cardH - 196;
    const barH = 10;
    const clampedRatio = Math.min(0.92, Math.max(0.12, progressRatio));

    drawRoundedRectPath(ctx, innerLeft, barY, innerW, barH, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();

    drawRoundedRectPath(ctx, innerLeft, barY, Math.round(innerW * clampedRatio), barH, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Scrubber knob
    ctx.beginPath();
    ctx.arc(innerLeft + Math.round(innerW * clampedRatio), barY + barH / 2, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Timestamps
    const totalDur = Math.max(120, Math.round(durationSec || track.duration || 205));
    const curSec = Math.round(
      typeof currentTimeSec === 'number' && currentTimeSec > 0
        ? currentTimeSec
        : totalDur * clampedRatio
    );
    ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.textAlign = 'left';
    ctx.fillText(formatDuration(curSec), innerLeft, barY + 24);
    ctx.textAlign = 'right';
    ctx.fillText(`-${formatDuration(Math.max(0, totalDur - curSec))}`, innerRight, barY + 24);

    // Transport Glyphs (Prev | Pause Circle | Next)
    const ctrlY = cardY + cardH - 86;
    const cx = width / 2;

    // White circular Pause/Play badge
    ctx.beginPath();
    ctx.arc(cx, ctrlY, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.fillStyle = '#121216';
    drawRoundedRectPath(ctx, cx - 10, ctrlY - 12, 7, 24, 2);
    ctx.fill();
    drawRoundedRectPath(ctx, cx + 3, ctrlY - 12, 7, 24, 2);
    ctx.fill();

    // Previous icon
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - 110, ctrlY);
    ctx.lineTo(cx - 84, ctrlY - 14);
    ctx.lineTo(cx - 84, ctrlY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 116, ctrlY - 13, 5, 26);

    // Next icon
    ctx.beginPath();
    ctx.moveTo(cx + 110, ctrlY);
    ctx.lineTo(cx + 84, ctrlY - 14);
    ctx.lineTo(cx + 84, ctrlY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx + 111, ctrlY - 13, 5, 26);
  } else if (cardStyle === 'big-lyrics') {
    // Style 2: Apple Music Bold Big-Lyrics Focus
    const pillW = 760;
    const pillH = 126;
    const pillX = (width - pillW) / 2;
    const pillY = 178;

    ctx.save();
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 63);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawArtworkOrFallback(ctx, coverImg, track, palette, pillX + 20, pillY + 20, 86, 43);

    const tx = pillX + 126;
    const tmaxW = pillW - 160;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 32px ${fonts.display}`;
    ctx.fillText(fitSingleLineText(ctx, track.title, tmaxW), tx, pillY + 26);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `${fonts.isSerif ? 'italic ' : ''}500 24px ${fonts.body}`;
    ctx.fillText(fitSingleLineText(ctx, track.artist, tmaxW), tx, pillY + 68);

    // Huge Expressive Lyric Typography in Center Canvas
    const innerMaxW = width - 176;
    const innerMaxH = 1140;
    let fontSize = cleanLines.length <= 2 ? 78 : cleanLines.length === 3 ? 68 : 58;
    let wrappedParagraphs: string[][] = [];
    let lineHeight = fontSize * 1.24;
    let paragraphGap = 36;

    while (fontSize >= 36) {
      ctx.font = `800 ${fontSize}px ${fonts.display}`;
      lineHeight = fontSize * 1.24;
      paragraphGap = Math.round(fontSize * 0.48);
      wrappedParagraphs = cleanLines.map((line) => wrapTextLines(ctx, line, innerMaxW));
      const totalLines = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
      const totalH =
        totalLines * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
      if (totalH <= innerMaxH) break;
      fontSize -= 4;
    }

    const totalLinesCount = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
    const totalBlockH =
      totalLinesCount * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
    let cursorY = 410 + Math.max(0, (innerMaxH - totalBlockH) / 2);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${fontSize}px ${fonts.display}`;

    for (let pIdx = 0; pIdx < wrappedParagraphs.length; pIdx++) {
      const grp = wrappedParagraphs[pIdx];
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 24;
      ctx.fillStyle =
        pIdx === 0 || pIdx === 1 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.78)';
      for (const wrappedLine of grp) {
        ctx.fillText(wrappedLine, 92, cursorY);
        cursorY += lineHeight;
      }
      ctx.restore();
      if (pIdx < wrappedParagraphs.length - 1) {
        cursorY += paragraphGap;
      }
    }
  } else {
    // Style 3: Poster Editorial (Minimalist Quote + Track Metadata)
    const coverSize = 460;
    const coverX = (width - coverSize) / 2;
    const coverY = 210;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 26;
    drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 36);
    ctx.fillStyle = '#141418';
    ctx.fill();
    ctx.restore();

    drawArtworkOrFallback(ctx, coverImg, track, palette, coverX, coverY, coverSize, 36);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 48px ${fonts.display}`;
    ctx.fillText(fitSingleLineText(ctx, track.title, width - 160), width / 2, coverY + coverSize + 44);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.70)';
    ctx.font = `${fonts.isSerif ? 'italic ' : ''}500 30px ${fonts.body}`;
    ctx.fillText(
      fitSingleLineText(ctx, track.artist, width - 180),
      width / 2,
      coverY + coverSize + 108
    );

    // Frosted Editorial Quote Box
    const cardX = 96;
    const cardW = width - cardX * 2;
    const cardY = 890;
    const cardH = 740;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 46);
    const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
    ctx.fillStyle = glassGrad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 46);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.font = '700 84px Georgia, serif';
    ctx.fillText('“', cardX + 52, cardY + 32);
    ctx.restore();

    const innerPadX = 68;
    const innerMaxW = cardW - innerPadX * 2;
    const innerMaxH = cardH - 150;

    let fontSize = cleanLines.length <= 2 ? 52 : cleanLines.length === 3 ? 46 : 41;
    let wrappedParagraphs: string[][] = [];
    let lineHeight = fontSize * 1.32;
    let paragraphGap = 24;

    while (fontSize >= 28) {
      ctx.font = `700 ${fontSize}px ${fonts.display}`;
      lineHeight = fontSize * 1.32;
      paragraphGap = Math.round(fontSize * 0.45);
      wrappedParagraphs = cleanLines.map((line) => wrapTextLines(ctx, line, innerMaxW));
      const totalLines = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
      const totalH =
        totalLines * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
      if (totalH <= innerMaxH) break;
      fontSize -= 3;
    }

    const totalLinesCount = wrappedParagraphs.reduce((acc, g) => acc + g.length, 0);
    const totalBlockH =
      totalLinesCount * lineHeight + Math.max(0, wrappedParagraphs.length - 1) * paragraphGap;
    let cursorY = cardY + (cardH - totalBlockH) / 2 + 12;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${fontSize}px ${fonts.display}`;

    for (let pIdx = 0; pIdx < wrappedParagraphs.length; pIdx++) {
      const grp = wrappedParagraphs[pIdx];
      for (const wrappedLine of grp) {
        ctx.fillText(wrappedLine, width / 2, cursorY);
        cursorY += lineHeight;
      }
      if (pIdx < wrappedParagraphs.length - 1) {
        cursorY += paragraphGap;
      }
    }
  }

  // 3. Minimalist Bottom Watermark
  drawWatermark(ctx, width, height, headphoneEmojiImg, sparkleEmojiImg, fonts.display);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error('Gagal membuat file gambar PNG.'));
    }, 'image/png');
  });

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return { blob, dataUrl };
}
