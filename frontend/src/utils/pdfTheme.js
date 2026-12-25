import { toPng } from 'html-to-image';

export const PAGE_W = 297; // A4 Landscape mm
export const PAGE_H = 210;
export const MARGIN_X = 12;
export const USABLE_W = PAGE_W - MARGIN_X * 2; // 273 mm
export const TOP_BAR_H = 12;
export const CONTENT_TOP = 16;
export const CONTENT_BOTTOM = 196; // deja 14mm para footer
export const USABLE_H = CONTENT_BOTTOM - CONTENT_TOP; // 180 mm

export const COLORS = {
  bgApp: [11, 15, 25],        // #0B0F19
  bgTopbar: [7, 11, 20],      // #070B14
  cardBg: [20, 29, 47],       // #141D2F
  cardAlt: [17, 24, 39],      // #111827
  border: [40, 53, 72],       // #283548
  textLight: [248, 250, 252], // #F8FAFC
  textMuted: [148, 163, 184], // #94A3B8
  cyan: [34, 211, 238],       // #22D3EE
  emerald: [52, 211, 153],    // #34D399
  amber: [251, 191, 36],      // #FBBF24
  rose: [251, 113, 133],      // #FB7185
  red: [239, 68, 68],         // #EF4444
  orange: [249, 115, 22],     // #F97316
  purple: [168, 85, 247],     // #A855F7
  teal: [20, 184, 166],       // #14B8A6
  pink: [244, 114, 182],      // #F472B6
  indigo: [99, 102, 241],     // #6366F1
  blue: [59, 130, 246],       // #3B82F6
};

export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function createRotatedWatermark(src, alpha, deg) {
  const img = await loadImage(src);
  if (!img) return null;
  const size = 600;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.globalAlpha = alpha;
  const ratio = Math.min((size * 0.86) / img.width, (size * 0.86) / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

export async function loadLogoDataUrl() {
  const img = (await loadImage('/LogoTok3m.png')) || (await loadImage('/Logo_agente.png'));
  if (!img) return null;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    ratio: img.width / Math.max(1, img.height),
  };
}

export function drawDarkBackground(doc, wmRight, wmLeft) {
  doc.setFillColor(...COLORS.bgApp);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
  const wmSize = 155;
  if (wmRight) {
    doc.addImage(wmRight, 'PNG', PAGE_W - 8 - wmSize / 2, PAGE_H / 2 - wmSize / 2, wmSize, wmSize);
  }
  if (wmLeft) {
    doc.addImage(wmLeft, 'PNG', 8 - wmSize / 2, PAGE_H / 2 - wmSize / 2, wmSize, wmSize);
  }
}

export function formatFilterList(items, allLabel = 'Todas', maxNames = 3) {
  if (!Array.isArray(items) || items.length === 0) return allLabel;
  if (items.length <= maxNames) return items.join(', ');
  return `${items.slice(0, maxNames).join(', ')} (+${items.length - maxNames} más)`;
}

export function drawHeaderFooter(
  doc,
  pageNum,
  totalPages,
  titleText,
  stamp,
  { accent = COLORS.cyan, footerText = 'Informe Ejecutivo Confidencial — TOK3M', scopeText = '' } = {}
) {
  doc.setFillColor(...COLORS.bgTopbar);
  doc.rect(0, 0, PAGE_W, TOP_BAR_H, 'F');
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(0, TOP_BAR_H, PAGE_W, TOP_BAR_H);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...accent);
  doc.text(`TOK3M QA  |  ${titleText}`, MARGIN_X, 7.6);

  if (scopeText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...COLORS.textMuted);
    const scopeLine = doc.splitTextToSize(String(scopeText), 125)[0] || '';
    doc.text(scopeLine, PAGE_W - MARGIN_X - 42, 7.6, { align: 'right' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text(`Generado: ${stamp}`, PAGE_W - MARGIN_X, 7.6, { align: 'right' });

  doc.setDrawColor(...COLORS.border);
  doc.line(MARGIN_X, PAGE_H - 10, PAGE_W - MARGIN_X, PAGE_H - 10);
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text(footerText, MARGIN_X, PAGE_H - 5);
  doc.text(`Página ${pageNum} de ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 5, {
    align: 'right',
  });
}

export function drawCoverPage(
  doc,
  logoInfo,
  metaItems,
  stamp,
  {
    eyebrow = 'TOK3M SUITE  ·  SPEECH ANALYTICS & CONTROL DE CALIDAD',
    titleLine1 = 'AUDITORÍA DE CALIDAD QA',
    titleLine2 = '& CUMPLIMIENTO DE PROTOCOLO',
    subtitle = 'Reporte ejecutivo de adherencia a pauta por fases, evolución histórica y desempeño individual.',
    accent = COLORS.cyan,
  } = {}
) {
  let y = 26;
  if (logoInfo?.dataUrl) {
    const maxH = 21;
    const w = Math.min(62, maxH * logoInfo.ratio);
    const h = w / logoInfo.ratio;
    doc.addImage(logoInfo.dataUrl, 'PNG', (PAGE_W - w) / 2, y, w, h);
    y += h + 10;
  } else {
    y += 12;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...accent);
  doc.text(eyebrow, PAGE_W / 2, y, { align: 'center' });
  y += 11;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.setTextColor(...COLORS.textLight);
  doc.text(titleLine1, PAGE_W / 2, y, { align: 'center' });
  y += 9.5;
  doc.text(titleLine2, PAGE_W / 2, y, { align: 'center' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text(subtitle, PAGE_W / 2, y, { align: 'center' });
  y += 7;

  doc.setFillColor(...accent);
  doc.rect((PAGE_W - 90) / 2, y, 90, 1.2, 'F');
  y += 11;

  const cardW = 252;
  const cardX = (PAGE_W - cardW) / 2;
  const colW = cardW / 2;
  const rowH = 18.5;
  const numRows = Math.ceil(metaItems.length / 2);
  const cardH = numRows * rowH;

  doc.setFillColor(...COLORS.cardBg);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.rect(cardX, y, cardW, cardH, 'FD');

  doc.setFillColor(...accent);
  doc.rect(cardX, y, cardW, 1.2, 'F');

  doc.setDrawColor(...COLORS.border);
  doc.line(cardX + colW, y, cardX + colW, y + cardH);
  for (let r = 1; r < numRows; r++) {
    doc.line(cardX, y + r * rowH, cardX + cardW, y + r * rowH);
  }

  for (let i = 0; i < metaItems.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = cardX + col * colW + 5;
    const cy = y + row * rowH + 5.6;
    const [lbl, val] = metaItems[i];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...accent);
    doc.text(String(lbl).toUpperCase(), cx, cy);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLORS.textLight);
    doc.setFontSize(8.8);
    const rawLines = doc.splitTextToSize(String(val || '—'), colW - 10);
    if (rawLines.length <= 1) {
      doc.text(rawLines[0] || '—', cx, cy + 5.8);
    } else {
      doc.setFontSize(7.7);
      const twoLines = doc.splitTextToSize(String(val || '—'), colW - 10);
      const l1 = twoLines[0] || '';
      let l2 = twoLines[1] || '';
      if (twoLines.length > 2 && l2.length > 3) {
        l2 = `${l2.slice(0, -1)}…`;
      }
      doc.text(l1, cx, cy + 4.8);
      doc.text(l2, cx, cy + 9.0);
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text(
    `Documento Ejecutivo Confidencial · Emitido ${stamp} · TOK3M Intelligence Platform`,
    PAGE_W / 2,
    PAGE_H - 14,
    { align: 'center' }
  );
}

export async function captureElementPng(el) {
  if (!el) return null;
  try {
    const dataUrl = await toPng(el, {
      pixelRatio: 2,
      backgroundColor: '#0B0F19',
      skipFonts: true,
      cacheBust: true,
      filter: (node) => {
        if (node?.classList && node.classList.contains('opacity-0') && node.classList.contains('invisible')) {
          return false;
        }
        return true;
      },
    });
    const img = await loadImage(dataUrl);
    if (!img) return null;
    return { dataUrl, wPx: img.width, hPx: img.height };
  } catch (err) {
    console.warn('captureElementPng fallback (sin captura):', err?.message || err);
    return null;
  }
}

export function drawCapturedSectionHeader(doc, y, title, subtitle) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.textLight);
  doc.text(title, MARGIN_X, y);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(subtitle, MARGIN_X, y + 4.2);
    return y + 7.5;
  }
  return y + 4.5;
}

export function drawFittedImage(doc, cap, x, y, maxW, maxH) {
  if (!cap) return 0;
  const ratio = cap.wPx / Math.max(1, cap.hPx);
  let drawW = maxW;
  let drawH = drawW / ratio;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * ratio;
  }
  const offsetX = x + (maxW - drawW) / 2;
  doc.addImage(cap.dataUrl, 'PNG', offsetX, y, drawW, drawH);
  return drawH;
}

