import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import {
  PAGE_W,
  PAGE_H,
  MARGIN_X,
  USABLE_W,
  CONTENT_TOP,
  USABLE_H,
  COLORS,
  createRotatedWatermark,
  drawDarkBackground,
  drawHeaderFooter,
  drawFittedImage,
  loadImage,
} from './pdfTheme';

const toPngFilter = (node) => {
  if (node instanceof HTMLElement && node.dataset?.noExport === 'true') {
    return false;
  }
  return true;
};

export async function captureCleanPng(el, backgroundColor = '#0F172A') {
  if (!el) return null;
  const dataUrl = await toPng(el, {
    pixelRatio: 2,
    backgroundColor,
    skipFonts: true,
    cacheBust: true,
    filter: toPngFilter,
  });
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

/**
 * Corta una imagen alta en franjas verticales que caben exactamente en páginas A4
 * sin encoger el texto ni perder legibilidad cuando la tabla de ejecutivos es larga.
 */
function sliceImageToPages(img, maxChunkRatioHOverW) {
  const w = img.width;
  const h = img.height;
  const slicePxH = Math.max(200, Math.floor(w * maxChunkRatioHOverW));
  if (h <= slicePxH) {
    return [{ dataUrl: img.src, wPx: w, hPx: h }];
  }
  const slices = [];
  for (let y = 0; y < h; y += slicePxH) {
    const ch = Math.min(slicePxH, h - y);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, ch);
    ctx.drawImage(img, 0, y, w, ch, 0, 0, w, ch);
    slices.push({ dataUrl: canvas.toDataURL('image/png'), wPx: w, hPx: ch });
  }
  return slices;
}

export async function exportVariableDetallePdf({
  topEl,
  empEl,
  execEl,
  title = 'Detalle de Variable',
  modulo = '',
  scopeText = '',
  fileBase = 'TOK3M_Variable_Detalle',
}) {
  const stamp = new Date().toLocaleString('es-CL');
  const [wmRight, wmLeft, capTop, capEmp, capExec] = await Promise.all([
    createRotatedWatermark('/LogoTok3m.png', 0.04, -24),
    createRotatedWatermark('/Logo_agente.png', 0.035, 22),
    captureCleanPng(topEl, '#0F172A'),
    captureCleanPng(empEl, '#0F172A'),
    captureCleanPng(execEl, '#0F172A'),
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pages = [];

  // Página 1: Header + KPIs + Evolución Temporal
  if (capTop) {
    pages.push({ caps: [capTop] });
  }

  // Página 2: Aporte por Empresa + Contactos
  if (capEmp) {
    pages.push({ caps: [capEmp] });
  }

  // Página(s) siguientes: Desempeño por Ejecutivo (rebanado si es largo para mantener legibilidad 1:1)
  if (capExec && capExec.img) {
    const maxRatio = (USABLE_H - 4) / USABLE_W;
    const slices = sliceImageToPages(capExec.img, maxRatio);
    for (const sl of slices) {
      pages.push({ caps: [sl] });
    }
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
    let y = CONTENT_TOP;
    for (const cap of pg.caps) {
      const drawnH = drawFittedImage(doc, cap, MARGIN_X, y, USABLE_W, CONTENT_TOP + USABLE_H - y);
      y += drawnH + 4;
    }
  });

  doc.save(`${fileBase}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

