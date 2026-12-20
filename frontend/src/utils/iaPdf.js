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

function drawIaCoachingTablePage(doc, wmRight, wmLeft, llamadas = [], kpis = {}) {
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  const y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    'MUESTRA DE AUDITORÍAS SEMÁNTICAS & COACHING IA',
    `Auditadas: ${Number(kpis.total_auditadas || 0).toLocaleString('es-CL')} · Nota Promedio IA: ${kpis.calidad_promedio_ia || 0}% · Compromisos Firmes: ${kpis.tasa_compromisos_firmes || 0}%`
  );

  const cols = [
    { label: 'FECHA', w: 22, fmt: (l) => String(l.fecha_gestion || '') },
    { label: 'EJECUTIVO', w: 42, fmt: (l) => String(l.nombre_ejecutivo || 'N/A') },
    { label: 'CARTERA', w: 30, fmt: (l) => String(l.empresa || '') },
    { label: 'ACUERDO', w: 34, fmt: (l) => String(l.estado_acuerdo || 'SIN_ACUERDO').replace(/_/g, ' '), color: (l) => l.estado_acuerdo === 'COMPROMISO_FIRME' ? COLORS.emerald : COLORS.amber },
    { label: 'NOTA IA', w: 18, align: 'right', fmt: (l) => `${Number(l.nota_calidad_ia || 0).toFixed(0)}%`, color: (l) => Number(l.nota_calidad_ia || 0) >= 80 ? COLORS.emerald : Number(l.nota_calidad_ia || 0) >= 60 ? COLORS.amber : COLORS.rose },
    { label: 'RIESGO', w: 26, fmt: (l) => Number(l.infraccion_ley) === 1 ? 'LEY / CRITICO' : (l.tipo_riesgo && l.tipo_riesgo !== 'Ninguno' ? l.tipo_riesgo : 'Sin Alerta'), color: (l) => Number(l.infraccion_ley) === 1 ? COLORS.rose : COLORS.textMuted },
    { label: 'RESUMEN / HALLAZGO COACHING', w: 101, fmt: (l) => String(l.recomendacion_coaching || l.resumen_ejecutivo || '—') },
  ];

  const hdrH = 8;
  const rowH = 7.4;

  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(MARGIN_X, y + 1, USABLE_W, hdrH, 'FD');

  let cx = MARGIN_X;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.setTextColor(...COLORS.textMuted);
  cols.forEach((c) => {
    doc.text(c.label, cx + (c.align === 'right' ? c.w - 1.5 : 1.5), y + 5.8, { align: c.align || 'left' });
    cx += c.w;
  });

  let ry = y + 1 + hdrH;
  const sample = llamadas.slice(0, 18);
  if (sample.length === 0) {
    doc.setFillColor(...COLORS.cardBg);
    doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.textMuted);
    doc.text('Sin auditorías registradas para los filtros seleccionados.', MARGIN_X + 3, ry + 5);
    return;
  }

  sample.forEach((l, idx) => {
    if (ry + rowH > CONTENT_BOTTOM) return;
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');

    let rx = MARGIN_X;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    cols.forEach((c, ci) => {
      doc.setTextColor(...(c.color ? c.color(l) : COLORS.textLight));
      const maxChars = ci === cols.length - 1 ? 66 : 22;
      doc.text(String(c.fmt(l)).slice(0, maxChars), rx + (c.align === 'right' ? c.w - 1.5 : 1.5), ry + 4.8, { align: c.align || 'left' });
      rx += c.w;
    });
    ry += rowH;
  });
}

export async function exportIaPdf({ refs, meta, llamadas = [], kpis = {}, pauta7 = [] }) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capPauta, capCharts] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.pautaRef?.current),
    captureElementPng(refs?.chartsRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  SEMANTIC LLM QUALITY & ALERT CENTER',
    titleLine1: 'AUDITORÍA IA',
    titleLine2: 'ALERTAS & PAUTA 7 ÍTEMS',
    subtitle: 'Centro de alertas legales SERNAC, evaluación objetiva de la pauta de 7 ítems y hallazgos críticos prioritarios por ejecutivo.',
    accent: COLORS.purple,
  });

  if (capKpis || capPauta || capCharts) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'PANORAMA DE ALERTAS & RESUMEN PAUTA 7 ÍTEMS',
      `Evaluadas: ${Number(kpis.llamadas_evaluadas || 0).toLocaleString('es-CL')} · Con hallazgo: ${Number(kpis.llamadas_con_alerta || 0).toLocaleString('es-CL')} (${kpis.tasa_hallazgos || 0}%)`
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    const visual = capPauta || capCharts;
    if (visual && y + 35 <= CONTENT_BOTTOM) {
      drawFittedImage(doc, visual, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  // Si pauta7 existe y no se capturó imagen, o para respaldo exacto, agregamos tabla vector de pauta si hay datos
  if (pauta7.length > 0 && !capPauta) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let py = drawCapturedSectionHeader(doc, CONTENT_TOP + 3, 'CUMPLIMIENTO PAUTA OBJETIVA DE 7 ÍTEMS (IA)', 'Porcentaje de cumplimiento y fallo sobre llamadas evaluadas');
    py += 3;
    pauta7.forEach((it, idx) => {
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, py, USABLE_W, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.textLight);
      doc.text(it.label, MARGIN_X + 3, py + 5.3);
      doc.setTextColor(...(it.fallo_pct >= 40 ? COLORS.rose : it.fallo_pct >= 20 ? COLORS.amber : COLORS.emerald));
      doc.text(`${it.cumplimiento_pct}% cumple (${it.fallo_pct}% falla · ${it.fallos} casos)`, MARGIN_X + USABLE_W - 3, py + 5.3, { align: 'right' });
      py += 8;
    });
  }

  drawIaCoachingTablePage(doc, wmRight, wmLeft, llamadas, kpis);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Auditoría Semántica IA & Coaching', stamp, {
      accent: COLORS.purple,
      footerText: 'Informe Ejecutivo Confidencial — Auditoría IA TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_AuditoriaIA_${dateTag}.pdf`);
}

