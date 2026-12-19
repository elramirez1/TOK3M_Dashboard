import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import { exportEmocionPdf } from '../utils/emocionPdf';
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

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

const EMO_META = {
  ALIVIO: {
    name: 'Alivio / Distensión Positiva',
    shortName: 'Alivio',
    cluster: 'Experiencia Positiva',
    clusterShort: 'Positiva',
    clusterId: 'alivio',
    polarity: 'POSITIVA',
    icon: '😌',
    color: '#10b981',
    desc: 'Señales de tranquilidad, agradecimiento, conformidad o resolución constructiva durante la conversación.'
  },
  PREOCUPACION: {
    name: 'Preocupación / Tensión Financiera',
    shortName: 'Preocupación',
    cluster: 'Ansiedad & Presión',
    clusterShort: 'Ansiedad',
    clusterId: 'ansiedad',
    polarity: 'TENSIÓN',
    icon: '😟',
    color: '#f59e0b',
    desc: 'Expresión de aprieto económico, inquietud por no poder cumplir o duda frente al monto adeudado.'
  },
  TRISTEZA: {
    name: 'Tristeza / Vulnerabilidad',
    shortName: 'Tristeza',
    cluster: 'Vulnerabilidad & Aflicción',
    clusterShort: 'Vulnerab.',
    clusterId: 'vulnerabilidad',
    polarity: 'TENSIÓN',
    icon: '😔',
    color: '#8b5cf6',
    desc: 'Desánimo, congoja o afectación personal asociada a enfermedad, duelo o dificultades familiares graves.'
  },
  ENOJO: {
    name: 'Enojo / Frustración Directa',
    shortName: 'Enojo',
    cluster: 'Fricción & Enojo',
    clusterShort: 'Fricción',
    clusterId: 'friccion',
    polarity: 'CRÍTICA',
    icon: '😠',
    color: '#ef4444',
    desc: 'Irritación, molestia explícita, impaciencia o reclamo acalorado por insistencia de cobranza.'
  },
  MIEDO: {
    name: 'Miedo / Temor a Consecuencias',
    shortName: 'Miedo',
    cluster: 'Ansiedad & Presión',
    clusterShort: 'Ansiedad',
    clusterId: 'ansiedad',
    polarity: 'TENSIÓN',
    icon: '😨',
    color: '#ec4899',
    desc: 'Temor frente a eventuales acciones judiciales, embargo, reporte comercial o pérdida de bienes.'
  }
};

const EMO_ORDER = ['ALIVIO', 'PREOCUPACION', 'TRISTEZA', 'ENOJO', 'MIEDO'];

const EMO_CLUSTERS = [
  { id: 'alivio', label: 'Experiencia Positiva', short: 'Positiva', sublabel: 'Alivio, tranquilidad, cortesía y recepción favorable', color: '#10b981', textCls: 'text-emerald-400', vars: ['ALIVIO'], isPositive: true },
  { id: 'ansiedad', label: 'Ansiedad & Presión', short: 'Ansiedad', sublabel: 'Preocupación por liquidez y miedo a consecuencias', color: '#f59e0b', textCls: 'text-amber-400', vars: ['PREOCUPACION', 'MIEDO'], isPositive: false },
  { id: 'vulnerabilidad', label: 'Vulnerabilidad & Aflicción', short: 'Vulnerab.', sublabel: 'Tristeza por salud, duelo o crisis personal', color: '#8b5cf6', textCls: 'text-purple-400', vars: ['TRISTEZA'], isPositive: false },
  { id: 'friccion', label: 'Fricción & Enojo', short: 'Fricción', sublabel: 'Enojo, molestia verbal y choque comunicacional', color: '#ef4444', textCls: 'text-rose-400', vars: ['ENOJO'], isPositive: false }
];

const calcExecEmoCluster = (exec, vars) => {
  if (!exec || !vars.length) return 0;
  const sum = vars.reduce((acc, k) => acc + Number(exec[k] || 0), 0);
  return Number((sum / vars.length).toFixed(2));
};

const EmoRadialGauge = ({ label, sublabel, value, color, active, isPositive, onClick }) => {
  const num = Number(value || 0);
  const cap = isPositive ? 50 : 10;
  const visualPct = Math.min(100, Math.max(0, (num / cap) * 100));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (visualPct / 100) * c;

  const badge = isPositive
    ? (num >= 20 ? { txt: 'Favorable', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
      : num >= 8 ? { txt: 'Moderado', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' }
      : { txt: 'Bajo', cls: 'bg-white/5 text-gray-300 border-white/15' })
    : (num >= 3 ? { txt: 'Alto', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
      : num >= 1.2 ? { txt: 'Atención', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' }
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
        <p className="text-[10px] text-gray-400 mb-2 font-medium">{meta.cluster || 'Análisis Emocional'}</p>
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
    const raw = String(payload[0].payload?.fecha || '');
    const fechaFmt = raw.length === 8 ? `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}` : raw;
    const val = Number(payload[0].value || 0);
    const estado = val >= 30 ? { txt: 'ALTA EXPRESIVIDAD', cls: 'text-purple-400' } : val >= 15 ? { txt: 'MEDIA', cls: 'text-pink-400' } : { txt: 'BAJA', cls: 'text-gray-300' };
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
  const [filtroClima, setFiltroClima] = useState('todos'); // 'todos' | 'positivo' | 'tenso'
  const [rankingViewMode, setRankingViewMode] = useState('variables'); // 'variables' | 'clusters'
  const [rankingCluster, setRankingCluster] = useState('todas');
  const [rankingSort, setRankingSort] = useState({ key: 'FINAL', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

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

        const [rankRes, cartRes, kpiRes] = await Promise.all([
          api.get(`/emocion/ranking?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/emocion/carteras?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/calidad/resumen-kpi?${params.toString()}`).catch(() => ({ data: null }))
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

  const variablesEmocion = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    const byKey = new Map(data.filter(d => d.item !== 'FINAL' && EMO_META[d.item]).map(d => [d.item, d]));
    return EMO_ORDER.map(k => byKey.get(k)).filter(Boolean);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalFinal = datoFinal ? Number(Number(datoFinal.promedio).toFixed(1)) : 0;

  const { alivioScore, tensionScore } = useMemo(() => {
    const mapa = {};
    variablesEmocion.forEach(v => { mapa[v.item] = Number(v.promedio || 0); });
    const alivio = Number((mapa.ALIVIO || 0).toFixed(1));
    const tension = Number(((mapa.PREOCUPACION || 0) + (mapa.TRISTEZA || 0) + (mapa.ENOJO || 0) + (mapa.MIEDO || 0)).toFixed(1));
    return { alivioScore: alivio, tensionScore: tension };
  }, [variablesEmocion]);

  const tasasPorCluster = useMemo(() => {
    const mapa = {};
    variablesEmocion.forEach(v => { mapa[v.item] = Number(v.promedio || 0); });
    const out = {};
    EMO_CLUSTERS.forEach(c => {
      const sum = c.vars.reduce((acc, k) => acc + (mapa[k] || 0), 0);
      out[c.id] = Number(sum.toFixed(2));
    });
    return out;
  }, [variablesEmocion]);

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
      return { series: [], yMin: 0, yMax: 40, off30: 0.25, off15: 0.62, altas: 0, medias: 0, bajas: 0, minVal: 0, maxVal: 0 };
    }
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const yMin = Math.max(0, Math.floor(minVal - 2));
    const yMax = Math.max(35, Math.ceil(maxVal + 4));
    const span = Math.max(1, yMax - yMin);
    const clamp01 = v => Math.max(0, Math.min(1, v));

    return {
      series,
      yMin,
      yMax,
      off30: clamp01((yMax - 30) / span),
      off15: clamp01((yMax - 15) / span),
      altas: vals.filter(v => v >= 30).length,
      medias: vals.filter(v => v >= 15 && v < 30).length,
      bajas: vals.filter(v => v < 15).length,
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1))
    };
  }, [evolucion]);

  const rankingColumns = useMemo(() => {
    if (rankingViewMode === 'clusters') {
      const clusters = rankingCluster === 'todas'
        ? EMO_CLUSTERS
        : EMO_CLUSTERS.filter(c => c.id === rankingCluster);
      return clusters.map(c => ({
        key: `EMOC_${c.id}`,
        label: c.short,
        fullLabel: c.label,
        clusterShort: `${c.vars.length} em.`,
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
        isPositive: k === 'ALIVIO',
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
      const diff = Number(b.ALIVIO || 0) - Number(a.ALIVIO || 0);
      if (diff !== 0) return diff;
      return Number(b.FINAL || 0) - Number(a.FINAL || 0);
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
    if (filtroClima === 'positivo') {
      result = result.filter(r => Number(r.ALIVIO || 0) >= 15);
    } else if (filtroClima === 'tenso') {
      result = result.filter(r => (Number(r.ENOJO || 0) + Number(r.MIEDO || 0) + Number(r.PREOCUPACION || 0) + Number(r.TRISTEZA || 0)) >= 4);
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

  const exportarCSV = useCallback(() => {
    if (!rankingData.length) return;
    const headers = ['Ranking Alivio', 'Ejecutivo', 'Gestiones', 'Carga Emocional %', ...EMO_ORDER];
    const rows = rankingData.map((e, idx) => [
      idx + 1,
      `"${e.nombre_ejecutivo}"`,
      e.total_gestiones,
      `${e.FINAL}%`,
      ...EMO_ORDER.map(k => `${Number(e[k] || 0).toFixed(2)}%`)
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Analisis_Emocional_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingData]);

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
      const clusterTxt = clusterFiltro === 'todas' ? 'Todos (4 Dimensiones)' : EMO_CLUSTERS.find(c => c.id === clusterFiltro)?.label || clusterFiltro;
      const muestraTxt = resumenKpi?.total_casos
        ? `${Number(resumenKpi.total_casos).toLocaleString('es-CL')} casos${resumenKpi.duracion_total_seg ? ` · ${formatDurTotal(resumenKpi.duracion_total_seg)}` : ''}`
        : `${rankingData.length} ejecutivos en ranking`;
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', empsSel?.length ? empsSel.join(', ') : 'Todas las carteras'],
        ['Tipo de Contacto', contSel?.length ? contSel.join(', ') : 'Todos (CI, CD, CP)'],
        ['Muestra Auditada', ejesSel?.length ? `${ejesSel.length} ejec. · ${muestraTxt}` : muestraTxt],
        ['Balance Emocional', `Alivio: ${alivioScore}% vs Tensión: ${tensionScore}% · Vista: ${clusterTxt}`],
        ['Expresividad Global', `${totalFinal}%`]
      ];
      await exportEmocionPdf({
        refs: { kpisRef, matrizRef, cardsRef, evolucionRef },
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
  }, [exportingPdf, tab, clusterFiltro, resumenKpi, rankingData.length, fechaInicio, fechaFin, empsSel, contSel, ejesSel, alivioScore, tensionScore, totalFinal, rankingFiltrado, rankingColumns, rankByExec]);

  const copiarPautaEmocional = useCallback((exec) => {
    if (!exec) return;
    const tension = (Number(exec.ENOJO || 0) + Number(exec.MIEDO || 0) + Number(exec.PREOCUPACION || 0) + Number(exec.TRISTEZA || 0)).toFixed(2);
    const texto = `PAUTA DE INTELIGENCIA EMOCIONAL & TRATO - TOK3M
EJECUTIVO: ${exec.nombre_ejecutivo}
EXPRESIVIDAD EMOCIONAL: ${exec.FINAL}% | GESTIONES: ${Number(exec.total_gestiones || 0).toLocaleString()}

🎭 PERFIL AFECTIVO EN CARTERA:
  • Alivio / Distensión Positiva: ${Number(exec.ALIVIO || 0).toFixed(2)}%
  • Preocupación Financiera: ${Number(exec.PREOCUPACION || 0).toFixed(2)}%
  • Tristeza / Vulnerabilidad: ${Number(exec.TRISTEZA || 0).toFixed(2)}%
  • Enojo / Fricción: ${Number(exec.ENOJO || 0).toFixed(2)}%
  • Miedo / Temor: ${Number(exec.MIEDO || 0).toFixed(2)}%
  • Carga de Tensión Acumulada: ${tension}%

💡 RECOMENDACIÓN DE COMUNICACIÓN EMPÁTICA:
  1. Validar emocionalmente la situación antes de exigir fecha de pago cuando predomina preocupación o tristeza.
  2. Mantener tono calmo y pausado ante señales de enojo o miedo, transformando la llamada hacia un cierre con alivio.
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
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">No hay datos emocionales disponibles</p>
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
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-pink-400">Emotional Analytics &amp; Sentiment</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-500/10 text-purple-300 border border-purple-500/30">
                5 SEÑALES AFECTIVAS
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Análisis Emocional &amp; Clima Conversacional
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
              <span>Emociones &amp; Balance</span>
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
            onClick={exportarCSV}
            title="Descargar reporte emocional en CSV"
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

      {/* 4 MACRO KPI CARDS NO REDUNDANTES */}
      {(() => {
        const totalCasos = Number(resumenKpi?.total_casos || 0);
        const cp = Number(resumenKpi?.casos_cp || 0);
        const cd = Number(resumenKpi?.casos_cd || 0);
        const ci = Number(resumenKpi?.casos_ci || 0);
        const pctOf = (n) => (totalCasos > 0 ? Math.round((n * 100) / totalCasos) : 0);
        const diasCount = Number(resumenKpi?.dias_count || 0);
        const promDiario = diasCount > 0 ? Math.round(totalCasos / diasCount) : 0;
        const conAudioTotal = Number(resumenKpi?.con_audio_total || 0);
        const cortesAbruptos = Number(resumenKpi?.cortes_abruptos || 0);
        const cortesPct = conAudioTotal > 0 ? ((cortesAbruptos * 100) / conAudioTotal).toFixed(1) : null;

        return (
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: EXPRESIVIDAD Y BALANCE POSITIVO vs TENSIÓN */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-purple-500/40 transition-all">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl group-hover:bg-purple-500/10 transition-all pointer-events-none" />
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Expresividad Global</span>
                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                  alivioScore >= tensionScore * 2
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                }`}>
                  {alivioScore >= tensionScore * 2 ? 'Clima Positivo' : 'Tensión Mixta'}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-4xl sm:text-5xl font-black text-white font-mono leading-none">{totalFinal}%</span>
                <span className="text-[10px] text-gray-400 font-bold">5 señales</span>
              </div>
              <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-2">
                <div
                  className="h-full rounded-full transition-all duration-1000 bg-gradient-to-r from-pink-500 to-purple-400"
                  style={{ width: `${Math.min(totalFinal, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] font-bold">
                <span className="text-emerald-300 font-mono">Alivio: {alivioScore}%</span>
                <span className="text-rose-300 font-mono">Tensión: {tensionScore}%</span>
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
                  CD {pctOf(cd)}%
                </span>
                <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/25 font-mono">
                  CI {pctOf(ci)}%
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
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-pink-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-pink-400">Alcance &amp; Cobertura</span>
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
                  <span className="text-2xl sm:text-3xl font-black text-pink-300 font-mono leading-none">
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
      {/* SUB-TAB 1: EMOCIONES & BALANCE */}
      {/* ========================================================================= */}
      {tab === 'emociones' && (
        <div className="space-y-6">
          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse"></span>
                      Matriz Comparativa de Sentimientos
                    </h3>
                    {clusterFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setClusterFiltro('todas')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-purple-500/15 text-purple-300 border border-purple-400/40 hover:bg-purple-500/25 cursor-pointer transition-all"
                      >
                        Ver todas (5) ✕
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium mt-0.5">Presencia porcentual por emoción detectada durante la gestión telefónica</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-400"></span> Positiva (Alivio)</span>
                  <span className="flex items-center gap-1.5 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400"></span> 2% Tensión Base</span>
                  <span className="flex items-center gap-1.5 text-rose-400"><span className="w-2.5 h-0.5 bg-rose-400"></span> 10% Referencia Alta</span>
                </div>
              </div>

              <div className="h-[290px] md:h-[330px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={variablesFiltradas}
                    margin={{ top: 24, bottom: 38, left: -16, right: 16 }}
                    barCategoryGap="22%"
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
                      height={54}
                      tickFormatter={val => EMO_META[val]?.shortName || val}
                    />
                    <YAxis
                      domain={[0, (dataMax) => Math.max(15, Math.ceil(dataMax + 3))]}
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
                      label={{ value: '2% Tensión Base', fill: '#fbbf24', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <ReferenceLine
                      y={10}
                      ifOverflow="extendDomain"
                      stroke="#a855f7"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{ value: '10% Alta Expresión', fill: '#c084fc', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <Bar dataKey="promedio" radius={[6, 6, 0, 0]} maxBarSize={48} isAnimationActive={false}>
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
                  <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Alivio</span>
                  <span className="flex items-center gap-1.5 text-amber-400 font-bold"><span className="w-2 h-2 rounded-full bg-amber-500"></span> Preocupación</span>
                  <span className="flex items-center gap-1.5 text-purple-400 font-bold"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Tristeza</span>
                  <span className="flex items-center gap-1.5 text-rose-400 font-bold"><span className="w-2 h-2 rounded-full bg-red-500"></span> Enojo</span>
                  <span className="flex items-center gap-1.5 text-pink-400 font-bold"><span className="w-2 h-2 rounded-full bg-pink-500"></span> Miedo</span>
                </div>
                <span className="text-[10px] text-gray-500">Ideal operativo: maximizar Alivio y contener Enojo / Miedo</span>
              </div>
            </div>

            {/* RADIALES POR DIMENSIÓN EMOCIONAL */}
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

          {/* GRID DE LAS 5 TARJETAS INDIVIDUALES */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="🧠" className="w-4 h-4" /> Desglose Individual y Curva Diaria ({variablesFiltradas.length} Emociones)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Verde para Alivio positivo · Ámbar/Rojo cuando las señales de tensión superan niveles base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = EMO_META[variable.item] || { name: variable.item, cluster: 'Emoción', polarity: 'TENSIÓN', icon: '🎭', color: '#a855f7' };
                const score = Number(variable.promedio || 0);
                const isPos = meta.polarity === 'POSITIVA';

                const statusCardStyle = isPos
                  ? 'bg-gradient-to-br from-emerald-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-emerald-500/35 hover:border-emerald-400/60 shadow-[0_12px_30px_rgba(16,185,129,0.10)]'
                  : score >= 3.0
                  ? 'bg-gradient-to-br from-rose-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-rose-500/35 hover:border-rose-400/60 shadow-[0_12px_30px_rgba(244,63,94,0.10)]'
                  : score >= 1.2
                  ? 'bg-gradient-to-br from-amber-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-amber-500/30 hover:border-amber-400/55 shadow-[0_12px_30px_rgba(245,158,11,0.08)]'
                  : 'bg-gradient-to-br from-purple-500/[0.06] via-[#141d2f]/90 to-[#0d1527]/95 border-white/10 hover:border-white/25';

                const clusterTextClass = isPos ? 'text-emerald-300/90' : score >= 3 ? 'text-rose-300/90' : score >= 1.2 ? 'text-amber-300/85' : 'text-purple-300/80';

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
                            : score >= 3
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : score >= 1.2
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-white/5 text-gray-300 border border-white/15'
                        }`}>
                          {isPos ? 'Positiva' : score >= 3 ? 'Elevada' : score >= 1.2 ? 'Moderada' : 'Baja'}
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
                              width: `${Math.min(isPos ? score * 2 : score * 12, 100)}%`,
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
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BANNER FOOTER: EVOLUCIÓN SENTIMIENTO GENERAL */}
          <div ref={evolucionRef} className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-purple-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse"></span>
                  Evolución Histórica del Clima Emocional
                </h4>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  Escala real ({evolucionHero.minVal}% – {evolucionHero.maxVal}%) con bandas de expresividad emocional
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-white/5 text-gray-300 border border-white/15">
                  Baja &lt;15%: {evolucionHero.bajas}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-pink-500/15 text-pink-300 border border-pink-500/30">
                  Media 15–29%: {evolucionHero.medias}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-purple-500/15 text-purple-300 border border-purple-500/35">
                  Alta &ge;30%: {evolucionHero.altas}d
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
                    <linearGradient id="gradEmoStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a855f7" />
                      <stop offset={`${evolucionHero.off30 * 100}%`} stopColor="#a855f7" />
                      <stop offset={`${evolucionHero.off30 * 100}%`} stopColor="#ec4899" />
                      <stop offset={`${evolucionHero.off15 * 100}%`} stopColor="#ec4899" />
                      <stop offset={`${evolucionHero.off15 * 100}%`} stopColor="#94a3b8" />
                      <stop offset="100%" stopColor="#94a3b8" />
                    </linearGradient>
                    <linearGradient id="gradEmoFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a855f7" stopOpacity={0.35} />
                      <stop offset={`${evolucionHero.off30 * 100}%`} stopColor="#a855f7" stopOpacity={0.2} />
                      <stop offset={`${evolucionHero.off15 * 100}%`} stopColor="#ec4899" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  {evolucionHero.yMax > 30 && (
                    <ReferenceArea y1={30} y2={evolucionHero.yMax} fill="#a855f7" fillOpacity={0.08} ifOverflow="extendDomain" />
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
                    y={15}
                    ifOverflow="extendDomain"
                    stroke="#ec4899"
                    strokeDasharray="4 4"
                    label={{ value: '15% Media', fill: '#f472b6', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <ReferenceLine
                    y={30}
                    ifOverflow="extendDomain"
                    stroke="#a855f7"
                    strokeDasharray="4 4"
                    label={{ value: '30% Alta', fill: '#c084fc', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="FINAL"
                    stroke="url(#gradEmoStroke)"
                    fill="url(#gradEmoFill)"
                    strokeWidth={3}
                    dot={evolucionHero.series.length <= 45 ? { r: 2.5, fill: '#f8fafc', strokeWidth: 1.5, stroke: '#0B0F19' } : false}
                    activeDot={{ r: 5, fill: '#f8fafc', stroke: '#a855f7', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING EMOCIONAL POR EJECUTIVO */}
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
                  Alto Alivio (&ge;15%)
                </button>
                <button
                  onClick={() => setFiltroClima('tenso')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroClima === 'tenso' ? 'bg-rose-500 text-white border-rose-400' : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                  }`}
                >
                  Alta Tensión (&ge;4%)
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
                    5 Emociones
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
                    Acortar a Dimensiones (4)
                  </button>
                </div>
              </div>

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
            </div>
          </div>

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[56px]" />
                  <col className="w-[210px]" />
                  <col className="w-[74px]" />
                  <col className="w-[86px]" />
                  {rankingColumns.map(col => (
                    <col key={`col-${col.key}`} />
                  ))}
                  <col className="w-[88px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th
                      onClick={() => toggleRankingSort('ALIVIO')}
                      title="Ordenar por experiencia positiva (Alivio)"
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
                      Expresiv. {rankingSort.key === 'FINAL' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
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
                      <td colSpan={5 + rankingColumns.length} className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking emocional...' : 'No se encontraron ejecutivos con el filtro aplicado.'}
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

                          <td className="py-3 px-3 font-bold text-white group-hover:text-purple-400 transition-colors sticky left-[56px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.nombre_ejecutivo}
                          </td>

                          <td className="py-3 px-2 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-2 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-black font-mono bg-purple-500/20 text-purple-300 border border-purple-500/35">
                              {tasa.toFixed(1)}%
                            </span>
                          </td>

                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            const cellCls = col.isPositive
                              ? (val >= 15 ? 'text-emerald-300 bg-emerald-500/[0.07]' : val >= 5 ? 'text-cyan-300 bg-cyan-500/[0.04]' : 'text-gray-400')
                              : (val >= 3 ? 'text-rose-300 bg-rose-500/[0.07]' : val >= 1.2 ? 'text-amber-300 bg-amber-500/[0.05]' : 'text-gray-400');
                            return (
                              <td
                                key={col.key}
                                title={`${exec.nombre_ejecutivo} · ${col.fullLabel}: ${val.toFixed(2)}%`}
                                className={`py-3 px-1.5 text-center font-mono text-[11px] font-bold border-l border-white/[0.04] whitespace-nowrap ${cellCls}`}
                              >
                                {val.toFixed(2)}%
                              </td>
                            );
                          })}

                          <td className="py-3 px-2 text-center border-l border-white/10 whitespace-nowrap">
                            <button
                              onClick={() => setSelectedExecutive(exec)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#0B0F19] text-purple-400 hover:text-white hover:bg-purple-600 border border-purple-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                            >
                              <AppleEmoji emoji="🎭" className="w-3.5 h-3.5" />
                              <span>Ficha</span>
                            </button>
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
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Clima Emocional por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Señales de alivio y tensión emocional segregadas por empresa contratante</p>
            </div>
            <span className="text-xs font-black text-purple-400 bg-purple-500/10 border border-purple-500/30 px-3 py-1 rounded-xl">
              {carterasData.length} Carteras Auditadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasData.map((cartera) => {
              const score = Number(cartera.FINAL || 0);
              const alivio = Number(cartera.ALIVIO || 0);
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
                            {gestiones.toLocaleString('es-CL')} gestiones evaluadas
                          </span>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        alivio >= 15 ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30' :
                        'bg-purple-500/10 text-purple-300 border border-purple-500/30'
                      }`}>
                        {alivio >= 15 ? 'Favorable' : 'Moderado'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Expresividad Global</span>
                      <span className="text-2xl font-black text-white font-mono">{score.toFixed(1)}%</span>
                    </div>

                    <div className="space-y-2 mb-4">
                      {[
                        { label: '😌 Alivio (Positiva)', val: alivio, bar: 'bg-emerald-400', text: 'text-emerald-300', mult: 2 },
                        { label: '😟 Preocupación', val: Number(cartera.PREOCUPACION || 0), bar: 'bg-amber-400', text: 'text-amber-300', mult: 10 },
                        { label: '😠 Enojo / Fricción', val: Number(cartera.ENOJO || 0), bar: 'bg-rose-400', text: 'text-rose-300', mult: 10 }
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

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-500 flex justify-between">
                    <span>Tristeza: <b className="text-gray-300">{Number(cartera.TRISTEZA || 0).toFixed(2)}%</b></span>
                    <span>Miedo: <b className="text-gray-300">{Number(cartera.MIEDO || 0).toFixed(2)}%</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° EMOCIONAL (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-purple-500/40 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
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
                  Ficha 360° de Clima Emocional
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones Auditadas: <b className="text-white font-mono">{Number(selectedExecutive.total_gestiones || 0).toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Expresividad Global: <b className="text-purple-400 font-mono text-sm">{Number(selectedExecutive.FINAL || 0).toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-6">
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
                Guía de empatía y manejo de clima emocional para coaching 1 a 1
              </span>
              <button
                onClick={() => copiarPautaEmocional(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-purple-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta Emocional
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-purple-600 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta emocional copiada al portapapeles
        </div>,
        document.body
      )}
    </div>
  );
};

export default Emocional;
