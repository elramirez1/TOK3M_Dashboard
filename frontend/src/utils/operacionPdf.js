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

function drawOperacionTablePage(doc, wmRight, wmLeft, months = []) {
  const perPage = 20;
  const rows = months.slice(0, 40);
  if (rows.length === 0) return;

  const chunks = [];
  for (let i = 0; i < rows.length; i += perPage) {
    chunks.push(rows.slice(i, i + perPage));
  }

  const cols = [
    { label: 'PERIODO', w: 34, fmt: (m) => `${m.periodo} ${m.anio}` },
    { label: 'GESTIONES', w: 28, align: 'right', fmt: (m) => Number(m.total_gestiones || 0).toLocaleString('es-CL') },
    { label: 'CONTACTO EF.', w: 28, align: 'right', fmt: (m) => Number(m.contacto_efectivo || 0).toLocaleString('es-CL'), color: () => COLORS.emerald },
    { label: 'CONTACT.%', w: 24, align: 'right', fmt: (m) => `${Number(m.tasa_contactabilidad || 0).toFixed(1)}%` },
    { label: 'GRAB. PBX', w: 27, align: 'right', fmt: (m) => Number(m.total_grabaciones || 0).toLocaleString('es-CL') },
    { label: 'TRANSCRITAS', w: 27, align: 'right', fmt: (m) => Number(m.total_transcripciones || 0).toLocaleString('es-CL'), color: () => COLORS.cyan },
    { label: 'COB. WHISP', w: 23, align: 'right', fmt: (m) => `${Number(m.tasa_cobertura_transcripcion || 0).toFixed(1)}%` },
    { label: 'AUDIO HRS', w: 22, align: 'right', fmt: (m) => `${Number(m.duracion_audio_horas || 0).toFixed(1)}h` },
    { label: 'RTF GPU', w: 20, align: 'right', fmt: (m) => m.factor_aceleracion > 0 ? `${m.factor_aceleracion}x` : '--', color: () => COLORS.amber },
    { label: 'AUDIT. QA', w: 22, align: 'right', fmt: (m) => Number(m.total_auditadas || 0).toLocaleString('es-CL') },
    { label: 'CALIDAD', w: 18, align: 'right', fmt: (m) => m.calidad_promedio > 0 ? `${Number(m.calidad_promedio).toFixed(1)}%` : '--', color: () => COLORS.purple },
  ];

  const hdrH = 8;
  const rowH = 6.8;

  chunks.forEach((chunk, pIdx) => {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `MATRIZ OPERATIVA MENSUAL${pIdx > 0 ? ` (Pág. ${pIdx + 1})` : ''}`,
      'Embudo CRM -> PBX -> Whisper GPU -> Auditoría QA con tasas de conversión y eficiencia RTF'
    );

    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.rect(MARGIN_X, y + 1, USABLE_W, hdrH, 'FD');

    let cx = MARGIN_X;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...COLORS.textMuted);
    cols.forEach((c) => {
      doc.text(c.label, cx + (c.align === 'right' ? c.w - 1.5 : 1.5), y + 5.8, { align: c.align || 'left' });
      cx += c.w;
    });

    let ry = y + 1 + hdrH;
    chunk.forEach((m, idx) => {
      if (ry + rowH > CONTENT_BOTTOM) return;
      doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, ry, USABLE_W, rowH, 'FD');

      let rx = MARGIN_X;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.1);
      cols.forEach((c) => {
        doc.setTextColor(...(c.color ? c.color(m) : COLORS.textLight));
        doc.text(String(c.fmt(m)).slice(0, 18), rx + (c.align === 'right' ? c.w - 1.5 : 1.5), ry + 4.4, { align: c.align || 'left' });
        rx += c.w;
      });
      ry += rowH;
    });
  });
}

export async function exportOperacionPdf({ refs, meta, months = [] }) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capCharts] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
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
    eyebrow: 'TOK3M SUITE  ·  END-TO-END CONVERSION & GPU TELEMETRY',
    titleLine1: 'OPERACIÓN',
    titleLine2: '& RATIOS DE EMBUDO',
    subtitle: 'Embudo operativo consolidado desde marcaciones CRM y grabaciones PBX hasta transcripción Whisper GPU y auditoría QA.',
    accent: COLORS.blue,
  });

  if (capKpis || capCharts) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'EMBUDO END-TO-END & EFICIENCIA GPU (RTF)',
      'Conversión de contactos, cobertura de audios y desempeño de procesamiento'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 44);
      y += usedH + 5;
    }
    if (capCharts && y + 35 <= CONTENT_BOTTOM) {
      drawFittedImage(doc, capCharts, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  drawOperacionTablePage(doc, wmRight, wmLeft, months);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Operación & Ratios End-to-End', stamp, {
      accent: COLORS.blue,
      footerText: 'Informe Ejecutivo Confidencial — Operación TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Operacion_${dateTag}.pdf`);
}

