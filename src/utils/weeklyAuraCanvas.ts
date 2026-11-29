import { WeeklyAuraReport } from './weeklyAuraUtils';
import { drawAppleEmojiOnCanvas, loadAppleEmojiCanvasImage } from './appleEmojiCanvas';
import { drawCode128ToCanvas } from './code128';

export type WeeklyPosterTemplateId = 'nocturnal-aura' | 'weekly-receipt' | 'denim-gingham';

export interface WeeklyPosterTemplateOption {
  id: WeeklyPosterTemplateId;
  label: string;
  description: string;
}

export const WEEKLY_POSTER_TEMPLATES: WeeklyPosterTemplateOption[] = [
  {
    id: 'nocturnal-aura',
    label: 'Nocturnal Aura',
    description: 'Kartu kaca gradasi gelap dengan statistik & Top 3 Lagu',
  },
  {
    id: 'weekly-receipt',
    label: 'Slip Struk Mingguan',
    description: 'Struk kertas berpenjepit, Top 5 Lagu, total menit & barcode Code 128',
  },
  {
    id: 'denim-gingham',
    label: 'Denim & Gingham',
    description: 'Tekstur kain & kertas editorial dengan tipografi tebal',
  },
];

export interface WeeklyAuraPosterResult {
  blob: Blob;
  dataUrl: string;
}

const RECEIPT_FONT = '"Courier Prime", "JetBrains Mono", ui-monospace, monospace';
const DISPLAY_FONT = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
const SANS_FONT = '"DM Sans", Inter, system-ui, sans-serif';

async function loadCorsSafeImage(src: string): Promise<HTMLImageElement | null> {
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

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function formatReceiptDate(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  const mm = months[date.getMonth()] || 'JAN';
  return `${dd} ${mm} ${date.getFullYear()}`;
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

async function renderNocturnalAuraPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  report: WeeklyAuraReport
): Promise<void> {
  const { primary, secondary } = report.auraPalette;

  // 1. Deep Obsidian + Dynamic Aura Gradient Background
  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, width, height);

  const glow1 = ctx.createRadialGradient(
    width * 0.2,
    height * 0.18,
    50,
    width * 0.2,
    height * 0.18,
    width * 0.95
  );
  glow1.addColorStop(0, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.72)`);
  glow1.addColorStop(0.55, `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.18)`);
  glow1.addColorStop(1, 'rgba(11, 11, 13, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(
    width * 0.85,
    height * 0.72,
    40,
    width * 0.85,
    height * 0.72,
    width * 0.9
  );
  glow2.addColorStop(0, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.65)`);
  glow2.addColorStop(0.55, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.16)`);
  glow2.addColorStop(1, 'rgba(11, 11, 13, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createLinearGradient(0, 0, 0, height);
  vignette.addColorStop(0, 'rgba(11, 11, 13, 0.28)');
  vignette.addColorStop(0.5, 'rgba(11, 11, 13, 0.15)');
  vignette.addColorStop(1, 'rgba(11, 11, 13, 0.65)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // 2. Top Eyebrow with Apple Sparkle Emoji & Aura Title
  const [sparkleImg, personaEmojiImg] = await Promise.all([
    loadAppleEmojiCanvasImage('2728'),
    loadAppleEmojiCanvasImage(report.personaUnified),
  ]);

  const eyebrowText = 'RAPORT MUSIK MINGGUAN • 7 HARI TERAKHIR';
  ctx.font = `600 26px ${DISPLAY_FONT}`;
  const eyebrowW = ctx.measureText(eyebrowText).width;
  const ebEmojiSz = 28;
  const ebTotalW = ebEmojiSz + 12 + eyebrowW;
  const ebStartX = width / 2 - ebTotalW / 2;

  drawAppleEmojiOnCanvas(ctx, sparkleImg, '2728', ebStartX, 128, ebEmojiSz);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText(eyebrowText, ebStartX + ebEmojiSz + 12, 131);

  // Aura Title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 72px ${DISPLAY_FONT}`;
  const titleLines = wrapText(ctx, report.auraTitle, width - 150);
  let yCursor = 198;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, width / 2, yCursor);
    yCursor += 86;
  }

  // Aura Narrative
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `400 30px ${SANS_FONT}`;
  const descLines = wrapText(ctx, report.auraNarrative, width - 170).slice(0, 4);
  yCursor += 18;
  for (const line of descLines) {
    ctx.fillText(line, width / 2, yCursor);
    yCursor += 44;
  }

  // 3. Stats Frosted Glass Row (Total Listening Time + Persona)
  const statsY = 580;
  const sidePad = 84;
  const gap = 28;
  const boxW = (width - sidePad * 2 - gap) / 2;
  const boxH = 220;

  const drawGlassCard = (x: number, y: number, w: number, h: number, radius = 36) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };

  // Left Stat Box: Total Waktu Dengar
  drawGlassCard(sidePad, statsY, boxW, boxH);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.font = `600 24px ${SANS_FONT}`;
  ctx.fillText('TOTAL WAKTU DENGAR', sidePad + 36, statsY + 36);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${DISPLAY_FONT}`;
  ctx.fillText(fitText(ctx, report.formattedTotalTime, boxW - 72), sidePad + 36, statsY + 86);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText(`${report.totalPlays} putaran lagu`, sidePad + 36, statsY + 154);

  // Right Stat Box: Pola Jam Aktif with Apple Emoji
  const rightBoxX = sidePad + boxW + gap;
  drawGlassCard(rightBoxX, statsY, boxW, boxH);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.font = `600 24px ${SANS_FONT}`;
  ctx.fillText('POLA JAM AKTIF', rightBoxX + 36, statsY + 36);

  drawAppleEmojiOnCanvas(ctx, personaEmojiImg, report.personaUnified, rightBoxX + 36, statsY + 88, 38);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 36px ${DISPLAY_FONT}`;
  ctx.fillText(fitText(ctx, report.personaLabel, boxW - 122), rightBoxX + 86, statsY + 89);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText(report.personaRange, rightBoxX + 36, statsY + 154);

  // 4. Top 3 Lagu Minggu Ini Glass Container
  const listY = 850;
  const listW = width - sidePad * 2;
  const listH = 820;
  drawGlassCard(sidePad, listY, listW, listH, 44);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 34px ${DISPLAY_FONT}`;
  ctx.fillText('Top Lagu Minggu Ini', sidePad + 44, listY + 42);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.font = `500 24px ${SANS_FONT}`;
  ctx.fillText(`${report.topArtists[0]?.artist || 'Nocty'}`, sidePad + listW - 44, listY + 48);

  const loadedCovers = await Promise.all(report.topTracks.map((t) => loadCorsSafeImage(t.artwork)));

  const rowStartY = listY + 126;
  const rowHeight = 205;
  const coverSize = 148;

  for (let i = 0; i < Math.min(3, report.topTracks.length); i++) {
    const track = report.topTracks[i];
    const rowY = rowStartY + i * rowHeight;
    const coverX = sidePad + 116;
    const coverY = rowY + 18;

    if (i > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sidePad + 44, rowY - 8);
      ctx.lineTo(sidePad + listW - 44, rowY - 8);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = '700 38px "JetBrains Mono", monospace';
    ctx.fillText(`0${i + 1}`, sidePad + 44, coverY + coverSize / 2);

    const img = loadedCovers[i];
    ctx.save();
    drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 22);
    ctx.clip();
    if (img) {
      drawCoverFitImage(ctx, img, coverX, coverY, coverSize, coverSize);
    } else {
      const fb = ctx.createLinearGradient(coverX, coverY, coverX + coverSize, coverY + coverSize);
      fb.addColorStop(0, `rgb(${primary.r}, ${primary.g}, ${primary.b})`);
      fb.addColorStop(1, `rgb(${secondary.r}, ${secondary.g}, ${secondary.b})`);
      ctx.fillStyle = fb;
      ctx.fillRect(coverX, coverY, coverSize, coverSize);
    }
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 22);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const textX = coverX + coverSize + 34;
    const textMaxW = sidePad + listW - 44 - textX;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 34px ${DISPLAY_FONT}`;
    ctx.fillText(fitText(ctx, track.title, textMaxW), textX, coverY + 14);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.font = `500 26px ${SANS_FONT}`;
    ctx.fillText(fitText(ctx, track.artist, textMaxW), textX, coverY + 62);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(`${track.playCount}× diputar`, textX, coverY + 108);
  }

  // 5. Minimalist Bottom Watermark
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.font = `600 28px ${DISPLAY_FONT}`;
  ctx.fillText('Nocty • Weekly Aura', width / 2, height - 120);
}

function drawProceduralGinghamClipFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): { zoneX: number; zoneY: number; zoneW: number; zoneH: number; rotateDeg: number } {
  // Warm editorial gingham background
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

  // Paper shadow & thermal receipt sheet
  ctx.save();
  ctx.translate(zoneX + zoneW / 2, zoneY + zoneH / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(-zoneW / 2, -zoneH / 2, zoneW, zoneH);
  ctx.restore();

  // Metallic paperclip at top center of the receipt
  ctx.save();
  ctx.translate(width / 2, zoneY - 22);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.strokeStyle = '#8C929C';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-28, -28);
  ctx.lineTo(-28, 52);
  ctx.arc(0, 52, 28, Math.PI, 0, true);
  ctx.lineTo(28, -40);
  ctx.arc(4, -40, 24, 0, Math.PI, true);
  ctx.lineTo(-20, 34);
  ctx.stroke();
  ctx.restore();

  return { zoneX, zoneY: zoneY + 34, zoneW, zoneH: zoneH - 54, rotateDeg };
}

async function renderWeeklyReceiptPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  report: WeeklyAuraReport
): Promise<void> {
  const bgImg = await loadCorsSafeImage('/slip-templates/gingham-clip.webp');
  let zoneX: number;
  let zoneY: number;
  let zoneW: number;
  let zoneH: number;
  let rotateDeg: number;

  if (bgImg) {
    drawCoverFitImage(ctx, bgImg, 0, 0, width, height);
    zoneX = (16.5 / 100) * width;
    zoneY = (31.5 / 100) * height;
    zoneW = (67 / 100) * width;
    zoneH = (41.5 / 100) * height;
    rotateDeg = -1.5;
  } else {
    const fb = drawProceduralGinghamClipFallback(ctx, width, height);
    zoneX = fb.zoneX;
    zoneY = fb.zoneY;
    zoneW = fb.zoneW;
    zoneH = fb.zoneH;
    rotateDeg = fb.rotateDeg;
  }

  const visibleTracks = report.topFiveTracks.slice(0, 5);
  const serialNum = String(1000 + ((report.totalMinutes * 37 + report.totalPlays * 13) % 9000));
  const serialCode = `NOCTY-WK-${report.totalMinutes}M-${report.totalPlays}P`;
  const dateLabel = formatReceiptDate();

  ctx.save();
  ctx.translate(zoneX + zoneW / 2, zoneY + zoneH / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.translate(-zoneW / 2, -zoneH / 2);

  ctx.beginPath();
  ctx.rect(0, 0, zoneW, zoneH);
  ctx.clip();

  const padX = 22;
  const padY = 12;
  const innerW = zoneW - padX * 2;
  const innerH = zoneH - padY * 2;
  const left = padX;
  const right = padX + innerW;
  ctx.textBaseline = 'top';

  const drawInk = (text: string, x: number, y: number, color = '#111111', bleed = 0.24) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = `rgba(17, 17, 17, ${bleed})`;
    ctx.shadowBlur = 1.6;
    ctx.shadowOffsetX = 0.4;
    ctx.shadowOffsetY = 0.4;
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  const drawDashedLine = (yPos: number) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 20, 20, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([11, 7]);
    ctx.beginPath();
    ctx.moveTo(left, yPos);
    ctx.lineTo(right, yPos);
    ctx.stroke();
    ctx.restore();
  };

  let cursorY = padY;

  // Top Receipt Meta
  ctx.font = `800 23px ${RECEIPT_FONT}`;
  ctx.textAlign = 'left';
  drawInk(`NOCTY WEEKLY #${serialNum}`, left, cursorY);
  ctx.textAlign = 'right';
  drawInk(dateLabel, right, cursorY);
  cursorY += 30;

  // Aura Banner Line
  ctx.font = `800 22px ${RECEIPT_FONT}`;
  ctx.textAlign = 'left';
  drawInk(fitText(ctx, `AURA: ${report.auraTitle.toUpperCase()}`, innerW), left, cursorY);
  cursorY += 30;

  // Column Header
  const noColW = 46;
  const playColW = 92;
  const trackColX = left + noColW;
  const trackColMaxW = innerW - noColW - playColW - 8;

  ctx.font = `800 20px ${RECEIPT_FONT}`;
  ctx.textAlign = 'left';
  drawInk('NO', left, cursorY);
  drawInk('TOP 5 LAGU MINGGU INI', trackColX, cursorY);
  ctx.textAlign = 'right';
  drawInk('PUTAR', right, cursorY);
  cursorY += 26;

  drawDashedLine(cursorY);
  cursorY += 12;

  // Reserved Bottom Section (Summary + Code 128 Barcode)
  const barcodeHeight = 76;
  const footerSummaryH = 44;
  const barcodeBlockH = barcodeHeight + 30;
  const reservedBottomH = footerSummaryH + barcodeBlockH + 8;
  const availableRowsH = Math.max(120, padY + innerH - cursorY - reservedBottomH);
  const count = Math.max(1, visibleTracks.length);
  const itemBlockH = 49; // 26px title + 3px + 20px artist
  const step = Math.min(itemBlockH + 14, availableRowsH / count);

  if (visibleTracks.length === 0) {
    ctx.font = `700 24px ${RECEIPT_FONT}`;
    ctx.textAlign = 'center';
    drawInk('BELUM ADA DATA MINGGUAN', left + innerW / 2, cursorY + availableRowsH / 2 - 12);
  } else {
    for (let i = 0; i < visibleTracks.length; i++) {
      const t = visibleTracks[i];
      const ry = cursorY + i * step;

      ctx.font = `800 26px ${RECEIPT_FONT}`;
      ctx.textAlign = 'left';
      drawInk(String(i + 1).padStart(2, '0'), left, ry);

      ctx.font = `800 23px ${RECEIPT_FONT}`;
      ctx.textAlign = 'right';
      drawInk(`${t.playCount}x`, right, ry + 2);

      ctx.textAlign = 'left';
      ctx.font = `800 26px ${RECEIPT_FONT}`;
      drawInk(fitText(ctx, t.title.toUpperCase(), trackColMaxW), trackColX, ry, '#111111', 0.25);

      ctx.font = `600 20px ${RECEIPT_FONT}`;
      drawInk(fitText(ctx, t.artist, trackColMaxW), trackColX, ry + 28, '#333333', 0.14);
    }
  }

  // Bottom Summary + Code 128 Barcode
  const summaryY = padY + innerH - reservedBottomH;
  drawDashedLine(summaryY);

  const summaryTextY = summaryY + 10;
  ctx.font = `800 23px ${RECEIPT_FONT}`;
  ctx.textAlign = 'left';
  drawInk(`TOTAL: ${report.totalMinutes} MENIT`, left, summaryTextY);
  ctx.textAlign = 'right';
  drawInk(`${report.totalPlays} PUTARAN`, right, summaryTextY);

  const barcodeTopY = summaryTextY + 34;
  const barcodeDrawW = Math.round(innerW * 0.86);
  const barcodeX = left + Math.round((innerW - barcodeDrawW) / 2);

  drawCode128ToCanvas(
    ctx,
    `https://nocty.app/weekly/${report.totalMinutes}m`,
    barcodeX,
    barcodeTopY,
    barcodeDrawW,
    barcodeHeight,
    '#111111'
  );

  ctx.font = `800 18px ${RECEIPT_FONT}`;
  ctx.textAlign = 'center';
  drawInk(serialCode, left + innerW / 2, barcodeTopY + barcodeHeight + 6, '#111111', 0.15);

  ctx.restore();
}

async function renderDenimGinghamPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  report: WeeklyAuraReport
): Promise<void> {
  // 1. Indigo Washed Denim Fabric Backdrop
  const denimGrad = ctx.createLinearGradient(0, 0, width, height);
  denimGrad.addColorStop(0, '#1D2D4C');
  denimGrad.addColorStop(0.5, '#15223C');
  denimGrad.addColorStop(1, '#0F182C');
  ctx.fillStyle = denimGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle diagonal denim twill weave lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 2;
  for (let d = -height; d < width + height; d += 14) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + height * 0.45, height);
    ctx.stroke();
  }
  ctx.restore();

  // Washed denim highlight
  const washGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    60,
    width * 0.5,
    height * 0.42,
    width * 0.85
  );
  washGlow.addColorStop(0, 'rgba(99, 134, 198, 0.24)');
  washGlow.addColorStop(1, 'rgba(15, 24, 44, 0)');
  ctx.fillStyle = washGlow;
  ctx.fillRect(0, 0, width, height);

  // Stitched amber denim perimeter seam
  ctx.save();
  drawRoundedRectPath(ctx, 36, 36, width - 72, height - 72, 42);
  ctx.strokeStyle = 'rgba(229, 179, 99, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([16, 12]);
  ctx.stroke();
  ctx.restore();

  // 2. Top Stitched Denim Patch Header
  ctx.save();
  drawRoundedRectPath(ctx, width / 2 - 250, 92, 500, 56, 28);
  ctx.fillStyle = 'rgba(247, 243, 234, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 243, 234, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F7F3EA';
  ctx.font = `700 22px ${RECEIPT_FONT}`;
  ctx.fillText('NOCTY WEEKLY • DENIM EDITION', width / 2, 121);
  ctx.restore();

  // 3. Tilted Gingham & Cream Cotton-Paper Editorial Card
  const cardW = 916;
  const cardH = 1480;
  const cardX = (width - cardW) / 2;
  const cardY = 200;

  ctx.save();
  ctx.translate(width / 2, cardY + cardH / 2);
  ctx.rotate((-1.1 * Math.PI) / 180);

  // Drop shadow behind editorial paper card
  ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 22;
  drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 32);
  ctx.fillStyle = '#F7F3EA';
  ctx.fill();
  ctx.restore();

  // Inside rotated card coordinate frame
  ctx.save();
  ctx.translate(width / 2, cardY + cardH / 2);
  ctx.rotate((-1.1 * Math.PI) / 180);
  drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 32);
  ctx.clip();

  const cl = -cardW / 2;
  const ct = -cardH / 2;

  // Top & Bottom Woven Gingham Fabric Strips
  const drawGinghamStrip = (sy: number, sh: number) => {
    ctx.save();
    ctx.fillStyle = '#F2ECE0';
    ctx.fillRect(cl, sy, cardW, sh);
    const sq = 26;
    for (let x = cl; x < cl + cardW; x += sq * 2) {
      ctx.fillStyle = 'rgba(43, 76, 126, 0.24)';
      ctx.fillRect(x, sy, sq, sh);
    }
    for (let y = sy; y < sy + sh; y += sq * 2) {
      ctx.fillStyle = 'rgba(43, 76, 126, 0.24)';
      ctx.fillRect(cl, y, cardW, sq);
    }
    ctx.restore();
  };

  drawGinghamStrip(ct, 64);
  drawGinghamStrip(ct + cardH - 64, 64);

  // Subtle ruled editorial lines
  ctx.strokeStyle = 'rgba(20, 25, 35, 0.05)';
  ctx.lineWidth = 1.5;
  for (let y = ct + 100; y < ct + cardH - 80; y += 44) {
    ctx.beginPath();
    ctx.moveTo(cl + 40, y);
    ctx.lineTo(cl + cardW - 40, y);
    ctx.stroke();
  }

  const innerPad = 56;
  const left = cl + innerPad;
  const right = cl + cardW - innerPad;
  const innerW = right - left;

  // Date & Issue Header
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 22px ${RECEIPT_FONT}`;
  ctx.fillText(`EDISI ${formatReceiptDate()}`, left, ct + 94);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6B7280';
  ctx.fillText('7 HARI TERAKHIR', right, ct + 94);

  // Bold Editorial Title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#12161F';
  ctx.font = `800 62px ${DISPLAY_FONT}`;
  const titleLines = wrapText(ctx, report.auraTitle, innerW).slice(0, 2);
  let yCur = ct + 144;
  for (const line of titleLines) {
    ctx.fillText(line, left, yCur);
    yCur += 72;
  }

  // Narrative
  ctx.fillStyle = '#374151';
  ctx.font = `500 26px ${SANS_FONT}`;
  const narrLines = wrapText(ctx, report.auraNarrative, innerW).slice(0, 3);
  yCur += 10;
  for (const line of narrLines) {
    ctx.fillText(line, left, yCur);
    yCur += 36;
  }

  // Bold Stat Strip Box
  const statY = ct + 458;
  const statH = 128;
  drawRoundedRectPath(ctx, left, statY, innerW, statH, 20);
  ctx.fillStyle = '#15223C';
  ctx.fill();

  const colW = innerW / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(247, 243, 234, 0.68)';
  ctx.font = `600 18px ${RECEIPT_FONT}`;
  ctx.fillText('TOTAL WAKTU DENGAR', left + 28, statY + 22);

  ctx.fillStyle = '#F7F3EA';
  ctx.font = `800 36px ${DISPLAY_FONT}`;
  ctx.fillText(`${report.totalMinutes} MENIT`, left + 28, statY + 54);

  // Vertical separator
  ctx.strokeStyle = 'rgba(247, 243, 234, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left + colW, statY + 22);
  ctx.lineTo(left + colW, statY + statH - 22);
  ctx.stroke();

  ctx.fillStyle = 'rgba(247, 243, 234, 0.68)';
  ctx.font = `600 18px ${RECEIPT_FONT}`;
  ctx.fillText('LISTENING PERSONA', left + colW + 28, statY + 22);

  ctx.fillStyle = '#F7F3EA';
  ctx.font = `800 30px ${DISPLAY_FONT}`;
  ctx.fillText(fitText(ctx, report.personaLabel, colW - 48), left + colW + 28, statY + 58);

  // Top Lagu Section
  const tracksHeaderY = statY + statH + 40;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#12161F';
  ctx.font = `800 28px ${DISPLAY_FONT}`;
  ctx.fillText('TOP TRACKS MINGGU INI', left, tracksHeaderY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2B4C7E';
  ctx.font = `700 22px ${RECEIPT_FONT}`;
  ctx.fillText(`${report.totalPlays} PUTARAN`, right, tracksHeaderY + 4);

  const visibleTracks = report.topFiveTracks.slice(0, 4);
  const covers = await Promise.all(visibleTracks.map((t) => loadCorsSafeImage(t.artwork)));
  const rowStartY = tracksHeaderY + 52;
  const rowStep = 142;
  const thumbSize = 104;

  for (let i = 0; i < visibleTracks.length; i++) {
    const t = visibleTracks[i];
    const ry = rowStartY + i * rowStep;

    if (i > 0) {
      ctx.strokeStyle = 'rgba(18, 22, 31, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(left, ry - 16);
      ctx.lineTo(right, ry - 16);
      ctx.stroke();
    }

    // Rank
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2B4C7E';
    ctx.font = `800 30px ${RECEIPT_FONT}`;
    ctx.fillText(`0${i + 1}`, left, ry + thumbSize / 2);

    // Album cover
    const cx = left + 56;
    const img = covers[i];
    ctx.save();
    drawRoundedRectPath(ctx, cx, ry, thumbSize, thumbSize, 16);
    ctx.clip();
    if (img) {
      drawCoverFitImage(ctx, img, cx, ry, thumbSize, thumbSize);
    } else {
      ctx.fillStyle = '#2B4C7E';
      ctx.fillRect(cx, ry, thumbSize, thumbSize);
    }
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, cx, ry, thumbSize, thumbSize, 16);
    ctx.strokeStyle = 'rgba(18, 22, 31, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Title + Artist
    const tx = cx + thumbSize + 24;
    const tmax = right - tx - 96;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#12161F';
    ctx.font = `800 30px ${DISPLAY_FONT}`;
    ctx.fillText(fitText(ctx, t.title, tmax), tx, ry + 14);

    ctx.fillStyle = '#4B5563';
    ctx.font = `600 23px ${SANS_FONT}`;
    ctx.fillText(fitText(ctx, t.artist, tmax), tx, ry + 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#15223C';
    ctx.font = `800 22px ${RECEIPT_FONT}`;
    ctx.fillText(`${t.playCount}×`, right, ry + 36);
  }

  // Bottom Code 128 Barcode inside Card
  const barcodeW = 460;
  const barcodeH = 56;
  const barcodeY = ct + cardH - 156;
  drawCode128ToCanvas(
    ctx,
    `https://nocty.app/weekly/${report.totalMinutes}m`,
    -barcodeW / 2,
    barcodeY,
    barcodeW,
    barcodeH,
    '#141923'
  );

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#374151';
  ctx.font = `700 18px ${RECEIPT_FONT}`;
  ctx.fillText('NOCTY.APP • WEEKLY REPORT', 0, barcodeY + barcodeH + 10);

  ctx.restore();

  // Bottom Watermark on Denim
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(247, 243, 234, 0.72)';
  ctx.font = `600 26px ${DISPLAY_FONT}`;
  ctx.fillText('Nocty • Denim & Gingham Editorial', width / 2, height - 108);
}

export async function renderWeeklyAuraPosterPng(
  report: WeeklyAuraReport,
  templateId: WeeklyPosterTemplateId = 'nocturnal-aura'
): Promise<WeeklyAuraPosterResult> {
  const width = 1080;
  const height = 1920;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if fonts check rejects
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  if (templateId === 'weekly-receipt') {
    await renderWeeklyReceiptPoster(ctx, width, height, report);
  } else if (templateId === 'denim-gingham') {
    await renderDenimGinghamPoster(ctx, width, height, report);
  } else {
    await renderNocturnalAuraPoster(ctx, width, height, report);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error('Gagal membuat poster Weekly Aura.'));
    }, 'image/png');
  });

  const dataUrl = canvas.toDataURL('image/png');
  return { blob, dataUrl };
}
