import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import Heatmap from '../components/Heatmap';
import { exportResumenPdf } from '../utils/resumenPdf';
import { formatFilterList } from '../utils/pdfTheme';
import { SERVER_URL } from '../utils/apiUrl';
import {
  AreaChart,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

const DONUT_COLORS = {
  CP: '#10B981',
  CD: '#06B6D4',
  CI: '#F59E0B',
  NC: '#EF4444',
  DEFAULT: '#8B5CF6'
};

const CORTE_FASE_META = {
  '0_SIN_CONTACTO_RUIDO': { label: '0. Ruido / <10s', color: '#f43f5e' },
  '1_CORTE_APERTURA': { label: '1. Apertura', color: '#fb923c' },
  '2_CORTE_EMPRESA_MOTIVO': { label: '2. Empresa', color: '#f59e0b' },
  '3_CORTE_EN_DEUDA': { label: '3. En Deuda', color: '#38bdf8' },
  '4_CORTE_NEGOCIACION': { label: '4. Negociación', color: '#818cf8' },
  '5_CIERRE_LIMPIO': { label: '5. Cierre Limpio', color: '#10b981' },
};

const PALETTE = ['#10B981', '#06B6D4', '#F59E0B', '#8B5CF6', '#EC4899'];

const TrendTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3.5 rounded-2xl shadow-2xl backdrop-blur-xl space-y-1.5">
        <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
          {row.fecha_fmt || row.fecha_display}
        </p>
        <div className="text-lg font-mono font-black text-white leading-none">
          {Number(row.cantidad || 0).toLocaleString('es-CL')} <span className="text-[10px] text-cyan-300 font-bold">gestiones</span>
        </div>
        <div className="pt-1.5 border-t border-white/10 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px] font-mono">
          <span className="text-emerald-300">CP: <b>{Number(row.casos_cp || 0).toLocaleString('es-CL')} ({Number(row.cp_pct || 0).toFixed(1)}%)</b></span>
          <span className="text-cyan-300">CD: <b>{Number(row.casos_cd || 0).toLocaleString('es-CL')}</b></span>
          <span className="text-amber-300">CI: <b>{Number(row.casos_ci || 0).toLocaleString('es-CL')}</b></span>
        </div>
      </div>
    );
  }
  return null;
};

const DonutTooltip = ({ active, payload, totalRef }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    const val = Number(row.cantidad || 0);
    const pct = totalRef > 0 ? ((val * 100) / totalRef).toFixed(1) : '0.0';
    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-xl shadow-2xl backdrop-blur-xl space-y-1">
        <p className="text-xs font-black text-white uppercase">{row.nombre}</p>
        <p className="text-base font-mono font-black text-cyan-300">{val.toLocaleString('es-CL')} ({pct}%)</p>
      </div>
    );
  }
  return null;
};

const RawCompareTooltip = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  return (
    <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3 rounded-xl shadow-2xl backdrop-blur-xl min-w-[210px] space-y-1.5">
      <div className="border-b border-white/10 pb-1">
        <p className="text-xs font-black text-white leading-tight">{row.nombre}</p>
        <p className="text-[10px] font-mono text-cyan-300">
          Total: <b>{Number(row.cantidad || 0).toLocaleString('es-CL')}</b> gestiones
        </p>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] font-mono">
        <span className="text-emerald-300">CP: <b>{Number(row.casos_cp || 0).toLocaleString('es-CL')}</b></span>
        <span className="text-cyan-300">CD: <b>{Number(row.casos_cd || 0).toLocaleString('es-CL')}</b></span>
        <span className="text-amber-300">CI: <b>{Number(row.casos_ci || 0).toLocaleString('es-CL')}</b></span>
        <span className="text-purple-300">% CP: <b>{Number(row.cp_pct || 0).toFixed(1)}%</b></span>
      </div>
    </div>
  );
};

const Resumen = ({
  graficos = {},
  heatmapData = {},
  isFetching = false,
  fechaInicio,
  fechaFin,
  onSelectDate,
  onClearDateFilter,
  empsSel = [],
  ejesSel = [],
  contSel = []
}) => {
  const [tab, setTab] = useState('general'); // 'general' | 'ranking' | 'carteras'
  const [trendMetric, setTrendMetric] = useState('cantidad'); // 'cantidad' | 'cp_pct'
  const [trendGranularity, setTrendGranularity] = useState('auto'); // 'auto' | 'dia' | 'semana' | 'mes' | 'anio'
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroExec, setFiltroExec] = useState('todos'); // 'todos' | 'alto_vol' | 'alto_cp'
  const [rankingSort, setRankingSort] = useState({ key: 'cantidad', dir: 'desc' });
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [resumenKpi, setResumenKpi] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);
  const calendarioRef = useRef(null);
  const tendenciaRef = useRef(null);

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
    const params = new URLSearchParams();
    if (fechaInicio) params.append('inicio', fechaInicio);
    if (fechaFin) params.append('fin', fechaFin);
    if (empsSel && empsSel.length > 0) params.append('empresas', empsSel.join(','));
    if (ejesSel && ejesSel.length > 0) params.append('ejecutivos', ejesSel.join(','));
    if (contSel && contSel.length > 0) params.append('contactos', contSel.join(','));

    api.get(`/calidad/resumen-kpi?${params.toString()}`)
      .then(res => { if (isMounted && res.data) setResumenKpi(res.data); })
      .catch(() => {});

    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  const por_dia = useMemo(() => {
    return (graficos.por_dia || []).map(d => {
      const raw = String(d.FECHA || '');
      let fecha_corta = d.fecha_corta;
      if (!fecha_corta && raw.length === 8) {
        const m = parseInt(raw.substring(4, 6), 10);
        const dia = raw.substring(6, 8);
        fecha_corta = `${dia} ${mesesCortos[m - 1] || ''}`;
      }
      return {
        ...d,
        cantidad: Number(d.cantidad || d.total_gestiones || 0),
        casos_cp: Number(d.casos_cp || 0),
        casos_cd: Number(d.casos_cd || 0),
        casos_ci: Number(d.casos_ci || 0),
        cp_pct: Number(d.cp_pct || 0),
        fecha_display: fecha_corta || raw
      };
    });
  }, [graficos.por_dia]);

  const effectiveGranularity = useMemo(() => {
    if (trendGranularity !== 'auto') return trendGranularity;
    if (por_dia.length <= 35) return 'dia';
    if (por_dia.length <= 180) return 'semana';
    if (por_dia.length <= 730) return 'mes';
    return 'anio';
  }, [trendGranularity, por_dia.length]);

  const por_dia_chart = useMemo(() => {
    if (effectiveGranularity === 'dia') {
      if (por_dia.length <= 160) return por_dia;
      const step = Math.ceil(por_dia.length / 160);
      const sampled = por_dia.filter((_, i) => i % step === 0);
      const last = por_dia[por_dia.length - 1];
      if (sampled[sampled.length - 1] !== last) sampled.push(last);
      return sampled;
    }

    const buckets = new Map();
    for (const d of por_dia) {
      const raw = String(d.FECHA || '');
      if (raw.length !== 8) continue;
      const y = parseInt(raw.slice(0, 4), 10);
      const m = parseInt(raw.slice(4, 6), 10);
      const day = parseInt(raw.slice(6, 8), 10);

      let key = raw;
      let display = d.fecha_display;
      let fmt = d.fecha_fmt || raw;

      if (effectiveGranularity === 'anio') {
        key = String(y);
        display = String(y);
        fmt = `Año ${y}`;
      } else if (effectiveGranularity === 'mes') {
        key = `${y}${String(m).padStart(2, '0')}`;
        display = `${mesesCortos[m - 1] || m} '${String(y).slice(2)}`;
        fmt = `${mesesCortos[m - 1] || m} ${y}`;
      } else if (effectiveGranularity === 'semana') {
        const dt = new Date(Date.UTC(y, m - 1, day));
        const dayNum = dt.getUTCDay() || 7;
        dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
        const isoYear = dt.getUTCFullYear();
        key = `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
        display = `S${String(weekNo).padStart(2, '0')} '${String(isoYear).slice(2)}`;
        fmt = `Semana ${weekNo} · ${isoYear}`;
      }

      if (!buckets.has(key)) {
        buckets.set(key, {
          key,
          fecha_display: display,
          fecha_fmt: fmt,
          cantidad: 0,
          casos_cp: 0,
          casos_cd: 0,
          casos_ci: 0,
        });
      }
      const b = buckets.get(key);
      b.cantidad += d.cantidad;
      b.casos_cp += d.casos_cp;
      b.casos_cd += d.casos_cd;
      b.casos_ci += d.casos_ci;
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(b => ({
        ...b,
        cp_pct: b.cantidad > 0 ? (b.casos_cp * 100) / b.cantidad : 0,
      }));
  }, [por_dia, effectiveGranularity]);

  const por_ejecutivo_todos = useMemo(() => {
    const raw = (graficos.por_ejecutivo || []).map(e => {
      const cantidad = Number(e.cantidad || e.total_gestiones || 0);
      const casos_cp = Number(e.casos_cp || 0);
      const casos_cd = Number(e.casos_cd || 0);
      const casos_ci = Number(e.casos_ci || 0);
      const cp_pct = Number(e.cp_pct ?? (cantidad > 0 ? (casos_cp * 100) / cantidad : 0));
      const directTotal = casos_cp + casos_cd;
      const conv_directa = directTotal > 0 ? (casos_cp * 100) / directTotal : 0;
      return {
        ...e,
        cantidad,
        nombre: e.NOMBRE_EJECUTIVO || e.nombre_ejecutivo || 'DESCONOCIDO',
        casos_cp,
        casos_cd,
        casos_ci,
        cp_pct,
        conv_directa,
      };
    });
    const totalAll = raw.reduce((acc, r) => acc + r.cantidad, 0);
    return raw
      .map(r => ({ ...r, share_pct: totalAll > 0 ? (r.cantidad * 100) / totalAll : 0 }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_ejecutivo]);

  const por_contacto = useMemo(() => {
    return (graficos.por_contacto || [])
      .map(c => {
        const cod = (c.CODIGO_CONTACTO || c.codigo_contacto || 'OTRO').toUpperCase();
        let etiqueta = cod;
        if (cod === 'CD') etiqueta = 'Contacto Directo';
        else if (cod === 'CP') etiqueta = 'Compromiso de Pago';
        else if (cod === 'CI') etiqueta = 'Contacto Indirecto';
        else if (cod === 'NC') etiqueta = 'No Contesta';

        return {
          codigo: cod,
          nombre: etiqueta,
          cantidad: Number(c.cantidad || c.total_gestiones || 0),
          calidad_pct: Number(c.calidad_pct || 0),
          copa_pct: Number(c.copa_pct || 0)
        };
      })
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_contacto]);

  const por_empresa = useMemo(() => {
    const raw = (graficos.por_empresa || []).map(em => {
      const cantidad = Number(em.cantidad || em.total_gestiones || 0);
      const casos_cp = Number(em.casos_cp || 0);
      const casos_cd = Number(em.casos_cd || 0);
      const casos_ci = Number(em.casos_ci || 0);
      const cp_pct = Number(em.cp_pct ?? (cantidad > 0 ? (casos_cp * 100) / cantidad : 0));
      const directTotal = casos_cp + casos_cd;
      const conv_directa = directTotal > 0 ? (casos_cp * 100) / directTotal : 0;
      return {
        ...em,
        cantidad,
        nombre: em.EMPRESA || em.empresa || 'OTRO',
        casos_cp,
        casos_cd,
        casos_ci,
        cp_pct,
        conv_directa,
      };
    });
    const totalAll = raw.reduce((acc, r) => acc + r.cantidad, 0);
    return raw
      .map(r => ({ ...r, share_pct: totalAll > 0 ? (r.cantidad * 100) / totalAll : 0 }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_empresa]);

  const kpis = useMemo(() => {
    const src = graficos.kpis || {};
    const total = Number(src.total_gestiones || por_dia.reduce((acc, c) => acc + c.cantidad, 0));
    const dias = Number(src.dias_count || por_dia.length);
    const prom = Number(src.promedio_diario || (dias > 0 ? Math.round(total / dias) : 0));
    return {
      total_gestiones: total,
      dias_count: dias,
      promedio_diario: prom,
      dia_pico: src.dia_pico || { fecha: '--', cantidad: 0 },
      casos_cp: Number(src.casos_cp || 0),
      casos_cd: Number(src.casos_cd || 0),
      casos_ci: Number(src.casos_ci || 0),
      tasa_cp: src.tasa_cp || src.tasa_contactabilidad || '0.0%',
      conversion_directa: src.conversion_directa || '0.0%',
      calidad_avg: Number(src.calidad_avg || 0),
      copa_avg: Number(src.copa_avg || 0),
      riesgo_pct: Number(src.riesgo_pct || 0),
      motivo_pct: Number(src.motivo_pct || 0),
      ppm_avg: Number(src.ppm_avg || 0),
      total_ejecutivos: Number(src.total_ejecutivos || por_ejecutivo_todos.length),
      total_empresas: Number(src.total_empresas || por_empresa.length)
    };
  }, [graficos.kpis, por_dia, por_ejecutivo_todos.length, por_empresa.length]);

  const rankByExec = useMemo(() => {
    const sorted = [...por_ejecutivo_todos].sort((a, b) => Number(b.cantidad || 0) - Number(a.cantidad || 0));
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre, i + 1));
    return map;
  }, [por_ejecutivo_todos]);

  const avgExecVol = useMemo(
    () => (por_ejecutivo_todos.length > 0
      ? por_ejecutivo_todos.reduce((a, r) => a + r.cantidad, 0) / por_ejecutivo_todos.length
      : 0),
    [por_ejecutivo_todos]
  );

  const avgExecCp = useMemo(
    () => (por_ejecutivo_todos.length > 0
      ? por_ejecutivo_todos.reduce((a, r) => a + r.cp_pct, 0) / por_ejecutivo_todos.length
      : 0),
    [por_ejecutivo_todos]
  );

  const toggleRankingSort = useCallback((key) => {
    setRankingSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }, []);

  const rankingFiltrado = useMemo(() => {
    let result = [...por_ejecutivo_todos];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => r.nombre.toLowerCase().includes(q));
    }
    if (filtroExec === 'alto_vol') {
      result = result.filter(r => r.cantidad >= avgExecVol);
    } else if (filtroExec === 'alto_cp') {
      result = result.filter(r => r.cp_pct >= avgExecCp);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    result.sort((a, b) => (Number(a[key] || 0) - Number(b[key] || 0)) * factor);
    return result;
  }, [por_ejecutivo_todos, searchEjecutivo, filtroExec, rankingSort, avgExecVol, avgExecCp]);

  const exportarCSV = useCallback(() => {
    if (!rankingFiltrado.length) return;
    const headers = [
      'Rank Volumen', 'Ejecutivo', 'Gestiones', '% Total', '% CP', 'CP (q)', 'CD (q)', 'CI (q)', 'Conv. Directa %'
    ];
    const rows = rankingFiltrado.map(e => [
      rankByExec.get(e.nombre) || '',
      `"${e.nombre}"`,
      e.cantidad,
      `${e.share_pct.toFixed(1)}%`,
      `${e.cp_pct.toFixed(1)}%`,
      e.casos_cp,
      e.casos_cd,
      e.casos_ci,
      `${e.conv_directa.toFixed(1)}%`
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Resumen_Operativo_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingFiltrado, rankByExec]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'general') {
        setTab('general');
        await new Promise((r) => setTimeout(r, 350));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const muestraTxt = `${kpis.total_gestiones.toLocaleString('es-CL')} gestiones${resumenKpi?.duracion_total_seg ? ` · ${formatDurTotal(resumenKpi.duracion_total_seg)}` : ''}`;
      const meta = [
        ['Período Cargado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contSel?.length ? contSel.join(', ') : 'Todos (CP, CD, CI)'],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Contactabilidad CRM', `CP ${kpis.tasa_cp} (${kpis.casos_cp.toLocaleString('es-CL')}) · Conv. directa ${kpis.conversion_directa}`],
        ['Mix Directo / Indirecto', `CD ${kpis.casos_cd.toLocaleString('es-CL')} · CI ${kpis.casos_ci.toLocaleString('es-CL')} · ${kpis.total_ejecutivos} ejec. / ${kpis.total_empresas} carteras`]
      ];
      await exportResumenPdf({
        refs: { kpisRef, calendarioRef, tendenciaRef },
        meta,
        rankingRows: rankingFiltrado,
        rankByExec
      });
    } catch (err) {
      console.error('Error generando informe PDF Resumen:', err);
      alert('No se pudo generar el informe PDF de Resumen Ejecutivo.');
    } finally {
      if (prevTab !== 'general') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, kpis, resumenKpi, fechaInicio, fechaFin, empsSel, contSel, ejesSel, rankingFiltrado, rankByExec]);

  const copiarPautaIntegral = useCallback((exec) => {
    if (!exec) return;
    const texto = `FICHA OPERATIVA INICIAL - RESUMEN TOK3M
EJECUTIVO: ${exec.nombre}
GESTIONES: ${exec.cantidad.toLocaleString('es-CL')} (${exec.share_pct.toFixed(1)}% del total)

📊 TIPIFICACIÓN CRUDA CRM:
  • Compromiso de Pago (CP): ${exec.casos_cp.toLocaleString('es-CL')} (${exec.cp_pct.toFixed(1)}%)
  • Contacto Directo (CD): ${exec.casos_cd.toLocaleString('es-CL')}
  • Contacto Indirecto (CI): ${exec.casos_ci.toLocaleString('es-CL')}
  • Conversión Directa CP/(CP+CD): ${exec.conv_directa.toFixed(1)}%
`;
    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  const hasData = kpis.total_gestiones > 0 || por_dia.length > 0;
  const singleDateSelected = fechaInicio && fechaInicio === fechaFin ? fechaInicio : '';
  const contactoEfectivoPct = kpis.total_gestiones > 0
    ? (((kpis.casos_cp + kpis.casos_cd) * 100) / kpis.total_gestiones).toFixed(1)
    : '0.0';

  if (isFetching && !hasData) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 font-['Montserrat']">
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-blue-500/30 p-8 md:p-12 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/15 border border-blue-400/40 flex items-center justify-center mb-4">
            <div className="w-7 h-7 rounded-full border-3 border-blue-400 border-t-transparent animate-spin" />
          </div>
          <p className="text-base md:text-lg font-black uppercase tracking-widest text-white">
            Cargando Resumen Ejecutivo &amp; Calendario...
          </p>
          <p className="text-xs text-gray-400 mt-1.5 max-w-md">
            Consolidando volumen diario, tipología CRM, cobertura de audio y mapa anual.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {isFetching && (
        <div className="sticky top-3 z-40 flex justify-center pointer-events-none">
          <div className="bg-[#0B0F19]/95 border border-blue-400/50 text-blue-200 px-4 py-2 rounded-full shadow-[0_0_25px_rgba(59,130,246,0.25)] backdrop-blur-xl flex items-center gap-2.5 text-xs font-black uppercase tracking-wider">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
            <span>Actualizando tablero ejecutivo...</span>
          </div>
        </div>
      )}

      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-blue-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(59,130,246,0.2)]">
            <AppleEmoji emoji="📊" className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-blue-400">Executive Command Center &amp; BI</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                DATA INICIAL CARGADA
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Resumen Ejecutivo &amp; Calendario Operativo
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('general')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'general'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="📅" className="w-3.5 h-3.5" />
              <span>General &amp; Calendario</span>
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
              <span>Ejecutivos</span>
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" />
              <span>Carteras</span>
            </button>
          </div>

          <button
            onClick={exportarCSV}
            title="Descargar ranking integral en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-blue-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
            className="flex items-center gap-2 bg-gradient-to-r from-blue-500/15 to-cyan-500/15 text-blue-200 hover:text-white border border-blue-400/40 hover:border-blue-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-blue-500/10"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* 4 MACRO KPI CARDS CONSOLIDADAS */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: VOLUMEN & RITMO DIARIO */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Volumen Operado</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
              ~{kpis.promedio_diario.toLocaleString('es-CL')}/d
            </span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
              {kpis.total_gestiones.toLocaleString('es-CL')}
            </span>
            <span className="text-[10px] text-gray-400 font-bold uppercase">{kpis.dias_count}d</span>
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span>Pico: <b className="text-amber-300 font-mono">{kpis.dia_pico.cantidad.toLocaleString('es-CL')}</b></span>
            <span className="text-gray-300 font-mono">{kpis.dia_pico.fecha}</span>
          </div>
        </div>

        {/* KPI 2: COMPROMISOS CRM (CP) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Compromisos CRM (CP)</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
              CP {kpis.tasa_cp}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                {kpis.casos_cp.toLocaleString('es-CL')}
              </span>
              <span className="text-[10px] text-gray-400 font-bold ml-1.5">casos CP</span>
            </div>
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span>Conv. directa CP/(CP+CD): <b className="text-emerald-300 font-mono">{kpis.conversion_directa}</b></span>
          </div>
        </div>

        {/* KPI 3: MIX CONTACTO INICIAL (CD / CI) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-sky-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">Mix Contacto Inicial</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
              Efectivo {contactoEfectivoPct}%
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                {kpis.casos_cd.toLocaleString('es-CL')}
              </span>
              <span className="text-[10px] text-gray-400 font-bold ml-1.5">CD</span>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-200 border border-amber-400/30 text-[11px] font-black font-mono">
              CI {kpis.casos_ci.toLocaleString('es-CL')}
            </span>
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span>Tipificación CRM sin análisis IA</span>
          </div>
        </div>

        {/* KPI 4: AUDIO & COBERTURA */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-indigo-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Audio &amp; Cobertura</span>
            <span className="inline-flex items-center justify-center"><AppleEmoji emoji="👥" className="w-4 h-4" /></span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined
                  ? formatDurCorta(resumenKpi.duracion_promedio_seg)
                  : `${kpis.total_ejecutivos} ej.`}
              </span>
              {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined && (
                <span className="text-[10px] text-gray-400 font-bold ml-1.5">prom.</span>
              )}
            </div>
            {resumenKpi?.duracion_total_seg ? (
              <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 text-[11px] font-black font-mono">
                {formatDurTotal(resumenKpi.duracion_total_seg)}
              </span>
            ) : null}
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span><b className="text-white font-mono">{kpis.total_ejecutivos}</b> ejecutivos</span>
            <span><b className="text-pink-300 font-mono">{kpis.total_empresas}</b> carteras</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: VISIÓN GENERAL & CALENDARIO ANUAL */}
      {/* ========================================================================= */}
      {tab === 'general' && (
        <div className="space-y-6">
          {/* CALENDARIO ANUAL MOVIDO DESDE EL HUB */}
          <div ref={calendarioRef} className="space-y-2">
            {singleDateSelected && onClearDateFilter && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClearDateFilter}
                  className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 hover:bg-cyan-500/25 cursor-pointer transition-all"
                >
                  Día seleccionado: {singleDateSelected} · Ver período completo ✕
                </button>
              </div>
            )}
            <Heatmap
              data={heatmapData}
              selectedDate={singleDateSelected}
              onSelectDate={onSelectDate}
            />
          </div>

          {/* TENDENCIA DIARIA MULTIDIMENSIONAL + CONTACTABILIDAD */}
          <div ref={tendenciaRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            {/* GRÁFICO EVOLUCIÓN (8 COLS) */}
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden flex flex-col">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Tendencia Temporal</span>
                  <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                    Evolución Operativa por {effectiveGranularity === 'dia' ? 'Día' : effectiveGranularity === 'semana' ? 'Semana' : effectiveGranularity === 'mes' ? 'Mes' : 'Año'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                    {[
                      { id: 'auto', label: `Auto (${effectiveGranularity === 'dia' ? 'Día' : effectiveGranularity === 'semana' ? 'Sem' : effectiveGranularity === 'mes' ? 'Mes' : 'Año'})` },
                      { id: 'dia', label: 'Día' },
                      { id: 'semana', label: 'Semana' },
                      { id: 'mes', label: 'Mes' },
                      { id: 'anio', label: 'Año' }
                    ].map(g => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setTrendGranularity(g.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                          trendGranularity === g.id
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                            : 'text-gray-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                    {[
                      { id: 'cantidad', label: 'Volumen' },
                      { id: 'cp_pct', label: '% CP' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTrendMetric(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                          trendMetric === m.id
                            ? 'bg-blue-500/25 text-blue-200 border border-blue-400/40'
                            : 'text-gray-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="h-[290px] md:h-[340px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={por_dia_chart} margin={{ top: 12, right: 14, left: -12, bottom: 4 }}>
                    <defs>
                      <linearGradient id="gradResMain" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={trendMetric === 'cp_pct' ? '#10b981' : '#06b6d4'} stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#0B0F19" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="fecha_display"
                      stroke="#9CA3AF"
                      fontSize={10}
                      minTickGap={26}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#64748B"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => trendMetric === 'cantidad' ? Number(v).toLocaleString() : `${v}%`}
                    />
                    <Tooltip content={<TrendTooltip />} />
                    {trendMetric === 'cantidad' && (
                      <Area
                        type="monotone"
                        dataKey="cantidad"
                        stroke="#06B6D4"
                        strokeWidth={3}
                        fill="url(#gradResMain)"
                        isAnimationActive={false}
                      />
                    )}
                    {trendMetric === 'cp_pct' && (
                      <Area
                        type="monotone"
                        dataKey="cp_pct"
                        stroke="#10b981"
                        strokeWidth={2.8}
                        fill="url(#gradResMain)"
                        isAnimationActive={false}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* DISTRIBUCIÓN DE CONTACTABILIDAD (4 COLS) */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between">
              <div className="flex justify-between items-center mb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Embudo de Contacto</span>
                  <h3 className="text-base font-black text-white uppercase tracking-tight">Tipología CP / CD / CI</h3>
                </div>
                <span className="text-[10px] bg-emerald-500/10 text-emerald-300 px-2.5 py-1 rounded-xl font-mono font-bold border border-emerald-500/20">
                  {por_contacto.length} tipos
                </span>
              </div>

              <div className="h-[190px] w-full relative flex items-center justify-center my-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={por_contacto}
                      dataKey="cantidad"
                      nameKey="nombre"
                      cx="50%"
                      cy="50%"
                      innerRadius="56%"
                      outerRadius="82%"
                      paddingAngle={4}
                      stroke="none"
                      cornerRadius={6}
                      isAnimationActive={false}
                    >
                      {por_contacto.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={DONUT_COLORS[entry.codigo] || PALETTE[index % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<DonutTooltip totalRef={kpis.total_gestiones} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[8px] font-black text-gray-500 uppercase tracking-widest">Total</span>
                  <span className="text-base font-mono font-black text-white">{kpis.total_gestiones.toLocaleString('es-CL')}</span>
                </div>
              </div>

              <div className="space-y-2 mt-2">
                {por_contacto.map((c, i) => {
                  const color = DONUT_COLORS[c.codigo] || PALETTE[i % PALETTE.length];
                  const pct = kpis.total_gestiones > 0 ? ((c.cantidad * 100) / kpis.total_gestiones).toFixed(1) : '0.0';
                  return (
                    <div key={c.codigo} className="p-2.5 bg-[#0B0F19]/85 rounded-xl border border-white/10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{c.nombre}</div>
                          <div className="text-[9px] text-gray-400 font-mono">
                            Código CRM: {c.codigo}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div className="text-xs font-black text-white">{c.cantidad.toLocaleString('es-CL')}</div>
                        <div className="text-[10px] font-bold" style={{ color }}>{pct}%</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* EMBUDO DE CORTE DE LLAMADAS (CAPA 1 DETERMINISTA) */}
          {Array.isArray(graficos?.embudo_corte?.fases) && graficos.embudo_corte.fases.length > 0 && (() => {
            const fasesCorte = graficos.embudo_corte.fases.map((f) => {
              const key = f.fase_corte || f.fase;
              const meta = CORTE_FASE_META[key] || { label: key, color: '#64748b' };
              return {
                ...f,
                key,
                label: meta.label,
                color: meta.color,
                total: Number(f.total || 0),
                porcentaje: Number(f.porcentaje || 0),
              };
            });
            const totalCorte = Number(graficos.embudo_corte.total || fasesCorte.reduce((a, b) => a + b.total, 0));
            return (
              <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-white/10 shadow-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Flujo de Llamadas Transcritas</span>
                    <h3 className="text-lg font-black text-white uppercase tracking-tight">
                      Embudo de Corte (En Qué Fase Terminan las Llamadas)
                    </h3>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs font-mono font-bold text-cyan-300">
                    {totalCorte.toLocaleString('es-CL')} llamadas
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
                  <div className="xl:col-span-7 h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={fasesCorte} margin={{ top: 10, right: 12, left: -12, bottom: 22 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                        <XAxis dataKey="label" stroke="#9CA3AF" fontSize={10} interval={0} angle={-12} textAnchor="end" height={42} tickLine={false} />
                        <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                        <Tooltip
                          cursor={{ fill: 'rgba(56, 189, 248, 0.06)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const p = payload[0]?.payload;
                            return (
                              <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3 rounded-xl shadow-2xl text-xs space-y-1">
                                <p className="font-black text-white">{p.label}</p>
                                <p className="font-mono text-cyan-300">
                                  <b>{p.total.toLocaleString('es-CL')}</b> llamadas (<b>{p.porcentaje}%</b>)
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="porcentaje" radius={[6, 6, 0, 0]} maxBarSize={42} isAnimationActive={false}>
                          {fasesCorte.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="xl:col-span-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-2.5">
                    {fasesCorte.map((f) => (
                      <div key={f.key} className="p-3 rounded-2xl bg-[#0B0F19]/85 border border-white/10 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                          <span className="text-[10px] font-black text-white truncate">{f.label}</span>
                        </div>
                        <div className="flex items-baseline justify-between font-mono">
                          <span className="text-base font-black text-white">{f.porcentaje}%</span>
                          <span className="text-[10px] text-slate-400">{f.total.toLocaleString('es-CL')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: PRODUCCIÓN CRUDA POR EJECUTIVO */}
      {/* ========================================================================= */}
      {tab === 'ranking' && (
        <div className="space-y-6">
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-4 md:p-5 rounded-2xl border border-white/10 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <span className="inline-flex items-center justify-center absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500">
                <AppleEmoji emoji="🔍" className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Buscar ejecutivo por nombre..."
                value={searchEjecutivo}
                onChange={e => setSearchEjecutivo(e.target.value)}
                className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-blue-400 focus:outline-none transition-all placeholder-gray-500"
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
                onClick={() => setFiltroExec('todos')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'todos' ? 'bg-white text-black border-white' : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                }`}
              >
                Todos ({por_ejecutivo_todos.length})
              </button>
              <button
                onClick={() => setFiltroExec('alto_vol')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'alto_vol' ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-[#0B0F19] text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/10'
                }`}
              >
                Alto Volumen (&ge;{Math.round(avgExecVol)})
              </button>
              <button
                onClick={() => setFiltroExec('alto_cp')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'alto_cp' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                }`}
              >
                Alto % CP (&ge;{avgExecCp.toFixed(1)}%)
              </button>
            </div>
          </div>

          {rankingFiltrado.length > 0 && (
            <div className="bg-[#141d2f]/85 backdrop-blur-md p-5 rounded-3xl border border-white/10 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Comparativa Operativa Cruda</span>
                  <h3 className="text-base font-black text-white uppercase tracking-tight">
                    Volumen por Tipología (CP / CD / CI) &amp; % CP — Top {Math.min(15, rankingFiltrado.length)}
                  </h3>
                </div>
                <span className="text-[10px] text-gray-400 font-mono">
                  Orden actual de tabla
                </span>
              </div>
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={rankingFiltrado.slice(0, 15)} margin={{ top: 10, right: 12, left: -8, bottom: 38 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="nombre"
                      stroke="#9CA3AF"
                      fontSize={9.5}
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={54}
                      tickLine={false}
                      tickFormatter={(v) => String(v || '').split(' ').slice(0, 2).join(' ')}
                    />
                    <YAxis yAxisId="left" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={<RawCompareTooltip />} />
                    <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', paddingBottom: '6px' }} />
                    <Bar yAxisId="left" dataKey="casos_cp" stackId="mix" name="CP (Compromiso)" fill="#10b981" maxBarSize={26} isAnimationActive={false} />
                    <Bar yAxisId="left" dataKey="casos_cd" stackId="mix" name="CD (Directo)" fill="#06b6d4" maxBarSize={26} isAnimationActive={false} />
                    <Bar yAxisId="left" dataKey="casos_ci" stackId="mix" name="CI (Indirecto)" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                    <Line yAxisId="right" type="monotone" dataKey="cp_pct" name="% CP" stroke="#a855f7" strokeWidth={2.5} dot={{ r: 3, fill: '#a855f7' }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[54px]" />
                  <col className="w-[230px]" />
                  <col className="w-[95px]" />
                  <col className="w-[82px]" />
                  <col className="w-[85px]" />
                  <col className="w-[82px]" />
                  <col className="w-[82px]" />
                  <col className="w-[82px]" />
                  <col className="w-[92px]" />
                  <col className="w-[86px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th onClick={() => toggleRankingSort('cantidad')} className="py-3.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 cursor-pointer hover:text-white select-none">Rank</th>
                    <th className="py-3.5 px-3 sticky left-[54px] z-20 bg-[#0B0F19] border-r border-white/10">Ejecutivo</th>
                    {[
                      { key: 'cantidad', label: 'Gestiones', cls: 'text-cyan-300' },
                      { key: 'share_pct', label: '% Total', cls: 'text-slate-300' },
                      { key: 'cp_pct', label: '% CP', cls: 'text-emerald-300' },
                      { key: 'casos_cp', label: 'CP (q)', cls: 'text-emerald-300' },
                      { key: 'casos_cd', label: 'CD (q)', cls: 'text-sky-300' },
                      { key: 'casos_ci', label: 'CI (q)', cls: 'text-amber-300' },
                      { key: 'conv_directa', label: 'Conv. Dir.', cls: 'text-purple-300' }
                    ].map(c => (
                      <th
                        key={c.key}
                        onClick={() => toggleRankingSort(c.key)}
                        className={`py-3.5 px-2 text-center cursor-pointer hover:bg-white/5 select-none border-l border-white/[0.05] whitespace-nowrap ${c.cls}`}
                      >
                        {c.label} {rankingSort.key === c.key ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                      </th>
                    ))}
                    <th className="py-3.5 px-2 text-center border-l border-white/10">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-gray-500">
                        No se encontraron ejecutivos con el filtro aplicado.
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map(exec => {
                      const trueRank = rankByExec.get(exec.nombre) || 0;
                      return (
                        <tr key={exec.nombre} className="hover:bg-white/[0.04] transition-colors group">
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            <span className="text-gray-300 font-mono text-xs">{trueRank}°</span>
                          </td>
                          <td className="py-3 px-3 font-bold text-white group-hover:text-blue-400 transition-colors sticky left-[54px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            {exec.nombre}
                          </td>
                          <td className="py-3 px-2 text-center font-mono text-white font-bold">{exec.cantidad.toLocaleString('es-CL')}</td>
                          <td className="py-3 px-2 text-center font-mono text-slate-300">{exec.share_pct.toFixed(1)}%</td>
                          <td className="py-3 px-2 text-center font-mono">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black border ${
                              exec.cp_pct >= avgExecCp ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35' :
                              'bg-slate-500/15 text-slate-300 border-slate-500/30'
                            }`}>
                              {exec.cp_pct.toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-3 px-2 text-center font-mono text-emerald-300 font-bold">{exec.casos_cp.toLocaleString('es-CL')}</td>
                          <td className="py-3 px-2 text-center font-mono text-sky-300">{exec.casos_cd.toLocaleString('es-CL')}</td>
                          <td className="py-3 px-2 text-center font-mono text-amber-300">{exec.casos_ci.toLocaleString('es-CL')}</td>
                          <td className="py-3 px-2 text-center font-mono text-purple-300">{exec.conv_directa.toFixed(1)}%</td>
                          <td className="py-3 px-2 text-center border-l border-white/10">
                            <button
                              onClick={() => setSelectedExecutive(exec)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#0B0F19] text-blue-400 hover:text-white hover:bg-blue-600 border border-blue-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                            >
                              <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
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
      {/* SUB-TAB 3: CARTERAS & MANDANTES (DATA CRUDA) */}
      {/* ========================================================================= */}
      {tab === 'carteras' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Volumen y Tipología Inicial por Cartera</h3>
              <p className="text-xs text-gray-400">Distribución de gestiones cargadas, tasa de compromiso CRM (% CP) y mix CP / CD / CI</p>
            </div>
            <span className="text-xs font-black text-blue-400 bg-blue-500/10 border border-blue-500/30 px-3 py-1 rounded-xl">
              {por_empresa.length} Carteras Cargadas
            </span>
          </div>

          {por_empresa.length > 0 && (
            <div className="bg-[#141d2f]/85 backdrop-blur-md p-5 rounded-3xl border border-white/10 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Comparativa entre Carteras</span>
                  <h4 className="text-base font-black text-white uppercase tracking-tight">
                    Volumen Operado (CP / CD / CI) &amp; % CP por Cartera
                  </h4>
                </div>
              </div>
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={por_empresa} margin={{ top: 10, right: 12, left: -8, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="nombre"
                      stroke="#9CA3AF"
                      fontSize={9.5}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={48}
                      tickLine={false}
                    />
                    <YAxis yAxisId="left" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={<RawCompareTooltip />} />
                    <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', paddingBottom: '6px' }} />
                    <Bar yAxisId="left" dataKey="casos_cp" stackId="mix" name="CP (Compromiso)" fill="#10b981" maxBarSize={32} isAnimationActive={false} />
                    <Bar yAxisId="left" dataKey="casos_cd" stackId="mix" name="CD (Directo)" fill="#06b6d4" maxBarSize={32} isAnimationActive={false} />
                    <Bar yAxisId="left" dataKey="casos_ci" stackId="mix" name="CI (Indirecto)" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                    <Line yAxisId="right" type="monotone" dataKey="cp_pct" name="% CP" stroke="#a855f7" strokeWidth={2.5} dot={{ r: 3.5, fill: '#a855f7' }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {por_empresa.map(cartera => {
              const cpShare = cartera.cantidad > 0 ? (cartera.casos_cp * 100) / cartera.cantidad : 0;
              const cdShare = cartera.cantidad > 0 ? (cartera.casos_cd * 100) / cartera.cantidad : 0;
              const ciShare = cartera.cantidad > 0 ? (cartera.casos_ci * 100) / cartera.cantidad : 0;
              return (
                <div
                  key={cartera.nombre}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-blue-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <AppleEmoji emoji="🏢" className="w-6 h-6" />
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-blue-400 transition-colors uppercase">
                            {cartera.nombre}
                          </h4>
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                            {cartera.cantidad.toLocaleString('es-CL')} gestiones · {cartera.share_pct.toFixed(1)}% del total
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 font-mono">
                        CP {cartera.cp_pct.toFixed(1)}%
                      </span>
                    </div>

                    <div className="space-y-2 mb-4">
                      {[
                        { label: '🤝 Compromiso (CP)', q: cartera.casos_cp, pct: cpShare, bar: 'bg-emerald-400', text: 'text-emerald-300' },
                        { label: '📞 Contacto Directo (CD)', q: cartera.casos_cd, pct: cdShare, bar: 'bg-cyan-400', text: 'text-cyan-300' },
                        { label: '📨 Contacto Indirecto (CI)', q: cartera.casos_ci, pct: ciShare, bar: 'bg-amber-400', text: 'text-amber-300' }
                      ].map(b => (
                        <div key={b.label}>
                          <div className="flex justify-between text-[10px] font-bold mb-1">
                            <span className={b.text}>{b.label}</span>
                            <span className="text-white font-mono">{b.q.toLocaleString('es-CL')} ({b.pct.toFixed(1)}%)</span>
                          </div>
                          <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                            <div className={`h-full ${b.bar}`} style={{ width: `${Math.min(b.pct, 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-400 flex justify-between font-mono">
                    <span>Conv. Directa: <b className="text-purple-300">{cartera.conv_directa.toFixed(1)}%</b></span>
                    <span>Participación: <b className="text-cyan-300">{cartera.share_pct.toFixed(1)}%</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA OPERATIVA INICIAL DEL EJECUTIVO (PORTAL) */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedExecutive(null); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-blue-500/40 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-3xl shrink-0">
                <AppleEmoji emoji="📊" className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">
                  Ficha Operativa Inicial del Ejecutivo
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones: <b className="text-white font-mono">{selectedExecutive.cantidad.toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Participación: <b className="text-cyan-300 font-mono">{selectedExecutive.share_pct.toFixed(1)}%</b></span>
                  <span>•</span>
                  <span>Tasa CP: <b className="text-emerald-400 font-mono text-sm">{selectedExecutive.cp_pct.toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {[
                { label: 'Total Gestiones', val: selectedExecutive.cantidad.toLocaleString('es-CL'), cls: 'text-white' },
                { label: 'Compromisos (CP)', val: `${selectedExecutive.casos_cp.toLocaleString('es-CL')} (${selectedExecutive.cp_pct.toFixed(1)}%)`, cls: 'text-emerald-300' },
                { label: 'Conv. Directa CP/(CP+CD)', val: `${selectedExecutive.conv_directa.toFixed(1)}%`, cls: 'text-purple-300' },
                { label: 'Contacto Directo (CD)', val: selectedExecutive.casos_cd.toLocaleString('es-CL'), cls: 'text-sky-300' },
                { label: 'Contacto Indirecto (CI)', val: selectedExecutive.casos_ci.toLocaleString('es-CL'), cls: 'text-amber-300' },
                { label: '% del Total Operado', val: `${selectedExecutive.share_pct.toFixed(1)}%`, cls: 'text-cyan-300' }
              ].map(m => (
                <div key={m.label} className="bg-[#0B0F19] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-gray-400 uppercase font-bold">{m.label}</div>
                  <div className={`text-lg font-black font-mono mt-1 ${m.cls}`}>{m.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Data operativa inicial cargada (sin métricas de análisis IA/QA)
              </span>
              <button
                onClick={() => copiarPautaIntegral(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Ficha Operativa
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-blue-600 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Ficha integral copiada al portapapeles
        </div>,
        document.body
      )}
    </div>
  );
};

export default Resumen;
