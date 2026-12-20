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

export async function exportEjecutivo360Pdf({
  ejecutivo,
  metaItems = [],
  refs = {},
}) {
  const now = new Date();
  const stamp = `${now.toLocaleDateString('es-CL')} ${now.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;

  const [
    wmRight,
    wmLeft,
    logoInfo,
    capKpis,
    capCoaching,
    capEvolucion,
    capCalidad,
    capRiesgo,
    capMotivos,
    capEmocional,
    capPpm,
    capCarteras,
  ] = await Promise.all([
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, -6),
    createRotatedWatermark('/icons/tokem_logo_agua.png', 0.08, 6),
    loadLogoDataUrl(),
    captureElementPng(refs?.kpisRef?.current),
    captureElementPng(refs?.coachingRef?.current),
    captureElementPng(refs?.evolucionRef?.current),
    captureElementPng(refs?.calidadRef?.current),
    captureElementPng(refs?.riesgoRef?.current),
    captureElementPng(refs?.motivosRef?.current),
    captureElementPng(refs?.emocionalRef?.current),
    captureElementPng(refs?.ppmRef?.current),
    captureElementPng(refs?.carterasRef?.current),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Portada ejecutiva Brain TOK3M
  drawDarkBackground(doc, wmRight, wmLeft);
  drawCoverPage(doc, logoInfo, metaItems, stamp, {
    eyebrow: 'TOK3M SUITE  ·  EXPEDIENTE INTEGRAL & COACHING 360°',
    titleLine1: `FICHA 360° EJECUTIVO`,
    titleLine2: String(ejecutivo || '').toUpperCase().slice(0, 42),
    subtitle: 'Radiografía completa de Calidad, Riesgo, Motivos, Clima Emocional, PPM, Corte, Carteras y Auditoría IA.',
    accent: COLORS.cyan,
  });

  // Página 2: KPIs Maestros + Diagnóstico Coaching + Evolución Histórica
  if (capKpis || capCoaching || capEvolucion) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '1. VISIÓN GLOBAL 360° · BENCHMARK VS EQUIPO & COACHING',
      'Indicadores maestros, fortalezas comparativas, brechas prioritarias y curva histórica diaria'
    );
    if (capKpis) {
      const h = drawFittedImage(doc, capKpis, MARGIN_X, y, USABLE_W, 38);
      y += h + 4;
    }
    if (capCoaching) {
      const h = drawFittedImage(doc, capCoaching, MARGIN_X, y, USABLE_W, 56);
      y += h + 4;
    }
    if (capEvolucion && y < CONTENT_BOTTOM - 25) {
      drawFittedImage(doc, capEvolucion, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  // Página 3: Pauta de Calidad (4 Fases & 16 Protocolos)
  if (capCalidad) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '2. MÓDULO CALIDAD · 4 FASES & 16 PROTOCOLOS VS EQUIPO',
      'Anillos de cumplimiento por fase, matriz comparativa y desglose por protocolo según contacto aplicable'
    );
    drawFittedImage(doc, capCalidad, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  // Página 4: Riesgo & Compliance + Motivos de No Pago
  if (capRiesgo || capMotivos) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '3. EXPOSICIÓN AL RIESGO & MOTIVOS DE NO PAGO (CD+CP)',
      'Alertas regulatorias/hostilidad en 5 dimensiones y tipología de objeciones verbalizadas'
    );
    if (capRiesgo) {
      const h = drawFittedImage(doc, capRiesgo, MARGIN_X, y, USABLE_W, 68);
      y += h + 5;
    }
    if (capMotivos && y < CONTENT_BOTTOM - 20) {
      drawFittedImage(doc, capMotivos, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  // Página 5: Emocional + PPM & Embudo de Corte
  if (capEmocional || capPpm) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    let y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '4. CLIMA EMOCIONAL, CONTENCIÓN, RITMO PPM & CORTE',
      'Posturas del deudor, señales afectivas/conductuales, bandas de velocidad y nota justa hasta corte'
    );
    if (capEmocional) {
      const h = drawFittedImage(doc, capEmocional, MARGIN_X, y, USABLE_W, 92);
      y += h + 5;
    }
    if (capPpm && y < CONTENT_BOTTOM - 20) {
      drawFittedImage(doc, capPpm, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
    }
  }

  // Página 6: Desempeño por Carteras & Auditoría Semántica IA
  if (capCarteras) {
    doc.addPage();
    drawDarkBackground(doc, wmRight, wmLeft);
    const y = drawCapturedSectionHeader(
      doc,
      CONTENT_TOP + 3,
      '5. RENDIMIENTO POR CARTERA & AUDITORÍA SEMÁNTICA IA (QWEN)',
      'Resultados segmentados por mandante y expedientes de coaching auditados en Capa 3 LLM'
    );
    drawFittedImage(doc, capCarteras, MARGIN_X, y, USABLE_W, CONTENT_BOTTOM - y);
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(doc, p, totalPages, `Ficha 360° Ejecutivo — ${ejecutivo}`, stamp, {
      accent: COLORS.cyan,
      footerText: 'Infografía Ejecutiva Confidencial — Ficha 360° Coaching TOK3M',
    });
  }

  const dateTag = now.toISOString().slice(0, 10);
  doc.save(`TOK3M_Infografia_360_${String(ejecutivo || 'Ejecutivo').replace(/\s+/g, '_')}_${dateTag}.pdf`);
}

