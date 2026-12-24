import React, { useState, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import AppleEmoji from '../components/AppleEmoji';
import EjecutivosComparativaChart, { useEjecutivosCompare } from '../components/EjecutivosComparativaChart';
import VariableDetalleModal from '../components/VariableDetalleModal';
import { exportPpmPdf } from '../utils/ppmPdf';
import { formatFilterList } from '../utils/pdfTheme';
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

const BAND_META = {
  lento: {
    id: 'lento',
    segmento: 'Lento',
    rango: '< 100 PPM',
    icon: '🐢',
    color: '#ef4444',
    textCls: 'text-rose-400',
    badge: { txt: 'Muy Lento', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
    desc: 'Ritmo muy pausado o con silencios prolongados; baja fluidez y alta deserción temprana.'
  },
  pausado: {
    id: 'pausado',
    segmento: 'Pausado',
    rango: '100 – 129 PPM',
    icon: '🎙️',
    color: '#f59e0b',
    textCls: 'text-amber-400',
    badge: { txt: 'Moderado', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
    desc: 'Locución tranquila debajo de la zona óptima; buena comprensión pero menor dinamismo.'
  },
  optimo: {
    id: 'optimo',
    segmento: 'Óptimo',
    rango: '130 – 165 PPM',
    icon: '🎯',
    color: '#10b981',
    textCls: 'text-emerald-400',
    badge: { txt: 'Zona Óptima', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
    desc: 'Cadencia ideal en cobranza: maximiza calidad protocolar, tasa COPA y reduce cortes.'
  },
  rapido: {
    id: 'rapido',
    segmento: 'Rápido',
    rango: '166 – 200 PPM',
    icon: '⚡',
    color: '#06b6d4',
    textCls: 'text-cyan-400',
    badge: { txt: 'Acelerado', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
    desc: 'Velocidad alta que puede afectar claridad al dictar montos o canales si no se modula.'
  },
  acelerado: {
    id: 'acelerado',
    segmento: 'Acelerado',
    rango: '> 200 PPM',
    icon: '🔥',
    color: '#ec4899',
    textCls: 'text-pink-400',
    badge: { txt: 'Crítico', cls: 'bg-pink-500/20 text-pink-300 border-pink-500/40' },
    desc: 'Ritmo excesivo o atropellado; caída abrupta de adherencia y alto riesgo de corte.'
  }
};

const BAND_ORDER = ['lento', 'pausado', 'optimo', 'rapido', 'acelerado'];

const getBandForPpm = (ppm) => {
  const v = Number(ppm || 0);
  if (v < 100) return BAND_META.lento;
  if (v < 130) return BAND_META.pausado;
  if (v <= 165) return BAND_META.optimo;
  if (v <= 200) return BAND_META.rapido;
  return BAND_META.acelerado;
};

const PpmRadialGauge = ({ band, active, onClick }) => {
  const meta = BAND_META[band.id] || BAND_META.optimo;
  const pct = Number(band.pct || 0);
  const visualPct = Math.min(100, Math.max(0, (pct / 60) * 100));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (visualPct / 100) * c;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-2.5 rounded-2xl border transition-all duration-200 flex items-center gap-3 cursor-pointer ${
        active
          ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.18)]'
          : 'bg-[#0B0F19]/80 border-white/10 hover:border-white/25 hover:bg-[#0d1527]'
      }`}
    >
      <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
        <svg className="w-12 h-12 -rotate-90" viewBox="0 0 60 60">
          <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5.5" />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={meta.color}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute text-[9.5px] font-black font-mono text-white">
          {pct.toFixed(1)}%
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-white leading-tight flex items-center gap-1.5">
            <span>{meta.segmento}</span>
            <span className="text-[10px] font-mono text-gray-400">{meta.rango}</span>
          </span>
          <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border shrink-0 ${meta.badge.cls}`}>
            {meta.badge.txt}
          </span>
        </div>
        <div className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-2 font-mono">
          <span>{Number(band.cantidad || 0).toLocaleString('es-CL')} llam.</span>
          <span>•</span>
          <span className="text-emerald-300">COPA {Number(band.copa_pct || 0).toFixed(1)}%</span>
          {band.corte_pct !== null && band.corte_pct !== undefined && (
            <>
              <span>•</span>
              <span className="text-rose-300">Corte {Number(band.corte_pct).toFixed(1)}%</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};

const BandBarTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    const meta = BAND_META[row.id] || BAND_META.optimo;
    return (
      <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl space-y-1.5">
        <div className="flex items-center gap-2">
          <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
          <span className="text-white text-xs font-black uppercase tracking-wider">{row.segmento} ({row.rango})</span>
        </div>
        <div className="text-[11px] font-mono text-gray-300 space-y-0.5">
          <div>Volumen: <b className="text-white">{Number(row.cantidad || 0).toLocaleString('es-CL')}</b> ({Number(row.pct || 0).toFixed(1)}%)</div>
          <div>PPM Promedio: <b className="text-cyan-300">{Number(row.ppm_avg || 0).toFixed(1)} PPM</b></div>
          <div>Calidad Pauta: <b className="text-purple-300">{Number(row.calidad_pct || 0).toFixed(1)}%</b></div>
          <div>Cierre COPA: <b className="text-emerald-300">{Number(row.copa_pct || 0).toFixed(1)}%</b></div>
          {row.corte_pct !== null && row.corte_pct !== undefined && (
            <div>Corte Abrupto: <b className="text-rose-300">{Number(row.corte_pct).toFixed(1)}%</b></div>
          )}
          {row.riesgo_pct !== null && row.riesgo_pct !== undefined && (
            <div className="pt-1 mt-1 border-t border-white/10 space-y-0.5">
              <div>Riesgo Normativo: <b className="text-rose-300">{Number(row.riesgo_pct).toFixed(1)}%</b></div>
              <div>Tensión Emocional: <b className="text-amber-300">{Number(row.tension_pct || 0).toFixed(1)}%</b></div>
              <div>Señal Positiva: <b className="text-emerald-300">{Number(row.positiva_pct || 0).toFixed(1)}%</b></div>
              <div>Captura Motivos: <b className="text-sky-300">{Number(row.motivo_pct || 0).toFixed(1)}%</b></div>
            </div>
          )}
        </div>
      </div>
    );
  }
  return null;
};

const EvolucionTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    const raw = String(row.FECHA || '');
    const fechaFmt = raw.length === 8 ? `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}` : raw;
    const ppm = Number(row.PPM || 0);
    const band = getBandForPpm(ppm);
    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-xl shadow-2xl backdrop-blur-xl space-y-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Fecha {fechaFmt}</p>
          <span className={`text-[9px] font-black uppercase ${band.textCls}`}>{band.segmento}</span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-black text-white font-mono">{ppm.toFixed(1)} PPM</span>
          {row.PCT_OPTIMO !== undefined && (
            <span className="text-[10px] font-mono text-emerald-300">{Number(row.PCT_OPTIMO).toFixed(1)}% óptimo</span>
          )}
        </div>
        {(row.CALIDAD !== undefined || row.COPA !== undefined) && (
          <div className="flex items-center gap-3 text-[10px] font-mono text-gray-300">
            {row.CALIDAD !== undefined && <span>Calidad: <b className="text-purple-300">{Number(row.CALIDAD).toFixed(1)}%</b></span>}
            {row.COPA !== undefined && <span>COPA: <b className="text-emerald-300">{Number(row.COPA).toFixed(1)}%</b></span>}
            {row.CORTE !== undefined && <span>Cortes: <b className="text-rose-300">{Number(row.CORTE).toFixed(1)}%</b></span>}
          </div>
        )}
      </div>
    );
  }
  return null;
};

const Ppm = ({ data = {}, evolucion: propEvolucion, isFetching = false, minDur = 0, onChangeMinDur, fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [] }) => {
  const [tab, setTab] = useState('ritmo'); // 'ritmo' | 'ranking' | 'carteras'
  const [bandaFiltro, setBandaFiltro] = useState('todas');
  const [chartMetric, setChartMetric] = useState('impacto'); // 'impacto' | 'cruce' | 'pct'
  const [showImpactHelp, setShowImpactHelp] = useState(false);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroRitmo, setFiltroRitmo] = useState('todos'); // 'todos' | 'optimo' | 'lento' | 'rapido'
  const [rankingViewMode, setRankingViewMode] = useState('bandas'); // 'bandas' | 'impacto'
  const [rankingSort, setRankingSort] = useState({ key: 'pct_optimo', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showPpmDetalle, setShowPpmDetalle] = useState(false);

  const kpisRef = useRef(null);
  const matrizRef = useRef(null);
  const cardsRef = useRef(null);
  const contactoRef = useRef(null);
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

  const stats = data?.stats || {};
  const segmentos = useMemo(() => {
    const raw = Array.isArray(data?.segmentos) ? data.segmentos : [];
    const byId = new Map(raw.map(s => [s.id || String(s.segmento || '').toLowerCase(), s]));
    return BAND_ORDER.map(id => {
      const m = BAND_META[id];
      const found = byId.get(id) || raw.find(r => r.segmento === m.segmento) || {};
      return {
        id,
        segmento: m.segmento,
        rango: found.rango || m.rango,
        cantidad: Number(found.cantidad || 0),
        pct: Number(found.pct || 0),
        ppm_avg: Number(found.ppm_avg || 0),
        dur_avg: found.dur_avg !== null && found.dur_avg !== undefined ? Number(found.dur_avg) : null,
        calidad_pct: Number(found.calidad_pct || 0),
        copa_pct: Number(found.copa_pct || 0),
        corte_pct: found.corte_pct !== null && found.corte_pct !== undefined ? Number(found.corte_pct) : null,
        riesgo_pct: found.riesgo_pct !== null && found.riesgo_pct !== undefined ? Number(found.riesgo_pct) : null,
        tension_pct: found.tension_pct !== null && found.tension_pct !== undefined ? Number(found.tension_pct) : null,
        positiva_pct: found.positiva_pct !== null && found.positiva_pct !== undefined ? Number(found.positiva_pct) : null,
        motivo_pct: found.motivo_pct !== null && found.motivo_pct !== undefined ? Number(found.motivo_pct) : null
      };
    });
  }, [data]);

  const hasCrossMetrics = useMemo(
    () => segmentos.some(s => s.riesgo_pct !== null && s.riesgo_pct !== undefined),
    [segmentos]
  );

  const zonaAceptableStats = useMemo(() => {
    const aceptBands = segmentos.filter(s => (s.id === 'pausado' || s.id === 'optimo') && s.cantidad > 0);
    const totalVal = segmentos.reduce((a, b) => a + b.cantidad, 0);
    const aceptCant = aceptBands.reduce((a, b) => a + b.cantidad, 0);
    const wAvg = (arr, field) => {
      const valid = arr.filter(b => b[field] !== null && b[field] !== undefined && b.cantidad > 0);
      const tot = valid.reduce((a, b) => a + b.cantidad, 0);
      if (!tot) return null;
      return valid.reduce((a, b) => a + Number(b[field]) * b.cantidad, 0) / tot;
    };
    return {
      pct: totalVal > 0 ? (aceptCant * 100) / totalVal : 0,
      cantidad: aceptCant,
      calidad: wAvg(aceptBands, 'calidad_pct'),
      copa: wAvg(aceptBands, 'copa_pct')
    };
  }, [segmentos]);

  const diagnosticoRitmo = useMemo(() => {
    const aceptBands = segmentos.filter(s => (s.id === 'pausado' || s.id === 'optimo') && s.cantidad > 0);
    const extBands = segmentos.filter(s => (s.id === 'lento' || s.id === 'acelerado') && s.cantidad > 0);
    const wAvg = (arr, field) => {
      const valid = arr.filter(b => b[field] !== null && b[field] !== undefined && b.cantidad > 0);
      const tot = valid.reduce((a, b) => a + b.cantidad, 0);
      if (!tot) return null;
      return valid.reduce((a, b) => a + Number(b[field]) * b.cantidad, 0) / tot;
    };

    const lentoTotal = segmentos.filter(s => s.id === 'lento').reduce((a, b) => a + b.cantidad, 0);
    const rapidoTotal = segmentos.filter(s => s.id === 'rapido' || s.id === 'acelerado').reduce((a, b) => a + b.cantidad, 0);
    const totalVal = segmentos.reduce((a, b) => a + b.cantidad, 0);
    const aceptTotal = aceptBands.reduce((a, b) => a + b.cantidad, 0);
    const fueraAceptable = Math.max(0, totalVal - aceptTotal);

    const items = [
      { key: 'calidad_pct', label: 'Calidad Pauta', opt: wAvg(aceptBands, 'calidad_pct'), ext: wAvg(extBands, 'calidad_pct'), higherBetter: true, color: 'text-purple-300' },
      { key: 'copa_pct', label: 'Cierre COPA', opt: wAvg(aceptBands, 'copa_pct'), ext: wAvg(extBands, 'copa_pct'), higherBetter: true, color: 'text-emerald-300' },
      { key: 'corte_pct', label: 'Cortes Abruptos', opt: wAvg(aceptBands, 'corte_pct'), ext: wAvg(extBands, 'corte_pct'), higherBetter: false, color: 'text-rose-300' },
      { key: 'tension_pct', label: 'Tensión Emocional', opt: wAvg(aceptBands, 'tension_pct'), ext: wAvg(extBands, 'tension_pct'), higherBetter: false, color: 'text-amber-300' },
      { key: 'riesgo_pct', label: 'Riesgo Normativo', opt: wAvg(aceptBands, 'riesgo_pct'), ext: wAvg(extBands, 'riesgo_pct'), higherBetter: false, color: 'text-rose-300' },
      { key: 'motivo_pct', label: 'Captura Motivos', opt: wAvg(aceptBands, 'motivo_pct'), ext: wAvg(extBands, 'motivo_pct'), higherBetter: true, color: 'text-sky-300' }
    ].filter(i => i.opt !== null && i.opt !== undefined && i.ext !== null && i.ext !== undefined);

    return {
      extTotal: extBands.reduce((a, b) => a + b.cantidad, 0),
      fueraAceptable,
      fueraPct: totalVal > 0 ? (fueraAceptable * 100) / totalVal : 0,
      lentoTotal,
      rapidoTotal,
      foco: rapidoTotal > lentoTotal ? 'Frenar ritmo rápido/acelerado (>165 PPM)' : 'Agilizar ritmo muy lento (<100 PPM)',
      items
    };
  }, [segmentos]);

  const segmentosFiltrados = useMemo(() => {
    if (bandaFiltro === 'todas') return segmentos;
    return segmentos.filter(s => s.id === bandaFiltro);
  }, [segmentos, bandaFiltro]);

  const evolucionRaw = useMemo(() => {
    const src = Array.isArray(data?.evolucion) && data.evolucion.length > 0 ? data.evolucion : (propEvolucion || []);
    return src.map(d => ({
      ...d,
      FECHA: d.FECHA,
      PPM: Number(d.PPM || 0)
    }));
  }, [data, propEvolucion]);

  const evolucionHero = useMemo(() => {
    const arr = evolucionRaw.filter(d => d.PPM > 0);
    const series = arr.length <= 160
      ? arr
      : (() => {
          const step = Math.ceil(arr.length / 160);
          const s = arr.filter((_, i) => i % step === 0);
          const last = arr[arr.length - 1];
          if (s[s.length - 1] !== last) s.push(last);
          return s;
        })();

    const vals = arr.map(d => d.PPM);
    if (!vals.length) {
      return { series: [], yMin: 90, yMax: 180, optimos: 0, lentos: 0, rapidos: 0, minVal: 0, maxVal: 0 };
    }
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const yMin = Math.max(40, Math.floor(Math.min(minVal, 115) - 10));
    const yMax = Math.ceil(Math.max(maxVal, 175) + 8);

    return {
      series,
      yMin,
      yMax,
      optimos: vals.filter(v => v >= 130 && v <= 165).length,
      lentos: vals.filter(v => v < 130).length,
      rapidos: vals.filter(v => v > 165).length,
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1))
    };
  }, [evolucionRaw]);

  const porEjecutivo = useMemo(() => (Array.isArray(data?.por_ejecutivo) ? data.por_ejecutivo : []), [data]);
  const porEmpresa = useMemo(() => (Array.isArray(data?.por_empresa) ? data.por_empresa : []), [data]);
  const porContacto = useMemo(() => {
    const raw = Array.isArray(data?.por_contacto) ? data.por_contacto : [];
    const order = { CP: 1, CD: 2, CI: 3 };
    return [...raw].sort((a, b) => (order[a.codigo_contacto] || 9) - (order[b.codigo_contacto] || 9));
  }, [data]);

  const rankByExec = useMemo(() => {
    const sorted = [...porEjecutivo].sort((a, b) => {
      const optDiff = Number(b.pct_optimo || 0) - Number(a.pct_optimo || 0);
      if (optDiff !== 0) return optDiff;
      const copaDiff = Number(b.copa_pct || 0) - Number(a.copa_pct || 0);
      if (copaDiff !== 0) return copaDiff;
      return Number(b.total_gestiones || 0) - Number(a.total_gestiones || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.NOMBRE_EJECUTIVO, i + 1));
    return map;
  }, [porEjecutivo]);

  const rankingColumns = useMemo(() => {
    if (rankingViewMode === 'bandas') {
      return [
        { key: 'pct_lento', label: 'Lento', cluster: '< 100', textCls: 'text-rose-400', kind: 'neg', getVal: (e) => Number(e.pct_lento || 0) },
        { key: 'pct_pausado', label: 'Pausado', cluster: '100-129', textCls: 'text-amber-400', kind: 'neu', getVal: (e) => Number(e.pct_pausado || 0) },
        { key: 'pct_optimo', label: 'Óptimo', cluster: '130-165', textCls: 'text-emerald-400', kind: 'pos', getVal: (e) => Number(e.pct_optimo || 0) },
        { key: 'pct_rapido', label: 'Rápido', cluster: '166-200', textCls: 'text-cyan-400', kind: 'neu', getVal: (e) => Number(e.pct_rapido || 0) },
        { key: 'pct_acelerado', label: 'Aceler.', cluster: '> 200', textCls: 'text-pink-400', kind: 'neg', getVal: (e) => Number(e.pct_acelerado || 0) }
      ];
    }
    return [
      { key: 'calidad_pct', label: 'Calidad', cluster: 'Pauta QA', textCls: 'text-purple-400', kind: 'pos', getVal: (e) => Number(e.calidad_pct || 0) },
      { key: 'copa_pct', label: 'COPA', cluster: 'Cierre', textCls: 'text-emerald-400', kind: 'pos', getVal: (e) => Number(e.copa_pct || 0) },
      { key: 'corte_pct', label: 'Cortes', cluster: 'Abrupto', textCls: 'text-rose-400', kind: 'neg', getVal: (e) => Number(e.corte_pct || 0) },
      { key: 'dur_avg', label: 'Duración', cluster: 'Segundos', textCls: 'text-sky-400', kind: 'dur', getVal: (e) => Number(e.dur_avg || 0) },
      { key: 'palabras_avg', label: 'Palabras', cluster: 'Prom.', textCls: 'text-indigo-300', kind: 'int', getVal: (e) => Number(e.palabras_avg || 0) }
    ];
  }, [rankingViewMode]);

  const toggleRankingSort = useCallback((key) => {
    setRankingSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }, []);

  const rankingFiltrado = useMemo(() => {
    let result = [...porEjecutivo];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => (r.NOMBRE_EJECUTIVO || '').toLowerCase().includes(q));
    }
    if (filtroRitmo === 'optimo') {
      result = result.filter(r => Number(r.PPM || 0) >= 130 && Number(r.PPM || 0) <= 165);
    } else if (filtroRitmo === 'lento') {
      result = result.filter(r => Number(r.PPM || 0) > 0 && Number(r.PPM || 0) < 120);
    } else if (filtroRitmo === 'rapido') {
      result = result.filter(r => Number(r.PPM || 0) > 165);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    result.sort((a, b) => (Number(a[key] || 0) - Number(b[key] || 0)) * factor);
    return result;
  }, [porEjecutivo, searchEjecutivo, filtroRitmo, rankingSort]);

  const rankingCompareColumns = useMemo(
    () => [
      { key: 'pct_lento', label: 'Lento', fullLabel: 'Lento (< 100 PPM)', clusterShort: '< 100 PPM', getVal: (e) => Number(e?.pct_lento || 0) },
      { key: 'pct_pausado', label: 'Pausado', fullLabel: 'Pausado (100–129 PPM)', clusterShort: '100–129 PPM', getVal: (e) => Number(e?.pct_pausado || 0) },
      { key: 'pct_optimo', label: 'Óptimo', fullLabel: 'Óptimo (130–165 PPM)', clusterShort: '130–165 PPM', getVal: (e) => Number(e?.pct_optimo || 0) },
      { key: 'pct_rapido', label: 'Rápido', fullLabel: 'Rápido (166–200 PPM)', clusterShort: '166–200 PPM', getVal: (e) => Number(e?.pct_rapido || 0) },
      { key: 'pct_acelerado', label: 'Aceler.', fullLabel: 'Acelerado (> 200 PPM)', clusterShort: '> 200 PPM', getVal: (e) => Number(e?.pct_acelerado || 0) }
    ],
    []
  );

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
    entityKey: 'NOMBRE_EJECUTIVO',
    getScore: useCallback((e) => Number(e?.pct_optimo || 0), [])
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
    rankingFiltrado: porEmpresa,
    entityKey: 'EMPRESA',
    getScore: useCallback((c) => Number(c?.pct_optimo || 0), [])
  });

  const exportarCSV = useCallback(() => {
    if (!rankingFiltrado.length) return;
    const headers = [
      'Ranking Ritmo', 'Ejecutivo', 'Gestiones', 'PPM Promedio',
      '% Optimo (130-165)', '% Lento (<100)', '% Pausado (100-129)',
      '% Rapido (166-200)', '% Acelerado (>200)',
      'Calidad %', 'COPA %', 'Cortes Abruptos %', 'Duracion Prom (s)', 'Palabras Prom'
    ];
    const rows = rankingFiltrado.map(e => [
      rankByExec.get(e.NOMBRE_EJECUTIVO) || '',
      `"${e.NOMBRE_EJECUTIVO}"`,
      e.total_gestiones || 0,
      Number(e.PPM || 0).toFixed(1),
      `${Number(e.pct_optimo || 0).toFixed(1)}%`,
      `${Number(e.pct_lento || 0).toFixed(1)}%`,
      `${Number(e.pct_pausado || 0).toFixed(1)}%`,
      `${Number(e.pct_rapido || 0).toFixed(1)}%`,
      `${Number(e.pct_acelerado || 0).toFixed(1)}%`,
      `${Number(e.calidad_pct || 0).toFixed(1)}%`,
      `${Number(e.copa_pct || 0).toFixed(1)}%`,
      e.corte_pct !== undefined && e.corte_pct !== null ? `${Number(e.corte_pct).toFixed(1)}%` : '',
      Number(e.dur_avg || 0).toFixed(1),
      Math.round(Number(e.palabras_avg || 0))
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_PPM_Ritmo_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingFiltrado, rankByExec]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'ritmo') {
        setTab('ritmo');
        await new Promise((r) => setTimeout(r, 350));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const totalCasos = Number(stats.total_casos || 0);
      const muestraTxt = totalCasos > 0
        ? `${totalCasos.toLocaleString('es-CL')} casos${stats.duracion_total_seg ? ` · ${formatDurTotal(stats.duracion_total_seg)}` : ''}`
        : `${porEjecutivo.length} ejecutivos`;
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Alcance Duración', minDur >= 30 ? 'Solo conversaciones sustantivas (≥ 30s)' : 'Todas las llamadas (incluye cortes < 30s)'],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contSel?.length ? contSel.join(', ') : 'Todos (CP, CD, CI)'],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Ritmo Promedio', `${Number(stats.ppm_avg || 0).toFixed(1)} PPM · ${Number(stats.pct_optimo || 0).toFixed(1)}% en Zona Óptima (130–165) · Cal ${Number(stats.optimo_calidad_pct || 0).toFixed(1)}% / COPA ${Number(stats.optimo_copa_pct || 0).toFixed(1)}%`]
      ];
      await exportPpmPdf({
        refs: { kpisRef, matrizRef, cardsRef, contactoRef, evolucionRef },
        meta,
        rankingRows: rankingFiltrado,
        rankByExec
      });
    } catch (err) {
      console.error('Error generando informe PDF PPM:', err);
      alert('No se pudo generar el informe PDF de PPM.');
    } finally {
      if (prevTab !== 'ritmo') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, stats, minDur, porEjecutivo.length, fechaInicio, fechaFin, empsSel, contSel, ejesSel, rankingFiltrado, rankByExec]);

  const copiarPautaRitmo = useCallback((exec) => {
    if (!exec) return;
    const ppm = Number(exec.PPM || 0);
    const band = getBandForPpm(ppm);
    const texto = `PAUTA DE RITMO Y DICCIÓN CONVERSACIONAL - TOK3M
EJECUTIVO: ${exec.NOMBRE_EJECUTIVO}
PPM PROMEDIO: ${ppm.toFixed(1)} PPM (${band.segmento}) | EN ZONA ÓPTIMA (130-165): ${Number(exec.pct_optimo || 0).toFixed(1)}%
GESTIONES: ${Number(exec.total_gestiones || 0).toLocaleString()} | DURACIÓN PROM: ${Number(exec.dur_avg || 0).toFixed(1)}s

⏱️ DISTRIBUCIÓN POR BANDA DE VELOCIDAD:
  • Lento (<100 PPM): ${Number(exec.pct_lento || 0).toFixed(1)}%
  • Pausado (100-129 PPM): ${Number(exec.pct_pausado || 0).toFixed(1)}%
  • Óptimo (130-165 PPM): ${Number(exec.pct_optimo || 0).toFixed(1)}%
  • Rápido (166-200 PPM): ${Number(exec.pct_rapido || 0).toFixed(1)}%
  • Acelerado (>200 PPM): ${Number(exec.pct_acelerado || 0).toFixed(1)}%

🎯 IMPACTO EN RESULTADOS:
  • Calidad Pauta: ${Number(exec.calidad_pct || 0).toFixed(1)}% | Cierre COPA: ${Number(exec.copa_pct || 0).toFixed(1)}% | Cortes Abruptos: ${Number(exec.corte_pct || 0).toFixed(1)}%

💡 FOCO DE COACHING VOCAL:
  1. ${ppm < 120 ? 'Agilizar apertura y reducir pausas muertas entre saludo y motivo para evitar cortes tempranos.' : ppm > 165 ? 'Modular velocidad al entregar montos y canales de pago para sostener claridad y cierre.' : 'Mantener cadencia actual dentro de la banda 130-165 PPM enfatizando pausas clave al confirmar fecha de pago.'}
`;
    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  const hasData = Number(stats.total_casos || 0) > 0 || evolucionRaw.length > 0 || porEjecutivo.length > 0;
  if (isFetching && !hasData) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 font-['Montserrat']">
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/30 p-8 md:p-12 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(34,211,238,0.2)]">
            <div className="w-7 h-7 rounded-full border-3 border-cyan-400 border-t-transparent animate-spin" />
          </div>
          <p className="text-base md:text-lg font-black uppercase tracking-widest text-white">
            Analizando Ritmo &amp; Bandas PPM...
          </p>
          <p className="text-xs text-gray-400 mt-1.5 max-w-md">
            Procesando llamadas individuales, calculando zona óptima (130–165 PPM) y correlacionando con Calidad, COPA y Cortes Abruptos.
          </p>
          <div className="w-full max-w-sm h-1.5 bg-gray-800 rounded-full overflow-hidden mt-5">
            <div className="h-full w-2/3 bg-gradient-to-r from-cyan-500 to-emerald-400 rounded-full animate-pulse" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-[#141d2f]/65 border border-white/10 rounded-2xl p-5 h-32 animate-pulse space-y-3">
              <div className="h-3 w-28 bg-white/10 rounded" />
              <div className="h-8 w-24 bg-white/10 rounded" />
              <div className="h-2 w-full bg-white/10 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border border-dashed border-white/15 rounded-3xl bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-3xl mb-4 text-cyan-400">
          <AppleEmoji emoji="⏱️" className="w-9 h-9" />
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">No hay datos de PPM disponibles</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">Verifica que el rango de fechas y filtros seleccionados contengan llamadas transcritas.</p>
      </div>
    );
  }

  const promedioGeneral = Number(stats.ppm_avg || 0);
  const bandaActual = getBandForPpm(promedioGeneral);
  const pctOptimo = Number(stats.pct_optimo || 0);
  const pctLento = Number(stats.pct_lento || 0);
  const pctRapido = Number(stats.pct_rapido || 0);

  return (
    <div className="relative space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {isFetching && (
        <div className="sticky top-3 z-40 flex justify-center pointer-events-none">
          <div className="bg-[#0B0F19]/95 border border-cyan-400/50 text-cyan-200 px-4 py-2 rounded-full shadow-[0_0_25px_rgba(34,211,238,0.25)] backdrop-blur-xl flex items-center gap-2.5 text-xs font-black uppercase tracking-wider">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
            <span>Actualizando bandas PPM y métricas...</span>
          </div>
        </div>
      )}

      {/* HEADER PRINCIPAL CON TABS, EXPLICACIÓN PPM Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden space-y-4">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyan-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(34,211,238,0.2)] shrink-0">
              <AppleEmoji emoji="⏱️" className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-400">Speech Pace &amp; Conversational Rhythm</span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  ÓPTIMO 130–165 PPM · ACEPTABLE 100–165
                </span>
              </div>
              <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
                PPM &amp; Ritmo Conversacional
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
              <button
                onClick={() => setTab('ritmo')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'ritmo'
                    ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`}
              >
                <AppleEmoji emoji="⏱️" className="w-3.5 h-3.5" />
                <span>Ritmo &amp; Bandas</span>
              </button>
              <button
                onClick={() => setTab('ranking')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'ranking'
                    ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-lg shadow-emerald-500/20'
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
                    ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg shadow-indigo-500/20'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`}
              >
                <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" />
                <span>Carteras</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPpmDetalle(true)}
              title="Abrir inspección detallada de PPM por días, bandas y ejecutivos"
              className="flex items-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 hover:text-white border border-cyan-500/35 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
              <span>Inspeccionar a Fondo</span>
            </button>
            <button
              onClick={exportarCSV}
              title="Descargar ranking y métricas PPM en CSV"
              className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-cyan-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              onClick={handleExportarPDF}
              disabled={exportingPdf}
              title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
              className="flex items-center gap-2 bg-gradient-to-r from-cyan-500/15 to-emerald-500/15 text-cyan-200 hover:text-white border border-cyan-400/40 hover:border-cyan-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-cyan-500/10"
            >
              <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'PDF...' : 'Exportar PDF'}</span>
            </button>
          </div>
        </div>

        {/* EXPLICACIÓN DEL ANÁLISIS PPM */}
        <div className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-gray-300 leading-relaxed">
          <div className="bg-[#0B0F19]/65 rounded-2xl px-3.5 py-2.5 border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 block mb-0.5">¿Qué se mide?</span>
            Velocidad verbal en <b className="text-white">Palabras Por Minuto (PPM)</b> = total de palabras habladas dividido por duración de la llamada.
          </div>
          <div className="bg-[#0B0F19]/65 rounded-2xl px-3.5 py-2.5 border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block mb-0.5">¿Para qué sirve?</span>
            Cruza el ritmo del habla con <b className="text-purple-300">Calidad</b>, <b className="text-emerald-300">COPA</b>, <b className="text-rose-300">Cortes</b>, <b className="text-amber-300">Emoción</b> y <b className="text-sky-300">Motivos</b> para detectar si se habla muy lento o atropellado.
          </div>
          <div className="bg-[#0B0F19]/65 rounded-2xl px-3.5 py-2.5 border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 block mb-0.5">¿Cómo se lee?</span>
            <b className="text-emerald-300">130–165 PPM</b> es óptimo (<b className="text-cyan-200">100–165</b> aceptable). Bajo <b>100</b> hay baja fluidez/deserción; sobre <b>200</b> cae el cierre y sube la fricción.
          </div>
        </div>
      </div>

      {/* BARRA OPTATIVA DE ALCANCE POR DURACIÓN */}
      {onChangeMinDur && (
        <div className="bg-[#141d2f]/75 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🎛️" className="w-4 h-4" /></span>
            <span className="text-[11px] font-bold text-gray-300">
              {minDur >= 30
                ? 'Modo Sustantivo activo: excluye saludos y cortes breves (< 30s) para medir cadencia real de negociación.'
                : 'Mostrando todas las llamadas registradas (incluye cortes tempranos < 30s).'}
            </span>
          </div>
          <div className="bg-[#0B0F19] p-1 rounded-xl border border-white/10 inline-flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onChangeMinDur(0)}
              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minDur === 0
                  ? 'bg-white text-black shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Todas las llamadas
            </button>
            <button
              type="button"
              disabled={stats.fuente === 'maestro'}
              title={stats.fuente === 'maestro' ? 'Disponible cuando hay base local de llamadas' : 'Filtrar solo conversaciones de 30 segundos o más'}
              onClick={() => onChangeMinDur(30)}
              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                minDur >= 30
                  ? 'bg-gradient-to-r from-cyan-600 to-emerald-600 text-white shadow'
                  : 'text-cyan-300 hover:bg-cyan-500/10'
              }`}
            >
              Solo Conversaciones &ge; 30s
            </button>
          </div>
        </div>
      )}

      {/* 4 MACRO KPI CARDS NO REDUNDANTES */}
      {(() => {
        const totalCasos = Number(stats.total_casos || 0);
        const totalValidas = Number(stats.total_validas || totalCasos);
        const cp = Number(stats.casos_cp || 0);
        const cd = Number(stats.casos_cd || 0);
        const ci = Number(stats.casos_ci || 0);
        const pctOf = (n) => (totalCasos > 0 ? Math.round((n * 100) / totalCasos) : 0);
        const diasCount = Number(stats.dias_count || 0);
        const promDiario = diasCount > 0 ? Math.round(totalCasos / diasCount) : 0;

        return (
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: RITMO PROMEDIO & ZONA ÓPTIMA */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all flex flex-col justify-between">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl group-hover:bg-cyan-500/10 transition-all pointer-events-none" />
              <div className="flex justify-between items-start mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Ritmo Promedio</span>
                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${bandaActual.badge.cls}`}>
                  {bandaActual.segmento}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">{promedioGeneral.toFixed(1)}</span>
                <span className="text-[11px] text-cyan-300 font-black">PPM</span>
              </div>
              <div>
                <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-1.5 flex">
                  <div className="h-full bg-amber-400" style={{ width: `${pctLento}%` }} title={`Lento/Pausado: ${pctLento}%`} />
                  <div className="h-full bg-emerald-400" style={{ width: `${pctOptimo}%` }} title={`Óptimo 130-165: ${pctOptimo}%`} />
                  <div className="h-full bg-pink-400" style={{ width: `${pctRapido}%` }} title={`Rápido/Acelerado: ${pctRapido}%`} />
                </div>
                <div className="flex justify-between items-center text-[10px] font-bold">
                  <span className="text-emerald-300 font-mono">Óptimo: {pctOptimo.toFixed(1)}%</span>
                  <span className="text-gray-400 font-mono">&lt;130: {pctLento.toFixed(0)}% · &gt;165: {pctRapido.toFixed(0)}%</span>
                </div>
              </div>
            </div>

            {/* KPI 2: CASOS AUDITADOS & LECTURA VÁLIDA */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-indigo-500/40 transition-all flex flex-col justify-between">
              <div className="flex justify-between items-start mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Casos Evaluados</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="📞" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                    {totalValidas.toLocaleString('es-CL')}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold uppercase ml-1">válidas</span>
                </div>
                {Number(stats.sin_lectura || 0) > 0 && (
                  <span className="text-[10px] text-gray-400 font-mono">
                    +{Number(stats.sin_lectura).toLocaleString('es-CL')} s/voz
                  </span>
                )}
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

            {/* KPI 3: DURACIÓN DE AUDIO & DENSIDAD VERBAL */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-sky-500/40 transition-all flex flex-col justify-between">
              <div className="flex justify-between items-start mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">Duración &amp; Densidad</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🎙️" className="w-4 h-4" /></span>
              </div>
              {stats.duracion_promedio_seg !== null && stats.duracion_promedio_seg !== undefined ? (
                <>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <div>
                      <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                        {formatDurCorta(stats.duracion_promedio_seg)}
                      </span>
                      <span className="text-[10px] text-gray-400 font-bold ml-1.5">prom.</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-200 border border-sky-400/30 text-[11px] font-black font-mono">
                      {formatDurTotal(stats.duracion_total_seg)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                    <span><b className="text-gray-200 font-mono">{stats.palabras_promedio || 0}</b> pal/llamada</span>
                    {stats.corte_pct !== null && stats.corte_pct !== undefined && (
                      <span className="text-rose-300 font-bold">Cortes: {Number(stats.corte_pct).toFixed(1)}%</span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                      {Number(stats.calidad_avg || 0).toFixed(1)}%
                    </span>
                    <span className="text-xs text-gray-400 font-bold">Calidad</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Métricas agregadas desde resumen maestro
                  </div>
                </>
              )}
            </div>

            {/* KPI 4: ZONA ACEPTABLE (PAUSADO + ÓPTIMO: 100-165 PPM) */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all flex flex-col justify-between">
              <div className="flex justify-between items-start mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Zona Aceptable (100–165)</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="🎯" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-emerald-300 font-mono leading-none">
                    {zonaAceptableStats.pct.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">en rango</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 text-[10px] font-black font-mono">
                    COPA {Number(zonaAceptableStats.copa ?? stats.copa_avg ?? 0).toFixed(1)}%
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-purple-500/15 text-purple-200 border border-purple-400/30 text-[10px] font-black font-mono">
                    Cal {Number(zonaAceptableStats.calidad ?? stats.calidad_avg ?? 0).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>Pausado + Óptimo (sin extremos)</span>
                <span>{Number(stats.ejecutivos_count || porEjecutivo.length)} ejec · {diasCount}d</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: RITMO & BANDAS DE VELOCIDAD */}
      {/* ========================================================================= */}
      {tab === 'ritmo' && (
        <div className="space-y-6">
          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                      Impacto del Ritmo en Calidad, COPA y Cortes
                    </h3>
                    {bandaFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setBandaFiltro('todas')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 hover:bg-cyan-500/25 cursor-pointer transition-all"
                      >
                        Ver todas (5) ✕
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium mt-0.5">Cómo varía la efectividad y el abandono según la velocidad en palabras por minuto</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImpactHelp(v => !v)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border transition-all cursor-pointer ${
                      showImpactHelp
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                        : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                    }`}
                  >
                    ? Cómo leer
                  </button>
                  <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10 flex-wrap">
                    {[
                      { id: 'impacto', label: 'Calidad · COPA · Cortes' },
                      ...(hasCrossMetrics ? [{ id: 'cruce', label: 'Riesgo · Emoción · Motivos' }] : []),
                      { id: 'pct', label: 'Volumen %' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChartMetric(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                          chartMetric === m.id
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                            : 'text-gray-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {showImpactHelp && (
                <div className="mb-3 p-3 rounded-2xl bg-[#0B0F19]/90 border border-cyan-500/25 text-[11px] text-gray-300 leading-relaxed grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <span className="text-emerald-300 font-black">↑ Más alto es mejor:</span> en <b className="text-purple-300">Calidad</b>, <b className="text-emerald-300">COPA</b>, <b className="text-emerald-300">Señal Positiva</b> y <b className="text-sky-300">Captura de Motivos</b>, barras altas indican mejor gestión.
                  </div>
                  <div>
                    <span className="text-rose-300 font-black">↓ Más bajo es mejor:</span> en <b className="text-rose-300">Cortes Abruptos</b>, <b className="text-rose-300">Riesgo</b> y <b className="text-amber-300">Tensión</b>, barras bajas indican menos fricción. Haz clic en una tarjeta inferior para filtrar una banda.
                  </div>
                </div>
              )}

              <div className="h-[320px] md:h-[345px] w-full shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={segmentosFiltrados}
                    margin={{ top: 24, bottom: 26, left: -12, right: 16 }}
                    barCategoryGap="18%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                    <XAxis
                      dataKey="segmento"
                      stroke="#9CA3AF"
                      interval={0}
                      fontSize={11}
                      fontWeight="800"
                      height={42}
                    />
                    <YAxis
                      domain={[0, (dataMax) => Math.max(40, Math.ceil(dataMax + 10))]}
                      stroke="#64748b"
                      tickFormatter={(v) => `${v}%`}
                      fontSize={11}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<BandBarTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    {chartMetric === 'impacto' ? (
                      <>
                        <Bar dataKey="calidad_pct" name="Calidad %" fill="#a855f7" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                          <LabelList dataKey="calidad_pct" position="top" formatter={(v) => `${Number(v).toFixed(0)}%`} style={{ fill: '#d8b4fe', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                        <Bar dataKey="copa_pct" name="COPA %" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                          <LabelList dataKey="copa_pct" position="top" formatter={(v) => `${Number(v).toFixed(0)}%`} style={{ fill: '#6ee7b7', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                        {segmentosFiltrados.some(s => s.corte_pct !== null) && (
                          <Bar dataKey="corte_pct" name="Cortes %" fill="#f43f5e" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                            <LabelList dataKey="corte_pct" position="top" formatter={(v) => `${Number(v).toFixed(0)}%`} style={{ fill: '#fda4af', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                          </Bar>
                        )}
                      </>
                    ) : chartMetric === 'cruce' ? (
                      <>
                        <Bar dataKey="riesgo_pct" name="Riesgo %" fill="#f43f5e" radius={[5, 5, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          <LabelList dataKey="riesgo_pct" position="top" formatter={(v) => `${Number(v || 0).toFixed(1)}%`} style={{ fill: '#fda4af', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                        <Bar dataKey="tension_pct" name="Tensión %" fill="#f59e0b" radius={[5, 5, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          <LabelList dataKey="tension_pct" position="top" formatter={(v) => `${Number(v || 0).toFixed(1)}%`} style={{ fill: '#fcd34d', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                        <Bar dataKey="positiva_pct" name="Positiva %" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          <LabelList dataKey="positiva_pct" position="top" formatter={(v) => `${Number(v || 0).toFixed(1)}%`} style={{ fill: '#6ee7b7', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                        <Bar dataKey="motivo_pct" name="Motivos %" fill="#38bdf8" radius={[5, 5, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          <LabelList dataKey="motivo_pct" position="top" formatter={(v) => `${Number(v || 0).toFixed(1)}%`} style={{ fill: '#7dd3fc', fontSize: 9, fontWeight: 900, fontFamily: 'monospace' }} />
                        </Bar>
                      </>
                    ) : (
                      <Bar dataKey="pct" name="Volumen %" radius={[6, 6, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                        <LabelList
                          dataKey="pct"
                          position="top"
                          formatter={(v) => `${Number(v).toFixed(1)}%`}
                          style={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 900, fontFamily: 'monospace' }}
                        />
                        {segmentosFiltrados.map((entry) => (
                          <Cell key={entry.id} fill={BAND_META[entry.id]?.color || '#06b6d4'} />
                        ))}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 pt-3 border-t border-white/10 flex flex-wrap justify-between items-center gap-2 text-[11px] text-gray-400">
                {chartMetric === 'cruce' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1.5 text-rose-300 font-bold"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Riesgo Normativo</span>
                    <span className="flex items-center gap-1.5 text-amber-300 font-bold"><span className="w-2 h-2 rounded-full bg-amber-500"></span> Tensión Emocional</span>
                    <span className="flex items-center gap-1.5 text-emerald-300 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Señal Positiva</span>
                    <span className="flex items-center gap-1.5 text-sky-300 font-bold"><span className="w-2 h-2 rounded-full bg-sky-400"></span> Captura Motivos</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1.5 text-purple-300 font-bold"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Calidad Pauta (↑)</span>
                    <span className="flex items-center gap-1.5 text-emerald-300 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Compromiso COPA (↑)</span>
                    <span className="flex items-center gap-1.5 text-rose-300 font-bold"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Cortes Abruptos (↓)</span>
                  </div>
                )}
                <span className="text-[10px] text-gray-500">La banda Óptima (130–165 PPM) equilibra adherencia, claridad y menor fricción</span>
              </div>
            </div>

            {/* PANEL DE VALOR: DIAGNÓSTICO ZONA ACEPTABLE VS BANDAS EXTREMAS + CRUCE MULTI-MÓDULO */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <AppleEmoji emoji="🎯" className="w-4 h-4" /> Aceptable vs Extremos
                  </h3>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    100–165 PPM
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 mb-3">
                  Comparativa de <b className="text-emerald-300">Pausado + Óptimo</b> frente a extremos (&lt;100 o &gt;200 PPM) en los 4 módulos
                </p>

                <div className="space-y-2">
                  {diagnosticoRitmo.items.map(item => {
                    const diff = Number(item.opt) - Number(item.ext);
                    const favorable = item.higherBetter ? diff >= 0 : diff <= 0;
                    const diffTxt = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} pts`;
                    return (
                      <div key={item.key} className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`text-[11px] font-black ${item.color}`}>{item.label}</div>
                          <div className="text-[10px] font-mono text-gray-400">
                            Acep: <b className="text-white">{Number(item.opt).toFixed(1)}%</b> · Ext: <b className="text-gray-300">{Number(item.ext).toFixed(1)}%</b>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-black border shrink-0 ${
                          favorable
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}>
                          {diffTxt}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/10 bg-[#0B0F19]/60 rounded-2xl p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className="text-cyan-300">Foco de Coaching</span>
                  <span className="text-gray-400 font-mono">{diagnosticoRitmo.fueraPct.toFixed(0)}% fuera (100–165)</span>
                </div>
                <p className="text-[11px] text-gray-200 font-bold leading-snug">
                  {diagnosticoRitmo.foco}
                </p>
                <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
                  <span>🐢 &lt;100 PPM: <b className="text-amber-300">{diagnosticoRitmo.lentoTotal.toLocaleString('es-CL')}</b></span>
                  <span>⚡ &gt;165 PPM: <b className="text-pink-300">{diagnosticoRitmo.rapidoTotal.toLocaleString('es-CL')}</b></span>
                </div>
              </div>
            </div>
          </div>

          {/* GRID DE LAS 5 BANDAS */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="⏱️" className="w-4 h-4" /> Desglose por Banda de Velocidad ({segmentosFiltrados.length} Bandas)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Haz clic en cualquier tarjeta para filtrar el gráfico superior · Verde = Zona Óptima (130–165 PPM)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {segmentosFiltrados.map((band) => {
                const meta = BAND_META[band.id] || BAND_META.optimo;
                const isOpt = band.id === 'optimo';
                const isCrit = band.id === 'lento' || band.id === 'acelerado';
                const isSelected = bandaFiltro === band.id;

                const cardCls = isOpt
                  ? 'bg-gradient-to-br from-emerald-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-emerald-500/35 hover:border-emerald-400/60'
                  : isCrit
                  ? 'bg-gradient-to-br from-rose-500/[0.10] via-[#141d2f]/90 to-[#0d1527]/95 border-rose-500/30 hover:border-rose-400/55'
                  : 'bg-gradient-to-br from-cyan-500/[0.06] via-[#141d2f]/90 to-[#0d1527]/95 border-white/10 hover:border-white/25';

                return (
                  <button
                    type="button"
                    key={band.id}
                    onClick={() => setBandaFiltro(isSelected ? 'todas' : band.id)}
                    className={`text-left cursor-pointer backdrop-blur-md p-5 rounded-3xl border transition-all duration-300 flex flex-col justify-between ${cardCls} ${isSelected ? 'ring-2 ring-cyan-400/70' : ''}`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <span className={`text-[10px] font-black uppercase tracking-wider ${meta.textCls}`}>
                          {band.rango}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${meta.badge.cls}`}>
                          {meta.badge.txt}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 mb-2">
                        <span
                          className="inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0"
                          style={{ backgroundColor: `${meta.color}18`, borderColor: `${meta.color}40` }}
                        >
                          <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
                        </span>
                        <div>
                          <h5 className="text-sm font-black text-white leading-tight">{band.segmento}</h5>
                          <span className="text-[10px] font-mono text-gray-400">{band.cantidad.toLocaleString('es-CL')} llamadas</span>
                        </div>
                      </div>

                      <p className="text-[11px] text-gray-300/80 leading-relaxed mb-3">{meta.desc}</p>

                      <div className="mb-3">
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Participación</span>
                          <span className="text-2xl font-black font-mono leading-none" style={{ color: meta.color }}>
                            {band.pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full bg-[#0B0F19]/80 h-2 rounded-full overflow-hidden border border-white/5">
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(band.pct * 1.8, 100)}%`, backgroundColor: meta.color }} />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-1.5 text-center font-mono">
                      <div className="bg-[#0B0F19]/70 rounded-xl p-1.5">
                        <div className="text-[8px] text-gray-400 uppercase font-bold">Calidad</div>
                        <div className="text-xs font-black text-purple-300">{band.calidad_pct.toFixed(1)}%</div>
                      </div>
                      <div className="bg-[#0B0F19]/70 rounded-xl p-1.5">
                        <div className="text-[8px] text-gray-400 uppercase font-bold">COPA</div>
                        <div className="text-xs font-black text-emerald-300">{band.copa_pct.toFixed(1)}%</div>
                      </div>
                      <div className="bg-[#0B0F19]/70 rounded-xl p-1.5">
                        <div className="text-[8px] text-gray-400 uppercase font-bold">Cortes</div>
                        <div className="text-xs font-black text-rose-300">
                          {band.corte_pct !== null ? `${band.corte_pct.toFixed(0)}%` : '—'}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* COMPARATIVA VISUAL POR TIPO DE CONTACTO (CP vs CD vs CI) */}
          {porContacto.length > 0 && (
            <div ref={contactoRef} className="bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
                <div>
                  <h4 className="text-sm md:text-base font-black text-white uppercase flex items-center gap-2">
                    <AppleEmoji emoji="📞" className="w-4 h-4" /> Comparativa de Ritmo por Tipo de Contacto (CP vs CD vs CI)
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Diferencia de velocidad en PPM, zona óptima y densidad verbal según resultado de contactabilidad
                  </p>
                </div>
                <span className="text-[10px] font-mono font-black uppercase px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Referencia: 130–165 PPM
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {porContacto.map(c => {
                  const code = String(c.codigo_contacto || 'OTRO');
                  const ppm = Number(c.ppm_avg || 0);
                  const band = getBandForPpm(ppm);
                  const opt = Number(c.pct_optimo || 0);
                  const labelMap = {
                    CP: { title: 'CP · Titular con Compromiso', ring: 'border-emerald-500/35 hover:border-emerald-400/60', accent: 'text-emerald-300' },
                    CD: { title: 'CD · Contacto Directo Sin Acuerdo', ring: 'border-sky-500/35 hover:border-sky-400/60', accent: 'text-sky-300' },
                    CI: { title: 'CI · Contacto Indirecto / Tercero', ring: 'border-purple-500/35 hover:border-purple-400/60', accent: 'text-purple-300' }
                  };
                  const cfg = labelMap[code] || { title: code, ring: 'border-white/15', accent: 'text-cyan-300' };

                  return (
                    <div key={code} className={`bg-[#0B0F19]/80 rounded-2xl p-4 border transition-all ${cfg.ring}`}>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <div>
                          <span className={`text-xs font-black uppercase tracking-tight ${cfg.accent}`}>{cfg.title}</span>
                          <div className="text-[10px] text-gray-400 font-mono mt-0.5">
                            {Number(c.total_gestiones || 0).toLocaleString('es-CL')} llam. ({Number(c.pct_total || 0).toFixed(1)}%)
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${band.badge.cls}`}>
                          {band.segmento}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between my-2.5">
                        <div>
                          <span className="text-2xl sm:text-3xl font-black font-mono text-white">{ppm.toFixed(1)}</span>
                          <span className="text-[10px] text-cyan-300 font-bold ml-1">PPM</span>
                        </div>
                        <span className="text-xs font-mono font-black text-emerald-300">
                          {opt.toFixed(1)}% Óptimo
                        </span>
                      </div>

                      <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden mb-3">
                        <div className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 rounded-full" style={{ width: `${Math.min(opt, 100)}%` }} />
                      </div>

                      <div className="grid grid-cols-4 gap-1 text-center font-mono text-[10px] pt-2 border-t border-white/10">
                        <div>
                          <div className="text-[8px] text-gray-500 uppercase">Dur.</div>
                          <div className="text-gray-200 font-bold">{formatDurCorta(c.dur_avg)}</div>
                        </div>
                        <div>
                          <div className="text-[8px] text-gray-500 uppercase">Pal.</div>
                          <div className="text-gray-200 font-bold">{c.palabras_avg ?? '—'}</div>
                        </div>
                        <div>
                          <div className="text-[8px] text-gray-500 uppercase">Calidad</div>
                          <div className="text-purple-300 font-bold">{Number(c.calidad_pct || 0).toFixed(1)}%</div>
                        </div>
                        <div>
                          <div className="text-[8px] text-gray-500 uppercase">Cortes</div>
                          <div className="text-rose-300 font-bold">{c.corte_pct !== null && c.corte_pct !== undefined ? `${Number(c.corte_pct).toFixed(0)}%` : '—'}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* BANNER FOOTER: EVOLUCIÓN HISTÓRICA DE PPM CON BANDA ÓPTIMA SOMBREADA */}
          <div ref={evolucionRef} className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-cyan-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                  Evolución Histórica de Velocidad (PPM)
                </h4>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  Rango diario observado ({evolucionHero.minVal} – {evolucionHero.maxVal} PPM) con franja sombreada en Zona Óptima (130–165 PPM)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Lento &lt;130: {evolucionHero.lentos}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  Óptimo 130–165: {evolucionHero.optimos}d
                </span>
                <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase bg-pink-500/15 text-pink-300 border border-pink-500/30">
                  Rápido &gt;165: {evolucionHero.rapidos}d
                </span>
                <div className="text-2xl md:text-3xl font-black text-cyan-300 bg-[#0B0F19] px-4 py-1.5 rounded-xl border border-white/10 font-mono ml-1">
                  {promedioGeneral.toFixed(1)} <span className="text-xs text-gray-400">PPM</span>
                </div>
              </div>
            </div>

            <div className="h-[220px] md:h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucionHero.series} margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="gradPpmFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <ReferenceArea y1={130} y2={165} fill="#10b981" fillOpacity={0.10} ifOverflow="extendDomain" />
                  <XAxis
                    dataKey="FECHA"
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
                    fontSize={11}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<EvolucionTooltip />} />
                  <ReferenceLine
                    y={130}
                    ifOverflow="extendDomain"
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{ value: '130 PPM Mín. Óptimo', fill: '#34d399', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <ReferenceLine
                    y={165}
                    ifOverflow="extendDomain"
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: '165 PPM Máx. Óptimo', fill: '#fbbf24', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="PPM"
                    stroke="#22d3ee"
                    fill="url(#gradPpmFill)"
                    strokeWidth={3}
                    dot={evolucionHero.series.length <= 45 ? { r: 2.5, fill: '#f8fafc', strokeWidth: 1.5, stroke: '#0B0F19' } : false}
                    activeDot={{ r: 5, fill: '#f8fafc', stroke: '#22d3ee', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING DE RITMO POR EJECUTIVO */}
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
                  className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-cyan-400 focus:outline-none transition-all placeholder-gray-500"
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
                  onClick={() => setFiltroRitmo('todos')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroRitmo === 'todos' ? 'bg-white text-black border-white' : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos ({porEjecutivo.length})
                </button>
                <button
                  onClick={() => setFiltroRitmo('optimo')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroRitmo === 'optimo' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                  }`}
                >
                  Óptimos (130–165)
                </button>
                <button
                  onClick={() => setFiltroRitmo('lento')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroRitmo === 'lento' ? 'bg-amber-500 text-white border-amber-400' : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                  }`}
                >
                  Lentos (&lt;120)
                </button>
                <button
                  onClick={() => setFiltroRitmo('rapido')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroRitmo === 'rapido' ? 'bg-pink-500 text-white border-pink-400' : 'bg-[#0B0F19] text-pink-400 border-pink-500/30 hover:bg-pink-500/10'
                  }`}
                >
                  Rápidos (&gt;165)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Detalle:</span>
              <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('impacto')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'impacto'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Impacto (Calidad / COPA / Cortes)
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('bandas')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'bandas'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Distribución 5 Bandas (%)
                </button>
              </div>
            </div>
          </div>

          <EjecutivosComparativaChart
            title="Comparativa de Ejecutivos por Banda de Velocidad (PPM)"
            subtitleNoun="bandas PPM"
            entityKey="NOMBRE_EJECUTIVO"
            rankingFiltrado={rankingFiltrado}
            rankingColumns={rankingCompareColumns}
            comparedExecs={comparedExecs}
            comparePreset={comparePreset}
            setComparePreset={setComparePreset}
            showTeamAvgLine={showTeamAvgLine}
            setShowTeamAvgLine={setShowTeamAvgLine}
            compareChartType={compareChartType}
            setCompareChartType={setCompareChartType}
            toggleCompareExec={toggleCompareExec}
            topPresetLabel="Mayor % Óptimo (5)"
            bottomPresetLabel="Menor % Óptimo (5)"
            formatScore={(e) => `${Number(e?.PPM || 0).toFixed(0)} PPM`}
            decimals={1}
          />

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[54px]" />
                  <col className="w-[210px]" />
                  <col className="w-[70px]" />
                  <col className="w-[84px]" />
                  <col className="w-[84px]" />
                  {rankingColumns.map(col => (
                    <col key={`col-${col.key}`} className="w-[92px]" />
                  ))}
                  <col className="w-[138px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th
                      onClick={() => toggleRankingSort('pct_optimo')}
                      title="Ordenar por % en zona óptima"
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
                      onClick={() => toggleRankingSort('PPM')}
                      className="py-3.5 px-1.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap text-cyan-300"
                    >
                      PPM {rankingSort.key === 'PPM' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('pct_optimo')}
                      className="py-3.5 px-1.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap text-emerald-300"
                    >
                      % Ópt. {rankingSort.key === 'pct_optimo' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    {rankingColumns.map(col => (
                      <th
                        key={col.key}
                        onClick={() => toggleRankingSort(col.key)}
                        className="py-2.5 px-1.5 text-center cursor-pointer hover:bg-white/5 select-none border-l border-white/[0.05]"
                      >
                        <div className={`text-[8px] font-black tracking-widest truncate ${col.textCls}`}>
                          {col.cluster}
                        </div>
                        <div className="text-[10px] font-black text-gray-200 mt-0.5 flex items-center justify-center gap-0.5 truncate">
                          <span className="truncate">{col.label}</span>
                          {rankingSort.key === col.key && (
                            <span className="text-cyan-400 text-[9px] shrink-0">{rankingSort.dir === 'desc' ? '▼' : '▲'}</span>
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
                        No se encontraron ejecutivos con el filtro aplicado.
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const ppm = Number(exec.PPM || 0);
                      const opt = Number(exec.pct_optimo || 0);
                      const trueRank = rankByExec.get(exec.NOMBRE_EJECUTIVO) || 0;
                      const ppmCls = ppm >= 130 && ppm <= 165
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                        : ppm < 100 || ppm > 180
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/35';

                      return (
                        <tr key={exec.NOMBRE_EJECUTIVO} className="hover:bg-white/[0.04] transition-colors group">
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            <span className="text-gray-300 font-mono text-xs">{trueRank}°</span>
                          </td>

                          <td className="py-3 px-3 font-bold text-white group-hover:text-cyan-400 transition-colors sticky left-[54px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.NOMBRE_EJECUTIVO}
                          </td>

                          <td className="py-3 px-1.5 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>

                          <td className="py-3 px-1.5 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono border ${ppmCls}`}>
                              {ppm.toFixed(1)}
                            </span>
                          </td>

                          <td className="py-3 px-1.5 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono border ${
                              opt >= 45 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                              opt >= 30 ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' :
                              'bg-white/5 text-gray-300 border-white/15'
                            }`}>
                              {opt.toFixed(1)}%
                            </span>
                          </td>

                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            const txt = col.kind === 'dur' ? `${Math.round(val)}s`
                              : col.kind === 'int' ? `${Math.round(val)}`
                              : `${val.toFixed(1)}%`;
                            const cellCls = col.kind === 'pos'
                              ? (val >= 50 ? 'text-emerald-300 bg-emerald-500/[0.06]' : 'text-gray-300')
                              : col.kind === 'neg'
                              ? (val >= 45 ? 'text-rose-300 bg-rose-500/[0.06]' : 'text-gray-400')
                              : 'text-gray-300';
                            return (
                              <td
                                key={col.key}
                                className={`py-3 px-1.5 text-center font-mono text-[11px] font-bold border-l border-white/[0.04] whitespace-nowrap ${cellCls}`}
                              >
                                {txt}
                              </td>
                            );
                          })}

                          <td className="py-3 px-2 text-center border-l border-white/10 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleCompareExec(exec.NOMBRE_EJECUTIVO)}
                                title={compareColorMap.has(exec.NOMBRE_EJECUTIVO) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                                className={`px-2 py-1.5 rounded-xl border transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer ${
                                  compareColorMap.has(exec.NOMBRE_EJECUTIVO)
                                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                                    : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                                }`}
                              >
                                {compareColorMap.has(exec.NOMBRE_EJECUTIVO) ? '✓' : '+ Comp'}
                              </button>
                              <button
                                onClick={() => setSelectedExecutive(exec)}
                                className="px-2 py-1.5 rounded-xl bg-[#0B0F19] text-cyan-400 hover:text-white hover:bg-cyan-600 border border-cyan-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <AppleEmoji emoji="⏱️" className="w-3.5 h-3.5" />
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
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Ritmo &amp; Fluidez por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Velocidad promedio ponderada, % en zona óptima (130–165 PPM) y desempeño por mandante</p>
            </div>
            <span className="text-xs font-black text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 px-3 py-1 rounded-xl">
              {porEmpresa.length} Carteras Auditadas
            </span>
          </div>

          <EjecutivosComparativaChart
            title="Comparativa de Carteras por Banda de Velocidad (PPM)"
            subtitleNoun="bandas PPM"
            entityKey="EMPRESA"
            entityPlural="carteras"
            autoPresetLabel="Primeras"
            hintLocationText="en cada tarjeta"
            rankingFiltrado={porEmpresa}
            rankingColumns={rankingCompareColumns}
            comparedExecs={comparedCarteras}
            comparePreset={carterasComparePreset}
            setComparePreset={setCarterasComparePreset}
            showTeamAvgLine={carterasShowTeamAvgLine}
            setShowTeamAvgLine={setCarterasShowTeamAvgLine}
            compareChartType={carterasCompareChartType}
            setCompareChartType={setCarterasCompareChartType}
            toggleCompareExec={toggleCompareCartera}
            topPresetLabel="Mayor % Óptimo (5)"
            bottomPresetLabel="Menor % Óptimo (5)"
            formatScore={(c) => `${Number(c?.PPM || 0).toFixed(0)} PPM`}
            decimals={1}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {porEmpresa.map((cartera) => {
              const ppm = Number(cartera.PPM || 0);
              const opt = Number(cartera.pct_optimo || 0);
              const band = getBandForPpm(ppm);
              const gestiones = Number(cartera.total_gestiones || 0);

              return (
                <div
                  key={cartera.EMPRESA}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-cyan-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <AppleEmoji emoji="🏢" className="w-6 h-6" />
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-cyan-400 transition-colors uppercase">
                            {cartera.EMPRESA}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString('es-CL')} gestiones evaluadas
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleCompareCartera(cartera.EMPRESA)}
                          title={carterasCompareColorMap.has(cartera.EMPRESA) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            carterasCompareColorMap.has(cartera.EMPRESA)
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                              : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                          }`}
                        >
                          {carterasCompareColorMap.has(cartera.EMPRESA) ? '✓' : '+ Comp'}
                        </button>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${band.badge.cls}`}>
                          {band.segmento}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Ritmo Promedio</span>
                      <span className="text-2xl font-black text-cyan-300 font-mono">{ppm.toFixed(1)} <span className="text-xs text-gray-400">PPM</span></span>
                    </div>

                    <div className="space-y-1.5 mb-4">
                      {[
                        { label: '🐢 Lento (<100)', val: Number(cartera.pct_lento || 0), bar: 'bg-rose-400', text: 'text-rose-300' },
                        { label: '🎙️ Pausado (100–129)', val: Number(cartera.pct_pausado || 0), bar: 'bg-amber-400', text: 'text-amber-300' },
                        { label: '🎯 Óptimo (130–165)', val: opt, bar: 'bg-emerald-400', text: 'text-emerald-300' },
                        { label: '⚡ Rápido (166–200)', val: Number(cartera.pct_rapido || 0), bar: 'bg-cyan-400', text: 'text-cyan-300' },
                        { label: '🔥 Acelerado (>200)', val: Number(cartera.pct_acelerado || 0), bar: 'bg-pink-400', text: 'text-pink-300' }
                      ].map(b => (
                        <div key={b.label}>
                          <div className="flex justify-between text-[10px] font-bold mb-0.5">
                            <span className={b.text}>{b.label}</span>
                            <span className="text-white font-mono">{b.val.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                            <div className={`h-full ${b.bar}`} style={{ width: `${Math.min(b.val, 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-400 flex justify-between">
                    <span>Duración: <b className="text-gray-200 font-mono">{formatDurCorta(cartera.dur_avg)}</b></span>
                    {cartera.corte_pct !== undefined && cartera.corte_pct !== null && (
                      <span>Cortes: <b className="text-rose-300 font-mono">{Number(cartera.corte_pct).toFixed(1)}%</b></span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE RITMO & DICCIÓN (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-cyan-500/40 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-3xl shrink-0">
                <AppleEmoji emoji="⏱️" className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
                  Ficha 360° de Ritmo &amp; Dicción Conversacional
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.NOMBRE_EJECUTIVO}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones: <b className="text-white font-mono">{Number(selectedExecutive.total_gestiones || 0).toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Ritmo Promedio: <b className="text-cyan-300 font-mono text-sm">{Number(selectedExecutive.PPM || 0).toFixed(1)} PPM</b></span>
                  <span>•</span>
                  <span>Zona Óptima: <b className="text-emerald-400 font-mono text-sm">{Number(selectedExecutive.pct_optimo || 0).toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
              {[
                { key: 'pct_lento', m: BAND_META.lento },
                { key: 'pct_pausado', m: BAND_META.pausado },
                { key: 'pct_optimo', m: BAND_META.optimo },
                { key: 'pct_rapido', m: BAND_META.rapido },
                { key: 'pct_acelerado', m: BAND_META.acelerado }
              ].map(({ key, m }) => (
                <div key={key} className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className={`font-bold uppercase ${m.textCls}`}>{m.segmento}</span>
                    <AppleEmoji emoji={m.icon} className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-black font-mono text-white mt-1">
                    {Number(selectedExecutive[key] || 0).toFixed(1)}%
                  </div>
                  <div className="text-[9px] text-gray-500 font-mono">{m.rango}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
              <div className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                <div className="text-[10px] text-gray-400 uppercase font-bold">Calidad Pauta</div>
                <div className="text-lg font-black font-mono text-purple-300 mt-0.5">{Number(selectedExecutive.calidad_pct || 0).toFixed(1)}%</div>
              </div>
              <div className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                <div className="text-[10px] text-gray-400 uppercase font-bold">Cierre COPA</div>
                <div className="text-lg font-black font-mono text-emerald-300 mt-0.5">{Number(selectedExecutive.copa_pct || 0).toFixed(1)}%</div>
              </div>
              <div className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                <div className="text-[10px] text-gray-400 uppercase font-bold">Cortes Abruptos</div>
                <div className="text-lg font-black font-mono text-rose-300 mt-0.5">
                  {selectedExecutive.corte_pct !== undefined && selectedExecutive.corte_pct !== null ? `${Number(selectedExecutive.corte_pct).toFixed(1)}%` : '—'}
                </div>
              </div>
              <div className="bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                <div className="text-[10px] text-gray-400 uppercase font-bold">Duración / Palabras</div>
                <div className="text-sm font-black font-mono text-sky-300 mt-1">
                  {formatDurCorta(selectedExecutive.dur_avg)} · {Math.round(Number(selectedExecutive.palabras_avg || 0))} pal.
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Coaching de cadencia vocal orientado a zona óptima (130–165 PPM)
              </span>
              <button
                onClick={() => copiarPautaRitmo(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-cyan-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta de Ritmo
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-cyan-600 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta de ritmo copiada al portapapeles
        </div>,
        document.body
      )}

      <VariableDetalleModal
        isOpen={showPpmDetalle}
        onClose={() => setShowPpmDetalle(false)}
        variable="PPM_PROMEDIO"
        modulo="ppm"
        title="Ritmo de Habla (PPM)"
        subtitle="Palabras por minuto promedio, evolución, ejecutivos y carteras"
        accentColor="#06b6d4"
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={empsSel}
        ejesSel={ejesSel}
        contSel={contSel}
      />
    </div>
  );
};

export default Ppm;
