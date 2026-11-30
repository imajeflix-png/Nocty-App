import { getCurrentAppVersionTag } from '../services/updateService';
import { Track } from '../types/music';
import { formatDuration } from './audioUtils';
import { drawAppleEmojiOnCanvas, loadAppleEmojiCanvasImage } from './appleEmojiCanvas';
import { drawCode128ToCanvas } from './code128';
import { SLIP_TEMPLATES, SlipTemplateId } from './slipTemplates';

export type ScribbleColor = '#D92D20' | '#175CD3' | '#141414';

export interface SlipPoint {
  x: number; // normalized 0..1 relative to 9:16 stage width
  y: number; // normalized 0..1 relative to 9:16 stage height
}

export interface SlipStroke {
  id: string;
  color: ScribbleColor;
  points: SlipPoint[];
  widthNorm: number; // normalized relative to stage width
}

export interface SlipStickerOption {
  key: string;
  label: string;
  unified: string;
  fallbackSymbol: string;
}

export const SLIP_STICKER_OPTIONS: SlipStickerOption[] = [
  { key: 'star', label: 'Bintang', unified: '2b50', fallbackSymbol: '★' },
  { key: 'heart', label: 'Hati', unified: '2764-fe0f', fallbackSymbol: '♥' },
  { key: 'music', label: 'Nada', unified: '1f3b5', fallbackSymbol: '♪' },
  { key: 'fire', label: 'Api', unified: '1f525', fallbackSymbol: '🔥' },
  { key: 'sparkles', label: 'Kilau', unified: '2728', fallbackSymbol: '✨' },
  { key: 'cd', label: 'Vinyl', unified: '1f4bf', fallbackSymbol: '💿' },
  { key: 'coffee', label: 'Kopi', unified: '2615', fallbackSymbol: '☕' },
  { key: 'bolt', label: 'Kilat', unified: '26a1', fallbackSymbol: '⚡' },
];

export interface SlipPlacedSticker {
  id: string;
  unified: string;
  label: string;
  fallbackSymbol: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  rotationDeg: number;
  scale: number;
}

export interface SlipRenderParams {
  templateId: SlipTemplateId;
  tracks: Track[];
  featuredCoverUrl?: string;
  versionTag?: string;
  orderCode: string;
  dateLabel: string;
  barcodePayload: string;
  serialCode: string;
  strokes: SlipStroke[];
  stickers: SlipPlacedSticker[];
  auraTitle?: string;
  auraSubtitle?: string;
  auraPrimaryRgb?: { r: number; g: number; b: number };
  auraSecondaryRgb?: { r: number; g: number; b: number };
}

export interface SlipRenderResult {
  blob: Blob;
}

export const SLIP_EXPORT_WIDTH = 1080;
export const SLIP_EXPORT_HEIGHT = 1920;

const RECEIPT_FONT_STACK = '"Courier Prime", "JetBrains Mono", ui-monospace, monospace';
const DISPLAY_FONT_STACK = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
const SANS_FONT_STACK = '"DM Sans", Inter, system-ui, sans-serif';
const SERIF_FONT_STACK = '"Playfair Display", Georgia, "Times New Roman", serif';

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

async function loadCorsSafeImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;

  const direct = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

function drawCoverFitImage(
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

function fitTextWithEllipsis(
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

export function formatSlipDate(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  const mm = months[date.getMonth()] || 'JAN';
  const yyyy = date.getFullYear();
  return `${dd} ${mm} ${yyyy}`;
}

/**
 * Template 1: Nocturnal Aura
 * Atmospheric dark gradient + large album cover + track list & listening durations + Code 128 barcode
 */
async function renderNocturnalAuraBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: SlipRenderParams
): Promise<void> {
  const template = SLIP_TEMPLATES['nocturnal-aura'];
  const visibleTracks = params.tracks.slice(0, template.maxTracks);
  const totalSeconds = visibleTracks.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.duration || 0)),
    0
  );

  const p = params.auraPrimaryRgb ?? { r: 168, g: 85, b: 247 };
  const s = params.auraSecondaryRgb ?? { r: 244, g: 63, b: 94 };

  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, width, height);

  const primaryGlow = ctx.createRadialGradient(
    width * 0.24,
    height * 0.22,
    40,
    width * 0.24,
    height * 0.22,
    width * 0.95
  );
  primaryGlow.addColorStop(0, `rgba(${p.r}, ${p.g}, ${p.b}, 0.68)`);
  primaryGlow.addColorStop(0.5, `rgba(${p.r}, ${p.g}, ${p.b}, 0.22)`);
  primaryGlow.addColorStop(1, 'rgba(11, 11, 13, 0)');
  ctx.fillStyle = primaryGlow;
  ctx.fillRect(0, 0, width, height);

  const secondaryGlow = ctx.createRadialGradient(
    width * 0.8,
    height * 0.72,
    40,
    width * 0.8,
    height * 0.72,
    width * 0.9
  );
  secondaryGlow.addColorStop(0, `rgba(${s.r}, ${s.g}, ${s.b}, 0.56)`);
  secondaryGlow.addColorStop(0.52, `rgba(${s.r}, ${s.g}, ${s.b}, 0.18)`);
  secondaryGlow.addColorStop(1, 'rgba(11, 11, 13, 0)');
  ctx.fillStyle = secondaryGlow;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createLinearGradient(0, 0, 0, height);
  vignette.addColorStop(0, 'rgba(11, 11, 13, 0.25)');
  vignette.addColorStop(0.5, 'rgba(11, 11, 13, 0.12)');
  vignette.addColorStop(1, 'rgba(11, 11, 13, 0.68)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const drawGlassBox = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    drawRoundedRectPath(ctx, x, y, w, h, r);
    const fillGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    fillGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    fillGrad.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
    ctx.fillStyle = fillGrad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + r, y + 1.5);
    ctx.lineTo(x + w - r, y + 1.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  // Top Header
  const coverSrc = params.featuredCoverUrl || visibleTracks[0]?.coverUrl;
  const [sparkleImg, coverImg] = await Promise.all([
    loadAppleEmojiCanvasImage('2728'),
    loadCorsSafeImage(coverSrc),
  ]);

  const eyebrowText = `NOCTURNAL AURA · ORDER #${params.orderCode}`;
  ctx.font = `600 23px ${DISPLAY_FONT_STACK}`;
  const eyebrowW = ctx.measureText(eyebrowText).width;
  const ebStartX = width / 2 - (26 + 12 + eyebrowW) / 2;
  drawAppleEmojiOnCanvas(ctx, sparkleImg, '2728', ebStartX, 92, 26);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillText(eyebrowText, ebStartX + 38, 94);

  const auraTitle = (params.auraTitle || 'Soft Hearted Dreamer').trim();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 56px ${DISPLAY_FONT_STACK}`;
  ctx.fillText(fitTextWithEllipsis(ctx, auraTitle, width - 140), width / 2, 146);

  const auraSub =
    (params.auraSubtitle || `${params.dateLabel} · LATE NIGHT LISTENER`).toUpperCase();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.font = `500 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(fitTextWithEllipsis(ctx, auraSub, width - 160), width / 2, 224);

  // Large Rounded Album Cover Showcase
  const coverSize = 310;
  const coverX = Math.round((width - coverSize) / 2);
  const coverY = 278;

  ctx.save();
  ctx.shadowColor = `rgba(${p.r}, ${p.g}, ${p.b}, 0.45)`;
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 36);
  ctx.fillStyle = '#141418';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 36);
  ctx.clip();
  if (coverImg) {
    drawCoverFitImage(ctx, coverImg, coverX, coverY, coverSize, coverSize);
  } else {
    const fbGrad = ctx.createLinearGradient(coverX, coverY, coverX + coverSize, coverY + coverSize);
    fbGrad.addColorStop(0, `rgb(${p.r}, ${p.g}, ${p.b})`);
    fbGrad.addColorStop(1, `rgb(${s.r}, ${s.g}, ${s.b})`);
    ctx.fillStyle = fbGrad;
    ctx.fillRect(coverX, coverY, coverSize, coverSize);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 36);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Main Glass Card (Tracks + Durations)
  const sidePad = 84;
  const cardX = sidePad;
  const cardW = width - sidePad * 2;
  const cardY = 626;
  const cardH = 824;
  drawGlassBox(cardX, cardY, cardW, cardH, 44);

  const innerLeft = cardX + 46;
  const innerRight = cardX + cardW - 46;
  const innerW = innerRight - innerLeft;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = `700 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText('NO   TRACK / ARTIST', innerLeft, cardY + 36);
  ctx.textAlign = 'right';
  ctx.fillText('DURASI', innerRight, cardY + 36);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(innerLeft, cardY + 76);
  ctx.lineTo(innerRight, cardY + 76);
  ctx.stroke();
  ctx.restore();

  const rowsTop = cardY + 100;
  const summaryLineY = cardY + cardH - 94;
  const availableH = Math.max(120, summaryLineY - 14 - rowsTop);
  const count = Math.max(1, visibleTracks.length);
  const itemBlockH = 58;
  const denseGap = Math.min(
    30,
    Math.max(12, Math.floor((availableH - count * itemBlockH) / Math.max(1, count)))
  );
  const rowStep = itemBlockH + denseGap;

  if (visibleTracks.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = `600 26px ${SANS_FONT_STACK}`;
    ctx.fillText('BELUM ADA LAGU DIPILIH', width / 2, rowsTop + availableH / 2 - 14);
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const ry = rowsTop + i * rowStep;

      if (i > 0) {
        const divY = ry - Math.round(denseGap / 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(innerLeft, divY);
        ctx.lineTo(innerRight, divY);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 30px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), innerLeft, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.font = `700 24px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(formatDuration(t.duration || 0), innerRight, ry + 3);

      const textX = innerLeft + 56;
      const textMaxW = innerW - 56 - 104;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 30px ${DISPLAY_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.title.toUpperCase(), textMaxW), textX, ry);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.74)';
      ctx.font = `600 22px ${SANS_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.artist, textMaxW), textX, ry + 34);
    }
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(innerLeft, summaryLineY);
  ctx.lineTo(innerRight, summaryLineY);
  ctx.stroke();
  ctx.restore();

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 24px ${RECEIPT_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText(`TOTAL LAGU: ${visibleTracks.length}`, innerLeft, summaryLineY + 24);
  ctx.textAlign = 'right';
  ctx.fillText(`DURASI: ${formatDuration(totalSeconds)}`, innerRight, summaryLineY + 24);

  // Code 128 Barcode Dock
  const barcodeCardY = 1484;
  const barcodeCardH = 266;
  drawGlassBox(cardX, barcodeCardY, cardW, barcodeCardH, 40);

  const barcodeDrawW = Math.round(cardW * 0.84);
  const barcodeDrawH = template.barcodeHeightPx * 2;
  const barcodeDrawX = cardX + Math.round((cardW - barcodeDrawW) / 2);
  const barcodeDrawY = barcodeCardY + 52;
  drawCode128ToCanvas(
    ctx,
    params.barcodePayload,
    barcodeDrawX,
    barcodeDrawY,
    barcodeDrawW,
    barcodeDrawH,
    '#FFFFFF'
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = `700 20px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(params.serialCode, width / 2, barcodeDrawY + barcodeDrawH + 18);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
  ctx.font = `600 23px ${DISPLAY_FONT_STACK}`;
  ctx.fillText(
    `Nocty ${params.versionTag || getCurrentAppVersionTag()} · ${params.dateLabel}`,
    width / 2,
    height - 102
  );
}

/**
 * Procedural fallback for Slip Struk Mingguan if raster image asset fails to load
 */
function drawProceduralReceiptFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): { zoneX: number; zoneY: number; zoneW: number; zoneH: number; rotateDeg: number } {
  ctx.fillStyle = '#EAE2D3';
  ctx.fillRect(0, 0, width, height);

  const cell = 54;
  ctx.save();
  for (let x = 0; x < width; x += cell * 2) {
    ctx.fillStyle = 'rgba(130, 148, 175, 0.22)';
    ctx.fillRect(x, 0, cell, height);
  }
  for (let y = 0; y < height; y += cell * 2) {
    ctx.fillStyle = 'rgba(130, 148, 175, 0.22)';
    ctx.fillRect(0, y, width, cell);
  }
  ctx.restore();

  const zoneW = Math.round(width * 0.72);
  const zoneH = Math.round(height * 0.52);
  const zoneX = Math.round((width - zoneW) / 2);
  const zoneY = Math.round((height - zoneH) / 2);
  const rotateDeg = -1.5;

  ctx.save();
  ctx.translate(zoneX + zoneW / 2, zoneY + zoneH / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(-zoneW / 2, -zoneH / 2, zoneW, zoneH);
  ctx.restore();

  return { zoneX, zoneY: zoneY + 34, zoneW, zoneH: zoneH - 54, rotateDeg };
}

/**
 * Template 2: Slip Struk Mingguan
 * Retro cash register receipt style with scannable Code 128 barcode
 */
async function renderSlipStrukBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: SlipRenderParams
): Promise<void> {
  const template = SLIP_TEMPLATES['slip-struk'];
  const bgImg = await loadCorsSafeImage(template.imageUrl || '/slip-templates/gingham-clip.webp');

  let zoneX: number;
  let zoneY: number;
  let zoneW: number;
  let zoneH: number;
  let rotateDeg: number;

  if (bgImg) {
    drawCoverFitImage(ctx, bgImg, 0, 0, width, height);
    zoneX = (template.safeZone.leftPct / 100) * width;
    zoneY = (template.safeZone.topPct / 100) * height;
    zoneW = (template.safeZone.widthPct / 100) * width;
    zoneH = (template.safeZone.heightPct / 100) * height;
    rotateDeg = template.safeZone.rotateDeg;
  } else {
    const fb = drawProceduralReceiptFallback(ctx, width, height);
    zoneX = fb.zoneX;
    zoneY = fb.zoneY;
    zoneW = fb.zoneW;
    zoneH = fb.zoneH;
    rotateDeg = fb.rotateDeg;
  }

  const visibleTracks = params.tracks.slice(0, template.maxTracks);
  const totalSeconds = visibleTracks.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.duration || 0)),
    0
  );

  ctx.save();
  ctx.translate(zoneX + zoneW / 2, zoneY + zoneH / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.translate(-zoneW / 2, -zoneH / 2);

  ctx.beginPath();
  ctx.rect(0, 0, zoneW, zoneH);
  ctx.clip();

  const padLeft = (template.safeZone.padXPx ?? 10) * 2;
  const padRight = (template.safeZone.padRightPx ?? 10) * 2;
  const padY = (template.safeZone.padYPx ?? 4) * 2;
  const innerW = zoneW - padLeft - padRight;
  const innerH = zoneH - padY * 2;
  const left = padLeft;
  const right = padLeft + innerW;
  ctx.textBaseline = 'top';

  const drawInkText = (
    text: string,
    x: number,
    y: number,
    color = '#111111',
    bleedAlpha = 0.24
  ) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = `rgba(17, 17, 17, ${bleedAlpha})`;
    ctx.shadowBlur = 1.8;
    ctx.shadowOffsetX = 0.4;
    ctx.shadowOffsetY = 0.4;
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  const drawDashedLine = (yPos: number) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(26, 26, 26, 0.70)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(left, yPos);
    ctx.lineTo(right, yPos);
    ctx.stroke();
    ctx.restore();
  };

  const metaSize = 26;
  const headerSize = 23;
  const trackSize = 32;
  const artistSize = 24;
  const durationSize = 26;
  const footerSize = 26;
  const serialSize = 20;

  let cursorY = padY;
  ctx.font = `800 ${metaSize}px ${RECEIPT_FONT_STACK}`;
  ctx.textAlign = 'left';
  drawInkText(`ORDER #${params.orderCode}`, left, cursorY, '#111111');
  ctx.textAlign = 'right';
  drawInkText(params.dateLabel, right, cursorY, '#111111');
  cursorY += Math.round(metaSize * 1.24);

  const noColW = Math.round(trackSize * 1.62);
  const timeColW = Math.round(durationSize * 3.55);
  const trackColX = left + noColW;
  const trackColMaxW = innerW - noColW - timeColW - 10;

  ctx.font = `800 ${headerSize}px ${RECEIPT_FONT_STACK}`;
  ctx.textAlign = 'left';
  drawInkText('NO', left, cursorY, '#111111');
  drawInkText('TRACK / ARTIST', trackColX, cursorY, '#111111');
  ctx.textAlign = 'right';
  drawInkText('TIME', right, cursorY, '#111111');
  cursorY += Math.round(headerSize * 1.24);

  drawDashedLine(cursorY);
  cursorY += 10;

  const barcodeHeight = template.barcodeHeightPx * 2;
  const footerSummaryH = 8 + Math.round(footerSize * 1.26) + 8;
  const barcodeBlockH = barcodeHeight + 6 + Math.round(serialSize * 1.15);
  const reservedBottomH = footerSummaryH + barcodeBlockH + 4;
  const availableRowsH = Math.max(70, padY + innerH - cursorY - reservedBottomH);
  const rowCount = Math.max(1, visibleTracks.length);

  const artistOffsetY = trackSize + 2;
  const twoLineBlockH = artistOffsetY + artistSize;
  const maxStepForRows = availableRowsH / rowCount;
  const showTwoLineTrack = maxStepForRows >= twoLineBlockH + 2;
  const tightStep = showTwoLineTrack
    ? Math.min(twoLineBlockH + 15, maxStepForRows)
    : Math.min(trackSize + 10, maxStepForRows);

  if (visibleTracks.length === 0) {
    ctx.font = `600 ${trackSize}px ${RECEIPT_FONT_STACK}`;
    ctx.textAlign = 'center';
    drawInkText(
      'BELUM ADA LAGU DIPILIH',
      left + innerW / 2,
      cursorY + Math.max(12, availableRowsH / 2 - trackSize / 2),
      '#111111'
    );
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const rowY = cursorY + i * tightStep;

      ctx.font = `800 ${trackSize}px ${RECEIPT_FONT_STACK}`;
      ctx.textAlign = 'left';
      drawInkText(String(i + 1).padStart(2, '0'), left, rowY, '#111111');

      ctx.font = `800 ${durationSize}px ${RECEIPT_FONT_STACK}`;
      ctx.textAlign = 'right';
      drawInkText(
        formatDuration(t.duration || 0),
        right,
        rowY + Math.round((trackSize - durationSize) / 2),
        '#111111'
      );

      ctx.textAlign = 'left';
      if (showTwoLineTrack) {
        ctx.font = `800 ${trackSize}px ${RECEIPT_FONT_STACK}`;
        drawInkText(
          fitTextWithEllipsis(ctx, t.title.toUpperCase(), trackColMaxW),
          trackColX,
          rowY,
          '#111111',
          0.26
        );

        ctx.font = `600 ${artistSize}px ${RECEIPT_FONT_STACK}`;
        drawInkText(
          fitTextWithEllipsis(ctx, t.artist, trackColMaxW),
          trackColX,
          rowY + artistOffsetY,
          '#333333',
          0.14
        );
      } else {
        ctx.font = `800 ${trackSize}px ${RECEIPT_FONT_STACK}`;
        drawInkText(
          fitTextWithEllipsis(ctx, `${t.title.toUpperCase()} - ${t.artist}`, trackColMaxW),
          trackColX,
          rowY,
          '#111111'
        );
      }
    }
  }

  const summaryStartY = padY + innerH - reservedBottomH;
  drawDashedLine(summaryStartY);

  const countTextY = summaryStartY + 8;
  ctx.font = `800 ${footerSize}px ${RECEIPT_FONT_STACK}`;
  ctx.textAlign = 'left';
  drawInkText(`ITEM COUNT: ${visibleTracks.length}`, left, countTextY, '#111111');
  ctx.textAlign = 'right';
  drawInkText(`TOTAL: ${formatDuration(totalSeconds)}`, right, countTextY, '#111111');

  const barcodeTopY = countTextY + Math.round(footerSize * 1.26) + 6;
  const barcodeMaxW = Math.round(innerW * 0.85);
  const barcodeX = left + Math.round((innerW - barcodeMaxW) / 2);

  drawCode128ToCanvas(
    ctx,
    params.barcodePayload,
    barcodeX,
    barcodeTopY,
    barcodeMaxW,
    barcodeHeight,
    '#111111'
  );

  ctx.font = `800 ${serialSize}px ${RECEIPT_FONT_STACK}`;
  ctx.textAlign = 'center';
  drawInkText(
    params.serialCode,
    left + innerW / 2,
    barcodeTopY + barcodeHeight + 6,
    '#111111',
    0.16
  );

  ctx.restore();
}

/**
 * Template 3: Denim & Gingham
 * Editorial serif typography on checkered gingham paper inside a washed blue denim frame,
 * rounded album cover, "Minggu Ini" track list, Code 128 barcode, and version & date stamp at bottom
 */
async function renderDenimGinghamBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: SlipRenderParams
): Promise<void> {
  const template = SLIP_TEMPLATES['denim-gingham'];
  const visibleTracks = params.tracks.slice(0, template.maxTracks);
  const totalSeconds = visibleTracks.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.duration || 0)),
    0
  );
  const featuredTrack = visibleTracks[0];
  const coverImg = await loadCorsSafeImage(params.featuredCoverUrl || featuredTrack?.coverUrl);

  // 1. Washed Blue Denim Frame Backdrop
  const denimGrad = ctx.createLinearGradient(0, 0, width, height);
  denimGrad.addColorStop(0, '#294370');
  denimGrad.addColorStop(0.5, '#1B3157');
  denimGrad.addColorStop(1, '#122240');
  ctx.fillStyle = denimGrad;
  ctx.fillRect(0, 0, width, height);

  // Diagonal denim twill weave texture
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.036)';
  ctx.lineWidth = 2;
  for (let d = -height; d < width + height; d += 14) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + height * 0.45, height);
    ctx.stroke();
  }
  ctx.restore();

  const washHighlight = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    50,
    width * 0.5,
    height * 0.45,
    width * 0.85
  );
  washHighlight.addColorStop(0, 'rgba(116, 155, 224, 0.25)');
  washHighlight.addColorStop(1, 'rgba(18, 34, 64, 0)');
  ctx.fillStyle = washHighlight;
  ctx.fillRect(0, 0, width, height);

  // Stitched amber denim perimeter seam
  ctx.save();
  drawRoundedRectPath(ctx, 36, 36, width - 72, height - 72, 42);
  ctx.strokeStyle = 'rgba(229, 179, 99, 0.62)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([16, 12]);
  ctx.stroke();
  ctx.restore();

  // Top Denim Leather/Canvas Patch
  ctx.save();
  drawRoundedRectPath(ctx, width / 2 - 230, 88, 460, 52, 26);
  ctx.fillStyle = 'rgba(249, 245, 236, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(249, 245, 236, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FAF6EE';
  ctx.font = `700 21px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`NOCTY EDITION · ORDER #${params.orderCode}`, width / 2, 115);
  ctx.restore();

  // 2. Checkered Gingham Editorial Paper Card (slightly rotated -1deg)
  const cardW = 910;
  const cardH = 1510;
  const cardY = 186;

  ctx.save();
  ctx.translate(width / 2, cardY + cardH / 2);
  ctx.rotate((-1 * Math.PI) / 180);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 34);
  ctx.fillStyle = '#FAF6EE';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(width / 2, cardY + cardH / 2);
  ctx.rotate((-1 * Math.PI) / 180);
  drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 34);
  ctx.clip();

  const cl = -cardW / 2;
  const ct = -cardH / 2;

  // Full Subtle Checkered Gingham Paper Pattern
  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(cl, ct, cardW, cardH);

  const sq = 44;
  ctx.save();
  for (let x = cl; x < cl + cardW; x += sq * 2) {
    ctx.fillStyle = 'rgba(59, 98, 158, 0.08)';
    ctx.fillRect(x, ct, sq, cardH);
  }
  for (let y = ct; y < ct + cardH; y += sq * 2) {
    ctx.fillStyle = 'rgba(59, 98, 158, 0.08)';
    ctx.fillRect(cl, y, cardW, sq);
  }
  ctx.restore();

  // Top & Bottom Accent Gingham Border Bands
  const drawAccentGinghamBand = (by: number, bh: number) => {
    ctx.save();
    const cell = 24;
    ctx.fillStyle = '#EFE9DC';
    ctx.fillRect(cl, by, cardW, bh);
    for (let x = cl; x < cl + cardW; x += cell * 2) {
      ctx.fillStyle = 'rgba(43, 76, 126, 0.28)';
      ctx.fillRect(x, by, cell, bh);
    }
    for (let y = by; y < by + bh; y += cell * 2) {
      ctx.fillStyle = 'rgba(43, 76, 126, 0.28)';
      ctx.fillRect(cl, y, cardW, cell);
    }
    ctx.restore();
  };
  drawAccentGinghamBand(ct, 52);
  drawAccentGinghamBand(ct + cardH - 52, 52);

  const innerPad = 56;
  const left = cl + innerPad;
  const right = cl + cardW - innerPad;
  const innerW = right - left;

  // Top Editorial Serif Headline
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`SLIP EDITORIAL · #${params.orderCode}`, left, ct + 84);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5B6472';
  ctx.fillText(params.dateLabel, right, ct + 84);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#141B29';
  ctx.font = `italic 700 66px ${SERIF_FONT_STACK}`;
  ctx.fillText('Minggu Ini', left, ct + 124);

  ctx.fillStyle = '#4B5563';
  ctx.font = `400 26px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, params.auraTitle || 'Catatan Nada & Pilihan Lagu', innerW),
    left,
    ct + 206
  );

  // Rounded Album Cover + Featured Track Showcase
  const coverSize = 236;
  const coverY = ct + 268;
  ctx.save();
  ctx.shadowColor = 'rgba(20, 27, 41, 0.22)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRectPath(ctx, left, coverY, coverSize, coverSize, 32);
  ctx.fillStyle = '#1B3157';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, left, coverY, coverSize, coverSize, 32);
  ctx.clip();
  if (coverImg) {
    drawCoverFitImage(ctx, coverImg, left, coverY, coverSize, coverSize);
  } else {
    ctx.fillStyle = '#2B4C7E';
    ctx.fillRect(left, coverY, coverSize, coverSize);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, left, coverY, coverSize, coverSize, 32);
  ctx.strokeStyle = 'rgba(20, 27, 41, 0.16)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  const metaX = left + coverSize + 34;
  const metaMaxW = right - metaX;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 20px ${RECEIPT_FONT_STACK}`;
  ctx.fillText('SEDANG DISOROT', metaX, coverY + 26);

  ctx.fillStyle = '#141B29';
  ctx.font = `700 38px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, featuredTrack?.title || 'Pilihan Nocty', metaMaxW),
    metaX,
    coverY + 64
  );

  ctx.fillStyle = '#4B5563';
  ctx.font = `italic 500 28px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, featuredTrack?.artist || 'Nocty Listener', metaMaxW),
    metaX,
    coverY + 118
  );

  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(
    `${visibleTracks.length} LAGU · ${formatDuration(totalSeconds)}`,
    metaX,
    coverY + 178
  );

  // Horizontal Serif Divider
  const dividerY = coverY + coverSize + 38;
  ctx.strokeStyle = 'rgba(43, 76, 126, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, dividerY);
  ctx.lineTo(right, dividerY);
  ctx.stroke();

  // Section Header: Daftar Lagu Minggu Ini
  const listHeaderY = dividerY + 28;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#141B29';
  ctx.font = `700 32px ${SERIF_FONT_STACK}`;
  ctx.fillText('Daftar Putar Minggu Ini', left, listHeaderY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 21px ${RECEIPT_FONT_STACK}`;
  ctx.fillText('DURASI', right, listHeaderY + 8);

  const listTop = listHeaderY + 64;
  const rowStep = 132;

  if (visibleTracks.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6B7280';
    ctx.font = `600 26px ${SERIF_FONT_STACK}`;
    ctx.fillText('Belum ada lagu dipilih', 0, listTop + 160);
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const ry = listTop + i * rowStep;

      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(20, 27, 41, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(left, ry - 18);
        ctx.lineTo(right, ry - 18);
        ctx.stroke();
        ctx.restore();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#2B4C7E';
      ctx.font = `700 28px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), left, ry + 6);

      const textX = left + 56;
      const textMaxW = innerW - 56 - 110;
      ctx.fillStyle = '#141B29';
      ctx.font = `700 34px ${SERIF_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.title, textMaxW), textX, ry);

      ctx.fillStyle = '#4B5563';
      ctx.font = `italic 500 24px ${SERIF_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.artist, textMaxW), textX, ry + 44);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#141B29';
      ctx.font = `700 24px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(formatDuration(t.duration || 0), right, ry + 12);
    }
  }

  // Bottom Code 128 Barcode & Stamp
  const barcodeW = Math.round(innerW * 0.72);
  const barcodeH = template.barcodeHeightPx * 2;
  const barcodeY = ct + cardH - 252;
  drawCode128ToCanvas(
    ctx,
    params.barcodePayload,
    -barcodeW / 2,
    barcodeY,
    barcodeW,
    barcodeH,
    '#141B29'
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#141B29';
  ctx.font = `700 19px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(params.serialCode, 0, barcodeY + barcodeH + 10);

  // Version & Date Stamp inside Paper Footer
  const activeVersionTag = params.versionTag || getCurrentAppVersionTag();
  const stampText = `NOCTY ${activeVersionTag} • ${params.dateLabel}`;
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `italic 600 22px ${SERIF_FONT_STACK}`;
  ctx.fillText(stampText, 0, barcodeY + barcodeH + 44);

  ctx.restore();

  // Denim Footer Watermark
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(250, 246, 238, 0.78)';
  ctx.font = `600 24px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    `Nocty Editorial • ${activeVersionTag} · ${params.dateLabel}`,
    width / 2,
    height - 96
  );
}

/**
 * Template 4: Editorial Vinyl / Polaroid
 * Warm archival espresso backdrop, tilted Polaroid instant photo + translucent peeking vinyl disc,
 * classic serif typography, mood caption, track list & Code 128 barcode
 */
async function renderEditorialVinylBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: SlipRenderParams
): Promise<void> {
  const template = SLIP_TEMPLATES['editorial-vinyl'];
  const visibleTracks = params.tracks.slice(0, template.maxTracks);
  const totalSeconds = visibleTracks.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.duration || 0)),
    0
  );
  const featuredTrack = visibleTracks[0];
  const coverImg = await loadCorsSafeImage(params.featuredCoverUrl || featuredTrack?.coverUrl);
  const activeVersionTag = params.versionTag || getCurrentAppVersionTag();
  const p = params.auraPrimaryRgb ?? { r: 214, g: 168, b: 120 };

  // 1. Warm Archival Dark Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#1A1715');
  bgGrad.addColorStop(0.55, '#12100E');
  bgGrad.addColorStop(1, '#0C0B0A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const warmOrb = ctx.createRadialGradient(width * 0.35, height * 0.25, 30, width * 0.35, height * 0.25, width * 0.85);
  warmOrb.addColorStop(0, `rgba(${p.r}, ${p.g}, ${p.b}, 0.28)`);
  warmOrb.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = warmOrb;
  ctx.fillRect(0, 0, width, height);

  // Subtle top editorial caption
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(247, 243, 234, 0.72)';
  ctx.font = `700 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`NOCTY ARCHIVE · SIDE A · #${params.orderCode}`, width / 2, 82);

  // 2. Peeking Translucent Vinyl Disc behind Polaroid right edge
  const discCx = 710;
  const discCy = 446;
  const discR = 212;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24, 24, 28, 0.86)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
  ctx.clip();
  const discSheen = ctx.createConicGradient(0.4, discCx, discCy);
  discSheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  discSheen.addColorStop(0.25, 'rgba(255,255,255,0.03)');
  discSheen.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  discSheen.addColorStop(0.75, 'rgba(255,255,255,0.03)');
  discSheen.addColorStop(1, 'rgba(255,255,255,0.16)');
  ctx.fillStyle = discSheen;
  ctx.fillRect(discCx - discR, discCy - discR, discR * 2, discR * 2);

  // Concentric vinyl grooves
  for (let r = 84; r < discR - 8; r += 11) {
    ctx.beginPath();
    ctx.arc(discCx, discCy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 22 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  // Vinyl center label & spindle hole
  ctx.beginPath();
  ctx.arc(discCx, discCy, 66, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, 0.85)`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(discCx, discCy, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#141210';
  ctx.fill();
  ctx.restore();

  // 3. Tilted Polaroid Frame
  const polW = 590;
  const polH = 696;
  const polCx = 446;
  const polCy = 492;
  ctx.save();
  ctx.translate(polCx, polCy);
  ctx.rotate((-1.6 * Math.PI) / 180);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 22;
  drawRoundedRectPath(ctx, -polW / 2, -polH / 2, polW, polH, 18);
  ctx.fillStyle = '#F7F3EA';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(polCx, polCy);
  ctx.rotate((-1.6 * Math.PI) / 180);

  const imgPad = 34;
  const imgSize = polW - imgPad * 2;
  const imgX = -polW / 2 + imgPad;
  const imgY = -polH / 2 + imgPad;

  ctx.save();
  drawRoundedRectPath(ctx, imgX, imgY, imgSize, imgSize, 10);
  ctx.clip();
  if (coverImg) {
    drawCoverFitImage(ctx, coverImg, imgX, imgY, imgSize, imgSize);
  } else {
    ctx.fillStyle = '#262320';
    ctx.fillRect(imgX, imgY, imgSize, imgSize);
  }
  ctx.restore();

  // Subtle Polaroid photo border
  ctx.strokeStyle = 'rgba(20, 18, 16, 0.14)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, imgX, imgY, imgSize, imgSize, 10);
  ctx.stroke();

  // Handwritten / Editorial caption inside bottom Polaroid margin
  const capY = imgY + imgSize + 24;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#181614';
  ctx.font = `italic 700 34px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, featuredTrack?.title || 'Vinyl Session', imgSize),
    imgX,
    capY
  );
  ctx.fillStyle = '#5A534B';
  ctx.font = `500 22px ${SERIF_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(
      ctx,
      `${featuredTrack?.artist || 'Nocty'} · "${params.auraTitle || 'Catatan Suasana Hati'}"`,
      imgSize
    ),
    imgX,
    capY + 44
  );
  ctx.restore();

  // 4. Classic Tracklist Sheet & Code 128 Footer
  const sheetX = 96;
  const sheetW = width - sheetX * 2;
  const sheetY = 890;
  const sheetH = 856;

  ctx.save();
  drawRoundedRectPath(ctx, sheetX, sheetY, sheetW, sheetH, 32);
  ctx.fillStyle = 'rgba(247, 243, 234, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 243, 234, 0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const innerLeft = sheetX + 46;
  const innerRight = sheetX + sheetW - 46;
  const innerW = innerRight - innerLeft;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F7F3EA';
  ctx.font = `italic 700 36px ${SERIF_FONT_STACK}`;
  ctx.fillText('Catatan Suasana Hati', innerLeft, sheetY + 34);

  ctx.textAlign = 'right';
  ctx.fillStyle = `rgb(${p.r}, ${p.g}, ${p.b})`;
  ctx.font = `700 21px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`${visibleTracks.length} LAGU · ${formatDuration(totalSeconds)}`, innerRight, sheetY + 44);

  ctx.strokeStyle = 'rgba(247, 243, 234, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerLeft, sheetY + 94);
  ctx.lineTo(innerRight, sheetY + 94);
  ctx.stroke();

  const listTop = sheetY + 122;
  const rowStep = 122;

  if (visibleTracks.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(247, 243, 234, 0.65)';
    ctx.font = `600 26px ${SERIF_FONT_STACK}`;
    ctx.fillText('Belum ada lagu dipilih', width / 2, listTop + 160);
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const ry = listTop + i * rowStep;

      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(247, 243, 234, 0.12)';
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(innerLeft, ry - 18);
        ctx.lineTo(innerRight, ry - 18);
        ctx.stroke();
        ctx.restore();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = `rgb(${p.r}, ${p.g}, ${p.b})`;
      ctx.font = `700 26px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), innerLeft, ry + 6);

      const tx = innerLeft + 54;
      const tMaxW = innerW - 54 - 110;
      ctx.fillStyle = '#F7F3EA';
      ctx.font = `700 32px ${SERIF_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.title, tMaxW), tx, ry);

      ctx.fillStyle = 'rgba(247, 243, 234, 0.65)';
      ctx.font = `italic 500 23px ${SERIF_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.artist, tMaxW), tx, ry + 42);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(247, 243, 234, 0.9)';
      ctx.font = `700 23px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(formatDuration(t.duration || 0), innerRight, ry + 12);
    }
  }

  // Barcode inside bottom of sheet
  const barcodeW = Math.round(innerW * 0.78);
  const barcodeH = template.barcodeHeightPx * 2;
  const barcodeX = width / 2 - barcodeW / 2;
  const barcodeY = sheetY + sheetH - 168;
  drawCode128ToCanvas(
    ctx,
    params.barcodePayload,
    barcodeX,
    barcodeY,
    barcodeW,
    barcodeH,
    '#F7F3EA'
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(247, 243, 234, 0.85)';
  ctx.font = `700 19px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(params.serialCode, width / 2, barcodeY + barcodeH + 14);

  ctx.fillStyle = 'rgba(247, 243, 234, 0.55)';
  ctx.font = `600 22px ${SERIF_FONT_STACK}`;
  ctx.fillText(`Nocty Vinyl Press · ${activeVersionTag} · ${params.dateLabel}`, width / 2, height - 96);
}

/**
 * Template 5: Minimalist Glass Card
 * Clean iOS 26 frosted clear glass panel over soft atmospheric canvas with crisp track rows
 */
async function renderMinimalistGlassBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: SlipRenderParams
): Promise<void> {
  const template = SLIP_TEMPLATES['minimalist-glass'];
  const visibleTracks = params.tracks.slice(0, template.maxTracks);
  const totalSeconds = visibleTracks.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.duration || 0)),
    0
  );
  const featuredTrack = visibleTracks[0];
  const coverImg = await loadCorsSafeImage(params.featuredCoverUrl || featuredTrack?.coverUrl);
  const activeVersionTag = params.versionTag || getCurrentAppVersionTag();
  const p = params.auraPrimaryRgb ?? { r: 96, g: 165, b: 250 };
  const s = params.auraSecondaryRgb ?? { r: 167, g: 139, b: 250 };

  // 1. Clean Frosted Obsidian & Pastel Light Mesh Backdrop
  ctx.fillStyle = '#0D1017';
  ctx.fillRect(0, 0, width, height);

  const orb1 = ctx.createRadialGradient(width * 0.18, height * 0.16, 40, width * 0.18, height * 0.16, width * 0.9);
  orb1.addColorStop(0, `rgba(${p.r}, ${p.g}, ${p.b}, 0.52)`);
  orb1.addColorStop(0.55, `rgba(${p.r}, ${p.g}, ${p.b}, 0.14)`);
  orb1.addColorStop(1, 'rgba(13, 16, 23, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, height);

  const orb2 = ctx.createRadialGradient(width * 0.84, height * 0.82, 40, width * 0.84, height * 0.82, width * 0.9);
  orb2.addColorStop(0, `rgba(${s.r}, ${s.g}, ${s.b}, 0.44)`);
  orb2.addColorStop(0.55, `rgba(${s.r}, ${s.g}, ${s.b}, 0.12)`);
  orb2.addColorStop(1, 'rgba(13, 16, 23, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, height);

  // 2. Central Tall iOS 26 Liquid Glass Card
  const cardX = 82;
  const cardW = width - cardX * 2;
  const cardY = 128;
  const cardH = 1612;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetY = 24;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  const glassFill = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  glassFill.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  glassFill.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  glassFill.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
  ctx.fillStyle = glassFill;
  ctx.fill();
  ctx.restore();

  // Outer caustic glass rim & top specular highlight
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cardX + 52, cardY + 2);
  ctx.lineTo(cardX + cardW - 52, cardY + 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const innerLeft = cardX + 52;
  const innerRight = cardX + cardW - 52;
  const innerW = innerRight - innerLeft;

  // Top Header: Pill + Order #
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `700 22px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`NOCTY GLASS · #${params.orderCode}`, innerLeft, cardY + 52);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(params.dateLabel, innerRight, cardY + 52);

  // Featured Album Row
  const coverSize = 216;
  const coverY = cardY + 118;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRectPath(ctx, innerLeft, coverY, coverSize, coverSize, 32);
  ctx.fillStyle = '#181C26';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, innerLeft, coverY, coverSize, coverSize, 32);
  ctx.clip();
  if (coverImg) {
    drawCoverFitImage(ctx, coverImg, innerLeft, coverY, coverSize, coverSize);
  } else {
    const fb = ctx.createLinearGradient(innerLeft, coverY, innerLeft + coverSize, coverY + coverSize);
    fb.addColorStop(0, `rgb(${p.r}, ${p.g}, ${p.b})`);
    fb.addColorStop(1, `rgb(${s.r}, ${s.g}, ${s.b})`);
    ctx.fillStyle = fb;
    ctx.fillRect(innerLeft, coverY, coverSize, coverSize);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, innerLeft, coverY, coverSize, coverSize, 32);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const metaX = innerLeft + coverSize + 34;
  const metaMaxW = innerRight - metaX;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.font = `700 20px ${DISPLAY_FONT_STACK}`;
  ctx.fillText('NOW ROTATING', metaX, coverY + 26);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 40px ${DISPLAY_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, featuredTrack?.title || 'Nocty Mix', metaMaxW),
    metaX,
    coverY + 62
  );

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `500 28px ${SANS_FONT_STACK}`;
  ctx.fillText(
    fitTextWithEllipsis(ctx, featuredTrack?.artist || 'Nocty Listener', metaMaxW),
    metaX,
    coverY + 116
  );

  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.font = `600 21px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(`${visibleTracks.length} TRACKS · ${formatDuration(totalSeconds)}`, metaX, coverY + 168);

  // Subtle hairline divider
  const divY = coverY + coverSize + 44;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerLeft, divY);
  ctx.lineTo(innerRight, divY);
  ctx.stroke();

  // Clean Track List (maxTracks: 5)
  const listTop = divY + 44;
  const listBottom = cardY + cardH - 310;
  const availH = Math.max(200, listBottom - listTop);
  const step = Math.min(164, Math.floor(availH / Math.max(1, visibleTracks.length)));

  if (visibleTracks.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = `600 28px ${SANS_FONT_STACK}`;
    ctx.fillText('Belum ada lagu dipilih', width / 2, listTop + availH / 2 - 14);
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const ry = listTop + i * step;

      if (i > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(innerLeft, ry - 22);
        ctx.lineTo(innerRight, ry - 22);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `700 26px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), innerLeft, ry + 6);

      const tx = innerLeft + 58;
      const tMaxW = innerW - 58 - 110;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 34px ${DISPLAY_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.title, tMaxW), tx, ry);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
      ctx.font = `500 24px ${SANS_FONT_STACK}`;
      ctx.fillText(fitTextWithEllipsis(ctx, t.artist, tMaxW), tx, ry + 44);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = `700 24px ${RECEIPT_FONT_STACK}`;
      ctx.fillText(formatDuration(t.duration || 0), innerRight, ry + 12);
    }
  }

  // Bottom Barcode Pill Inside Card
  const pillY = cardY + cardH - 252;
  const pillH = 200;
  ctx.save();
  drawRoundedRectPath(ctx, innerLeft, pillY, innerW, pillH, 34);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const barcodeW = Math.round(innerW * 0.80);
  const barcodeH = template.barcodeHeightPx * 2;
  const barcodeX = width / 2 - barcodeW / 2;
  const barcodeY = pillY + 38;
  drawCode128ToCanvas(
    ctx,
    params.barcodePayload,
    barcodeX,
    barcodeY,
    barcodeW,
    barcodeH,
    '#FFFFFF'
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = `700 20px ${RECEIPT_FONT_STACK}`;
  ctx.fillText(params.serialCode, width / 2, barcodeY + barcodeH + 18);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.font = `600 23px ${DISPLAY_FONT_STACK}`;
  ctx.fillText(`Nocty Glass ${activeVersionTag} · ${params.dateLabel}`, width / 2, height - 102);
}

export async function renderSlipNoctyPng(params: SlipRenderParams): Promise<SlipRenderResult> {
  const { templateId, strokes, stickers } = params;
  const width = SLIP_EXPORT_WIDTH;
  const height = SLIP_EXPORT_HEIGHT;
  const template = SLIP_TEMPLATES[templateId] || SLIP_TEMPLATES['nocturnal-aura'];

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness check throws
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  if (template.kind === 'glass-aura') {
    await renderNocturnalAuraBase(ctx, width, height, params);
  } else if (template.kind === 'denim-gingham') {
    await renderDenimGinghamBase(ctx, width, height, params);
  } else if (template.kind === 'editorial-vinyl') {
    await renderEditorialVinylBase(ctx, width, height, params);
  } else if (template.kind === 'minimalist-glass') {
    await renderMinimalistGlassBase(ctx, width, height, params);
  } else {
    await renderSlipStrukBase(ctx, width, height, params);
  }

  // Draw marker scribbles over the 9:16 stage
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(4, stroke.widthNorm * width);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.9;

    ctx.beginPath();
    const first = stroke.points[0];
    ctx.moveTo(first.x * width, first.y * height);

    if (stroke.points.length === 1) {
      ctx.lineTo(first.x * width + 0.5, first.y * height + 0.5);
    } else {
      for (let i = 1; i < stroke.points.length - 1; i++) {
        const curr = stroke.points[i];
        const next = stroke.points[i + 1];
        const midX = ((curr.x + next.x) / 2) * width;
        const midY = ((curr.y + next.y) / 2) * height;
        ctx.quadraticCurveTo(curr.x * width, curr.y * height, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x * width, last.y * height);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Draw placed mini stickers
  if (stickers.length > 0) {
    const uniqueUnifieds = Array.from(new Set(stickers.map((s) => s.unified)));
    const loadedImgs = await Promise.all(uniqueUnifieds.map((u) => loadAppleEmojiCanvasImage(u)));
    const imgMap = new Map<string, HTMLImageElement | null>();
    uniqueUnifieds.forEach((u, idx) => imgMap.set(u, loadedImgs[idx]));

    for (const sticker of stickers) {
      const size = Math.round(78 * sticker.scale);
      const cx = sticker.x * width;
      const cy = sticker.y * height;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((sticker.rotationDeg * Math.PI) / 180);

      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      const emojiImg = imgMap.get(sticker.unified) ?? null;
      drawAppleEmojiOnCanvas(ctx, emojiImg, sticker.unified, -size / 2, -size / 2, size);
      ctx.restore();
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error('Gagal membuat file gambar PNG Slip Nocty.'));
    }, 'image/png');
  });

  // Immediately release 1080x1920 backing canvas memory
  canvas.width = 0;
  canvas.height = 0;

  return { blob };
}
