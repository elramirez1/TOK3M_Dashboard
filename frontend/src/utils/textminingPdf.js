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

function drawMiniTable(doc, x, startY, width, title, accent, cols, rows, maxRows = 10) {
  const rowH = 5.6;
  const hdrH = 7.2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...accent);
  doc.text(title, x, startY - 1.5);

  doc.setFillColor(...COLORS.bgTopbar);
  doc.setDrawColor(...COLORS.border);
  doc.rect(x, startY, width, hdrH, 'FD');

  let cx = x;
  doc.setFontSize(5.8);
  doc.setTextColor(...COLORS.textMuted);
  for (const c of cols) {
    doc.text(c.label, cx + (c.align === 'right' ? c.w - 1.5 : 1.5), startY + 4.7, { align: c.align || 'left' });
    cx += c.w;
  }

  let ry = startY + hdrH;
  rows.slice(0, maxRows).forEach((r, idx) => {
    doc.setFillColor(...(idx % 2 === 0 ? COLORS.cardBg : COLORS.cardAlt));
    doc.setDrawColor(...COLORS.border);
    doc.rect(x, ry, width, rowH, 'FD');
    let rx = x;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    for (const c of cols) {
      doc.setTextColor(...(c.color ? c.color(r) : COLORS.textLight));
      const val = String(c.fmt(r));
      doc.text(val.slice(0, 30), rx + (c.align === 'right' ? c.w - 1.5 : 1.5), ry + 3.9, { align: c.align || 'left' });
      rx += c.w;
    }
    ry += rowH;
  });
  return ry;
}

function drawTextMiningTablesPage(doc, wmRight, wmLeft, words = [], bigrams = [], cpWinners = [], cdFriction = []) {
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  const y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    "TOP LÉXICO, FRASES CLAVE & FIGHTIN' WORDS CP vs CD",
    'Frecuencia de unigramas/bigramas y términos con mayor Z-Score Log-Odds (compromiso CP vs rechazo CD)'
  );

  const halfW = (USABLE_W - 6) / 2;

  const wCols = [
    { label: 'TÉRMINO', w: halfW * 0.42, fmt: (r) => r.word },
    { label: 'MENCIONES', w: halfW * 0.22, align: 'right', fmt: (r) => Number(r.count || 0).toLocaleString('es-CL') },
    { label: '% LLAM.', w: halfW * 0.17, align: 'right', fmt: (r) => `${Number(r.pct_calls || 0).toFixed(1)}%` },
    { label: 'Z CP/CD', w: halfW * 0.19, align: 'right', fmt: (r) => (r.z_log_odds >= 0 ? `+${Number(r.z_log_odds || 0).toFixed(1)}` : Number(r.z_log_odds || 0).toFixed(1)), color: (r) => r.z_log_odds >= 1.5 ? COLORS.emerald : r.z_log_odds <= -1.5 ? COLORS.rose : COLORS.textMuted }
  ];

  const bCols = [
    { label: 'BIGRAMA / FRASE', w: halfW * 0.48, fmt: (r) => r.phrase },
    { label: 'MENCIONES', w: halfW * 0.18, align: 'right', fmt: (r) => Number(r.count || 0).toLocaleString('es-CL') },
    { label: '% LLAM.', w: halfW * 0.16, align: 'right', fmt: (r) => `${Number(r.pct_calls || 0).toFixed(1)}%` },
    { label: 'LIFT CP', w: halfW * 0.18, align: 'right', fmt: (r) => `${Number(r.lift_cp || 1).toFixed(2)}x`, color: (r) => r.lift_cp >= 1.3 ? COLORS.emerald : r.lift_cp <= 0.75 ? COLORS.rose : COLORS.textMuted }
  ];

  const y1 = drawMiniTable(doc, MARGIN_X, y + 4, halfW, 'TOP 10 PALABRAS CLAVE', COLORS.cyan, wCols, words, 10);
  const y2 = drawMiniTable(doc, MARGIN_X + halfW + 6, y + 4, halfW, 'TOP 10 FRASES / BIGRAMAS', COLORS.purple, bCols, bigrams, 10);

  const nextY = Math.max(y1, y2) + 8;
  if (nextY + 58 <= CONTENT_BOTTOM) {
    const winCols = [
      { label: 'IMPULSOR CP (PALABRA/FRASE)', w: halfW * 0.46, fmt: (r) => r.word },
      { label: '% CP', w: halfW * 0.17, align: 'right', fmt: (r) => `${Number(r.cp_rate || 0).toFixed(1)}%`, color: () => COLORS.emerald },
      { label: '% CD', w: halfW * 0.17, align: 'right', fmt: (r) => `${Number(r.cd_rate || 0).toFixed(1)}%` },
      { label: 'Z-SCORE', w: halfW * 0.20, align: 'right', fmt: (r) => `+${Number(r.z_log_odds || r.lift_cp || 0).toFixed(1)}`, color: () => COLORS.emerald }
    ];
    const friCols = [
      { label: 'FRICCIÓN CD (PALABRA/FRASE)', w: halfW * 0.46, fmt: (r) => r.word },
      { label: '% CD', w: halfW * 0.17, align: 'right', fmt: (r) => `${Number(r.cd_rate || 0).toFixed(1)}%`, color: () => COLORS.rose },
      { label: '% CP', w: halfW * 0.17, align: 'right', fmt: (r) => `${Number(r.cp_rate || 0).toFixed(1)}%` },
      { label: 'Z-SCORE', w: halfW * 0.20, align: 'right', fmt: (r) => Number(r.z_log_odds || 0).toFixed(1), color: () => COLORS.rose }
    ];
    drawMiniTable(doc, MARGIN_X, nextY, halfW, "FIGHTIN' WORDS: IMPULSORES COMPROMISO (CP)", COLORS.emerald, winCols, cpWinners, 9);
    drawMiniTable(doc, MARGIN_X + halfW + 6, nextY, halfW, "FIGHTIN' WORDS: FRICCIÓN / SIN ACUERDO (CD)", COLORS.rose, friCols, cdFriction, 9);
  }
}

function drawAdvancedInsightsPage(doc, wmRight, wmLeft, trigrams = [], emerging = [], carteraSigs = []) {
  if (!trigrams.length && !emerging.length && !carteraSigs.length) return;
  doc.addPage();
  drawDarkBackground(doc, wmRight, wmLeft);
  const y = drawCapturedSectionHeader(
    doc,
    CONTENT_TOP + 3,
    'TRIGRAMAS, SEÑALES EMERGENTES & HUELLA POR CARTERA',
    'Expresiones de 3 palabras, términos en aceleración cronológica y léxico distintivo por mandante'
  );

  const halfW = (USABLE_W - 6) / 2;
  const triCols = [
    { label: 'TRIGRAMA / EXPRESIÓN 3-PALABRAS', w: halfW * 0.56, fmt: (r) => r.phrase },
    { label: 'MENC.', w: halfW * 0.15, align: 'right', fmt: (r) => Number(r.count || 0).toLocaleString('es-CL') },
    { label: '% LLAM', w: halfW * 0.14, align: 'right', fmt: (r) => `${Number(r.pct_calls || 0).toFixed(1)}%` },
    { label: 'LIFT CP', w: halfW * 0.15, align: 'right', fmt: (r) => `${Number(r.lift_cp || 1).toFixed(1)}x`, color: (r) => r.lift_cp >= 1.25 ? COLORS.emerald : r.lift_cp <= 0.8 ? COLORS.rose : COLORS.textMuted }
  ];

  const emCols = [
    { label: 'TÉRMINO EMERGENTE', w: halfW * 0.42, fmt: (r) => r.word },
    { label: 'MITAD 1', w: halfW * 0.18, align: 'right', fmt: (r) => `${Number(r.rate_h1 || 0).toFixed(1)}%` },
    { label: 'MITAD 2', w: halfW * 0.18, align: 'right', fmt: (r) => `${Number(r.rate_h2 || 0).toFixed(1)}%` },
    { label: 'VAR. %', w: halfW * 0.22, align: 'right', fmt: (r) => `${r.delta_pct > 0 ? '+' : ''}${Number(r.delta_pct || 0).toFixed(0)}%`, color: (r) => r.delta_pct >= 0 ? COLORS.emerald : COLORS.amber }
  ];

  const y1 = drawMiniTable(doc, MARGIN_X, y + 4, halfW, 'TOP 10 TRIGRAMAS CONVERSACIONALES', COLORS.cyan, triCols, trigrams, 10);
  const y2 = drawMiniTable(doc, MARGIN_X + halfW + 6, y + 4, halfW, 'SEÑALES LÉXICAS EMERGENTES (H2 vs H1)', COLORS.amber, emCols, emerging, 10);

  const nextY = Math.max(y1, y2) + 8;
  if (carteraSigs.length > 0 && nextY + 42 <= CONTENT_BOTTOM) {
    const sigCols = [
      { label: 'CARTERA / MANDANTE', w: USABLE_W * 0.25, fmt: (c) => c.empresa },
      { label: 'MUESTRA', w: USABLE_W * 0.13, align: 'right', fmt: (c) => `${Number(c.llamadas || 0).toLocaleString('es-CL')} llam.` },
      { label: 'VOCABULARIO DISTINTIVO (LIFT VS OTRAS CARTERAS)', w: USABLE_W * 0.62, fmt: (c) => (c.terms || []).map((t) => `${t.word} (${t.lift}x)`).join(' · '), color: () => COLORS.teal },
    ];
    drawMiniTable(doc, MARGIN_X, nextY, USABLE_W, 'HUELLA LÉXICA DISTINTIVA POR CARTERA', COLORS.teal, sigCols, carteraSigs, 7);
  }
}

export async function exportTextMiningPdf({
  refs,
  meta,
  words = [],
  bigrams = [],
  trigrams = [],
  cpWinners = [],
  cdFriction = [],
  emerging = [],
  carteraSigs = [],
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capKpis, capCloud, capNet] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.cloudRef?.current),
    captureElementPng(refs?.networkRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, meta, stamp, {
    eyebrow: 'TOK3M SUITE  ·  SPEECH ANALYTICS & CONVERSATIONAL NLP v3',
    titleLine1: 'TEXT MINING',
    titleLine2: '& RED SEMÁNTICA NLP',
    subtitle: "Análisis multivariante de unigramas, bigramas, trigramas, modelos Fightin' Words (Log-Odds CP vs CD), co-ocurrencia PMI y tendencias.",
    accent: COLORS.teal,
  });

  if (capKpis || capCloud) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'RESUMEN LÉXICO, NUBE CONCEPTUAL & EJES TEMÁTICOS',
      'Vocabulario dominante y agrupación temática sobre la muestra estratificada'
    );
    if (capKpis) {
      const usedH = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += usedH + 5;
    }
    if (capCloud) {
      drawFittedImage(doc, capCloud, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  if (capNet) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      'GRAFO DE CO-OCURRENCIA SEMÁNTICA (PMI)',
      'Conexiones reales de términos que co-aparecen dentro de una misma conversación'
    );
    drawFittedImage(doc, capNet, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  drawTextMiningTablesPage(doc, wmRight, wmLeft, words, bigrams, cpWinners, cdFriction);
  drawAdvancedInsightsPage(doc, wmRight, wmLeft, trigrams, emerging, carteraSigs);

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Text Mining & Inteligencia Léxica v3', stamp, {
      accent: COLORS.teal,
      footerText: 'Informe Ejecutivo Confidencial — Speech Analytics TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Informe_TextMining_${dateTag}.pdf`);
}
