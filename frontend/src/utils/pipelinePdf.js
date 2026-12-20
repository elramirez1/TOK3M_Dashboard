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

function drawPipelineLogsPage(doc, wmRight, wmLeft, { status = {}, eficiencia = {}, etapaActiva = {}, etapas = [] }) {
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  let y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    'TELEMETRÍA DE ETAPAS & BITÁCORA DEL MOTOR CORE',
    `Estado: ${status.isRunning ? 'EN EJECUCIÓN' : 'EN REPOSO'} · Etapa: ${etapaActiva?.name || status.currentStage || 'Inactivo'} · Eficiencia GPU: ${eficiencia?.factor_aceleracion || '--'}`
  );

  // Etapas resumen
  const hdrH = 7.5;
  const rowH = 6.5;
  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(MARGIN_X, y + 1, USABLE_W, hdrH, 'FD');

  const cols = [
    { label: 'ETAPA', w: 80, fmt: (e) => e.label },
    { label: 'DESCRIPCIÓN TÉCNICA', w: 153, fmt: (e) => e.desc },
    { label: 'ESTADO', w: 40, align: 'right', fmt: (e) => e.estadoText || 'Listo', color: () => COLORS.cyan },
  ];

  let cx = MARGIN_X;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(...COLORS.textMuted);
  cols.forEach((c) => {
    doc.text(c.label, cx + (c.align === 'right' ? c.w - 2 : 2), y + 5.5, { align: c.align || 'left' });
    cx += c.w;
  });

  let ry = y + 1 + hdrH;
  etapas.forEach((et, idx) => {
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');
    let rx = MARGIN_X;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    cols.forEach((c) => {
      doc.setTextColor(...(c.color ? c.color(et) : COLORS.textLight));
      doc.text(String(c.fmt(et)).slice(0, 90), rx + (c.align === 'right' ? c.w - 2 : 2), ry + 4.3, { align: c.align || 'left' });
      rx += c.w;
    });
    ry += rowH;
  });

  // Últimos 14 logs
  const logs = (status.logs || []).slice(-14);
  if (logs.length > 0 && ry + 30 < CONTENT_BOTTOM) {
    ry += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.emerald);
    doc.text('ÚLTIMAS TRAZAS DE EJECUCIÓN (PIPELINE CORE)', MARGIN_X, ry);
    ry += 3;

    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    const boxH = Math.min(CONTENT_BOTTOM - ry, logs.length * 4.8 + 4);
    doc.rect(MARGIN_X, ry, USABLE_W, boxH, 'FD');

    doc.setFont('courier', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(...COLORS.textLight);
    let ly = ry + 4.5;
    logs.forEach((line) => {
      if (ly > CONTENT_BOTTOM - 2) return;
      doc.text(String(line).slice(0, 145), MARGIN_X + 2.5, ly);
      ly += 4.5;
    });
  }
}

export async function exportPipelinePdf({ refs, meta, status = {}, eficiencia = {}, etapaActiva = {}, etapas = [] }) {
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
    eyebrow: 'TOK3M SUITE  ·  PIPELINE CORE GPU & ETL TELEMETRY',
    titleLine1: 'PIPELINE CORE',
    titleLine2: 'TELEMETRÍA & EJECUCIÓN',
    subtitle: 'Estado del orquestador multi-etapa: SQL Server, descarga SFTP multi-hilo, Whisper Turbo CUDA y auditoría semántica.',
    accent: COLORS.emerald,
  });

  if (capKpis) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'MÉTRICAS DE RENDIMIENTO & VELOCIDAD GPU',
      'Tiempos de proceso, aceleración histórica RTF y volumen acumulado en SQLite WAL'
    );
    drawFittedImage(doc, capKpis, MARGIN_X, y + 4, USABLE_W, CONTENT_BOTTOM - y - 10);
  }

  drawPipelineLogsPage(doc, wmRight, wmLeft, { status, eficiencia, etapaActiva, etapas });

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Pipeline Core — Telemetría', stamp, {
      accent: COLORS.emerald,
      footerText: 'Informe Ejecutivo Confidencial — Pipeline Core TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Pipeline_${dateTag}.pdf`);
}

