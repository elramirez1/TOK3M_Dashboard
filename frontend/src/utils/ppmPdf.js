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

function drawPpmRankingPages(doc, wmRight, wmLeft, rankingRows, rankByExec) {
  if (!rankingRows || rankingRows.length === 0) return;

  const fixedRankW = 11;
  const fixedExecW = 54;
  const cols = [
    { key: 'total_gestiones', label: 'GEST.', sub: 'Casos', w: 16, fmt: (r) => Number(r.total_gestiones || 0).toLocaleString('es-CL') },
    { key: 'PPM', label: 'PPM PROM.', sub: 'Ópt 130-165', w: 22, fmt: (r) => `${Number(r.PPM || 0).toFixed(1)}` },
    { key: 'pct_optimo', label: '% ÓPTIMO', sub: '130–165', w: 22, fmt: (r) => `${Number(r.pct_optimo || 0).toFixed(1)}%` },
    { key: 'pct_lento', label: '% LENTO', sub: '< 100', w: 20, fmt: (r) => `${Number(r.pct_lento || 0).toFixed(1)}%` },
    { key: 'pct_rapido', label: '% RÁPIDO', sub: '> 165', w: 22, fmt: (r) => `${(Number(r.pct_rapido || 0) + Number(r.pct_acelerado || 0)).toFixed(1)}%` },
    { key: 'calidad_pct', label: 'CALIDAD', sub: 'Pauta', w: 20, fmt: (r) => `${Number(r.calidad_pct || 0).toFixed(1)}%` },
    { key: 'copa_pct', label: 'COPA', sub: 'Acuerdo', w: 20, fmt: (r) => `${Number(r.copa_pct || 0).toFixed(1)}%` },
    { key: 'corte_pct', label: 'CORTES', sub: 'Abrupto', w: 20, fmt: (r) => (r.corte_pct !== undefined && r.corte_pct !== null ? `${Number(r.corte_pct).toFixed(1)}%` : '—') },
    { key: 'dur_avg', label: 'DURACIÓN', sub: 'Prom.', w: 20, fmt: (r) => (r.dur_avg ? `${Math.round(Number(r.dur_avg))}s` : '—') },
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
      `RANKING DE RITMO Y EFECTIVIDAD POR EJECUTIVO (${start + 1}–${Math.min(start + rowsPerPage, rankingRows.length)} de ${rankingRows.length})`,
      'Ordenado por % de llamadas dentro de la banda óptima (130–165 PPM) y volumen auditado'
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
      const trueRank = rankByExec.get(exec.NOMBRE_EJECUTIVO) || start + idx + 1;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...(trueRank <= 3 ? COLORS.cyan : COLORS.textMuted));
      doc.text(`${trueRank}°`, rx + fixedRankW / 2, y + 4.4, { align: 'center' });
      rx += fixedRankW;

      doc.setTextColor(...COLORS.textLight);
      doc.setFontSize(6.4);
      const execName = doc.splitTextToSize(String(exec.NOMBRE_EJECUTIVO || ''), fixedExecW - 3)[0];
      doc.text(execName, rx + 1.5, y + 4.4);
      rx += fixedExecW;

      for (const c of cols) {
        const cw = c.w * scaleFactor;
        doc.setFont('helvetica', c.key === 'PPM' || c.key === 'pct_optimo' ? 'bold' : 'normal');
        if (c.key === 'PPM') {
          const ppm = Number(exec.PPM || 0);
          doc.setTextColor(...(ppm >= 130 && ppm <= 165 ? COLORS.emerald : ppm < 100 || ppm > 180 ? COLORS.rose : COLORS.amber));
        } else if (c.key === 'pct_optimo') {
          const opt = Number(exec.pct_optimo || 0);
          doc.setTextColor(...(opt >= 45 ? COLORS.emerald : opt >= 30 ? COLORS.cyan : COLORS.amber));
        } else if (c.key === 'corte_pct') {
          const cort = Number(exec.corte_pct || 0);
          doc.setTextColor(...(cort >= 45 ? COLORS.rose : COLORS.textMuted));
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

export async function exportPpmPdf({
  refs,
  meta,
  rankingRows = [],
  rankByExec = new Map(),
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capMatriz, capCards, capContacto, capEvolucion] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.matrizRef?.current),
    captureElementPng(refs?.cardsRef?.current),
    captureElementPng(refs?.contactoRef?.current),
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
    eyebrow: 'TOK3M SUITE  ·  SPEECH PACE & VOCAL FLUENCY ANALYTICS',
    titleLine1: 'PPM & RITMO',
    titleLine2: 'CONVERSACIONAL',
    subtitle: 'Reporte ejecutivo de velocidad del habla (palabras por minuto), bandas óptimas (130–165 PPM) y su impacto en calidad, compromiso y cortes.',
    accent: COLORS.cyan,
  });

  if (capKpis || capMatriz) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN OPERATIVO & IMPACTO DEL RITMO POR BANDA DE VELOCIDAD',
      'Correlación directa entre velocidad en PPM y cumplimiento de pauta, cierre COPA y cortes abruptos'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    if (capMatriz) {
      drawFittedImage(doc, capMatriz, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capCards || capContacto || capEvolucion) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'BANDAS, COMPARATIVA POR CONTACTO & EVOLUCIÓN HISTÓRICA',
      'Desglose de bandas PPM, velocidad según contactabilidad (CP/CD/CI) y trayectoria diaria en zona óptima'
    );
    if (capCards) {
      const usedH = drawFittedImage(doc, capCards, MARGIN_X, y, USABLE_W, 52);
      y += usedH + 3.5;
    }
    if (capContacto) {
      const usedH = drawFittedImage(doc, capContacto, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 3.5;
    }
    if (capEvolucion) {
      drawFittedImage(doc, capEvolucion, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  drawPpmRankingPages(doc, wmRight, wmLeft, rankingRows, rankByExec);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'PPM & Ritmo Conversacional', stamp, {
      accent: COLORS.cyan,
      footerText: 'Informe Ejecutivo Confidencial — PPM & Ritmo Conversacional TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_PPM_Ritmo_${dateTag}.pdf`);
}

