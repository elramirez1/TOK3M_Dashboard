import { jsPDF } from 'jspdf';
import {
  MARGIN_X,
  USABLE_W,
  CONTENT_TOP,
  CONTENT_BOTTOM,
  COLORS,
  createRotatedWatermark,
  loadLogoDataUrl,
  drawDarkBackground,
  drawHeaderFooter,
  drawCoverPage,
  captureElementPng,
  drawCapturedSectionHeader,
  drawFittedImage,
} from './pdfTheme';

const ACCENT_INDIGO = [99, 102, 241]; // #6366F1

function fmtMetric(val, unit) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const n = Number(val);
  if (unit === 'q') return Math.round(n).toLocaleString('es-CL');
  if (unit === 'PPM') return n.toFixed(0);
  if (unit === '%') return `${n.toFixed(1)}%`;
  return n.toFixed(1);
}

function drawCuboTablePage(doc, wmRight, wmLeft, { rows = [], activeMetas = [], dimLabel = 'Dimensión', subDimLabel = null, globalTotals = {} }) {
  const perPage = 22;
  const maxCols = Math.min(activeMetas.length, 8);
  const colsToDraw = activeMetas.slice(0, maxCols);
  const chunks = [];
  for (let i = 0; i < Math.min(rows.length, 66); i += perPage) {
    chunks.push(rows.slice(i, i + perPage));
  }
  if (chunks.length === 0) return;

  const fixedW = subDimLabel ? 92 : 66;
  const volW = 24;
  const metricW = colsToDraw.length > 0 ? (USABLE_W - fixedW - volW) / colsToDraw.length : 0;
  const hdrH = 8;
  const rowH = 6.8;

  chunks.forEach((chunk, pageIdx) => {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `MATRIZ OLAP PONDERADA${pageIdx > 0 ? ` (Pág. ${pageIdx + 1})` : ''}`,
      `Agrupación: ${dimLabel}${subDimLabel ? ` × ${subDimLabel}` : ''} · ${colsToDraw.length} métricas activas`
    );

    // Header
    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, y + 1, USABLE_W, hdrH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...COLORS.textLight);
    let cx = MARGIN_X;
    doc.text(dimLabel.toUpperCase(), cx + 2, y + 5.8);
    cx += subDimLabel ? 52 : fixedW;
    if (subDimLabel) {
      doc.text(subDimLabel.toUpperCase(), cx + 2, y + 5.8);
      cx += 40;
    }
    doc.setTextColor(...COLORS.emerald);
    doc.text('GESTIONES', cx + volW - 2, y + 5.8, { align: 'right' });
    cx += volW;

    doc.setTextColor(...COLORS.cyan);
    colsToDraw.forEach((m) => {
      doc.text(String(m.short || m.label).toUpperCase().slice(0, 12), cx + metricW - 2, y + 5.8, { align: 'right' });
      cx += metricW;
    });

    let ry = y + 1 + hdrH;

    // Fila Total Global solo en página 1 de tabla
    if (pageIdx === 0 && globalTotals) {
      doc.setFillColor(24, 34, 56);
      doc.setDrawColor(...ACCENT_INDIGO);
      doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
      let rx = MARGIN_X;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...ACCENT_INDIGO);
      doc.text('TOTAL / PROM. PONDERADO', rx + 2, ry + 4.5);
      rx += fixedW;
      doc.setTextColor(...COLORS.emerald);
      doc.text(Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL'), rx + volW - 2, ry + 4.5, { align: 'right' });
      rx += volW;
      colsToDraw.forEach((m) => {
        doc.setTextColor(...COLORS.textLight);
        doc.text(fmtMetric(globalTotals[m.key], m.unit), rx + metricW - 2, ry + 4.5, { align: 'right' });
        rx += metricW;
      });
      ry += rowH;
    }

    chunk.forEach((r, idx) => {
      if (ry + rowH > CONTENT_BOTTOM) return;
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');

      let rx = MARGIN_X;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...COLORS.textLight);
      doc.text(String(r.label || '').slice(0, subDimLabel ? 26 : 34), rx + 2, ry + 4.4);
      rx += subDimLabel ? 52 : fixedW;
      if (subDimLabel) {
        doc.setTextColor(...COLORS.textMuted);
        doc.text(String(r.sublabel || '').slice(0, 20), rx + 2, ry + 4.4);
        rx += 40;
      }

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...COLORS.emerald);
      doc.text(Number(r.total_gestiones || 0).toLocaleString('es-CL'), rx + volW - 2, ry + 4.4, { align: 'right' });
      rx += volW;

      doc.setFont('helvetica', 'normal');
      colsToDraw.forEach((m) => {
        const val = r[m.key];
        const gVal = globalTotals?.[m.key];
        let color = COLORS.textLight;
        if (val !== null && val !== undefined && gVal !== null && gVal !== undefined) {
          if (m.polarity === 'higher_better') color = val >= gVal ? COLORS.emerald : COLORS.rose;
          else if (m.polarity === 'lower_better') color = val <= gVal ? COLORS.emerald : COLORS.rose;
        }
        doc.setTextColor(...color);
        doc.text(fmtMetric(val, m.unit), rx + metricW - 2, ry + 4.4, { align: 'right' });
        rx += metricW;
      });

      ry += rowH;
    });
  });
}

export async function exportCuboPdf({
  refs,
  meta,
  rows = [],
  activeMetas = [],
  dimLabel = 'Ejecutivo',
  subDimLabel = null,
  globalTotals = {},
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capChart] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.chartRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  MULTIDIMENSIONAL OLAP EXPLORER',
    titleLine1: 'CUBO OLAP',
    titleLine2: 'MULTIDIMENSIONAL',
    subtitle: `Exploración agregada ponderada por volumen (${dimLabel}${subDimLabel ? ` × ${subDimLabel}` : ''}) integrando Calidad, Riesgo, Motivos, Clima y Posturas v2.5.`,
    accent: ACCENT_INDIGO,
  });

  if (capKpis || capChart) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN EJECUTIVO & COMPARATIVA VISUAL OLAP',
      `Universo ponderado de ${Number(globalTotals?.total_gestiones || 0).toLocaleString('es-CL')} gestiones`
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    if (capChart && y + 35 <= CONTENT_BOTTOM) {
      drawFittedImage(doc, capChart, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  drawCuboTablePage(doc, wmRight, wmLeft, {
    rows,
    activeMetas,
    dimLabel,
    subDimLabel,
    globalTotals,
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Cubo Multidimensional OLAP', stamp, {
      accent: ACCENT_INDIGO,
      footerText: 'Informe Ejecutivo Confidencial — Cubo OLAP TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Cubo_OLAP_${dateTag}.pdf`);
}

