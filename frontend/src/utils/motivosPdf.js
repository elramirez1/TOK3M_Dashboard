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

function drawMotivosRankingPages(doc, wmRight, wmLeft, rankingRows, columns, rankByExec) {
  if (!rankingRows || rankingRows.length === 0) return;

  const fixedRankW = 12;
  const fixedExecW = 52;
  const fixedGestW = 16;
  const fixedTasaW = 18;
  const colsToShow = columns.slice(0, 11);
  const varAreaW = USABLE_W - fixedRankW - fixedExecW - fixedGestW - fixedTasaW;
  const varW = colsToShow.length > 0 ? varAreaW / colsToShow.length : 18;

  const rowH = 6.5;
  const headerH = 9.2;
  const rowsPerPage = Math.floor((USABLE_H - 12 - headerH) / rowH);

  for (let start = 0; start < rankingRows.length; start += rowsPerPage) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `RANKING DE CAPTURA DE OBJECIONES POR EJECUTIVO (${start + 1}–${Math.min(start + rowsPerPage, rankingRows.length)} de ${rankingRows.length})`,
      'Tasa de detección de motivos declarados por el deudor durante la gestión'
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
    doc.text('GEST.', cx + fixedGestW / 2, y + 5.7, { align: 'center' });
    cx += fixedGestW;
    doc.text('MOTIVOS %', cx + fixedTasaW / 2, y + 5.7, { align: 'center' });
    cx += fixedTasaW;

    for (const c of colsToShow) {
      doc.setFontSize(5.4);
      doc.setTextColor(...COLORS.amber);
      doc.text(String(c.clusterShort || '').slice(0, 10), cx + varW / 2, y + 3.4, { align: 'center' });
      doc.setFontSize(6);
      doc.setTextColor(...COLORS.textLight);
      doc.text(String(c.label || '').slice(0, 11), cx + varW / 2, y + 7.2, { align: 'center' });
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
      doc.text(`${trueRank}°`, rx + fixedRankW / 2, y + 4.4, { align: 'center' });
      rx += fixedRankW;

      doc.setTextColor(...COLORS.textLight);
      doc.setFontSize(6.3);
      const execName = doc.splitTextToSize(String(exec.nombre_ejecutivo || ''), fixedExecW - 3)[0];
      doc.text(execName, rx + 1.5, y + 4.4);
      rx += fixedExecW;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.textMuted);
      doc.text(Number(exec.total_gestiones || 0).toLocaleString('es-CL'), rx + fixedGestW / 2, y + 4.4, { align: 'center' });
      rx += fixedGestW;

      const finalScore = Number(exec.FINAL || 0);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...(finalScore >= 12 ? COLORS.amber : finalScore >= 5 ? COLORS.cyan : COLORS.textMuted));
      doc.text(`${finalScore.toFixed(1)}%`, rx + fixedTasaW / 2, y + 4.4, { align: 'center' });
      rx += fixedTasaW;

      for (const c of colsToShow) {
        const val = Number(c.getVal(exec) || 0);
        doc.setTextColor(...(val >= 3 ? COLORS.amber : val >= 1 ? COLORS.cyan : COLORS.textMuted));
        doc.text(`${val.toFixed(1)}%`, rx + varW / 2, y + 4.4, { align: 'center' });
        rx += varW;
      }

      y += rowH;
    });
  }
}

export async function exportMotivosPdf({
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
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  OBJECTION INTELLIGENCE & RECOVERY ANALYTICS',
    titleLine1: 'MOTIVOS DE NO PAGO',
    titleLine2: '& DIAGNÓSTICO DE OBJECIONES',
    subtitle: 'Reporte ejecutivo de causales económicas, fuerza mayor, conducta y captura de objeciones por ejecutivo.',
    accent: COLORS.amber,
  });

  if (capKpis || capMatriz) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN OPERATIVO & MATRIZ DE OBJECIONES DE PAGO',
      'Incidencia porcentual por tipología y distribución radial por cluster causal'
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
      'DESGLOSE INDIVIDUAL DE LOS 11 MOTIVOS DE NO PAGO',
      'Explicación operativa, tasa de incidencia y comportamiento diario de cada causal'
    );
    drawFittedImage(doc, capCards, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  if (capEvolucion) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'EVOLUCIÓN HISTÓRICA DE INCIDENCIA GENERAL DE MOTIVOS',
      'Trayectoria diaria de llamadas con objeción de pago detectada frente a bandas de referencia'
    );
    drawFittedImage(doc, capEvolucion, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  drawMotivosRankingPages(doc, wmRight, wmLeft, rankingRows, rankingColumns, rankByExec);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Motivos de No Pago & Inteligencia de Objeciones', stamp, {
      accent: COLORS.amber,
      footerText: 'Informe Ejecutivo Confidencial — Motivos de No Pago TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Motivos_No_Pago_${dateTag}.pdf`);
}

