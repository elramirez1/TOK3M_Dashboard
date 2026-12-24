import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EjecutivosComparativaChart, { useEjecutivosCompare } from '../components/EjecutivosComparativaChart';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import VariableDetalleModal from '../components/VariableDetalleModal';
import { exportRiesgoPdf } from '../utils/riesgoPdf';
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

// 5 DIMENSIONES DE RIESGO: IDENTIDAD CROMÁTICA, CATEGORIZACIÓN Y SEVERIDAD REGULATORIA
const RISK_META = {
  INCUMPLIMIENTO: {
    name: 'Vulneración Ley de Cobranza',
    shortName: 'Incump. Ley',
    categoria: 'Legal & Regulatorio',
    catShort: 'Legal',
    catId: 'legal',
    severidad: 'CRÍTICA',
    severidadColor: 'text-rose-300 bg-rose-500/15 border-rose-500/40',
    icon: '🚫',
    color: '#f43f5e',
    fieldKey: 'incumplimiento',
    desc: 'Infracción a leyes 19.496 / 21.320: omisión de aviso de grabación, presiones indebidas o amenazas improcedentes.'
  },
  RECLAMO: {
    name: 'Reclamo Formal (SERNAC / CMF)',
    shortName: 'Reclamos',
    categoria: 'Legal & Regulatorio',
    catShort: 'Legal',
    catId: 'legal',
    severidad: 'ALTA',
    severidadColor: 'text-orange-300 bg-orange-500/15 border-orange-500/40',
    icon: '⚖️',
    color: '#f97316',
    fieldKey: 'reclamo',
    desc: 'Manifestación expresa de ingresar reclamos formales ante SERNAC, CMF, abogados o demandas por acoso.'
  },
  INSULTO: {
    name: 'Agresión / Insulto Verbal',
    shortName: 'Insultos',
    categoria: 'Convivencia & Conducta',
    catShort: 'Conducta',
    catId: 'conducta',
    severidad: 'CRÍTICA',
    severidadColor: 'text-red-300 bg-red-500/15 border-red-500/40',
    icon: '🤬',
    color: '#ef4444',
    fieldKey: 'insulto',
    desc: 'Detección de improperios, groserías, hostilidad manifiesta o faltas graves al respeto entre deudor y gestor.'
  },
  EQUIVOCADO: {
    name: 'Número Equivocado / Riesgo Datos',
    shortName: 'Equivocado',
    categoria: 'Seguridad de Datos',
    catShort: 'Datos',
    catId: 'datos',
    severidad: 'MEDIA',
    severidadColor: 'text-amber-300 bg-amber-500/15 border-amber-500/40',
    icon: '📞',
    color: '#eab308',
    fieldKey: 'equivocado',
    desc: 'El contacto declara no conocer al titular. Riesgo inminente de vulnerar secreto bancario si se divulga deuda.'
  },
  'YA PAGO': {
    name: 'Abono Previo / Cobro No Debido',
    shortName: 'Ya Pagó',
    categoria: 'Operacional & Pagos',
    catShort: 'Operac.',
    catId: 'operacional',
    severidad: 'MODERADA',
    severidadColor: 'text-purple-300 bg-purple-500/15 border-purple-500/40',
    icon: '💳',
    color: '#a855f7',
    fieldKey: 'ya_pago',
    desc: 'El deudor afirma haber pagado antes del llamado. Genera severa fricción comercial y riesgo de reclamo infundado.'
  }
};

const RISK_ORDER = ['INCUMPLIMIENTO', 'RECLAMO', 'INSULTO', 'EQUIVOCADO', 'YA PAGO'];

const RISK_CATEGORIES = [
  { id: 'legal', label: 'Legal & Regulatorio', short: 'Legal', sublabel: 'Incumplimiento Ley, Reclamos SERNAC/CMF', color: '#f97316', textCls: 'text-orange-400', vars: ['INCUMPLIMIENTO', 'RECLAMO'] },
  { id: 'conducta', label: 'Convivencia & Conducta', short: 'Conducta', sublabel: 'Agresión, improperios e insulto verbal', color: '#ef4444', textCls: 'text-rose-400', vars: ['INSULTO'] },
  { id: 'datos', label: 'Seguridad de Datos', short: 'Datos', sublabel: 'Número equivocado / terceros sin titular', color: '#eab308', textCls: 'text-amber-400', vars: ['EQUIVOCADO'] },
  { id: 'operacional', label: 'Operacional & Pagos', short: 'Operac.', sublabel: 'Abono previo no conciliado en sistema', color: '#a855f7', textCls: 'text-purple-400', vars: ['YA PAGO'] }
];

const calcExecRiskCategory = (exec, vars) => {
  if (!exec || !vars.length) return 0;
  const vals = vars.map(k => {
    const field = RISK_META[k]?.fieldKey;
    return Number(exec[field] || 0);
  });
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
};

const RiskRadialGauge = ({ label, sublabel, value, color, active, onClick }) => {
  const num = Number(value || 0);
  const visualPct = Math.min(100, Math.max(0, (num / 5) * 100));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (visualPct / 100) * c;
  const isCrit = num >= 5.0;
  const isMod = num >= 2.0 && num < 5.0;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-3 rounded-2xl border transition-all duration-200 flex items-center gap-3.5 cursor-pointer ${
        active
          ? 'bg-red-500/10 border-red-400/60 shadow-[0_0_20px_rgba(239,68,68,0.18)]'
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
              isCrit
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : isMod
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {isCrit ? 'Crítico' : isMod ? 'Atención' : 'Bajo'}
          </span>
        </div>
        <p className="text-[10px] text-gray-400 mt-0.5 leading-snug whitespace-normal break-words">{sublabel}</p>
      </div>
    </button>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = RISK_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-red-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center justify-center"><AppleEmoji emoji={meta.icon || '🚨'} className="w-4 h-4" /></span>
          <span className="text-white text-xs font-black uppercase tracking-wider">{meta.name || label}</span>
        </div>
        <p className="text-[10px] text-gray-400 mb-2 font-medium">{meta.categoria || 'Matriz de Riesgo'}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-white font-mono">{Number(payload[0].value).toFixed(2)}%</span>
          <span className="text-[10px] text-red-400 font-bold uppercase tracking-widest">Tasa de Incidencia</span>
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
    const estado = val >= 5.0 ? { txt: 'CRÍTICO', cls: 'text-rose-400' } : val >= 2.0 ? { txt: 'ATENCIÓN', cls: 'text-amber-400' } : { txt: 'CONTROLADO', cls: 'text-emerald-400' };
    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-xl shadow-2xl backdrop-blur-xl">
        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Fecha {fechaFmt}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-black text-white font-mono">{val.toFixed(2)}%</span>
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
        <p className="text-sm font-black font-mono" style={{ color: itemColor || '#ef4444' }}>
          {Number(val).toFixed(2)}%
        </p>
      </div>
    );
  }
  return null;
};

const Riesgo = ({ data, evolucion = [], datosCubo = [], fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [] }) => {
  const [tab, setTab] = useState('matriz'); // 'matriz' | 'ranking' | 'carteras'
  const [catFiltro, setCatFiltro] = useState('todas');
  const [rankingApi, setRankingApi] = useState([]);
  const [carterasApi, setCarterasApi] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [resumenKpi, setResumenKpi] = useState(null);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroSeveridad, setFiltroSeveridad] = useState('todos'); // 'todos' | 'critico' | 'moderado' | 'seguro'
  const [rankingViewMode, setRankingViewMode] = useState('variables'); // 'variables' | 'categorias'
  const [rankingCat, setRankingCat] = useState('todas');
  const [rankingSort, setRankingSort] = useState({ key: 'tasa_riesgo', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [evidenciaModal, setEvidenciaModal] = useState({ open: false, tipo: 'FINAL', title: '', subtitle: '', emps: null, ejes: null });
  const [varDetalleModal, setVarDetalleModal] = useState({ open: false, variable: '', title: '', subtitle: '', color: '#ef4444' });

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

  // CARGAR RANKING, CARTERAS Y KPI OPERATIVOS DESDE EL BACKEND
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
          api.get(`/riesgo/ranking?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/riesgo/carteras?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/calidad/resumen-kpi?${params.toString()}`).catch(() => ({ data: null }))
        ]);

        if (isMounted) {
          setRankingApi(rankRes.data || []);
          setCarterasApi(cartRes.data || []);
          if (kpiRes.data) setResumenKpi(kpiRes.data);
        }
      } catch (err) {
        console.error('Error al cargar ranking y carteras de riesgo:', err);
      } finally {
        if (isMounted) setLoadingExtras(false);
      }
    };

    fetchExtras();
    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  // EXTRACCIÓN EN ORDEN LÓGICO
  const variablesRiesgo = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    const byKey = new Map(data.filter(d => d.item !== 'FINAL' && RISK_META[d.item]).map(d => [d.item, d]));
    return RISK_ORDER.map(k => byKey.get(k)).filter(Boolean);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalRiesgoGlobal = datoFinal ? Number(Number(datoFinal.promedio).toFixed(2)) : 0;

  // TASAS POR CATEGORÍA (RADIALES)
  const tasasPorCategoria = useMemo(() => {
    const mapa = {};
    variablesRiesgo.forEach(v => { mapa[v.item] = Number(v.promedio || 0); });
    return {
      legal: Number((((mapa.INCUMPLIMIENTO || 0) + (mapa.RECLAMO || 0)) / 2).toFixed(2)),
      conducta: Number((mapa.INSULTO || 0).toFixed(2)),
      datos: Number((mapa.EQUIVOCADO || 0).toFixed(2)),
      operacional: Number((mapa['YA PAGO'] || 0).toFixed(2))
    };
  }, [variablesRiesgo]);

  // VARIABLES FILTRADAS POR CATEGORÍA
  const variablesFiltradas = useMemo(() => {
    if (catFiltro === 'todas') return variablesRiesgo;
    return variablesRiesgo.filter(v => RISK_META[v.item]?.catId === catFiltro);
  }, [variablesRiesgo, catFiltro]);

  // SUBMUESTREO DE EVOLUCIÓN PARA SPARKLINES
  const evolucionSpark = useMemo(() => {
    if (!Array.isArray(evolucion) || evolucion.length <= 75) return evolucion || [];
    const step = Math.ceil(evolucion.length / 75);
    const sampled = evolucion.filter((_, i) => i % step === 0);
    const last = evolucion[evolucion.length - 1];
    if (sampled[sampled.length - 1] !== last) sampled.push(last);
    return sampled;
  }, [evolucion]);

  // SERIE Y BANDAS DINÁMICAS PARA TENDENCIA GLOBAL DE RIESGO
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
      return { series: [], yMin: 0, yMax: 10, off5: 0.5, off2: 0.8, criticos: 0, atencion: 0, controlados: 0, minVal: 0, maxVal: 0 };
    }
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const yMin = Math.max(0, Math.floor(minVal));
    const yMax = Math.max(6, Math.ceil(maxVal + 1));
    const span = Math.max(1, yMax - yMin);
    const clamp01 = v => Math.max(0, Math.min(1, v));

    return {
      series,
      yMin,
      yMax,
      off5: clamp01((yMax - 5.0) / span),
      off2: clamp01((yMax - 2.0) / span),
      criticos: vals.filter(v => v >= 5.0).length,
      atencion: vals.filter(v => v >= 2.0 && v < 5.0).length,
      controlados: vals.filter(v => v < 2.0).length,
      minVal: Number(minVal.toFixed(2)),
      maxVal: Number(maxVal.toFixed(2))
    };
  }, [evolucion]);

  // RANKING DE EJECUTIVOS (PRIORIDAD API /RIESGO/RANKING; FALLBACK CUBO)
  const rankingEjecutivos = useMemo(() => {
    if (rankingApi && rankingApi.length > 0) return rankingApi;
    if (!datosCubo || datosCubo.length === 0) return [];

    const mapa = new Map();
    datosCubo.forEach(row => {
      const nombre = row.ejecutivo || 'SIN NOMBRE';
      if (!mapa.has(nombre)) {
        mapa.set(nombre, {
          nombre_ejecutivo: nombre,
          total_gestiones: 0,
          tiene_riesgo: 0,
          risk_insulto: 0,
          risk_reclamo: 0,
          risk_incumplimiento: 0,
          risk_equivocado: 0,
          risk_ya_pago: 0
        });
      }
      const item = mapa.get(nombre);
      const g = Number(row.total_gestiones || 0);
      item.total_gestiones += g;
      item.tiene_riesgo += Number(row.tiene_riesgo || 0);
      item.risk_insulto += Number(row.risk_insulto || 0) * g;
      item.risk_reclamo += Number(row.risk_reclamo || 0) * g;
      item.risk_incumplimiento += Number(row.risk_incumplimiento || 0) * g;
      item.risk_equivocado += Number(row.risk_equivocado || 0) * g;
      item.risk_ya_pago += Number(row.risk_ya_pago || 0) * g;
    });

    return Array.from(mapa.values()).map(e => {
      const gest = Math.max(1, e.total_gestiones);
      return {
        nombre_ejecutivo: e.nombre_ejecutivo,
        total_gestiones: e.total_gestiones,
        tiene_riesgo: e.tiene_riesgo,
        tasa_riesgo: Number(((e.tiene_riesgo / gest) * 100).toFixed(2)),
        insulto: Number((e.risk_insulto / gest).toFixed(2)),
        reclamo: Number((e.risk_reclamo / gest).toFixed(2)),
        incumplimiento: Number((e.risk_incumplimiento / gest).toFixed(2)),
        equivocado: Number((e.risk_equivocado / gest).toFixed(2)),
        ya_pago: Number((e.risk_ya_pago / gest).toFixed(2))
      };
    }).sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
  }, [rankingApi, datosCubo]);

  // EXPOSICIÓN POR CARTERA / MANDANTE
  const carterasRiesgo = useMemo(() => {
    if (carterasApi && carterasApi.length > 0) return carterasApi;
    if (!datosCubo || datosCubo.length === 0) return [];

    const mapa = new Map();
    datosCubo.forEach(row => {
      const empresa = row.empresa || 'GENERAL';
      if (!mapa.has(empresa)) {
        mapa.set(empresa, {
          empresa,
          total_gestiones: 0,
          tiene_riesgo: 0,
          risk_insulto: 0,
          risk_reclamo: 0,
          risk_incumplimiento: 0,
          risk_equivocado: 0,
          risk_ya_pago: 0
        });
      }
      const item = mapa.get(empresa);
      const g = Number(row.total_gestiones || 0);
      item.total_gestiones += g;
      item.tiene_riesgo += Number(row.tiene_riesgo || 0);
      item.risk_insulto += Number(row.risk_insulto || 0) * g;
      item.risk_reclamo += Number(row.risk_reclamo || 0) * g;
      item.risk_incumplimiento += Number(row.risk_incumplimiento || 0) * g;
      item.risk_equivocado += Number(row.risk_equivocado || 0) * g;
      item.risk_ya_pago += Number(row.risk_ya_pago || 0) * g;
    });

    return Array.from(mapa.values()).map(c => {
      const gest = Math.max(1, c.total_gestiones);
      return {
        empresa: c.empresa,
        total_gestiones: c.total_gestiones,
        tiene_riesgo: c.tiene_riesgo,
        tasa_riesgo: Number(((c.tiene_riesgo / gest) * 100).toFixed(2)),
        insulto: Number((c.risk_insulto / gest).toFixed(2)),
        reclamo: Number((c.risk_reclamo / gest).toFixed(2)),
        incumplimiento: Number((c.risk_incumplimiento / gest).toFixed(2)),
        equivocado: Number((c.risk_equivocado / gest).toFixed(2)),
        ya_pago: Number((c.risk_ya_pago / gest).toFixed(2))
      };
    }).sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
  }, [carterasApi, datosCubo]);

  const totalAlertasRiesgo = useMemo(() => {
    if (carterasRiesgo.length > 0) {
      return carterasRiesgo.reduce((acc, c) => acc + Number(c.tiene_riesgo || 0), 0);
    }
    return rankingEjecutivos.reduce((acc, e) => acc + Number(e.tiene_riesgo || 0), 0);
  }, [carterasRiesgo, rankingEjecutivos]);

  const rankingColumns = useMemo(() => {
    if (rankingViewMode === 'categorias') {
      const cats = rankingCat === 'todas'
        ? RISK_CATEGORIES
        : RISK_CATEGORIES.filter(c => c.id === rankingCat);
      return cats.map(c => ({
        key: `CAT_${c.id}`,
        label: c.short,
        fullLabel: c.label,
        catShort: `${c.vars.length} eje(s)`,
        textCls: c.textCls,
        getVal: (exec) => calcExecRiskCategory(exec, c.vars)
      }));
    }

    const activeCats = rankingCat === 'todas'
      ? RISK_CATEGORIES
      : RISK_CATEGORIES.filter(c => c.id === rankingCat);
    return activeCats.flatMap(c =>
      c.vars.map(k => {
        const meta = RISK_META[k];
        return {
          key: k,
          label: meta?.shortName || k,
          fullLabel: meta?.name || k,
          catShort: c.short,
          textCls: c.textCls,
          getVal: (exec) => Number(exec[meta?.fieldKey] || 0)
        };
      })
    );
  }, [rankingViewMode, rankingCat]);

  const toggleRankingSort = useCallback((key) => {
    setRankingSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }, []);

  const rankByExec = useMemo(() => {
    const sorted = [...rankingEjecutivos].sort((a, b) => {
      const diff = Number(b.tasa_riesgo || 0) - Number(a.tasa_riesgo || 0);
      if (diff !== 0) return diff;
      return Number(b.tiene_riesgo || 0) - Number(a.tiene_riesgo || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre_ejecutivo, i + 1));
    return map;
  }, [rankingEjecutivos]);

  const rankingFiltrado = useMemo(() => {
    let result = [...rankingEjecutivos];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => (r.nombre_ejecutivo || '').toLowerCase().includes(q));
    }
    if (filtroSeveridad === 'critico') {
      result = result.filter(r => r.tasa_riesgo >= 5.0);
    } else if (filtroSeveridad === 'moderado') {
      result = result.filter(r => r.tasa_riesgo >= 2.0 && r.tasa_riesgo < 5.0);
    } else if (filtroSeveridad === 'seguro') {
      result = result.filter(r => r.tasa_riesgo < 2.0);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    const catMatch = RISK_CATEGORIES.find(c => `CAT_${c.id}` === key);
    const metaMatch = RISK_META[key];

    result.sort((a, b) => {
      const rawA = catMatch ? calcExecRiskCategory(a, catMatch.vars) : metaMatch ? a[metaMatch.fieldKey] : a[key];
      const rawB = catMatch ? calcExecRiskCategory(b, catMatch.vars) : metaMatch ? b[metaMatch.fieldKey] : b[key];
      const va = Number(rawA || 0);
      const vb = Number(rawB || 0);
      return (va - vb) * factor;
    });
    return result;
  }, [rankingEjecutivos, searchEjecutivo, filtroSeveridad, rankingSort]);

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
    getScore: useCallback((exec) => Number(exec?.tasa_riesgo || 0), [])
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
    rankingFiltrado: carterasRiesgo,
    entityKey: 'empresa',
    getScore: useCallback((c) => Number(c?.tasa_riesgo || 0), [])
  });

  // EXPORTAR A CSV
  const exportarCSV = useCallback(() => {
    if (!rankingEjecutivos.length) return;
    const headers = ['Ranking Riesgo', 'Ejecutivo', 'Gestiones Totales', 'Llamadas con Riesgo', 'Tasa Riesgo Global', 'Incump. Ley %', 'Reclamo %', 'Insulto %', 'Equivocado %', 'Ya Pago %'];
    const rows = rankingEjecutivos.map((e, idx) => [
      idx + 1,
      `"${e.nombre_ejecutivo}"`,
      e.total_gestiones,
      e.tiene_riesgo,
      `${e.tasa_riesgo}%`,
      `${e.incumplimiento}%`,
      `${e.reclamo}%`,
      `${e.insulto}%`,
      `${e.equivocado}%`,
      `${e.ya_pago}%`
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Auditoria_Riesgo_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingEjecutivos]);

  // EXPORTAR INFORME EJECUTIVO EN PDF (TEMA OSCURO BRAIN)
  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'matriz') {
        setTab('matriz');
        await new Promise((r) => setTimeout(r, 350));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const estadoTxt = totalRiesgoGlobal < 3.0 ? 'Bajo Control' : totalRiesgoGlobal < 6.0 ? 'Precaución' : 'Alerta Crítica';
      const catTxt = catFiltro === 'todas' ? 'Todas (5 Ejes)' : RISK_CATEGORIES.find(c => c.id === catFiltro)?.label || catFiltro;
      const muestraTxt = resumenKpi?.total_casos
        ? `${Number(resumenKpi.total_casos).toLocaleString('es-CL')} casos · ${totalAlertasRiesgo.toLocaleString('es-CL')} alertas`
        : `${rankingEjecutivos.length} ejecutivos en ranking`;
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contSel?.length ? contSel.join(', ') : 'Todos (CI, CD, CP)'],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Ejes Monitoreados', `5 tipologías críticas · Vista: ${catTxt}`],
        ['Índice Exposición Global', `${totalRiesgoGlobal}% (${estadoTxt})`]
      ];
      await exportRiesgoPdf({
        refs: { kpisRef, matrizRef, cardsRef, evolucionRef },
        meta,
        rankingRows: rankingFiltrado,
        rankingColumns,
        rankByExec
      });
    } catch (err) {
      console.error('Error generando informe PDF de Riesgo:', err);
      alert('No se pudo generar el informe PDF de Riesgo.');
    } finally {
      if (prevTab !== 'matriz') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, totalRiesgoGlobal, catFiltro, resumenKpi, totalAlertasRiesgo, rankingEjecutivos.length, fechaInicio, fechaFin, empsSel, contSel, ejesSel, rankingFiltrado, rankingColumns, rankByExec]);

  // COPIAR PAUTA DE MITIGACIÓN / APERCIBIMIENTO
  const copiarMitigacion = useCallback((exec) => {
    if (!exec) return;
    const texto = `PAUTA DE MITIGACIÓN Y COMPLIANCE OPERATIVO - TOK3M
EJECUTIVO: ${exec.nombre_ejecutivo}
TASA DE EXPOSICIÓN GLOBAL: ${exec.tasa_riesgo}% (${exec.tasa_riesgo >= 5.0 ? '🔴 CRÍTICA' : exec.tasa_riesgo >= 2.0 ? '🟡 MODERADA' : '🟢 SEGURA'})
TOTAL GESTIONES EVALUADAS: ${exec.total_gestiones.toLocaleString()} | ALERTAS TOTALES: ${exec.tiene_riesgo}

🚨 DESGLOSE DE INCIDENCIAS CRÍTICAS:
  • Vulneración Ley de Cobranza (Incumplimiento): ${exec.incumplimiento}%
  • Reclamos Formales (SERNAC / CMF): ${exec.reclamo}%
  • Hostilidad / Agresión Verbal: ${exec.insulto}%
  • Números Equivocados / Riesgo Datos: ${exec.equivocado}%
  • Abonos No Conciliados (Ya Pagó): ${exec.ya_pago}%

🛡️ PLAN DE ACCIÓN Y MITIGACIÓN SUGERIDO:
  1. Supervisión directa y escucha dirigida en próximas 20 llamadas.
  2. Recordatorio obligatorio de Ley de Cobranza (grabación y no hostigamiento).
  3. Desescalamiento en situaciones de tensión: transferir llamada a supervisor si el deudor profiere insultos.
  4. Revisión de apego normativo programada en 5 días hábiles.
`;

    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  if (!data || data.length === 0 || (data.length === 1 && data[0].promedio === 0)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border-2 border-dashed border-red-900/30 rounded-3xl bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-3xl mb-4 text-red-400">
          <AppleEmoji emoji="🛡️" className="w-9 h-9" />
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">Sin alertas de riesgo detectadas</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">La operación evaluada se encuentra dentro de los parámetros de seguridad y apego normativo.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-500/20 to-orange-500/20 border border-red-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(239,68,68,0.2)]">
            <AppleEmoji emoji="🚨" className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-red-400">Compliance &amp; Regulatory Risk</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-red-500/10 text-red-400 border border-red-500/30">
                5 EJES CRÍTICOS
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Matriz de Riesgo &amp; Cumplimiento Normativo
            </h2>
          </div>
        </div>

        {/* NAVEGACIÓN ENTRE SUB-TABS */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('matriz')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'matriz'
                  ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg shadow-red-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="📋" className="w-3.5 h-3.5" />
              <span>Incidencias</span>
            </button>
            <button
              onClick={() => setTab('ranking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'ranking'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-lg shadow-orange-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="⚠️" className="w-3.5 h-3.5" />
              <span>Ranking Ejecutivos</span>
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/20'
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
              title: 'Evidencia de Casos con Alerta de Riesgo',
              subtitle: 'Llamadas reales con al menos una alerta regulatoria o de hostilidad detectada'
            })}
            title="Ver casos reales y transcripciones con alertas de riesgo"
            className="flex items-center gap-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 hover:text-white border border-rose-500/40 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
            <span>Ver Evidencia</span>
          </button>
          <button
            onClick={exportarCSV}
            title="Descargar reporte de riesgo en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-red-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
            className="flex items-center gap-2 bg-gradient-to-r from-red-500/15 to-orange-500/15 text-red-200 hover:text-white border border-red-400/40 hover:border-red-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-red-500/10"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* 4 MACRO KPI CARDS NO REDUNDANTES (EXPOSICIÓN + VOLUMEN + DURACIÓN + COBERTURA) */}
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
            {/* KPI 1: ÍNDICE DE EXPOSICIÓN GLOBAL */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-red-500/40 transition-all">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-red-500/5 rounded-full blur-2xl group-hover:bg-red-500/10 transition-all pointer-events-none" />
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Exposición Global</span>
                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                  totalRiesgoGlobal < 3.0 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  totalRiesgoGlobal < 6.0 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                  'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}>
                  {totalRiesgoGlobal < 3.0 ? 'Bajo Control' : totalRiesgoGlobal < 6.0 ? 'Precaución' : 'Alerta Crítica'}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-4xl sm:text-5xl font-black text-white font-mono leading-none">{totalRiesgoGlobal}%</span>
                <span className="text-xs text-gray-400 font-bold">Toler. &le;5%</span>
              </div>
              <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    totalRiesgoGlobal < 3.0 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
                    totalRiesgoGlobal < 6.0 ? 'bg-gradient-to-r from-amber-500 to-orange-400' :
                    'bg-gradient-to-r from-rose-500 to-red-600'
                  }`}
                  style={{ width: `${Math.min(totalRiesgoGlobal * 10, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>5 ejes monitoreados</span>
                <span className="text-rose-300 font-bold font-mono">{totalAlertasRiesgo.toLocaleString('es-CL')} alertas</span>
              </div>
            </div>

            {/* KPI 2: VOLUMEN DE CASOS AUDITADOS Y MIX POR CONTACTO */}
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

            {/* KPI 3: DURACIÓN TOTAL / PROMEDIO Y RITMO (PPM) */}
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
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-orange-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-orange-400">Alcance &amp; Cobertura</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="👥" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-3 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                    {resumenKpi ? resumenKpi.ejecutivos_count : rankingEjecutivos.length}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">ejec.</span>
                </div>
                <span className="text-gray-600 font-bold">/</span>
                <div>
                  <span className="text-2xl sm:text-3xl font-black text-orange-300 font-mono leading-none">
                    {resumenKpi ? resumenKpi.carteras_count : carterasRiesgo.length}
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
      {/* SUB-TAB 1: MATRIZ DE INCIDENCIAS & RADIALES POR CATEGORÍA */}
      {/* ========================================================================= */}
      {tab === 'matriz' && (
        <div className="space-y-6">
          {/* PANEL PRINCIPAL: MATRIZ DE INCIDENCIAS (BARRAS CON DATA LABELS + UMBRALES) + RADIALES POR CATEGORÍA */}
          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
                      Matriz Comparativa de Incidencias
                    </h3>
                    {catFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setCatFiltro('todas')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-red-500/15 text-red-300 border border-red-400/40 hover:bg-red-500/25 cursor-pointer transition-all"
                      >
                        Ver todas (5) ✕
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium mt-0.5">Tasa porcentual de incidencia por tipología frente a umbrales de tolerancia</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-400"></span> Controlado &lt;2%</span>
                  <span className="flex items-center gap-1.5 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400"></span> Atención 2–4.9%</span>
                  <span className="flex items-center gap-1.5 text-rose-400"><span className="w-2.5 h-0.5 bg-rose-400"></span> Crítico &ge;5%</span>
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
                      angle={-22}
                      textAnchor="end"
                      fontSize={10}
                      fontWeight="800"
                      height={54}
                      tickFormatter={val => RISK_META[val]?.shortName || val}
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
                      label={{ value: '5% Máx. Tolerancia', fill: '#f43f5e', fontSize: 10, fontWeight: 'bold', position: 'insideTopRight' }}
                    />
                    <Bar dataKey="promedio" radius={[6, 6, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                      <LabelList
                        dataKey="promedio"
                        position="top"
                        formatter={(v) => `${Number(v).toFixed(1)}%`}
                        style={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 900, fontFamily: 'monospace' }}
                      />
                      {variablesFiltradas.map((entry) => {
                        const meta = RISK_META[entry.item] || {};
                        return <Cell key={entry.item} fill={meta.color || '#ef4444'} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 pt-3 border-t border-white/10 flex flex-wrap justify-between items-center gap-2 text-[11px] text-gray-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5 text-rose-400 font-bold"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Legal</span>
                  <span className="flex items-center gap-1.5 text-red-400 font-bold"><span className="w-2 h-2 rounded-full bg-red-500"></span> Conducta</span>
                  <span className="flex items-center gap-1.5 text-amber-400 font-bold"><span className="w-2 h-2 rounded-full bg-yellow-500"></span> Seguridad Datos</span>
                  <span className="flex items-center gap-1.5 text-purple-400 font-bold"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Operacional</span>
                </div>
                <span className="text-[10px] text-gray-500">Meta de compliance: mantener todas las tipologías bajo 5%</span>
              </div>
            </div>

            {/* RADIALES DE EXPOSICIÓN POR CATEGORÍA (SELECTOR ÚNICO) */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <AppleEmoji emoji="🚨" className="w-4 h-4" /> Exposición Radial por Eje
                  </h3>
                  {catFiltro !== 'todas' ? (
                    <button
                      type="button"
                      onClick={() => setCatFiltro('todas')}
                      className="text-[10px] font-black uppercase text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      Todas ✕
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-gray-400">Todas</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mb-3">
                  Clic para filtrar categoría · clic de nuevo para ver todas
                </p>
              </div>

              <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                {RISK_CATEGORIES.map(c => (
                  <RiskRadialGauge
                    key={c.id}
                    label={c.label}
                    sublabel={c.sublabel}
                    value={tasasPorCategoria[c.id]}
                    color={c.color}
                    active={catFiltro === c.id}
                    onClick={() => setCatFiltro(catFiltro === c.id ? 'todas' : c.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* GRID DE LAS 5 DIMENSIONES DE RIESGO CON TINTE SUAVE POR ESTADO Y SPARKLINE */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="🛡️" className="w-4 h-4" /> Desglose Individual y Curva Diaria ({variablesFiltradas.length} Tipologías)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Color suave por estado: Verde Controlado (&lt;2%) · Ámbar Atención (2–4.9%) · Rojo Crítico (&ge;5%)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = RISK_META[variable.item] || { name: variable.item, categoria: 'Riesgo', icon: '🚨', color: '#ef4444', severidad: 'ALTA', severidadColor: 'text-amber-300 bg-amber-500/15 border-amber-500/40' };
                const score = Number(variable.promedio || 0);
                const isSafe = score < 2.0;
                const isModerate = score >= 2.0 && score < 5.0;

                const statusCardStyle = isSafe
                  ? 'bg-gradient-to-br from-emerald-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-emerald-500/30 hover:border-emerald-400/55 shadow-[0_12px_30px_rgba(16,185,129,0.08)]'
                  : isModerate
                  ? 'bg-gradient-to-br from-amber-500/[0.11] via-[#141d2f]/90 to-[#0d1527]/95 border-amber-500/30 hover:border-amber-400/55 shadow-[0_12px_30px_rgba(245,158,11,0.08)]'
                  : 'bg-gradient-to-br from-rose-500/[0.13] via-[#141d2f]/90 to-[#0d1527]/95 border-rose-500/40 hover:border-rose-400/65 shadow-[0_12px_30px_rgba(244,63,94,0.12)]';

                const catTextClass = isSafe ? 'text-emerald-300/85' : isModerate ? 'text-amber-300/85' : 'text-rose-300/90';

                return (
                  <div
                    key={variable.item}
                    className={`backdrop-blur-md p-5 rounded-3xl border transition-all duration-300 group flex flex-col justify-between ${statusCardStyle}`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <span className={`text-[10px] font-black uppercase tracking-wider leading-snug whitespace-normal break-words ${catTextClass}`}>
                          {meta.categoria}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${
                          isSafe ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' :
                          isModerate ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                          'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}>
                          {isSafe ? 'Controlado' : isModerate ? 'Atención' : 'Crítico'}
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
                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border ${meta.severidadColor}`}>
                            Sev. {meta.severidad}
                          </span>
                          <span className="text-2xl sm:text-[28px] font-black font-mono leading-none tracking-tight" style={{ color: meta.color }}>
                            {score.toFixed(2)}%
                          </span>
                        </div>
                        <div className="w-full bg-[#0B0F19]/80 h-2 rounded-full overflow-hidden border border-white/5">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(score * 6, 100)}%`,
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
                              <linearGradient id={`spark-risk-${variable.item.replace(/\s+/g, '_')}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={meta.color} stopOpacity={0.45} />
                                <stop offset="95%" stopColor={meta.color} stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <Tooltip content={<SparklineTooltip itemColor={meta.color} itemName={meta.name} />} />
                            <Area
                              type="monotone"
                              dataKey={variable.item}
                              stroke={meta.color}
                              fill={`url(#spark-risk-${variable.item.replace(/\s+/g, '_')})`}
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
                            color: meta.color || '#ef4444'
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

          {/* BANNER FOOTER: TENDENCIA GLOBAL DE EXPOSICIÓN AL RIESGO CON ZONAS DE ESTADO */}
          <div ref={evolucionRef} className={`bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border shadow-2xl relative overflow-hidden ${
            evolucionHero.criticos > 0 ? 'border-rose-500/35' : 'border-emerald-500/30'
          }`}>
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${evolucionHero.criticos > 0 ? 'bg-red-500' : 'bg-emerald-400'}`}></span>
                  Tendencia Histórica de Exposición al Riesgo
                </h4>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  Escala real ({evolucionHero.minVal}% – {evolucionHero.maxVal}%) con sombreado rojo cuando supera el límite crítico (&ge;5%)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Controlado &lt;2%: {evolucionHero.controlados}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Atención 2–4.9%: {evolucionHero.atencion}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
                  Crítico &ge;5%: {evolucionHero.criticos}d
                </span>
                <div className="text-2xl md:text-3xl font-black text-white bg-[#0B0F19] px-4 py-1.5 rounded-xl border border-white/10 font-mono ml-1">
                  {totalRiesgoGlobal}%
                </div>
              </div>
            </div>

            <div className="h-[220px] md:h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucionHero.series} margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="gradRiskStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#f43f5e" />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off2 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off2 * 100}%`} stopColor="#10b981" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                    <linearGradient id="gradRiskFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.38} />
                      <stop offset={`${evolucionHero.off5 * 100}%`} stopColor="#f43f5e" stopOpacity={0.22} />
                      <stop offset={`${evolucionHero.off2 * 100}%`} stopColor="#f59e0b" stopOpacity={0.14} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  {evolucionHero.yMax > 5.0 && (
                    <ReferenceArea y1={5.0} y2={evolucionHero.yMax} fill="#f43f5e" fillOpacity={0.10} ifOverflow="extendDomain" />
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
                    y={2.0}
                    stroke="#fbbf24"
                    strokeDasharray="4 4"
                    label={{ value: '2% Atención', fill: '#fbbf24', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <ReferenceLine
                    y={5.0}
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{ value: '5% Crítico', fill: '#f43f5e', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="FINAL"
                    stroke="url(#gradRiskStroke)"
                    fill="url(#gradRiskFill)"
                    strokeWidth={3}
                    dot={evolucionHero.series.length <= 45 ? { r: 2.5, fill: '#f8fafc', strokeWidth: 1.5, stroke: '#0B0F19' } : false}
                    activeDot={{ r: 5, fill: '#f8fafc', stroke: '#f43f5e', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING DE RIESGO POR EJECUTIVO */}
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
                  className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-red-400 focus:outline-none transition-all placeholder-gray-500"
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
                  onClick={() => setFiltroSeveridad('todos')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroSeveridad === 'todos' ? 'bg-white text-black border-white' : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos ({rankingEjecutivos.length})
                </button>
                <button
                  onClick={() => setFiltroSeveridad('critico')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroSeveridad === 'critico' ? 'bg-rose-500 text-white border-rose-400' : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                  }`}
                >
                  Críticos (&ge;5%)
                </button>
                <button
                  onClick={() => setFiltroSeveridad('moderado')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroSeveridad === 'moderado' ? 'bg-amber-500 text-white border-amber-400' : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                  }`}
                >
                  Moderados (2–5%)
                </button>
                <button
                  onClick={() => setFiltroSeveridad('seguro')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroSeveridad === 'seguro' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                  }`}
                >
                  Bajo Control (&lt;2%)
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
                        ? 'bg-red-500/20 text-red-300 border border-red-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    5 Variables
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('categorias')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'categorias'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Acortar a Ejes (4)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Eje:</span>
                <button
                  type="button"
                  onClick={() => setRankingCat('todas')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-all ${
                    rankingCat === 'todas'
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos
                </button>
                {RISK_CATEGORIES.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setRankingCat(rankingCat === c.id ? 'todas' : c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-all ${
                      rankingCat === c.id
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
            title={`Comparativa de Ejecutivos por ${rankingViewMode === 'categorias' ? 'Eje de Riesgo' : 'Variable de Riesgo'}`}
            subtitleNoun={rankingViewMode === 'categorias' ? 'ejes de riesgo' : 'variables de riesgo'}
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
            topPresetLabel="Mayor Riesgo (5)"
            bottomPresetLabel="Menor Riesgo (5)"
            formatScore={(exec) => `${Number(exec?.tasa_riesgo || 0).toFixed(2)}%`}
            decimals={2}
          />

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[56px]" />
                  <col className="w-[210px]" />
                  <col className="w-[74px]" />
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
                      onClick={() => toggleRankingSort('tasa_riesgo')}
                      title="Ordenar por índice global de riesgo"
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
                      onClick={() => toggleRankingSort('tiene_riesgo')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Alertas {rankingSort.key === 'tiene_riesgo' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('tasa_riesgo')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Tasa % {rankingSort.key === 'tasa_riesgo' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    {rankingColumns.map(col => (
                      <th
                        key={col.key}
                        onClick={() => toggleRankingSort(col.key)}
                        title={`${col.fullLabel} (${col.catShort}) — clic para ordenar`}
                        className="py-2.5 px-1.5 text-center cursor-pointer hover:bg-white/5 select-none border-l border-white/[0.05]"
                      >
                        <div className={`text-[8px] font-black tracking-widest truncate ${col.textCls}`}>
                          {col.catShort}
                        </div>
                        <div className="text-[10px] font-black text-gray-200 mt-0.5 flex items-center justify-center gap-0.5 truncate">
                          <span className="truncate">{col.label}</span>
                          {rankingSort.key === col.key && (
                            <span className="text-red-400 text-[9px] shrink-0">{rankingSort.dir === 'desc' ? '▼' : '▲'}</span>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="py-3.5 px-2 text-center whitespace-nowrap border-l border-white/10">Mitigación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan={6 + rankingColumns.length} className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking de riesgo...' : 'No se detectaron ejecutivos con el filtro aplicado.'}
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const tasa = Number(exec.tasa_riesgo || 0);
                      const isHigh = tasa >= 5.0;
                      const isMod = tasa >= 2.0 && tasa < 5.0;
                      const trueRank = rankByExec.get(exec.nombre_ejecutivo) || 0;

                      return (
                        <tr key={exec.nombre_ejecutivo} className="hover:bg-white/[0.04] transition-colors group">
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            <div className="flex flex-col items-center gap-0.5">
                              <AppleEmoji emoji={isHigh ? '🔴' : isMod ? '🟡' : '🟢'} className="w-4 h-4" />
                              <span className="text-[9px] font-mono text-gray-400">{trueRank}°</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 font-bold text-white group-hover:text-red-400 transition-colors sticky left-[56px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.nombre_ejecutivo}
                          </td>

                          <td className="py-3 px-2 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-2 text-center font-mono text-red-400 font-bold whitespace-nowrap">
                            {Number(exec.tiene_riesgo || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-2 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono ${
                              isHigh ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35' :
                              isMod ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35' :
                              'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                            }`}>
                              {tasa.toFixed(2)}%
                            </span>
                          </td>

                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            const cellCls = val >= 5.0
                              ? 'text-rose-300 bg-rose-500/[0.08]'
                              : val >= 2.0
                              ? 'text-amber-300 bg-amber-500/[0.05]'
                              : 'text-emerald-300 bg-emerald-500/[0.05]';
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
                                className="px-2 py-1.5 rounded-xl bg-[#0B0F19] text-red-400 hover:text-white hover:bg-red-600 border border-red-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <AppleEmoji emoji="🚨" className="w-3.5 h-3.5" />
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
      {/* SUB-TAB 3: EXPOSICIÓN POR CARTERA / MANDANTE */}
      {/* ========================================================================= */}
      {tab === 'carteras' && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Exposición Normativa por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Riesgo regulatorio y quejas de clientes según empresa contratante</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('variables')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'variables'
                      ? 'bg-red-500/20 text-red-300 border border-red-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  5 Variables
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('categorias')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'categorias'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Ejes (4)
                </button>
              </div>
              <span className="text-xs font-black text-red-400 bg-red-500/10 border border-red-500/30 px-3 py-1.5 rounded-xl">
                {carterasRiesgo.length} Carteras Evaluadas
              </span>
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Carteras por ${rankingViewMode === 'categorias' ? 'Eje de Riesgo' : 'Variable de Riesgo'}`}
            subtitleNoun={rankingViewMode === 'categorias' ? 'ejes de riesgo' : 'variables de riesgo'}
            entityKey="empresa"
            entityPlural="carteras"
            autoPresetLabel="Primeras"
            hintLocationText="en cada tarjeta"
            rankingFiltrado={carterasRiesgo}
            rankingColumns={rankingColumns}
            comparedExecs={comparedCarteras}
            comparePreset={carterasComparePreset}
            setComparePreset={setCarterasComparePreset}
            showTeamAvgLine={carterasShowTeamAvgLine}
            setShowTeamAvgLine={setCarterasShowTeamAvgLine}
            compareChartType={carterasCompareChartType}
            setCompareChartType={setCarterasCompareChartType}
            toggleCompareExec={toggleCompareCartera}
            topPresetLabel="Mayor Riesgo (5)"
            bottomPresetLabel="Menor Riesgo (5)"
            formatScore={(c) => `${Number(c?.tasa_riesgo || 0).toFixed(2)}%`}
            decimals={2}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasRiesgo.map((cartera) => {
              const score = cartera.tasa_riesgo;
              const gestiones = cartera.total_gestiones;
              const isHigh = score >= 5.0;
              const isMod = score >= 2.0 && score < 5.0;

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-red-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🏢" className="w-6 h-6" /></span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-red-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString('es-CL')} gestiones auditadas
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
                          !isHigh && !isMod ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                          isMod ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                          'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                        }`}>
                          {!isHigh && !isMod ? 'Zona Segura' : isMod ? 'Atención' : 'Riesgo Crítico'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Tasa de Exposición</span>
                      <span className="text-2xl font-black text-white font-mono">{score}%</span>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-rose-400">🤬 Insultos / Hostilidad</span>
                          <span className="text-white font-mono">{cartera.insulto}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-rose-500" style={{ width: `${Math.min(cartera.insulto * 6, 100)}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-orange-400">⚖️ Reclamos SERNAC / CMF</span>
                          <span className="text-white font-mono">{cartera.reclamo}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-orange-500" style={{ width: `${Math.min(cartera.reclamo * 6, 100)}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-pink-400">🚫 Incumplimiento Ley</span>
                          <span className="text-white font-mono">{cartera.incumplimiento}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-pink-500" style={{ width: `${Math.min(cartera.incumplimiento * 6, 100)}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-500 flex justify-between">
                    <span>Llamadas con Riesgo: <b className="text-gray-300">{cartera.tiene_riesgo.toLocaleString('es-CL')}</b></span>
                    <span>Tolerancia: &le;5%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE MITIGACIÓN & COMPLIANCE (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-red-500/40 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-3xl shrink-0">
                <AppleEmoji emoji="⚠️" className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
                  Ficha 360° de Mitigación &amp; Compliance
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones Evaluadas: <b className="text-white font-mono">{selectedExecutive.total_gestiones.toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Llamadas con Alerta: <b className="text-red-400 font-mono">{selectedExecutive.tiene_riesgo.toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Tasa de Riesgo: <b className="text-red-400 font-mono text-sm">{selectedExecutive.tasa_riesgo}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-6">
              {[
                { label: 'Incump. Ley', val: selectedExecutive.incumplimiento, color: 'text-pink-400 border-pink-500/30', icon: '🚫' },
                { label: 'Reclamos', val: selectedExecutive.reclamo, color: 'text-orange-400 border-orange-500/30', icon: '⚖️' },
                { label: 'Insultos', val: selectedExecutive.insulto, color: 'text-rose-400 border-rose-500/30', icon: '🤬' },
                { label: 'Equivocado', val: selectedExecutive.equivocado, color: 'text-yellow-400 border-yellow-500/30', icon: '📞' },
                { label: 'Ya Pagó', val: selectedExecutive.ya_pago, color: 'text-purple-400 border-purple-500/30', icon: '💳' }
              ].map((f, i) => (
                <div key={i} className={`bg-[#0B0F19] p-3 rounded-xl border ${f.color} flex flex-col justify-between`}>
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-gray-400 font-bold uppercase">{f.label}</span>
                    <AppleEmoji emoji={f.icon} className="w-4 h-4" />
                  </div>
                  <span className="text-lg font-black font-mono text-white mt-1">{f.val}%</span>
                </div>
              ))}
            </div>

            <div className="bg-[#0B0F19] border border-white/10 p-5 rounded-2xl mb-6">
              <h5 className="text-xs font-black uppercase tracking-wider text-red-400 mb-2 flex items-center gap-2">
                <AppleEmoji emoji="🛡️" className="w-4 h-4" /> Dictamen Preventivo de Operación
              </h5>
              <div className="space-y-2 text-xs text-gray-300 leading-relaxed">
                {selectedExecutive.incumplimiento > 3.0 && (
                  <p className="flex items-start gap-2">
                    <span className="inline-flex items-center justify-center text-rose-400 shrink-0"><AppleEmoji emoji="⚠️" className="w-4 h-4" /></span>
                    <span><b>Riesgo Legal Alto:</b> Se detecta recurrencia en omisión del aviso de grabación legal o presiones indebidas. Requiere refuerzo inmediato de la Ley 19.496.</span>
                  </p>
                )}
                {selectedExecutive.insulto > 2.0 && (
                  <p className="flex items-start gap-2">
                    <span className="inline-flex items-center justify-center text-orange-400 shrink-0"><AppleEmoji emoji="⚠️" className="w-4 h-4" /></span>
                    <span><b>Tensión Comunicacional:</b> Alta concentración de hostilidad verbal. Instruir técnicas de desescalamiento y contención emocional ante deudores agresivos.</span>
                  </p>
                )}
                {selectedExecutive.reclamo > 2.0 && (
                  <p className="flex items-start gap-2">
                    <span className="inline-flex items-center justify-center text-yellow-400 shrink-0"><AppleEmoji emoji="⚠️" className="w-4 h-4" /></span>
                    <span><b>Advertencias SERNAC / CMF:</b> Múltiples deudores han expresado intención de denuncia. Auditar las grabaciones de este ejecutivo para validar apego ético.</span>
                  </p>
                )}
                {selectedExecutive.tasa_riesgo < 2.0 && (
                  <p className="flex items-start gap-2 text-emerald-400">
                    <AppleEmoji emoji="✅" className="w-4 h-4 shrink-0" />
                    <span><b>Gestión Ejemplar:</b> El ejecutivo mantiene una operación controlada con bajísima exposición a quejas o infracciones normativas.</span>
                  </p>
                )}
                {selectedExecutive.tasa_riesgo >= 2.0 && selectedExecutive.incumplimiento <= 3.0 && selectedExecutive.insulto <= 2.0 && selectedExecutive.reclamo <= 2.0 && (
                  <p className="flex items-start gap-2 text-amber-300">
                    <AppleEmoji emoji="📋" className="w-4 h-4 shrink-0" />
                    <span><b>Atención Preventiva:</b> Exposición concentrada en variables operacionales o de contactabilidad (teléfonos equivocados / abonos previos). Revisar actualización de cartera.</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Pauta de feedback preventivo y apercibimiento formal de supervisión
              </span>
              <button
                onClick={() => copiarMitigacion(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-red-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta de Mitigación
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-red-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta de mitigación copiada al portapapeles
        </div>,
        document.body
      )}

      <EvidenciaCasosModal
        isOpen={evidenciaModal.open}
        onClose={() => setEvidenciaModal(prev => ({ ...prev, open: false }))}
        endpoint="/riesgo/evidencia"
        tipo={evidenciaModal.tipo}
        title={evidenciaModal.title}
        subtitle={evidenciaModal.subtitle}
        accentColor="#ef4444"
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
        modulo="riesgo"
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

export default Riesgo;
