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

const ACCENT_PINK = [244, 114, 182]; // #F472B6

function formatVal(val, unit) {
  const num = Number(val || 0);
  if (unit === 'q') return Math.round(num).toLocaleString('es-CL');
  if (unit === 'PPM') return `${num.toFixed(0)} PPM`;
  if (unit === '%') return `${num.toFixed(1)}%`;
  return num.toFixed(1);
}

function drawCorrelacionSummaryPage(
  doc,
  wmRight,
  wmLeft,
  { topInsights = [], stats = {}, varXMeta = {}, varYMeta = {}, cuadrantes = {}, metaConfig = {} }
) {
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  let y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    'HALLAZGOS ESTADÍSTICOS & ANÁLISIS DE CUADRANTES',
    `Cruce activo: ${varXMeta.label || '-'} vs ${varYMeta.label || '-'} · ${metaConfig.agrupacion || 'Por Ejecutivo'} · ${metaConfig.metodo || 'Pearson Ponderado'}`
  );

  // Tarjeta resumen estadístico del cruce X vs Y
  const cardH = 22;
  doc.setFillColor(...COLORS.cardBg);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(MARGIN_X, y + 2, USABLE_W, cardH, 2, 2, 'FD');

  const blocks = [
    { label: 'CORRELACIÓN PEARSON (r)', value: (stats.r || 0).toFixed(3), color: (stats.r || 0) >= 0 ? COLORS.emerald : COLORS.rose },
    { label: 'VARIANZA EXPLICADA (R²)', value: `${((stats.r2 || 0) * 100).toFixed(1)}%`, color: COLORS.cyan },
    { label: 'PENDIENTE REGRESIÓN (m)', value: (stats.slope || 0).toFixed(3), color: COLORS.amber },
    { label: 'MUESTRAS VÁLIDAS (n)', value: String(stats.n || 0), color: COLORS.textLight },
    { label: `MEDIA ${String(varXMeta.label || 'X').slice(0, 14).toUpperCase()}`, value: formatVal(stats.avgX, varXMeta.unit), color: ACCENT_PINK },
    { label: `MEDIA ${String(varYMeta.label || 'Y').slice(0, 14).toUpperCase()}`, value: formatVal(stats.avgY, varYMeta.unit), color: COLORS.purple },
  ];

  const colW = USABLE_W / blocks.length;
  blocks.forEach((b, i) => {
    const bx = MARGIN_X + i * colW + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(b.label, bx, y + 9);
    doc.setFontSize(11);
    doc.setTextColor(...b.color);
    doc.text(b.value, bx, y + 17.5);
  });

  y += cardH + 7;

  // Tabla izquierda: Top Correlaciones Cruzadas | Tabla derecha: Extremos Q1 Destacado vs Q3 Crítico
  const leftW = USABLE_W * 0.56;
  const rightW = USABLE_W - leftW - 6;
  const rowH = 6.2;
  const hdrH = 7.5;

  // Título Izquierda
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...ACCENT_PINK);
  doc.text('TOP 10 CORRELACIONES MÁS FUERTES DEL PERÍODO', MARGIN_X, y);

  let ty = y + 2;
  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(MARGIN_X, ty, leftW, hdrH, 'FD');

  const insCols = [
    { label: 'VARIABLE X', w: leftW * 0.35, fmt: (i) => i.xLabel },
    { label: 'VARIABLE Y', w: leftW * 0.35, fmt: (i) => i.yLabel },
    { label: 'r', w: leftW * 0.14, align: 'right', fmt: (i) => (i.r > 0 ? `+${i.r.toFixed(2)}` : i.r.toFixed(2)), color: (i) => (i.r >= 0 ? COLORS.emerald : COLORS.rose) },
    { label: 'R²', w: leftW * 0.16, align: 'right', fmt: (i) => `${(i.r2 * 100).toFixed(0)}%`, color: () => COLORS.cyan },
  ];

  let cx = MARGIN_X;
  doc.setFontSize(6);
  doc.setTextColor(...COLORS.textMuted);
  insCols.forEach((c) => {
    doc.text(c.label, cx + (c.align === 'right' ? c.w - 2 : 2), ty + 4.8, { align: c.align || 'left' });
    cx += c.w;
  });

  ty += hdrH;
  topInsights.slice(0, 10).forEach((item, idx) => {
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ty, leftW, rowH, 'FD');
    let rx = MARGIN_X;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    insCols.forEach((c) => {
      doc.setTextColor(...(c.color ? c.color(item) : COLORS.textLight));
      doc.text(String(c.fmt(item)).slice(0, 26), rx + (c.align === 'right' ? c.w - 2 : 2), ty + 4.3, { align: c.align || 'left' });
      rx += c.w;
    });
    ty += rowH;
  });

  // Tablas Derecha: Top 5 Destacados y Top 5 Críticos
  const rxStart = MARGIN_X + leftW + 6;
  const drawQuadBlock = (title, accentColor, list, startY) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...accentColor);
    doc.text(title, rxStart, startY);

    let qy = startY + 2;
    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.rect(rxStart, qy, rightW, hdrH, 'FD');

    const qCols = [
      { label: 'ENTIDAD', w: rightW * 0.54, fmt: (p) => p.label },
      { label: 'X', w: rightW * 0.23, align: 'right', fmt: (p) => formatVal(p.x, varXMeta.unit) },
      { label: 'Y', w: rightW * 0.23, align: 'right', fmt: (p) => formatVal(p.y, varYMeta.unit) },
    ];
    let qcx = rxStart;
    doc.setFontSize(6);
    doc.setTextColor(...COLORS.textMuted);
    qCols.forEach((c) => {
      doc.text(c.label, qcx + (c.align === 'right' ? c.w - 2 : 2), qy + 4.8, { align: c.align || 'left' });
      qcx += c.w;
    });

    qy += hdrH;
    const slice = (list || []).slice(0, 5);
    if (slice.length === 0) {
      doc.setFillColor(...COLORS.cardBg);
      doc.rect(rxStart, qy, rightW, rowH, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...COLORS.textMuted);
      doc.text('Sin registros en este cuadrante', rxStart + 2, qy + 4.2);
      qy += rowH;
    } else {
      slice.forEach((p, idx) => {
        doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
        doc.setDrawColor(...COLORS.border);
        doc.rect(rxStart, qy, rightW, rowH, 'FD');
        let px = rxStart;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        qCols.forEach((c, ci) => {
          doc.setTextColor(...(ci === 0 ? COLORS.textLight : accentColor));
          doc.text(String(c.fmt(p)).slice(0, 28), px + (c.align === 'right' ? c.w - 2 : 2), qy + 4.3, { align: c.align || 'left' });
          px += c.w;
        });
        qy += rowH;
      });
    }
    return qy;
  };

  const nextRightY = drawQuadBlock(
    `ZONA ÓPTIMA (${cuadrantes.q1?.length || 0} casos)`,
    COLORS.emerald,
    cuadrantes.q1 || [],
    y
  );
  if (nextRightY + 46 <= CONTENT_BOTTOM) {
    drawQuadBlock(
      `ZONA CRÍTICA (${cuadrantes.q3?.length || 0} casos)`,
      COLORS.rose,
      cuadrantes.q3 || [],
      nextRightY + 5
    );
  }
}

export async function exportCorrelacionPdf({
  refs,
  meta,
  topInsights = [],
  stats = {},
  varXMeta = {},
  varYMeta = {},
  cuadrantes = {},
  metaConfig = {},
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capScatter, capMatrix] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.scatterRef?.current),
    captureElementPng(refs?.matrixRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  MULTIVARIATE PEARSON & DISPERSION ANALYTICS',
    titleLine1: 'CORRELACIÓN',
    titleLine2: '& DISPERSIÓN OPERATIVA',
    subtitle: 'Matriz de Pearson (ponderada/simple), regresión lineal sobre indicadores de calidad, riesgo, motivos, clima emocional y postura.',
    accent: ACCENT_PINK,
  });

  if (capKpis || capScatter || capMatrix) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'PANORAMA EJECUTIVO & VISUALIZACIÓN ACTIVA',
      `Resumen de KPIs y gráfico activo (${metaConfig.agrupacion || 'Por Ejecutivo'})`
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 36);
      y += usedH + 5;
    }
    const visualCap = capScatter || capMatrix;
    if (visualCap && y + 35 <= CONTENT_BOTTOM) {
      drawFittedImage(doc, visualCap, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capScatter && capMatrix) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'MATRIZ DE CORRELACIÓN DE PEARSON',
      'Mapa de calor de dependencias estadísticas entre dimensiones'
    );
    drawFittedImage(doc, capMatrix, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  drawCorrelacionSummaryPage(doc, wmRight, wmLeft, {
    topInsights,
    stats,
    varXMeta,
    varYMeta,
    cuadrantes,
    metaConfig,
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Correlación & Dispersión Operativa', stamp, {
      accent: ACCENT_PINK,
      footerText: 'Informe Ejecutivo Confidencial — Correlación TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Correlacion_${dateTag}.pdf`);
}

