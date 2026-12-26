import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import { exportTorreControlPdf } from '../utils/torreControlPdf';
import { SERVER_URL } from '../utils/apiUrl';
import { useTheme } from '../context/ThemeContext';

const api = axios.create({ baseURL: SERVER_URL });

const SEV_STYLE = {
  CRITICA: {
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    card: 'bg-rose-500/[0.09] border-rose-500/35 hover:border-rose-400/65',
    label: 'CRÍTICA',
  },
  ALTA: {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    card: 'bg-amber-500/[0.08] border-amber-500/35 hover:border-amber-400/65',
    label: 'ALTA',
  },
  ATENCION: {
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/45',
    card: 'bg-cyan-500/[0.06] border-cyan-500/25 hover:border-cyan-400/55',
    label: 'ATENCIÓN',
  },
};

const CAL_ITEMS = [
  { key: 'SALUDO', label: 'Saludo', applies: ['CI', 'CD', 'CP'] },
  { key: 'PRESENTACION', label: 'Presentación', applies: ['CI', 'CD', 'CP'] },
  { key: 'EMPEX', label: 'Mandante', applies: ['CI', 'CD', 'CP'] },
  { key: 'ENCARGO', label: 'Emp. Externa', applies: ['CI', 'CD', 'CP'] },
  { key: 'GRABADO', label: 'Aviso Grabado', applies: ['CD', 'CP'] },
  { key: 'TITULAR', label: 'Titular', applies: ['CI', 'CD', 'CP'] },
  { key: 'FAMILIAR', label: 'Familiar', applies: ['CI'] },
  { key: 'CORDIALIDAD', label: 'Cordialidad', applies: ['CI', 'CD', 'CP'] },
  { key: 'RECADO', label: 'Recado', applies: ['CI'] },
  { key: 'INFORMACION', label: 'Información', applies: ['CD', 'CP'] },
  { key: 'MOTIVO', label: 'Sondeo Motivo', applies: ['CD', 'CP'] },
  { key: 'OFERTA', label: 'Oferta', applies: ['CD', 'CP'] },
  { key: 'CANALES', label: 'Canales', applies: ['CD', 'CP'] },
  { key: 'COPA', label: 'COPA %', applies: ['CP'] },
  { key: 'DUDAS', label: 'Dudas', applies: ['CP'] },
  { key: 'CIERRE', label: 'Cierre', applies: ['CI', 'CD', 'CP'] },
];

const MOT_ITEMS = [
  { key: 'CESANTE', label: 'Cesante' },
  { key: 'ILIQUIDEZ', label: 'Iliquidez' },
  { key: 'SOBREENDEUDADO', label: 'Sobreendeudado' },
  { key: 'ENFERMEDAD', label: 'Enfermedad' },
  { key: 'DESCONOCE', label: 'Desconoce' },
  { key: 'SINIESTRO', label: 'Siniestro' },
  { key: 'FUERA PAIS', label: 'Fuera País' },
  { key: 'OLVIDO', label: 'Olvido' },
  { key: 'FALLECIDO', label: 'Fallecido' },
  { key: 'CATASTROFE', label: 'Catástrofe' },
  { key: 'NO QUIERE', label: 'No Quiere' },
];

const EMO_ITEMS = [
  { key: 'postura_colab_pct', label: 'Postura Colab.', mode: 'normal' },
  { key: 'postura_neutra_pct', label: 'Postura Neutra', mode: 'normal' },
  { key: 'postura_evasiva_pct', label: 'Postura Evasiva', mode: 'lower_better' },
  { key: 'postura_tensa_pct', label: 'Postura Tensa', mode: 'lower_better' },
  { key: 'empatia_pct', label: 'Empatía Ejec.', mode: 'normal' },
  { key: 'COLABORACION', label: 'Colaboración', mode: 'normal' },
  { key: 'ALIVIO', label: 'Alivio', mode: 'normal' },
  { key: 'PREOCUPACION', label: 'Preocupación', mode: 'lower_better' },
  { key: 'SATURACION', label: 'Saturación', mode: 'lower_better' },
  { key: 'EVASION', label: 'Evasión', mode: 'lower_better' },
  { key: 'ENOJO', label: 'Enojo', mode: 'lower_better' },
  { key: 'TRISTEZA', label: 'Tristeza', mode: 'lower_better' },
  { key: 'MIEDO', label: 'Miedo', mode: 'lower_better' },
];

const MATRIX_DOMAINS = [
  {
    id: 'vol',
    title: '📊 Volumen & Audio',
    hdrCls: 'bg-slate-800/70 text-slate-200 border-slate-600/40',
    stickyBg: 'bg-[#1a2234] text-slate-100',
    labelCls: 'text-slate-200 border-l-2 border-slate-500/70',
    vars: [
      { key: 'gestiones', label: 'Gestiones', unit: 'q', heatDomain: null },
      { key: 'cp_pct', label: '% Compromiso (CP)', unit: '%', heatDomain: null },
      { key: 'dur_prom', label: 'Duración Promedio (s)', unit: 's', heatDomain: null },
      { key: 'sustantivas_pct', label: '% Sustantivas (≥30s)', unit: '%', heatDomain: null },
    ],
  },
  {
    id: 'cal',
    title: '🎯 Calidad QA (18 Variables)',
    hdrCls: 'bg-purple-500/20 text-purple-200 border-purple-500/40',
    stickyBg: 'bg-[#211938] text-purple-200',
    labelCls: 'text-purple-200 border-l-2 border-purple-500/75',
    vars: [
      { key: 'calidad', label: 'Calidad QA %', unit: '%', heatDomain: 'calidad', ev: ['/calidad/evidencia', 'FINAL', 'Incumplimientos QA', 'Protocolos omitidos', '#38bdf8'] },
      { key: 'nota_justa', label: 'Nota Justa %', unit: '%', heatDomain: 'calidad' },
      ...CAL_ITEMS.map((c) => ({ key: c.key, label: c.label, unit: '%', heatDomain: 'calidad' })),
    ],
  },
  {
    id: 'risk',
    title: '🚨 Riesgo & Ley 19.628 (11 Variables)',
    hdrCls: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
    stickyBg: 'bg-[#2b1622] text-rose-200',
    labelCls: 'text-rose-200 border-l-2 border-rose-500/75',
    vars: [
      { key: 'riesgo_pct', label: 'Riesgo Global %', unit: '%', heatDomain: 'riesgo' },
      { key: 'incumplimiento', label: 'Ley Cobranza (CI) (q)', unit: 'q', heatDomain: 'riesgo', heatMode: 'count', ev: ['/riesgo/evidencia', 'INCUMPLIMIENTO', 'Ley de Cobranza (CI)', 'Revelación de deuda a tercero', '#ef4444'] },
      { key: 'incumplimiento_pct', label: 'Ley Cobranza (CI) %', unit: '%', heatDomain: 'riesgo' },
      { key: 'reclamo', label: 'Reclamo SERNAC / CMF (q)', unit: 'q', heatDomain: 'riesgo', heatMode: 'count', ev: ['/riesgo/evidencia', 'RECLAMO', 'Amenaza SERNAC / Reclamo', 'Escalamiento regulatorio o cese', '#ef4444'] },
      { key: 'reclamo_pct', label: 'Reclamo SERNAC / CMF %', unit: '%', heatDomain: 'riesgo' },
      { key: 'insulto', label: 'Insulto / Agresión (q)', unit: 'q', heatDomain: 'riesgo', heatMode: 'count', ev: ['/riesgo/evidencia', 'INSULTO', 'Hostilidad y Groserías', 'Lenguaje ofensivo detectado', '#f43f5e'] },
      { key: 'insulto_pct', label: 'Insulto / Agresión %', unit: '%', heatDomain: 'riesgo' },
      { key: 'equivocado', label: 'Equivocado (q)', unit: 'q', heatDomain: 'riesgo', heatMode: 'count' },
      { key: 'equivocado_pct', label: 'Equivocado %', unit: '%', heatDomain: 'riesgo' },
      { key: 'yapago', label: 'Ya Pagó (q)', unit: 'q', heatDomain: 'riesgo', heatMode: 'count' },
      { key: 'yapago_pct', label: 'Ya Pagó %', unit: '%', heatDomain: 'riesgo' },
    ],
  },
  {
    id: 'mot',
    title: '💰 Motivos de No Pago (11 Variables)',
    hdrCls: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    stickyBg: 'bg-[#292014] text-amber-200',
    labelCls: 'text-amber-200 border-l-2 border-amber-500/75',
    vars: MOT_ITEMS.map((m) => ({ key: m.key, label: m.label, unit: '%', heatDomain: 'motivos' })),
  },
  {
    id: 'emo',
    title: '🎭 Clima Emocional & Posturas (15 Variables)',
    hdrCls: 'bg-pink-500/20 text-pink-200 border-pink-500/40',
    stickyBg: 'bg-[#2a1628] text-pink-200',
    labelCls: 'text-pink-200 border-l-2 border-pink-500/75',
    vars: [
      { key: 'contencion_pct', label: 'Contención (Empatía/Tensión) %', title: '% de llamadas con postura tensa donde el ejecutivo aplicó empatía', unit: '%', heatDomain: 'emocional' },
      ...EMO_ITEMS.map((em) => ({ key: em.key, label: em.label, unit: '%', heatDomain: 'emocional', heatMode: em.mode })),
      { key: 'balance_neto', label: 'Balance Emocional Neto', unit: 'signed', heatDomain: 'emocional', heatMode: 'balance' },
    ],
  },
  {
    id: 'ppm',
    title: '⏱️ PPM & Cortes (3 Variables)',
    hdrCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
    stickyBg: 'bg-[#102533] text-cyan-200',
    labelCls: 'text-cyan-200 border-l-2 border-cyan-500/75',
    vars: [
      { key: 'ppm_prom', label: 'Velocidad Vocal (PPM)', unit: 'q', heatDomain: 'ppm' },
      { key: 'fuera_banda_pct', label: '% Fuera de Banda', unit: '%', heatDomain: 'ppm', heatMode: 'corte' },
      { key: 'corte_abrupto_pct', label: '% Corte Abrupto', unit: '%', heatDomain: 'ppm', heatMode: 'corte' },
    ],
  },
  {
    id: 'ia',
    title: '🧠 Auditoría IA Qwen (3 Variables)',
    hdrCls: 'bg-indigo-500/20 text-indigo-200 border-indigo-500/40',
    stickyBg: 'bg-[#181c36] text-indigo-200',
    labelCls: 'text-indigo-200 border-l-2 border-indigo-500/75',
    vars: [
      { key: 'ia_auditadas', label: 'Llamadas Auditadas IA', unit: 'q', heatDomain: null },
      { key: 'ia_nota_prom', label: 'Nota Calidad IA %', unit: '%', heatDomain: 'calidad' },
      { key: 'ia_alertas', label: 'Alertas Críticas IA', unit: 'q', heatDomain: 'riesgo', heatMode: 'count' },
    ],
  },
];

const HEATMAP_STORAGE_KEY = 'tokem_torre_heatmap_v2';

const DEFAULT_HEATMAP_CFG = {
  calidad: { low: 65, high: 80 },      // < low = Rojo | low..high = Amarillo | >= high = Verde
  riesgo: { low: 2, high: 5 },         // <= low = Verde | low..high = Ámbar | >= high = Rojo
  motivos: { low: 2, high: 8 },        // < low = Gris/Suave | low..high = Ámbar | >= high = Naranja intenso
  emocional: { low: 15, high: 40 },    // Contención/Empatía: < low = Fucsia | low..high = Violeta | >= high = Esmeralda
  ppm: { low: 130, high: 165, corteHigh: 40 }, // Óptimo 130-165 = Cyan/Esmeralda | Fuera = Ámbar/Índigo
};

function loadHeatmapCfg() {
  try {
    const raw = localStorage.getItem(HEATMAP_STORAGE_KEY);
    if (!raw) return DEFAULT_HEATMAP_CFG;
    const parsed = JSON.parse(raw);
    return {
      calidad: { ...DEFAULT_HEATMAP_CFG.calidad, ...(parsed.calidad || {}) },
      riesgo: { ...DEFAULT_HEATMAP_CFG.riesgo, ...(parsed.riesgo || {}) },
      motivos: { ...DEFAULT_HEATMAP_CFG.motivos, ...(parsed.motivos || {}) },
      emocional: { ...DEFAULT_HEATMAP_CFG.emocional, ...(parsed.emocional || {}) },
      ppm: { ...DEFAULT_HEATMAP_CFG.ppm, ...(parsed.ppm || {}) },
    };
  } catch {
    return DEFAULT_HEATMAP_CFG;
  }
}

function aggregateMatrizRows(items, label, extra = {}) {
  let gestiones = 0, ci = 0, cd = 0, cp = 0;
  let calNum = 0, justaNum = 0, f1Num = 0, f2Num = 0, f3Num = 0, f4Num = 0, copaNum = 0, copaDen = 0;
  let riesgoNum = 0, inc = 0, rec = 0, ins = 0, eqv = 0, yp = 0;
  let motNum = 0, motDen = 0, durNum = 0, sustNum = 0;
  let contNum = 0, contDen = 0, tensaNum = 0, empNum = 0, balNum = 0;
  let ppmNum = 0, ppmDen = 0, fbNum = 0, caNum = 0;
  let iaAud = 0, iaNotaNum = 0, iaAlert = 0;
  let pColNum = 0, pNeuNum = 0, pEvaNum = 0, emoDen = 0;
  const calSums = {};
  const calDens = {};
  const motSums = {};
  const emoSums = {};

  for (const r of items) {
    const g = Number(r.gestiones || 0);
    if (g <= 0) continue;
    const rCi = Number(r.ci || 0);
    const rCd = Number(r.cd || 0);
    const rCp = Number(r.cp || 0);
    gestiones += g;
    ci += rCi;
    cd += rCd;
    cp += rCp;
    calNum += Number(r.calidad || 0) * g;
    justaNum += Number(r.nota_justa || 0) * g;
    f1Num += Number(r.f1 || 0) * g;
    f2Num += Number(r.f2 || 0) * g;
    f3Num += Number(r.f3 || 0) * g;
    f4Num += Number(r.f4 || 0) * g;
    for (const c of CAL_ITEMS) {
      const val = r[c.key];
      if (val === null || val === undefined || !Number.isFinite(Number(val))) continue;
      let w = 0;
      if (c.applies.includes('CI')) w += rCi;
      if (c.applies.includes('CD')) w += rCd;
      if (c.applies.includes('CP')) w += rCp;
      if (w <= 0) w = g; // fallback si no hay desglose CI/CD/CP (ej. filas planas sin código)
      if (c.applies.length === 1 && c.applies[0] === 'CP' && rCp === 0) continue;
      if (c.applies.length === 1 && c.applies[0] === 'CI' && rCi === 0) continue;
      if (c.applies.length === 2 && !c.applies.includes('CI') && (rCd + rCp) === 0) continue;
      calSums[c.key] = (calSums[c.key] || 0) + Number(val) * w;
      calDens[c.key] = (calDens[c.key] || 0) + w;
    }
    if (rCp > 0) { copaNum += Number(r.copa || 0) * rCp; copaDen += rCp; }
    riesgoNum += Number(r.riesgo_pct || 0) * g;
    inc += Number(r.incumplimiento || 0);
    rec += Number(r.reclamo || 0);
    ins += Number(r.insulto || 0);
    eqv += Number(r.equivocado || 0);
    yp += Number(r.yapago || 0);
    const cdcp = rCd + rCp;
    if (cdcp > 0) {
      motNum += Number(r.motivos_pct || 0) * cdcp;
      motDen += cdcp;
      for (const m of MOT_ITEMS) {
        if (r[m.key] !== null && r[m.key] !== undefined) {
          motSums[m.key] = (motSums[m.key] || 0) + Number(r[m.key]) * cdcp;
        }
      }
      emoDen += cdcp;
      pColNum += Number(r.postura_colab_pct || 0) * cdcp;
      pNeuNum += Number(r.postura_neutra_pct || 0) * cdcp;
      pEvaNum += Number(r.postura_evasiva_pct || 0) * cdcp;
      tensaNum += Number(r.postura_tensa_pct || 0) * cdcp;
      empNum += Number(r.empatia_pct || 0) * cdcp;
      balNum += Number(r.balance_neto || 0) * cdcp;
      for (const em of EMO_ITEMS) {
        if (!em.key.startsWith('postura_') && em.key !== 'empatia_pct' && r[em.key] !== null && r[em.key] !== undefined) {
          emoSums[em.key] = (emoSums[em.key] || 0) + Number(r[em.key]) * cdcp;
        }
      }
    }
    durNum += Number(r.dur_prom || 0) * g;
    sustNum += Number(r.sustantivas_pct || 0) * g;
    if (r.contencion_pct !== null && r.contencion_pct !== undefined) {
      contNum += Number(r.contencion_pct) * (cdcp || g);
      contDen += (cdcp || g);
    }
    if (Number(r.ppm_prom || 0) > 0) { ppmNum += Number(r.ppm_prom) * g; ppmDen += g; }
    fbNum += Number(r.fuera_banda_pct || 0) * g;
    caNum += Number(r.corte_abrupto_pct || 0) * g;
    const aud = Number(r.ia_auditadas || 0);
    iaAud += aud;
    if (aud > 0) iaNotaNum += Number(r.ia_nota_prom || 0) * aud;
    iaAlert += Number(r.ia_alertas || 0);
  }

  const div = (n, d, dec = 1) => (d > 0 ? Number((n / d).toFixed(dec)) : 0);
  const calidad = div(calNum, gestiones);
  const riesgo_pct = div(riesgoNum, gestiones, 2);
  const contencion_pct = contDen > 0 ? div(contNum, contDen) : null;
  const corte_abrupto_pct = div(caNum, gestiones);

  const alertas = [];
  if (inc > 0) alertas.push({ code: 'LEY', label: `Ley (${inc})`, sev: 'crit' });
  if (rec > 0) alertas.push({ code: 'SERNAC', label: `SERNAC (${rec})`, sev: 'crit' });
  if (ins > 0) alertas.push({ code: 'INSULTO', label: `Insulto (${ins})`, sev: 'warn' });
  if (calidad < 65) alertas.push({ code: 'QA', label: `QA ${calidad}%`, sev: 'crit' });
  if (riesgo_pct >= 5) alertas.push({ code: 'RIESGO', label: `Riesgo ${riesgo_pct}%`, sev: 'crit' });
  if (corte_abrupto_pct >= 45) alertas.push({ code: 'CORTES', label: `Corte ${corte_abrupto_pct}%`, sev: 'warn' });
  if (contencion_pct !== null && contencion_pct < 15) alertas.push({ code: 'CONT', label: `Cont. ${contencion_pct}%`, sev: 'warn' });
  if (iaAlert > 0) alertas.push({ code: 'IA', label: `IA (${iaAlert})`, sev: 'crit' });

  const extraAgg = {};
  for (const c of CAL_ITEMS) {
    extraAgg[c.key] = (calDens[c.key] || 0) > 0 ? div(calSums[c.key] || 0, calDens[c.key]) : null;
  }
  for (const m of MOT_ITEMS) {
    extraAgg[m.key] = motDen > 0 ? div(motSums[m.key] || 0, motDen) : null;
  }
  for (const em of EMO_ITEMS) {
    if (!em.key.startsWith('postura_') && em.key !== 'empatia_pct') {
      extraAgg[em.key] = emoDen > 0 ? div(emoSums[em.key] || 0, emoDen) : null;
    }
  }

  return {
    entidad: label,
    ...extra,
    ...extraAgg,
    gestiones,
    ci,
    cd,
    cp,
    cp_pct: div(cp * 100, gestiones),
    dur_prom: div(durNum, gestiones),
    sustantivas_pct: div(sustNum, gestiones),
    calidad,
    nota_justa: div(justaNum, gestiones),
    f1: div(f1Num, gestiones),
    f2: div(f2Num, gestiones),
    f3: div(f3Num, gestiones),
    f4: div(f4Num, gestiones),
    copa: div(copaNum, copaDen),
    riesgo_pct,
    incumplimiento: inc,
    reclamo: rec,
    insulto: ins,
    equivocado: eqv,
    yapago: yp,
    incumplimiento_pct: div(inc * 100, gestiones, 2),
    reclamo_pct: div(rec * 100, gestiones, 2),
    insulto_pct: div(ins * 100, gestiones, 2),
    equivocado_pct: div(eqv * 100, gestiones, 2),
    yapago_pct: div(yp * 100, gestiones, 2),
    motivos_pct: div(motNum, motDen),
    top_motivo: items.find((x) => x.top_motivo && x.top_motivo !== '—')?.top_motivo || '—',
    contencion_pct,
    postura_colab_pct: emoDen > 0 ? div(pColNum, emoDen) : null,
    postura_neutra_pct: emoDen > 0 ? div(pNeuNum, emoDen) : null,
    postura_evasiva_pct: emoDen > 0 ? div(pEvaNum, emoDen) : null,
    postura_tensa_pct: emoDen > 0 ? div(tensaNum, emoDen) : null,
    empatia_pct: emoDen > 0 ? div(empNum, emoDen) : null,
    balance_neto: emoDen > 0 ? div(balNum, emoDen) : null,
    ppm_prom: ppmDen > 0 ? Math.round(ppmNum / ppmDen) : 0,
    fuera_banda_pct: div(fbNum, gestiones),
    corte_abrupto_pct,
    ia_auditadas: iaAud,
    ia_nota_prom: div(iaNotaNum, iaAud),
    ia_alertas: iaAlert,
    alertas,
    alertas_criticas: alertas.filter((a) => a.sev === 'crit').length,
    alertas_total: alertas.length,
  };
}

export default function TorreControl({
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
  onInvestigate,
}) {
  const { isLight } = useTheme();
  const [data, setData] = useState(null);
  const [matrizRows, setMatrizRows] = useState([]);
  const [groupBy, setGroupBy] = useState('jerarquia'); // 'jerarquia' | 'ejecutivo' | 'empresa'
  const [colGroup, setColGroup] = useState('todo'); // 'todo' | 'calidad' | 'riesgo' | 'resto'
  const [transposed, setTransposed] = useState(true);
  const [compactMode, setCompactMode] = useState(true);
  const [heatmapEnabled, setHeatmapEnabled] = useState(true);
  const [heatLevelFilter, setHeatLevelFilter] = useState('all'); // 'all' | 'issues' | 'low' | 'mid' | 'high'
  const [showHeatmapCfg, setShowHeatmapCfg] = useState(false);
  const [heatmapCfg, setHeatmapCfg] = useState(loadHeatmapCfg);
  const [collapsedDomains, setCollapsedDomains] = useState({
    cal: false, risk: false, mot: false, emo: false, ppm: false, ia: false,
  });
  const [expandedEmp, setExpandedEmp] = useState(() => new Set());
  const [expandedEje, setExpandedEje] = useState(() => new Set());
  const [alertFilter, setAlertFilter] = useState('todas'); // 'todas' | 'criticas' | 'con_alerta'
  const [searchRow, setSearchRow] = useState('');
  const [sortCfg, setSortCfg] = useState({ key: 'alertas_criticas', dir: 'desc' });
  const [loading, setLoading] = useState(true);
  const [loadingMatriz, setLoadingMatriz] = useState(true);
  const [sevFilter, setSevFilter] = useState('TODAS');
  const [exportingPdf, setExportingPdf] = useState(false);

  const [evidenciaModal, setEvidenciaModal] = useState({
    open: false,
    endpoint: '/riesgo/evidencia',
    tipo: 'FINAL',
    title: '',
    subtitle: '',
    accentColor: '#ef4444',
    empsOverride: null,
    ejesOverride: null,
  });

  const dominiosRef = useRef(null);
  const incidenciasRef = useRef(null);
  const focosRef = useRef(null);

  const empsKey = (empsSel || []).join(',');
  const ejesKey = (ejesSel || []).join(',');
  const contKey = (contSel || []).join(',');

  useEffect(() => {
    let mounted = true;
    const loadTorre = async () => {
      setLoading(true);
      try {
        const params = {};
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsKey) params.empresas = empsKey;
        if (ejesKey) params.ejecutivos = ejesKey;
        if (contKey) params.contactos = contKey;

        const res = await api.get('/torre-control', { params });
        if (mounted) setData(res.data);
      } catch (e) {
        console.error('Error cargando Torre de Control:', e);
        if (mounted) setData(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadTorre();
    return () => { mounted = false; };
  }, [fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  useEffect(() => {
    let mounted = true;
    const loadMatriz = async () => {
      setLoadingMatriz(true);
      try {
        const params = { groupBy };
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsKey) params.empresas = empsKey;
        if (ejesKey) params.ejecutivos = ejesKey;
        if (contKey) params.contactos = contKey;

        const res = await api.get('/torre-control/matriz', { params });
        if (mounted) setMatrizRows(res.data?.rows || []);
      } catch (e) {
        console.error('Error cargando matriz gigante:', e);
        if (mounted) setMatrizRows([]);
      } finally {
        if (mounted) setLoadingMatriz(false);
      }
    };
    loadMatriz();
    return () => { mounted = false; };
  }, [groupBy, fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  useEffect(() => {
    try {
      localStorage.setItem(HEATMAP_STORAGE_KEY, JSON.stringify(heatmapCfg));
    } catch {
      // ignore storage errors
    }
  }, [heatmapCfg]);

  const updateHeatCut = (dom, field, val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return;
    setHeatmapCfg((prev) => ({
      ...prev,
      [dom]: { ...prev[dom], [field]: num },
    }));
  };

  const toggleDomain = (key) => {
    setCollapsedDomains((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getHeatTier = useCallback((domain, val, mode = 'normal') => {
    if (!domain || val === null || val === undefined || !Number.isFinite(Number(val))) return null;
    const v = Number(val);

    if (domain === 'calidad') {
      const { low, high } = heatmapCfg.calidad;
      if (v < low) return 'low';
      if (v < high) return 'mid';
      return 'high';
    }
    if (domain === 'riesgo') {
      if (mode === 'count') {
        if (v >= 3) return 'low';
        if (v > 0) return 'mid';
        return 'high';
      }
      const { low, high } = heatmapCfg.riesgo;
      if (v >= high) return 'low';
      if (v > low) return 'mid';
      return 'high';
    }
    if (domain === 'motivos') {
      const { low, high } = heatmapCfg.motivos;
      if (v >= high) return 'low';
      if (v >= low) return 'mid';
      return 'high';
    }
    if (domain === 'emocional') {
      const { low, high } = heatmapCfg.emocional;
      if (mode === 'lower_better') {
        if (v >= high) return 'low';
        if (v >= low) return 'mid';
        return 'high';
      }
      if (mode === 'balance') {
        if (v < 0) return 'low';
        if (v < 10) return 'mid';
        return 'high';
      }
      if (v < low) return 'low';
      if (v < high) return 'mid';
      return 'high';
    }
    if (domain === 'ppm') {
      const { low, high, corteHigh } = heatmapCfg.ppm;
      if (mode === 'corte') {
        if (v >= corteHigh) return 'low';
        if (v >= corteHigh / 2) return 'mid';
        return 'high';
      }
      if (v <= 0) return null;
      return (v >= low && v <= high) ? 'high' : 'low';
    }
    return null;
  }, [heatmapCfg]);

  const getHeatStyle = useCallback((domain, val, mode = 'normal') => {
    if (!heatmapEnabled || val === null || val === undefined || !Number.isFinite(Number(val))) return {};
    const v = Number(val);

    if (domain === 'calidad') {
      const { low, high } = heatmapCfg.calidad;
      if (isLight) {
        if (v < low) return { backgroundColor: 'rgba(244, 63, 94, 0.14)', color: '#9f1239', borderLeft: '3px solid #e11d48', fontWeight: 700 };
        if (v < high) return { backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#92400e', borderLeft: '3px solid #d97706', fontWeight: 700 };
        return { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#065f46', borderLeft: '3px solid #059669', fontWeight: 700 };
      }
      if (v < low) return { backgroundColor: 'rgba(244, 63, 94, 0.22)', color: '#fecdd3', borderLeft: '2px solid rgba(244, 63, 94, 0.7)' };
      if (v < high) return { backgroundColor: 'rgba(245, 158, 11, 0.18)', color: '#fde68a', borderLeft: '2px solid rgba(245, 158, 11, 0.65)' };
      return { backgroundColor: 'rgba(16, 185, 129, 0.18)', color: '#6ee7b7', borderLeft: '2px solid rgba(16, 185, 129, 0.65)' };
    }

    if (domain === 'riesgo') {
      if (mode === 'count') {
        if (isLight) {
          if (v >= 3) return { backgroundColor: 'rgba(239, 68, 68, 0.16)', color: '#991b1b', borderLeft: '3px solid #dc2626', fontWeight: 700 };
          if (v > 0) return { backgroundColor: 'rgba(249, 115, 22, 0.15)', color: '#9a3412', borderLeft: '3px solid #ea580c', fontWeight: 700 };
          return { backgroundColor: '#f8fafc', color: '#64748b' };
        }
        if (v >= 3) return { backgroundColor: 'rgba(239, 68, 68, 0.26)', color: '#fecaca', borderLeft: '2px solid rgba(239, 68, 68, 0.8)' };
        if (v > 0) return { backgroundColor: 'rgba(249, 115, 22, 0.18)', color: '#fed7aa', borderLeft: '2px solid rgba(249, 115, 22, 0.65)' };
        return { backgroundColor: 'rgba(15, 23, 42, 0.3)', color: '#64748b' };
      }
      const { low, high } = heatmapCfg.riesgo;
      if (isLight) {
        if (v >= high) return { backgroundColor: 'rgba(239, 68, 68, 0.16)', color: '#991b1b', borderLeft: '3px solid #dc2626', fontWeight: 700 };
        if (v > low) return { backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#92400e', borderLeft: '3px solid #d97706', fontWeight: 700 };
        return { backgroundColor: 'rgba(20, 184, 166, 0.12)', color: '#115e59', borderLeft: '3px solid #0d9488' };
      }
      if (v >= high) return { backgroundColor: 'rgba(239, 68, 68, 0.25)', color: '#fecaca', borderLeft: '2px solid rgba(239, 68, 68, 0.75)' };
      if (v > low) return { backgroundColor: 'rgba(245, 158, 11, 0.18)', color: '#fde68a', borderLeft: '2px solid rgba(245, 158, 11, 0.65)' };
      return { backgroundColor: 'rgba(20, 184, 166, 0.14)', color: '#99f6e4', borderLeft: '2px solid rgba(20, 184, 166, 0.5)' };
    }

    if (domain === 'motivos') {
      const { low, high } = heatmapCfg.motivos;
      if (isLight) {
        if (v >= high) return { backgroundColor: 'rgba(234, 88, 12, 0.15)', color: '#9a3412', borderLeft: '3px solid #ea580c', fontWeight: 700 };
        if (v >= low) return { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#92400e', borderLeft: '3px solid #d97706' };
        return { backgroundColor: 'rgba(99, 102, 241, 0.08)', color: '#3730a3', borderLeft: '3px solid #6366f1' };
      }
      if (v >= high) return { backgroundColor: 'rgba(234, 88, 12, 0.24)', color: '#fed7aa', borderLeft: '2px solid rgba(234, 88, 12, 0.75)' };
      if (v >= low) return { backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#fde68a', borderLeft: '2px solid rgba(245, 158, 11, 0.6)' };
      return { backgroundColor: 'rgba(99, 102, 241, 0.10)', color: '#c7d2fe', borderLeft: '2px solid rgba(99, 102, 241, 0.35)' };
    }

    if (domain === 'emocional') {
      const { low, high } = heatmapCfg.emocional;
      if (mode === 'lower_better') {
        if (isLight) {
          if (v >= high) return { backgroundColor: 'rgba(236, 72, 153, 0.14)', color: '#9d174d', borderLeft: '3px solid #db2777', fontWeight: 700 };
          if (v >= low) return { backgroundColor: 'rgba(168, 85, 247, 0.12)', color: '#6b21a8', borderLeft: '3px solid #9333ea' };
          return { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#065f46', borderLeft: '3px solid #059669', fontWeight: 700 };
        }
        if (v >= high) return { backgroundColor: 'rgba(236, 72, 153, 0.24)', color: '#fbcfe8', borderLeft: '2px solid rgba(236, 72, 153, 0.75)' };
        if (v >= low) return { backgroundColor: 'rgba(168, 85, 247, 0.18)', color: '#e9d5ff', borderLeft: '2px solid rgba(168, 85, 247, 0.6)' };
        return { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#a7f3d0', borderLeft: '2px solid rgba(16, 185, 129, 0.45)' };
      }
      if (mode === 'balance') {
        if (isLight) {
          if (v < 0) return { backgroundColor: 'rgba(236, 72, 153, 0.14)', color: '#9d174d', borderLeft: '3px solid #db2777', fontWeight: 700 };
          if (v < 10) return { backgroundColor: 'rgba(168, 85, 247, 0.12)', color: '#6b21a8', borderLeft: '3px solid #9333ea' };
          return { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#065f46', borderLeft: '3px solid #059669', fontWeight: 700 };
        }
        if (v < 0) return { backgroundColor: 'rgba(236, 72, 153, 0.22)', color: '#fbcfe8', borderLeft: '2px solid rgba(236, 72, 153, 0.7)' };
        if (v < 10) return { backgroundColor: 'rgba(168, 85, 247, 0.16)', color: '#e9d5ff', borderLeft: '2px solid rgba(168, 85, 247, 0.5)' };
        return { backgroundColor: 'rgba(16, 185, 129, 0.18)', color: '#6ee7b7', borderLeft: '2px solid rgba(16, 185, 129, 0.65)' };
      }
      if (isLight) {
        if (v < low) return { backgroundColor: 'rgba(236, 72, 153, 0.14)', color: '#9d174d', borderLeft: '3px solid #db2777', fontWeight: 700 };
        if (v < high) return { backgroundColor: 'rgba(168, 85, 247, 0.12)', color: '#6b21a8', borderLeft: '3px solid #9333ea' };
        return { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#065f46', borderLeft: '3px solid #059669', fontWeight: 700 };
      }
      if (v < low) return { backgroundColor: 'rgba(236, 72, 153, 0.22)', color: '#fbcfe8', borderLeft: '2px solid rgba(236, 72, 153, 0.7)' };
      if (v < high) return { backgroundColor: 'rgba(168, 85, 247, 0.18)', color: '#e9d5ff', borderLeft: '2px solid rgba(168, 85, 247, 0.6)' };
      return { backgroundColor: 'rgba(16, 185, 129, 0.18)', color: '#6ee7b7', borderLeft: '2px solid rgba(16, 185, 129, 0.65)' };
    }

    if (domain === 'ppm') {
      const { low, high, corteHigh } = heatmapCfg.ppm;
      if (mode === 'corte') {
        if (isLight) {
          if (v >= corteHigh) return { backgroundColor: 'rgba(244, 63, 94, 0.14)', color: '#9f1239', borderLeft: '3px solid #e11d48', fontWeight: 700 };
          if (v >= corteHigh / 2) return { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#075985', borderLeft: '3px solid #0284c7' };
          return { backgroundColor: 'rgba(6, 182, 212, 0.07)', color: '#334155' };
        }
        if (v >= corteHigh) return { backgroundColor: 'rgba(244, 63, 94, 0.22)', color: '#fecdd3', borderLeft: '2px solid rgba(244, 63, 94, 0.7)' };
        if (v >= corteHigh / 2) return { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#bae6fd', borderLeft: '2px solid rgba(56, 189, 248, 0.5)' };
        return { backgroundColor: 'rgba(6, 182, 212, 0.08)', color: '#94a3b8' };
      }
      if (v <= 0) return {};
      if (isLight) {
        if (v >= low && v <= high) return { backgroundColor: 'rgba(6, 182, 212, 0.14)', color: '#155e75', borderLeft: '3px solid #0891b2', fontWeight: 700 };
        return { backgroundColor: 'rgba(99, 102, 241, 0.14)', color: '#3730a3', borderLeft: '3px solid #4f46e5', fontWeight: 700 };
      }
      if (v >= low && v <= high) return { backgroundColor: 'rgba(6, 182, 212, 0.18)', color: '#a5f3fc', borderLeft: '2px solid rgba(6, 182, 212, 0.65)' };
      return { backgroundColor: 'rgba(99, 102, 241, 0.20)', color: '#c7d2fe', borderLeft: '2px solid rgba(99, 102, 241, 0.65)' };
    }

    return {};
  }, [heatmapEnabled, heatmapCfg, isLight]);

  const toggleSort = useCallback((key) => {
    setSortCfg((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  }, []);

  const hierarchyTree = useMemo(() => {
    if (groupBy !== 'jerarquia') return [];
    const q = searchRow.trim().toLowerCase();
    const empMap = new Map();

    for (const r of matrizRows) {
      const emp = r.empresa || 'SIN EMPRESA';
      const eje = r.ejecutivo || 'SIN EJECUTIVO';
      if (q && !emp.toLowerCase().includes(q) && !eje.toLowerCase().includes(q) && !String(r.contacto || '').toLowerCase().includes(q)) {
        continue;
      }
      if (!empMap.has(emp)) empMap.set(emp, new Map());
      const ejeMap = empMap.get(emp);
      if (!ejeMap.has(eje)) ejeMap.set(eje, []);
      ejeMap.get(eje).push(r);
    }

    const { key, dir } = sortCfg;
    const cmp = (a, b) => {
      const av = a[key], bv = b[key];
      if (typeof av === 'string' && typeof bv === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av ?? -999999) - Number(bv ?? -999999) : Number(bv ?? -999999) - Number(av ?? -999999);
    };

    const empNodes = [];
    for (const [empName, ejeMap] of empMap.entries()) {
      const ejeNodes = [];
      const allEmpLeafs = [];
      for (const [ejeName, contLeafs] of ejeMap.entries()) {
        const sortedConts = [...contLeafs].sort((a, b) => b.gestiones - a.gestiones);
        const ejeSummary = aggregateMatrizRows(sortedConts, ejeName, { empresa: empName, ejecutivo: ejeName, level: 'eje' });
        ejeNodes.push({ summary: ejeSummary, children: sortedConts });
        allEmpLeafs.push(...sortedConts);
      }
      ejeNodes.sort((a, b) => cmp(a.summary, b.summary));
      const empSummary = aggregateMatrizRows(allEmpLeafs, empName, { empresa: empName, level: 'emp' });
      if (alertFilter === 'criticas' && empSummary.alertas_criticas <= 0) continue;
      if (alertFilter === 'con_alerta' && empSummary.alertas_total <= 0) continue;
      empNodes.push({ summary: empSummary, children: ejeNodes });
    }
    empNodes.sort((a, b) => cmp(a.summary, b.summary));
    return empNodes;
  }, [groupBy, matrizRows, searchRow, alertFilter, sortCfg]);

  const matrizFiltrada = useMemo(() => {
    const q = searchRow.trim().toLowerCase();
    let list = [...matrizRows];
    if (q) list = list.filter((r) => String(r.entidad || '').toLowerCase().includes(q));
    if (alertFilter === 'criticas') list = list.filter((r) => r.alertas_criticas > 0);
    else if (alertFilter === 'con_alerta') list = list.filter((r) => r.alertas_total > 0);

    const { key, dir } = sortCfg;
    list.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === 'string' && typeof bv === 'string') {
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const an = Number(av ?? -999999);
      const bn = Number(bv ?? -999999);
      return dir === 'asc' ? an - bn : bn - an;
    });
    return list;
  }, [matrizRows, searchRow, alertFilter, sortCfg]);

  const handleExportMatrizCsv = useCallback(() => {
    if (!matrizFiltrada.length) return;
    const headers = [
      'Rank', groupBy === 'empresa' ? 'Empresa' : 'Ejecutivo', 'Alertas_Criticas', 'Alertas',
      'Gestiones', 'CI', 'CD', 'CP', '%CP', 'Dur_Prom_s', '%Sustantivas',
      'Calidad_QA_%', 'Nota_Justa_%', 'F1_%', 'F2_%', 'F3_%', 'F4_%', 'COPA_%',
      'Riesgo_%', 'Ley_Cobranza', 'SERNAC', 'Insulto', 'Equivocado', 'Ya_Pago',
      'Motivos_%', 'Top_Motivo', 'Contencion_%', 'Postura_Tensa_%', 'Empatia_%', 'Balance_Neto',
      'PPM', '%Fuera_Banda', '%Corte_Abrupto', 'IA_Auditadas', 'Nota_IA_%', 'Alertas_IA'
    ];
    const lines = [
      headers.join(','),
      ...matrizFiltrada.map((row, idx) => [
        idx + 1,
        `"${String(row.entidad).replace(/"/g, '""')}"`,
        row.alertas_criticas,
        `"${(row.alertas || []).map((a) => a.label).join(' | ')}"`,
        row.gestiones, row.ci, row.cd, row.cp, row.cp_pct, row.dur_prom, row.sustantivas_pct,
        row.calidad, row.nota_justa, row.f1, row.f2, row.f3, row.f4, row.copa,
        row.riesgo_pct, row.incumplimiento, row.reclamo, row.insulto, row.equivocado, row.yapago,
        row.motivos_pct, `"${row.top_motivo}"`, row.contencion_pct ?? '', row.postura_tensa_pct, row.empatia_pct, row.balance_neto,
        row.ppm_prom, row.fuera_banda_pct, row.corte_abrupto_pct, row.ia_auditadas, row.ia_nota_prom, row.ia_alertas
      ].join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_Matriz_Control_${groupBy}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [matrizFiltrada, groupBy]);

  const incidenciasFiltradas = useMemo(() => {
    const list = data?.incidencias || [];
    if (sevFilter === 'TODAS') return list;
    return list.filter((i) => i.severidad === sevFilter);
  }, [data, sevFilter]);

  const sevCounts = useMemo(() => {
    const list = data?.incidencias || [];
    return {
      TODAS: list.length,
      CRITICA: list.filter((i) => i.severidad === 'CRITICA').length,
      ALTA: list.filter((i) => i.severidad === 'ALTA').length,
      ATENCION: list.filter((i) => i.severidad === 'ATENCION').length,
    };
  }, [data]);

  const handleExportPdf = useCallback(async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    try {
      const r = data.resumen || {};
      const d = data.dominios || {};
      const periodoTxt = fechaInicio && fechaFin ? `${fechaInicio} al ${fechaFin}` : 'Histórico Completo';
      const metaItems = [
        ['Período Analizado', periodoTxt],
        ['Alcance Auditado', `${Number(r.total_gestiones || 0).toLocaleString('es-CL')} gestiones (CI ${r.ci} · CD ${r.cd} · CP ${r.cp})`],
        ['Calidad QA & COPA', `QA ${d.calidad?.final_pct ?? 0}% (Justa ${d.calidad?.nota_justa_pct ?? 0}%) · COPA ${d.calidad?.copa_pct ?? 0}%`],
        ['Riesgo & Compliance', `${d.riesgo?.riesgo_pct ?? 0}% (${d.riesgo?.incumplimiento ?? 0} Ley · ${d.riesgo?.reclamo ?? 0} SERNAC)`],
        ['Clima, Ritmo & Cortes', `Contención ${d.emocional?.contencion_pct ?? '—'}% · ${d.ppm_corte?.ppm_prom ?? 0} PPM · Corte ${d.ppm_corte?.corte_abrupto_pct ?? 0}%`],
        ['Incidencias Activas', `${sevCounts.TODAS} focos detectados (${sevCounts.CRITICA} críticas · ${sevCounts.ALTA} altas)`],
      ];
      await exportTorreControlPdf({
        metaItems,
        refs: { dominiosRef, incidenciasRef, focosRef },
      });
    } finally {
      setExportingPdf(false);
    }
  }, [data, exportingPdf, fechaInicio, fechaFin, sevCounts]);

  const r = data?.resumen || {};
  const d = data?.dominios || {};

  const modalEmps = useMemo(
    () => (evidenciaModal.empsOverride ? evidenciaModal.empsOverride : empsSel),
    [evidenciaModal.empsOverride, empsSel]
  );
  const modalEjes = useMemo(
    () => (evidenciaModal.ejesOverride ? evidenciaModal.ejesOverride : ejesSel),
    [evidenciaModal.ejesOverride, ejesSel]
  );

  const openEntityEvidence = (row, endpoint, tipo, title, subtitle, accentColor = '#ef4444') => {
    const label = row.contacto
      ? `${row.empresa} · ${row.ejecutivo} (${row.contacto})`
      : (row.ejecutivo ? `${row.empresa} · ${row.ejecutivo}` : row.entidad);
    setEvidenciaModal({
      open: true,
      endpoint,
      tipo,
      title: `${title} — ${label}`,
      subtitle,
      accentColor,
      empsOverride: groupBy === 'jerarquia' ? (row.empresa ? [row.empresa] : null) : (groupBy === 'empresa' ? [row.entidad] : null),
      ejesOverride: groupBy === 'jerarquia' ? (row.ejecutivo ? [row.ejecutivo] : null) : (groupBy === 'ejecutivo' ? [row.entidad] : null),
    });
  };

  const showCal = colGroup === 'todo' || colGroup === 'calidad';
  const showRisk = colGroup === 'todo' || colGroup === 'riesgo';
  const showRest = colGroup === 'todo' || colGroup === 'resto';

  const padCell = compactMode ? 'py-1.5 px-0.5 text-center' : 'py-2.5 px-2';
  const metricColCls = compactMode
    ? 'w-[42px] min-w-[42px] max-w-[42px]'
    : 'w-[68px] min-w-[68px] max-w-[68px]';
  const padHead = compactMode ? 'py-1 px-0.5 text-[9px]' : 'py-2.5 px-2 text-[10px]';

  const ThSort = ({ colKey, label, align = 'right', cls = '', isMetric = true }) => (
    <th
      onClick={() => toggleSort(colKey)}
      className={`${padHead} ${isMetric ? metricColCls : ''} font-black uppercase tracking-tight cursor-pointer select-none whitespace-nowrap hover:text-white transition-colors ${
        compactMode && isMetric ? 'h-[96px] align-bottom relative' : (align === 'left' ? 'text-left' : 'text-right')
      } ${cls}`}
    >
      {compactMode && isMetric ? (
        <div className="relative w-full h-full flex items-end justify-center">
          <span
            className="inline-block whitespace-nowrap pointer-events-none text-[9px] leading-none"
            style={{
              position: 'absolute',
              bottom: '6px',
              left: '50%',
              transform: 'rotate(-45deg)',
              transformOrigin: 'bottom left',
            }}
          >
            {label}{sortCfg.key === colKey ? (sortCfg.dir === 'desc' ? ' ▼' : ' ▲') : ''}
          </span>
        </div>
      ) : (
        <>{label}{sortCfg.key === colKey ? (sortCfg.dir === 'desc' ? '▼' : '▲') : ''}</>
      )}
    </th>
  );

  const DomainGroupTh = ({ colSpan, collapsed, onClick, title, label, collapsedLabel, cls }) => (
    <th
      colSpan={colSpan}
      onClick={onClick}
      title={title}
      className={`py-1.5 px-1 text-center cursor-pointer select-none relative ${
        collapsed && compactMode ? `${metricColCls} h-[68px] align-bottom` : ''
      } ${cls}`}
    >
      {collapsed && compactMode ? (
        <div className="relative w-full h-full flex items-end justify-center">
          <span
            className="inline-block whitespace-nowrap pointer-events-none text-[9px] font-black leading-none"
            style={{
              position: 'absolute',
              bottom: '6px',
              left: '50%',
              transform: 'rotate(-45deg)',
              transformOrigin: 'bottom left',
            }}
          >
            {collapsedLabel}
          </span>
        </div>
      ) : (
        label
      )}
    </th>
  );

  return (
    <div className="space-y-6 font-['Montserrat'] text-white pb-14">
      {/* CABECERA COMPACTA DE TORRE DE CONTROL */}
      <div className="bg-[#141d2f]/90 backdrop-blur-md border border-cyan-500/25 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <AppleEmoji emoji="🛡️" className="w-9 h-9" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                Matriz Maestra de Control Total
              </span>
              {sevCounts.CRITICA > 0 && (
                <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-500/45 animate-pulse">
                  {sevCounts.CRITICA} Incidencias Críticas
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Torre de Control General &amp; Matriz de Alertas
            </h2>
            {data && (
              <p className="text-xs text-slate-400">
                Alcance: <b className="text-white">{Number(r.total_gestiones || 0).toLocaleString('es-CL')}</b> gestiones ·{' '}
                <b className="text-cyan-300">{r.carteras_activas}</b> carteras ·{' '}
                <b className="text-emerald-300">{r.ejecutivos_activos}</b> ejecutivos ·{' '}
                Sustantivas (&ge;30s): <b className="text-white">{r.sustantivas_pct}%</b> · Duración prom: <b className="text-white">{r.dur_prom_seg}s</b>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!matrizFiltrada.length}
            onClick={handleExportMatrizCsv}
            className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-emerald-500/50 text-gray-200 border border-white/10 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Sábana Matriz CSV</span>
          </button>
          <button
            type="button"
            disabled={!data || exportingPdf}
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 text-cyan-200 border border-cyan-400/40 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📑'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando Infografía...' : 'Infografía PDF'}</span>
          </button>
        </div>
      </div>

      {/* MINI TARJETAS RESUMEN 8 DOMINIOS SOBRE LA TABLA */}
      {!loading && data && (
        <div ref={dominiosRef} className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
          {[
            { id: 'calidad', title: 'Calidad QA', val: `${d.calidad?.final_pct ?? 0}%`, sub: `Justa ${d.calidad?.nota_justa_pct ?? 0}%`, icon: '🎯', cls: 'border-purple-500/30 text-purple-300' },
            { id: 'calidad', title: 'COPA (CP)', val: `${d.calidad?.copa_pct ?? 0}%`, sub: `F3 ${d.calidad?.fases?.[2]?.promedio ?? 0}%`, icon: '✅', cls: 'border-emerald-500/30 text-emerald-300' },
            { id: 'riesgo', title: 'Riesgo Global', val: `${d.riesgo?.riesgo_pct ?? 0}%`, sub: `Ley ${d.riesgo?.incumplimiento ?? 0} · SERNAC ${d.riesgo?.reclamo ?? 0}`, icon: '🚨', cls: 'border-rose-500/35 text-rose-300' },
            { id: 'pago', title: 'Motivos CD+CP', val: `${d.motivos?.motivos_pct ?? 0}%`, sub: d.motivos?.top_3?.[0]?.key || '—', icon: '💰', cls: 'border-amber-500/30 text-amber-300' },
            { id: 'emocional', title: 'Contención', val: `${d.emocional?.contencion_pct ?? '—'}%`, sub: `Tensa ${d.emocional?.postura_tensa_pct ?? 0}%`, icon: '🎭', cls: 'border-pink-500/30 text-pink-300' },
            { id: 'ppm', title: 'PPM & Cortes', val: `${d.ppm_corte?.ppm_prom ?? 0}`, sub: `Corte ${d.ppm_corte?.corte_abrupto_pct ?? 0}%`, icon: '⏱️', cls: 'border-cyan-500/30 text-cyan-300' },
            { id: 'operacion', title: 'Cob. Whisper', val: `${d.operacion?.tasa_cobertura_transcripcion ?? '—'}%`, sub: `CRM ${Number(d.operacion?.total_gestiones_crm || 0).toLocaleString('es-CL')}`, icon: '⚙️', cls: 'border-sky-500/30 text-sky-300' },
            { id: 'bot_qa', title: 'Bots & IA', val: `${d.bots_ia?.bot_discrepancia_pct ?? 0}%`, sub: `IA Alertas: ${d.bots_ia?.ia_alertas ?? 0}`, icon: '🤖', cls: 'border-indigo-500/30 text-indigo-300' },
          ].map((card, i) => (
            <button
              key={`${card.id}-${i}`}
              type="button"
              onClick={() => onInvestigate?.({ targetView: card.id })}
              className={`bg-[#141d2f]/85 hover:bg-[#1a253d] border rounded-2xl p-3.5 text-left transition-all cursor-pointer space-y-1 ${card.cls}`}
            >
              <div className="flex justify-between items-center text-[9px] font-black uppercase">
                <span>{card.title}</span>
                <AppleEmoji emoji={card.icon} className="w-3.5 h-3.5" />
              </div>
              <p className="text-xl font-black font-mono text-white">{card.val}</p>
              <p className="text-[10px] font-mono text-slate-400 truncate">{card.sub}</p>
            </button>
          ))}
        </div>
      )}

      {/* BLOQUE PRINCIPAL: MATRIZ GIGANTE CROSS-MÓDULO CON ALERTAS */}
      <div className="bg-[#141d2f]/90 backdrop-blur-md border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Jerarquia / Ejecutivos / Empresas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setGroupBy('jerarquia')}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                  groupBy === 'jerarquia'
                    ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-lg shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="🌳" className="w-3.5 h-3.5" /> Emp▸Eje▸Cont
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('ejecutivo')}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                  groupBy === 'ejecutivo'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="👨‍💼" className="w-3.5 h-3.5" /> Ejecutivos
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('empresa')}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                  groupBy === 'empresa'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" /> Empresas
              </button>
            </div>

            {groupBy === 'jerarquia' && (
              <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedEmp(new Set(hierarchyTree.map((e) => e.summary.entidad)));
                    const allEje = [];
                    hierarchyTree.forEach((e) => e.children.forEach((ej) => allEje.push(`${e.summary.entidad}|||${ej.summary.entidad}`)));
                    setExpandedEje(new Set(allEje));
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase text-cyan-300 hover:bg-white/5 cursor-pointer"
                >
                  + Expandir
                </button>
                <button
                  type="button"
                  onClick={() => { setExpandedEmp(new Set()); setExpandedEje(new Set()); }}
                  className="px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase text-slate-400 hover:text-white cursor-pointer"
                >
                  − Contraer
                </button>
              </div>
            )}

            {/* Filtro alertas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              {[
                { id: 'todas', label: `Todas (${matrizRows.length})` },
                { id: 'criticas', label: `Críticas (${matrizRows.filter((x) => x.alertas_criticas > 0).length})` },
                { id: 'con_alerta', label: `Con Alertas (${matrizRows.filter((x) => x.alertas_total > 0).length})` },
              ].map((af) => (
                <button
                  key={af.id}
                  type="button"
                  onClick={() => setAlertFilter(af.id)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                    alertFilter === af.id
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-500/45'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {af.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTransposed((t) => !t)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border cursor-pointer transition-all ${
                transposed
                  ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50'
                  : 'bg-[#0B0F19] text-slate-400 border-white/10 hover:text-white'
              }`}
              title="Cambiar entre Variables en Filas (Transpuesta) o Entidades en Filas (Clásica)"
            >
              {transposed ? '🔄 Transpuesta (Vars × Ent.)' : '📋 Clásica (Ent. × Vars)'}
            </button>

            {!transposed && (
              <button
                type="button"
                onClick={() => setCompactMode((c) => !c)}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border cursor-pointer transition-all ${
                  compactMode
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45'
                    : 'bg-[#0B0F19] text-slate-400 border-white/10 hover:text-white'
                }`}
                title="Ajustar columnas para ver toda la matriz sin desplazamiento horizontal"
              >
                {compactMode ? '📐 Sin Scroll' : '↔️ Expandida'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setHeatmapEnabled((h) => !h)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border cursor-pointer transition-all ${
                heatmapEnabled
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                  : 'bg-[#0B0F19] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              🎨 Calor
            </button>

            <button
              type="button"
              onClick={() => setShowHeatmapCfg((s) => !s)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border cursor-pointer transition-all ${
                showHeatmapCfg
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                  : 'bg-[#0B0F19] text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              ⚙ Cortes Calor
            </button>

            {transposed && (
              <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
                {[
                  { id: 'all', label: 'Todos', cls: 'bg-white/15 text-white border-white/30' },
                  { id: 'issues', label: 'Ocultar OK', cls: 'bg-amber-500/25 text-amber-200 border-amber-400/50' },
                  { id: 'low', label: 'Solo Bajo/Rojo', cls: 'bg-rose-500/25 text-rose-200 border-rose-400/50' },
                  { id: 'mid', label: 'Solo Medio', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
                  { id: 'high', label: 'Solo Bien/Verde', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50' },
                ].map((lf) => (
                  <button
                    key={lf.id}
                    type="button"
                    onClick={() => setHeatLevelFilter(lf.id)}
                    className={`px-2 py-1 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all border ${
                      heatLevelFilter === lf.id ? lf.cls : 'text-slate-400 border-transparent hover:text-white'
                    }`}
                  >
                    {lf.label}
                  </button>
                ))}
              </div>
            )}

            {/* Selector de bloques de columnas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              {[
                { id: 'todo', label: 'Matriz Total' },
                { id: 'calidad', label: 'Calidad & Fases' },
                { id: 'riesgo', label: 'Riesgo & Ley' },
                { id: 'resto', label: 'Motivos·Emoc·PPM·IA' },
              ].map((cg) => (
                <button
                  key={cg.id}
                  type="button"
                  onClick={() => setColGroup(cg.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                    colGroup === cg.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/45'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cg.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchRow}
              onChange={(e) => setSearchRow(e.target.value)}
              placeholder={groupBy === 'jerarquia' ? 'Buscar empresa, ejecutivo o contacto...' : `Buscar ${groupBy === 'empresa' ? 'empresa' : 'ejecutivo'}...`}
              className="w-48 bg-[#0B0F19] border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>
        </div>

        {showHeatmapCfg && (
          <div className="rounded-2xl bg-[#0B0F19]/90 border border-amber-500/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  ⚙ Cortes Personalizados de Mapas de Calor por Dominio
                </span>
                <p className="text-[11px] text-slate-400">
                  Cada dominio usa su propia gama cromática. Los cambios se aplican al instante y quedan guardados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHeatmapCfg(DEFAULT_HEATMAP_CFG)}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-black uppercase text-slate-300 border border-white/10 cursor-pointer"
              >
                Restablecer
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-[11px]">
              {/* Calidad */}
              <div className="rounded-xl bg-[#141D2F] border border-purple-500/30 p-3 space-y-2">
                <div className="font-black text-purple-300 uppercase text-[10px]">🎯 Calidad &amp; COPA (Semáforo)</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-rose-300">Rojo &lt;</span>
                  <input type="number" value={heatmapCfg.calidad.low} onChange={(e) => updateHeatCut('calidad', 'low', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-emerald-300">Verde &ge;</span>
                  <input type="number" value={heatmapCfg.calidad.high} onChange={(e) => updateHeatCut('calidad', 'high', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
              </div>

              {/* Riesgo */}
              <div className="rounded-xl bg-[#141D2F] border border-rose-500/30 p-3 space-y-2">
                <div className="font-black text-rose-300 uppercase text-[10px]">🚨 Riesgo % (Térmica)</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-teal-300">Normal &le;</span>
                  <input type="number" step="0.5" value={heatmapCfg.riesgo.low} onChange={(e) => updateHeatCut('riesgo', 'low', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-rose-300">Rojo &ge;</span>
                  <input type="number" step="0.5" value={heatmapCfg.riesgo.high} onChange={(e) => updateHeatCut('riesgo', 'high', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
              </div>

              {/* Motivos */}
              <div className="rounded-xl bg-[#141D2F] border border-amber-500/30 p-3 space-y-2">
                <div className="font-black text-amber-300 uppercase text-[10px]">💰 Motivos % (Ámbar–Naranja)</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-200">Medio &ge;</span>
                  <input type="number" value={heatmapCfg.motivos.low} onChange={(e) => updateHeatCut('motivos', 'low', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-orange-300">Alto &ge;</span>
                  <input type="number" value={heatmapCfg.motivos.high} onChange={(e) => updateHeatCut('motivos', 'high', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
              </div>

              {/* Emocional */}
              <div className="rounded-xl bg-[#141D2F] border border-pink-500/30 p-3 space-y-2">
                <div className="font-black text-pink-300 uppercase text-[10px]">🎭 Clima % (Fucsia–Esmeralda)</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-pink-300">Corte Bajo</span>
                  <input type="number" value={heatmapCfg.emocional.low} onChange={(e) => updateHeatCut('emocional', 'low', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-emerald-300">Corte Alto</span>
                  <input type="number" value={heatmapCfg.emocional.high} onChange={(e) => updateHeatCut('emocional', 'high', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
              </div>

              {/* PPM */}
              <div className="rounded-xl bg-[#141D2F] border border-cyan-500/30 p-3 space-y-2">
                <div className="font-black text-cyan-300 uppercase text-[10px]">⏱️ PPM &amp; Cortes (Cyan–Índigo)</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cyan-300">PPM Mín / Máx</span>
                  <div className="flex gap-1">
                    <input type="number" value={heatmapCfg.ppm.low} onChange={(e) => updateHeatCut('ppm', 'low', e.target.value)} className="w-12 bg-[#0B0F19] border border-white/15 rounded px-1 py-0.5 text-right font-mono text-white" />
                    <input type="number" value={heatmapCfg.ppm.high} onChange={(e) => updateHeatCut('ppm', 'high', e.target.value)} className="w-12 bg-[#0B0F19] border border-white/15 rounded px-1 py-0.5 text-right font-mono text-white" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-rose-300">Corte % &ge;</span>
                  <input type="number" value={heatmapCfg.ppm.corteHigh} onChange={(e) => updateHeatCut('ppm', 'corteHigh', e.target.value)} className="w-16 bg-[#0B0F19] border border-white/15 rounded px-2 py-0.5 text-right font-mono text-white" />
                </div>
              </div>
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400">
          Haz clic en los encabezados de dominio (<b className="text-purple-300">Calidad</b>, <b className="text-rose-300">Riesgo</b>, <b className="text-amber-300">Motivos</b>, <b className="text-pink-300">Emocional</b>, <b className="text-cyan-300">PPM</b>) para colapsar o expandir bloques · Clic en cifras de <b className="text-rose-300">Ley / SERNAC / Insulto</b> o <b className="text-cyan-300">QA %</b> para ver evidencia real.
          {transposed && heatLevelFilter !== 'all' && (
            <span className="ml-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-200 border border-amber-400/40 font-bold">
              Filtro de calor activo (ocultando variables fuera de rango) ·{' '}
              <button type="button" onClick={() => setHeatLevelFilter('all')} className="underline hover:text-white cursor-pointer">
                Mostrar todas
              </button>
            </span>
          )}
        </p>

        {loadingMatriz ? (
          <div className="py-16 text-center text-xs font-black uppercase tracking-widest text-cyan-300 animate-pulse">
            Construyendo Matriz Maestra Cross-Módulo...
          </div>
        ) : transposed ? (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B0F19]/80">
            {(() => {
              const visibleCols = [];
              if (groupBy === 'jerarquia') {
                hierarchyTree.forEach((empNode) => {
                  const empName = empNode.summary.entidad;
                  const empOpen = expandedEmp.has(empName);
                  visibleCols.push({
                    colKey: `emp-${empName}`,
                    row: empNode.summary,
                    level: 'emp',
                    label: empName,
                    hasChildren: empNode.children.length > 0,
                    isOpen: empOpen,
                    onToggle: () => setExpandedEmp((prev) => {
                      const n = new Set(prev);
                      n.has(empName) ? n.delete(empName) : n.add(empName);
                      return n;
                    }),
                  });
                  if (empOpen) {
                    empNode.children.forEach((ejeNode) => {
                      const ejeName = ejeNode.summary.entidad;
                      const ejeComposite = `${empName}|||${ejeName}`;
                      const ejeOpen = expandedEje.has(ejeComposite);
                      visibleCols.push({
                        colKey: `eje-${ejeComposite}`,
                        row: ejeNode.summary,
                        level: 'eje',
                        label: ejeName,
                        hasChildren: ejeNode.children.length > 0,
                        isOpen: ejeOpen,
                        onToggle: () => setExpandedEje((prev) => {
                          const n = new Set(prev);
                          n.has(ejeComposite) ? n.delete(ejeComposite) : n.add(ejeComposite);
                          return n;
                        }),
                      });
                      if (ejeOpen) {
                        ejeNode.children.forEach((leaf) => {
                          visibleCols.push({
                            colKey: `leaf-${leaf.entidad}`,
                            row: leaf,
                            level: 'cont',
                            label: leaf.contacto || leaf.entidad,
                            hasChildren: false,
                          });
                        });
                      }
                    });
                  }
                });
              } else {
                matrizFiltrada.forEach((r) => {
                  visibleCols.push({
                    colKey: r.entidad,
                    row: r,
                    level: groupBy === 'empresa' ? 'emp' : 'eje',
                    label: r.entidad,
                    hasChildren: false,
                  });
                });
              }

              const globalCol = aggregateMatrizRows(
                groupBy === 'jerarquia' ? matrizRows : matrizFiltrada,
                'Total / Prom.'
              );

              const visibleDomains = MATRIX_DOMAINS.filter((dom) => {
                if (dom.id === 'vol') return true;
                if (colGroup === 'todo') return true;
                if (colGroup === 'calidad') return dom.id === 'cal';
                if (colGroup === 'riesgo') return dom.id === 'risk';
                if (colGroup === 'resto') return ['mot', 'emo', 'ppm', 'ia'].includes(dom.id);
                return true;
              });

              const fmtVal = (val, unit) => {
                if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
                const n = Number(val);
                if (unit === 'q') return Math.round(n).toLocaleString('es-CL');
                if (unit === 's') return `${n}s`;
                if (unit === 'signed') return n >= 0 ? `+${n}` : `${n}`;
                return `${n}%`;
              };

              const rowMatchesFilter = (v) => {
                if (heatLevelFilter === 'all') return true;
                if (!v.heatDomain) return false;
                const vals = [globalCol[v.key], ...visibleCols.map((c) => c.row[v.key])];
                return vals.some((val) => {
                  const tier = getHeatTier(v.heatDomain, val, v.heatMode);
                  if (!tier) return false;
                  if (heatLevelFilter === 'issues') return tier === 'low' || tier === 'mid';
                  return tier === heatLevelFilter;
                });
              };

              const cellDimmed = (domain, val, mode) => {
                if (heatLevelFilter === 'all' || !domain) return false;
                const tier = getHeatTier(domain, val, mode);
                if (!tier) return true;
                if (heatLevelFilter === 'issues') return tier !== 'low' && tier !== 'mid';
                return tier !== heatLevelFilter;
              };

              return (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-30 bg-[#070B14] border-b border-white/15">
                    <tr>
                      <th className="py-2.5 px-3 sticky left-0 z-40 bg-[#070B14] border-r border-white/15 min-w-[245px] w-[245px] text-[10px] font-black uppercase tracking-wider text-cyan-300 align-bottom">
                        Indicador / Variable por Dominio
                      </th>
                      <th className="py-2.5 px-2.5 sticky left-[245px] z-40 bg-[#0c1424] border-r border-indigo-500/45 min-w-[96px] w-[96px] text-right align-bottom">
                        <div className="text-[10px] font-black uppercase text-indigo-300">Total / Prom.</div>
                        <div className="text-[9px] font-mono text-slate-400">{globalCol.gestiones.toLocaleString('es-CL')} gest.</div>
                      </th>
                      {visibleCols.map((vc) => {
                        const crit = vc.row.alertas_criticas || 0;
                        const warn = (vc.row.alertas_total || 0) - crit;
                        const colHdrBg = vc.level === 'emp'
                          ? 'bg-[#101a2e]'
                          : vc.level === 'eje'
                          ? 'bg-[#0c1424]'
                          : 'bg-[#080d18]';
                        return (
                          <th
                            key={vc.colKey}
                            onClick={vc.hasChildren ? vc.onToggle : undefined}
                            className={`py-2 px-2.5 border-r border-white/10 min-w-[115px] max-w-[165px] align-bottom ${colHdrBg} ${vc.hasChildren ? 'cursor-pointer hover:bg-white/[0.05]' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className={`text-[10px] font-black leading-tight break-words ${vc.level === 'cont' ? 'text-cyan-300' : vc.level === 'eje' ? 'text-slate-100' : 'text-white'}`}>
                                {vc.hasChildren && <span className="text-cyan-300 mr-1">{vc.isOpen ? '▾' : '▸'}</span>}
                                {vc.level === 'cont' && <span className="text-slate-500 mr-1">└</span>}
                                {vc.label}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1 mt-1 text-[9px] font-mono">
                              <span className="text-emerald-300">{vc.row.gestiones.toLocaleString('es-CL')}</span>
                              <span className="flex items-center gap-0.5">
                                {crit > 0 && <span className="px-1 rounded bg-rose-500/25 text-rose-200">{crit}C</span>}
                                {warn > 0 && <span className="px-1 rounded bg-amber-500/25 text-amber-200">{warn}A</span>}
                                {crit === 0 && warn === 0 && <span className="text-emerald-400/70">OK</span>}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/5 font-mono text-[11px]">
                    {visibleDomains.map((dom) => {
                      const filteredVars = dom.vars.filter(rowMatchesFilter);
                      if (filteredVars.length === 0) return null;
                      const isDomCollapsed = Boolean(collapsedDomains[dom.id]);
                      return (
                        <React.Fragment key={dom.id}>
                          <tr
                            onClick={() => toggleDomain(dom.id)}
                            className={`cursor-pointer border-y ${dom.hdrCls}`}
                          >
                            <td className={`py-1.5 px-3 sticky left-0 z-30 ${dom.stickyBg} border-r border-white/15 font-sans text-[10px] font-black uppercase tracking-wider`}>
                              <span className="mr-1.5">{isDomCollapsed ? '▸' : '▾'}</span>
                              {dom.title}
                            </td>
                            <td className={`py-1.5 px-2.5 sticky left-[245px] z-30 ${dom.stickyBg} border-r border-indigo-500/45 text-[9px] font-sans text-right`}>
                              {isDomCollapsed ? 'Clic para ver' : `${filteredVars.length} ítems`}
                            </td>
                            <td colSpan={visibleCols.length} className="py-1.5 px-2 text-[9px] font-sans opacity-75">
                              {isDomCollapsed ? 'Sección contraída' : ''}
                            </td>
                          </tr>

                          {!isDomCollapsed && filteredVars.map((v) => (
                            <tr key={`${dom.id}-${v.key}`} className="hover:bg-white/[0.04] transition-colors">
                              <td
                                title={v.title || v.label}
                                className={`py-1.5 px-3 pl-5 sticky left-0 z-30 bg-[#0B0F19] border-r border-white/15 font-sans font-semibold whitespace-nowrap ${dom.labelCls}`}
                              >
                                {v.label}
                              </td>
                              <td className="p-0 sticky left-[245px] z-30 bg-[#0f172a] border-r border-indigo-500/45 text-right font-black">
                                <div
                                  className={`w-full h-full py-1.5 px-2.5 ${
                                    cellDimmed(v.heatDomain, globalCol[v.key], v.heatMode) ? 'opacity-25' : ''
                                  }`}
                                  style={v.heatDomain ? getHeatStyle(v.heatDomain, globalCol[v.key], v.heatMode) : {}}
                                >
                                  {fmtVal(globalCol[v.key], v.unit)}
                                </div>
                              </td>
                              {visibleCols.map((vc) => {
                                const rawVal = vc.row[v.key];
                                const canClick = v.ev && Number(rawVal || 0) > 0;
                                const isDim = cellDimmed(v.heatDomain, rawVal, v.heatMode);
                                return (
                                  <td
                                    key={`${v.key}-${vc.colKey}`}
                                    className={`py-1.5 px-2.5 text-right border-r border-white/5 ${isDim ? 'opacity-25' : ''}`}
                                    style={v.heatDomain ? getHeatStyle(v.heatDomain, rawVal, v.heatMode) : {}}
                                  >
                                    {canClick ? (
                                      <button
                                        type="button"
                                        onClick={() => openEntityEvidence(vc.row, v.ev[0], v.ev[1], v.ev[2], v.ev[3], v.ev[4])}
                                        className="font-black cursor-pointer hover:underline"
                                      >
                                        {fmtVal(rawVal, v.unit)}
                                      </button>
                                    ) : (
                                      fmtVal(rawVal, v.unit)
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              );
            })()}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B0F19]/80">
            <table className={`w-full text-left border-collapse ${compactMode ? 'table-fixed text-[10px]' : 'text-xs'}`}>
              <thead className="sticky top-0 z-30 bg-[#070B14] border-b border-white/15">
                {/* Agrupadores de Dominio (clic para colapsar/expandir) */}
                <tr className="text-[9px] font-black uppercase tracking-wider border-b border-white/10">
                  <th colSpan={compactMode ? 3 : 4} className="py-1.5 px-2 bg-[#070B14] text-cyan-300 sticky left-0 z-40 border-r border-white/15 align-bottom">
                    {groupBy === 'jerarquia' ? 'Empresa ▸ Ejecutivo ▸ Contacto' : 'Identificación & Alertas'}
                  </th>
                  <th colSpan={compactMode ? 2 : 4} className="py-1.5 px-1 text-center text-slate-300 border-r border-white/15 align-bottom">
                    Volumen
                  </th>
                  {showCal && (
                    <DomainGroupTh
                      colSpan={collapsedDomains.cal ? 1 : (compactMode ? 17 : 18)}
                      collapsed={collapsedDomains.cal}
                      onClick={() => toggleDomain('cal')}
                      title="Clic para colapsar/expandir Calidad"
                      label="Calidad QA (18 Variables) −"
                      collapsedLabel="Calidad +"
                      cls="text-purple-300 bg-purple-500/15 hover:bg-purple-500/25 border-r border-purple-500/30"
                    />
                  )}
                  {showRisk && (
                    <DomainGroupTh
                      colSpan={collapsedDomains.risk ? 1 : 6}
                      collapsed={collapsedDomains.risk}
                      onClick={() => toggleDomain('risk')}
                      title="Clic para colapsar/expandir Riesgo"
                      label="Riesgo & Ley 19.628 −"
                      collapsedLabel="Riesgo +"
                      cls="text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border-r border-rose-500/30"
                    />
                  )}
                  {showRest && (
                    <>
                      <DomainGroupTh
                        colSpan={collapsedDomains.mot ? 1 : (compactMode ? 12 : 13)}
                        collapsed={collapsedDomains.mot}
                        onClick={() => toggleDomain('mot')}
                        title="Clic para colapsar/expandir Motivos"
                        label="Motivos de No Pago (11 Variables) −"
                        collapsedLabel="Motivos +"
                        cls="text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border-r border-amber-500/30"
                      />
                      <DomainGroupTh
                        colSpan={collapsedDomains.emo ? 1 : 15}
                        collapsed={collapsedDomains.emo}
                        onClick={() => toggleDomain('emo')}
                        title="Clic para colapsar/expandir Emocional"
                        label="Clima Emocional & Posturas (15 Variables) −"
                        collapsedLabel="Emocional +"
                        cls="text-pink-300 bg-pink-500/15 hover:bg-pink-500/25 border-r border-pink-500/30"
                      />
                      <DomainGroupTh
                        colSpan={collapsedDomains.ppm ? 1 : 3}
                        collapsed={collapsedDomains.ppm}
                        onClick={() => toggleDomain('ppm')}
                        title="Clic para colapsar/expandir PPM"
                        label="PPM & Cortes −"
                        collapsedLabel="PPM +"
                        cls="text-cyan-300 bg-cyan-500/15 hover:bg-cyan-500/25 border-r border-cyan-500/30"
                      />
                      <DomainGroupTh
                        colSpan={collapsedDomains.ia ? 1 : 3}
                        collapsed={collapsedDomains.ia}
                        onClick={() => toggleDomain('ia')}
                        title="Clic para colapsar/expandir IA"
                        label="IA Qwen −"
                        collapsedLabel="IA Qwen +"
                        cls="text-indigo-300 bg-indigo-500/15 hover:bg-indigo-500/25"
                      />
                    </>
                  )}
                </tr>

                {/* Columnas reales */}
                <tr className="text-slate-400">
                  {!compactMode && (
                    <th className={`${padHead} text-center sticky left-0 z-40 bg-[#070B14] border-r border-white/5`}>#</th>
                  )}
                  <ThSort
                    colKey="entidad"
                    label={groupBy === 'jerarquia' ? 'Emp. / Ejec. / Cont.' : (groupBy === 'empresa' ? 'Empresa' : 'Ejecutivo')}
                    align="left"
                    isMetric={false}
                    cls={`sticky ${compactMode ? 'left-0 w-[160px] min-w-[160px] max-w-[160px]' : 'left-8 min-w-[205px]'} z-40 bg-[#070B14] border-r border-white/5 align-bottom`}
                  />
                  <ThSort colKey="alertas_criticas" label="Alertas" align="left" isMetric={false} cls={`bg-[#070B14] border-r border-white/5 align-bottom ${compactMode ? 'w-[54px] min-w-[54px] max-w-[54px]' : 'min-w-[165px]'}`} />
                  <th className={`${padHead} text-center bg-[#070B14] border-r border-white/15 font-black uppercase align-bottom ${compactMode ? 'w-[34px] min-w-[34px] max-w-[34px]' : ''}`}>Acc.</th>

                  <ThSort colKey="gestiones" label="Gestiones" />
                  <ThSort colKey="cp_pct" label="% Compromiso" cls={compactMode ? 'border-r border-white/15' : ''} />
                  {!compactMode && <ThSort colKey="dur_prom" label="Duración (s)" />}
                  {!compactMode && <ThSort colKey="sustantivas_pct" label="% >= 30s" cls="border-r border-white/15" />}

                  {showCal && (collapsedDomains.cal ? (
                    <ThSort colKey="calidad" label="Calidad QA %" cls="text-purple-300 border-r border-purple-500/30" />
                  ) : (
                    <>
                      <ThSort colKey="calidad" label="Calidad QA %" cls="text-purple-300" />
                      {!compactMode && <ThSort colKey="nota_justa" label="Nota Justa %" />}
                      {CAL_ITEMS.map((c, ci) => (
                        <ThSort
                          key={c.key}
                          colKey={c.key}
                          label={c.label}
                          cls={ci === CAL_ITEMS.length - 1 ? 'border-r border-purple-500/30' : ''}
                        />
                      ))}
                    </>
                  ))}

                  {showRisk && (collapsedDomains.risk ? (
                    <ThSort colKey="riesgo_pct" label="Riesgo %" cls="text-rose-300 border-r border-rose-500/30" />
                  ) : (
                    <>
                      <ThSort colKey="riesgo_pct" label="Riesgo %" cls="text-rose-300" />
                      <ThSort colKey="incumplimiento" label="Ley Cobranza" cls="text-rose-300" />
                      <ThSort colKey="reclamo" label="Reclamo SERNAC" cls="text-amber-300" />
                      <ThSort colKey="insulto" label="Insulto" cls="text-red-300" />
                      <ThSort colKey="equivocado" label="Equivocado" />
                      <ThSort colKey="yapago" label="Ya Pagó" cls="border-r border-rose-500/30" />
                    </>
                  ))}

                  {showRest && (
                    <>
                      {collapsedDomains.mot ? (
                        <ThSort colKey="motivos_pct" label="Motivos %" cls="text-amber-300 border-r border-amber-500/30" />
                      ) : (
                        <>
                          <ThSort colKey="motivos_pct" label="Motivos %" cls="text-amber-300" />
                          {MOT_ITEMS.map((m, mi) => (
                            <ThSort
                              key={m.key}
                              colKey={m.key}
                              label={m.label}
                              cls={compactMode && mi === MOT_ITEMS.length - 1 ? 'border-r border-amber-500/30' : ''}
                            />
                          ))}
                          {!compactMode && <ThSort colKey="top_motivo" label="Top Motivo" align="left" isMetric={false} cls="border-r border-amber-500/30 min-w-[120px]" />}
                        </>
                      )}

                      {collapsedDomains.emo ? (
                        <ThSort colKey="contencion_pct" label="Contención %" cls="text-pink-300 border-r border-pink-500/30" />
                      ) : (
                        <>
                          <ThSort colKey="contencion_pct" label="Contención %" cls="text-pink-300" />
                          {EMO_ITEMS.map((em) => (
                            <ThSort key={em.key} colKey={em.key} label={em.label} />
                          ))}
                          <ThSort colKey="balance_neto" label="Balance Neto" cls="border-r border-pink-500/30" />
                        </>
                      )}

                      {collapsedDomains.ppm ? (
                        <ThSort colKey="ppm_prom" label="PPM Promedio" cls="text-cyan-300 border-r border-cyan-500/30" />
                      ) : (
                        <>
                          <ThSort colKey="ppm_prom" label="PPM Promedio" cls="text-cyan-300" />
                          <ThSort colKey="fuera_banda_pct" label="% Fuera Banda" />
                          <ThSort colKey="corte_abrupto_pct" label="% Corte Abrupto" cls="border-r border-cyan-500/30" />
                        </>
                      )}

                      {collapsedDomains.ia ? (
                        <ThSort colKey="ia_nota_prom" label="Nota IA %" cls="text-indigo-300" />
                      ) : (
                        <>
                          <ThSort colKey="ia_auditadas" label="Auditadas IA" />
                          <ThSort colKey="ia_nota_prom" label="Nota IA %" />
                          <ThSort colKey="ia_alertas" label="Alertas IA" />
                        </>
                      )}
                    </>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5 font-mono text-[10.5px]">
                {(() => {
                  const renderRowCells = (row, opts = {}) => {
                    const { rowKey, idxLabel = '', level = 'flat', hasChildren = false, isOpen = false, onToggleExpand = null } = opts;
                    const indentCls = level === 'eje' ? 'pl-5' : level === 'cont' ? 'pl-9 text-cyan-200' : '';
                    const rowBg = level === 'emp'
                      ? 'bg-[#121c30]'
                      : level === 'eje'
                      ? 'bg-[#0e1626]'
                      : level === 'cont'
                      ? 'bg-[#090e1a]'
                      : 'bg-[#0B0F19]';
                    const critCount = row.alertas_criticas || 0;
                    const warnCount = (row.alertas_total || 0) - critCount;

                    return (
                      <tr
                        key={rowKey}
                        onClick={hasChildren && onToggleExpand ? onToggleExpand : undefined}
                        className={`${rowBg} hover:bg-white/[0.05] transition-colors ${hasChildren ? 'cursor-pointer' : ''}`}
                      >
                        {!compactMode && (
                          <td className={`${padCell} text-center sticky left-0 z-20 ${rowBg} border-r border-white/5 font-bold text-slate-400`}>
                            {idxLabel}
                          </td>
                        )}

                        <td className={`${padCell} ${indentCls} sticky ${compactMode ? 'left-0 max-w-[165px]' : 'left-8 max-w-[230px]'} z-20 ${rowBg} border-r border-white/5 font-sans font-bold text-white whitespace-normal break-words leading-tight`}>
                          <div className="flex items-center gap-1">
                            {hasChildren && (
                              <span className="text-cyan-300 font-mono text-[11px] shrink-0">{isOpen ? '▾' : '▸'}</span>
                            )}
                            {level === 'cont' && <span className="text-slate-500 shrink-0">└</span>}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (level === 'emp') onInvestigate?.({ targetView: 'calidad', empresa: row.empresa || row.entidad });
                                else if (level === 'eje') onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.ejecutivo || row.entidad });
                                else if (level === 'cont') onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.ejecutivo });
                                else if (groupBy === 'ejecutivo') onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.entidad });
                                else onInvestigate?.({ targetView: 'calidad', empresa: row.entidad });
                              }}
                              className="text-left hover:text-cyan-300 transition-colors cursor-pointer truncate"
                              title={row.entidad}
                            >
                              {level === 'cont' ? (row.contacto || row.entidad) : row.entidad}
                            </button>
                          </div>
                        </td>

                        <td className={`${padCell} border-r border-white/5 font-sans`}>
                          {compactMode ? (
                            row.alertas_total === 0 ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/15 text-emerald-300">OK</span>
                            ) : (
                              <div className="flex items-center gap-0.5 text-[9px] font-black" title={(row.alertas || []).map((a) => a.label).join(' · ')}>
                                {critCount > 0 && <span className="px-1 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/40">{critCount}C</span>}
                                {warnCount > 0 && <span className="px-1 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-500/40">{warnCount}A</span>}
                              </div>
                            )
                          ) : row.alertas.length === 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                              Sin Alertas
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {row.alertas.map((a) => (
                                <span
                                  key={a.code}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                                    a.sev === 'crit'
                                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                                      : 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                                  }`}
                                >
                                  {a.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className={`${padCell} text-center border-r border-white/15 font-sans whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEntityEvidence(row, '/calidad/evidencia', 'FINAL', 'Incumplimientos QA', 'Llamadas con incumplimiento de protocolo', '#a855f7');
                              }}
                              title="Ver llamadas que no cumplen calidad"
                              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-purple-500/25 border border-white/10 text-[9px] font-black text-purple-200 cursor-pointer"
                            >
                              🔍
                            </button>
                            {!compactMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (level === 'emp' || groupBy === 'empresa') onInvestigate?.({ targetView: 'riesgo', empresa: row.empresa || row.entidad });
                                  else onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.ejecutivo || row.entidad });
                                }}
                                className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/35 text-[9px] font-black text-cyan-200 cursor-pointer"
                              >
                                {level === 'emp' || groupBy === 'empresa' ? 'Foco' : '360°'}
                              </button>
                            )}
                          </div>
                        </td>

                        <td className={`${padCell} text-right text-slate-200 font-bold`}>{row.gestiones.toLocaleString('es-CL')}</td>
                        <td className={`${padCell} text-right text-slate-300 ${compactMode ? 'border-r border-white/15' : ''}`}>{row.cp_pct}%</td>
                        {!compactMode && <td className={`${padCell} text-right text-slate-300`}>{row.dur_prom}s</td>}
                        {!compactMode && <td className={`${padCell} text-right text-slate-300 border-r border-white/15`}>{row.sustantivas_pct}%</td>}

                        {showCal && (collapsedDomains.cal ? (
                          <td className={`${padCell} text-right border-r border-purple-500/30`} style={getHeatStyle('calidad', row.calidad)}>
                            <button type="button" onClick={(e) => { e.stopPropagation(); openEntityEvidence(row, '/calidad/evidencia', 'FINAL', 'Incumplimientos QA', 'Protocolos omitidos', '#38bdf8'); }} className="font-black cursor-pointer hover:underline">
                              {row.calidad}%
                            </button>
                          </td>
                        ) : (
                          <>
                            <td className={`${padCell} text-right`} style={getHeatStyle('calidad', row.calidad)}>
                              <button type="button" onClick={(e) => { e.stopPropagation(); openEntityEvidence(row, '/calidad/evidencia', 'FINAL', 'Incumplimientos QA', 'Protocolos omitidos', '#38bdf8'); }} className="font-black cursor-pointer hover:underline">
                                {row.calidad}%
                              </button>
                            </td>
                            {!compactMode && <td className={`${padCell} text-right`} style={getHeatStyle('calidad', row.nota_justa)}>{row.nota_justa}%</td>}
                            {CAL_ITEMS.map((c, ci) => (
                              <td
                                key={c.key}
                                className={`${padCell} text-right ${ci === CAL_ITEMS.length - 1 ? 'border-r border-purple-500/30' : ''}`}
                                style={getHeatStyle('calidad', row[c.key])}
                              >
                                {row[c.key] ?? 0}
                              </td>
                            ))}
                          </>
                        ))}

                        {showRisk && (collapsedDomains.risk ? (
                          <td className={`${padCell} text-right font-black border-r border-rose-500/30`} style={getHeatStyle('riesgo', row.riesgo_pct)}>{row.riesgo_pct}%</td>
                        ) : (
                          <>
                            <td className={`${padCell} text-right font-black`} style={getHeatStyle('riesgo', row.riesgo_pct)}>{row.riesgo_pct}%</td>
                            <td className={`${padCell} text-right`} style={getHeatStyle('riesgo', row.incumplimiento, 'count')}>
                              {row.incumplimiento > 0 ? (
                                <button type="button" onClick={(e) => { e.stopPropagation(); openEntityEvidence(row, '/riesgo/evidencia', 'INCUMPLIMIENTO', 'Ley de Cobranza (CI)', 'Revelación de deuda a tercero', '#ef4444'); }} className="font-black cursor-pointer hover:underline">
                                  {row.incumplimiento}
                                </button>
                              ) : <span>0</span>}
                            </td>
                            <td className={`${padCell} text-right`} style={getHeatStyle('riesgo', row.reclamo, 'count')}>
                              {row.reclamo > 0 ? (
                                <button type="button" onClick={(e) => { e.stopPropagation(); openEntityEvidence(row, '/riesgo/evidencia', 'RECLAMO', 'Amenaza SERNAC / Reclamo', 'Escalamiento regulatorio o cese', '#ef4444'); }} className="font-black cursor-pointer hover:underline">
                                  {row.reclamo}
                                </button>
                              ) : <span>0</span>}
                            </td>
                            <td className={`${padCell} text-right`} style={getHeatStyle('riesgo', row.insulto, 'count')}>
                              {row.insulto > 0 ? (
                                <button type="button" onClick={(e) => { e.stopPropagation(); openEntityEvidence(row, '/riesgo/evidencia', 'INSULTO', 'Hostilidad y Groserías', 'Lenguaje ofensivo detectado', '#f43f5e'); }} className="font-black cursor-pointer hover:underline">
                                  {row.insulto}
                                </button>
                              ) : <span>0</span>}
                            </td>
                            <td className={`${padCell} text-right`} style={getHeatStyle('riesgo', row.equivocado, 'count')}>{row.equivocado}</td>
                            <td className={`${padCell} text-right border-r border-rose-500/30`} style={getHeatStyle('riesgo', row.yapago, 'count')}>{row.yapago}</td>
                          </>
                        ))}

                        {showRest && (
                          <>
                            {collapsedDomains.mot ? (
                              <td className={`${padCell} text-right font-bold border-r border-amber-500/30`} style={getHeatStyle('motivos', row.motivos_pct)}>{row.motivos_pct}%</td>
                            ) : (
                              <>
                                <td className={`${padCell} text-right font-bold`} style={getHeatStyle('motivos', row.motivos_pct)}>{row.motivos_pct}%</td>
                                {MOT_ITEMS.map((m, mi) => (
                                  <td
                                    key={m.key}
                                    className={`${padCell} text-right ${compactMode && mi === MOT_ITEMS.length - 1 ? 'border-r border-amber-500/30' : ''}`}
                                    style={getHeatStyle('motivos', row[m.key])}
                                  >
                                    {row[m.key] ?? 0}
                                  </td>
                                ))}
                                {!compactMode && <td className={`${padCell} text-left font-sans text-[10px] text-slate-200 border-r border-amber-500/30 whitespace-nowrap`}>{row.top_motivo}</td>}
                              </>
                            )}

                            {collapsedDomains.emo ? (
                              <td className={`${padCell} text-right font-bold border-r border-pink-500/30`} style={getHeatStyle('emocional', row.contencion_pct)}>
                                {row.contencion_pct !== null ? `${row.contencion_pct}%` : '—'}
                              </td>
                            ) : (
                              <>
                                <td className={`${padCell} text-right font-bold`} style={getHeatStyle('emocional', row.contencion_pct)}>
                                  {row.contencion_pct !== null ? `${row.contencion_pct}` : '—'}
                                </td>
                                {EMO_ITEMS.map((em) => (
                                  <td
                                    key={em.key}
                                    className={`${padCell} text-right`}
                                    style={getHeatStyle('emocional', row[em.key], em.mode)}
                                  >
                                    {row[em.key] ?? 0}
                                  </td>
                                ))}
                                <td className={`${padCell} text-right border-r border-pink-500/30`} style={getHeatStyle('emocional', row.balance_neto, 'balance')}>
                                  {row.balance_neto >= 0 ? `+${row.balance_neto}` : row.balance_neto}
                                </td>
                              </>
                            )}

                            {collapsedDomains.ppm ? (
                              <td className={`${padCell} text-right font-bold border-r border-cyan-500/30`} style={getHeatStyle('ppm', row.ppm_prom)}>{row.ppm_prom}</td>
                            ) : (
                              <>
                                <td className={`${padCell} text-right font-bold`} style={getHeatStyle('ppm', row.ppm_prom)}>{row.ppm_prom}</td>
                                <td className={`${padCell} text-right`} style={getHeatStyle('ppm', row.fuera_banda_pct, 'corte')}>{row.fuera_banda_pct}</td>
                                <td className={`${padCell} text-right border-r border-cyan-500/30`} style={getHeatStyle('ppm', row.corte_abrupto_pct, 'corte')}>{row.corte_abrupto_pct}</td>
                              </>
                            )}

                            {collapsedDomains.ia ? (
                              <td className={`${padCell} text-right font-bold text-indigo-300`}>{row.ia_nota_prom}%</td>
                            ) : (
                              <>
                                <td className={`${padCell} text-right text-slate-300`}>{row.ia_auditadas}</td>
                                <td className={`${padCell} text-right text-indigo-300 font-bold`}>{row.ia_nota_prom}</td>
                                <td className={`${padCell} text-right`}>
                                  {row.ia_alertas > 0 ? (
                                    <span className="px-1 py-0.5 rounded bg-indigo-500/25 text-indigo-200 border border-indigo-400/50 font-black">
                                      {row.ia_alertas}
                                    </span>
                                  ) : <span className="text-slate-600">0</span>}
                                </td>
                              </>
                            )}
                          </>
                        )}
                      </tr>
                    );
                  };

                  if (groupBy === 'jerarquia') {
                    return hierarchyTree.map((empNode, ei) => {
                      const empName = empNode.summary.entidad;
                      const empOpen = expandedEmp.has(empName);
                      const toggleEmp = () => setExpandedEmp((prev) => {
                        const n = new Set(prev);
                        n.has(empName) ? n.delete(empName) : n.add(empName);
                        return n;
                      });
                      return (
                        <React.Fragment key={`emp-${empName}`}>
                          {renderRowCells(empNode.summary, {
                            rowKey: `emp-${empName}`,
                            idxLabel: ei + 1,
                            level: 'emp',
                            hasChildren: empNode.children.length > 0,
                            isOpen: empOpen,
                            onToggleExpand: toggleEmp,
                          })}
                          {empOpen && empNode.children.map((ejeNode) => {
                            const ejeComposite = `${empName}|||${ejeNode.summary.entidad}`;
                            const ejeOpen = expandedEje.has(ejeComposite);
                            const toggleEje = () => setExpandedEje((prev) => {
                              const n = new Set(prev);
                              n.has(ejeComposite) ? n.delete(ejeComposite) : n.add(ejeComposite);
                              return n;
                            });
                            return (
                              <React.Fragment key={`eje-${ejeComposite}`}>
                                {renderRowCells(ejeNode.summary, {
                                  rowKey: `eje-${ejeComposite}`,
                                  idxLabel: '·',
                                  level: 'eje',
                                  hasChildren: ejeNode.children.length > 0,
                                  isOpen: ejeOpen,
                                  onToggleExpand: toggleEje,
                                })}
                                {ejeOpen && ejeNode.children.map((leaf) =>
                                  renderRowCells(leaf, {
                                    rowKey: `leaf-${leaf.entidad}`,
                                    idxLabel: '',
                                    level: 'cont',
                                  })
                                )}
                              </React.Fragment>
                            );
                          })}
                        </React.Fragment>
                      );
                    });
                  }

                  return matrizFiltrada.map((row, idx) =>
                    renderRowCells(row, { rowKey: row.entidad, idxLabel: idx + 1, level: 'flat' })
                  );
                })()}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* BANDEJA DE INCIDENCIAS */}
      {!loading && data && (
        <>
          <div ref={incidenciasRef} className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <AppleEmoji emoji="⚠️" className="w-4 h-4" /> Incidencias Detectadas en el Alcance
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {['TODAS', 'CRITICA', 'ALTA', 'ATENCION'].map((sv) => (
                  <button
                    key={sv}
                    type="button"
                    onClick={() => setSevFilter(sv)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
                      sevFilter === sv ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' : 'bg-[#0B0F19] text-slate-400 border-white/10'
                    }`}
                  >
                    {sv} ({sevCounts[sv]})
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {incidenciasFiltradas.map((inc) => {
                const st = SEV_STYLE[inc.severidad] || SEV_STYLE.ATENCION;
                return (
                  <div key={inc.id} className={`rounded-2xl border p-4 flex flex-col justify-between gap-2.5 ${st.card}`}>
                    <div>
                      <div className="flex justify-between items-center gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border ${st.badge}`}>{st.label} · {inc.dominio}</span>
                        <span className="text-xs font-mono font-black text-white">{inc.metrica}</span>
                      </div>
                      <h4 className="text-xs font-black text-white">{inc.titulo}</h4>
                      <p className="text-[11px] text-slate-300 mt-0.5">{inc.detalle}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                      {inc.evidencia && (
                        <button
                          type="button"
                          onClick={() => setEvidenciaModal({
                            open: true,
                            endpoint: inc.evidencia.endpoint,
                            tipo: inc.evidencia.tipo,
                            title: inc.evidencia.title,
                            subtitle: inc.evidencia.subtitle,
                            accentColor: inc.evidencia.accentColor || '#ef4444',
                            empsOverride: null,
                            ejesOverride: inc.evidencia.ejesOverride || null,
                          })}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase text-white cursor-pointer"
                        >
                          🔍 Ver Verbatims
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInvestigate?.({
                          targetView: inc.targetView,
                          empresa: inc.focusEmpresa || null,
                          ejecutivo: inc.focusEjecutivo || null,
                        })}
                        className="ml-auto px-2.5 py-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-500/35 border border-cyan-400/40 text-[10px] font-black uppercase text-cyan-200 cursor-pointer"
                      >
                        Investigar →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <EvidenciaCasosModal
        isOpen={evidenciaModal.open}
        onClose={() => setEvidenciaModal((prev) => ({ ...prev, open: false }))}
        endpoint={evidenciaModal.endpoint}
        tipo={evidenciaModal.tipo}
        title={evidenciaModal.title}
        subtitle={evidenciaModal.subtitle}
        accentColor={evidenciaModal.accentColor}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={modalEmps}
        ejesSel={modalEjes}
        contSel={contSel}
      />
    </div>
  );
}
