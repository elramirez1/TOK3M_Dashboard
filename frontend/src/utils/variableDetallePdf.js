import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import {
  MARGIN_X,
  USABLE_W,
  CONTENT_TOP,
  CONTENT_BOTTOM,
  USABLE_H,
  COLORS,
  createRotatedWatermark,
  drawDarkBackground,
  drawHeaderFooter,
  drawCapturedSectionHeader,
  drawFittedImage,
  loadImage,
} from './pdfTheme';

const toPngFilter = (node) => {
  if (node instanceof HTMLElement && node.dataset?.noExport === 'true') {
    return false;
  }
  return true;
};

export async function captureCleanPng(el, backgroundColor = null) {
  if (!el) return null;
  const opts = {
    pixelRatio: 2,
    skipFonts: true,
    cacheBust: true,
    filter: toPngFilter,
  };
  if (backgroundColor) opts.backgroundColor = backgroundColor;
  const dataUrl = await toPng(el, opts);
  const img = await loadImage(dataUrl);
  if (!img) return null;
  return { dataUrl, wPx: img.width, hPx: img.height, img };
}

export async function exportVariableDetallePng(containerEl, fileBase = 'TOK3M_Variable_Detalle') {
  const cap = await captureCleanPng(containerEl, '#0F172A');
  if (!cap) throw new Error('No se pudo capturar la vista del detalle.');
  const a = document.createElement('a');
  a.href = cap.dataUrl;
  a.download = `${fileBase}_${new Date().toISOString().slice(0, 10)}.png`;
  a.click();
}

function buildExecTablePages({
  ejecutivos = [],
  unit = '%',
  polarity = 'higher_better',
  eventLabel = null,
}) {
  if (!ejecutivos.length) return [];
  const rowsPerPage = 19;
  const chunks = [];
  for (let i = 0; i < ejecutivos.length; i += rowsPerPage) {
    chunks.push({
      startIndex: i,
      rows: ejecutivos.slice(i, i + rowsPerPage),
      unit,
      polarity,
      eventLabel,
      totalRows: ejecutivos.length,
    });
  }
  return chunks;
}

function drawExecTablePage(doc, tableChunk) {
  const { startIndex, rows, unit, polarity, eventLabel, totalRows } = tableChunk;
  const formatVal = (v) => `${Number(v || 0).toFixed(unit === 'ppm' ? 0 : 2)}${unit === 'ppm' ? ' ppm' : '%'}`;

  let y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    `DESEMPEÑO INDIVIDUAL POR EJECUTIVO (${totalRows} EVALUADOS)`,
    `Ranking completo ordenado según filtro activo · Filas ${startIndex + 1} a ${startIndex + rows.length} de ${totalRows}`
  );

  const hasEvent = Boolean(eventLabel);
  const wRank = 11;
  const wGest = 22;
  const wRes = 54;
  const wDelta = 22;
  const wEv = hasEvent ? 26 : 0;
  const wAp = hasEvent ? 22 : 0;
  const wExec = USABLE_W - (wRank + wGest + wRes + wDelta + wEv + wAp);

  const headerH = 8.5;
  const rowH = 7.9;

  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN_X, y, USABLE_W, headerH, 'FD');

  let cx = MARGIN_X;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLORS.textMuted);

  doc.text('#', cx + wRank / 2, y + 5.6, { align: 'center' });
  cx += wRank;
  doc.text('EJECUTIVO', cx + 2.5, y + 5.6);
  cx += wExec;
  doc.text('GESTIONES', cx + wGest - 2, y + 5.6, { align: 'right' });
  cx += wGest;
  doc.text('RESULTADO', cx + 3, y + 5.6);
  cx += wRes;
  doc.text('VS PROM.', cx + wDelta - 2, y + 5.6, { align: 'right' });
  cx += wDelta;
  if (hasEvent) {
    doc.text(String(eventLabel).toUpperCase().slice(0, 14), cx + wEv - 2, y + 5.6, { align: 'right' });
    cx += wEv;
    doc.text('APORTE %', cx + wAp - 2, y + 5.6, { align: 'right' });
  }

  y += headerH;

  rows.forEach((e, idx) => {
    const bg = idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt;
    doc.setFillColor(...bg);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN_X, y, USABLE_W, rowH, 'FD');

    const globalIdx = startIndex + idx + 1;
    const isBad = polarity === 'higher_better' ? e.delta_vs_promedio < -4 : polarity === 'lower_better' ? e.delta_vs_promedio > 1 : false;
    const isGood = polarity === 'higher_better' ? e.delta_vs_promedio > 4 : polarity === 'lower_better' ? e.delta_vs_promedio < -1 : false;

    let rx = MARGIN_X;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(`${globalIdx}`, rx + wRank / 2, y + 5.1, { align: 'center' });
    rx += wRank;

    doc.setTextColor(...COLORS.textLight);
    doc.setFontSize(6.6);
    const nameLines = doc.splitTextToSize(String(e.entidad || '—'), wExec - 5).slice(0, 2);
    if (nameLines.length > 1) {
      doc.text(nameLines[0], rx + 2.5, y + 3.4);
      doc.text(nameLines[1], rx + 2.5, y + 6.4);
    } else {
      doc.text(nameLines[0] || '—', rx + 2.5, y + 5.1);
    }
    rx += wExec;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(Number(e.total_gestiones || 0).toLocaleString('es-CL'), rx + wGest - 2, y + 5.1, { align: 'right' });
    rx += wGest;

    // Mini barra + valor numérico
    const barTrackX = rx + 2.5;
    const barTrackW = wRes - 22;
    const barTrackY = y + 3.1;
    const pctFill = Math.max(0, Math.min(100, unit === 'ppm' ? Number(e.valor || 0) / 2.2 : Number(e.valor || 0)));
    const barColor = isBad ? COLORS.rose : isGood ? COLORS.emerald : COLORS.cyan;
    doc.setFillColor(30, 41, 59);
    doc.rect(barTrackX, barTrackY, barTrackW, 2.0, 'F');
    if (pctFill > 0) {
      doc.setFillColor(...barColor);
      doc.rect(barTrackX, barTrackY, (barTrackW * pctFill) / 100, 2.0, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...(isBad ? COLORS.rose : isGood ? COLORS.emerald : COLORS.textLight));
    doc.text(formatVal(e.valor), rx + wRes - 2, y + 5.1, { align: 'right' });
    rx += wRes;

    const deltaVal = Number(e.delta_vs_promedio || 0);
    doc.setTextColor(...(isBad ? COLORS.rose : isGood ? COLORS.emerald : COLORS.textMuted));
    doc.text(`${deltaVal > 0 ? '+' : ''}${deltaVal}`, rx + wDelta - 2, y + 5.1, { align: 'right' });
    rx += wDelta;

    if (hasEvent) {
      doc.setTextColor(...COLORS.rose);
      doc.text(Number(e.casos_evento || 0).toLocaleString('es-CL'), rx + wEv - 2, y + 5.1, { align: 'right' });
      rx += wEv;
      doc.setTextColor(...COLORS.amber);
      doc.text(`${Number(e.aporte_pct || 0).toFixed(1)}%`, rx + wAp - 2, y + 5.1, { align: 'right' });
    }

    y += rowH;
  });
}

export async function exportVariableDetallePdf({
  topEl,
  empEl,
  execChartsEl,
  ejecutivos = [],
  unit = '%',
  polarity = 'higher_better',
  eventLabel = null,
  title = 'Detalle de Variable',
  modulo = '',
  scopeText = '',
  fileBase = 'TOK3M_Variable_Detalle',
}) {
  const stamp = new Date().toLocaleString('es-CL');
  const [wmRight, wmLeft, capTop, capEmp, capExecCharts] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    captureCleanPng(topEl, null),
    captureCleanPng(empEl, null),
    captureCleanPng(execChartsEl, null),
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const pages = [];

  if (capTop) {
    pages.push({ type: 'image', cap: capTop });
  }
  if (capEmp) {
    pages.push({ type: 'image', cap: capEmp });
  }
  if (capExecCharts) {
    pages.push({
      type: 'image',
      cap: capExecCharts,
      header: {
        title: 'COMPARATIVA VISUAL Y EVOLUCIÓN POR EJECUTIVO',
        subtitle: 'Desempeño general de los ejecutivos filtrados y su curva temporal frente al promedio del equipo',
      },
    });
  }

  const execTablePages = buildExecTablePages({ ejecutivos, unit, polarity, eventLabel });
  for (const tp of execTablePages) {
    pages.push({ type: 'execTable', tableChunk: tp });
  }

  if (pages.length === 0) {
    throw new Error('No se encontraron secciones capturables para generar el PDF.');
  }

  const totalPages = pages.length;
  const headerTitle = modulo ? `${String(modulo).toUpperCase()} · ${title}` : title;

  pages.forEach((pg, idx) => {
    if (idx > 0) doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    drawHeaderFooter(doc, idx + 1, totalPages, headerTitle, stamp, {
      accent: COLORS.cyan,
      scopeText,
      footerText: 'TOK3M Intelligence · Inspector Profundo de Variable',
    });

    if (pg.type === 'execTable') {
      drawExecTablePage(doc, pg.tableChunk);
    } else {
      let y = CONTENT_TOP;
      if (pg.header) {
        y = drawCapturedSectionHeader(doc, CONTENT_TOP + 3, pg.header.title, pg.header.subtitle);
      }
      drawFittedImage(doc, pg.cap, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  });

  doc.save(`${fileBase}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
