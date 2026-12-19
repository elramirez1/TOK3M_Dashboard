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

function drawRankingTablePages(doc, wmRight, wmLeft, rankingRows, columns, rankByExec) {
  if (!rankingRows || rankingRows.length === 0) return;

  const fixedRankW = 11;
  const fixedExecW = 46;
  const fixedGestW = 14;
  const fixedNotaW = 14;
  const colsToShow = columns.slice(0, 16);
  const varAreaW = USABLE_W - fixedRankW - fixedExecW - fixedGestW - fixedNotaW;
  const varW = colsToShow.length > 0 ? varAreaW / colsToShow.length : 14;

  const rowH = 6.4;
  const headerH = 9;
  const rowsPerPage = Math.floor((USABLE_H - 12 - headerH) / rowH);

  for (let start = 0; start < rankingRows.length; start += rowsPerPage) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `RANKING & COACHING DE EJECUTIVOS (${start + 1}–${Math.min(start + rowsPerPage, rankingRows.length)} de ${rankingRows.length})`,
      'Cumplimiento por variable/fase según reglas activas (verde >=70% · ámbar 50-69% · rojo <50%)'
    );

    doc.setFillColor(...COLORS.bgTopbar);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, USABLE_W, headerH, 'FD');

    let cx = MARGIN_X;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.textMuted);
    doc.text('#', cx + fixedRankW / 2, y + 5.6, { align: 'center' });
    cx += fixedRankW;
    doc.text('EJECUTIVO', cx + 2, y + 5.6);
    cx += fixedExecW;
    doc.text('GEST.', cx + fixedGestW / 2, y + 5.6, { align: 'center' });
    cx += fixedGestW;
    doc.text('NOTA', cx + fixedNotaW / 2, y + 5.6, { align: 'center' });
    cx += fixedNotaW;

    for (const c of colsToShow) {
      doc.setFontSize(5.5);
      doc.setTextColor(...COLORS.cyan);
      doc.text(String(c.phaseShort || '').slice(0, 9), cx + varW / 2, y + 3.4, { align: 'center' });
      doc.setFontSize(6);
      doc.setTextColor(...COLORS.textLight);
      doc.text(String(c.label || '').slice(0, 9), cx + varW / 2, y + 7.2, { align: 'center' });
      cx += varW;
    }
    y += headerH;

    const slice = rankingRows.slice(start, start + rowsPerPage);
    slice.forEach((exec, idx) => {
      const bg = idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt;
      doc.setFillColor(...bg);
      doc.setDrawColor(...COLORS.border);
      doc.rect(MARGIN_X, y, USABLE_W, rowH, 'FD');

      let rx = MARGIN_X;
      const trueRank = rankByExec.get(exec.nombre_ejecutivo) || start + idx + 1;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...(trueRank <= 3 ? COLORS.amber : COLORS.textMuted));
      doc.text(`${trueRank}°`, rx + fixedRankW / 2, y + 4.3, { align: 'center' });
      rx += fixedRankW;

      doc.setTextColor(...COLORS.textLight);
      doc.setFontSize(6.2);
      const execName = doc.splitTextToSize(String(exec.nombre_ejecutivo || ''), fixedExecW - 3)[0];
      doc.text(execName, rx + 1.5, y + 4.3);
      rx += fixedExecW;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.textMuted);
      doc.text(Number(exec.total_gestiones || 0).toLocaleString('es-CL'), rx + fixedGestW / 2, y + 4.3, { align: 'center' });
      rx += fixedGestW;

      const finalScore = Number(exec.FINAL || 0);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...(finalScore >= 70 ? COLORS.emerald : finalScore >= 50 ? COLORS.amber : COLORS.rose));
      doc.text(`${finalScore}%`, rx + fixedNotaW / 2, y + 4.3, { align: 'center' });
      rx += fixedNotaW;

      for (const c of colsToShow) {
        const val = c.getVal(exec);
        if (val === null || val === undefined) {
          doc.setTextColor(...COLORS.textMuted);
          doc.text('—', rx + varW / 2, y + 4.3, { align: 'center' });
        } else {
          doc.setTextColor(...(val >= 70 ? COLORS.emerald : val >= 50 ? COLORS.amber : COLORS.rose));
          doc.text(`${Number(val).toFixed(0)}%`, rx + varW / 2, y + 4.3, { align: 'center' });
        }
        rx += varW;
      }

      y += rowH;
    });
  }
}

export async function exportCalidadPdf({
  refs,
  meta,
  rankingRows = [],
  rankingColumns = [],
  rankByExec = new Map(),
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capMatriz, capCards, capEvolucion] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.matrizRef?.current),
    captureElementPng(refs?.cardsRef?.current),
    captureElementPng(refs?.evolucionRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp);

  if (capKpis || capMatriz) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN EJECUTIVO & MATRIZ DE ADHERENCIA A PAUTA QA',
      'Cumplimiento ponderado por fase y variables aplicables al filtro activo'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    if (capMatriz) {
      drawFittedImage(doc, capMatriz, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capCards) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'DESGLOSE INDIVIDUAL Y EVOLUCIÓN DIARIA POR PROTOCOLO',
      'Tarjetas ordenadas secuencialmente por Fase 1 a Fase 4 (las variables no aplicables figuran desactivadas como N/A)'
    );
    drawFittedImage(doc, capCards, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  if (capEvolucion) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'EVOLUCIÓN HISTÓRICA PROMEDIO FINAL',
      'Comportamiento diario en escala real con sombreado rojo en jornadas críticas (<50%) y umbrales 50% / 70% / 80%'
    );
    drawFittedImage(doc, capEvolucion, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  drawRankingTablePages(doc, wmRight, wmLeft, rankingRows, rankingColumns, rankByExec);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Control de Calidad & Speech Analytics', stamp, {
      accent: COLORS.cyan,
      footerText: 'Informe Ejecutivo Confidencial — Auditoría de Calidad y Protocolo QA TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Calidad_QA_${dateTag}.pdf`);
}
