import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  ComposedChart, BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine, Legend
} from 'recharts';
import { useTheme } from '../context/ThemeContext';

const PIVOT_COL_COLORS = ['#22d3ee', '#a855f7', '#10b981', '#f59e0b', '#f43f5e', '#3b82f6'];
const LINE_AXIS_COLORS = ['#fbbf24', '#f472b6', '#38bdf8', '#34d399'];

const splitNameTwoLines = (nombre) => {
  const words = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return [words.join(' ') || '—'];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
};

const TwoLineXAxisTick = ({ x, y, payload }) => {
  const lines = splitNameTwoLines(payload?.value || '');
  return (
    <g transform={`translate(${x},${y})`}>
      {lines.map((line, i) => (
        <text
          key={i}
          x={0}
          y={0}
          dy={11 + i * 11}
          textAnchor="end"
          transform="rotate(-22)"
          fill="#cbd5e1"
          fontSize={9.5}
          fontWeight={700}
        >
          {line}
        </text>
      ))}
    </g>
  );
};
import AppleEmoji from '../components/AppleEmoji';
import { exportCuboPdf } from '../utils/cuboPdf';
import { formatFilterList } from '../utils/pdfTheme';

// Catálogo completo de métricas v2.5 con unidad y polaridad real
const METRIC_CATALOG = [
  // Calidad
  { key: 'cal_nota_final', label: 'Nota Final QA', short: 'Nota QA', cat: 'Calidad', unit: 'pts', polarity: 'higher_better' },
  { key: 'cal_copa', label: 'Compromiso (COPA)', short: 'COPA', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_saludo', label: 'Saludo', short: 'Saludo', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_titular', label: 'Titular', short: 'Titular', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_familiar', label: 'Familiar', short: 'Familiar', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_presentacion', label: 'Presentación', short: 'Present.', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_cordialidad', label: 'Cordialidad', short: 'Cordial.', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_recado', label: 'Recado', short: 'Recado', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_empex', label: 'Empresa / Mandante', short: 'Mandante', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_encargo', label: 'Empresa Externa', short: 'Emp. Ext.', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_grabado', label: 'Aviso Grabado', short: 'Grabado', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_informacion', label: 'Información', short: 'Info', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_motivo', label: 'Sondeo Motivo', short: 'Sondeo', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_oferta', label: 'Oferta', short: 'Oferta', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_canales', label: 'Canales', short: 'Canales', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_dudas', label: 'Dudas', short: 'Dudas', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  { key: 'cal_cierre', label: 'Cierre', short: 'Cierre', cat: 'Calidad', unit: '%', polarity: 'higher_better' },
  // Riesgo
  { key: 'tiene_riesgo_pct', label: '% Con Riesgo', short: 'Riesgo %', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  { key: 'tiene_riesgo', label: 'Casos Riesgo (q)', short: 'Riesgo (q)', cat: 'Riesgo', unit: 'q', polarity: 'lower_better' },
  { key: 'risk_insulto', label: 'Insultos', short: 'Insulto', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  { key: 'risk_reclamo', label: 'Reclamo Sernac/CMF', short: 'Reclamo', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  { key: 'risk_incumplimiento', label: 'Incumplimiento', short: 'Incumpl.', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  { key: 'risk_equivocado', label: 'Equivocado', short: 'Equivoc.', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  { key: 'risk_ya_pago', label: 'Ya Pagó', short: 'Ya Pagó', cat: 'Riesgo', unit: '%', polarity: 'lower_better' },
  // Motivos
  { key: 'tiene_motivo', label: '% Con Motivo', short: 'Motivo %', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_iliquidez', label: 'Iliquidez / Sueldo', short: 'Iliquidez', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_cesante', label: 'Cesante', short: 'Cesante', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_sobreendeudado', label: 'Sobreendeudado', short: 'Sobreend.', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_no_quiere', label: 'No Quiere Pagar', short: 'No Quiere', cat: 'Motivos', unit: '%', polarity: 'lower_better' },
  { key: 'mot_olvido', label: 'Olvido / Boleta', short: 'Olvido', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_desconoce', label: 'Desconoce', short: 'Desconoce', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_enfermedad', label: 'Enfermedad', short: 'Salud', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_siniestro', label: 'Siniestro', short: 'Siniestro', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_fuera_pais', label: 'Fuera País', short: 'Fuera País', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_fallecido', label: 'Fallecido', short: 'Fallecido', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  { key: 'mot_catastrofe', label: 'Catástrofe', short: 'Catást.', cat: 'Motivos', unit: '%', polarity: 'neutral' },
  // Emoción & Clima v2.5
  { key: 'tasa_contencion', label: 'Tasa Contención (Empatía ante tensión)', short: 'Contenc.', cat: 'Emoción', unit: '%', polarity: 'higher_better' },
  { key: 'emo_colaboracion', label: 'Colaboración', short: 'Colab.', cat: 'Emoción', unit: '%', polarity: 'higher_better' },
  { key: 'emo_empatia', label: 'Empatía Ejec.', short: 'Empatía', cat: 'Emoción', unit: '%', polarity: 'higher_better' },
  { key: 'emo_alivio', label: 'Alivio', short: 'Alivio', cat: 'Emoción', unit: '%', polarity: 'higher_better' },
  { key: 'emo_saturacion', label: 'Saturación', short: 'Saturac.', cat: 'Emoción', unit: '%', polarity: 'lower_better' },
  { key: 'emo_evasion', label: 'Evasión', short: 'Evasión', cat: 'Emoción', unit: '%', polarity: 'lower_better' },
  { key: 'emo_enojo', label: 'Enojo', short: 'Enojo', cat: 'Emoción', unit: '%', polarity: 'lower_better' },
  { key: 'emo_preocupacion', label: 'Preocupación', short: 'Preocup.', cat: 'Emoción', unit: '%', polarity: 'neutral' },
  { key: 'emo_tristeza', label: 'Tristeza', short: 'Tristeza', cat: 'Emoción', unit: '%', polarity: 'lower_better' },
  { key: 'emo_miedo', label: 'Miedo', short: 'Miedo', cat: 'Emoción', unit: '%', polarity: 'lower_better' },
  { key: 'nivel_emocion', label: 'Nivel Emoción', short: 'Niv. Emo', cat: 'Emoción', unit: '%', polarity: 'neutral' },
  // Posturas ML v2.5
  { key: 'postura_colab', label: 'Postura Colab.', short: 'P. Colab', cat: 'Posturas', unit: '%', polarity: 'higher_better' },
  { key: 'postura_neutra', label: 'Postura Neutra', short: 'P. Neutra', cat: 'Posturas', unit: '%', polarity: 'neutral' },
  { key: 'postura_evasiva', label: 'Postura Evasiva', short: 'P. Evas.', cat: 'Posturas', unit: '%', polarity: 'lower_better' },
  { key: 'postura_tensa', label: 'Postura Tensa', short: 'P. Tensa', cat: 'Posturas', unit: '%', polarity: 'lower_better' },
  // Productividad
  { key: 'ppm', label: 'Velocidad (PPM)', short: 'PPM', cat: 'Productividad', unit: 'PPM', polarity: 'neutral' },
];

const METRIC_MAP = Object.fromEntries(METRIC_CATALOG.map((m) => [m.key, m]));
const CATEGORIAS = ['Calidad', 'Riesgo', 'Motivos', 'Emoción', 'Posturas', 'Productividad'];

const DIMENSIONES = [
  { id: 'ejecutivo', label: 'Ejecutivo', emoji: '👤' },
  { id: 'empresa', label: 'Cartera', emoji: '🏢' },
  { id: 'mes', label: 'Mes', emoji: '🗓️' },
  { id: 'semana', label: 'Semana', emoji: '📆' },
  { id: 'dia_semana', label: 'Día Sem.', emoji: '🌗' },
  { id: 'fecha_id', label: 'Día', emoji: '📅' },
  { id: 'contacto', label: 'Contacto', emoji: '📞' },
];
const DIM_MAP = Object.fromEntries(DIMENSIONES.map((d) => [d.id, d]));

const PRESETS = [
  {
    id: 'ejecutivo',
    label: 'Vista Ejecutiva',
    emoji: '⚡',
    metrics: ['cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tiene_motivo', 'tasa_contencion', 'ppm'],
  },
  {
    id: 'calidad',
    label: 'Calidad QA',
    emoji: '🎯',
    metrics: [
      'cal_nota_final', 'cal_copa', 'cal_saludo', 'cal_presentacion', 'cal_empex',
      'cal_titular', 'cal_cordialidad', 'cal_informacion', 'cal_motivo', 'cal_oferta', 'cal_canales', 'cal_cierre'
    ],
  },
  {
    id: 'riesgo',
    label: 'Compliance & Riesgo',
    emoji: '🚨',
    metrics: ['cal_grabado', 'cal_titular', 'tiene_riesgo_pct', 'risk_insulto', 'risk_reclamo', 'risk_equivocado', 'risk_ya_pago'],
  },
  {
    id: 'clima',
    label: 'Clima & Posturas',
    emoji: '🎭',
    metrics: ['tasa_contencion', 'emo_colaboracion', 'emo_empatia', 'emo_saturacion', 'emo_evasion', 'postura_colab', 'postura_tensa'],
  },
  {
    id: 'motivos',
    label: 'Motivos No Pago',
    emoji: '💰',
    metrics: ['tiene_motivo', 'mot_iliquidez', 'mot_cesante', 'mot_sobreendeudado', 'mot_no_quiere', 'mot_olvido', 'mot_desconoce'],
  },
];

const CROSS_SCENARIOS = [
  {
    id: 'emp_cont',
    label: 'Cartera × Contacto',
    emoji: '🏢',
    desc: 'Cruza carteras contra tipo de contacto (CP, CD, etc.)',
    groupBy: 'empresa',
    subGroup: '',
    colGroup: 'contacto',
    metrics: ['cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tasa_contencion'],
    bars: ['cal_copa'],
    lines: ['tiene_riesgo_pct'],
  },
  {
    id: 'eje_emp',
    label: 'Ejecutivo × Cartera',
    emoji: '👤',
    desc: 'Mismo ejecutivo desplegado por cartera (sub-filas)',
    groupBy: 'ejecutivo',
    subGroup: 'empresa',
    colGroup: '',
    metrics: ['cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tasa_contencion', 'ppm'],
    bars: ['cal_nota_final'],
    lines: ['cal_copa'],
  },
  {
    id: 'dow_emp',
    label: 'Día Sem. × Cartera',
    emoji: '🌗',
    desc: 'Patrón semanal Lun–Dom de clima y COPA por cartera',
    groupBy: 'dia_semana',
    subGroup: '',
    colGroup: 'empresa',
    metrics: ['cal_copa', 'emo_enojo', 'emo_saturacion', 'tasa_contencion', 'ppm'],
    bars: ['cal_copa'],
    lines: ['emo_saturacion'],
  },
  {
    id: 'mes_emp',
    label: 'Mes × Cartera',
    emoji: '🗓️',
    desc: 'Evolución mensual comparada entre carteras',
    groupBy: 'mes',
    subGroup: '',
    colGroup: 'empresa',
    metrics: ['cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'ppm'],
    bars: ['cal_nota_final'],
    lines: ['tiene_riesgo_pct'],
  },
];

const AGG_MODES = [
  { id: 'rate', label: 'Promedio / Tasa', desc: 'Promedio exacto ponderado por volumen' },
  { id: 'delta', label: 'Δ vs Prom.', desc: 'Diferencia en puntos respecto al Total General' },
  { id: 'cases', label: 'Casos Est. (q)', desc: 'Cantidad estimada de gestiones con el evento' },
  { id: 'share', label: '% del Total', desc: 'Participación sobre el universo filtrado' },
];

const WEEKDAY_LABELS = {
  '1': '1. Lunes',
  '2': '2. Martes',
  '3': '3. Miércoles',
  '4': '4. Jueves',
  '5': '5. Viernes',
  '6': '6. Sábado',
  '7': '7. Domingo',
};

function fmtDimLabel(val, dimId) {
  const s = String(val ?? 'SIN DATO');
  if (dimId === 'dia_semana') return WEEKDAY_LABELS[s] || 'SIN DATO';
  if (dimId === 'fecha_id' && s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (dimId === 'mes' && s.length === 6) return `${s.slice(0, 4)}-${s.slice(4, 6)}`;
  return s;
}

function getMetricDisplayVal(row, meta, aggMode = 'rate', globalTotals = {}) {
  if (!row || !meta) return null;
  const raw = row[meta.key];
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return null;
  const n = Number(raw);
  if (meta.key === 'ppm' && n <= 0) return null;

  const gest = Number(row.total_gestiones || 0);
  if (aggMode === 'cases') {
    if (meta.key === 'tiene_riesgo') return Math.round(n);
    if (meta.unit === '%') return Math.round((n * gest) / 100);
    return n;
  }
  if (aggMode === 'share') {
    if (meta.unit === 'q') {
      const gTot = Number(globalTotals?.[meta.key] || 0);
      return gTot > 0 ? (n * 100) / gTot : 0;
    }
    if (meta.unit === '%') {
      const evtCell = (n * gest) / 100;
      const gTotGest = Number(globalTotals?.total_gestiones || 0);
      const gRate = Number(globalTotals?.[meta.key] || 0);
      const gEvtTot = (gRate * gTotGest) / 100;
      return gEvtTot > 0 ? (evtCell * 100) / gEvtTot : 0;
    }
    return n;
  }
  if (aggMode === 'delta') {
    const gRaw = globalTotals?.[meta.key];
    if (gRaw === null || gRaw === undefined || !Number.isFinite(Number(gRaw))) return null;
    const gVal = Number(gRaw);
    if (meta.key === 'ppm' && gVal <= 0) return null;
    return n - gVal;
  }
  return n;
}

function fmtCell(val, meta, aggMode = 'rate') {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const n = Number(val);
  if (aggMode === 'delta') {
    const sign = n > 0 ? '+' : '';
    if (meta?.unit === 'q' || meta?.unit === 'PPM') return `${sign}${Math.round(n).toLocaleString('es-CL')}`;
    if (meta?.unit === '%') return `${sign}${n.toFixed(1)} pp`;
    return `${sign}${n.toFixed(1)}`;
  }
  if (meta?.key === 'ppm' && n <= 0) return '—';
  if (aggMode === 'cases' && (meta?.unit === '%' || meta?.unit === 'q')) {
    return Math.round(n).toLocaleString('es-CL');
  }
  if (aggMode === 'share' && (meta?.unit === '%' || meta?.unit === 'q')) {
    return `${n.toFixed(1)}%`;
  }
  if (meta?.unit === 'q') return Math.round(n).toLocaleString('es-CL');
  if (meta?.unit === 'PPM') return n.toFixed(0);
  if (meta?.unit === '%') return `${n.toFixed(1)}%`;
  return n.toFixed(1);
}

// Agregación exacta ponderada por volumen para subtotales jerárquicos y totales de matriz
function computeWeightedSummary(items, label, sublabel = null) {
  let totalGest = 0;
  let totalRiesgo = 0;
  let totalTension = 0;
  let totalContenidos = 0;
  let ppmNum = 0;
  let ppmDen = 0;
  const sums = {};

  for (const r of items) {
    const g = Number(r.total_gestiones || 0);
    if (g <= 0) continue;
    totalGest += g;
    totalRiesgo += Number(r.tiene_riesgo || 0);
    totalTension += Number(r.casos_tension || 0);
    totalContenidos += Number(r.casos_contenidos || 0);
    const p = Number(r.ppm || 0);
    if (p > 0) {
      ppmNum += p * g;
      ppmDen += g;
    }
    for (const m of METRIC_CATALOG) {
      if (m.key === 'ppm' || m.key === 'tiene_riesgo' || m.key === 'tiene_riesgo_pct' || m.key === 'tasa_contencion') continue;
      const v = r[m.key];
      if (v !== null && v !== undefined && Number.isFinite(Number(v))) {
        sums[m.key] = (sums[m.key] || 0) + Number(v) * g;
      }
    }
  }

  const out = {
    label,
    sublabel,
    total_gestiones: totalGest,
    tiene_riesgo: totalRiesgo,
    tiene_riesgo_pct: totalGest > 0 ? Math.round((totalRiesgo * 10000) / totalGest) / 100 : 0,
    casos_tension: totalTension,
    casos_contenidos: totalContenidos,
    tasa_contencion: totalTension > 0 ? Math.round((totalContenidos * 10000) / totalTension) / 100 : null,
    ppm: ppmDen > 0 ? Math.round((ppmNum / ppmDen) * 100) / 100 : 0,
  };

  for (const k of Object.keys(sums)) {
    out[k] = totalGest > 0 ? Math.round((sums[k] / totalGest) * 100) / 100 : 0;
  }
  return out;
}

export default function Cubo({
  data,
  isFetching = false,
  groupBy = 'ejecutivo',
  subGroup = '',
  colGroup = '',
  onChangeDimensions,
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const { isLight } = useTheme();
  const [activeTab, setActiveTab] = useState('tabla'); // 'tabla' | 'chart'
  const [metricasActivas, setMetricasActivas] = useState([
    'cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tiene_motivo', 'tasa_contencion', 'ppm'
  ]);
  const [showInlineChart, setShowInlineChart] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [aggMode, setAggMode] = useState('rate'); // 'rate' | 'delta' | 'cases' | 'share'
  const [showBuilder, setShowBuilder] = useState(true);
  const [activeMetricCat, setActiveMetricCat] = useState('Todas');
  const [metricSearch, setMetricSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [minGestiones, setMinGestiones] = useState(0);
  const [maxMatrixCols, setMaxMatrixCols] = useState(8);
  const [sortCol, setSortCol] = useState({ key: 'total_gestiones', colVal: null, dir: 'desc' });
  const [chartMetric, setChartMetric] = useState('cal_nota_final');
  const [chartBarMetrics, setChartBarMetrics] = useState(['cal_nota_final']);
  const [chartLineMetrics, setChartLineMetrics] = useState([]);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [expandedParents, setExpandedParents] = useState(() => new Set());
  const [dragPayload, setDragPayload] = useState(null); // { type: 'dim'|'metric', id, fromZone }
  const [dragOverZone, setDragOverZone] = useState(null);

  const kpisRef = useRef(null);
  const chartRef = useRef(null);

  const isAggPayload = data && !Array.isArray(data) && Array.isArray(data.rows);
  const rawRows = isAggPayload ? data.rows : [];
  const globalTotals = isAggPayload ? (data.global_totals || {}) : {};
  const queryMs = isAggPayload ? data.query_ms : null;
  const isClientCached = Boolean(data?.client_cached);
  const hasData = rawRows.length > 0;

  const activeDim = data?.group_by || groupBy;
  const activeSubDim = data?.sub_group || subGroup || '';
  const activeColDim = data?.col_group || colGroup || '';
  const dimMeta = DIM_MAP[activeDim] || DIMENSIONES[0];
  const subDimMeta = DIM_MAP[activeSubDim] || null;
  const colDimMeta = DIM_MAP[activeColDim] || null;

  const rowDims = useMemo(
    () => (activeSubDim ? [activeDim, activeSubDim] : [activeDim]),
    [activeDim, activeSubDim]
  );
  const colDim = activeColDim;

  const activeMetas = useMemo(
    () => metricasActivas.map((k) => METRIC_MAP[k]).filter(Boolean),
    [metricasActivas]
  );

  useEffect(() => {
    setExpandedParents(new Set());
  }, [activeDim, activeSubDim, activeColDim]);

  const normalizedRows = useMemo(() => {
    return rawRows.map((r) => ({
      ...r,
      label: fmtDimLabel(r.dim_primary, activeDim),
      sublabel: activeSubDim ? fmtDimLabel(r.dim_secondary, activeSubDim) : null,
      collabel: activeColDim ? fmtDimLabel(r.dim_col, activeColDim) : null,
    }));
  }, [rawRows, activeDim, activeSubDim, activeColDim]);

  // Filas planas procesadas (para modo 1D, gráfico comparativa y PDF)
  const rowsProcesadas = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const filtered = normalizedRows.filter((r) => {
      if (minGestiones > 0 && r.total_gestiones < minGestiones) return false;
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        (r.sublabel && r.sublabel.toLowerCase().includes(q))
      );
    });

    const { key, dir } = sortCol;
    const sorted = [...filtered].sort((a, b) => {
      const av = key === 'label' ? a.label : key === 'sublabel' ? (a.sublabel || '') : a[key];
      const bv = key === 'label' ? b.label : key === 'sublabel' ? (b.sublabel || '') : b[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return sorted;
  }, [normalizedRows, searchText, minGestiones, sortCol]);

  // MODO JERARQUÍA (2 campos en Filas sin Columnas: Padre ▸ Hijo expandible)
  const hierarchyGroups = useMemo(() => {
    if (!activeSubDim || colDim) return [];
    const q = searchText.trim().toLowerCase();
    const byParent = new Map();
    for (const r of normalizedRows) {
      if (!byParent.has(r.label)) byParent.set(r.label, []);
      byParent.get(r.label).push(r);
    }

    const groups = [];
    for (const [parentLabel, children] of byParent.entries()) {
      const filteredChildren = children.filter((c) => {
        if (minGestiones > 0 && c.total_gestiones < minGestiones) return false;
        if (!q) return true;
        return parentLabel.toLowerCase().includes(q) || (c.sublabel || '').toLowerCase().includes(q);
      });
      if (!filteredChildren.length) continue;
      const summary = computeWeightedSummary(filteredChildren, parentLabel);
      groups.push({ parentLabel, summary, children: filteredChildren });
    }

    const { key, dir } = sortCol;
    groups.sort((a, b) => {
      const av = key === 'label' ? a.parentLabel : a.summary[key];
      const bv = key === 'label' ? b.parentLabel : b.summary[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return groups;
  }, [normalizedRows, activeSubDim, colDim, searchText, minGestiones, sortCol]);

  // MODO MATRIZ DINÁMICA (1 o 2 Filas contraíbles × Columnas reales)
  const matrixData = useMemo(() => {
    if (!colDim) return null;
    const q = searchText.trim().toLowerCase();

    const colVolMap = new Map();
    const rowItemsMap = new Map();

    for (const r of normalizedRows) {
      const rKey = r.label;
      const sKey = activeSubDim ? (r.sublabel || 'SIN DATO') : '__SINGLE__';
      const cKey = r.collabel || 'SIN DATO';
      colVolMap.set(cKey, (colVolMap.get(cKey) || 0) + Number(r.total_gestiones || 0));
      if (!rowItemsMap.has(rKey)) rowItemsMap.set(rKey, new Map());
      const subMap = rowItemsMap.get(rKey);
      if (!subMap.has(sKey)) subMap.set(sKey, new Map());
      const cellMap = subMap.get(sKey);
      if (!cellMap.has(cKey)) cellMap.set(cKey, []);
      cellMap.get(cKey).push(r);
    }

    const allColsSorted = Array.from(colVolMap.entries())
      .sort((a, b) => {
        if (colDim === 'mes' || colDim === 'fecha_id') return a[0].localeCompare(b[0]);
        return b[1] - a[1];
      })
      .map(([c]) => c);

    const visibleCols = maxMatrixCols > 0 ? allColsSorted.slice(0, maxMatrixCols) : allColsSorted;

    const rows = [];
    for (const [rowLabel, subMap] of rowItemsMap.entries()) {
      const allRowItems = [];
      const children = [];

      for (const [sKey, cellMap] of subMap.entries()) {
        const subItems = [];
        for (const arr of cellMap.values()) subItems.push(...arr);
        allRowItems.push(...subItems);

        if (activeSubDim) {
          const childSummary = computeWeightedSummary(subItems, sKey);
          if (minGestiones > 0 && childSummary.total_gestiones < minGestiones) continue;
          if (q && !rowLabel.toLowerCase().includes(q) && !sKey.toLowerCase().includes(q)) continue;
          const childCells = {};
          for (const c of visibleCols) {
            const cItems = cellMap.get(c);
            childCells[c] = cItems ? computeWeightedSummary(cItems, sKey, c) : null;
          }
          children.push({ childLabel: sKey, totalSummary: childSummary, cells: childCells });
        }
      }

      if (activeSubDim && children.length === 0) continue;
      const totalSummary = computeWeightedSummary(allRowItems, rowLabel);
      if (!activeSubDim && minGestiones > 0 && totalSummary.total_gestiones < minGestiones) continue;
      if (!activeSubDim && q && !rowLabel.toLowerCase().includes(q)) continue;

      const cells = {};
      for (const c of visibleCols) {
        const cItems = [];
        for (const cellMap of subMap.values()) {
          if (cellMap.get(c)) cItems.push(...cellMap.get(c));
        }
        cells[c] = cItems.length ? computeWeightedSummary(cItems, rowLabel, c) : null;
      }
      children.sort((a, b) => b.totalSummary.total_gestiones - a.totalSummary.total_gestiones);
      rows.push({ rowLabel, totalSummary, cells, children });
    }

    const { key, colVal, dir } = sortCol;
    rows.sort((a, b) => {
      const srcA = colVal ? a.cells[colVal] : a.totalSummary;
      const srcB = colVal ? b.cells[colVal] : b.totalSummary;
      const av = key === 'label' ? a.rowLabel : srcA?.[key];
      const bv = key === 'label' ? b.rowLabel : srcB?.[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });

    const colTotals = {};
    for (const c of visibleCols) {
      const itemsForCol = [];
      for (const r of rows) {
        if (r.cells[c]) itemsForCol.push(r.cells[c]);
      }
      colTotals[c] = itemsForCol.length ? computeWeightedSummary(itemsForCol, 'TOTAL', c) : null;
    }

    return {
      totalColCount: allColsSorted.length,
      visibleCols,
      rows,
      colTotals,
    };
  }, [colDim, activeSubDim, normalizedRows, searchText, minGestiones, maxMatrixCols, sortCol]);

  // Rangos para heatmap visual
  const rangos = useMemo(() => {
    const res = {};
    const sourceRows = colDim && matrixData
      ? matrixData.rows.map((r) => r.totalSummary)
      : activeSubDim
      ? hierarchyGroups.map((g) => g.summary)
      : rowsProcesadas;

    for (const m of activeMetas) {
      const vals = sourceRows
        .map((r) => getMetricDisplayVal(r, m, aggMode, globalTotals))
        .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
        .map(Number);
      res[m.key] = vals.length > 0 ? { min: Math.min(...vals), max: Math.max(...vals) } : { min: 0, max: 0 };
    }
    return res;
  }, [colDim, matrixData, activeSubDim, hierarchyGroups, rowsProcesadas, activeMetas, aggMode, globalTotals]);

  const getHeatmapStyle = (valor, meta) => {
    if (!showHeatmap || valor === null || valor === undefined || !Number.isFinite(Number(valor))) return {};
    if (aggMode === 'delta') {
      if (meta?.polarity === 'neutral') {
        return isLight
          ? { backgroundColor: 'rgba(14, 116, 144, 0.08)', color: '#0e7490', fontWeight: 600 }
          : { backgroundColor: 'rgba(56, 189, 248, 0.06)', color: '#bae6fd' };
      }
      const v = Number(valor);
      const isGood = meta?.polarity === 'lower_better' ? v <= 0 : v >= 0;
      const absMag = Math.min(1, Math.abs(v) / (meta?.unit === 'PPM' ? 20 : 12));
      const alpha = (0.08 + absMag * 0.16).toFixed(2);
      if (isLight) {
        return isGood
          ? { backgroundColor: `rgba(16, 185, 129, ${alpha})`, color: '#065f46', borderLeft: '3px solid #059669', fontWeight: 700 }
          : { backgroundColor: `rgba(244, 63, 94, ${alpha})`, color: '#9f1239', borderLeft: '3px solid #e11d48', fontWeight: 700 };
      }
      return isGood
        ? { backgroundColor: `rgba(16, 185, 129, ${alpha})`, color: '#6ee7b7', borderLeft: '2px solid rgba(16, 185, 129, 0.5)' }
        : { backgroundColor: `rgba(244, 63, 94, ${alpha})`, color: '#fda4af', borderLeft: '2px solid rgba(244, 63, 94, 0.5)' };
    }
    if (aggMode !== 'rate' || meta?.polarity === 'neutral') {
      return isLight
        ? { backgroundColor: 'rgba(14, 116, 144, 0.08)', color: '#0e7490', fontWeight: 600 }
        : { backgroundColor: 'rgba(56, 189, 248, 0.06)', color: '#bae6fd' };
    }
    const rng = rangos[meta.key];
    if (!rng || rng.max === rng.min) return {};
    let ratio = (Number(valor) - rng.min) / (rng.max - rng.min);
    if (meta.polarity === 'lower_better') ratio = 1 - ratio;
    const r = ratio < 0.5 ? 244 : Math.floor(244 * (1 - ratio) * 2);
    const g = ratio > 0.5 ? 200 : Math.floor(200 * ratio * 2);
    if (isLight) {
      return {
        backgroundColor: `rgba(${r}, ${g}, 40, 0.13)`,
        color: ratio >= 0.6 ? '#065f46' : ratio <= 0.35 ? '#9f1239' : '#92400e',
        borderLeft: `3px solid rgba(${r}, ${g}, 40, 0.72)`,
        fontWeight: 700,
      };
    }
    return {
      backgroundColor: `rgba(${r}, ${g}, 40, 0.14)`,
      color: ratio >= 0.6 ? '#6ee7b7' : ratio <= 0.35 ? '#fda4af' : '#fde68a',
      borderLeft: `2px solid rgba(${r}, ${g}, 40, 0.45)`,
    };
  };

  const GESTIONES_LINE_META = useMemo(
    () => ({ key: 'total_gestiones', label: 'Σ Gestiones', short: 'Gestiones', unit: 'q', polarity: 'neutral' }),
    []
  );

  // Sincroniza barras del eje izquierdo estrictamente con las métricas activas de la tabla
  const chartBarMetas = useMemo(() => {
    const activeKeys = new Set(activeMetas.map((m) => m.key));
    const valid = chartBarMetrics.filter((k) => activeKeys.has(k)).map((k) => METRIC_MAP[k]).filter(Boolean);
    if (valid.length > 0) return valid;
    return activeMetas.length > 0 ? [activeMetas[0]] : [METRIC_CATALOG[0]];
  }, [chartBarMetrics, activeMetas]);

  const activeChartMeta = chartBarMetas[0];

  const toggleChartBarMetric = (key) => {
    setChartBarMetrics((prev) => {
      const activeKeys = new Set(activeMetas.map((m) => m.key));
      const clean = prev.filter((k) => activeKeys.has(k));
      const base = clean.length > 0 ? clean : (activeMetas[0] ? [activeMetas[0].key] : []);
      if (base.includes(key)) {
        return base.length > 1 ? base.filter((k) => k !== key) : base;
      }
      if (base.length >= 4) return [...base.slice(1), key];
      return [...base, key];
    });
  };

  const chartLineMetas = useMemo(
    () =>
      chartLineMetrics
        .map((k) => (k === 'total_gestiones' ? GESTIONES_LINE_META : METRIC_MAP[k]))
        .filter(Boolean),
    [chartLineMetrics, GESTIONES_LINE_META]
  );

  const toggleChartLineMetric = (key) => {
    setChartLineMetrics((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 3) return [...prev.slice(1), key];
      return [...prev, key];
    });
  };

  // Datos para gráfica de apoyo (Multi-Barras Eje Izq. / Agrupada por Columnas + Líneas Eje Der.)
  const chartRows = useMemo(() => {
    const appendLineVals = (pt, summaryObj) => {
      chartLineMetas.forEach((lm, li) => {
        pt[`__L_${li}__`] = lm.key === 'total_gestiones'
          ? Number(summaryObj?.total_gestiones || 0)
          : getMetricDisplayVal(summaryObj, lm, aggMode, globalTotals);
      });
      return pt;
    };

    if (colDim && matrixData) {
      const colsChart = matrixData.visibleCols.slice(0, 6);
      return matrixData.rows.slice(0, 12).map((r) => {
        const pt = {
          name: r.rowLabel,
          val: getMetricDisplayVal(r.totalSummary, activeChartMeta, aggMode, globalTotals) ?? 0,
          gestiones: r.totalSummary.total_gestiones,
        };
        colsChart.forEach((cVal, ci) => {
          const cell = r.cells[cVal];
          pt[`__C_${ci}__`] = cell ? getMetricDisplayVal(cell, activeChartMeta, aggMode, globalTotals) : null;
        });
        return appendLineVals(pt, r.totalSummary);
      });
    }

    const baseList = activeSubDim
      ? hierarchyGroups.map((g) => ({ ...g.summary, label: g.parentLabel }))
      : rowsProcesadas;

    return baseList
      .map((r) => {
        const pt = {
          name: r.sublabel ? `${r.label} (${r.sublabel})` : r.label,
          val: getMetricDisplayVal(r, activeChartMeta, aggMode, globalTotals),
          gestiones: r.total_gestiones,
        };
        chartBarMetas.forEach((bm, bi) => {
          pt[`__B_${bi}__`] = getMetricDisplayVal(r, bm, aggMode, globalTotals);
        });
        return appendLineVals(pt, r);
      })
      .filter((r) => r.val !== null && r.val !== undefined)
      .slice(0, 15);
  }, [activeChartMeta, chartBarMetas, chartLineMetas, colDim, matrixData, activeSubDim, hierarchyGroups, rowsProcesadas, aggMode, globalTotals]);

  const chartPivotCols = useMemo(
    () => (colDim && matrixData ? matrixData.visibleCols.slice(0, 6) : []),
    [colDim, matrixData]
  );

  const toggleSort = (key, colVal = null) => {
    setSortCol((prev) => ({
      key,
      colVal,
      dir: prev.key === key && prev.colVal === colVal && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  };

  const toggleMetrica = (key) => {
    setMetricasActivas((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const applyCrossScenario = (sc) => {
    setMetricasActivas(sc.metrics);
    setChartBarMetrics(sc.bars || [sc.metrics[0]]);
    setChartLineMetrics(sc.lines || []);
    setShowInlineChart(true);
    onChangeDimensions && onChangeDimensions(sc.groupBy, sc.subGroup || '', sc.colGroup || '');
  };

  const moveMetricOrder = (key, delta) => {
    setMetricasActivas((prev) => {
      const idx = prev.indexOf(key);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  // Acciones de cambio de zonas (Drag & Drop o clic en F / +F / C)
  const assignDimToRows = useCallback((dimId, asSecondary = false) => {
    if (!onChangeDimensions) return;
    if (!asSecondary) {
      const nextSub = activeSubDim === dimId ? '' : activeSubDim;
      const nextCol = activeColDim === dimId ? '' : activeColDim;
      onChangeDimensions(dimId, nextSub, nextCol);
      return;
    }
    if (dimId === activeDim) return;
    const nextSub = activeSubDim === dimId ? '' : dimId;
    const nextCol = activeColDim === dimId ? '' : activeColDim;
    onChangeDimensions(activeDim, nextSub, nextCol);
  }, [onChangeDimensions, activeDim, activeSubDim, activeColDim]);

  const assignDimToCols = useCallback((dimId) => {
    if (!onChangeDimensions) return;
    if (!dimId) {
      onChangeDimensions(activeDim, activeSubDim, '');
      return;
    }
    if (dimId === activeDim) {
      const fallbackRow = activeSubDim || DIMENSIONES.find((d) => d.id !== dimId)?.id || 'empresa';
      const nextSub = fallbackRow === activeSubDim ? '' : activeSubDim;
      onChangeDimensions(fallbackRow, nextSub, dimId);
      return;
    }
    const nextSub = activeSubDim === dimId ? '' : activeSubDim;
    onChangeDimensions(activeDim, nextSub, dimId);
  }, [onChangeDimensions, activeDim, activeSubDim]);

  const handleTranspose = useCallback(() => {
    if (!onChangeDimensions || !activeColDim) return;
    onChangeDimensions(activeColDim, activeSubDim, activeDim);
  }, [onChangeDimensions, activeDim, activeSubDim, activeColDim]);

  const handleDropOnZone = (zone, targetMetricKey = null) => {
    setDragOverZone(null);
    if (!dragPayload) return;

    if (dragPayload.type === 'dim') {
      const dId = dragPayload.id;
      if (zone === 'rows') {
        assignDimToRows(dId, false);
      } else if (zone === 'rows_sub') {
        assignDimToRows(dId, true);
      } else if (zone === 'cols') {
        assignDimToCols(dId);
      } else if (zone === 'fields') {
        if (dId === activeColDim) assignDimToCols('');
        else if (dId === activeSubDim) assignDimToRows(dId, true);
      }
    } else if (dragPayload.type === 'metric') {
      const mKey = dragPayload.id;
      if (zone === 'values') {
        setMetricasActivas((prev) => {
          if (!prev.includes(mKey)) return [...prev, mKey];
          if (targetMetricKey && targetMetricKey !== mKey) {
            const copy = prev.filter((k) => k !== mKey);
            const tIdx = copy.indexOf(targetMetricKey);
            copy.splice(tIdx >= 0 ? tIdx : copy.length, 0, mKey);
            return copy;
          }
          return prev;
        });
      } else if (zone === 'fields') {
        setMetricasActivas((prev) => prev.filter((k) => k !== mKey));
      }
    }
    setDragPayload(null);
  };

  const toggleParentExpand = (label) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const exportarExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const sheetRows = [];

      if (colDim && matrixData) {
        const totItem = { [dimMeta.label.toUpperCase()]: 'TOTAL GENERAL' };
        totItem['TOTAL GESTIONES'] = Number(globalTotals.total_gestiones || 0);
        activeMetas.forEach((m) => {
          totItem[`TOTAL · ${m.short}`] = getMetricDisplayVal(globalTotals, m, aggMode, globalTotals) ?? '';
        });
        matrixData.visibleCols.forEach((cVal) => {
          const ct = matrixData.colTotals[cVal];
          totItem[`${cVal} · Gest.`] = ct ? ct.total_gestiones : 0;
          activeMetas.forEach((m) => {
            totItem[`${cVal} · ${m.short}`] = ct ? (getMetricDisplayVal(ct, m, aggMode, globalTotals) ?? '') : '';
          });
        });
        sheetRows.push(totItem);

        matrixData.rows.forEach((r) => {
          const item = { [dimMeta.label.toUpperCase()]: r.rowLabel };
          item['TOTAL GESTIONES'] = r.totalSummary.total_gestiones;
          activeMetas.forEach((m) => {
            item[`TOTAL · ${m.short}`] = getMetricDisplayVal(r.totalSummary, m, aggMode, globalTotals) ?? '';
          });
          matrixData.visibleCols.forEach((cVal) => {
            const cell = r.cells[cVal];
            item[`${cVal} · Gest.`] = cell ? cell.total_gestiones : 0;
            activeMetas.forEach((m) => {
              item[`${cVal} · ${m.short}`] = cell ? (getMetricDisplayVal(cell, m, aggMode, globalTotals) ?? '') : '';
            });
          });
          sheetRows.push(item);
        });
      } else {
        if (globalTotals) {
          const totRow = { [dimMeta.label.toUpperCase()]: 'TOTAL / PROM. PONDERADO GLOBAL' };
          if (subDimMeta) totRow[subDimMeta.label.toUpperCase()] = 'TODOS';
          totRow['GESTIONES'] = Number(globalTotals.total_gestiones || 0);
          activeMetas.forEach((m) => {
            totRow[`${m.label} (${m.unit})`] = getMetricDisplayVal(globalTotals, m, aggMode, globalTotals) ?? '';
          });
          sheetRows.push(totRow);
        }

        rowsProcesadas.forEach((r) => {
          const item = { [dimMeta.label.toUpperCase()]: r.label };
          if (subDimMeta) item[subDimMeta.label.toUpperCase()] = r.sublabel;
          item['GESTIONES'] = r.total_gestiones;
          activeMetas.forEach((m) => {
            const val = getMetricDisplayVal(r, m, aggMode, globalTotals);
            item[`${m.label} (${m.unit})`] = val === null || val === undefined ? '' : Number(val);
          });
          sheetRows.push(item);
        });
      }

      const ws = XLSX.utils.json_to_sheet(sheetRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Tabla_Dinamica_OLAP');
      XLSX.writeFile(wb, `TOK3M_Pivot_${activeDim}${activeSubDim ? `_${activeSubDim}` : ''}.xlsx`);
    } catch (error) {
      console.error('Error al exportar Excel:', error);
    }
  };

  const handleExportPdf = async () => {
    if (exportingPdf || !hasData) return;
    setExportingPdf(true);
    try {
      const metaItems = [
        ['PERÍODO AUDITADO', fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : 'Histórico Completo'],
        ['CARTERAS / MANDANTES', formatFilterList(empsSel, 'Todas las Carteras')],
        ['EJECUTIVOS', formatFilterList(ejesSel, 'Todos los Ejecutivos')],
        ['CONTACTABILIDAD', formatFilterList(contSel, 'Todos (CP / CD / CI)')],
        ['CONFIGURACIÓN PIVOT', `${dimMeta.label}${subDimMeta ? ` ▸ ${subDimMeta.label}` : ''}${colDimMeta ? ` × ${colDimMeta.label}` : ''}`],
        ['UNIVERSO AUDITADO', `${Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL')} gestiones`],
      ];
      await exportCuboPdf({
        refs: { kpisRef, chartRef },
        meta: metaItems,
        rows: rowsProcesadas,
        activeMetas,
        dimLabel: dimMeta.label,
        subDimLabel: subDimMeta?.label || null,
        globalTotals,
      });
    } catch (e) {
      console.error('Error exportando PDF Cubo:', e);
      window.alert(`No se pudo generar el PDF del Cubo: ${e?.message || 'Error inesperado'}`);
    } finally {
      setExportingPdf(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = metricSearch.trim().toLowerCase();
    return METRIC_CATALOG.filter((m) => {
      if (activeMetricCat !== 'Todas' && m.cat !== activeMetricCat) return false;
      if (!q) return true;
      return m.label.toLowerCase().includes(q) || m.short.toLowerCase().includes(q) || m.cat.toLowerCase().includes(q);
    });
  }, [metricSearch, activeMetricCat]);

  if (isFetching && !hasData) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-[#141D2F] border border-[#283548]" />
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
        <AppleEmoji emoji="🧊" size={44} className="mb-4" />
        <h3 className="text-lg font-bold text-white">Sin datos en el Cubo OLAP para esta selección</h3>
        <p className="text-sm text-slate-400 mt-1 max-w-md">
          Ajusta el rango de fechas o limpia los filtros activos para explorar la tabla dinámica multidimensional.
        </p>
      </div>
    );
  }

  const dropZoneCls = (zone) =>
    `rounded-2xl border p-3 transition-all min-h-[74px] ${
      dragOverZone === zone
        ? 'bg-indigo-500/15 border-indigo-400 ring-2 ring-indigo-400/40'
        : 'bg-[#0B0F19]/85 border-[#283548]'
    }`;

  return (
    <div className="space-y-5 pb-10 relative">
      {isFetching && hasData && (
        <div className="fixed top-20 right-6 z-40 flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/95 border border-indigo-500/40 shadow-xl backdrop-blur-md text-xs font-semibold text-indigo-300">
          <span className="w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          Reagregando tabla dinámica...
        </div>
      )}

      {/* ── Header Ejecutivo + Controles Principales ── */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                <AppleEmoji emoji="🧊" size={14} /> Cubo OLAP · Tabla Dinámica
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Pivoteo Instantáneo (Cero Egress Extra)
              </span>
              {queryMs !== null && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {isClientCached ? '⚡ Caché 0 ms' : `⚡ ${queryMs} ms`}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Tabla Dinámica Multidimensional (Estilo Excel)
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Arrastra dimensiones entre <b className="text-indigo-300">Filas</b> y <b className="text-cyan-300">Columnas</b>, ordena métricas en <b className="text-emerald-300">Valores</b> y transpone ejes con 1 clic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'tabla', label: 'Tabla Dinámica', emoji: '📋' },
                { id: 'chart', label: 'Comparativa', emoji: '📊' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <AppleEmoji emoji={t.emoji} size={13} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowBuilder((s) => !s)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                showBuilder
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#0B0F19] text-slate-300 border-[#283548] hover:text-white'
              }`}
            >
              {showBuilder ? 'Ocultar Constructor' : '⚙ Constructor Pivot'}
            </button>

            <button
              onClick={exportarExcel}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/20 transition-all cursor-pointer"
            >
              <AppleEmoji emoji="📊" size={14} />
              Excel
            </button>

            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        {/* ── CONSTRUCTOR VISUAL DE TABLA DINÁMICA (LAYOUT EQUILIBRADO) ── */}
        {showBuilder && (
          <div className="pt-4 border-t border-[#283548]/80 space-y-3">
            {/* FILA 1: 3 ZONAS PIVOT EN LÍNEA (FILAS · COLUMNAS · VALORES) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              {/* ZONA FILAS */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOverZone('rows'); }}
                onDragLeave={() => setDragOverZone(null)}
                onDrop={() => handleDropOnZone('rows')}
                className={`lg:col-span-3 ${dropZoneCls('rows')} flex flex-col justify-between`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300">
                    📐 FILAS (Eje Principal)
                  </span>
                  {rowDims.length === 2 && (
                    <button
                      type="button"
                      onClick={() => setPivotLayout('matrix')}
                      className="text-[9px] font-black uppercase text-cyan-300 hover:text-white cursor-pointer"
                      title="Pasar 2° nivel a Columnas"
                    >
                      2° a Col →
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {rowDims.map((rId, idx) => {
                    const dm = DIM_MAP[rId] || DIMENSIONES[0];
                    return (
                      <div
                        key={rId}
                        draggable
                        onDragStart={() => setDragPayload({ type: 'dim', id: rId, fromZone: 'rows' })}
                        onDragEnd={() => { setDragPayload(null); setDragOverZone(null); }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-xs font-bold text-white cursor-grab active:cursor-grabbing"
                      >
                        {rowDims.length > 1 && <span className="text-[10px] text-indigo-300 font-mono">{idx + 1}.</span>}
                        <AppleEmoji emoji={dm.emoji} size={13} />
                        <span>{dm.label}</span>
                        {rowDims.length === 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (idx === 0) {
                                onChangeDimensions && onChangeDimensions(rowDims[1], '', activeColDim);
                              } else {
                                onChangeDimensions && onChangeDimensions(activeDim, '', activeColDim);
                              }
                            }}
                            className="text-indigo-200 hover:text-rose-300 text-[10px] ml-0.5 cursor-pointer"
                            title="Quitar de Filas"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {rowDims.length === 1 && (
                    <div
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOverZone('rows_sub'); }}
                      onDragLeave={() => setDragOverZone(null)}
                      onDrop={(e) => { e.stopPropagation(); handleDropOnZone('rows_sub'); }}
                      className={`px-2 py-1 rounded-lg border border-dashed text-[10px] font-semibold transition-all ${
                        dragOverZone === 'rows_sub'
                          ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                          : 'border-slate-700 text-slate-500'
                      }`}
                    >
                      + Sub-fila
                    </div>
                  )}
                </div>
              </div>

              {/* ZONA COLUMNAS */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOverZone('cols'); }}
                onDragLeave={() => setDragOverZone(null)}
                onDrop={() => handleDropOnZone('cols')}
                className={`lg:col-span-3 ${dropZoneCls('cols')} flex flex-col justify-between`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                    🗂️ COLUMNAS (Pivote)
                  </span>
                  {colDim && (
                    <button
                      type="button"
                      onClick={handleTranspose}
                      className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-[9px] font-black uppercase text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      title="Intercambiar Filas ↔ Columnas al instante"
                    >
                      ⇄ Transponer
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {colDim ? (
                    (() => {
                      const dm = DIM_MAP[colDim] || DIMENSIONES[0];
                      return (
                        <div
                          draggable
                          onDragStart={() => setDragPayload({ type: 'dim', id: colDim, fromZone: 'cols' })}
                          onDragEnd={() => { setDragPayload(null); setDragOverZone(null); }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-xs font-bold text-white cursor-grab active:cursor-grabbing"
                        >
                          <AppleEmoji emoji={dm.emoji} size={13} />
                          <span>{dm.label}</span>
                          <button
                            type="button"
                            onClick={() => assignDimToCols('')}
                            className="text-cyan-200 hover:text-rose-300 text-[10px] ml-0.5 cursor-pointer"
                            title="Quitar de Columnas"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Suelta o pulsa <b className="text-cyan-300">C</b> para cruzar en columnas
                    </span>
                  )}
                </div>
              </div>

              {/* ZONA VALORES + MODO DE CÁLCULO */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOverZone('values'); }}
                onDragLeave={() => setDragOverZone(null)}
                onDrop={() => handleDropOnZone('values')}
                className={`lg:col-span-6 ${dropZoneCls('values')} flex flex-col justify-between`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                    ∑ VALORES ({activeMetas.length} activas · Arrastra para ordenar)
                  </span>
                  <div className="inline-flex items-center gap-1 bg-[#141D2F] p-0.5 rounded-xl border border-[#283548]">
                    {AGG_MODES.map((am) => (
                      <button
                        key={am.id}
                        type="button"
                        onClick={() => setAggMode(am.id)}
                        title={am.desc}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                          aggMode === am.id
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {am.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activeMetas.map((m, idx) => (
                    <div
                      key={m.key}
                      draggable
                      onDragStart={() => setDragPayload({ type: 'metric', id: m.key, fromZone: 'values' })}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => { e.stopPropagation(); handleDropOnZone('values', m.key); }}
                      onDragEnd={() => { setDragPayload(null); setDragOverZone(null); }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-200 cursor-grab active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        onClick={() => moveMetricOrder(m.key, -1)}
                        disabled={idx === 0}
                        className="text-[9px] text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                        title="Mover a la izquierda"
                      >
                        ◀
                      </button>
                      <span>{m.short}</span>
                      <button
                        type="button"
                        onClick={() => moveMetricOrder(m.key, 1)}
                        disabled={idx === activeMetas.length - 1}
                        className="text-[9px] text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                        title="Mover a la derecha"
                      >
                        ▶
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMetrica(m.key)}
                        className="text-[10px] text-emerald-300/70 hover:text-rose-300 ml-0.5 cursor-pointer"
                        title="Quitar columna"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {activeMetas.length === 0 && (
                    <span className="text-[11px] text-amber-300">
                      Elige métricas abajo para mostrarlas en la tabla.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* FILA 2: SELECTOR COMPACTO ANCHO COMPLETO DE DIMENSIONES + MÉTRICAS POR CATEGORÍA */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOverZone('fields'); }}
              onDragLeave={() => setDragOverZone(null)}
              onDrop={() => handleDropOnZone('fields')}
              className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
                dragOverZone === 'fields'
                  ? 'bg-rose-500/10 border-rose-400'
                  : 'bg-[#0B0F19]/80 border-[#283548]'
              }`}
            >
              {/* Sub-fila superior: Dimensiones + Presets */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-[#283548]/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 mr-1">
                    Dimensiones:
                  </span>
                  {DIMENSIONES.map((d) => {
                    const inRows = rowDims.includes(d.id);
                    const inCols = colDim === d.id;
                    return (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDragPayload({ type: 'dim', id: d.id, fromZone: inCols ? 'cols' : inRows ? 'rows' : 'fields' })}
                        onDragEnd={() => { setDragPayload(null); setDragOverZone(null); }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-grab active:cursor-grabbing select-none transition-all ${
                          inRows
                            ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                            : inCols
                            ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                            : 'bg-[#141D2F] border-[#283548] text-slate-300 hover:border-slate-500'
                        }`}
                        title="Clic en F para poner en Filas, C para Columnas, o arrastra"
                      >
                        <AppleEmoji emoji={d.emoji} size={12} />
                        <span>{d.label}</span>
                        <button
                          type="button"
                          onClick={() => assignDimToRows(d.id, false)}
                          title={`Usar ${d.label} como Fila Principal`}
                          className={`ml-0.5 px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${
                            activeDim === d.id ? 'bg-indigo-500 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
                          }`}
                        >
                          F
                        </button>
                        {activeDim !== d.id && (
                          <button
                            type="button"
                            onClick={() => assignDimToRows(d.id, true)}
                            title={activeSubDim === d.id ? `Quitar ${d.label} de Sub-filas` : `Agregar ${d.label} como Sub-fila contraíble`}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${
                              activeSubDim === d.id ? 'bg-purple-500 text-white' : 'bg-white/5 text-slate-400 hover:text-purple-300'
                            }`}
                          >
                            +F
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => assignDimToCols(inCols ? '' : d.id)}
                          title={inCols ? 'Quitar de Columnas' : `Pivotear ${d.label} en Columnas`}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${
                            inCols ? 'bg-cyan-500 text-black' : 'bg-white/5 text-slate-400 hover:text-cyan-300'
                          }`}
                        >
                          C
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">Presets:</span>
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMetricasActivas(p.metrics)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#141D2F] border border-[#283548] hover:border-cyan-400/50 text-[10px] font-bold text-slate-300 cursor-pointer transition-all"
                    >
                      <AppleEmoji emoji={p.emoji} size={11} />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Sub-fila media: Escenarios Cruzados 1-clic (dimensiones + métricas + gráfico) */}
              <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-[#283548]/70">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 mr-1">
                  ⚡ Escenarios Cruzados:
                </span>
                {CROSS_SCENARIOS.map((sc) => {
                  const isActive = activeDim === sc.groupBy && activeSubDim === (sc.subGroup || '') && activeColDim === (sc.colGroup || '');
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => applyCrossScenario(sc)}
                      title={sc.desc}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[10px] font-bold cursor-pointer transition-all ${
                        isActive
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'bg-[#141D2F] border-[#283548] text-slate-300 hover:border-amber-400/40 hover:text-white'
                      }`}
                    >
                      <AppleEmoji emoji={sc.emoji} size={11} />
                      <span>{sc.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-fila inferior: Pestañas por categoría + buscador + pills horizontales */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {['Todas', ...CATEGORIAS].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveMetricCat(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        activeMetricCat === cat
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-[#141D2F] text-slate-400 border border-[#283548] hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={metricSearch}
                    onChange={(e) => setMetricSearch(e.target.value)}
                    placeholder="Buscar variable..."
                    className="px-2.5 py-1 rounded-lg bg-[#141D2F] border border-[#283548] text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 w-40"
                  />
                  <button
                    type="button"
                    onClick={() => setMetricasActivas([])}
                    className="px-2 py-1 rounded-lg bg-[#141D2F] border border-[#283548] text-[10px] font-bold text-slate-400 hover:text-rose-300 cursor-pointer"
                    title="Limpiar métricas activas"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                {filteredCatalog.map((m) => {
                  const active = metricasActivas.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      draggable
                      onDragStart={() => setDragPayload({ type: 'metric', id: m.key, fromZone: 'fields' })}
                      onDragEnd={() => { setDragPayload(null); setDragOverZone(null); }}
                      onClick={() => toggleMetrica(m.key)}
                      title={`${m.label} (${m.cat})`}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-all ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-[#141D2F] border-[#283548] text-slate-400 hover:text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}{m.short}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── GRÁFICO PIVOT DE APOYO (DINÁMICO EN VIVO CON MULTI-BARRAS EJE IZQ + MULTI-LÍNEAS EJE DER) ── */}
      {activeTab === 'tabla' && showInlineChart && chartRows.length > 0 && (
        <div ref={chartRef} className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm md:text-base font-extrabold text-white flex items-center gap-2">
                <AppleEmoji emoji="📊" size={16} />
                <span>
                  Gráfico de Apoyo Pivot — {chartBarMetas.map(m => m.short).join(' · ')} ({AGG_MODES.find(a => a.id === aggMode)?.label})
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {colDim
                  ? `Barras (Eje Izq.): ${activeChartMeta.label} por ${colDimMeta?.label} (${chartPivotCols.length} cols) · Top 12`
                  : `Barras (Eje Izq.): ${chartBarMetas.map(m => m.label).join(', ')} · Top 15 por ${dimMeta.label}`}
                {chartLineMetas.length > 0 && ` · Líneas (Eje Der.): ${chartLineMetas.map(l => l.short).join(', ')}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-[#0B0F19] px-2.5 py-1 rounded-xl border border-indigo-500/35">
                <span className="text-[10px] font-black uppercase text-indigo-300">+ Barra (Eje Izq):</span>
                <select
                  value=""
                  onChange={(e) => { if (e.target.value) toggleChartBarMetric(e.target.value); }}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-[#0B0F19]">
                    {colDim ? `${activeChartMeta.short} (cambiar)` : 'Agregar/quitar barra (máx 4)...'}
                  </option>
                  {activeMetas.map((m) => (
                    <option key={`baropt-${m.key}`} value={m.key} className="bg-[#0B0F19]">
                      {chartBarMetas.some(bm => bm.key === m.key) ? '✓ ' : '+ '}{m.label} ({m.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-[#0B0F19] px-2.5 py-1 rounded-xl border border-amber-500/35">
                <span className="text-[10px] font-black uppercase text-amber-300">+ Línea (Eje Der):</span>
                <select
                  value=""
                  onChange={(e) => { if (e.target.value) toggleChartLineMetric(e.target.value); }}
                  className="bg-transparent text-xs font-bold text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-[#0B0F19]">Agregar/quitar línea (máx 3)...</option>
                  <option value="total_gestiones" className="bg-[#0B0F19]">
                    {chartLineMetrics.includes('total_gestiones') ? '✓ ' : '+ '}Σ Gestiones (q)
                  </option>
                  {activeMetas.map((m) => (
                    <option key={`ln-${m.key}`} value={m.key} className="bg-[#0B0F19]">
                      {chartLineMetrics.includes(m.key) ? '✓ ' : '+ '}{m.label} ({m.unit})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowInlineChart(false)}
                className="px-2.5 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                Ocultar
              </button>
            </div>
          </div>

          {/* CHIPS ACTIVOS DE AMBOS EJES (BARRAS IZQ + LÍNEAS DER) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase text-indigo-300">Eje Izq (Barras):</span>
            {(colDim ? [activeChartMeta] : chartBarMetas).map((bm, bi) => (
              <button
                key={`bmchip-${bm.key}`}
                type="button"
                onClick={() => !colDim && toggleChartBarMetric(bm.key)}
                title={colDim ? 'En modo columnas se grafica una métrica por bloque' : (chartBarMetas.length > 1 ? 'Clic para quitar' : 'Al menos 1 barra activa')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0B0F19] border border-indigo-400/35 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: chartBarMetas.length === 1 && !colDim ? '#6366f1' : PIVOT_COL_COLORS[bi % PIVOT_COL_COLORS.length] }} />
                <span>{bm.label}</span>
                {!colDim && chartBarMetas.length > 1 && <span className="text-slate-500 hover:text-rose-400 text-[10px]">✕</span>}
              </button>
            ))}

            {chartLineMetas.length > 0 && (
              <>
                <span className="text-slate-600">|</span>
                <span className="text-[10px] font-black uppercase text-amber-300">Eje Der (Líneas):</span>
                {chartLineMetas.map((lm, li) => (
                  <button
                    key={`lnchip-${lm.key}`}
                    type="button"
                    onClick={() => toggleChartLineMetric(lm.key)}
                    title="Clic para quitar del eje secundario"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0B0F19] border border-amber-400/35 hover:border-rose-400/50 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    <span className="w-3 h-0.5 rounded-full shrink-0" style={{ backgroundColor: LINE_AXIS_COLORS[li % LINE_AXIS_COLORS.length] }} />
                    <span>{lm.label}</span>
                    <span className="text-slate-500 hover:text-rose-400 text-[10px]">✕</span>
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="h-[390px] md:h-[430px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartRows} margin={{ top: 12, right: chartLineMetas.length > 0 ? 18 : 16, left: -4, bottom: 26 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={<TwoLineXAxisTick />}
                  interval={0}
                  height={76}
                  stroke="#334155"
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  stroke="#334155"
                />
                {chartLineMetas.length > 0 && (
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: '#fbbf24', fontSize: 10, fontWeight: 700 }}
                    stroke="rgba(251,191,36,0.35)"
                  />
                )}
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0]?.payload || {};
                    return (
                      <div className="bg-[#0B0F19]/95 border border-indigo-400/40 p-3 rounded-xl shadow-2xl backdrop-blur-xl min-w-[230px] space-y-1.5 z-50">
                        <div className="border-b border-white/10 pb-1.5">
                          <div className="text-xs font-black text-white leading-tight">{row.name}</div>
                          <div className="text-[10px] font-mono text-emerald-300 mt-0.5">
                            Σ Gestiones: <b>{Number(row.gestiones || 0).toLocaleString('es-CL')}</b>
                          </div>
                        </div>
                        <div className="space-y-1">
                          {payload.map((entry) => {
                            const dk = String(entry.dataKey || '');
                            let formatted = String(entry.value ?? '—');
                            if (dk.startsWith('__L_')) {
                              const lIdx = Number(dk.replace('__L_', '').replace('__', ''));
                              const lm = chartLineMetas[lIdx];
                              formatted = lm?.key === 'total_gestiones'
                                ? Number(entry.value || 0).toLocaleString('es-CL')
                                : fmtCell(entry.value, lm, aggMode);
                            } else if (dk.startsWith('__B_')) {
                              const bIdx = Number(dk.replace('__B_', '').replace('__', ''));
                              formatted = fmtCell(entry.value, chartBarMetas[bIdx] || activeChartMeta, aggMode);
                            } else {
                              formatted = fmtCell(entry.value, activeChartMeta, aggMode);
                            }
                            return (
                              <div key={dk} className="flex items-center justify-between gap-4 text-[11px]">
                                <span className="flex items-center gap-1.5 text-slate-200 font-bold">
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                  <span>{entry.name}</span>
                                </span>
                                <span className="font-mono font-black text-white">{formatted}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', paddingBottom: '8px' }} />
                {colDim && chartPivotCols.length > 0 ? (
                  chartPivotCols.map((cVal, ci) => (
                    <Bar
                      key={`pcol-${cVal}`}
                      yAxisId="left"
                      dataKey={`__C_${ci}__`}
                      name={cVal}
                      fill={PIVOT_COL_COLORS[ci % PIVOT_COL_COLORS.length]}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                      isAnimationActive={false}
                    />
                  ))
                ) : chartBarMetas.length > 1 ? (
                  chartBarMetas.map((bm, bi) => (
                    <Bar
                      key={`bseries-${bm.key}`}
                      yAxisId="left"
                      dataKey={`__B_${bi}__`}
                      name={bm.short}
                      fill={PIVOT_COL_COLORS[bi % PIVOT_COL_COLORS.length]}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                      isAnimationActive={false}
                    />
                  ))
                ) : (
                  <>
                    {aggMode === 'rate' && globalTotals[activeChartMeta.key] !== null && globalTotals[activeChartMeta.key] !== undefined && (
                      <ReferenceLine yAxisId="left" y={Number(globalTotals[activeChartMeta.key])} stroke="#fbbf24" strokeDasharray="4 4" strokeWidth={2} />
                    )}
                    <Bar yAxisId="left" dataKey="val" name={activeChartMeta.label} radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                      {chartRows.map((entry, idx) => {
                        const g = Number(getMetricDisplayVal(globalTotals, activeChartMeta, aggMode, globalTotals) ?? 0);
                        let fill = '#6366f1';
                        if (aggMode === 'rate') {
                          if (activeChartMeta.polarity === 'higher_better') fill = entry.val >= g ? '#10b981' : '#f43f5e';
                          else if (activeChartMeta.polarity === 'lower_better') fill = entry.val <= g ? '#10b981' : '#f43f5e';
                        }
                        return <Cell key={idx} fill={fill} />;
                      })}
                    </Bar>
                  </>
                )}

                {chartLineMetas.map((lm, li) => (
                  <Line
                    key={`ln-series-${lm.key}`}
                    yAxisId="right"
                    type="monotone"
                    dataKey={`__L_${li}__`}
                    name={`${lm.short} (Eje Der.)`}
                    stroke={LINE_AXIS_COLORS[li % LINE_AXIS_COLORS.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: LINE_AXIS_COLORS[li % LINE_AXIS_COLORS.length], strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── TAB 1: TABLA DINÁMICA OLAP (1D / JERARQUÍA EXPANDIBLE / MATRIZ 2D-3D) ── */}
      {activeTab === 'tabla' && (
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] shadow-xl overflow-hidden">
          <div className="p-4 border-b border-[#283548] flex flex-wrap items-center justify-between gap-3 bg-[#111827]/70">
            <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={`Filtrar ${dimMeta.label.toLowerCase()}${subDimMeta ? ` / ${subDimMeta.label.toLowerCase()}` : ''}...`}
                className="w-full px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!showInlineChart && (
                <button
                  type="button"
                  onClick={() => setShowInlineChart(true)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/15 border border-indigo-400/40 text-indigo-300 hover:bg-indigo-500/25 cursor-pointer"
                >
                  📊 Mostrar Gráfico
                </button>
              )}

              {activeSubDim && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const keys = colDim && matrixData
                        ? matrixData.rows.map((r) => r.rowLabel)
                        : hierarchyGroups.map((g) => g.parentLabel);
                      setExpandedParents(new Set(keys));
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#0B0F19] border border-[#283548] text-indigo-300 hover:border-indigo-400 cursor-pointer"
                  >
                    + Expandir todo
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedParents(new Set())}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#0B0F19] border border-[#283548] text-slate-400 hover:text-white cursor-pointer"
                  >
                    − Contraer
                  </button>
                </div>
              )}

              {colDim && matrixData && matrixData.totalColCount > 6 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-cyan-300 font-semibold">Cols {colDimMeta?.label}:</span>
                  {[6, 12, 0].map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => setMaxMatrixCols(lim)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        maxMatrixCols === lim
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                          : 'bg-[#0B0F19] text-slate-400 border-[#283548]'
                      }`}
                    >
                      {lim === 0 ? `Todas (${matrixData.totalColCount})` : `Top ${lim}`}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowHeatmap((h) => !h)}
                title="Activar o desactivar colores semáforo en las celdas"
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                  showHeatmap
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#0B0F19] text-slate-400 border-[#283548] hover:text-white'
                }`}
              >
                🎨 Heatmap
              </button>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">Vol. mín:</span>
                {[0, 10, 50, 100].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setMinGestiones(v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      minGestiones === v
                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                        : 'bg-[#0B0F19] text-slate-400 border-[#283548]'
                    }`}
                  >
                    {v === 0 ? 'Todos' : `≥${v}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto overflow-y-auto max-h-[640px] relative">
            {/* VISTA MATRIZ 2D REAL (FILAS × COLUMNAS) */}
            {colDim && matrixData ? (
              <table className="w-full text-left border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-30 bg-[#0B0F19]">
                  {/* Fila de encabezados Nivel 1: Dimensión en Columnas + Total General */}
                  <tr>
                    <th
                      rowSpan={2}
                      onClick={() => toggleSort('label', null)}
                      className="px-4 py-3 font-extrabold text-white uppercase tracking-wider text-[11px] border-b border-r border-[#283548] sticky left-0 z-40 bg-[#0B0F19] cursor-pointer hover:text-indigo-300 min-w-[190px] align-bottom"
                    >
                      {dimMeta.label}{subDimMeta ? ` ▸ ${subDimMeta.label}` : ''} \ {colDimMeta?.label} {sortCol.key === 'label' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                    </th>

                    <th
                      colSpan={1 + activeMetas.length}
                      className="px-3 py-2 text-center font-black text-indigo-300 uppercase tracking-wider text-[10px] border-b border-r border-indigo-500/35 bg-[#121a2d]"
                    >
                      Total General
                    </th>

                    {matrixData.visibleCols.map((cVal) => (
                      <th
                        key={`grp-${cVal}`}
                        colSpan={1 + activeMetas.length}
                        className="px-3 py-2 text-center font-black text-cyan-300 uppercase tracking-wider text-[10px] border-b border-r border-[#283548] bg-[#0e1626] whitespace-nowrap"
                      >
                        {cVal}
                      </th>
                    ))}
                  </tr>

                  {/* Fila Nivel 2: Gestiones + Métricas por cada bloque de columna */}
                  <tr>
                    <th
                      onClick={() => toggleSort('total_gestiones', null)}
                      className="px-2.5 py-2 text-right font-extrabold text-emerald-400 text-[10px] uppercase border-b border-[#283548] bg-[#121a2d] cursor-pointer whitespace-nowrap"
                    >
                      Gest. {sortCol.colVal === null && sortCol.key === 'total_gestiones' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    {activeMetas.map((m, mi) => (
                      <th
                        key={`tot-h-${m.key}`}
                        onClick={() => toggleSort(m.key, null)}
                        className={`px-2.5 py-2 text-right font-extrabold text-slate-200 text-[10px] uppercase border-b border-[#283548] bg-[#121a2d] cursor-pointer hover:text-white whitespace-nowrap ${
                          mi === activeMetas.length - 1 ? 'border-r border-indigo-500/35' : ''
                        }`}
                      >
                        {m.short} {sortCol.colVal === null && sortCol.key === m.key ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                    ))}

                    {matrixData.visibleCols.map((cVal) => (
                      <React.Fragment key={`subh-${cVal}`}>
                        <th
                          onClick={() => toggleSort('total_gestiones', cVal)}
                          className="px-2.5 py-2 text-right font-bold text-emerald-400/90 text-[10px] uppercase border-b border-[#283548] bg-[#0B0F19] cursor-pointer whitespace-nowrap"
                        >
                          Gest. {sortCol.colVal === cVal && sortCol.key === 'total_gestiones' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                        </th>
                        {activeMetas.map((m, mi) => (
                          <th
                            key={`colh-${cVal}-${m.key}`}
                            onClick={() => toggleSort(m.key, cVal)}
                            className={`px-2.5 py-2 text-right font-bold text-cyan-200/90 text-[10px] uppercase border-b border-[#283548] bg-[#0B0F19] cursor-pointer hover:text-white whitespace-nowrap ${
                              mi === activeMetas.length - 1 ? 'border-r border-[#283548]' : ''
                            }`}
                          >
                            {m.short} {sortCol.colVal === cVal && sortCol.key === m.key ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        ))}
                      </React.Fragment>
                    ))}
                  </tr>

                  {/* Fila fija TOTAL GENERAL */}
                  <tr className="bg-[#182238] font-extrabold">
                    <td className="px-4 py-2.5 text-indigo-300 sticky left-0 z-40 bg-[#182238] border-r border-b border-indigo-500/40">
                      TOTAL GENERAL
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-emerald-300 border-b border-indigo-500/40">
                      {aggMode === 'share' ? '100.0%' : Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL')}
                    </td>
                    {activeMetas.map((m, mi) => {
                      const val = getMetricDisplayVal(globalTotals, m, aggMode, globalTotals);
                      return (
                        <td
                          key={`gt-${m.key}`}
                          className={`px-2.5 py-2.5 text-right font-mono text-white border-b border-indigo-500/40 ${
                            mi === activeMetas.length - 1 ? 'border-r border-indigo-500/35' : ''
                          }`}
                        >
                          {fmtCell(val, m, aggMode)}
                        </td>
                      );
                    })}

                    {matrixData.visibleCols.map((cVal) => {
                      const ct = matrixData.colTotals[cVal];
                      const gGest = Number(globalTotals.total_gestiones || 0);
                      return (
                        <React.Fragment key={`gtcol-${cVal}`}>
                          <td className="px-2.5 py-2.5 text-right font-mono text-emerald-300 border-b border-indigo-500/40">
                            {!ct ? '—' : aggMode === 'share' && gGest > 0 ? `${((ct.total_gestiones * 100) / gGest).toFixed(1)}%` : ct.total_gestiones.toLocaleString('es-CL')}
                          </td>
                          {activeMetas.map((m, mi) => {
                            const val = ct ? getMetricDisplayVal(ct, m, aggMode, globalTotals) : null;
                            return (
                              <td
                                key={`gtcol-${cVal}-${m.key}`}
                                className={`px-2.5 py-2.5 text-right font-mono text-white border-b border-indigo-500/40 ${
                                  mi === activeMetas.length - 1 ? 'border-r border-[#283548]' : ''
                                }`}
                              >
                                {fmtCell(val, m, aggMode)}
                              </td>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#283548]/50">
                  {matrixData.rows.map((r) => {
                    const gGest = Number(globalTotals.total_gestiones || 0);
                    const hasChildren = activeSubDim && r.children?.length > 0;
                    const isOpen = expandedParents.has(r.rowLabel);
                    return (
                      <React.Fragment key={r.rowLabel}>
                        <tr
                          onClick={hasChildren ? () => toggleParentExpand(r.rowLabel) : undefined}
                          className={`hover:bg-white/[0.03] transition-colors ${hasChildren ? 'cursor-pointer bg-[#162036]/60' : ''}`}
                        >
                          <td className="px-4 py-2.5 font-bold text-slate-200 sticky left-0 z-10 bg-[#111827] border-r border-[#283548] whitespace-normal leading-tight min-w-[190px] max-w-[260px]">
                            {hasChildren && (
                              <span className="inline-block w-4 text-indigo-300">{isOpen ? '▾' : '▸'}</span>
                            )}
                            {r.rowLabel}
                            {hasChildren && (
                              <span className="ml-1.5 text-[10px] font-mono text-slate-400">({r.children.length})</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono font-bold text-emerald-300 bg-[#121a2d]/50 whitespace-nowrap">
                            {aggMode === 'share' && gGest > 0
                              ? `${((r.totalSummary.total_gestiones * 100) / gGest).toFixed(1)}%`
                              : r.totalSummary.total_gestiones.toLocaleString('es-CL')}
                          </td>
                          {activeMetas.map((m, mi) => {
                            const val = getMetricDisplayVal(r.totalSummary, m, aggMode, globalTotals);
                            return (
                              <td
                                key={`rtot-${r.rowLabel}-${m.key}`}
                                className={`px-2.5 py-2.5 text-right font-mono font-bold whitespace-nowrap bg-[#121a2d]/50 ${
                                  mi === activeMetas.length - 1 ? 'border-r border-indigo-500/35' : ''
                                }`}
                                style={getHeatmapStyle(val, m)}
                              >
                                {fmtCell(val, m, aggMode)}
                              </td>
                            );
                          })}

                          {matrixData.visibleCols.map((cVal) => {
                            const cell = r.cells[cVal];
                            return (
                              <React.Fragment key={`rcell-${r.rowLabel}-${cVal}`}>
                                <td className="px-2.5 py-2.5 text-right font-mono text-emerald-400/85 whitespace-nowrap">
                                  {!cell ? '—' : aggMode === 'share' && gGest > 0 ? `${((cell.total_gestiones * 100) / gGest).toFixed(1)}%` : cell.total_gestiones.toLocaleString('es-CL')}
                                </td>
                                {activeMetas.map((m, mi) => {
                                  const val = cell ? getMetricDisplayVal(cell, m, aggMode, globalTotals) : null;
                                  return (
                                    <td
                                      key={`rcell-${r.rowLabel}-${cVal}-${m.key}`}
                                      className={`px-2.5 py-2.5 text-right font-mono font-semibold whitespace-nowrap ${
                                        mi === activeMetas.length - 1 ? 'border-r border-[#283548]/60' : ''
                                      }`}
                                      style={cell ? getHeatmapStyle(val, m) : {}}
                                    >
                                      {fmtCell(val, m, aggMode)}
                                    </td>
                                  );
                                })}
                              </React.Fragment>
                            );
                          })}
                        </tr>
                        {hasChildren && isOpen && r.children.map((ch, ci) => (
                          <tr key={`${r.rowLabel}__${ch.childLabel}_${ci}`} className="bg-[#0d1424]/80 hover:bg-white/[0.03] transition-colors">
                            <td className="pl-9 pr-4 py-2 font-semibold text-slate-300 sticky left-0 z-10 bg-[#0d1424] border-r border-[#283548] whitespace-normal leading-tight">
                              └ {ch.childLabel}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-emerald-400/80 bg-[#121a2d]/30 whitespace-nowrap">
                              {aggMode === 'share' && gGest > 0
                                ? `${((ch.totalSummary.total_gestiones * 100) / gGest).toFixed(1)}%`
                                : ch.totalSummary.total_gestiones.toLocaleString('es-CL')}
                            </td>
                            {activeMetas.map((m, mi) => {
                              const val = getMetricDisplayVal(ch.totalSummary, m, aggMode, globalTotals);
                              return (
                                <td
                                  key={`ch-tot-${ch.childLabel}-${m.key}`}
                                  className={`px-2.5 py-2 text-right font-mono font-semibold whitespace-nowrap bg-[#121a2d]/30 ${
                                    mi === activeMetas.length - 1 ? 'border-r border-indigo-500/35' : ''
                                  }`}
                                  style={getHeatmapStyle(val, m)}
                                >
                                  {fmtCell(val, m, aggMode)}
                                </td>
                              );
                            })}
                            {matrixData.visibleCols.map((cVal) => {
                              const ccell = ch.cells[cVal];
                              return (
                                <React.Fragment key={`chcell-${ch.childLabel}-${cVal}`}>
                                  <td className="px-2.5 py-2 text-right font-mono text-emerald-400/75 whitespace-nowrap">
                                    {!ccell ? '—' : aggMode === 'share' && gGest > 0 ? `${((ccell.total_gestiones * 100) / gGest).toFixed(1)}%` : ccell.total_gestiones.toLocaleString('es-CL')}
                                  </td>
                                  {activeMetas.map((m, mi) => {
                                    const val = ccell ? getMetricDisplayVal(ccell, m, aggMode, globalTotals) : null;
                                    return (
                                      <td
                                        key={`chcell-${ch.childLabel}-${cVal}-${m.key}`}
                                        className={`px-2.5 py-2 text-right font-mono whitespace-nowrap text-slate-200 ${
                                          mi === activeMetas.length - 1 ? 'border-r border-[#283548]/60' : ''
                                        }`}
                                        style={ccell ? getHeatmapStyle(val, m) : {}}
                                      >
                                        {fmtCell(val, m, aggMode)}
                                      </td>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              /* VISTA 1D O JERÁRQUICA EXPANDIBLE (FILAS PADRE ▸ HIJOS) */
              <table className="w-full text-left border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-30 bg-[#0B0F19]">
                  <tr>
                    <th
                      onClick={() => toggleSort('label')}
                      className="px-4 py-3.5 font-extrabold text-white uppercase tracking-wider text-[11px] border-b border-[#283548] sticky left-0 z-40 bg-[#0B0F19] border-r border-[#283548] cursor-pointer hover:text-indigo-300 min-w-[200px]"
                    >
                      {dimMeta.label}{subDimMeta ? ` ▸ ${subDimMeta.label}` : ''} {sortCol.key === 'label' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('total_gestiones')}
                      className="px-4 py-3.5 font-extrabold text-emerald-400 uppercase tracking-wider text-[11px] border-b border-[#283548] text-right cursor-pointer whitespace-nowrap"
                    >
                      {aggMode === 'share' ? '% Gestiones' : 'Σ Gestiones'} {sortCol.key === 'total_gestiones' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    {activeMetas.map((m) => (
                      <th
                        key={m.key}
                        onClick={() => toggleSort(m.key)}
                        className="px-3.5 py-3.5 font-extrabold text-cyan-300 uppercase tracking-wider text-[11px] border-b border-[#283548] text-right cursor-pointer hover:text-white whitespace-nowrap"
                        title={`${m.label} (${m.unit})`}
                      >
                        {m.short} {sortCol.key === m.key ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                    ))}
                  </tr>

                  {globalTotals && (
                    <tr className="bg-[#182238] border-b-2 border-indigo-500/40 font-extrabold">
                      <td className="px-4 py-2.5 text-indigo-300 sticky left-0 z-40 bg-[#182238] border-r border-[#283548] border-b border-indigo-500/40">
                        TOTAL / PROM. PONDERADO
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-300 border-b border-indigo-500/40">
                        {aggMode === 'share' ? '100.0%' : Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL')}
                      </td>
                      {activeMetas.map((m) => (
                        <td key={m.key} className="px-3.5 py-2.5 text-right font-mono text-white border-b border-indigo-500/40">
                          {fmtCell(getMetricDisplayVal(globalTotals, m, aggMode, globalTotals), m, aggMode)}
                        </td>
                      ))}
                    </tr>
                  )}
                </thead>

                <tbody className="divide-y divide-[#283548]/50">
                  {activeSubDim ? (
                    hierarchyGroups.map((grp) => {
                      const isOpen = expandedParents.has(grp.parentLabel);
                      const gGest = Number(globalTotals.total_gestiones || 0);
                      return (
                        <React.Fragment key={grp.parentLabel}>
                          <tr
                            onClick={() => toggleParentExpand(grp.parentLabel)}
                            className="bg-[#162036]/75 hover:bg-[#1c2842] transition-colors cursor-pointer"
                          >
                            <td className="px-4 py-2.5 font-extrabold text-white sticky left-0 z-10 bg-[#162036] border-r border-[#283548] whitespace-normal leading-tight min-w-[200px] max-w-[280px]">
                              <span className="inline-block w-4 text-indigo-300">{isOpen ? '▾' : '▸'}</span>
                              {grp.parentLabel}
                              <span className="ml-1.5 text-[10px] font-mono text-slate-400">({grp.children.length})</span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-extrabold text-emerald-300 border-r border-[#283548]/40">
                              {aggMode === 'share' && gGest > 0
                                ? `${((grp.summary.total_gestiones * 100) / gGest).toFixed(1)}%`
                                : grp.summary.total_gestiones.toLocaleString('es-CL')}
                            </td>
                            {activeMetas.map((m) => {
                              const val = getMetricDisplayVal(grp.summary, m, aggMode, globalTotals);
                              return (
                                <td
                                  key={m.key}
                                  className="px-3.5 py-2.5 text-right font-mono font-extrabold whitespace-nowrap"
                                  style={getHeatmapStyle(val, m)}
                                >
                                  {fmtCell(val, m, aggMode)}
                                </td>
                              );
                            })}
                          </tr>
                          {isOpen && grp.children.map((ch, ci) => (
                            <tr key={`${grp.parentLabel}__${ch.sublabel}_${ci}`} className="bg-[#0d1424]/80 hover:bg-white/[0.03] transition-colors">
                              <td className="pl-9 pr-4 py-2 font-semibold text-slate-300 sticky left-0 z-10 bg-[#0d1424] border-r border-[#283548] whitespace-normal leading-tight">
                                └ {ch.sublabel}
                              </td>
                              <td className="px-4 py-2 text-right font-mono text-emerald-400/80 border-r border-[#283548]/40">
                                {aggMode === 'share' && gGest > 0
                                  ? `${((ch.total_gestiones * 100) / gGest).toFixed(1)}%`
                                  : ch.total_gestiones.toLocaleString('es-CL')}
                              </td>
                              {activeMetas.map((m) => {
                                const val = getMetricDisplayVal(ch, m, aggMode, globalTotals);
                                return (
                                  <td
                                    key={m.key}
                                    className="px-3.5 py-2 text-right font-mono font-semibold whitespace-nowrap text-slate-200"
                                    style={getHeatmapStyle(val, m)}
                                  >
                                    {fmtCell(val, m, aggMode)}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    rowsProcesadas.map((fila, i) => {
                      const gGest = Number(globalTotals.total_gestiones || 0);
                      return (
                        <tr key={`${fila.label}_${i}`} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-2.5 font-bold text-slate-200 sticky left-0 z-10 bg-[#111827] border-r border-[#283548] whitespace-normal leading-tight min-w-[200px] max-w-[260px]">
                            {fila.label}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-400/90 border-r border-[#283548]/40">
                            {aggMode === 'share' && gGest > 0
                              ? `${((fila.total_gestiones * 100) / gGest).toFixed(1)}%`
                              : fila.total_gestiones.toLocaleString('es-CL')}
                          </td>
                          {activeMetas.map((m) => {
                            const val = getMetricDisplayVal(fila, m, aggMode, globalTotals);
                            return (
                              <td
                                key={m.key}
                                className="px-3.5 py-2.5 text-right font-mono font-bold whitespace-nowrap"
                                style={getHeatmapStyle(val, m)}
                              >
                                {fmtCell(val, m, aggMode)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: GRÁFICA COMPARATIVA TOP 15 ── */}
      {activeTab === 'chart' && (
        <div ref={chartRef} className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Comparativa Top 15 — {activeChartMeta.label} ({AGG_MODES.find(a => a.id === aggMode)?.label})
              </h3>
              <p className="text-xs text-slate-400">
                Línea punteada indica la media global ({fmtCell(getMetricDisplayVal(globalTotals, activeChartMeta, aggMode, globalTotals), activeChartMeta, aggMode)}).
              </p>
            </div>
            <select
              value={activeChartMeta.key}
              onChange={(e) => setChartMetric(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
            >
              {activeMetas.map((m) => (
                <option key={m.key} value={m.key}>{m.label} ({m.unit})</option>
              ))}
            </select>
          </div>

          <div className="h-[420px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} layout="vertical" margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  stroke="#334155"
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={185}
                  tick={{ fill: isLight ? '#0f172a' : '#e2e8f0', fontSize: 11, fontWeight: 600 }}
                  stroke={isLight ? '#cbd5e1' : '#334155'}
                />
                <Tooltip
                  cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#0B0F19',
                    borderColor: isLight ? '#cbd5e1' : '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: isLight ? '#0f172a' : '#f8fafc',
                  }}
                  formatter={(v) => [fmtCell(v, activeChartMeta, aggMode), activeChartMeta.label]}
                />
                {aggMode === 'rate' && globalTotals[activeChartMeta.key] !== null && globalTotals[activeChartMeta.key] !== undefined && (
                  <ReferenceLine x={Number(globalTotals[activeChartMeta.key])} stroke="#fbbf24" strokeDasharray="4 4" strokeWidth={2} />
                )}
                <Bar dataKey="val" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {chartRows.map((entry, idx) => {
                    const g = Number(getMetricDisplayVal(globalTotals, activeChartMeta, aggMode, globalTotals) ?? 0);
                    let fill = '#6366f1';
                    if (aggMode === 'rate') {
                      if (activeChartMeta.polarity === 'higher_better') fill = entry.val >= g ? '#10b981' : '#f43f5e';
                      else if (activeChartMeta.polarity === 'lower_better') fill = entry.val <= g ? '#10b981' : '#f43f5e';
                    }
                    return <Cell key={idx} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
