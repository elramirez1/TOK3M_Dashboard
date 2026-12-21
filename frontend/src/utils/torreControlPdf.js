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

export async function exportTorreControlPdf({ metaItems = [], refs = {} }) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [wmRight, wmLeft, logoInfo, capDominios, capIncidencias, capFocos] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.dominiosRef?.current),
    captureElementPng(refs?.incidenciasRef?.current),
    captureElementPng(refs?.focosRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, metaItems, stamp, {
    eyebrow: 'TOK3M SUITE  ·  TORRE DE CONTROL OPERATIVA & TRIAGE QA',
    titleLine1: 'TORRE DE CONTROL GENERAL',
    titleLine2: 'SEMÁFORO GLOBAL & FOCOS DE INCIDENCIA',
    subtitle: 'Consolidado transversal de Calidad, Riesgo, Motivos, Clima Emocional, Ritmo PPM, Operación y Bots.',
    accent: COLORS.cyan,
  });

  if (capDominios) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '1. PULSO GLOBAL DE LOS 7 DOMINIOS TOK3M',
      'Estado consolidado de Calidad, Riesgo, Motivos, Emocional, Ritmo/Corte, Operación y Bots/IA'
    );
    drawFittedImage(doc, capDominios, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  if (capIncidencias) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '2. BANDEJA AUTOMÁTICA DE INCIDENCIAS PRIORIZADAS',
      'Alertas críticas y focos detectados en los filtros activos para investigación inmediata'
    );
    drawFittedImage(doc, capIncidencias, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  if (capFocos) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '3. RADAR DE FOCOS CRÍTICOS (CARTERAS, EJECUTIVOS Y PROTOCOLOS)',
      'Priorización para supervisión, coaching 360° y remediación de pauta'
    );
    drawFittedImage(doc, capFocos, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, 'Torre de Control General — TOK3M', stamp, {
      accent: COLORS.cyan,
      footerText: 'Informe Confidencial — Centro de Mando e Incidencias TOK3M',
    });
  }

  doc.save(`TOK3M_Torre_Control_${now.toISOString().slice(0, 10)}.pdf`);
}

