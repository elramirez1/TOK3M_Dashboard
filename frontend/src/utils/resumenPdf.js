import { jsPDF } from 'jspdf';
import {
  MARGIN_X,
  USABLE_W,
  CONTENT_TOP,
  CONTENT_BOTTOM,
  USABLE_H,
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

function drawResumenRankingPages(doc, wmRight, wmLeft, rankingRows, rankByExec) {
  if (!rankingRows || rankingRows.length === 0) return;

  const fixedRankW = 11;
  const fixedExecW = 58;
  const cols = [
    { key: 'cantidad', label: 'GEST.', sub: 'Volumen', w: 18, fmt: (r) => Number(r.cantidad || 0).toLocaleString('es-CL') },
    { key: 'cp_pct', label: '% CP', sub: 'Comprom.', w: 20, fmt: (r) => `${Number(r.cp_pct || 0).toFixed(1)}%` },
    { key: 'calidad_pct', label: 'CALIDAD', sub: 'Pauta QA', w: 22, fmt: (r) => `${Number(r.calidad_pct || 0).toFixed(1)}%` },
    { key: 'copa_pct', label: 'COPA', sub: 'Acuerdo', w: 20, fmt: (r) => `${Number(r.copa_pct || 0).toFixed(1)}%` },
    { key: 'riesgo_pct', label: 'RIESGO', sub: 'Alerta', w: 20, fmt: (r) => `${Number(r.riesgo_pct || 0).toFixed(2)}%` },
    { key: 'motivo_pct', label: 'MOTIVOS', sub: 'Objeción', w: 22, fmt: (r) => `${Number(r.motivo_pct || 0).toFixed(1)}%` },
    { key: 'ppm_avg', label: 'PPM', sub: 'Ritmo', w: 20, fmt: (r) => `${Number(r.ppm_avg || 0).toFixed(1)}` }
  ];
  const scaleFactor = (USABLE_W - fixedRankW - fixedExecW) / cols.reduce((a, c) => a + c.w, 0);

  const rowH = 6.6;
  const headerH = 9.2;
  const rowsPerPage = Math.floor((USABLE_H - 12 - headerH) / rowH);

  for (let start = 0; start < rankingRows.length; start += rowsPerPage) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `RANKING INTEGRAL DE EJECUTIVOS (${start + 1}–${Math.min(start + rowsPerPage, rankingRows.length)} de ${rankingRows.length})`,
      'Consolidado de producción, cumplimiento de pauta QA, tasa COPA, riesgo legal y ritmo en PPM'
    );

    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, USABLE_W, headerH, 'FD');

    let cx = MARGIN_X;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.textMuted);
    doc.text('#', cx + fixedRankW / 2, y + 5.7, { align: 'center' });
    cx += fixedRankW;
    doc.text('EJECUTIVO', cx + 2, y + 5.7);
    cx += fixedExecW;

    for (const c of cols) {
      const cw = c.w * scaleFactor;
      doc.setFontSize(5.4);
      doc.setTextColor(...COLORS.cyan);
      doc.text(c.sub, cx + cw / 2, y + 3.4, { align: 'center' });
      doc.setFontSize(6.1);
      doc.setTextColor(...COLORS.textLight);
      doc.text(c.label, cx + cw / 2, y + 7.2, { align: 'center' });
      cx += cw;
    }
    y += headerH;

    const slice = rankingRows.slice(start, start + rowsPerPage);
    slice.forEach((exec, idx) => {
      const bg = idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt;
      doc.setFillColor(...bg);
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, y, USABLE_W, rowH, 'FD');

      let rx = MARGIN_X;
      const trueRank = rankByExec.get(exec.nombre) || start + idx + 1;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...(trueRank <= 3 ? COLORS.cyan : COLORS.textMuted));
      doc.text(`${trueRank}°`, rx + fixedRankW / 2, y + 4.4, { align: 'center' });
      rx += fixedRankW;

      doc.setTextColor(...COLORS.textLight);
      doc.setFontSize(6.4);
      const execName = doc.splitTextToSize(String(exec.nombre || ''), fixedExecW - 3)[0];
      doc.text(execName, rx + 1.5, y + 4.4);
      rx += fixedExecW;

      for (const c of cols) {
        const cw = c.w * scaleFactor;
        doc.setFont('helvetica', c.key === 'calidad_pct' || c.key === 'copa_pct' ? 'bold' : 'normal');
        if (c.key === 'calidad_pct') {
          const v = Number(exec.calidad_pct || 0);
          doc.setTextColor(...(v >= 60 ? COLORS.emerald : v >= 45 ? COLORS.cyan : COLORS.amber));
        } else if (c.key === 'riesgo_pct') {
          const v = Number(exec.riesgo_pct || 0);
          doc.setTextColor(...(v >= 10 ? COLORS.rose : v >= 4 ? COLORS.amber : COLORS.textMuted));
        } else if (c.key === 'copa_pct') {
          const v = Number(exec.copa_pct || 0);
          doc.setTextColor(...(v >= 45 ? COLORS.emerald : COLORS.textLight));
        } else {
          doc.setTextColor(...COLORS.textLight);
        }
        doc.text(c.fmt(exec), rx + cw / 2, y + 4.4, { align: 'center' });
        rx += cw;
      }

      y += rowH;
    });
  }
}

export async function exportResumenPdf({
  refs,
  meta,
  rankingRows = [],
  rankByExec = new Map(),
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capCalendario, capTendencia] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.calendarioRef?.current),
    captureElementPng(refs?.tendenciaRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  EXECUTIVE COMMAND CENTER & INTEGRATED BI',
    titleLine1: 'RESUMEN EJECUTIVO',
    titleLine2: '& CALENDARIO OPERATIVO',
    subtitle: 'Tablero consolidado de volumen, calidad protocolar, compromisos COPA, riesgo legal, motivos y ritmo vocal.',
    accent: COLORS.cyan,
  });

  if (capKpis || capCalendario) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'INDICADORES GLOBALES & MAPA ANUAL DE ACTIVIDAD',
      'Balance operativo integral y densidad diaria histórica de gestiones auditadas'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 42);
      y += usedH + 5;
    }
    if (capCalendario) {
      drawFittedImage(doc, capCalendario, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capTendencia) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'TENDENCIA MULTIDIMENSIONAL & DISTRIBUCIÓN DE CONTACTO',
      'Evolución diaria comparativa junto a tipología de contactabilidad y efectividad por canal'
    );
    drawFittedImage(doc, capTendencia, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  drawResumenRankingPages(doc, wmRight, wmLeft, rankingRows, rankByExec);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Resumen Ejecutivo & Calendario Operativo', stamp, {
      accent: COLORS.cyan,
      footerText: 'Informe Ejecutivo Confidencial — Resumen Ejecutivo TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Resumen_Ejecutivo_${dateTag}.pdf`);
}

