import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EjecutivosComparativaChart, { useEjecutivosCompare } from '../components/EjecutivosComparativaChart';
import VariableDetalleModal from '../components/VariableDetalleModal';
import { exportEmocionPdf } from '../utils/emocionPdf';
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

const EMO_META = {
  COLABORACION: {
    name: 'Colaboración / Apertura',
    shortName: 'Colaborac.',
    cluster: 'Recepción Positiva',
    clusterShort: 'Recepción',
    clusterId: 'recepcion',
    polarity: 'POSITIVA',
    icon: '🤝',
    color: '#06b6d4',
    desc: 'Disposición operativa del cliente: pregunta cómo pagar, solicita link/datos de transferencia o propone solución.'
  },
  ALIVIO: {
    name: 'Alivio / Tranquilidad',
    shortName: 'Alivio',
    cluster: 'Recepción Positiva',
    clusterShort: 'Recepción',
    clusterId: 'recepcion',
    polarity: 'POSITIVA',
    icon: '😌',
    color: '#10b981',
    desc: 'Señales genuinas de tranquilidad o conformidad tras recibir alternativa o solución (sin cortesía rutinaria).'
  },
  EMPATIA_EJEC: {
    name: 'Empatía del Ejecutivo',
    shortName: 'Empatía Ej.',
    cluster: 'Empatía & Contención',
    clusterShort: 'Contención',
    clusterId: 'contencion',
    polarity: 'POSITIVA',
    icon: '💬',
    color: '#3b82f6',
    desc: 'Frases de contención activa del agente ("lo entiendo", "comprendo su situación", "busquemos alternativa").'
  },
  PREOCUPACION: {
    name: 'Preocupación Financiera',
    shortName: 'Preocupac.',
    cluster: 'Presión & Vulnerabilidad',
    clusterShort: 'Presión',
    clusterId: 'vulnerabilidad',
    polarity: 'TENSIÓN',
    icon: '😟',
    color: '#f59e0b',
    desc: 'Inquietud por falta de liquidez, apremio económico o dificultad declarada para cubrir la cuota.'
  },
  TRISTEZA: {
    name: 'Tristeza / Vulnerabilidad',
    shortName: 'Tristeza',
    cluster: 'Presión & Vulnerabilidad',
    clusterShort: 'Presión',
    clusterId: 'vulnerabilidad',
    polarity: 'TENSIÓN',
    icon: '😔',
    color: '#8b5cf6',
    desc: 'Congoja, desánimo o afectación personal por enfermedad, duelo o situación familiar compleja.'
  },
  MIEDO: {
    name: 'Miedo / Temor Legal',
    shortName: 'Miedo',
    cluster: 'Presión & Vulnerabilidad',
    clusterShort: 'Presión',
    clusterId: 'vulnerabilidad',
    polarity: 'TENSIÓN',
    icon: '😨',
    color: '#ec4899',
    desc: 'Temor explícito ante eventuales acciones judiciales, embargo, reporte DICOM o pérdida patrimonial.'
  },
  SATURACION: {
    name: 'Saturación / Insistencia',
    shortName: 'Saturación',
    cluster: 'Fricción & Evasión',
    clusterShort: 'Fricción',
    clusterId: 'friccion',
    polarity: 'CRÍTICA',
    icon: '🔁',
    color: '#f97316',
    desc: 'Desgaste por frecuencia de llamados ("me llaman todos los días", "ya expliqué", "otra vez"); alerta previa a reclamo.'
  },
  ENOJO: {
    name: 'Enojo / Fricción Directa',
    shortName: 'Enojo',
    cluster: 'Fricción & Evasión',
    clusterShort: 'Fricción',
    clusterId: 'friccion',
    polarity: 'CRÍTICA',
    icon: '😠',
    color: '#ef4444',
    desc: 'Irritación, frustración verbal, molestia explícita o exigencia de cese de llamados.'
  },
  EVASION: {
    name: 'Evasión / Apuro Verbal',
    shortName: 'Evasión',
    cluster: 'Fricción & Evasión',
    clusterShort: 'Fricción',
    clusterId: 'friccion',
    polarity: 'TENSIÓN',
    icon: '⏱️',
    color: '#64748b',
    desc: 'Cierre defensivo o prisa ("estoy trabajando", "ando manejando", "llámeme después", "dígame rápido").'
  }
};

const EMO_ORDER = [
  'COLABORACION', 'ALIVIO', 'EMPATIA_EJEC',
  'PREOCUPACION', 'SATURACION', 'EVASION',
  'ENOJO', 'TRISTEZA', 'MIEDO'
];

const POSTURAS_META = [
  { key: 'POSTURA_COLAB', label: 'Colaboradora', desc: 'Apertura, acuerdo o recepción positiva', color: '#10b981', badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  { key: 'POSTURA_NEUTRA', label: 'Neutra / Trámite', desc: 'Llamada transaccional plana sin fricción', color: '#38bdf8', badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  { key: 'POSTURA_EVASIVA', label: 'Evasiva / Breve', desc: 'Monosílabos, apuro verbal o corte rápido', color: '#94a3b8', badgeCls: 'bg-slate-500/20 text-slate-300 border-slate-400/35' },
  { key: 'POSTURA_TENSA', label: 'Tensa / Frustrada', desc: 'Enojo, saturación, preocupación o riesgo', color: '#f43f5e', badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/35' }
];

const EMO_CLUSTERS = [
  { id: 'recepcion', label: 'Recepción Positiva', short: 'Recepción', sublabel: 'Colaboración operativa y alivio real del titular', color: '#10b981', textCls: 'text-emerald-400', vars: ['COLABORACION', 'ALIVIO'], isPositive: true },
  { id: 'friccion', label: 'Fricción & Evasión', short: 'Fricción', sublabel: 'Saturación por llamados, enojo y apuro defensivo', color: '#ef4444', textCls: 'text-rose-400', vars: ['SATURACION', 'ENOJO', 'EVASION'], isPositive: false },
  { id: 'vulnerabilidad', label: 'Presión & Vulnerabilidad', short: 'Presión', sublabel: 'Preocupación económica, tristeza y temor legal', color: '#f59e0b', textCls: 'text-amber-400', vars: ['PREOCUPACION', 'TRISTEZA', 'MIEDO'], isPositive: false },
  { id: 'contencion', label: 'Empatía del Ejecutivo', short: 'Empatía', sublabel: 'Validación emocional y contención activa del agente', color: '#3b82f6', textCls: 'text-blue-400', vars: ['EMPATIA_EJEC'], isPositive: true }
];

const calcExecEmoCluster = (exec, vars) => {
  if (!exec || !vars.length) return 0;
  const sum = vars.reduce((acc, k) => acc + Number(exec[k] || 0), 0);
  return Number((sum / vars.length).toFixed(2));
};

const EmoRadialGauge = ({ label, sublabel, value, color, active, isPositive, onClick }) => {
  const num = Number(value || 0);
  const cap = isPositive ? 10 : 10;
  const visualPct = Math.min(100, Math.max(0, (num / cap) * 100));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (visualPct / 100) * c;

  const badge = isPositive
    ? (num >= 5.0 ? { txt: 'Favorable', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
      : num >= 2.0 ? { txt: 'Moderado', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' }
      : { txt: 'Bajo', cls: 'bg-white/5 text-gray-300 border-white/15' })
    : (num >= 6.0 ? { txt: 'Alto', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
      : num >= 2.5 ? { txt: 'Atención', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' }
      : { txt: 'Controlado', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' });

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-3 rounded-2xl border transition-all duration-200 flex items-center gap-3.5 cursor-pointer ${
        active
          ? 'bg-purple-500/15 border-purple-400/60 shadow-[0_0_20px_rgba(168,85,247,0.18)]'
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
          <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border shrink-0 ${badge.cls}`}>
            {badge.txt}
          </span>
        </div>
        <p className="text-[10px] text-gray-400 mt-0.5 leading-snug whitespace-normal break-words">{sublabel}</p>
      </div>
    </button>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = EMO_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-purple-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center justify-center"><AppleEmoji emoji={meta.icon || '🎭'} className="w-4 h-4" /></span>
          <span className="text-white text-xs font-black uppercase tracking-wider">{meta.name || label}</span>
        </div>
        <p className="text-[10px] text-gray-400 mb-2 font-medium">{meta.cluster || 'Clima Conversacional'}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-white font-mono">{Number(payload[0].value).toFixed(2)}%</span>
          <span className="text-[10px] text-purple-400 font-bold uppercase tracking-widest">Presencia</span>
        </div>
      </div>
    );
  }
  return null;
};

const EvolucionTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    const raw = String(row.fecha || '');
    const fechaFmt = raw.length === 8 ? `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}` : raw;
    const tension = Number(row.TENSION ?? 0);
    const pos = Number(row.POSITIVO_NETO ?? (Number(row.ALIVIO || 0) + Number(row.COLABORACION || 0)));
    const emp = Number(row.EMPATIA_EJEC || 0);
    const balance = Number((pos - tension).toFixed(2));
    const estado = balance >= 0 ? { txt: 'BALANCE FAVORABLE', cls: 'text-emerald-400' } : tension >= 8 ? { txt: 'ALTA TENSIÓN', cls: 'text-rose-400' } : { txt: 'FRICCIÓN MODERADA', cls: 'text-amber-400' };
    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-xl shadow-2xl backdrop-blur-xl space-y-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Fecha {fechaFmt}</p>
          <span className={`text-[9px] font-black uppercase ${estado.cls}`}>{estado.txt}</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono font-black">
          <span className="text-emerald-300">Positiva: {pos.toFixed(2)}%</span>
          <span className="text-rose-300">Tensión: {tension.toFixed(2)}%</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[10px] font-mono text-gray-300">
          <span>Balance: <b className={balance >= 0 ? 'text-emerald-400' : 'text-rose-300'}>{balance >= 0 ? `+${balance.toFixed(2)}` : balance.toFixed(2)} pts</b></span>
          <span className="text-blue-300">Empatía: {emp.toFixed(2)}%</span>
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
        <p className="text-sm font-black font-mono" style={{ color: itemColor || '#a855f7' }}>
          {Number(val).toFixed(2)}%
        </p>
      </div>
    );
  }
  return null;
};

const Emocional = ({ data, evolucion = [], fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [] }) => {
  const [tab, setTab] = useState('emociones'); // 'emociones' | 'ranking' | 'carteras'
  const [clusterFiltro, setClusterFiltro] = useState('todas');
  const [rankingData, setRankingData] = useState([]);
  const [carterasData, setCarterasData] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [resumenKpi, setResumenKpi] = useState(null);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroClima, setFiltroClima] = useState('todos'); // 'todos' | 'positivo' | 'tenso' | 'contencion'
  const [rankingViewMode, setRankingViewMode] = useState('variables'); // 'variables' | 'clusters' | 'posturas'
  const [rankingCluster, setRankingCluster] = useState('todas');
  const [rankingSort, setRankingSort] = useState({ key: 'BALANCE', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showPosturasInfo, setShowPosturasInfo] = useState(false);
  const [showBalanceInfo, setShowBalanceInfo] = useState(false);
  const [varDetalleModal, setVarDetalleModal] = useState({ open: false, variable: '', title: '', subtitle: '', color: '#a855f7' });

  const kpisRef = useRef(null);
  const posturasRef = useRef(null);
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
          api.get(`/emocion/ranking?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/emocion/carteras?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/calidad/resumen-kpi?${kpiParams.toString()}`).catch(() => ({ data: null }))
        ]);

        if (isMounted) {
          setRankingData(rankRes.data || []);
          setCarterasData(cartRes.data || []);
          if (kpiRes.data) setResumenKpi(kpiRes.data);
        }
      } catch (err) {
        console.error('Error al cargar ranking y carteras emocionales:', err);
      } finally {
        if (isMounted) setLoadingExtras(false);
      }
    };
    fetchExtras();
    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const dataMap = useMemo(() => {
    const m = {};
    if (Array.isArray(data)) {
      data.forEach(d => { m[d.item] = Number(d.promedio || 0); });
    }
    return m;
  }, [data]);

  const variablesEmocion = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    const byKey = new Map(data.filter(d => EMO_META[d.item]).map(d => [d.item, d]));
    return EMO_ORDER.map(k => byKey.get(k)).filter(Boolean);
  }, [data]);

  const totalFinal = Number((dataMap.FINAL || 0).toFixed(1));

  const {
    positivoScore, tensionScore, balanceScore,
    empatiaScore, tasaContencion, casosTension, casosContenidos
  } = useMemo(() => {
    const pos = Number(((dataMap.ALIVIO || 0) + (dataMap.COLABORACION || 0)).toFixed(2));
    const ten = Number((
      (dataMap.PREOCUPACION || 0) +
      (dataMap.TRISTEZA || 0) +
      (dataMap.ENOJO || 0) +
      (dataMap.MIEDO || 0) +
      (dataMap.SATURACION || 0)
    ).toFixed(2));
    const bal = Number((pos - ten).toFixed(2));
    const emp = Number((dataMap.EMPATIA_EJEC || 0).toFixed(2));
    const tc = Number((dataMap.TASA_CONTENCION || 0).toFixed(1));
    const cTen = Math.round(dataMap.CASOS_TENSION || 0);
    const cCon = Math.round(dataMap.CASOS_CONTENIDOS || 0);
    return {
      positivoScore: pos,
      tensionScore: ten,
      balanceScore: bal,
      empatiaScore: emp,
      tasaContencion: tc,
      casosTension: cTen,
      casosContenidos: cCon
    };
  }, [dataMap]);

  const posturasDistrib = useMemo(() => {
    return POSTURAS_META.map(p => ({
      ...p,
      pct: Number((dataMap[p.key] || 0).toFixed(1))
    }));
  }, [dataMap]);

  const tasasPorCluster = useMemo(() => {
    const out = {};
    EMO_CLUSTERS.forEach(c => {
      const sum = c.vars.reduce((acc, k) => acc + (dataMap[k] || 0), 0);
      out[c.id] = Number(sum.toFixed(2));
    });
    return out;
  }, [dataMap]);

  const variablesFiltradas = useMemo(() => {
    if (clusterFiltro === 'todas') return variablesEmocion;
    return variablesEmocion.filter(v => EMO_META[v.item]?.clusterId === clusterFiltro);
  }, [variablesEmocion, clusterFiltro]);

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
    const normalized = arr.map(d => {
      const t = d.TENSION !== undefined
        ? Number(d.TENSION)
        : Number((Number(d.PREOCUPACION || 0) + Number(d.TRISTEZA || 0) + Number(d.ENOJO || 0) + Number(d.MIEDO || 0) + Number(d.SATURACION || 0)).toFixed(2));
      const pos = d.POSITIVO_NETO !== undefined
        ? Number(d.POSITIVO_NETO)
        : Number((Number(d.ALIVIO || 0) + Number(d.COLABORACION || 0)).toFixed(2));
      return { ...d, TENSION: t, POSITIVO_NETO: pos };
    });
    const series = normalized.length <= 160
      ? normalized
      : (() => {
          const step = Math.ceil(normalized.length / 160);
          const s = normalized.filter((_, i) => i % step === 0);
          const last = normalized[normalized.length - 1];
          if (s[s.length - 1] !== last) s.push(last);
          return s;
        })();

    const vals = normalized.map(d => Number(d.TENSION)).filter(v => !Number.isNaN(v));
    const allVals = [...vals, ...normalized.map(d => Number(d.POSITIVO_NETO)).filter(v => !Number.isNaN(v))];
    if (!vals.length) {
      return { series: [], yMin: 0, yMax: 10, off8: 0.2, off4: 0.6, altas: 0, medias: 0, bajas: 0, minVal: 0, maxVal: 0 };
    }
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const yMin = 0;
    const yMax = Math.max(8, Math.ceil(maxVal + 1.5));
    const span = Math.max(1, yMax - yMin);
    const clamp01 = v => Math.max(0, Math.min(1, v));

    return {
      series,
      yMin,
      yMax,
      off8: clamp01((yMax - 8) / span),
      off4: clamp01((yMax - 4) / span),
      altas: vals.filter(v => v >= 8).length,
      medias: vals.filter(v => v >= 4 && v < 8).length,
      bajas: vals.filter(v => v < 4).length,
      minVal: Number(minVal.toFixed(2)),
      maxVal: Number(maxVal.toFixed(2))
    };
  }, [evolucion]);

  const rankingColumns = useMemo(() => {
    if (rankingViewMode === 'posturas') {
      return POSTURAS_META.map(p => ({
        key: p.key,
        label: p.label.split(' ')[0],
        fullLabel: p.label,
        clusterShort: 'Postura',
        textCls: p.key === 'POSTURA_COLAB' ? 'text-emerald-400' : p.key === 'POSTURA_TENSA' ? 'text-rose-400' : p.key === 'POSTURA_EVASIVA' ? 'text-slate-300' : 'text-sky-400',
        isPositive: p.key === 'POSTURA_COLAB',
        isNeutral: p.key === 'POSTURA_NEUTRA',
        getVal: (exec) => Number(exec[p.key] || 0)
      }));
    }

    if (rankingViewMode === 'clusters') {
      const clusters = rankingCluster === 'todas'
        ? EMO_CLUSTERS
        : EMO_CLUSTERS.filter(c => c.id === rankingCluster);
      return clusters.map(c => ({
        key: `EMOC_${c.id}`,
        label: c.short,
        fullLabel: c.label,
        clusterShort: `${c.vars.length} señ.`,
        textCls: c.textCls,
        isPositive: c.isPositive,
        getVal: (exec) => calcExecEmoCluster(exec, c.vars)
      }));
    }

    const activeClusters = rankingCluster === 'todas'
      ? EMO_CLUSTERS
      : EMO_CLUSTERS.filter(c => c.id === rankingCluster);
    return activeClusters.flatMap(c =>
      c.vars.map(k => ({
        key: k,
        label: EMO_META[k]?.shortName || k,
        fullLabel: EMO_META[k]?.name || k,
        clusterShort: c.short,
        textCls: c.textCls,
        isPositive: EMO_META[k]?.polarity === 'POSITIVA',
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
      const balB = Number(b.BALANCE ?? 0);
      const balA = Number(a.BALANCE ?? 0);
      if (balB !== balA) return balB - balA;
      const tcDiff = Number(b.TASA_CONTENCION || 0) - Number(a.TASA_CONTENCION || 0);
      if (tcDiff !== 0) return tcDiff;
      return Number(b.total_gestiones || 0) - Number(a.total_gestiones || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre_ejecutivo, i + 1));
    return map;
  }, [rankingData]);

  const rankingFiltrado = useMemo(() => {
    let result = [...rankingData].map(r => {
      const t = Number(r.TENSION ?? 0);
      const p = Number(r.POSITIVO_NETO ?? (Number(r.ALIVIO || 0) + Number(r.COLABORACION || 0)));
      const bal = Number(r.BALANCE ?? (p - t));
      return {
        ...r,
        TENSION: Number(t.toFixed(2)),
        POSITIVO_NETO: Number(p.toFixed(2)),
        BALANCE: Number(bal.toFixed(2)),
        TASA_CONTENCION: Number((r.TASA_CONTENCION || 0).toFixed(1))
      };
    });
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => (r.nombre_ejecutivo || '').toLowerCase().includes(q));
    }
    if (filtroClima === 'positivo') {
      result = result.filter(r => Number(r.BALANCE || 0) >= 0);
    } else if (filtroClima === 'tenso') {
      result = result.filter(r => Number(r.TENSION || 0) >= 8);
    } else if (filtroClima === 'contencion') {
      result = result.filter(r => Number(r.EMPATIA_EJEC || 0) >= 4 || Number(r.TASA_CONTENCION || 0) >= 15);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    const clusterMatch = EMO_CLUSTERS.find(c => `EMOC_${c.id}` === key);

    result.sort((a, b) => {
      const rawA = clusterMatch ? calcExecEmoCluster(a, clusterMatch.vars) : a[key];
      const rawB = clusterMatch ? calcExecEmoCluster(b, clusterMatch.vars) : b[key];
      return (Number(rawA || 0) - Number(rawB || 0)) * factor;
    });
    return result;
  }, [rankingData, searchEjecutivo, filtroClima, rankingSort]);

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
    getScore: useCallback((exec) => Number(exec?.BALANCE || 0), [])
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
    getScore: useCallback((c) => Number(c?.BALANCE || 0), [])
  });

  const exportarCSV = useCallback(() => {
    if (!rankingFiltrado.length) return;
    const headers = [
      'Ranking Balance', 'Ejecutivo', 'Gestiones', 'Balance Neto pts',
      'Contencion %', 'Positiva Neto %', 'Tension %',
      'Postura Colab %', 'Postura Neutra %', 'Postura Evasiva %', 'Postura Tensa %',
      ...EMO_ORDER
    ];
    const rows = rankingFiltrado.map((e) => [
      rankByExec.get(e.nombre_ejecutivo) || '',
      `"${e.nombre_ejecutivo}"`,
      e.total_gestiones,
      Number(e.BALANCE || 0).toFixed(2),
      `${Number(e.TASA_CONTENCION || 0).toFixed(1)}%`,
      `${Number(e.POSITIVO_NETO || 0).toFixed(2)}%`,
      `${Number(e.TENSION || 0).toFixed(2)}%`,
      `${Number(e.POSTURA_COLAB || 0).toFixed(1)}%`,
      `${Number(e.POSTURA_NEUTRA || 0).toFixed(1)}%`,
      `${Number(e.POSTURA_EVASIVA || 0).toFixed(1)}%`,
      `${Number(e.POSTURA_TENSA || 0).toFixed(1)}%`,
      ...EMO_ORDER.map(k => `${Number(e[k] || 0).toFixed(2)}%`)
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Clima_Conversacional_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingFiltrado, rankByExec]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'emociones') {
        setTab('emociones');
        await new Promise((r) => setTimeout(r, 350));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const clusterTxt = clusterFiltro === 'todas' ? 'Todas (4 Dimensiones · 9 Señales)' : EMO_CLUSTERS.find(c => c.id === clusterFiltro)?.label || clusterFiltro;
      const muestraTxt = resumenKpi?.total_casos
        ? `${Number(resumenKpi.total_casos).toLocaleString('es-CL')} casos${resumenKpi.duracion_total_seg ? ` · ${formatDurTotal(resumenKpi.duracion_total_seg)}` : ''}`
        : `${rankingData.length} ejecutivos en ranking`;
      const nonCiSel = (contSel || []).filter(c => c !== 'CI');
      const contactoPdfTxt = nonCiSel.length > 0 ? `${nonCiSel.join(', ')} (CI excluido)` : 'CD y CP (Excluye CI)';
      const balTxt = `${balanceScore >= 0 ? '+' : ''}${balanceScore.toFixed(2)} pts`;
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contactoPdfTxt],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Balance & Contención', `${balTxt} (Positiva ${positivoScore}% vs Tensión ${tensionScore}%) · Empatía ${empatiaScore}% (Contención ${tasaContencion}%)`],
        ['Cobertura Posturas', `Vista: ${clusterTxt} · Señales activas: ${totalFinal}%`]
      ];
      await exportEmocionPdf({
        refs: { kpisRef, posturasRef, matrizRef, cardsRef, evolucionRef },
        meta,
        rankingRows: rankingFiltrado,
        rankingColumns,
        rankByExec
      });
    } catch (err) {
      console.error('Error generando informe PDF Emocional:', err);
      alert('No se pudo generar el informe PDF Emocional.');
    } finally {
      if (prevTab !== 'emociones') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, clusterFiltro, resumenKpi, rankingData.length, fechaInicio, fechaFin, empsSel, contSel, ejesSel, positivoScore, tensionScore, balanceScore, empatiaScore, tasaContencion, totalFinal, rankingFiltrado, rankingColumns, rankByExec]);

  const copiarPautaEmocional = useCallback((exec) => {
    if (!exec) return;
    const texto = `PAUTA DE CLIMA CONVERSACIONAL & EMPATÍA - TOK3M
EJECUTIVO: ${exec.nombre_ejecutivo}
BALANCE NETO: ${Number(exec.BALANCE || 0) >= 0 ? '+' : ''}${Number(exec.BALANCE || 0).toFixed(2)} pts | GESTIONES (CD+CP): ${Number(exec.total_gestiones || 0).toLocaleString()}

📊 POSTURAS DEL CLIENTE (100% COBERTURA):
  • Colaboradora: ${Number(exec.POSTURA_COLAB || 0).toFixed(1)}% | Neutra: ${Number(exec.POSTURA_NEUTRA || 0).toFixed(1)}%
  • Evasiva/Breve: ${Number(exec.POSTURA_EVASIVA || 0).toFixed(1)}% | Tensa: ${Number(exec.POSTURA_TENSA || 0).toFixed(1)}%

🎭 SEÑALES POSITIVAS vs TENSIÓN:
  • Colaboración: ${Number(exec.COLABORACION || 0).toFixed(2)}% | Alivio: ${Number(exec.ALIVIO || 0).toFixed(2)}%
  • Empatía Ejecutivo: ${Number(exec.EMPATIA_EJEC || 0).toFixed(2)}% (Contención en tensión: ${Number(exec.TASA_CONTENCION || 0).toFixed(1)}%)
  • Preocupación: ${Number(exec.PREOCUPACION || 0).toFixed(2)}% | Saturación: ${Number(exec.SATURACION || 0).toFixed(2)}% | Evasión: ${Number(exec.EVASION || 0).toFixed(2)}%
  • Enojo: ${Number(exec.ENOJO || 0).toFixed(2)}% | Tristeza: ${Number(exec.TRISTEZA || 0).toFixed(2)}% | Miedo: ${Number(exec.MIEDO || 0).toFixed(2)}%

💡 PLAN DE COACHING EMPÁTICO:
  1. Ante señales de saturación o preocupación financiera, validar explícitamente ("lo entiendo / busquemos alternativa") antes de insistir en la fecha.
  2. Reducir evasión temprana con apertura clara orientada a colaboración y facilidades de pago.
`;

    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  if (!data || data.length === 0 || (data.length === 1 && data[0].promedio === 0)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border border-dashed border-white/15 rounded-3xl bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mb-4 text-purple-400">
          <AppleEmoji emoji="🎭" className="w-9 h-9" />
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">No hay datos de clima conversacional disponibles</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">Verifica que el rango de fechas y filtros seleccionados contengan llamadas analizadas.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-500/20 to-purple-500/20 border border-purple-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(168,85,247,0.2)]">
            <AppleEmoji emoji="🎭" className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-pink-400">Behavioral Climate &amp; Posture Analytics</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-500/10 text-purple-300 border border-purple-500/30">
                9 SEÑALES + 4 POSTURAS ML
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Clima Conversacional &amp; Postura del Cliente
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('emociones')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'emociones'
                  ? 'bg-gradient-to-r from-pink-600 to-purple-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🎭" className="w-3.5 h-3.5" />
              <span>Clima &amp; Posturas</span>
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
              <span>Ranking &amp; Empatía</span>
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
            onClick={exportarCSV}
            title="Descargar reporte de clima y posturas en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-purple-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
            className="flex items-center gap-2 bg-gradient-to-r from-pink-500/15 to-purple-500/15 text-purple-200 hover:text-white border border-purple-400/40 hover:border-purple-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-purple-500/10"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* AVISO METODOLÓGICO EXPLÍCITO: EXCLUSIÓN DE CI + ENFOQUE CONDUCTUAL */}
      <div className="bg-amber-500/[0.08] border border-amber-400/30 rounded-2xl px-4 py-3 flex items-start gap-3">
        <span className="inline-flex items-center justify-center shrink-0 mt-0.5">
          <AppleEmoji emoji="ℹ️" className="w-4 h-4" />
        </span>
        <p className="text-[11px] text-amber-100/90 leading-relaxed">
          <b className="text-amber-300 uppercase tracking-wider">Alcance y Enfoque (Excluye CI · CD + CP):</b>{' '}
          Excluye <b>Contactos Indirectos (CI)</b> para evitar distorsión por recados o cortesías de terceros. Además de las 5 señales afectivas limpias, incorpora <b>4 señales conductuales de cobranza</b> (Colaboración, Saturación, Evasión y Empatía del Ejecutivo) y clasifica el <b>100% de las llamadas</b> en 4 posturas combinando reglas + clasificador CPU <code>ML_POSTURA</code>.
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
        const balStr = `${balanceScore >= 0 ? '+' : ''}${balanceScore.toFixed(1)}`;
        const climaBadge = balanceScore >= 0
          ? { txt: 'Balance Favorable', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' }
          : balanceScore >= -3.5
          ? { txt: 'Tensión Moderada', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/30' }
          : { txt: 'Alta Fricción', cls: 'bg-rose-500/20 text-rose-300 border border-rose-500/30' };

        return (
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-40">
            {/* KPI 1: BALANCE CLIMA NETO */}
            <div
              onMouseEnter={() => setShowBalanceInfo(true)}
              onMouseLeave={() => setShowBalanceInfo(false)}
              className={`bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative group hover:border-purple-500/40 transition-all ${showBalanceInfo ? 'z-50' : ''}`}
            >
              <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
                <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl group-hover:bg-purple-500/10 transition-all" />
              </div>
              <div className="flex justify-between items-start mb-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Balance Emocional</span>
                  <span className="w-4 h-4 rounded-full bg-white/10 text-[9px] font-black text-gray-300 flex items-center justify-center">
                    ?
                  </span>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${climaBadge.cls}`}>
                  {climaBadge.txt}
                </span>
              </div>
              {showBalanceInfo && (
                <div className="absolute left-0 right-0 top-full mt-2 z-30 p-3 rounded-2xl bg-[#0B0F19]/95 border border-purple-500/40 shadow-2xl backdrop-blur-xl text-[11px] text-gray-300 leading-snug space-y-1.5 pointer-events-none">
                  <p className="text-purple-200 font-bold">
                    ¿Qué es? Mide la diferencia neta entre señales positivas y de tensión en llamadas CD+CP.
                  </p>
                  <p className="text-[10px] text-gray-400">
                    <b>Fórmula:</b> Positiva (Colaboración + Alivio) − Tensión (Preocupación + Tristeza + Enojo + Miedo + Saturación)
                  </p>
                  <p className="text-[10px]">
                    <b className="text-emerald-300">≥ 0 pts:</b> Balance Favorable · <b className="text-amber-300">-3.5 a 0:</b> Tensión Moderada · <b className="text-rose-300">&lt; -3.5:</b> Alta Fricción.
                  </p>
                </div>
              )}
              <div className="flex items-baseline gap-2 mb-2">
                <span className={`text-3xl sm:text-4xl font-black font-mono leading-none ${balanceScore >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {balStr}
                </span>
                <span className="text-[10px] text-gray-400 font-bold">pts · Expr. {totalFinal}%</span>
              </div>
              <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-2 flex">
                <div
                  className="h-full bg-emerald-400 transition-all duration-700"
                  style={{ width: `${positivoScore + tensionScore > 0 ? (positivoScore * 100) / (positivoScore + tensionScore) : 50}%` }}
                />
                <div
                  className="h-full bg-rose-400 transition-all duration-700"
                  style={{ width: `${positivoScore + tensionScore > 0 ? (tensionScore * 100) / (positivoScore + tensionScore) : 50}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] font-bold">
                <span className="text-emerald-300 font-mono">Positiva: {positivoScore}%</span>
                <span className="text-rose-300 font-mono">Tensión: {tensionScore}%</span>
              </div>
            </div>

            {/* KPI 2: CASOS EVALUADOS (CD + CP) */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Casos Evaluados</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="📞" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-2 mb-2.5">
                <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                  {resumenKpi ? totalCasos.toLocaleString('es-CL') : '—'}
                </span>
                <span className="text-[10px] text-gray-400 font-bold uppercase">CD + CP</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 font-mono">
                  CP {pctOf(cp)}% · {cp.toLocaleString('es-CL')}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/25 font-mono">
                  CD {pctOf(cd)}% · {cd.toLocaleString('es-CL')}
                </span>
              </div>
            </div>

            {/* KPI 3: EMPATÍA Y CONTENCIÓN DEL EJECUTIVO */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-blue-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Empatía &amp; Contención</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="💬" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-blue-300 font-mono leading-none">
                    {empatiaScore.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1.5">uso agente</span>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-blue-500/15 text-blue-200 border border-blue-400/30 text-[10px] font-black font-mono">
                  Contenc. {tasaContencion}%
                </span>
              </div>
              <div className="text-[10px] text-gray-400 font-medium flex justify-between items-center">
                <span>Casos con tensión: <b className="text-gray-200 font-mono">{casosTension.toLocaleString('es-CL')}</b></span>
                <span className="text-blue-300 font-mono">{casosContenidos.toLocaleString('es-CL')} contenidos</span>
              </div>
            </div>

            {/* KPI 4: DURACIÓN AUDIO, RITMO & ALCANCE */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-pink-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-pink-400">Audio &amp; Alcance</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="⏱️" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                    {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined
                      ? formatDurCorta(resumenKpi.duracion_promedio_seg)
                      : `${resumenKpi?.ppm_promedio || 0} PPM`}
                  </span>
                  {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined && (
                    <span className="text-[10px] text-gray-400 font-bold ml-1.5">prom · {resumenKpi?.ppm_promedio || 0} PPM</span>
                  )}
                </div>
                <span className="text-xs font-black text-pink-300 font-mono">
                  {resumenKpi ? resumenKpi.ejecutivos_count : rankingData.length} ejec / {resumenKpi ? resumenKpi.carteras_count : carterasData.length} cart
                </span>
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>{diasCount} día(s) · ~{promDiario.toLocaleString('es-CL')}/día</span>
                {cortesPct !== null && (
                  <span className="text-amber-300 font-bold">
                    Cortes abruptos: {cortesPct}%
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CLIMA & POSTURAS */}
      {/* ========================================================================= */}
      {tab === 'emociones' && (
        <div className="space-y-6">
          {/* MAPA DE 4 POSTURAS DEL CLIENTE (100% COBERTURA CD+CP) */}
          <div ref={posturasRef} className="bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
              <div>
                <h3 className="text-sm md:text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
                  Distribución Completa de Postura del Cliente (100% de Llamadas CD+CP)
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Clasificación mutuamente excluyente (Capa 1 Conductual + Capa 2 CPU <code>ML_POSTURA</code>) que elimina el sesgo de llamadas monosilábicas sin palabras emocionales explícitas
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPosturasInfo(v => !v)}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 border border-white/15 transition-colors cursor-pointer"
                >
                  {showPosturasInfo ? 'Ocultar detalle ▴' : '¿Cómo se calculan? ▾'}
                </button>
                <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Cobertura Total 100%
                </span>
              </div>
            </div>

            {showPosturasInfo && (
              <div className="mb-4 p-4 rounded-2xl bg-[#0B0F19]/90 border border-cyan-500/25 text-[11px] text-gray-300 space-y-2.5">
                <p className="text-cyan-200 font-bold">
                  Las 4 Posturas clasifican el 100% de las llamadas CD+CP en un único estado (suman 100%), combinando reglas deterministas + el clasificador ML de Capa 2 (<code>ML_POSTURA</code>) en orden de prioridad:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                    <span className="font-black text-rose-300">1° Tensa / Frustrada:</span> se asigna si hay alguna señal de tensión/riesgo (<code>ENOJO</code>, <code>MIEDO</code>, <code>TRISTEZA</code>, <code>PREOCUPACION</code>, <code>SATURACION</code>, <code>INSULTO</code> o <code>RECLAMO</code>) o si <code>ML_POSTURA = TENSA</code> (ej. reclamos de <i>Ya Pagó</i>).
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <span className="font-black text-emerald-300">2° Colaboradora:</span> si no fue tensa, se asigna cuando existe acuerdo (<code>COPA</code>), <code>ALIVIO</code>, <code>COLABORACION</code> o <code>ML_POSTURA = COLABORADORA</code>.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-500/10 border border-slate-400/20">
                    <span className="font-black text-slate-200">3° Evasiva / Breve:</span> si no fue tensa ni colaboradora, entra por <code>EVASION</code> verbal, corte antes de cierre formal (<code>ES_CORTE_ABRUPTO</code>), llamada muy breve (&le;35 palabras) o <code>ML_POSTURA = EVASIVA</code>.
                  </div>
                  <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20">
                    <span className="font-black text-sky-300">4° Neutra / Trámite:</span> llamadas transaccionales planas con cierre normal que no activaron ninguna de las 3 categorías anteriores.
                  </div>
                </div>
              </div>
            )}

            <div className="w-full h-3.5 rounded-full overflow-hidden bg-[#0B0F19] border border-white/10 flex mb-4">
              {posturasDistrib.map(p => (
                <div
                  key={p.key}
                  title={`${p.label}: ${p.pct}%`}
                  className="h-full transition-all duration-700"
                  style={{ width: `${Math.max(p.pct, 0)}%`, backgroundColor: p.color }}
                />
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {posturasDistrib.map(p => (
                <div key={p.key} className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                      <span className="text-xs font-black text-white uppercase tracking-tight">{p.label}</span>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1 leading-snug">{p.desc}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-xl text-sm font-black font-mono border shrink-0 ${p.badgeCls}`}>
                    {p.pct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse"></span>
                      Matriz Comparativa: Señales Afectivas &amp; Conductuales (9)
                    </h3>
                    {clusterFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setClusterFiltro('todas')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-purple-500/15 text-purple-300 border border-purple-400/40 hover:bg-purple-500/25 cursor-pointer transition-all"
                      >
                        Ver todas (9) ✕
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium mt-0.5">Presencia porcentual real de señales afectivas limpias, comportamiento en llamada y empatía del agente</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-400"></span> Positiva / Empatía</span>
                  <span className="flex items-center gap-1.5 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400"></span> 2% Atención Base</span>
                  <span className="flex items-center gap-1.5 text-rose-400"><span className="w-2.5 h-0.5 bg-rose-400"></span> 5% Alerta Alta</span>
                </div>
              </div>

              <div className="h-[290px] md:h-[330px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={variablesFiltradas}
                    margin={{ top: 24, bottom: 38, left: -16, right: 16 }}
                    barCategoryGap="20%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                    <XAxis
                      dataKey="item"
                      stroke="#9CA3AF"
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      fontSize={10}
                      fontWeight="800"
                      height={56}
                      tickFormatter={val => EMO_META[val]?.shortName || val}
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
                      y={2}
                      ifOverflow="extendDomain"
                      stroke="#fbbf24"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{ value: '2% Atención', fill: '#fbbf24', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <ReferenceLine
                      y={5}
                      ifOverflow="extendDomain"
                      stroke="#f43f5e"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{ value: '5% Alerta Alta', fill: '#fb7185', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <Bar dataKey="promedio" radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                      <LabelList
                        dataKey="promedio"
                        position="top"
                        formatter={(v) => `${Number(v).toFixed(1)}%`}
                        style={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 900, fontFamily: 'monospace' }}
                      />
                      {variablesFiltradas.map((entry) => {
                        const meta = EMO_META[entry.item] || {};
                        return <Cell key={entry.item} fill={meta.color || '#a855f7'} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 pt-3 border-t border-white/10 flex flex-wrap justify-between items-center gap-2 text-[11px] text-gray-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5 text-cyan-400 font-bold"><span className="w-2 h-2 rounded-full bg-cyan-500"></span> Colaboración</span>
                  <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Alivio</span>
                  <span className="flex items-center gap-1.5 text-blue-400 font-bold"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Empatía Ej.</span>
                  <span className="flex items-center gap-1.5 text-orange-400 font-bold"><span className="w-2 h-2 rounded-full bg-orange-500"></span> Saturación</span>
                  <span className="flex items-center gap-1.5 text-rose-400 font-bold"><span className="w-2 h-2 rounded-full bg-red-500"></span> Enojo</span>
                </div>
                <span className="text-[10px] text-gray-500">Foco: elevar Colaboración + Empatía y contener Saturación / Enojo</span>
              </div>
            </div>

            {/* RADIALES POR DIMENSIÓN */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <AppleEmoji emoji="🎭" className="w-4 h-4" /> Clima Radial por Dimensión
                  </h3>
                  {clusterFiltro !== 'todas' ? (
                    <button
                      type="button"
                      onClick={() => setClusterFiltro('todas')}
                      className="text-[10px] font-black uppercase text-purple-400 hover:text-purple-300 cursor-pointer"
                    >
                      Todas ✕
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-gray-400">Todas</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mb-3">
                  Clic para filtrar dimensión · clic de nuevo para ver todas
                </p>
              </div>

              <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                {EMO_CLUSTERS.map(c => (
                  <EmoRadialGauge
                    key={c.id}
                    label={c.label}
                    sublabel={c.sublabel}
                    value={tasasPorCluster[c.id]}
                    color={c.color}
                    isPositive={c.isPositive}
                    active={clusterFiltro === c.id}
                    onClick={() => setClusterFiltro(clusterFiltro === c.id ? 'todas' : c.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* GRID DE LAS 9 TARJETAS INDIVIDUALES */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="🧠" className="w-4 h-4" /> Desglose Individual y Curva Diaria ({variablesFiltradas.length} Señales)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Verde/Azul para señales constructivas y empatía · Ámbar/Rojo cuando las señales de fricción superan niveles base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = EMO_META[variable.item] || { name: variable.item, cluster: 'Clima', polarity: 'TENSIÓN', icon: '🎭', color: '#a855f7' };
                const score = Number(variable.promedio || 0);
                const isPos = meta.polarity === 'POSITIVA';

                const statusCardStyle = isPos
                  ? 'bg-gradient-to-br from-emerald-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-emerald-500/30 hover:border-emerald-400/55 shadow-[0_12px_30px_rgba(16,185,129,0.08)]'
                  : score >= 3.0
                  ? 'bg-gradient-to-br from-rose-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-rose-500/35 hover:border-rose-400/60 shadow-[0_12px_30px_rgba(244,63,94,0.10)]'
                  : score >= 1.2
                  ? 'bg-gradient-to-br from-amber-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-amber-500/30 hover:border-amber-400/55 shadow-[0_12px_30px_rgba(245,158,11,0.08)]'
                  : 'bg-gradient-to-br from-purple-500/[0.06] via-[#141d2f]/90 to-[#0d1527]/95 border-white/10 hover:border-white/25';

                const clusterTextClass = isPos ? 'text-emerald-300/90' : score >= 3.0 ? 'text-rose-300/90' : score >= 1.2 ? 'text-amber-300/85' : 'text-purple-300/80';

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
                          isPos
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : score >= 3.0
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : score >= 1.2
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-white/5 text-gray-300 border border-white/15'
                        }`}>
                          {isPos ? 'Constructiva' : score >= 3.0 ? 'Elevada' : score >= 1.2 ? 'Moderada' : 'Baja'}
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
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Presencia</span>
                          <span className="text-2xl sm:text-[28px] font-black font-mono leading-none tracking-tight" style={{ color: meta.color }}>
                            {score.toFixed(2)}%
                          </span>
                        </div>
                        <div className="w-full bg-[#0B0F19]/80 h-2 rounded-full overflow-hidden border border-white/5">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(score * 14, 100)}%`,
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
                              <linearGradient id={`spark-emo-${variable.item}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={meta.color} stopOpacity={0.45} />
                                <stop offset="95%" stopColor={meta.color} stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <Tooltip content={<SparklineTooltip itemColor={meta.color} itemName={meta.name} />} />
                            <Area
                              type="monotone"
                              dataKey={variable.item}
                              stroke={meta.color}
                              fill={`url(#spark-emo-${variable.item})`}
                              strokeWidth={2}
                              dot={false}
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>

                      <button
                        type="button"
                        onClick={() => setVarDetalleModal({
                          open: true,
                          variable: variable.item,
                          title: meta.name,
                          subtitle: meta.desc,
                          color: meta.color || '#a855f7'
                        })}
                        className="mt-3 w-full py-2 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 hover:border-cyan-400/60 text-[10px] font-black uppercase tracking-wider text-cyan-200 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
                        <span>Inspeccionar a Fondo</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BANNER FOOTER: EVOLUCIÓN RECEPCIÓN POSITIVA vs TENSIÓN */}
          <div ref={evolucionRef} className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-purple-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse"></span>
                  Evolución Histórica: Recepción Positiva vs Tensión
                </h4>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  Rango observado ({evolucionHero.minVal}% – {evolucionHero.maxVal}%) · Positiva (Colaboración + Alivio) frente a Tensión (Preocupación + Saturación + Enojo + Tristeza + Miedo)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Controlada &lt;4%: {evolucionHero.bajas}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Moderada 4–8%: {evolucionHero.medias}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
                  Alta &ge;8%: {evolucionHero.altas}d
                </span>
                <div className="text-xl md:text-2xl font-black text-white bg-[#0B0F19] px-4 py-1.5 rounded-xl border border-white/10 font-mono ml-1 flex items-center gap-2">
                  <span className="text-emerald-300">{positivoScore}%</span>
                  <span className="text-gray-600 text-xs">vs</span>
                  <span className="text-rose-300">{tensionScore}%</span>
                </div>
              </div>
            </div>

            <div className="h-[220px] md:h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucionHero.series} margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="gradEmoStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" />
                      <stop offset={`${evolucionHero.off8 * 100}%`} stopColor="#f43f5e" />
                      <stop offset={`${evolucionHero.off8 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off4 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off4 * 100}%`} stopColor="#94a3b8" />
                      <stop offset="100%" stopColor="#94a3b8" />
                    </linearGradient>
                    <linearGradient id="gradEmoFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.30} />
                      <stop offset={`${evolucionHero.off8 * 100}%`} stopColor="#f43f5e" stopOpacity={0.18} />
                      <stop offset={`${evolucionHero.off4 * 100}%`} stopColor="#f59e0b" stopOpacity={0.10} />
                      <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="gradPosFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  {evolucionHero.yMax > 8 && (
                    <ReferenceArea y1={8} y2={evolucionHero.yMax} fill="#f43f5e" fillOpacity={0.08} ifOverflow="extendDomain" />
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
                    y={4}
                    ifOverflow="extendDomain"
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: '4% Tensión Moderada', fill: '#fbbf24', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <ReferenceLine
                    y={8}
                    ifOverflow="extendDomain"
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{ value: '8% Alta Tensión', fill: '#fb7185', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="TENSION"
                    stroke="url(#gradEmoStroke)"
                    fill="url(#gradEmoFill)"
                    strokeWidth={3}
                    dot={evolucionHero.series.length <= 45 ? { r: 2.5, fill: '#f8fafc', strokeWidth: 1.5, stroke: '#0B0F19' } : false}
                    activeDot={{ r: 5, fill: '#f8fafc', stroke: '#f43f5e', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="POSITIVO_NETO"
                    stroke="#10b981"
                    fill="url(#gradPosFill)"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4, fill: '#10b981', stroke: '#0B0F19', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING CLIMA & EMPATÍA POR EJECUTIVO */}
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
                  className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-purple-400 focus:outline-none transition-all placeholder-gray-500"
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
                  onClick={() => setFiltroClima('todos')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroClima === 'todos' ? 'bg-white text-black border-white' : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos ({rankingData.length})
                </button>
                <button
                  onClick={() => setFiltroClima('positivo')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroClima === 'positivo' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                  }`}
                >
                  Balance Positivo
                </button>
                <button
                  onClick={() => setFiltroClima('contencion')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroClima === 'contencion' ? 'bg-blue-500 text-white border-blue-400' : 'bg-[#0B0F19] text-blue-400 border-blue-500/30 hover:bg-blue-500/10'
                  }`}
                >
                  Alta Contención
                </button>
                <button
                  onClick={() => setFiltroClima('tenso')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroClima === 'tenso' ? 'bg-rose-500 text-white border-rose-400' : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                  }`}
                >
                  Alta Tensión (&ge;8%)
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
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    9 Señales
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('clusters')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'clusters'
                        ? 'bg-pink-500/20 text-pink-300 border border-pink-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Dimensiones (4)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('posturas')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'posturas'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Posturas 100% (4)
                  </button>
                </div>
              </div>

              {rankingViewMode !== 'posturas' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Dimensión:</span>
                  <button
                    type="button"
                    onClick={() => setRankingCluster('todas')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-all ${
                      rankingCluster === 'todas'
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                    }`}
                  >
                    Todas
                  </button>
                  {EMO_CLUSTERS.map(c => (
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
              )}
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Ejecutivos por ${
              rankingViewMode === 'posturas' ? 'Postura' : rankingViewMode === 'clusters' ? 'Dimensión' : 'Señal Emocional'
            }`}
            subtitleNoun={
              rankingViewMode === 'posturas' ? 'posturas conversacionales' : rankingViewMode === 'clusters' ? 'dimensiones emocionales' : 'señales emocionales'
            }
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
            topPresetLabel="Mejor Balance (5)"
            bottomPresetLabel="Menor Balance (5)"
            formatScore={(exec) => {
              const b = Number(exec?.BALANCE || 0);
              return b >= 0 ? `+${b.toFixed(1)}` : b.toFixed(1);
            }}
            decimals={1}
            fixedDomain={rankingViewMode === 'posturas' ? [0, 100] : null}
          />

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[54px]" />
                  <col className="w-[200px]" />
                  <col className="w-[68px]" />
                  <col className="w-[78px]" />
                  <col className="w-[78px]" />
                  {rankingColumns.map(col => (
                    <col key={`col-${col.key}`} className="w-[82px]" />
                  ))}
                  <col className="w-[138px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th
                      onClick={() => toggleRankingSort('BALANCE')}
                      title="Ordenar por Balance Emocional Neto"
                      className="py-3.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 cursor-pointer hover:text-white select-none"
                    >
                      Rank
                    </th>
                    <th className="py-3.5 px-3 sticky left-[54px] z-20 bg-[#0B0F19] border-r border-white/10">
                      Ejecutivo
                    </th>
                    <th
                      onClick={() => toggleRankingSort('total_gestiones')}
                      className="py-3.5 px-1.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Gest. {rankingSort.key === 'total_gestiones' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('BALANCE')}
                      title="Balance Neto = Positiva (Colaboración + Alivio) - Tensión"
                      className="py-3.5 px-1.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Balance {rankingSort.key === 'BALANCE' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('TASA_CONTENCION')}
                      title="% de llamadas con tensión en que el ejecutivo aplicó empatía"
                      className="py-3.5 px-1.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap text-blue-300"
                    >
                      Contenc. {rankingSort.key === 'TASA_CONTENCION' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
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
                            <span className="text-purple-400 text-[9px] shrink-0">{rankingSort.dir === 'desc' ? '▼' : '▲'}</span>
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
                      <td colSpan={6 + rankingColumns.length} className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking de clima conversacional...' : 'No se encontraron ejecutivos con el filtro aplicado.'}
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const bal = Number(exec.BALANCE || 0);
                      const tc = Number(exec.TASA_CONTENCION || 0);
                      const trueRank = rankByExec.get(exec.nombre_ejecutivo) || 0;

                      return (
                        <tr key={exec.nombre_ejecutivo} className="hover:bg-white/[0.04] transition-colors group">
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            <span className="text-gray-300 font-mono text-xs">{trueRank}°</span>
                          </td>

                          <td className="py-3 px-3 font-bold text-white group-hover:text-purple-400 transition-colors sticky left-[54px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.nombre_ejecutivo}
                          </td>

                          <td className="py-3 px-1.5 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-1.5 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono border ${
                              bal >= 0
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                : bal >= -3.5
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                            }`}>
                              {bal >= 0 ? `+${bal.toFixed(1)}` : bal.toFixed(1)}
                            </span>
                          </td>

                          <td className="py-3 px-1.5 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono border ${
                              tc >= 15
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/35'
                                : tc >= 5
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                : 'bg-white/5 text-gray-400 border-white/10'
                            }`}>
                              {tc.toFixed(1)}%
                            </span>
                          </td>

                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            const cellCls = col.isNeutral
                              ? 'text-sky-300'
                              : col.isPositive
                              ? (val >= 5 ? 'text-emerald-300 bg-emerald-500/[0.07]' : val >= 2 ? 'text-cyan-300 bg-cyan-500/[0.04]' : 'text-gray-400')
                              : (val >= 4 ? 'text-rose-300 bg-rose-500/[0.07]' : val >= 1.5 ? 'text-amber-300 bg-amber-500/[0.05]' : 'text-gray-400');
                            return (
                              <td
                                key={col.key}
                                title={`${exec.nombre_ejecutivo} · ${col.fullLabel}: ${val.toFixed(2)}%`}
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
                                className="px-2 py-1.5 rounded-xl bg-[#0B0F19] text-purple-400 hover:text-white hover:bg-purple-600 border border-purple-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <AppleEmoji emoji="🎭" className="w-3.5 h-3.5" />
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
              <h3 className="text-lg font-black text-white uppercase">Clima Conversacional por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Balance neto, tasa de contención empática y señales conductuales por mandante (CD + CP)</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('variables')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'variables'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  9 Señales
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('clusters')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'clusters'
                      ? 'bg-pink-500/20 text-pink-300 border border-pink-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Dimensiones (4)
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('posturas')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'posturas'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Posturas 100% (4)
                </button>
              </div>
              <span className="text-xs font-black text-purple-400 bg-purple-500/10 border border-purple-500/30 px-3 py-1.5 rounded-xl">
                {carterasData.length} Carteras Auditadas
              </span>
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Carteras por ${
              rankingViewMode === 'posturas' ? 'Postura' : rankingViewMode === 'clusters' ? 'Dimensión' : 'Señal Emocional'
            }`}
            subtitleNoun={
              rankingViewMode === 'posturas' ? 'posturas conversacionales' : rankingViewMode === 'clusters' ? 'dimensiones emocionales' : 'señales emocionales'
            }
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
            topPresetLabel="Mejor Balance (5)"
            bottomPresetLabel="Menor Balance (5)"
            formatScore={(c) => {
              const b = Number(c?.BALANCE || 0);
              return b >= 0 ? `+${b.toFixed(1)}` : b.toFixed(1);
            }}
            decimals={1}
            fixedDomain={rankingViewMode === 'posturas' ? [0, 100] : null}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasData.map((cartera) => {
              const alivio = Number(cartera.ALIVIO || 0);
              const colab = Number(cartera.COLABORACION || 0);
              const emp = Number(cartera.EMPATIA_EJEC || 0);
              const sat = Number(cartera.SATURACION || 0);
              const balance = Number(cartera.BALANCE ?? 0);
              const tc = Number(cartera.TASA_CONTENCION || 0);
              const gestiones = Number(cartera.total_gestiones || 0);

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-purple-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🏢" className="w-6 h-6" /></span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-purple-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString('es-CL')} gestiones (CD+CP)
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
                          balance >= 0 ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30' :
                          balance >= -3.5 ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30' :
                          'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                        }`}>
                          {balance >= 0 ? 'Favorable' : balance >= -3.5 ? 'Moderado' : 'Fricción Alta'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Balance Neto</span>
                      <span className={`text-2xl font-black font-mono ${balance >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {balance >= 0 ? `+${balance.toFixed(2)}` : balance.toFixed(2)} pts
                      </span>
                    </div>

                    <div className="space-y-2 mb-4">
                      {[
                        { label: '🤝 Colaboración + Alivio', val: colab + alivio, bar: 'bg-emerald-400', text: 'text-emerald-300', mult: 10 },
                        { label: '💬 Empatía Ejecutivo', val: emp, bar: 'bg-blue-400', text: 'text-blue-300', mult: 12 },
                        { label: '🔁 Saturación / Enojo', val: sat + Number(cartera.ENOJO || 0), bar: 'bg-rose-400', text: 'text-rose-300', mult: 12 }
                      ].map(b => (
                        <div key={b.label}>
                          <div className="flex justify-between text-[10px] font-bold mb-1">
                            <span className={b.text}>{b.label}</span>
                            <span className="text-white font-mono">{b.val.toFixed(2)}%</span>
                          </div>
                          <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                            <div className={`h-full ${b.bar}`} style={{ width: `${Math.min(b.val * b.mult, 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-400 flex justify-between">
                    <span>Postura Colab: <b className="text-emerald-300">{Number(cartera.POSTURA_COLAB || 0).toFixed(1)}%</b></span>
                    <span>Contención: <b className="text-blue-300">{tc.toFixed(1)}%</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° CLIMA & EMPATÍA (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-purple-500/40 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl shrink-0">
                <AppleEmoji emoji="🎭" className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">
                  Ficha 360° de Clima &amp; Contención Empática
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones (CD+CP): <b className="text-white font-mono">{Number(selectedExecutive.total_gestiones || 0).toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Balance Neto: <b className={`font-mono text-sm ${Number(selectedExecutive.BALANCE || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{Number(selectedExecutive.BALANCE || 0) >= 0 ? '+' : ''}{Number(selectedExecutive.BALANCE || 0).toFixed(2)} pts</b></span>
                  <span>•</span>
                  <span>Contención en Tensión: <b className="text-blue-400 font-mono text-sm">{Number(selectedExecutive.TASA_CONTENCION || 0).toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
              {POSTURAS_META.map(p => (
                <div key={p.key} className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.label}
                  </div>
                  <div className="text-lg font-black font-mono text-white mt-1">
                    {Number(selectedExecutive[p.key] || 0).toFixed(1)}%
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-6">
              {EMO_ORDER.map(k => {
                const m = EMO_META[k];
                return (
                  <div key={k} className="bg-[#0B0F19] p-3 rounded-xl border border-white/10 flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-gray-400 font-bold uppercase truncate pr-1">{m.shortName}</span>
                      <AppleEmoji emoji={m.icon} className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="text-base font-black font-mono text-white mt-1">{Number(selectedExecutive[k] || 0).toFixed(2)}%</span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Guía de empatía, manejo de saturación y apertura hacia acuerdos
              </span>
              <button
                onClick={() => copiarPautaEmocional(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-purple-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta de Clima
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-purple-600 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta de clima copiada al portapapeles
        </div>,
        document.body
      )}

      <VariableDetalleModal
        isOpen={varDetalleModal.open}
        onClose={() => setVarDetalleModal(prev => ({ ...prev, open: false }))}
        variable={varDetalleModal.variable}
        modulo="emocion"
        title={varDetalleModal.title}
        subtitle={varDetalleModal.subtitle}
        accentColor={varDetalleModal.color}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={empsSel}
        ejesSel={ejesSel}
        contSel={contSel}
      />
    </div>
  );
};

export default Emocional;
