import React, { useState, useMemo, useRef } from 'react';
import {
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Cell
} from 'recharts';
import AppleEmoji from '../components/AppleEmoji';
import { exportCorrelacionPdf } from '../utils/correlacionPdf';
import { formatFilterList } from '../utils/pdfTheme';

// Iconos vectoriales ligeros alineados con la estética del Dashboard TOK3M
const IconSvg = ({ name, className = 'w-4 h-4' }) => {
  const paths = {
    swap: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />,
    refresh: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />,
    download: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />,
    trendUp: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />,
    trendDown: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />,
    sparkles: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />,
    filter: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />,
    check: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />,
    info: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
    warn: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />,
  };
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      {paths[name] || paths.info}
    </svg>
  );
};

// ── Catálogo completo de métricas disponibles en /api/cubo/data (v2.5) ──
const CATALOGO_VARIABLES = [
  // Calidad
  { key: 'cal_nota_final', label: 'Nota Final QA', short: 'Nota QA', cat: 'Calidad', unit: 'pts', polarity: 'higher_better', color: '#8b5cf6' },
  { key: 'cal_copa', label: 'Compromiso Pago (COPA)', short: 'COPA', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#10b981' },
  { key: 'cal_saludo', label: 'Saludo Inicial', short: 'Saludo', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_titular', label: 'Validación Titular', short: 'Titular', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_presentacion', label: 'Presentación', short: 'Present.', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_cordialidad', label: 'Cordialidad', short: 'Cordial.', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_grabado', label: 'Aviso Grabación', short: 'Grabado', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_informacion', label: 'Info Deuda', short: 'Info', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_motivo', label: 'Sondeo Motivo', short: 'Sondeo', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_oferta', label: 'Oferta Comercial', short: 'Oferta', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_canales', label: 'Canales de Pago', short: 'Canales', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_dudas', label: 'Resolución Dudas', short: 'Dudas', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  { key: 'cal_cierre', label: 'Cierre Protocolo', short: 'Cierre', cat: 'Calidad', unit: '%', polarity: 'higher_better', color: '#a78bfa' },
  // Riesgo
  { key: 'tiene_riesgo_pct', label: '% Con Algún Riesgo', short: 'Riesgo %', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#ef4444' },
  { key: 'risk_insulto', label: 'Hostilidad / Insultos', short: 'Insultos', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#f87171' },
  { key: 'risk_reclamo', label: 'Amenaza Sernac / CMF', short: 'Reclamo', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#fb7185' },
  { key: 'risk_incumplimiento', label: 'Desacuerdo / Incumpl.', short: 'Incumpl.', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#fb7185' },
  { key: 'risk_equivocado', label: 'Tel. Equivocado', short: 'Equivoc.', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#fda4af' },
  { key: 'risk_ya_pago', label: 'Alega Ya Pagó', short: 'Ya Pagó', cat: 'Riesgo', unit: '%', polarity: 'lower_better', color: '#fda4af' },
  // Motivos
  { key: 'tiene_motivo', label: '% Con Motivo No Pago', short: 'Motivos %', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#f59e0b' },
  { key: 'mot_iliquidez', label: 'Falta de Liquidez', short: 'Iliquidez', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fbbf24' },
  { key: 'mot_cesante', label: 'Cesantía / Desempleo', short: 'Cesante', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fbbf24' },
  { key: 'mot_sobreendeudado', label: 'Sobreendeudamiento', short: 'Sobreend.', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fcd34d' },
  { key: 'mot_no_quiere', label: 'Negativa / No Quiere', short: 'No Quiere', cat: 'Motivos', unit: '%', polarity: 'lower_better', color: '#f59e0b' },
  { key: 'mot_olvido', label: 'Olvido / Boleta', short: 'Olvido', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fcd34d' },
  { key: 'mot_desconoce', label: 'Desconoce Deuda', short: 'Desconoce', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fcd34d' },
  { key: 'mot_enfermedad', label: 'Enfermedad / Salud', short: 'Salud', cat: 'Motivos', unit: '%', polarity: 'neutral', color: '#fcd34d' },
  // Emoción & Clima v2.5
  { key: 'tasa_contencion', label: 'Tasa Contención Tensión', short: 'Contención', cat: 'Emoción', unit: '%', polarity: 'higher_better', color: '#34d399' },
  { key: 'emo_colaboracion', label: 'Colaboración Cliente', short: 'Colab.', cat: 'Emoción', unit: '%', polarity: 'higher_better', color: '#34d399' },
  { key: 'emo_empatia', label: 'Empatía Ejecutivo', short: 'Empatía', cat: 'Emoción', unit: '%', polarity: 'higher_better', color: '#22d3ee' },
  { key: 'emo_alivio', label: 'Alivio / Resolución', short: 'Alivio', cat: 'Emoción', unit: '%', polarity: 'higher_better', color: '#6ee7b7' },
  { key: 'emo_saturacion', label: 'Saturación / Hostigam.', short: 'Saturación', cat: 'Emoción', unit: '%', polarity: 'lower_better', color: '#f43f5e' },
  { key: 'emo_evasion', label: 'Evasión / Cierre Defensivo', short: 'Evasión', cat: 'Emoción', unit: '%', polarity: 'lower_better', color: '#fb923c' },
  { key: 'emo_enojo', label: 'Enojo / Frustración', short: 'Enojo', cat: 'Emoción', unit: '%', polarity: 'lower_better', color: '#f43f5e' },
  { key: 'emo_preocupacion', label: 'Preocupación', short: 'Preocup.', cat: 'Emoción', unit: '%', polarity: 'neutral', color: '#f472b6' },
  { key: 'emo_tristeza', label: 'Tristeza / Afectación', short: 'Tristeza', cat: 'Emoción', unit: '%', polarity: 'lower_better', color: '#c084fc' },
  { key: 'emo_miedo', label: 'Miedo / Presión', short: 'Miedo', cat: 'Emoción', unit: '%', polarity: 'lower_better', color: '#c084fc' },
  { key: 'nivel_emocion', label: 'Densidad Emocional', short: 'Nivel Emo.', cat: 'Emoción', unit: '%', polarity: 'neutral', color: '#ec4899' },
  // Posturas ML v2.5
  { key: 'postura_colab', label: 'Postura Colaboradora', short: 'P. Colab', cat: 'Posturas', unit: '%', polarity: 'higher_better', color: '#10b981' },
  { key: 'postura_neutra', label: 'Postura Neutra', short: 'P. Neutra', cat: 'Posturas', unit: '%', polarity: 'neutral', color: '#94a3b8' },
  { key: 'postura_evasiva', label: 'Postura Evasiva', short: 'P. Evasiva', cat: 'Posturas', unit: '%', polarity: 'lower_better', color: '#f59e0b' },
  { key: 'postura_tensa', label: 'Postura Tensa', short: 'P. Tensa', cat: 'Posturas', unit: '%', polarity: 'lower_better', color: '#ef4444' },
  // Operación
  { key: 'ppm', label: 'Velocidad Habla (PPM)', short: 'PPM', cat: 'Operación', unit: 'PPM', polarity: 'neutral', color: '#06b6d4' },
  { key: 'total_gestiones', label: 'Volumen de Gestiones', short: 'Volumen', cat: 'Operación', unit: 'q', polarity: 'higher_better', color: '#38bdf8' },
];

const CATEGORIAS_ORDEN = ['Todas', 'Calidad', 'Riesgo', 'Motivos', 'Emoción', 'Posturas', 'Operación'];

const MATRIX_DEFAULT_VARS = [
  'cal_nota_final', 'cal_copa', 'cal_oferta', 'cal_canales',
  'tiene_riesgo_pct', 'risk_insulto', 'risk_reclamo',
  'tiene_motivo', 'mot_iliquidez', 'mot_no_quiere',
  'tasa_contencion', 'emo_colaboracion', 'emo_empatia', 'emo_saturacion', 'emo_enojo',
  'postura_colab', 'postura_tensa', 'ppm', 'total_gestiones'
];

const METRIC_KEYS = CATALOGO_VARIABLES.map((v) => v.key);

// ── Utilidades estadísticas (WLS / OLS + Pearson Ponderado / Simple + p-value aprox) ──
function calcularEstadisticas(rows, xKey, yKey, weighted = true) {
  const pares = [];
  for (const r of rows) {
    const xv = r[xKey];
    const yv = r[yKey];
    if (xv === null || xv === undefined || yv === null || yv === undefined) continue;
    const x = Number(xv);
    const y = Number(yv);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    // Cuando correlacionamos contra total_gestiones, evitamos ponderar por total_gestiones (auto-peso)
    const useW = weighted && xKey !== 'total_gestiones' && yKey !== 'total_gestiones';
    const w = useW ? Math.max(1, Number(r.total_gestiones) || 1) : 1;
    pares.push({ x, y, w });
  }

  const n = pares.length;
  if (n < 3) {
    const avgX = n > 0 ? pares.reduce((a, p) => a + p.x, 0) / n : 0;
    const avgY = n > 0 ? pares.reduce((a, p) => a + p.y, 0) / n : 0;
    return { r: 0, r2: 0, slope: 0, intercept: 0, avgX, avgY, n, tStat: 0, significativo: false };
  }

  let sumW = 0, sumWX = 0, sumWY = 0;
  for (const p of pares) {
    sumW += p.w;
    sumWX += p.w * p.x;
    sumWY += p.w * p.y;
  }
  const avgX = sumWX / sumW;
  const avgY = sumWY / sumW;

  let cov = 0, varX = 0, varY = 0;
  for (const p of pares) {
    const dx = p.x - avgX;
    const dy = p.y - avgY;
    cov += p.w * dx * dy;
    varX += p.w * dx * dx;
    varY += p.w * dy * dy;
  }

  const denom = Math.sqrt(varX * varY);
  const rRaw = denom > 1e-12 ? cov / denom : 0;
  const r = Math.max(-1, Math.min(1, rRaw));
  const r2 = r * r;
  const slope = varX > 1e-12 ? cov / varX : 0;
  const intercept = avgY - slope * avgX;

  // Test t sobre n grupos independientes
  const tStat = n > 2 && Math.abs(r) < 0.9999
    ? Math.abs(r) * Math.sqrt((n - 2) / Math.max(1e-9, 1 - r2))
    : (Math.abs(r) >= 0.9999 ? 99 : 0);
  const significativo = n >= 5 && tStat >= 1.96; // ~p < 0.05

  return { r, r2, slope, intercept, avgX, avgY, n, tStat, significativo };
}

function fmtYmd(ymd) {
  const s = String(ymd || '');
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

function fmtValue(val, unit) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const num = Number(val);
  if (unit === 'q') return Math.round(num).toLocaleString('es-CL');
  if (unit === 'PPM') return `${num.toFixed(0)} PPM`;
  if (unit === '%') return `${num.toFixed(1)}%`;
  return num.toFixed(1);
}

const getPearsonStyles = (r, isDiag) => {
  if (isDiag) return { bg: 'rgba(255,255,255,0.04)', text: '#64748b' };
  const abs = Math.abs(r);
  if (abs < 0.12) return { bg: 'rgba(30,41,59,0.45)', text: '#64748b' };
  if (r > 0) {
    const a = Math.min(0.85, 0.14 + abs * 0.72);
    return { bg: `rgba(16, 185, 129, ${a.toFixed(2)})`, text: abs >= 0.35 ? '#ecfdf5' : '#6ee7b7' };
  }
  const a = Math.min(0.85, 0.14 + abs * 0.72);
  return { bg: `rgba(244, 63, 94, ${a.toFixed(2)})`, text: abs >= 0.35 ? '#fff1f2' : '#fda4af' };
};

export default function Correlacion({
  data = [],
  isFetching = false,
  nivelAgregacion: externalNivel,
  onChangeNivelAgregacion,
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const [activeTab, setActiveTab] = useState('insights'); // 'insights' | 'scatter' | 'explorer'
  const [varX, setVarX] = useState('cal_nota_final');
  const [varY, setVarY] = useState('cal_copa');
  const [internalNivel, setInternalNivel] = useState('ejecutivo'); // 'ejecutivo' | 'empresa' | 'fecha' | 'registro'
  const nivelAgregacion = externalNivel || internalNivel;
  const [ponderado, setPonderado] = useState(true);
  const [minGestiones, setMinGestiones] = useState(0); // 0 | 10 | 30
  const [soloCruzados, setSoloCruzados] = useState(true);
  const [filtroCatMatriz, setFiltroCatMatriz] = useState('Todas');
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [sortExplorer, setSortExplorer] = useState({ key: 'total_gestiones', dir: 'desc' });
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);
  const scatterRef = useRef(null);
  const matrixRef = useRef(null);

  const isAggPayload = Boolean(data && !Array.isArray(data) && Array.isArray(data.rows));
  const hasData = isAggPayload ? data.rows.length > 0 : (Array.isArray(data) && data.length > 0);

  const varXMeta = useMemo(() => CATALOGO_VARIABLES.find((v) => v.key === varX) || CATALOGO_VARIABLES[0], [varX]);
  const varYMeta = useMemo(() => CATALOGO_VARIABLES.find((v) => v.key === varY) || CATALOGO_VARIABLES[1], [varY]);

  // 1. Agregación: usa payload pre-agregado SQL (<400ms) cuando viene de /cubo/aggregate, o agrupa crudo en Detalle
  const datosAgrupados = useMemo(() => {
    if (!hasData) return [];

    if (isAggPayload) {
      const grp = data.group_by || 'ejecutivo';
      return data.rows.map((r) => {
        const rawLabel = String(r.dim_primary ?? 'Sin Dato');
        const label = grp === 'fecha_id' ? fmtYmd(rawLabel) : rawLabel;
        const out = {
          id: rawLabel,
          label,
          sublabel: `${Number(r.filas_origen || 0)} registros origen`,
          total_gestiones: Number(r.total_gestiones) || 0,
        };
        for (const k of METRIC_KEYS) {
          if (k === 'total_gestiones') continue;
          const v = r[k];
          if (v === null || v === undefined || (k === 'ppm' && Number(v) <= 0)) {
            out[k] = null;
          } else {
            out[k] = Number(v);
          }
        }
        return out;
      });
    }

    if (!Array.isArray(data)) return [];

    if (nivelAgregacion === 'registro') {
      return data.map((r, idx) => {
        const obj = {
          id: `${r.ejecutivo}_${r.empresa}_${r.contacto}_${r.fecha_id}_${idx}`,
          label: `${r.ejecutivo || 'N/A'}`,
          sublabel: `${r.empresa || ''} · ${r.contacto || ''} · ${fmtYmd(r.fecha_id)}`,
          empresa: r.empresa || 'N/A',
          contacto: r.contacto || 'N/A',
          total_gestiones: Number(r.total_gestiones) || 0,
        };
        for (const k of METRIC_KEYS) {
          if (k === 'total_gestiones') continue;
          const v = r[k];
          obj[k] = v === null || v === undefined ? null : Number(v);
        }
        return obj;
      });
    }

    const grupos = {};
    for (const r of data) {
      let keyVal = '';
      let label = '';
      let sublabel = '';
      if (nivelAgregacion === 'ejecutivo') {
        keyVal = r.ejecutivo || 'Sin Ejecutivo';
        label = keyVal;
        sublabel = r.empresa || 'Múltiples carteras';
      } else if (nivelAgregacion === 'empresa') {
        keyVal = r.empresa || 'Sin Cartera';
        label = keyVal;
        sublabel = 'Cartera agregada';
      } else {
        keyVal = String(r.fecha_id || '');
        label = fmtYmd(keyVal);
        sublabel = 'Consolidado diario';
      }

      if (!grupos[keyVal]) {
        grupos[keyVal] = {
          id: keyVal,
          label,
          sublabel,
          empresasSet: new Set(),
          total_gestiones: 0,
          sumTension: 0,
          sumContenidos: 0,
          sums: {},
          weights: {},
        };
      }
      const g = grupos[keyVal];
      const w = Math.max(0, Number(r.total_gestiones) || 0);
      g.total_gestiones += w;
      if (r.empresa) g.empresasSet.add(r.empresa);
      g.sumTension += Number(r.casos_tension) || 0;
      g.sumContenidos += Number(r.casos_contenidos) || 0;

      for (const k of METRIC_KEYS) {
        if (k === 'total_gestiones' || k === 'tasa_contencion') continue;
        const val = r[k];
        if (val !== null && val !== undefined && Number.isFinite(Number(val)) && w > 0) {
          // Para PPM, 0 significa sin transcripción válida si hubo registros sin audio
          if (k === 'ppm' && Number(val) <= 0) continue;
          g.sums[k] = (g.sums[k] || 0) + Number(val) * w;
          g.weights[k] = (g.weights[k] || 0) + w;
        }
      }
    }

    return Object.values(grupos)
      .map((g) => {
        const out = {
          id: g.id,
          label: g.label,
          sublabel:
            nivelAgregacion === 'ejecutivo' && g.empresasSet.size > 1
              ? `${g.empresasSet.size} carteras`
              : Array.from(g.empresasSet).slice(0, 2).join(', ') || g.sublabel,
          total_gestiones: g.total_gestiones,
        };
        for (const k of METRIC_KEYS) {
          if (k === 'total_gestiones') continue;
          if (k === 'tasa_contencion') {
            out[k] = g.sumTension > 0 ? Math.round((g.sumContenidos * 10000) / g.sumTension) / 100 : null;
          } else {
            out[k] = g.weights[k] > 0 ? Math.round((g.sums[k] / g.weights[k]) * 100) / 100 : null;
          }
        }
        return out;
      })
      .sort((a, b) => b.total_gestiones - a.total_gestiones);
  }, [data, hasData, isAggPayload, nivelAgregacion]);

  // 2. Filtro de volumen mínimo
  const datosFiltrados = useMemo(() => {
    if (minGestiones <= 0) return datosAgrupados;
    return datosAgrupados.filter((d) => d.total_gestiones >= minGestiones);
  }, [datosAgrupados, minGestiones]);

  const totalGestionesUniverso = useMemo(
    () => datosFiltrados.reduce((acc, r) => acc + (r.total_gestiones || 0), 0),
    [datosFiltrados]
  );

  // 3. Variables activas en la matriz según filtro de categoría
  const variablesMatriz = useMemo(() => {
    if (filtroCatMatriz === 'Todas') {
      return CATALOGO_VARIABLES.filter((v) => MATRIX_DEFAULT_VARS.includes(v.key));
    }
    return CATALOGO_VARIABLES.filter((v) => v.cat === filtroCatMatriz);
  }, [filtroCatMatriz]);

  // 4. Matriz de Pearson para la pestaña Matriz & Insights
  const matrizCorrelacion = useMemo(() => {
    if (datosFiltrados.length < 3) return {};
    const m = {};
    for (let i = 0; i < variablesMatriz.length; i++) {
      const vi = variablesMatriz[i].key;
      m[vi] = m[vi] || {};
      m[vi][vi] = 1;
      for (let j = i + 1; j < variablesMatriz.length; j++) {
        const vj = variablesMatriz[j].key;
        const { r } = calcularEstadisticas(datosFiltrados, vi, vj, ponderado);
        m[vi][vj] = r;
        m[vj] = m[vj] || {};
        m[vj][vi] = r;
      }
    }
    return m;
  }, [datosFiltrados, variablesMatriz, ponderado]);

  // 5. Descubrimiento automático de Top Correlaciones (sobre variables clave para velocidad + precisión)
  const topInsights = useMemo(() => {
    if (datosFiltrados.length < 5) return [];
    const pool = CATALOGO_VARIABLES.filter((v) => {
      // Verifica que existan al menos 5 valores distintos o no-nulos
      let nonZero = 0;
      for (const r of datosFiltrados) {
        if (r[v.key] !== null && r[v.key] !== undefined && Number(r[v.key]) !== 0) nonZero++;
        if (nonZero >= 3) return true;
      }
      return false;
    });

    const pares = [];
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const v1 = pool[i];
        const v2 = pool[j];
        if (soloCruzados && v1.cat === v2.cat) continue;
        // Evita sub-métricas triviales (ej: tiene_riesgo vs risk_insulto)
        if ((v1.key === 'tiene_riesgo_pct' && v2.cat === 'Riesgo') || (v2.key === 'tiene_riesgo_pct' && v1.cat === 'Riesgo')) continue;
        if ((v1.key === 'tiene_motivo' && v2.cat === 'Motivos') || (v2.key === 'tiene_motivo' && v1.cat === 'Motivos')) continue;

        const st = calcularEstadisticas(datosFiltrados, v1.key, v2.key, ponderado);
        if (st.n >= 5 && Math.abs(st.r) >= 0.15) {
          pares.push({
            xKey: v1.key,
            xLabel: v1.label,
            xCat: v1.cat,
            yKey: v2.key,
            yLabel: v2.label,
            yCat: v2.cat,
            r: st.r,
            r2: st.r2,
            n: st.n,
            significativo: st.significativo,
            cruzado: v1.cat !== v2.cat,
          });
        }
      }
    }
    pares.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
    return pares.slice(0, 12);
  }, [datosFiltrados, ponderado, soloCruzados]);

  // 6. Estadísticas del cruce activo (X vs Y), puntos scatter y regresión lineal
  const scatterAnalysis = useMemo(() => {
    const empty = {
      stats: { r: 0, r2: 0, slope: 0, intercept: 0, avgX: 0, avgY: 0, n: 0, tStat: 0, significativo: false },
      puntos: [],
      lineaRegresion: [],
      cuadrantes: { q1: [], q2: [], q3: [], q4: [] },
      domainX: [0, 100],
      domainY: [0, 100],
    };
    if (datosFiltrados.length === 0) return empty;

    const stats = calcularEstadisticas(datosFiltrados, varX, varY, ponderado);
    const xLowerBest = varXMeta.polarity === 'lower_better';
    const yLowerBest = varYMeta.polarity === 'lower_better';

    const puntos = [];
    const cuadrantes = { q1: [], q2: [], q3: [], q4: [] };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (const row of datosFiltrados) {
      const xv = row[varX];
      const yv = row[varY];
      if (xv === null || xv === undefined || yv === null || yv === undefined) continue;
      const x = Number(xv);
      const y = Number(yv);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const xOpt = xLowerBest ? x <= stats.avgX : x >= stats.avgX;
      const yOpt = yLowerBest ? y <= stats.avgY : y >= stats.avgY;

      let cuad = 'Q1';
      let cuadColor = '#10b981';
      if (xOpt && yOpt) {
        cuad = 'Q1';
        cuadColor = '#10b981';
      } else if (!xOpt && yOpt) {
        cuad = 'Q2';
        cuadColor = '#22d3ee';
      } else if (!xOpt && !yOpt) {
        cuad = 'Q3';
        cuadColor = '#f43f5e';
      } else {
        cuad = 'Q4';
        cuadColor = '#f59e0b';
      }

      const pt = {
        id: row.id,
        label: row.label,
        sublabel: row.sublabel,
        x,
        y,
        z: Math.max(1, row.total_gestiones),
        cuad,
        cuadColor,
        raw: row,
      };
      puntos.push(pt);
      cuadrantes[cuad.toLowerCase()].push(pt);
    }

    if (puntos.length === 0) return empty;

    // Padding limpio en dominios para que los bordes no corten burbujas
    const padX = Math.max(1, (maxX - minX) * 0.08);
    const padY = Math.max(1, (maxY - minY) * 0.08);
    const dMinX = Math.max(0, Math.floor(minX - padX));
    const dMaxX = Math.ceil(maxX + padX);
    const dMinY = Math.max(0, Math.floor(minY - padY));
    const dMaxY = Math.ceil(maxY + padY);

    const lineaRegresion = stats.n >= 3 && maxX > minX
      ? [
          { x: minX, y: Math.max(dMinY, Math.min(dMaxY, stats.slope * minX + stats.intercept)) },
          { x: maxX, y: Math.max(dMinY, Math.min(dMaxY, stats.slope * maxX + stats.intercept)) },
        ]
      : [];

    return {
      stats,
      puntos,
      lineaRegresion,
      cuadrantes,
      domainX: [dMinX, dMaxX === dMinX ? dMinX + 10 : dMaxX],
      domainY: [dMinY, dMaxY === dMinY ? dMinY + 10 : dMaxY],
    };
  }, [datosFiltrados, varX, varY, ponderado, varXMeta, varYMeta]);

  // Ordenamiento tabla explorador
  const explorerRows = useMemo(() => {
    const arr = [...scatterAnalysis.puntos];
    const { key, dir } = sortExplorer;
    arr.sort((a, b) => {
      const av = key === 'label' ? a.label : key === 'total_gestiones' ? a.z : a[key] ?? a.raw?.[key] ?? 0;
      const bv = key === 'label' ? b.label : key === 'total_gestiones' ? b.z : b[key] ?? b.raw?.[key] ?? 0;
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return arr;
  }, [scatterAnalysis.puntos, sortExplorer]);

  const toggleSort = (key) => {
    setSortExplorer((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }));
  };

  const handleSelectPair = (xK, yK, switchTab = true) => {
    setVarX(xK);
    setVarY(yK);
    setSelectedEntity(null);
    if (switchTab) setActiveTab('scatter');
  };

  const handleSwapVars = () => {
    setVarX(varY);
    setVarY(varX);
    setSelectedEntity(null);
  };

  const handleExportCsv = () => {
    const headers = ['Entidad', 'Detalle', 'Gestiones', varXMeta.label, varYMeta.label, 'Cuadrante', 'Nota_QA', 'COPA_%', 'Riesgo_%', 'Contencion_%', 'PPM'];
    const lines = [
      headers.join(','),
      ...explorerRows.map((p) => [
        `"${String(p.label).replace(/"/g, '""')}"`,
        `"${String(p.sublabel || '').replace(/"/g, '""')}"`,
        p.z,
        p.x.toFixed(2),
        p.y.toFixed(2),
        p.cuad,
        p.raw?.cal_nota_final ?? '',
        p.raw?.cal_copa ?? '',
        p.raw?.tiene_riesgo_pct ?? '',
        p.raw?.tasa_contencion ?? '',
        p.raw?.ppm ?? '',
      ].join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_Correlacion_${varX}_vs_${varY}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (exportingPdf || !hasData) return;
    setExportingPdf(true);
    try {
      const agLabel =
        nivelAgregacion === 'ejecutivo' ? 'Por Ejecutivo'
          : nivelAgregacion === 'empresa' ? 'Por Cartera'
          : nivelAgregacion === 'fecha' ? 'Por Día' : 'Detalle Granular';
      const metaItems = [
        ['PERÍODO AUDITADO', fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : 'Histórico Completo'],
        ['CARTERAS / MANDANTES', formatFilterList(empsSel, 'Todas las Carteras')],
        ['EJECUTIVOS', formatFilterList(ejesSel, 'Todos los Ejecutivos')],
        ['CONTACTABILIDAD', formatFilterList(contSel, 'Todos (CP / CD / CI)')],
        ['UNIVERSO AUDITADO', `${totalGestionesUniverso.toLocaleString('es-CL')} gestiones (${agLabel})`],
        ['MÉTODO ESTADÍSTICO', ponderado ? 'Pearson Ponderado (WLS)' : 'Pearson Simple (OLS)'],
      ];
      await exportCorrelacionPdf({
        refs: { kpisRef, scatterRef, matrixRef },
        meta: metaItems,
        topInsights,
        stats: scatterAnalysis.stats,
        varXMeta,
        varYMeta,
        cuadrantes: scatterAnalysis.cuadrantes,
        metaConfig: {
          agrupacion: agLabel,
          metodo: ponderado ? 'Pearson Ponderado (por volumen)' : 'Pearson Simple (unweighted)',
        },
      });
    } catch (e) {
      console.error('Error exportando PDF Correlación:', e);
      window.alert(`No se pudo generar el PDF de Correlación: ${e?.message || 'Error inesperado'}`);
    } finally {
      setExportingPdf(false);
    }
  };

  // Semántica descriptiva para los 4 cuadrantes según polaridad real
  const cuadMeta = useMemo(() => {
    const xLabelPos = varXMeta.polarity === 'lower_better' ? 'Bajo' : 'Alto';
    const xLabelNeg = varXMeta.polarity === 'lower_better' ? 'Alto' : 'Bajo';
    const yLabelPos = varYMeta.polarity === 'lower_better' ? 'Bajo' : 'Alto';
    const yLabelNeg = varYMeta.polarity === 'lower_better' ? 'Alto' : 'Bajo';
    return {
      q1: { title: 'Zona Óptima (Líderes)', desc: `${varXMeta.short} ${xLabelPos} · ${varYMeta.short} ${yLabelPos}`, color: 'emerald', bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.28)', text: '#34d399' },
      q2: { title: 'En Desarrollo / Mixto', desc: `${varXMeta.short} ${xLabelNeg} · ${varYMeta.short} ${yLabelPos}`, color: 'cyan', bg: 'rgba(34,211,238,0.08)', border: 'rgba(34,211,238,0.28)', text: '#22d3ee' },
      q4: { title: 'Desbalance / Potencial', desc: `${varXMeta.short} ${xLabelPos} · ${varYMeta.short} ${yLabelNeg}`, color: 'amber', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.28)', text: '#fbbf24' },
      q3: { title: 'Zona Crítica (Foco)', desc: `${varXMeta.short} ${xLabelNeg} · ${varYMeta.short} ${yLabelNeg}`, color: 'rose', bg: 'rgba(244,63,94,0.08)', border: 'rgba(244,63,94,0.28)', text: '#fb7185' },
    };
  }, [varXMeta, varYMeta]);

  // ── Skeleton inicial mientras carga ──
  if (isFetching && !hasData) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-[#141D2F] border border-[#283548]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#141D2F] border border-[#283548]" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-[#141D2F] border border-[#283548]" />
      </div>
    );
  }

  if (!isFetching && !hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 rounded-2xl bg-[#141D2F]/80 border border-[#283548] text-center">
        <AppleEmoji emoji="📐" size={44} className="mb-4" />
        <h3 className="text-lg font-bold text-white">Sin registros disponibles para correlacionar</h3>
        <p className="text-sm text-slate-400 mt-1 max-w-md">
          Ajusta el rango de fechas o limpia los filtros activos para explorar correlaciones y dispersión.
        </p>
      </div>
    );
  }

  const { stats, puntos, lineaRegresion, cuadrantes, domainX, domainY } = scatterAnalysis;
  const bestInsight = topInsights[0];
  const strengthText =
    Math.abs(stats.r) >= 0.7 ? 'Muy Fuerte'
      : Math.abs(stats.r) >= 0.45 ? 'Moderada-Alta'
      : Math.abs(stats.r) >= 0.25 ? 'Leve-Moderada'
      : 'Débil / Dispersa';

  return (
    <div className="space-y-6 pb-10 relative">
      {/* Indicador flotante cuando actualiza filtros en caliente */}
      {isFetching && hasData && (
        <div className="fixed top-20 right-6 z-40 flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/95 border border-pink-500/40 shadow-xl backdrop-blur-md text-xs font-semibold text-pink-300">
          <IconSvg name="refresh" className="w-3.5 h-3.5 animate-spin" />
          Recalculando correlaciones...
        </div>
      )}

      {/* ── Header Ejecutivo ── */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-pink-500/15 text-pink-300 border border-pink-500/30">
                <AppleEmoji emoji="📐" size={14} /> Motor Estadístico Multivariante
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800/80 text-slate-300 border border-slate-700/80">
                {ponderado ? 'Pearson Ponderado (WLS)' : 'Pearson Simple (OLS)'}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800/80 text-cyan-300 border border-slate-700/80">
                {CATALOGO_VARIABLES.length} Dimensiones v2.5
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Correlación, Regresión & Dispersión Operativa
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Descubre qué variables de calidad, clima emocional, posturas o ritmo (PPM) impulsan el compromiso (COPA) o disparan alertas de riesgo.
            </p>
          </div>

          {/* Tabs + Acciones */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'insights', label: 'Insights & Matriz', emoji: '📊' },
                { id: 'scatter', label: 'Dispersión & Cuadrantes', emoji: '🧭' },
                { id: 'explorer', label: 'Datos', emoji: '📋' },
              ].map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      active
                        ? 'bg-pink-500/20 text-pink-300 border border-pink-500/40 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <AppleEmoji emoji={t.emoji} size={13} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#0B0F19] text-slate-300 border border-[#283548] hover:border-cyan-500/50 hover:text-cyan-300 transition-all"
              title="Exportar datos del cruce activo en CSV"
            >
              <IconSvg name="download" className="w-3.5 h-3.5" />
              CSV
            </button>

            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white shadow-lg shadow-pink-500/20 transition-all disabled:opacity-50"
            >
              <IconSvg name="download" className="w-3.5 h-3.5" />
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        {/* ── Toolbar de Configuración Analítica ── */}
        <div className="mt-5 pt-4 border-t border-[#283548]/80 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          {/* Ejes X ↔ Y */}
          <div className="lg:col-span-6 flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 truncate">
                Variable Eje X (Causa / Predictor)
              </label>
              <select
                value={varX}
                onChange={(e) => { setVarX(e.target.value); setSelectedEntity(null); }}
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs font-semibold text-white focus:outline-none focus:border-pink-500"
              >
                {CATEGORIAS_ORDEN.filter((c) => c !== 'Todas').map((cat) => (
                  <optgroup key={cat} label={`── ${cat} ──`} className="bg-[#0B0F19] text-slate-300">
                    {CATALOGO_VARIABLES.filter((v) => v.cat === cat).map((v) => (
                      <option key={v.key} value={v.key}>{v.label} ({v.unit})</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwapVars}
              className="p-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-slate-300 hover:text-pink-300 hover:border-pink-500/50 transition-all shrink-0 self-center sm:self-end cursor-pointer"
              title="Intercambiar Ejes X ↔ Y"
            >
              <IconSvg name="swap" className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 truncate">
                Variable Eje Y (Resultado / Impacto)
              </label>
              <select
                value={varY}
                onChange={(e) => { setVarY(e.target.value); setSelectedEntity(null); }}
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs font-semibold text-white focus:outline-none focus:border-purple-500"
              >
                {CATEGORIAS_ORDEN.filter((c) => c !== 'Todas').map((cat) => (
                  <optgroup key={cat} label={`── ${cat} ──`} className="bg-[#0B0F19] text-slate-300">
                    {CATALOGO_VARIABLES.filter((v) => v.cat === cat).map((v) => (
                      <option key={v.key} value={v.key}>{v.label} ({v.unit})</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          {/* Nivel Agrupación */}
          <div className="lg:col-span-3 relative z-30 min-w-0">
            <div className="relative group inline-block mb-1 max-w-full">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 cursor-help inline-flex items-center gap-1 truncate">
                <span>Agrupación (n = {datosFiltrados.length})</span>
                <span className="text-cyan-400/80">ⓘ</span>
              </label>
              <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-cyan-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] font-normal text-slate-300 leading-relaxed space-y-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Unidad de Observación (n = {datosFiltrados.length})</div>
                <p>Define qué representa cada punto en el cálculo y gráfico:</p>
                <p className="text-[10px] text-slate-400">
                  <b className="text-white">Ejec.</b> = 1 punto por ejecutivo · <b className="text-white">Cart.</b> = 1 por cartera · <b className="text-white">Día</b> = 1 por fecha · <b className="text-white">Det.</b> = detalle diario (Ejecutivo × Cartera × Día).
                </p>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'ejecutivo', label: 'Ejec.' },
                { id: 'empresa', label: 'Cart.' },
                { id: 'fecha', label: 'Día' },
                { id: 'registro', label: 'Det.' },
              ].map((ag) => {
                const active = nivelAgregacion === ag.id;
                return (
                  <button
                    key={ag.id}
                    onClick={() => {
                      setSelectedEntity(null);
                      if (onChangeNivelAgregacion) onChangeNivelAgregacion(ag.id);
                      else setInternalNivel(ag.id);
                    }}
                    className={`flex items-center justify-center py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                      active ? 'bg-slate-700/90 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{ag.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ponderación + Volumen mínimo */}
          <div className="lg:col-span-3 flex items-center justify-start lg:justify-end gap-1.5 relative z-30 min-w-0">
            <div className="relative group">
              <button
                type="button"
                onClick={() => setPonderado((p) => !p)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  ponderado
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#0B0F19] text-slate-400 border-[#283548] hover:text-slate-200'
                }`}
              >
                <span>{ponderado ? '⚖️ Ponderado' : '⚖️ Simple'}</span>
                <span className="text-[9px] opacity-75">ⓘ</span>
              </button>
              <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-emerald-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] font-normal text-slate-300 leading-relaxed space-y-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  {ponderado ? 'Modo Ponderado por Volumen (Recomendado)' : 'Modo Simple (Sin Ponderar)'}
                </div>
                <p>
                  <b className="text-emerald-300">Ponderado</b>: da más peso a ejecutivos/grupos con <b>más llamadas</b>, evitando que casos con 1–2 llamadas distorsionen la relación.
                </p>
                <p className="text-[10px] text-slate-400">
                  <b className="text-white">Simple</b>: trata todos los puntos por igual sin importar su volumen de gestiones.
                </p>
              </div>
            </div>
            <div className="relative group">
              <select
                value={minGestiones}
                onChange={(e) => setMinGestiones(Number(e.target.value))}
                className="px-2 py-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-[11px] font-bold text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value={0}>Mín. 1 llam.</option>
                <option value={10}>Vol. ≥10</option>
                <option value={30}>Vol. ≥30</option>
              </select>
              <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute right-0 top-full mt-2 w-72 z-50 bg-[#0B0F19]/98 border border-slate-500/40 rounded-2xl p-3 shadow-2xl backdrop-blur-xl text-[11px] font-normal text-slate-300 leading-relaxed">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-200 mb-0.5">Filtro de Volumen Mínimo</div>
                Excluye puntos con pocas llamadas (ej. &lt;10 o &lt;30) para evitar ruido estadístico en la correlación.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4 Macro KPIs ── */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 relative z-20">
        {/* KPI 1: Universo */}
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg relative group hover:border-cyan-500/40 transition-all cursor-help">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1">UNIVERSO EVALUADO <span className="text-[10px] text-cyan-400/75">ⓘ</span></span>
            <IconSvg name="filter" className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white">
              {stats.n.toLocaleString('es-CL')}
            </span>
            <span className="text-xs font-bold text-cyan-400">
              {nivelAgregacion === 'ejecutivo' ? 'ejecutivos'
                : nivelAgregacion === 'empresa' ? 'carteras'
                : nivelAgregacion === 'fecha' ? 'días' : 'registros'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            {totalGestionesUniverso.toLocaleString('es-CL')} gestiones totales · {minGestiones > 0 ? `Filtro ≥${minGestiones} llam.` : 'Sin recorte mínimo'}
          </p>
          <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-cyan-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] text-slate-300 leading-relaxed space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Universo de Puntos (n)</div>
            <p>Total de entidades o grupos válidos incluidos en el análisis según la agrupación elegida y el filtro mínimo de llamadas.</p>
          </div>
        </div>

        {/* KPI 2: Correlación Activa */}
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg relative group hover:border-emerald-500/40 transition-all cursor-help">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1">PEARSON ACTIVO (r / R²) <span className="text-[10px] text-emerald-400/75">ⓘ</span></span>
            <IconSvg name={stats.r >= 0 ? 'trendUp' : 'trendDown'} className={`w-4 h-4 ${stats.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className={`text-2xl font-extrabold ${stats.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {stats.r > 0 ? `+${stats.r.toFixed(3)}` : stats.r.toFixed(3)}
            </span>
            <span className="text-xs font-bold text-slate-300 bg-slate-800 px-2 py-0.5 rounded-md">
              R² = {(stats.r2 * 100).toFixed(1)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5 flex items-center justify-between">
            <span>{strengthText} · m = {stats.slope.toFixed(3)}</span>
            <span className={stats.significativo ? 'text-emerald-400 font-bold' : 'text-amber-400 font-semibold'}>
              {stats.significativo ? 'p < 0.05 ✓' : 'No signif.'}
            </span>
          </p>
          <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-emerald-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] text-slate-300 leading-relaxed space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">¿Cómo leer r, R² y p &lt; 0.05?</div>
            <p><b className="text-white">r (-1 a +1)</b>: + suben juntas, − si una sube la otra baja, cerca de 0 = sin relación.</p>
            <p className="text-[10px] text-slate-400"><b className="text-white">R²</b> = % de variación de Y explicada por X · <b className="text-emerald-300">p &lt; 0.05</b> = relación estadísticamente real (no azar).</p>
          </div>
        </div>

        {/* KPI 3: Mayor Descubrimiento */}
        <div
          onClick={() => bestInsight && handleSelectPair(bestInsight.xKey, bestInsight.yKey, true)}
          className={`rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg transition-all relative group ${
            bestInsight ? 'cursor-pointer hover:border-pink-500/50 hover:bg-[#182238]' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1">MAYOR CORRELACIÓN HALLADA <span className="text-[10px] text-pink-400/75">ⓘ</span></span>
            <IconSvg name="sparkles" className="w-4 h-4 text-pink-400" />
          </div>
          {bestInsight ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className={`text-2xl font-extrabold ${bestInsight.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {bestInsight.r > 0 ? `+${bestInsight.r.toFixed(2)}` : bestInsight.r.toFixed(2)}
                </span>
                <span className="text-xs font-bold text-pink-300 truncate">
                  {bestInsight.xLabel} ↔ {bestInsight.yLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Clic para graficar en Dispersión · R² {(bestInsight.r2 * 100).toFixed(0)}%
              </p>
            </>
          ) : (
            <div className="mt-3 text-xs text-slate-500">Necesita ≥ 5 grupos con variación</div>
          )}
          <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-pink-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] text-slate-300 leading-relaxed space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-pink-300">Hallazgo Automático Principal</div>
            <p>El par de variables de distintos módulos con mayor fuerza de correlación (|r|) en el período actual. Haz clic para abrirlo en el gráfico de dispersión.</p>
          </div>
        </div>

        {/* KPI 4: Balance de Cuadrantes */}
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg relative group hover:border-purple-500/40 transition-all cursor-help">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span className="inline-flex items-center gap-1">CUADRANTES EXTREMOS <span className="text-[10px] text-purple-400/75">ⓘ</span></span>
            <IconSvg name="check" className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div>
              <span className="text-xl font-extrabold text-emerald-400">{cuadrantes.q1.length}</span>
              <span className="text-[10px] text-slate-400 block font-semibold">Q1 Óptimos</span>
            </div>
            <div className="h-7 w-px bg-[#283548]" />
            <div>
              <span className="text-xl font-extrabold text-rose-400">{cuadrantes.q3.length}</span>
              <span className="text-[10px] text-slate-400 block font-semibold">Q3 Críticos</span>
            </div>
            <div className="h-7 w-px bg-[#283548]" />
            <div>
              <span className="text-sm font-bold text-slate-200">{cuadrantes.q2.length + cuadrantes.q4.length}</span>
              <span className="text-[10px] text-slate-400 block font-semibold">Q2/Q4 Mixtos</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            Medias: X = {fmtValue(stats.avgX, varXMeta.unit)} · Y = {fmtValue(stats.avgY, varYMeta.unit)}
          </p>
          <div className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 bg-[#0B0F19]/98 border border-purple-400/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl text-[11px] text-slate-300 leading-relaxed space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-purple-300">Distribución en Cuadrantes (respecto al promedio)</div>
            <p><b className="text-emerald-300">Q1 Óptimos</b>: sobre la media en X e Y · <b className="text-rose-300">Q3 Críticos</b>: bajo la media en ambos (prioridad de coaching).</p>
          </div>
        </div>
      </div>

      {/* ── TAB 1: INSIGHTS & MATRIZ ── */}
      {activeTab === 'insights' && (
        <div className="space-y-6">
          {/* Panel Descubrimientos Automáticos */}
          <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <IconSvg name="sparkles" className="w-4 h-4 text-pink-400" />
                  Top Descubrimientos Automáticos (Pearson |r| ≥ 0.15, n ≥ 5)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Haz clic en cualquier tarjeta para abrir su gráfico de dispersión, regresión y cuadrantes.
                </p>
              </div>
              <button
                onClick={() => setSoloCruzados((s) => !s)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  soloCruzados
                    ? 'bg-pink-500/15 text-pink-300 border-pink-500/40'
                    : 'bg-[#0B0F19] text-slate-400 border-[#283548]'
                }`}
              >
                {soloCruzados ? '✦ Solo Cruces Entre Áreas' : '✦ Incluir Misma Área'}
              </button>
            </div>

            {topInsights.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 bg-[#0B0F19]/50 rounded-xl border border-[#283548]/60">
                No hay suficientes observaciones (mínimo 5 grupos con variación) para detectar correlaciones significativas en esta selección.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {topInsights.slice(0, 9).map((ins, i) => {
                  const pos = ins.r >= 0;
                  const active = varX === ins.xKey && varY === ins.yKey;
                  return (
                    <button
                      key={`${ins.xKey}_${ins.yKey}_${i}`}
                      onClick={() => handleSelectPair(ins.xKey, ins.yKey, true)}
                      className={`text-left p-3.5 rounded-xl border transition-all ${
                        active
                          ? 'bg-pink-500/15 border-pink-500/60 shadow-lg'
                          : 'bg-[#0B0F19]/75 border-[#283548] hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {ins.xCat} → {ins.yCat}
                        </span>
                        <span className={`text-sm font-extrabold ${pos ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {pos ? `+${ins.r.toFixed(2)}` : ins.r.toFixed(2)}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-bold text-white leading-snug">
                        {ins.xLabel} <span className="text-slate-500">vs</span> {ins.yLabel}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>R²: {(ins.r2 * 100).toFixed(0)}% · n={ins.n}</span>
                        <span className={ins.significativo ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                          {ins.significativo ? 'Significativa' : 'Tendencia'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Matriz de Calor de Pearson */}
          <div ref={matrixRef} className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <AppleEmoji emoji="📊" size={16} />
                  Matriz de Correlación de Pearson ({variablesMatriz.length}×{variablesMatriz.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verde (+1.0): suben juntas · Rojo (-1.0): relación inversa. Haz clic en cualquier celda para graficar X vs Y.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIAS_ORDEN.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFiltroCatMatriz(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      filtroCatMatriz === cat
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-[#0B0F19] text-slate-400 border-[#283548] hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {datosFiltrados.length < 3 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Se requieren al menos 3 entidades para construir la matriz de Pearson.
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-[#141D2F] text-left p-2 text-slate-400 font-bold border-b border-[#283548] min-w-[165px] align-bottom">
                        Dimensión
                      </th>
                      {variablesMatriz.map((v) => (
                        <th
                          key={v.key}
                          className="h-28 p-0 align-bottom font-bold text-slate-300 border-b border-[#283548] min-w-[46px] relative"
                          title={v.label}
                        >
                          <div className="relative h-28 w-full flex items-end justify-center pb-2">
                            <span
                              className="block whitespace-nowrap text-[10px] font-bold text-slate-300 origin-bottom-left"
                              style={{ transform: 'translateX(12px) rotate(-45deg)' }}
                            >
                              {v.short}
                            </span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {variablesMatriz.map((rowVar) => (
                      <tr key={rowVar.key} className="hover:bg-slate-800/30">
                        <td className="sticky left-0 z-10 bg-[#141D2F] p-2 font-bold text-slate-200 border-b border-[#283548]/60 whitespace-nowrap">
                          {rowVar.label}
                        </td>
                        {variablesMatriz.map((colVar) => {
                          const isDiag = rowVar.key === colVar.key;
                          const val = matrizCorrelacion[rowVar.key]?.[colVar.key] ?? 0;
                          const st = getPearsonStyles(val, isDiag);
                          const isSelectedPair =
                            (varX === rowVar.key && varY === colVar.key) ||
                            (varX === colVar.key && varY === rowVar.key);
                          return (
                            <td
                              key={colVar.key}
                              onClick={() => !isDiag && handleSelectPair(rowVar.key, colVar.key, true)}
                              style={{ backgroundColor: st.bg, color: st.text }}
                              className={`p-1.5 text-center font-mono font-bold border border-[#0B0F19]/80 transition-transform ${
                                isDiag ? 'cursor-default' : 'cursor-pointer hover:scale-105'
                              } ${isSelectedPair && !isDiag ? 'ring-2 ring-pink-400 z-10 relative' : ''}`}
                              title={isDiag ? rowVar.label : `${rowVar.label} vs ${colVar.label}: r = ${val.toFixed(3)}`}
                            >
                              {isDiag ? '1.0' : val.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: DISPERSIÓN & CUADRANTES ── */}
      {activeTab === 'scatter' && (
        <div ref={scatterRef} className="space-y-6">
          {/* Gráfico Scatter + Panel lateral */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <AppleEmoji emoji="🧭" size={16} />
                    {varXMeta.label} vs {varYMeta.label}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tamaño de burbuja proporcional al volumen · Líneas punteadas = medias del universo · Línea ámbar = regresión lineal
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B0F19] border border-[#283548] text-amber-300 font-mono font-bold">
                    y = {stats.slope.toFixed(2)}x {stats.intercept >= 0 ? '+' : ''}{stats.intercept.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="h-[380px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 15, right: 20, bottom: 25, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name={varXMeta.label}
                      domain={domainX}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      stroke="#334155"
                      tickFormatter={(v) => varXMeta.unit === '%' ? `${v}%` : varXMeta.unit === 'q' ? Math.round(v) : Number(v).toFixed(0)}
                      label={{ value: `${varXMeta.label} (${varXMeta.unit})`, position: 'insideBottom', offset: -14, fill: '#cbd5e1', fontSize: 11, fontWeight: 700 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name={varYMeta.label}
                      domain={domainY}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      stroke="#334155"
                      tickFormatter={(v) => varYMeta.unit === '%' ? `${v}%` : varYMeta.unit === 'q' ? Math.round(v) : Number(v).toFixed(0)}
                      label={{ value: `${varYMeta.short} (${varYMeta.unit})`, angle: -90, position: 'insideLeft', fill: '#cbd5e1', fontSize: 11, fontWeight: 700 }}
                    />
                    <ZAxis type="number" dataKey="z" range={[60, 480]} name="Gestiones" />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: '#64748b' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0]?.payload;
                        if (!pt || !pt.label) return null;
                        return (
                          <div className="rounded-xl bg-[#0B0F19]/95 border border-slate-700 p-3 shadow-2xl text-xs min-w-[210px]">
                            <div className="font-extrabold text-white">{pt.label}</div>
                            {pt.sublabel && <div className="text-[11px] text-slate-400 mb-2">{pt.sublabel}</div>}
                            <div className="space-y-1 border-t border-slate-800 pt-1.5">
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-400">{varXMeta.short}:</span>
                                <span className="font-bold text-pink-300">{fmtValue(pt.x, varXMeta.unit)}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-400">{varYMeta.short}:</span>
                                <span className="font-bold text-purple-300">{fmtValue(pt.y, varYMeta.unit)}</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-400">Volumen:</span>
                                <span className="font-bold text-cyan-300">{pt.z.toLocaleString('es-CL')} gest.</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-400">Cuadrante:</span>
                                <span className="font-bold" style={{ color: pt.cuadColor }}>{pt.cuad}</span>
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine x={stats.avgX} stroke="#64748b" strokeDasharray="4 4" />
                    <ReferenceLine y={stats.avgY} stroke="#64748b" strokeDasharray="4 4" />
                    <Scatter
                      name="Entidades"
                      data={puntos}
                      onClick={(node) => node && setSelectedEntity(node)}
                    >
                      {puntos.map((p, idx) => (
                        <Cell
                          key={p.id || idx}
                          fill={p.cuadColor}
                          fillOpacity={selectedEntity && selectedEntity.id !== p.id ? 0.25 : 0.78}
                          stroke={selectedEntity?.id === p.id ? '#ffffff' : p.cuadColor}
                          strokeWidth={selectedEntity?.id === p.id ? 2.5 : 1}
                        />
                      ))}
                    </Scatter>
                    {lineaRegresion.length === 2 && (
                      <Scatter
                        name="Regresión Lineal"
                        data={lineaRegresion}
                        line={{ stroke: '#fbbf24', strokeWidth: 2.5, strokeDasharray: '6 4' }}
                        shape={() => null}
                        isAnimationActive={false}
                      />
                    )}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Panel Diagnóstico / Entidad Seleccionada */}
            <div className="xl:col-span-4 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-lg flex flex-col justify-between gap-4">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-pink-300 flex items-center gap-1.5">
                  <IconSvg name="info" className="w-4 h-4" />
                  Lectura Estadística del Cruce
                </h4>
                <div className="mt-3 p-3.5 rounded-xl bg-[#0B0F19] border border-[#283548] space-y-2 text-xs text-slate-300">
                  <p>
                    Entre <strong className="text-white">{varXMeta.label}</strong> y{' '}
                    <strong className="text-white">{varYMeta.label}</strong> existe una relación{' '}
                    <strong className={stats.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {stats.r >= 0 ? 'directa (+)' : 'inversa (-)'} {strengthText.toLowerCase()}
                    </strong>{' '}
                    (r = {stats.r.toFixed(3)}, R² = {(stats.r2 * 100).toFixed(1)}%).
                  </p>
                  <p className="text-slate-400">
                    Por cada <strong className="text-slate-200">+10</strong> unidades en{' '}
                    {varXMeta.short}, {varYMeta.short} cambia en{' '}
                    <strong className="text-amber-300">
                      {stats.slope >= 0 ? '+' : ''}{(stats.slope * 10).toFixed(2)} {varYMeta.unit}
                    </strong>{' '}
                    en promedio.
                  </p>
                </div>

                {/* Ficha de punto seleccionado */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400 mb-2">
                    <span>INSPECCIÓN DE PUNTO</span>
                    {selectedEntity && (
                      <button onClick={() => setSelectedEntity(null)} className="text-pink-400 hover:underline text-[11px]">
                        Limpiar
                      </button>
                    )}
                  </div>
                  {selectedEntity ? (
                    <div className="p-3.5 rounded-xl bg-[#0B0F19] border border-pink-500/40 space-y-2 text-xs">
                      <div className="font-extrabold text-white text-sm">{selectedEntity.label}</div>
                      <div className="text-slate-400 text-[11px]">{selectedEntity.sublabel} · {selectedEntity.z.toLocaleString('es-CL')} gestiones</div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                        <div>
                          <span className="text-[10px] text-slate-400 block">{varXMeta.short}</span>
                          <span className="font-bold text-pink-300">{fmtValue(selectedEntity.x, varXMeta.unit)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">{varYMeta.short}</span>
                          <span className="font-bold text-purple-300">{fmtValue(selectedEntity.y, varYMeta.unit)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Nota QA / COPA</span>
                          <span className="font-bold text-slate-200">
                            {fmtValue(selectedEntity.raw?.cal_nota_final, 'pts')} / {fmtValue(selectedEntity.raw?.cal_copa, '%')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Riesgo / PPM</span>
                          <span className="font-bold text-slate-200">
                            {fmtValue(selectedEntity.raw?.tiene_riesgo_pct, '%')} / {fmtValue(selectedEntity.raw?.ppm, 'PPM')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-[#0B0F19]/60 border border-dashed border-[#283548] text-center text-xs text-slate-500">
                      Haz clic en cualquier burbuja del gráfico para inspeccionar su detalle operativo.
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-slate-400 flex items-center gap-2 pt-2 border-t border-[#283548]">
                <IconSvg name="warn" className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Polaridad ajustada automáticamente según métrica (ej: menor riesgo = mejor cuadrante).</span>
              </div>
            </div>
          </div>

          {/* 4 Tarjetas de Cuadrantes */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {['q1', 'q2', 'q4', 'q3'].map((qk) => {
              const meta = cuadMeta[qk];
              const list = cuadrantes[qk] || [];
              return (
                <div
                  key={qk}
                  style={{ backgroundColor: meta.bg, borderColor: meta.border }}
                  className="rounded-2xl border p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold" style={{ color: meta.text }}>{meta.title}</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#0B0F19]/80 text-white">
                        {list.length}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 mb-3">{meta.desc}</div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {list.slice(0, 6).map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setSelectedEntity(item)}
                          className="w-full flex items-center justify-between text-left px-2.5 py-1.5 rounded-lg bg-[#0B0F19]/75 hover:bg-[#0B0F19] text-[11px] transition-all"
                        >
                          <span className="text-slate-200 font-semibold whitespace-normal break-words leading-snug pr-2">{item.label}</span>
                          <span className="font-mono text-slate-300 shrink-0">
                            {fmtValue(item.x, varXMeta.unit)} · {fmtValue(item.y, varYMeta.unit)}
                          </span>
                        </button>
                      ))}
                      {list.length === 0 && (
                        <div className="text-[11px] text-slate-500 italic py-2">Sin casos en este cuadrante</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 3: EXPLORADOR DE DATOS ── */}
      {activeTab === 'explorer' && (
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-white">Tabla Completa de Entidades Evaluadas ({explorerRows.length})</h3>
              <p className="text-xs text-slate-400">Ordena por cualquier columna para detectar outliers o candidatos a coaching.</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#283548] text-slate-400 text-[11px] uppercase tracking-wider">
                  {[
                    { key: 'label', label: 'Entidad' },
                    { key: 'total_gestiones', label: 'Volumen', align: 'right' },
                    { key: 'x', label: `X: ${varXMeta.short}`, align: 'right' },
                    { key: 'y', label: `Y: ${varYMeta.short}`, align: 'right' },
                    { key: 'cal_nota_final', label: 'Nota QA', align: 'right' },
                    { key: 'cal_copa', label: 'COPA', align: 'right' },
                    { key: 'tiene_riesgo_pct', label: 'Riesgo %', align: 'right' },
                    { key: 'tasa_contencion', label: 'Contención', align: 'right' },
                    { key: 'ppm', label: 'PPM', align: 'right' },
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={`py-2.5 px-3 font-bold cursor-pointer hover:text-white select-none ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.label} {sortExplorer.key === col.key ? (sortExplorer.dir === 'desc' ? '↓' : '↑') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283548]/50">
                {explorerRows.slice(0, 100).map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => { setSelectedEntity(p); setActiveTab('scatter'); }}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-white flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.cuadColor }} />
                        <span>{p.label}</span>
                      </div>
                      {p.sublabel && <div className="text-[10px] text-slate-400 pl-4">{p.sublabel}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">{p.z.toLocaleString('es-CL')}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-pink-300">{fmtValue(p.x, varXMeta.unit)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-300">{fmtValue(p.y, varYMeta.unit)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200">{fmtValue(p.raw?.cal_nota_final, 'pts')}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-300">{fmtValue(p.raw?.cal_copa, '%')}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-300">{fmtValue(p.raw?.tiene_riesgo_pct, '%')}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-cyan-300">{fmtValue(p.raw?.tasa_contencion, '%')}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">{fmtValue(p.raw?.ppm, 'PPM')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
