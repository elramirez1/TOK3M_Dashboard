import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EjecutivosComparativaChart, { useEjecutivosCompare } from '../components/EjecutivosComparativaChart';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import VariableDetalleModal from '../components/VariableDetalleModal';
import { exportMotivosPdf } from '../utils/motivosPdf';
import { formatFilterList } from '../utils/pdfTheme';
import { SERVER_URL } from '../utils/apiUrl';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  AreaChart,
  Area,
  ReferenceLine,
  ReferenceArea,
  LabelList
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

const MOTIVOS_META = {
  CESANTE: {
    name: 'Cesantía / Desempleo',
    shortName: 'Cesantía',
    cluster: 'Económico & Laboral',
    clusterShort: 'Económico',
    clusterId: 'economico',
    icon: '💼',
    color: '#f59e0b',
    desc: 'Deudor declara pérdida de empleo, término de contrato, finiquito pendiente o falta actual de ingresos laborales.'
  },
  SOBREENDEUDADO: {
    name: 'Sobreendeudamiento / Insolvencia',
    shortName: 'Sobreend.',
    cluster: 'Económico & Laboral',
    clusterShort: 'Económico',
    clusterId: 'economico',
    icon: '📉',
    color: '#f97316',
    desc: 'Carga excesiva de múltiples deudas, prioridad en gastos básicos del hogar o incapacidad de liquidez para cubrir cuotas.'
  },
  ENFERMEDAD: {
    name: 'Enfermedad / Licencia Médica',
    shortName: 'Enfermedad',
    cluster: 'Salud & Fuerza Mayor',
    clusterShort: 'Salud/F.M.',
    clusterId: 'salud',
    icon: '🏥',
    color: '#ef4444',
    desc: 'Problemas graves de salud del titular o familiar directo, hospitalización, licencia médica prolongada o gastos médicos.'
  },
  FALLECIDO: {
    name: 'Fallecimiento del Titular',
    shortName: 'Fallecido',
    cluster: 'Salud & Fuerza Mayor',
    clusterShort: 'Salud/F.M.',
    clusterId: 'salud',
    icon: '🕊️',
    color: '#8b5cf6',
    desc: 'Familiar o tercero informa fallecimiento del deudor titular. Requiere gestión documental de certificado de defunción.'
  },
  SINIESTRO: {
    name: 'Siniestro / Robo / Pérdida',
    shortName: 'Siniestro',
    cluster: 'Salud & Fuerza Mayor',
    clusterShort: 'Salud/F.M.',
    clusterId: 'salud',
    icon: '🚨',
    color: '#ec4899',
    desc: 'Deudor reporta robo, hurto, asalto, incendio o siniestro material que afecta su capacidad o validez del bien.'
  },
  CATASTROFE: {
    name: 'Catástrofe / Emergencia',
    shortName: 'Catástrofe',
    cluster: 'Salud & Fuerza Mayor',
    clusterShort: 'Salud/F.M.',
    clusterId: 'salud',
    icon: '🌪️',
    color: '#6366f1',
    desc: 'Afectación por terremoto, inundación, incendio masivo u otra emergencia climática o fuerza mayor zonal.'
  },
  OLVIDO: {
    name: 'Olvido / Descuido de Fecha',
    shortName: 'Olvido',
    cluster: 'Conducta & Operación',
    clusterShort: 'Conducta',
    clusterId: 'conducta',
    icon: '🗓️',
    color: '#3b82f6',
    desc: 'Cliente reconoce la deuda e indica que se le pasó la fecha de vencimiento o desconoce cuándo tocaba la cuota.'
  },
  'NO QUIERE': {
    name: 'Rechazo Explícito de Pago',
    shortName: 'No Quiere',
    cluster: 'Conducta & Operación',
    clusterShort: 'Conducta',
    clusterId: 'conducta',
    icon: '🛑',
    color: '#e11d48',
    desc: 'Negativa rotunda y voluntaria a pagar la obligación, manifestando rechazo directo pese a tener claridad de la deuda.'
  },
  DESCONOCE: {
    name: 'Desconoce Origen / Fraude',
    shortName: 'Desconoce',
    cluster: 'Titularidad & Movilidad',
    clusterShort: 'Titularidad',
    clusterId: 'titularidad',
    icon: '🕵️',
    color: '#06b6d4',
    desc: 'Titular afirma no reconocer el crédito, tarjeta o compra, alegando posible suplantación, estafa o error comercial.'
  },
  'FUERA PAIS': {
    name: 'Residente Fuera del País',
    shortName: 'Fuera País',
    cluster: 'Titularidad & Movilidad',
    clusterShort: 'Titularidad',
    clusterId: 'titularidad',
    icon: '✈️',
    color: '#10b981',
    desc: 'Deudor o contacto informa estadía permanente o temporal en el extranjero, dificultando canales locales de pago.'
  },
  ILIQUIDEZ: {
    name: 'Falta Liquidez / Espera Sueldo',
    shortName: 'Iliquidez',
    cluster: 'Económico & Laboral',
    clusterShort: 'Económico',
    clusterId: 'economico',
    icon: '💸',
    color: '#fbbf24',
    desc: 'Deudor declara no contar con efectivo en el momento, esperar quincena, sueldo o pago de fin de mes para abonar.'
  }
};

const MOT_ORDER = [
  'CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO',
  'ENFERMEDAD', 'FALLECIDO', 'SINIESTRO', 'CATASTROFE',
  'OLVIDO', 'NO QUIERE',
  'DESCONOCE', 'FUERA PAIS'
];

const MOT_CLUSTERS = [
  { id: 'economico', label: 'Económico & Laboral', short: 'Económico', sublabel: 'Cesantía, iliquidez/espera sueldo y sobreendeudamiento', color: '#f59e0b', textCls: 'text-amber-400', vars: ['CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO'] },
  { id: 'salud', label: 'Salud & Fuerza Mayor', short: 'Salud/F.M.', sublabel: 'Enfermedad, fallecimiento, siniestros, catástrofe', color: '#ef4444', textCls: 'text-rose-400', vars: ['ENFERMEDAD', 'FALLECIDO', 'SINIESTRO', 'CATASTROFE'] },
  { id: 'conducta', label: 'Conducta & Operación', short: 'Conducta', sublabel: 'Olvido de vencimiento y negativa directa', color: '#3b82f6', textCls: 'text-sky-400', vars: ['OLVIDO', 'NO QUIERE'] },
  { id: 'titularidad', label: 'Titularidad & Movilidad', short: 'Titularidad', sublabel: 'Desconoce deuda o residente en extranjero', color: '#10b981', textCls: 'text-emerald-400', vars: ['DESCONOCE', 'FUERA PAIS'] }
];

const calcExecCluster = (exec, vars) => {
  if (!exec || !vars.length) return 0;
  const sum = vars.reduce((acc, k) => acc + Number(exec[k] || 0), 0);
  return Number((sum / vars.length).toFixed(1));
};

const MotivoRadialGauge = ({ label, sublabel, value, color, active, onClick }) => {
  const num = Number(value || 0);
  const visualPct = Math.min(100, Math.max(0, (num / 10) * 100));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (visualPct / 100) * c;
  const isHigh = num >= 3.0;
  const isMid = num >= 1.0 && num < 3.0;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-3 rounded-2xl border transition-all duration-200 flex items-center gap-3.5 cursor-pointer ${
        active
          ? 'bg-amber-500/10 border-amber-400/60 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
          : 'bg-[#0B0F19]/80 border-white/10 hover:border-white/25 hover:bg-[#0d1527]'
      }`}
    >
      <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
        <svg className="w-14 h-14 -rotate-90" viewBox="0 0 60 60">
          <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5.5" />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute text-[10px] font-black font-mono text-white">
          {num.toFixed(1)}%
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-white leading-tight">{label}</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border shrink-0 ${
              isHigh
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : isMid
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-white/5 text-gray-300 border-white/15'
            }`}
          >
            {isHigh ? 'Alto' : isMid ? 'Medio' : 'Bajo'}
          </span>
        </div>
        <p className="text-[10px] text-gray-400 mt-0.5 leading-snug whitespace-normal break-words">{sublabel}</p>
      </div>
    </button>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = MOTIVOS_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-amber-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center justify-center"><AppleEmoji emoji={meta.icon || '💰'} className="w-4 h-4" /></span>
          <span className="text-white text-xs font-black uppercase tracking-wider">{meta.name || label}</span>
        </div>
        <p className="text-[10px] text-gray-400 mb-2 font-medium">{meta.cluster || 'Objeciones de Pago'}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-white font-mono">{Number(payload[0].value).toFixed(1)}%</span>
          <span className="text-[10px] text-amber-400 font-bold uppercase tracking-widest">Incidencia</span>
        </div>
      </div>
    );
  }
  return null;
};

const EvolucionTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const raw = String(payload[0].payload?.fecha || '');
    const fechaFmt = raw.length === 8 ? `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}` : raw;
    const val = Number(payload[0].value || 0);
    const estado = val >= 12 ? { txt: 'ALTA', cls: 'text-amber-400' } : val >= 5 ? { txt: 'MEDIA', cls: 'text-cyan-400' } : { txt: 'BAJA', cls: 'text-gray-300' };
    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-xl shadow-2xl backdrop-blur-xl">
        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Fecha {fechaFmt}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-black text-white font-mono">{val.toFixed(1)}%</span>
          <span className={`text-[10px] font-black uppercase ${estado.cls}`}>{estado.txt}</span>
        </div>
      </div>
    );
  }
  return null;
};

const SparklineTooltip = ({ active, payload, itemColor, itemName }) => {
  if (active && payload && payload.length) {
    const fecha = payload[0].payload?.fecha;
    const val = payload[0].value;
    const formatFecha = (f) => {
      if (!f) return '';
      const s = String(f);
      if (s.length === 8) return `${s.slice(6, 8)}/${s.slice(4, 6)}`;
      return s;
    };
    return (
      <div className="bg-[#0B0F19]/95 border border-gray-700/80 p-2 rounded-xl shadow-xl backdrop-blur-md">
        <p className="text-[9px] text-gray-400 font-bold uppercase">{fecha ? `Día ${formatFecha(fecha)}` : itemName}</p>
        <p className="text-sm font-black font-mono" style={{ color: itemColor || '#f59e0b' }}>
          {Number(val).toFixed(1)}%
        </p>
      </div>
    );
  }
  return null;
};

const Motivos = ({ data, evolucion = [], fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [] }) => {
  const [tab, setTab] = useState('motivos'); // 'motivos' | 'ranking' | 'carteras'
  const [clusterFiltro, setClusterFiltro] = useState('todas');
  const [rankingData, setRankingData] = useState([]);
  const [carterasData, setCarterasData] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [resumenKpi, setResumenKpi] = useState(null);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroCaptura, setFiltroCaptura] = useState('todos'); // 'todos' | 'alta' | 'media' | 'baja'
  const [rankingViewMode, setRankingViewMode] = useState('variables'); // 'variables' | 'clusters'
  const [rankingCluster, setRankingCluster] = useState('todas');
  const [rankingSort, setRankingSort] = useState({ key: 'FINAL', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [evidenciaModal, setEvidenciaModal] = useState({ open: false, tipo: 'FINAL', title: '', subtitle: '', emps: null, ejes: null });
  const [varDetalleModal, setVarDetalleModal] = useState({ open: false, variable: '', title: '', subtitle: '', color: '#f59e0b' });

  const kpisRef = useRef(null);
  const matrizRef = useRef(null);
  const cardsRef = useRef(null);
  const evolucionRef = useRef(null);

  const formatDurCorta = (sec) => {
    if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '—';
    const s = Math.max(0, Math.round(Number(sec)));
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  };

  const formatDurTotal = (sec) => {
    if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '—';
    const s = Math.max(0, Number(sec));
    if (s < 3600) return `${Math.round(s / 60).toLocaleString('es-CL')} min`;
    return `${(s / 3600).toLocaleString('es-CL', { maximumFractionDigits: 1 })} hrs`;
  };

  useEffect(() => {
    let isMounted = true;
    const fetchExtras = async () => {
      setLoadingExtras(true);
      try {
        const params = new URLSearchParams();
        if (fechaInicio) params.append('inicio', fechaInicio);
        if (fechaFin) params.append('fin', fechaFin);
        if (empsSel && empsSel.length > 0) params.append('empresas', empsSel.join(','));
        if (ejesSel && ejesSel.length > 0) params.append('ejecutivos', ejesSel.join(','));
        if (contSel && contSel.length > 0) params.append('contactos', contSel.join(','));

        const nonCi = (contSel || []).filter(c => c !== 'CI');
        const kpiParams = new URLSearchParams(params);
        kpiParams.set('contactos', nonCi.length > 0 ? nonCi.join(',') : 'CD,CP');

        const [rankRes, cartRes, kpiRes] = await Promise.all([
          api.get(`/motivos/ranking?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/motivos/carteras?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/calidad/resumen-kpi?${kpiParams.toString()}`).catch(() => ({ data: null }))
        ]);

        if (isMounted) {
          setRankingData(rankRes.data || []);
          setCarterasData(cartRes.data || []);
          if (kpiRes.data) setResumenKpi(kpiRes.data);
        }
      } catch (err) {
        console.error('Error al cargar ranking y carteras de motivos:', err);
      } finally {
        if (isMounted) setLoadingExtras(false);
      }
    };
    fetchExtras();
    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const variablesMotivos = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    const byKey = new Map(data.filter(d => d.item !== 'FINAL' && MOTIVOS_META[d.item]).map(d => [d.item, d]));
    return MOT_ORDER.map(k => byKey.get(k)).filter(Boolean);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalFinal = datoFinal ? Number(datoFinal.promedio) : 0;

  const motivoDominante = useMemo(() => {
    if (!variablesMotivos.length) return null;
    return [...variablesMotivos].sort((a, b) => Number(b.promedio) - Number(a.promedio))[0];
  }, [variablesMotivos]);

  const tasasPorCluster = useMemo(() => {
    const mapa = {};
    variablesMotivos.forEach(v => { mapa[v.item] = Number(v.promedio || 0); });
    const out = {};
    MOT_CLUSTERS.forEach(c => {
      const sum = c.vars.reduce((acc, k) => acc + (mapa[k] || 0), 0);
      out[c.id] = Number(sum.toFixed(1));
    });
    return out;
  }, [variablesMotivos]);

  const variablesFiltradas = useMemo(() => {
    if (clusterFiltro === 'todas') return variablesMotivos;
    return variablesMotivos.filter(v => MOTIVOS_META[v.item]?.clusterId === clusterFiltro);
  }, [variablesMotivos, clusterFiltro]);

  const evolucionSpark = useMemo(() => {
    if (!Array.isArray(evolucion) || evolucion.length <= 75) return evolucion || [];
    const step = Math.ceil(evolucion.length / 75);
    const sampled = evolucion.filter((_, i) => i % step === 0);
    const last = evolucion[evolucion.length - 1];
    if (sampled[sampled.length - 1] !== last) sampled.push(last);
    return sampled;
  }, [evolucion]);

  const evolucionHero = useMemo(() => {
    const arr = Array.isArray(evolucion) ? evolucion : [];
    const series = arr.length <= 160
      ? arr
      : (() => {
          const step = Math.ceil(arr.length / 160);
          const s = arr.filter((_, i) => i % step === 0);
          const last = arr[arr.length - 1];
          if (s[s.length - 1] !== last) s.push(last);
          return s;
        })();

    const vals = arr.map(d => Number(d.FINAL)).filter(v => !Number.isNaN(v));
    if (!vals.length) {
      return { series: [], yMin: 0, yMax: 20, off12: 0.4, off5: 0.75, altas: 0, medias: 0, bajas: 0, minVal: 0, maxVal: 0 };
    }
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const yMin = Math.max(0, Math.floor(minVal - 1));
    const yMax = Math.max(15, Math.ceil(maxVal + 2));
    const span = Math.max(1, yMax - yMin);
    const clamp01 = v => Math.max(0, Math.min(1, v));

    return {
      series,
      yMin,
      yMax,
      off12: clamp01((yMax - 12) / span),
      off5: clamp01((yMax - 5) / span),
      altas: vals.filter(v => v >= 12).length,
      medias: vals.filter(v => v >= 5 && v < 12).length,
      bajas: vals.filter(v => v < 5).length,
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1))
    };
  }, [evolucion]);

  const rankingColumns = useMemo(() => {
    if (rankingViewMode === 'clusters') {
      const clusters = rankingCluster === 'todas'
        ? MOT_CLUSTERS
        : MOT_CLUSTERS.filter(c => c.id === rankingCluster);
      return clusters.map(c => ({
        key: `CLU_${c.id}`,
        label: c.short,
        fullLabel: c.label,
        clusterShort: `${c.vars.length} mot.`,
        textCls: c.textCls,
        getVal: (exec) => calcExecCluster(exec, c.vars)
      }));
    }

    const activeClusters = rankingCluster === 'todas'
      ? MOT_CLUSTERS
      : MOT_CLUSTERS.filter(c => c.id === rankingCluster);
    return activeClusters.flatMap(c =>
      c.vars.map(k => ({
        key: k,
        label: MOTIVOS_META[k]?.shortName || k,
        fullLabel: MOTIVOS_META[k]?.name || k,
        clusterShort: c.short,
        textCls: c.textCls,
        getVal: (exec) => Number(exec[k] || 0)
      }))
    );
  }, [rankingViewMode, rankingCluster]);

  const toggleRankingSort = useCallback((key) => {
    setRankingSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }, []);

  const rankByExec = useMemo(() => {
    const sorted = [...rankingData].sort((a, b) => {
      const diff = Number(b.FINAL || 0) - Number(a.FINAL || 0);
      if (diff !== 0) return diff;
      return Number(b.total_gestiones || 0) - Number(a.total_gestiones || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre_ejecutivo, i + 1));
    return map;
  }, [rankingData]);

  const rankingFiltrado = useMemo(() => {
    let result = [...rankingData];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => (r.nombre_ejecutivo || '').toLowerCase().includes(q));
    }
    if (filtroCaptura === 'alta') {
      result = result.filter(r => (r.FINAL || 0) >= 12);
    } else if (filtroCaptura === 'media') {
      result = result.filter(r => (r.FINAL || 0) >= 5 && (r.FINAL || 0) < 12);
    } else if (filtroCaptura === 'baja') {
      result = result.filter(r => (r.FINAL || 0) < 5);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    const clusterMatch = MOT_CLUSTERS.find(c => `CLU_${c.id}` === key);

    result.sort((a, b) => {
      const rawA = clusterMatch ? calcExecCluster(a, clusterMatch.vars) : a[key];
      const rawB = clusterMatch ? calcExecCluster(b, clusterMatch.vars) : b[key];
      return (Number(rawA || 0) - Number(rawB || 0)) * factor;
    });
    return result;
  }, [rankingData, searchEjecutivo, filtroCaptura, rankingSort]);

  const {
    comparePreset,
    setComparePreset,
    showTeamAvgLine,
    setShowTeamAvgLine,
    compareChartType,
    setCompareChartType,
    comparedExecs,
    compareColorMap,
    toggleCompareExec
  } = useEjecutivosCompare({
    rankingFiltrado,
    getScore: useCallback((exec) => Number(exec?.FINAL || 0), [])
  });

  const {
    comparePreset: carterasComparePreset,
    setComparePreset: setCarterasComparePreset,
    showTeamAvgLine: carterasShowTeamAvgLine,
    setShowTeamAvgLine: setCarterasShowTeamAvgLine,
    compareChartType: carterasCompareChartType,
    setCompareChartType: setCarterasCompareChartType,
    comparedExecs: comparedCarteras,
    compareColorMap: carterasCompareColorMap,
    toggleCompareExec: toggleCompareCartera
  } = useEjecutivosCompare({
    rankingFiltrado: carterasData,
    entityKey: 'empresa',
    getScore: useCallback((c) => Number(c?.FINAL || 0), [])
  });

  const exportarCSV = useCallback(() => {
    if (!rankingData.length) return;
    const headers = ['Ranking', 'Ejecutivo', 'Gestiones', 'Incidencia Objeciones %', ...MOT_ORDER];
    const rows = rankingData.map((e, idx) => [
      idx + 1,
      `"${e.nombre_ejecutivo}"`,
      e.total_gestiones,
      `${e.FINAL}%`,
      ...MOT_ORDER.map(k => `${Number(e[k] || 0).toFixed(1)}%`)
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Motivos_No_Pago_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingData]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'motivos') {
        setTab('motivos');
        await new Promise((r) => setTimeout(r, 350));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const clusterTxt = clusterFiltro === 'todas' ? 'Todos (4 Clusters)' : MOT_CLUSTERS.find(c => c.id === clusterFiltro)?.label || clusterFiltro;
      const muestraTxt = resumenKpi?.total_casos
        ? `${Number(resumenKpi.total_casos).toLocaleString('es-CL')} casos${resumenKpi.duracion_total_seg ? ` · ${formatDurTotal(resumenKpi.duracion_total_seg)}` : ''}`
        : `${rankingData.length} ejecutivos en ranking`;
      const nonCiSel = (contSel || []).filter(c => c !== 'CI');
      const contactoPdfTxt = nonCiSel.length > 0 ? `${nonCiSel.join(', ')} (CI excluido)` : 'CD y CP (Excluye CI)';
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contactoPdfTxt],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Cobertura Objeciones', `11 causales · Vista: ${clusterTxt}`],
        ['Incidencia Global Motivos', `${totalFinal}%${motivoDominante ? ` · Top: ${MOTIVOS_META[motivoDominante.item]?.shortName}` : ''}`]
      ];
      await exportMotivosPdf({
        refs: { kpisRef, matrizRef, cardsRef, evolucionRef },
        meta,
        rankingRows: rankingFiltrado,
        rankingColumns,
        rankByExec
      });
    } catch (err) {
      console.error('Error generando informe PDF de Motivos:', err);
      alert('No se pudo generar el informe PDF de Motivos.');
    } finally {
      if (prevTab !== 'motivos') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, clusterFiltro, resumenKpi, rankingData.length, fechaInicio, fechaFin, empsSel, contSel, ejesSel, totalFinal, motivoDominante, rankingFiltrado, rankingColumns, rankByExec]);

  const copiarPautaObjeciones = useCallback((exec) => {
    if (!exec) return;
    const topMotivos = MOT_ORDER
      .map(k => ({ key: k, name: MOTIVOS_META[k].name, val: Number(exec[k] || 0) }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 4);

    const texto = `PAUTA DE MANEJO DE OBJECIONES - TOK3M
EJECUTIVO: ${exec.nombre_ejecutivo}
TASA DE DETECCIÓN DE MOTIVOS: ${exec.FINAL}% | GESTIONES: ${Number(exec.total_gestiones || 0).toLocaleString()}

💰 PRINCIPALES OBJECIONES DETECTADAS EN SU CARTERA:
${topMotivos.map(m => `  • ${m.name}: ${m.val}%`).join('\n')}

💡 RECOMENDACIÓN DE NEGOCIACIÓN Y REBATE:
  1. Indagar causal real ante evasivas iniciales antes de proponer cuotas.
  2. Para objeción "${topMotivos[0]?.name || 'Económica'}", ofrecer abono mínimo de compromiso o reprogramación escalonada.
  3. Registrar fielmente el motivo en CRM para segmentación de futuras campañas.
`;

    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  if (!data || data.length === 0 || (data.length === 1 && data[0].promedio === 0)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border border-dashed border-white/15 rounded-3xl bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-3xl mb-4 text-amber-400">
          <AppleEmoji emoji="💰" className="w-9 h-9" />
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">No hay datos de motivos disponibles</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">Verifica que el rango de fechas y filtros seleccionados contengan gestiones analizadas.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(245,158,11,0.2)]">
            <AppleEmoji emoji="💰" className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-400">Objection Intelligence &amp; Recovery</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500/10 text-amber-400 border border-amber-500/30">
                11 CAUSALES DE NO PAGO
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Motivos de No Pago &amp; Objeciones
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('motivos')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'motivos'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-lg shadow-amber-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="📋" className="w-3.5 h-3.5" />
              <span>Motivos &amp; Clusters</span>
            </button>
            <button
              onClick={() => setTab('ranking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'ranking'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🏆" className="w-3.5 h-3.5" />
              <span>Ranking Ejecutivos</span>
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" />
              <span>Carteras</span>
            </button>
          </div>

          <button
            onClick={() => setEvidenciaModal({
              open: true,
              tipo: 'FINAL',
              title: 'Evidencia de Casos con Motivo de No Pago',
              subtitle: 'Llamadas reales (CD/CP) donde se detectó al menos un motivo de no pago'
            })}
            title="Ver casos reales y transcripciones de motivos de no pago"
            className="flex items-center gap-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 hover:text-white border border-amber-500/40 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
            <span>Ver Evidencia</span>
          </button>
          <button
            onClick={exportarCSV}
            title="Descargar reporte de motivos en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-amber-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
            className="flex items-center gap-2 bg-gradient-to-r from-amber-500/15 to-orange-500/15 text-amber-200 hover:text-white border border-amber-400/40 hover:border-amber-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-amber-500/10"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* AVISO METODOLÓGICO EXPLÍCITO: EXCLUSIÓN DE CI */}
      <div className="bg-amber-500/[0.08] border border-amber-400/30 rounded-2xl px-4 py-3 flex items-start gap-3">
        <span className="inline-flex items-center justify-center shrink-0 mt-0.5">
          <AppleEmoji emoji="ℹ️" className="w-4 h-4" />
        </span>
        <p className="text-[11px] text-amber-100/90 leading-relaxed">
          <b className="text-amber-300 uppercase tracking-wider">Alcance del cálculo (Excluye CI):</b>{' '}
          Este módulo excluye los <b>Contactos Indirectos (CI)</b> porque corresponden a terceros, recados o llamadas sin el titular donde no existe negociación ni objeción de pago del deudor; incluirlos en el denominador diluiría artificialmente la tasa real de motivos. La medición evalúa exclusivamente <b>Contactos Directos (CD)</b> y <b>Titulares (CP)</b>.
        </p>
      </div>

      {/* 4 MACRO KPI CARDS NO REDUNDANTES */}
      {(() => {
        const totalCasos = Number(resumenKpi?.total_casos || 0);
        const cp = Number(resumenKpi?.casos_cp || 0);
        const cd = Number(resumenKpi?.casos_cd || 0);
        const pctOf = (n) => (totalCasos > 0 ? Math.round((n * 100) / totalCasos) : 0);
        const diasCount = Number(resumenKpi?.dias_count || 0);
        const promDiario = diasCount > 0 ? Math.round(totalCasos / diasCount) : 0;
        const conAudioTotal = Number(resumenKpi?.con_audio_total || 0);
        const cortesAbruptos = Number(resumenKpi?.cortes_abruptos || 0);
        const cortesPct = conAudioTotal > 0 ? ((cortesAbruptos * 100) / conAudioTotal).toFixed(1) : null;
        const casosConObjecion = totalCasos > 0 ? Math.round((totalCasos * totalFinal) / 100) : 0;

        return (
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: TASA GLOBAL DE OBJECIONES */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-amber-500/40 transition-all">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition-all pointer-events-none" />
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Incidencia Objeciones</span>
                <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  11 Causales
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-4xl sm:text-5xl font-black text-white font-mono leading-none">{totalFinal}%</span>
                <span className="text-[10px] text-amber-300 font-bold truncate">
                  {motivoDominante ? `Top: ${MOTIVOS_META[motivoDominante.item]?.shortName}` : ''}
                </span>
              </div>
              <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-2">
                <div
                  className="h-full rounded-full transition-all duration-1000 bg-gradient-to-r from-amber-500 to-orange-400"
                  style={{ width: `${Math.min(totalFinal * 3, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>Casos con motivo:</span>
                <span className="text-amber-300 font-bold font-mono">~{casosConObjecion.toLocaleString('es-CL')}</span>
              </div>
            </div>

            {/* KPI 2: CASOS EVALUADOS */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Casos Evaluados</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="📞" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-2 mb-2.5">
                <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                  {resumenKpi ? totalCasos.toLocaleString('es-CL') : '—'}
                </span>
                <span className="text-[10px] text-gray-400 font-bold uppercase">registros</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 font-mono">
                  CP {pctOf(cp)}% · {cp.toLocaleString('es-CL')}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/25 font-mono">
                  CD {pctOf(cd)}% · {cd.toLocaleString('es-CL')}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25 font-mono">
                  Sin CI
                </span>
              </div>
            </div>

            {/* KPI 3: DURACIÓN DE AUDIO & RITMO */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-indigo-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Duración de Audio</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="⏱️" className="w-4 h-4" /></span>
              </div>
              {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined ? (
                <>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <div>
                      <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                        {formatDurCorta(resumenKpi.duracion_promedio_seg)}
                      </span>
                      <span className="text-[10px] text-gray-400 font-bold ml-1.5">prom.</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 text-[11px] font-black font-mono">
                      {formatDurTotal(resumenKpi.duracion_total_seg)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                    <span>Ritmo: <b className="text-gray-200 font-mono">{resumenKpi.ppm_promedio || 0}</b> PPM</span>
                    {resumenKpi.palabras_promedio ? (
                      <span><b className="text-gray-200 font-mono">{resumenKpi.palabras_promedio}</b> pal/llamada</span>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                      {resumenKpi?.ppm_promedio || 0}
                    </span>
                    <span className="text-xs text-gray-400 font-bold">PPM prom.</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Velocidad promedio de locución en muestra
                  </div>
                </>
              )}
            </div>

            {/* KPI 4: ALCANCE Y COBERTURA */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-purple-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">Alcance &amp; Cobertura</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="👥" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-3 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                    {resumenKpi ? resumenKpi.ejecutivos_count : rankingData.length}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">ejec.</span>
                </div>
                <span className="text-gray-600 font-bold">/</span>
                <div>
                  <span className="text-2xl sm:text-3xl font-black text-purple-300 font-mono leading-none">
                    {resumenKpi ? resumenKpi.carteras_count : carterasData.length}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">carteras</span>
                </div>
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>{diasCount} día(s) · ~{promDiario.toLocaleString('es-CL')}/día</span>
                {cortesPct !== null && (
                  <span className="text-amber-300 font-bold">
                    Cortes: {cortesPct}%
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: MOTIVOS & CLUSTERS */}
      {/* ========================================================================= */}
      {tab === 'motivos' && (
        <div className="space-y-6">
          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
                      Matriz Comparativa de Objeciones
                    </h3>
                    {clusterFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setClusterFiltro('todas')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-400/40 hover:bg-amber-500/25 cursor-pointer transition-all"
                      >
                        Ver todos (11) ✕
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium mt-0.5">Frecuencia porcentual por causal de no pago frente a umbrales de relevancia</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-gray-400"><span className="w-2.5 h-0.5 bg-gray-400"></span> Marginal &lt;1%</span>
                  <span className="flex items-center gap-1.5 text-cyan-400"><span className="w-2.5 h-0.5 bg-cyan-400"></span> Relevante 1–2.9%</span>
                  <span className="flex items-center gap-1.5 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400"></span> Dominante &ge;3%</span>
                </div>
              </div>

              <div className="h-[290px] md:h-[330px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={variablesFiltradas}
                    margin={{ top: 24, bottom: 44, left: -16, right: 16 }}
                    barCategoryGap="18%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                    <XAxis
                      dataKey="item"
                      stroke="#9CA3AF"
                      interval={0}
                      angle={-28}
                      textAnchor="end"
                      fontSize={10}
                      fontWeight="800"
                      height={58}
                      tickFormatter={val => MOTIVOS_META[val]?.shortName || val}
                    />
                    <YAxis
                      domain={[0, (dataMax) => Math.max(6, Math.ceil(dataMax + 1))]}
                      stroke="#64748b"
                      tickFormatter={(v) => `${v}%`}
                      fontSize={11}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <ReferenceLine
                      y={1}
                      ifOverflow="extendDomain"
                      stroke="#22d3ee"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{ value: '1% Relevante', fill: '#22d3ee', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <ReferenceLine
                      y={3}
                      ifOverflow="extendDomain"
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{ value: '3% Dominante', fill: '#f59e0b', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <Bar dataKey="promedio" radius={[6, 6, 0, 0]} maxBarSize={40} isAnimationActive={false}>
                      <LabelList
                        dataKey="promedio"
                        position="top"
                        formatter={(v) => `${Number(v).toFixed(1)}%`}
                        style={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 900, fontFamily: 'monospace' }}
                      />
                      {variablesFiltradas.map((entry) => {
                        const meta = MOTIVOS_META[entry.item] || {};
                        return <Cell key={entry.item} fill={meta.color || '#f59e0b'} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 pt-3 border-t border-white/10 flex flex-wrap justify-between items-center gap-2 text-[11px] text-gray-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5 text-amber-400 font-bold"><span className="w-2 h-2 rounded-full bg-amber-400"></span> Económico</span>
                  <span className="flex items-center gap-1.5 text-rose-400 font-bold"><span className="w-2 h-2 rounded-full bg-red-500"></span> Salud / Fuerza Mayor</span>
                  <span className="flex items-center gap-1.5 text-sky-400 font-bold"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Conducta</span>
                  <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Titularidad</span>
                </div>
                <span className="text-[10px] text-gray-500">Suma total de motivos puede superar la tasa única si coexisten dos causales</span>
              </div>
            </div>

            {/* RADIALES POR CLUSTER */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <AppleEmoji emoji="🎯" className="w-4 h-4" /> Incidencia Radial por Cluster
                  </h3>
                  {clusterFiltro !== 'todas' ? (
                    <button
                      type="button"
                      onClick={() => setClusterFiltro('todas')}
                      className="text-[10px] font-black uppercase text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      Todos ✕
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-gray-400">Todos</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mb-3">
                  Clic para filtrar cluster · clic de nuevo para ver todos
                </p>
              </div>

              <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                {MOT_CLUSTERS.map(c => (
                  <MotivoRadialGauge
                    key={c.id}
                    label={c.label}
                    sublabel={c.sublabel}
                    value={tasasPorCluster[c.id]}
                    color={c.color}
                    active={clusterFiltro === c.id}
                    onClick={() => setClusterFiltro(clusterFiltro === c.id ? 'todas' : c.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* GRID DE LAS 10 TARJETAS INDIVIDUALES */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="📊" className="w-4 h-4" /> Desglose Individual y Curva Diaria ({variablesFiltradas.length} Causales)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Color suave por relevancia: Ámbar Dominante (&ge;3%) · Cian Relevante (1–2.9%) · Sutil Marginal (&lt;1%)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = MOTIVOS_META[variable.item] || { name: variable.item, cluster: 'Motivos', icon: '💰', color: '#f59e0b' };
                const score = Number(variable.promedio || 0);
                const isDominant = score >= 3.0;
                const isRelevant = score >= 1.0 && score < 3.0;

                const statusCardStyle = isDominant
                  ? 'bg-gradient-to-br from-amber-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-amber-500/35 hover:border-amber-400/60 shadow-[0_12px_30px_rgba(245,158,11,0.10)]'
                  : isRelevant
                  ? 'bg-gradient-to-br from-cyan-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-cyan-500/30 hover:border-cyan-400/55 shadow-[0_12px_30px_rgba(6,182,212,0.08)]'
                  : 'bg-gradient-to-br from-slate-500/[0.06] via-[#141d2f]/90 to-[#0d1527]/95 border-white/10 hover:border-white/25';

                const clusterTextClass = isDominant ? 'text-amber-300/90' : isRelevant ? 'text-cyan-300/85' : 'text-gray-400';

                return (
                  <div
                    key={variable.item}
                    className={`backdrop-blur-md p-5 rounded-3xl border transition-all duration-300 group flex flex-col justify-between ${statusCardStyle}`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <span className={`text-[10px] font-black uppercase tracking-wider leading-snug whitespace-normal break-words ${clusterTextClass}`}>
                          {meta.cluster}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${
                          isDominant ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                          isRelevant ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' :
                          'bg-white/5 text-gray-400 border border-white/10'
                        }`}>
                          {isDominant ? 'Dominante' : isRelevant ? 'Relevante' : 'Marginal'}
                        </span>
                      </div>

                      <div className="flex items-start gap-2.5 mb-2">
                        <span
                          className="inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 mt-0.5"
                          style={{ backgroundColor: `${meta.color}18`, borderColor: `${meta.color}40` }}
                        >
                          <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
                        </span>
                        <h5 className="text-sm font-black text-white tracking-tight leading-snug whitespace-normal break-words">
                          {meta.name}
                        </h5>
                      </div>

                      <p className="text-[11px] text-gray-300/80 leading-relaxed mb-3 whitespace-normal break-words">
                        {meta.desc}
                      </p>

                      <div className="mb-2">
                        <div className="flex justify-between items-baseline mb-1.5">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Incidencia</span>
                          <span className="text-3xl font-black font-mono leading-none tracking-tight" style={{ color: meta.color }}>
                            {score.toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full bg-[#0B0F19]/80 h-2 rounded-full overflow-hidden border border-white/5">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(score * 10, 100)}%`,
                              backgroundColor: meta.color
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-white/10">
                      <div className="flex justify-between items-center mb-1 px-0.5">
                        <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                          <AppleEmoji emoji="📈" className="w-4 h-4" /> Curva Diaria
                        </span>
                        <span className="text-[9px] font-mono text-gray-500 font-bold">
                          {evolucion.length} días
                        </span>
                      </div>

                      <div className="h-[75px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={evolucionSpark} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                            <defs>
                              <linearGradient id={`spark-mot-${variable.item.replace(/\s+/g, '_')}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={meta.color} stopOpacity={0.45} />
                                <stop offset="95%" stopColor={meta.color} stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <Tooltip content={<SparklineTooltip itemColor={meta.color} itemName={meta.name} />} />
                            <Area
                              type="monotone"
                              dataKey={variable.item}
                              stroke={meta.color}
                              fill={`url(#spark-mot-${variable.item.replace(/\s+/g, '_')})`}
                              strokeWidth={2}
                              dot={false}
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVarDetalleModal({
                            open: true,
                            variable: variable.item,
                            title: meta.name,
                            subtitle: meta.desc,
                            color: meta.color || '#f59e0b'
                          })}
                          className="w-full py-2 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 hover:border-cyan-400/60 text-[10px] font-black uppercase tracking-wider text-cyan-200 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
                          <span>Inspeccionar a Fondo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEvidenciaModal({
                            open: true,
                            tipo: variable.item,
                            title: `Evidencia: ${meta.name}`,
                            subtitle: meta.desc
                          })}
                          className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/25 text-[10px] font-black uppercase tracking-wider text-gray-200 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
                          <span>Ver Casos Reales</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BANNER FOOTER: EVOLUCIÓN HISTÓRICA GENERAL */}
          <div ref={evolucionRef} className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-amber-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
                  Evolución Histórica Incidencia de Motivos
                </h4>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  Escala real ({evolucionHero.minVal}% – {evolucionHero.maxVal}%) con sombreado ámbar en jornadas de alta objeción (&ge;12%)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-white/5 text-gray-300 border border-white/15">
                  Baja &lt;5%: {evolucionHero.bajas}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Media 5–11.9%: {evolucionHero.medias}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/35">
                  Alta &ge;12%: {evolucionHero.altas}d
                </span>
                <div className="text-2xl md:text-3xl font-black text-white bg-[#0B0F19] px-4 py-1.5 rounded-xl border border-white/10 font-mono ml-1">
                  {totalFinal}%
                </div>
              </div>
            </div>

            <div className="h-[220px] md:h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucionHero.series} margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="gradMotStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off12 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off12 * 100}%`} stopColor="#06b6d4" />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#06b6d4" />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#94a3b8" />
                      <stop offset="100%" stopColor="#94a3b8" />
                    </linearGradient>
                    <linearGradient id="gradMotFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset={`${evolucionHero.off12 * 100}%`} stopColor="#f59e0b" stopOpacity={0.2} />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#06b6d4" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  {evolucionHero.yMax > 12 && (
                    <ReferenceArea y1={12} y2={evolucionHero.yMax} fill="#f59e0b" fillOpacity={0.09} ifOverflow="extendDomain" />
                  )}
                  <XAxis
                    dataKey="fecha"
                    stroke="#9CA3AF"
                    fontSize={10}
                    minTickGap={28}
                    tickFormatter={val => {
                      const s = String(val);
                      return s.length === 8 ? `${s.slice(6, 8)}/${s.slice(4, 6)}` : s.slice(-4);
                    }}
                  />
                  <YAxis
                    domain={[evolucionHero.yMin, evolucionHero.yMax]}
                    stroke="#64748b"
                    tickFormatter={v => `${v}%`}
                    fontSize={11}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<EvolucionTooltip />} />
                  <ReferenceLine
                    y={5}
                    ifOverflow="extendDomain"
                    stroke="#06b6d4"
                    strokeDasharray="4 4"
                    label={{ value: '5% Media', fill: '#06b6d4', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <ReferenceLine
                    y={12}
                    ifOverflow="extendDomain"
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: '12% Alta', fill: '#f59e0b', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="FINAL"
                    stroke="url(#gradMotStroke)"
                    fill="url(#gradMotFill)"
                    strokeWidth={3}
                    dot={evolucionHero.series.length <= 45 ? { r: 2.5, fill: '#f8fafc', strokeWidth: 1.5, stroke: '#0B0F19' } : false}
                    activeDot={{ r: 5, fill: '#f8fafc', stroke: '#f59e0b', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING DE CAPTURA POR EJECUTIVO */}
      {/* ========================================================================= */}
      {tab === 'ranking' && (
        <div className="space-y-6">
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-4 md:p-5 rounded-2xl border border-white/10 space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
              <div className="relative flex-1 max-w-md">
                <span className="inline-flex items-center justify-center absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500">
                  <AppleEmoji emoji="🔍" className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Buscar ejecutivo por nombre..."
                  value={searchEjecutivo}
                  onChange={e => setSearchEjecutivo(e.target.value)}
                  className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-amber-400 focus:outline-none transition-all placeholder-gray-500"
                />
                {searchEjecutivo && (
                  <button
                    onClick={() => setSearchEjecutivo('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setFiltroCaptura('todos')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroCaptura === 'todos' ? 'bg-white text-black border-white' : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos ({rankingData.length})
                </button>
                <button
                  onClick={() => setFiltroCaptura('alta')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroCaptura === 'alta' ? 'bg-amber-500 text-white border-amber-400' : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                  }`}
                >
                  Alta (&ge;12%)
                </button>
                <button
                  onClick={() => setFiltroCaptura('media')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroCaptura === 'media' ? 'bg-cyan-500 text-white border-cyan-400' : 'bg-[#0B0F19] text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/10'
                  }`}
                >
                  Media (5–11.9%)
                </button>
                <button
                  onClick={() => setFiltroCaptura('baja')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroCaptura === 'baja' ? 'bg-gray-600 text-white border-gray-400' : 'bg-[#0B0F19] text-gray-400 border-white/15 hover:text-white'
                  }`}
                >
                  Baja (&lt;5%)
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 pt-3 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Detalle:</span>
                <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('variables')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'variables'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    11 Motivos
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('clusters')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'clusters'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Acortar a Clusters (4)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Cluster:</span>
                <button
                  type="button"
                  onClick={() => setRankingCluster('todas')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-all ${
                    rankingCluster === 'todas'
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos
                </button>
                {MOT_CLUSTERS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setRankingCluster(rankingCluster === c.id ? 'todas' : c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-all ${
                      rankingCluster === c.id
                        ? 'bg-white/15 text-white border-white/40'
                        : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {c.short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Ejecutivos por ${rankingViewMode === 'clusters' ? 'Cluster' : 'Motivo'}`}
            subtitleNoun={rankingViewMode === 'clusters' ? 'clusters de no pago' : 'motivos de no pago'}
            rankingFiltrado={rankingFiltrado}
            rankingColumns={rankingColumns}
            comparedExecs={comparedExecs}
            comparePreset={comparePreset}
            setComparePreset={setComparePreset}
            showTeamAvgLine={showTeamAvgLine}
            setShowTeamAvgLine={setShowTeamAvgLine}
            compareChartType={compareChartType}
            setCompareChartType={setCompareChartType}
            toggleCompareExec={toggleCompareExec}
            topPresetLabel="Mayor Captura (5)"
            bottomPresetLabel="Menor Captura (5)"
            formatScore={(exec) => `${Number(exec?.FINAL || 0).toFixed(1)}%`}
            decimals={1}
          />

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[56px]" />
                  <col className="w-[210px]" />
                  <col className="w-[74px]" />
                  <col className="w-[82px]" />
                  {rankingColumns.map(col => (
                    <col key={`col-${col.key}`} />
                  ))}
                  <col className="w-[138px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th
                      onClick={() => toggleRankingSort('FINAL')}
                      className="py-3.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 cursor-pointer hover:text-white select-none"
                    >
                      Rank
                    </th>
                    <th className="py-3.5 px-3 sticky left-[56px] z-20 bg-[#0B0F19] border-r border-white/10">
                      Ejecutivo
                    </th>
                    <th
                      onClick={() => toggleRankingSort('total_gestiones')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Gest. {rankingSort.key === 'total_gestiones' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('FINAL')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Motivos % {rankingSort.key === 'FINAL' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    {rankingColumns.map(col => (
                      <th
                        key={col.key}
                        onClick={() => toggleRankingSort(col.key)}
                        title={`${col.fullLabel} (${col.clusterShort}) — clic para ordenar`}
                        className="py-2.5 px-1.5 text-center cursor-pointer hover:bg-white/5 select-none border-l border-white/[0.05]"
                      >
                        <div className={`text-[8px] font-black tracking-widest truncate ${col.textCls}`}>
                          {col.clusterShort}
                        </div>
                        <div className="text-[10px] font-black text-gray-200 mt-0.5 flex items-center justify-center gap-0.5 truncate">
                          <span className="truncate">{col.label}</span>
                          {rankingSort.key === col.key && (
                            <span className="text-amber-400 text-[9px] shrink-0">{rankingSort.dir === 'desc' ? '▼' : '▲'}</span>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="py-3.5 px-2 text-center whitespace-nowrap border-l border-white/10">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan={5 + rankingColumns.length} className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking de motivos...' : 'No se encontraron ejecutivos con el filtro aplicado.'}
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const tasa = Number(exec.FINAL || 0);
                      const trueRank = rankByExec.get(exec.nombre_ejecutivo) || 0;

                      return (
                        <tr key={exec.nombre_ejecutivo} className="hover:bg-white/[0.04] transition-colors group">
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            <span className="text-gray-300 font-mono text-xs">{trueRank}°</span>
                          </td>

                          <td className="py-3 px-3 font-bold text-white group-hover:text-amber-400 transition-colors sticky left-[56px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.nombre_ejecutivo}
                          </td>

                          <td className="py-3 px-2 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-2 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono ${
                              tasa >= 12 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35' :
                              tasa >= 5 ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35' :
                              'bg-white/5 text-gray-300 border border-white/15'
                            }`}>
                              {tasa.toFixed(1)}%
                            </span>
                          </td>

                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            const cellCls = val >= 3
                              ? 'text-amber-300 bg-amber-500/[0.07]'
                              : val >= 1
                              ? 'text-cyan-300 bg-cyan-500/[0.05]'
                              : 'text-gray-400 bg-transparent';
                            return (
                              <td
                                key={col.key}
                                title={`${exec.nombre_ejecutivo} · ${col.fullLabel}: ${val.toFixed(1)}%`}
                                className={`py-3 px-1.5 text-center font-mono text-[11px] font-bold border-l border-white/[0.04] whitespace-nowrap ${cellCls}`}
                              >
                                {val.toFixed(1)}%
                              </td>
                            );
                          })}

                          <td className="py-3 px-2 text-center border-l border-white/10 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleCompareExec(exec.nombre_ejecutivo)}
                                title={compareColorMap.has(exec.nombre_ejecutivo) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                                className={`px-2 py-1.5 rounded-xl border transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer ${
                                  compareColorMap.has(exec.nombre_ejecutivo)
                                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                                    : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                                }`}
                              >
                                {compareColorMap.has(exec.nombre_ejecutivo) ? '✓' : '+ Comp'}
                              </button>
                              <button
                                onClick={() => setSelectedExecutive(exec)}
                                className="px-2 py-1.5 rounded-xl bg-[#0B0F19] text-amber-400 hover:text-white hover:bg-amber-600 border border-amber-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <AppleEmoji emoji="💰" className="w-3.5 h-3.5" />
                                <span>Ficha</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: CARTERAS & MANDANTES */}
      {/* ========================================================================= */}
      {tab === 'carteras' && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Objeciones por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Distribución de causales de no pago según cliente contratante</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('variables')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'variables'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  11 Motivos
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('clusters')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'clusters'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Clusters (4)
                </button>
              </div>
              <span className="text-xs font-black text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-xl">
                {carterasData.length} Carteras Auditadas
              </span>
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Carteras por ${rankingViewMode === 'clusters' ? 'Cluster' : 'Motivo'}`}
            subtitleNoun={rankingViewMode === 'clusters' ? 'clusters de no pago' : 'motivos de no pago'}
            entityKey="empresa"
            entityPlural="carteras"
            autoPresetLabel="Primeras"
            hintLocationText="en cada tarjeta"
            rankingFiltrado={carterasData}
            rankingColumns={rankingColumns}
            comparedExecs={comparedCarteras}
            comparePreset={carterasComparePreset}
            setComparePreset={setCarterasComparePreset}
            showTeamAvgLine={carterasShowTeamAvgLine}
            setShowTeamAvgLine={setCarterasShowTeamAvgLine}
            compareChartType={carterasCompareChartType}
            setCompareChartType={setCarterasCompareChartType}
            toggleCompareExec={toggleCompareCartera}
            topPresetLabel="Mayor Captura (5)"
            bottomPresetLabel="Menor Captura (5)"
            formatScore={(c) => `${Number(c?.FINAL || 0).toFixed(1)}%`}
            decimals={1}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasData.map((cartera) => {
              const score = Number(cartera.FINAL || 0);
              const gestiones = Number(cartera.total_gestiones || 0);

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-amber-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🏢" className="w-6 h-6" /></span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-amber-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString('es-CL')} gestiones evaluadas
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleCompareCartera(cartera.empresa)}
                          title={carterasCompareColorMap.has(cartera.empresa) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            carterasCompareColorMap.has(cartera.empresa)
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                              : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                          }`}
                        >
                          {carterasCompareColorMap.has(cartera.empresa) ? '✓' : '+ Comp'}
                        </button>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          score >= 12 ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30' :
                          score >= 5 ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30' :
                          'bg-white/5 text-gray-300 border border-white/15'
                        }`}>
                          {score >= 12 ? 'Alta Captura' : score >= 5 ? 'Media' : 'Baja'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Incidencia Objeciones</span>
                      <span className="text-2xl font-black text-white font-mono">{score.toFixed(1)}%</span>
                    </div>

                    <div className="space-y-2 mb-4">
                      {[
                        { label: '💼 Cesantía', val: Number(cartera.CESANTE || 0), bar: 'bg-amber-400', text: 'text-amber-300' },
                        { label: '🏥 Enfermedad', val: Number(cartera.ENFERMEDAD || 0), bar: 'bg-rose-400', text: 'text-rose-300' },
                        { label: '🗓️ Olvido', val: Number(cartera.OLVIDO || 0), bar: 'bg-sky-400', text: 'text-sky-300' }
                      ].map(b => (
                        <div key={b.label}>
                          <div className="flex justify-between text-[10px] font-bold mb-1">
                            <span className={b.text}>{b.label}</span>
                            <span className="text-white font-mono">{b.val.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                            <div className={`h-full ${b.bar}`} style={{ width: `${Math.min(b.val * 10, 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-500 flex justify-between">
                    <span>Sobreendeudado: <b className="text-gray-300">{Number(cartera.SOBREENDEUDADO || 0).toFixed(1)}%</b></span>
                    <span>No Quiere: <b className="text-gray-300">{Number(cartera['NO QUIERE'] || 0).toFixed(1)}%</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE OBJECIONES (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-amber-500/40 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-3xl shrink-0">
                <AppleEmoji emoji="💰" className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  Ficha 360° de Objeciones de Pago
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones Auditadas: <b className="text-white font-mono">{Number(selectedExecutive.total_gestiones || 0).toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Detección Objeciones: <b className="text-amber-400 font-mono text-sm">{Number(selectedExecutive.FINAL || 0).toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-6">
              {MOT_ORDER.map(k => {
                const m = MOTIVOS_META[k];
                return (
                  <div key={k} className="bg-[#0B0F19] p-3 rounded-xl border border-white/10 flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-gray-400 font-bold uppercase truncate pr-1">{m.shortName}</span>
                      <AppleEmoji emoji={m.icon} className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="text-base font-black font-mono text-white mt-1">{Number(selectedExecutive[k] || 0).toFixed(1)}%</span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Pauta de rebate y segmentación para coaching de negociación
              </span>
              <button
                onClick={() => copiarPautaObjeciones(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-amber-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta de Objeciones
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-amber-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta de objeciones copiada al portapapeles
        </div>,
        document.body
      )}

      <EvidenciaCasosModal
        isOpen={evidenciaModal.open}
        onClose={() => setEvidenciaModal(prev => ({ ...prev, open: false }))}
        endpoint="/motivos/evidencia"
        tipo={evidenciaModal.tipo}
        title={evidenciaModal.title}
        subtitle={evidenciaModal.subtitle}
        accentColor="#f59e0b"
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={evidenciaModal.emps || empsSel}
        ejesSel={evidenciaModal.ejes || ejesSel}
        contSel={contSel}
      />

      <VariableDetalleModal
        isOpen={varDetalleModal.open}
        onClose={() => setVarDetalleModal(prev => ({ ...prev, open: false }))}
        variable={varDetalleModal.variable}
        modulo="motivos"
        title={varDetalleModal.title}
        subtitle={varDetalleModal.subtitle}
        accentColor={varDetalleModal.color}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={empsSel}
        ejesSel={ejesSel}
        contSel={contSel}
        onOpenEvidencia={(ev) => setEvidenciaModal({
          open: true,
          tipo: ev.tipo,
          title: ev.title,
          subtitle: ev.subtitle,
          emps: ev.emps,
          ejes: ev.ejes,
        })}
      />
    </div>
  );
};

export default Motivos;
