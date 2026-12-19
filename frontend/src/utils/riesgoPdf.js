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

function drawRiskRankingPages(doc, wmRight, wmLeft, rankingRows, columns, rankByExec) {
  if (!rankingRows || rankingRows.length === 0) return;

  const fixedRankW = 12;
  const fixedExecW = 54;
  const fixedGestW = 16;
  const fixedAlertW = 16;
  const fixedTasaW = 18;
  const colsToShow = columns.slice(0, 8);
  const varAreaW = USABLE_W - fixedRankW - fixedExecW - fixedGestW - fixedAlertW - fixedTasaW;
  const varW = colsToShow.length > 0 ? varAreaW / colsToShow.length : 22;

  const rowH = 6.6;
  const headerH = 9.2;
  const rowsPerPage = Math.floor((USABLE_H - 12 - headerH) / rowH);

  for (let start = 0; start < rankingRows.length; start += rowsPerPage) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      `RANKING DE EXPOSICIÓN AL RIESGO POR EJECUTIVO (${start + 1}–${Math.min(start + rowsPerPage, rankingRows.length)} de ${rankingRows.length})`,
      'Semáforo regulatorio: Verde <2.0% (Controlado) · Ámbar 2.0–4.9% (Moderado) · Rojo >=5.0% (Crítico)'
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
    doc.text('ALERTAS', cx + fixedAlertW / 2, y + 5.7, { align: 'center' });
    cx += fixedAlertW;
    doc.text('TASA %', cx + fixedTasaW / 2, y + 5.7, { align: 'center' });
    cx += fixedTasaW;

    for (const c of colsToShow) {
      doc.setFontSize(5.5);
      doc.setTextColor(...COLORS.rose);
      doc.text(String(c.catShort || '').slice(0, 12), cx + varW / 2, y + 3.4, { align: 'center' });
      doc.setFontSize(6.2);
      doc.setTextColor(...COLORS.textLight);
      doc.text(String(c.label || '').slice(0, 14), cx + varW / 2, y + 7.2, { align: 'center' });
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
      doc.setTextColor(...(trueRank <= 3 ? COLORS.rose : COLORS.textMuted));
      doc.text(`${trueRank}°`, rx + fixedRankW / 2, y + 4.4, { align: 'center' });
      rx += fixedRankW;

      doc.setTextColor(...COLORS.textLight);
      doc.setFontSize(6.4);
      const execName = doc.splitTextToSize(String(exec.nombre_ejecutivo || ''), fixedExecW - 3)[0];
      doc.text(execName, rx + 1.5, y + 4.4);
      rx += fixedExecW;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.textMuted);
      doc.text(Number(exec.total_gestiones || 0).toLocaleString('es-CL'), rx + fixedGestW / 2, y + 4.4, { align: 'center' });
      rx += fixedGestW;

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...COLORS.rose);
      doc.text(Number(exec.tiene_riesgo || 0).toLocaleString('es-CL'), rx + fixedAlertW / 2, y + 4.4, { align: 'center' });
      rx += fixedAlertW;

      const tasa = Number(exec.tasa_riesgo || 0);
      doc.setTextColor(...(tasa >= 5 ? COLORS.rose : tasa >= 2 ? COLORS.amber : COLORS.emerald));
      doc.text(`${tasa.toFixed(2)}%`, rx + fixedTasaW / 2, y + 4.4, { align: 'center' });
      rx += fixedTasaW;

      for (const c of colsToShow) {
        const val = Number(c.getVal(exec) || 0);
        doc.setTextColor(...(val >= 5 ? COLORS.rose : val >= 2 ? COLORS.amber : COLORS.emerald));
        doc.text(`${val.toFixed(2)}%`, rx + varW / 2, y + 4.4, { align: 'center' });
        rx += varW;
      }

      y += rowH;
    });
  }
}

export async function exportRiesgoPdf({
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
    eyebrow: 'TOK3M SUITE  ·  COMPLIANCE & REGULATORY RISK MANAGEMENT',
    titleLine1: 'MATRIZ DE RIESGO NORMATIVO',
    titleLine2: '& AUDITORÍA DE INCIDENCIAS',
    subtitle: 'Reporte ejecutivo de exposición legal SERNAC/CMF, fricción verbal, seguridad de datos y ranking individual.',
    accent: COLORS.red,
  });

  if (capKpis || capMatriz) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN OPERATIVO & MATRIZ COMPARATIVA DE INCIDENCIAS',
      'Tasa de incidencia por tipología de riesgo y distribución radial por categoría regulatoria'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    if (capMatriz) {
      drawFittedImage(doc, capMatriz, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capCards || capEvolucion) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'DESGLOSE POR EJE CRÍTICO & TENDENCIA HISTÓRICA DE RIESGO',
      'Comportamiento individual por variable de compliance y evolución diaria frente al umbral máximo de tolerancia (5%)'
    );
    if (capCards) {
      const usedH = drawFittedImage(doc, capCards, MARGIN_X, y, USABLE_W, 74);
      y += usedH + 5;
    }
    if (capEvolucion) {
      drawFittedImage(doc, capEvolucion, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  drawRiskRankingPages(doc, wmRight, wmLeft, rankingRows, rankingColumns, rankByExec);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Matriz de Riesgo & Compliance Regulatorio', stamp, {
      accent: COLORS.red,
      footerText: 'Informe Ejecutivo Confidencial — Matriz de Riesgo Normativo TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_Matriz_Riesgo_${dateTag}.pdf`);
}

