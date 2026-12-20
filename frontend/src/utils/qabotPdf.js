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

function drawQaBotTablesPage(doc, wmRight, wmLeft, { flujos = [], llamadas = [], analisisFallas = null }) {
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  let y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    'DESEMPEÑO POR FLUJO BOT & MUESTRA DE DISCREPANCIAS',
    'Comparativa de precisión por bot (FastAGI/Whisper vs Streaming/Agéntico) y casos auditados'
  );

  // Tabla 1: Flujos
  const hdrH = 7.5;
  const rowH = 6.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.emerald);
  doc.text('RESUMEN POR FLUJO DE BOT', MARGIN_X, y + 1);
  y += 3;

  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(MARGIN_X, y, USABLE_W, hdrH, 'FD');

  const flowCols = [
    { label: 'FLUJO / BOT', w: 95, fmt: (f) => f.flujo },
    { label: 'TOTAL AUDITADAS', w: 45, align: 'right', fmt: (f) => Number(f.total || 0).toLocaleString('es-CL') },
    { label: 'DISCREPANCIAS', w: 45, align: 'right', fmt: (f) => Number(f.discrepancias || 0).toLocaleString('es-CL'), color: () => COLORS.rose },
    { label: 'TASA FALLO %', w: 44, align: 'right', fmt: (f) => `${f.tasa_fallo_pct || 0}%`, color: (f) => Number(f.tasa_fallo_pct || 0) >= 5 ? COLORS.rose : COLORS.emerald },
    { label: 'PRECISIÓN %', w: 44, align: 'right', fmt: (f) => `${(100 - Number(f.tasa_fallo_pct || 0)).toFixed(1)}%`, color: () => COLORS.emerald },
  ];

  let cx = MARGIN_X;
  doc.setFontSize(6);
  doc.setTextColor(...COLORS.textMuted);
  flowCols.forEach((c) => {
    doc.text(c.label, cx + (c.align === 'right' ? c.w - 2 : 2), y + 4.8, { align: c.align || 'left' });
    cx += c.w;
  });

  let ry = y + hdrH;
  flujos.slice(0, 6).forEach((f, idx) => {
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
    let rx = MARGIN_X;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    flowCols.forEach((c) => {
      doc.setTextColor(...(c.color ? c.color(f) : COLORS.textLight));
      doc.text(String(c.fmt(f)).slice(0, 42), rx + (c.align === 'right' ? c.w - 2 : 2), ry + 4.4, { align: c.align || 'left' });
      rx += c.w;
    });
    ry += rowH;
  });

  // Top Fallas o Muestra de Llamadas
  const topFallas = analisisFallas?.por_detalle || [];
  if (topFallas.length > 0 && ry + 28 < CONTENT_BOTTOM) {
    ry += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.amber);
    doc.text('PRINCIPALES MOTIVOS DE DISCREPANCIA / TIPIFICACIÓN BOT', MARGIN_X, ry);
    ry += 3;

    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, hdrH, 'FD');
    const fCols = [
      { label: 'DETALLE AUDITADO / BOT', w: 120, fmt: (d) => d.detalle || d.nombre || 'N/A' },
      { label: 'TOTAL CASOS', w: 50, align: 'right', fmt: (d) => Number(d.total || d.cantidad || 0).toLocaleString('es-CL') },
      { label: 'DISCREPANCIAS', w: 50, align: 'right', fmt: (d) => Number(d.discrepancias || 0).toLocaleString('es-CL'), color: () => COLORS.rose },
      { label: '% ERROR', w: 53, align: 'right', fmt: (d) => `${Number(d.tasa_fallo || d.pct || 0).toFixed(1)}%`, color: () => COLORS.amber },
    ];
    cx = MARGIN_X;
    doc.setFontSize(6);
    doc.setTextColor(...COLORS.textMuted);
    fCols.forEach((c) => {
      doc.text(c.label, cx + (c.align === 'right' ? c.w - 2 : 2), ry + 4.8, { align: c.align || 'left' });
      cx += c.w;
    });
    ry += hdrH;
    topFallas.slice(0, 10).forEach((d, idx) => {
      if (ry + rowH > CONTENT_BOTTOM) return;
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
      let rx = MARGIN_X;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.1);
      fCols.forEach((c) => {
        doc.setTextColor(...(c.color ? c.color(d) : COLORS.textLight));
        doc.text(String(c.fmt(d)).slice(0, 52), rx + (c.align === 'right' ? c.w - 2 : 2), ry + 4.4, { align: c.align || 'left' });
        rx += c.w;
      });
      ry += rowH;
    });
  } else if (llamadas.length > 0 && ry + 28 < CONTENT_BOTTOM) {
    ry += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.cyan);
    doc.text('MUESTRA DE LLAMADAS AUDITADAS', MARGIN_X, ry);
    ry += 3;
    const lCols = [
      { label: 'FECHA', w: 26, fmt: (l) => l.fecha_gestion || '' },
      { label: 'FLUJO', w: 36, fmt: (l) => l.flujo || '' },
      { label: 'BOT TIPIFICÓ', w: 58, fmt: (l) => l.detalle_bot || '' },
      { label: 'WHISPER AUDITÓ', w: 58, fmt: (l) => l.detalle_auditado || '' },
      { label: 'ESTADO', w: 30, fmt: (l) => l.es_discrepancia ? 'DISCREPANCIA' : 'OK', color: (l) => l.es_discrepancia ? COLORS.rose : COLORS.emerald },
      { label: 'OBSERVACIÓN', w: 65, fmt: (l) => l.observacion_cualitativa || l.tipo_discrepancia || '—' },
    ];
    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, hdrH, 'FD');
    cx = MARGIN_X;
    doc.setFontSize(6);
    doc.setTextColor(...COLORS.textMuted);
    lCols.forEach((c) => { doc.text(c.label, cx + 1.5, ry + 4.8); cx += c.w; });
    ry += hdrH;
    llamadas.slice(0, 10).forEach((l, idx) => {
      if (ry + rowH > CONTENT_BOTTOM) return;
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
      let rx = MARGIN_X;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      lCols.forEach((c) => {
        doc.setTextColor(...(c.color ? c.color(l) : COLORS.textLight));
        doc.text(String(c.fmt(l)).slice(0, 32), rx + 1.5, ry + 4.4);
        rx += c.w;
      });
      ry += rowH;
    });
  }
}

export async function exportQaBotPdf({ refs, meta, flujos = [], llamadas = [], analisisFallas = null }) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  VOIP BOT QUALITY & COMPLIANCE GUARDIAN',
    titleLine1: 'QA BOT',
    titleLine2: 'GUARDIAN AUDITORÍA',
    subtitle: 'Auditoría automatizada de bots Asterisk FastAGI y Streaming contra transcripción Whisper GPU: precisión, leyes Q y discrepancias.',
    accent: COLORS.emerald,
  });

  if (capKpis) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'INDICADORES CLAVE DE PRECISIÓN & COBERTURA BOT',
      'Audios emparejados, precisión en llamadas habladas y volumen de discrepancias'
    );
    drawFittedImage(doc, capKpis, MARGIN_X, y + 4, USABLE_W, CONTENT_BOTTOM - y - 10);
  }

  drawQaBotTablesPage(doc, wmRight, wmLeft, { flujos, llamadas, analisisFallas });

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'QA Bot Guardian — Auditoría VoIP', stamp, {
      accent: COLORS.emerald,
      footerText: 'Informe Ejecutivo Confidencial — QA Bot Guardian TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_QABot_${dateTag}.pdf`);
}

