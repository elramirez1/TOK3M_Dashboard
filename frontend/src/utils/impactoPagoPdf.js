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

function drawVectorTable(doc, startY, cols, rows, rowH = 6.8) {
  const hdrH = 7.5;
  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(MARGIN_X, startY, USABLE_W, hdrH, 'FD');

  let cx = MARGIN_X;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...COLORS.textMuted);
  cols.forEach((c) => {
    doc.text(String(c.label), cx + (c.align === 'right' ? c.w - 1.5 : 1.5), startY + 5.1, {
      align: c.align || 'left',
    });
    cx += c.w;
  });

  let ry = startY + hdrH;
  rows.forEach((r, idx) => {
    if (ry + rowH > CONTENT_BOTTOM) return;
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');

    let rx = MARGIN_X;
    cols.forEach((c) => {
      const txt = String(c.fmt(r) ?? '—');
      const colColor = typeof c.color === 'function' ? c.color(r) : c.color || COLORS.textLight;
      doc.setFont('helvetica', c.bold ? 'bold' : 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...colColor);
      const clipped = doc.splitTextToSize(txt, c.w - 3)[0] || '';
      doc.text(clipped, rx + (c.align === 'right' ? c.w - 1.5 : 1.5), ry + rowH - 2.1, {
        align: c.align || 'left',
      });
      rx += c.w;
    });
    ry += rowH;
  });
  return ry;
}

export async function exportImpactoPagoPdf({ data, filtros = {}, refs = {} }) {
  if (!data || data.sin_archivo) return;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoInfo = await loadLogoDataUrl();
  const wmRight = await createRotatedWatermark('/logo.jpg', 0.045, 22);
  const wmLeft = await createRotatedWatermark('/logo.jpg', 0.035, -18);

  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
  const kpis = data.kpis || {};
  const archivo = data.archivo || {};
  const ejCols = data.ejecutivo_cols || {
    qa1: { label: 'QA #1', lift_pts: 0 },
    qa2: { label: 'QA #2', lift_pts: 0 },
    emo1: { label: 'Emoción #1', lift_pts: 0 },
  };

  const periodoTxt = data.periodo
    ? `${data.periodo.inicio} al ${data.periodo.fin}`
    : `${filtros.fechaInicio || 'Último mes'} – ${filtros.fechaFin || ''}`;

  const metaItems = [
    ['Período Analizado', periodoTxt],
    ['Nómina de Pagos', `${archivo.nombre_archivo || 'CSV'} (${Number(archivo.total_ruts_archivo || 0).toLocaleString('es-CL')} RUTs)`],
    ['Cartera / Contacto', `${filtros.empresas?.length ? filtros.empresas.join(', ') : 'Todas'} · ${filtros.contactos?.length ? filtros.contactos.join(', ') : 'Todos'}`],
    ['Base Evaluada', `${Number(kpis.total_ruts || 0).toLocaleString('es-CL')} RUTs únicos (${Number(kpis.llamadas_consideradas || 0).toLocaleString('es-CL')} gestiones)`],
    ['Tasa de Pago Real', `${kpis.tasa_pago_pct ?? 0}% (${Number(kpis.ruts_pagaron || 0).toLocaleString('es-CL')} pagaron)`],
    ['Cumplimiento COPA', `${kpis.copa_cumplida_pct ?? 0}% (${kpis.copa_pagaron || 0}/${kpis.copa_ruts || 0} con COPA)`],
    ['Auditoría "Ya Pagó"', `${kpis.ya_pago_veracidad_pct ?? 0}% (${kpis.ya_pago_verificados || 0}/${kpis.ya_pago_ruts || 0} verificados)`],
    ['Nota QA (Pag vs No)', `${kpis.nota_pagadores ?? 0}% vs ${kpis.nota_no_pagadores ?? 0}% (${(kpis.delta_nota_pag || 0) >= 0 ? '+' : ''}${kpis.delta_nota_pag ?? 0} pts)`],
  ];

  // Página 1: Portada
  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, metaItems, stamp, {
    eyebrow: 'TOK3M SUITE  ·  CONVERSIÓN REAL & ANALÍTICA DE PAGOS',
    titleLine1: 'INFORME DE IMPACTO',
    titleLine2: 'DE VARIABLES EN EL PAGO',
    subtitle: 'Cruce por RUT único: impacto estadístico (Chi²) de Calidad QA, Emociones, Motivos, Riesgos, PPM, Duración, Text Mining y Ranking de Ejecutivos.',
    accent: COLORS.emerald,
  });

  // Página 2: Mapa Completo (captura)
  if (refs.mapaRef?.current) {
    const pngMapa = await captureElementPng(refs.mapaRef.current);
    if (pngMapa) {
      doc.addPage();
      drawDarkBackground(doc, wmRight, wmLeft);
      const y = drawCapturedSectionHeader(
        doc,
        CONTENT_TOP + 2,
        'MAPA COMPLETO DE VARIABLES (IMPACTO VS CERTEZA ESTADÍSTICA χ²)',
        `Evaluación sobre ${Number(kpis.total_ruts || 0).toLocaleString('es-CL')} RUTs únicos · Umbral real p < 0.05 (χ² ≥ 3.84)`
      );
      drawFittedImage(doc, pngMapa, MARGIN_X, y + 1, USABLE_W, CONTENT_BOTTOM - y - 2);
    }
  }

  // Página 3: Tabla Completa 16 Protocolos QA
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  let y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 2,
    '1. DETALLE POR PROTOCOLO DE CALIDAD QA (16 ÍTEMS)',
    'Comparativa directa: RUTs donde el protocolo SÍ se cumplió vs donde NO se cumplió, con significancia estadística (Chi²)'
  );
  drawVectorTable(
    doc,
    y + 1,
    [
      { label: 'PROTOCOLO QA', w: 58, bold: true, fmt: (r) => r.label },
      { label: 'FASE', w: 30, color: COLORS.textMuted, fmt: (r) => r.fase || '—' },
      { label: 'RUTS SÍ', w: 24, align: 'right', fmt: (r) => Number(r.n_si || 0).toLocaleString('es-CL') },
      { label: 'PAGOS SÍ', w: 24, align: 'right', color: COLORS.emerald, fmt: (r) => Number(r.pagos_si || 0).toLocaleString('es-CL') },
      { label: 'TASA SÍ', w: 22, align: 'right', bold: true, color: COLORS.emerald, fmt: (r) => `${r.tasa_si}%` },
      { label: 'RUTS NO', w: 24, align: 'right', color: COLORS.textMuted, fmt: (r) => Number(r.n_no || 0).toLocaleString('es-CL') },
      { label: 'PAGOS NO', w: 24, align: 'right', color: COLORS.textMuted, fmt: (r) => Number(r.pagos_no || 0).toLocaleString('es-CL') },
      { label: 'TASA NO', w: 22, align: 'right', color: COLORS.textMuted, fmt: (r) => `${r.tasa_no}%` },
      { label: 'DIF. (SÍ−NO)', w: 23, align: 'right', bold: true, color: (r) => (r.lift_pts >= 0 ? COLORS.emerald : COLORS.rose), fmt: (r) => `${r.lift_pts >= 0 ? '+' : ''}${r.lift_pts} pts` },
      { label: 'PESO REAL', w: 22, align: 'right', bold: true, color: (r) => (r.significativo ? COLORS.emerald : COLORS.textMuted), fmt: (r) => (r.significativo ? `Real (${r.p_value})` : 'Azar') },
    ],
    data.impacto_qa || [],
    7.4
  );

  // Página 4: Emociones, Motivos y Riesgos (Tablas compactas)
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 2,
    '2. EMOCIONES, MOTIVOS DE NO PAGO & RIESGOS VS PAGO',
    'Impacto en tasa de pago por señal emocional/postura, objeción declarada y alertas regulatorias'
  );
  const compCols = (lbl) => [
    { label: lbl, w: 68, bold: true, fmt: (r) => r.label },
    { label: 'RUTS SÍ', w: 24, align: 'right', fmt: (r) => Number(r.n_si || 0).toLocaleString('es-CL') },
    { label: 'PAGOS SÍ', w: 24, align: 'right', color: COLORS.emerald, fmt: (r) => Number(r.pagos_si || 0).toLocaleString('es-CL') },
    { label: 'TASA SÍ', w: 24, align: 'right', bold: true, color: COLORS.cyan, fmt: (r) => `${r.tasa_si}%` },
    { label: 'RUTS NO', w: 26, align: 'right', color: COLORS.textMuted, fmt: (r) => Number(r.n_no || 0).toLocaleString('es-CL') },
    { label: 'PAGOS NO', w: 26, align: 'right', color: COLORS.textMuted, fmt: (r) => Number(r.pagos_no || 0).toLocaleString('es-CL') },
    { label: 'TASA NO', w: 24, align: 'right', color: COLORS.textMuted, fmt: (r) => `${r.tasa_no}%` },
    { label: 'DIF.', w: 29, align: 'right', bold: true, color: (r) => (r.lift_pts >= 0 ? COLORS.emerald : COLORS.rose), fmt: (r) => `${r.lift_pts >= 0 ? '+' : ''}${r.lift_pts} pts` },
    { label: 'PESO', w: 28, align: 'right', bold: true, color: (r) => (r.significativo ? COLORS.emerald : COLORS.textMuted), fmt: (r) => (r.significativo ? `Real (${r.p_value})` : 'Azar') },
  ];
  y = drawVectorTable(doc, y + 1, compCols('SEÑAL EMOCIONAL / POSTURA'), data.impacto_emociones || [], 6.0);
  y = drawVectorTable(doc, y + 4, compCols('RIESGO & LEY 19.628'), data.impacto_riesgos || [], 6.0);

  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 2,
    '3. MOTIVOS DE NO PAGO & DETALLE OPERATIVO POR DURACIÓN',
    'Recuperabilidad por motivo declarado y eficiencia operativa (Minutos hablados por cada pago obtenido)'
  );
  y = drawVectorTable(doc, y + 1, compCols('MOTIVO DE NO PAGO'), data.impacto_motivos || [], 6.2);
  drawVectorTable(
    doc,
    y + 5,
    [
      { label: 'TRAMO DURACIÓN', w: 58, bold: true, fmt: (t) => t.banda },
      { label: 'RUTS (% VOL)', w: 42, align: 'right', fmt: (t) => `${Number(t.ruts || 0).toLocaleString('es-CL')} (${t.pct_volumen ?? 0}%)` },
      { label: 'PAGARON (% CAJA)', w: 42, align: 'right', bold: true, color: COLORS.emerald, fmt: (t) => `${Number(t.pagaron || 0).toLocaleString('es-CL')} (${t.pct_pagos ?? 0}%)` },
      { label: 'TASA PAGO', w: 28, align: 'right', bold: true, color: COLORS.teal, fmt: (t) => `${t.tasa_pago_pct}%` },
      { label: 'DUR. PROM', w: 26, align: 'right', fmt: (t) => `${t.val_prom ?? 0}s` },
      { label: 'MIN / PAGO', w: 27, align: 'right', bold: true, color: COLORS.amber, fmt: (t) => `${t.min_por_pago ?? 0}m` },
      { label: 'NOTA QA', w: 25, align: 'right', color: COLORS.cyan, fmt: (t) => `${t.nota_qa_pct ?? 0}%` },
      { label: 'COPA', w: 25, align: 'right', color: COLORS.indigo, fmt: (t) => `${t.copa_pct ?? 0}%` },
    ],
    data.tramos_duracion || [],
    6.6
  );

  // Página 6: Text Mining (captura si existe) + Gráfico Ejecutivos (captura si existe)
  if (refs.textMiningRef?.current) {
    const pngTm = await captureElementPng(refs.textMiningRef.current);
    if (pngTm) {
      doc.addPage();
      drawDarkBackground(doc, wmRight, wmLeft);
      const yTm = drawCapturedSectionHeader(
        doc,
        CONTENT_TOP + 2,
        '4. TEXT MINING VS PAGO (PALABRAS, BIGRAMAS Y EXTENSIÓN)',
        `Términos y extensión del diálogo asociados a mayor o menor pago respecto a la base (${kpis.tasa_pago_pct ?? 0}%)`
      );
      drawFittedImage(doc, pngTm, MARGIN_X, yTm + 1, USABLE_W, CONTENT_BOTTOM - yTm - 2);
    }
  }

  // Página 7: Ranking Ejecutivos (Tabla + Gráfico)
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 2,
    '5. RANKING DE EJECUTIVOS (CONVERSIÓN REAL VS QA & DRIVERS)',
    `Columnas dinámicas: ${ejCols.qa1?.label || 'QA #1'}, ${ejCols.qa2?.label || 'QA #2'} y ${ejCols.emo1?.label || 'Emoción'}`
  );
  drawVectorTable(
    doc,
    y + 1,
    [
      { label: 'EJECUTIVO', w: 68, bold: true, fmt: (e) => e.nombre },
      { label: 'RUTS', w: 18, align: 'right', fmt: (e) => e.ruts },
      { label: 'PAGOS', w: 18, align: 'right', color: COLORS.emerald, fmt: (e) => e.pagaron },
      { label: 'TASA PAGO', w: 22, align: 'right', bold: true, color: COLORS.emerald, fmt: (e) => `${e.tasa_pago_pct}%` },
      { label: 'NOTA QA', w: 20, align: 'right', color: COLORS.cyan, fmt: (e) => `${e.nota_qa_pct}%` },
      { label: String(ejCols.qa1?.label || 'QA #1').toUpperCase(), w: 28, align: 'right', color: COLORS.indigo, fmt: (e) => `${e.qa1_pct ?? 0}%` },
      { label: String(ejCols.qa2?.label || 'QA #2').toUpperCase(), w: 28, align: 'right', fmt: (e) => `${e.qa2_pct ?? 0}%` },
      { label: String(ejCols.emo1?.label || 'EMOCIÓN').toUpperCase(), w: 26, align: 'right', color: COLORS.pink, fmt: (e) => `${e.emo1_pct ?? 0}%` },
      { label: 'PAL.', w: 14, align: 'right', color: COLORS.teal, fmt: (e) => e.palabras_prom ?? 0 },
      { label: 'PPM', w: 14, align: 'right', color: COLORS.textMuted, fmt: (e) => e.ppm_prom ?? 0 },
      { label: 'COPA', w: 17, align: 'right', color: COLORS.indigo, fmt: (e) => (e.copa_ruts > 0 ? `${e.copa_cumplida_pct}%` : '—') },
    ],
    (data.por_ejecutivo || []).slice(0, 22),
    6.8
  );

  if (refs.ejChartRef?.current) {
    const pngEj = await captureElementPng(refs.ejChartRef.current);
    if (pngEj) {
      doc.addPage();
      drawDarkBackground(doc, wmRight, wmLeft);
      const yEj = drawCapturedSectionHeader(
        doc,
        CONTENT_TOP + 2,
        '6. COMPARATIVA VISUAL POR EJECUTIVO',
        `Tasa de Pago % (barras) vs Nota QA % y ${ejCols.qa1?.label || 'Driver #1'} % (líneas)`
      );
      drawFittedImage(doc, pngEj, MARGIN_X, yEj + 1, USABLE_W, CONTENT_BOTTOM - yEj - 2);
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, stamp, 'IMPACTO EN PAGO', periodoTxt);
  }

  const fileTag = String(periodoTxt).replace(/[^0-9A-Za-z_-]+/g, '_');
  doc.save(`TOK3M_Impacto_Pago_${fileTag}.pdf`);
}
