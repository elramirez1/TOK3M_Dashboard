import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import Heatmap from '../components/Heatmap';
import { exportResumenPdf } from '../utils/resumenPdf';
import { formatFilterList } from '../utils/pdfTheme';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  ReferenceLine
} from 'recharts';

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

const DONUT_COLORS = {
  CP: '#10B981',
  CD: '#06B6D4',
  CI: '#F59E0B',
  NC: '#EF4444',
  DEFAULT: '#8B5CF6'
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
          <span className="text-purple-300">Calidad: <b>{Number(row.calidad_pct || 0).toFixed(1)}%</b></span>
          <span className="text-emerald-300">COPA: <b>{Number(row.copa_pct || 0).toFixed(1)}%</b></span>
          <span className="text-rose-300">Riesgo: <b>{Number(row.riesgo_pct || 0).toFixed(2)}%</b></span>
          <span className="text-sky-300">PPM: <b>{Number(row.ppm_avg || 0).toFixed(1)}</b></span>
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
        <div className="text-[10px] font-mono text-gray-300 flex gap-3">
          <span>Calidad: <b className="text-purple-300">{Number(row.calidad_pct || 0).toFixed(1)}%</b></span>
          <span>COPA: <b className="text-emerald-300">{Number(row.copa_pct || 0).toFixed(1)}%</b></span>
        </div>
      </div>
    );
  }
  return null;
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
  const [trendMetric, setTrendMetric] = useState('cantidad'); // 'cantidad' | 'calidad_copa' | 'riesgo_pct'
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroExec, setFiltroExec] = useState('todos'); // 'todos' | 'calidad' | 'copa' | 'riesgo'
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
        calidad_pct: Number(d.calidad_pct || 0),
        copa_pct: Number(d.copa_pct || 0),
        riesgo_pct: Number(d.riesgo_pct || 0),
        ppm_avg: Number(d.ppm_avg || 0),
        fecha_display: fecha_corta || raw
      };
    });
  }, [graficos.por_dia]);

  const por_dia_chart = useMemo(() => {
    if (por_dia.length <= 160) return por_dia;
    const step = Math.ceil(por_dia.length / 160);
    const sampled = por_dia.filter((_, i) => i % step === 0);
    const last = por_dia[por_dia.length - 1];
    if (sampled[sampled.length - 1] !== last) sampled.push(last);
    return sampled;
  }, [por_dia]);

  const por_ejecutivo_todos = useMemo(() => {
    return (graficos.por_ejecutivo || [])
      .map(e => ({
        ...e,
        cantidad: Number(e.cantidad || e.total_gestiones || 0),
        nombre: e.NOMBRE_EJECUTIVO || e.nombre_ejecutivo || 'DESCONOCIDO',
        cp_pct: Number(e.cp_pct || 0),
        calidad_pct: Number(e.calidad_pct || 0),
        copa_pct: Number(e.copa_pct || 0),
        riesgo_pct: Number(e.riesgo_pct || 0),
        motivo_pct: Number(e.motivo_pct || 0),
        ppm_avg: Number(e.ppm_avg || 0)
      }))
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
    return (graficos.por_empresa || [])
      .map(em => ({
        ...em,
        cantidad: Number(em.cantidad || em.total_gestiones || 0),
        nombre: em.EMPRESA || em.empresa || 'OTRO',
        cp_pct: Number(em.cp_pct || 0),
        calidad_pct: Number(em.calidad_pct || 0),
        copa_pct: Number(em.copa_pct || 0),
        riesgo_pct: Number(em.riesgo_pct || 0),
        motivo_pct: Number(em.motivo_pct || 0),
        ppm_avg: Number(em.ppm_avg || 0)
      }))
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
    const sorted = [...por_ejecutivo_todos].sort((a, b) => {
      const qDiff = Number(b.calidad_pct || 0) - Number(a.calidad_pct || 0);
      if (qDiff !== 0) return qDiff;
      return Number(b.cantidad || 0) - Number(a.cantidad || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre, i + 1));
    return map;
  }, [por_ejecutivo_todos]);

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
    if (filtroExec === 'calidad') {
      result = result.filter(r => r.calidad_pct >= 60);
    } else if (filtroExec === 'copa') {
      result = result.filter(r => r.copa_pct >= 45);
    } else if (filtroExec === 'riesgo') {
      result = result.filter(r => r.riesgo_pct >= 10);
    }

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    result.sort((a, b) => (Number(a[key] || 0) - Number(b[key] || 0)) * factor);
    return result;
  }, [por_ejecutivo_todos, searchEjecutivo, filtroExec, rankingSort]);

  const exportarCSV = useCallback(() => {
    if (!rankingFiltrado.length) return;
    const headers = [
      'Ranking Calidad', 'Ejecutivo', 'Gestiones', '% CP', 'Calidad %', 'COPA %', 'Riesgo %', 'Motivos %', 'PPM Prom.'
    ];
    const rows = rankingFiltrado.map(e => [
      rankByExec.get(e.nombre) || '',
      `"${e.nombre}"`,
      e.cantidad,
      `${e.cp_pct.toFixed(1)}%`,
      `${e.calidad_pct.toFixed(1)}%`,
      `${e.copa_pct.toFixed(1)}%`,
      `${e.riesgo_pct.toFixed(2)}%`,
      `${e.motivo_pct.toFixed(1)}%`,
      e.ppm_avg.toFixed(1)
    ].join(','));

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOKEM_Resumen_Ejecutivo_${new Date().toISOString().slice(0, 10)}.csv`);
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
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', formatFilterList(empsSel, 'Todas las carteras', 3)],
        ['Tipo de Contacto', contSel?.length ? contSel.join(', ') : 'Todos (CP, CD, CI)'],
        ['Muestra / Ejecutivos', ejesSel?.length ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})` : muestraTxt],
        ['Calidad & Compromiso', `Calidad ${kpis.calidad_avg.toFixed(1)}% · COPA ${kpis.copa_avg.toFixed(1)}% · CP ${kpis.tasa_cp}`],
        ['Riesgo, Motivos & Ritmo', `Riesgo ${kpis.riesgo_pct.toFixed(2)}% · Motivos ${kpis.motivo_pct.toFixed(1)}% · ${kpis.ppm_avg.toFixed(1)} PPM`]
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
    const texto = `FICHA INTEGRAL EJECUTIVO - RESUMEN TOK3M
EJECUTIVO: ${exec.nombre}
GESTIONES: ${exec.cantidad.toLocaleString('es-CL')} | TASA COMPROMISO (CP): ${exec.cp_pct.toFixed(1)}%

🎯 INDICADORES CONSOLIDADOS:
  • Calidad Protocolar QA: ${exec.calidad_pct.toFixed(1)}%
  • Cierre COPA: ${exec.copa_pct.toFixed(1)}%
  • Riesgo / Alertas Legales: ${exec.riesgo_pct.toFixed(2)}%
  • Motivos de No Pago: ${exec.motivo_pct.toFixed(1)}%
  • Velocidad Media: ${exec.ppm_avg.toFixed(1)} PPM
`;
    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  const hasData = kpis.total_gestiones > 0 || por_dia.length > 0;
  const singleDateSelected = fechaInicio && fechaInicio === fechaFin ? fechaInicio : '';
  const conAudioTotal = Number(resumenKpi?.con_audio_total || 0);
  const cortesAbruptos = Number(resumenKpi?.cortes_abruptos || 0);
  const cortesPct = conAudioTotal > 0 ? ((cortesAbruptos * 100) / conAudioTotal).toFixed(1) : null;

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
            Consolidando volumen diario, calidad QA, compromisos COPA, riesgo legal y mapa anual.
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
                VISIÓN INTEGRAL 360°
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
              <span>Ranking Integral</span>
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

        {/* KPI 2: CALIDAD GLOBAL & CONVERSIÓN CP */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Calidad &amp; Acuerdos</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
              CP {kpis.tasa_cp}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">{kpis.calidad_avg.toFixed(1)}%</span>
              <span className="text-[10px] text-gray-400 font-bold ml-1">Calidad</span>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-purple-500/15 text-purple-200 border border-purple-400/30 text-[11px] font-black font-mono">
              COPA {kpis.copa_avg.toFixed(1)}%
            </span>
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span>Conv. directa: <b className="text-emerald-300 font-mono">{kpis.conversion_directa}</b></span>
            <span className="text-gray-300 font-mono">CP {kpis.casos_cp.toLocaleString('es-CL')}</span>
          </div>
        </div>

        {/* KPI 3: RIESGO, MOTIVOS & PPM */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-rose-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Riesgo &amp; Objeciones</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
              {kpis.ppm_avg.toFixed(0)} PPM
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className={`text-3xl sm:text-4xl font-black font-mono leading-none ${kpis.riesgo_pct >= 8 ? 'text-rose-300' : 'text-white'}`}>
                {kpis.riesgo_pct.toFixed(2)}%
              </span>
              <span className="text-[10px] text-gray-400 font-bold ml-1">Riesgo</span>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-200 border border-amber-400/30 text-[11px] font-black font-mono">
              Motivos {kpis.motivo_pct.toFixed(1)}%
            </span>
          </div>
          <div className="text-[10px] text-gray-400 font-bold flex justify-between items-center">
            <span>Mix CD/CI: <b className="text-sky-300 font-mono">{kpis.casos_cd.toLocaleString('es-CL')} / {kpis.casos_ci.toLocaleString('es-CL')}</b></span>
            {cortesPct !== null && <span className="text-amber-300 font-mono">Cortes {cortesPct}%</span>}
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
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-5 gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Tendencia Temporal</span>
                  <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                    Evolución Operativa Diaria
                  </h3>
                </div>

                <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10 flex-wrap">
                  {[
                    { id: 'cantidad', label: 'Volumen' },
                    { id: 'calidad_copa', label: 'Calidad % & COPA %' },
                    { id: 'riesgo_pct', label: 'Riesgo %' }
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

              <div className="h-[290px] md:h-[340px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={por_dia_chart} margin={{ top: 12, right: 14, left: -12, bottom: 4 }}>
                    <defs>
                      <linearGradient id="gradResMain" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={trendMetric === 'riesgo_pct' ? '#f43f5e' : trendMetric === 'calidad_copa' ? '#a855f7' : '#06b6d4'} stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#0B0F19" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="gradResCopa" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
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
                    {trendMetric === 'calidad_copa' && (
                      <>
                        <ReferenceLine y={60} stroke="#a855f7" strokeDasharray="4 4" label={{ value: '60% Meta QA', fill: '#d8b4fe', fontSize: 10, position: 'insideTopRight' }} />
                        <Area type="monotone" dataKey="calidad_pct" stroke="#a855f7" strokeWidth={2.8} fill="url(#gradResMain)" isAnimationActive={false} />
                        <Area type="monotone" dataKey="copa_pct" stroke="#10b981" strokeWidth={2.4} fill="url(#gradResCopa)" isAnimationActive={false} />
                      </>
                    )}
                    {trendMetric === 'riesgo_pct' && (
                      <>
                        <ReferenceLine y={5} stroke="#f43f5e" strokeDasharray="4 4" label={{ value: '5% Alerta Riesgo', fill: '#fda4af', fontSize: 10, position: 'insideTopRight' }} />
                        <Area type="monotone" dataKey="riesgo_pct" stroke="#f43f5e" strokeWidth={2.8} fill="url(#gradResMain)" isAnimationActive={false} />
                      </>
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
                            Cal. {c.calidad_pct.toFixed(1)}% · COPA {c.copa_pct.toFixed(1)}%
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING INTEGRAL DE EJECUTIVOS */}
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
                onClick={() => setFiltroExec('calidad')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'calidad' ? 'bg-purple-500 text-white border-purple-400' : 'bg-[#0B0F19] text-purple-400 border-purple-500/30 hover:bg-purple-500/10'
                }`}
              >
                Alta Calidad (&ge;60%)
              </button>
              <button
                onClick={() => setFiltroExec('copa')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'copa' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                }`}
              >
                Alto COPA (&ge;45%)
              </button>
              <button
                onClick={() => setFiltroExec('riesgo')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                  filtroExec === 'riesgo' ? 'bg-rose-500 text-white border-rose-400' : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                }`}
              >
                Con Riesgo (&ge;10%)
              </button>
            </div>
          </div>

          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[54px]" />
                  <col className="w-[220px]" />
                  <col className="w-[82px]" />
                  <col className="w-[78px]" />
                  <col className="w-[88px]" />
                  <col className="w-[82px]" />
                  <col className="w-[82px]" />
                  <col className="w-[82px]" />
                  <col className="w-[78px]" />
                  <col className="w-[86px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th onClick={() => toggleRankingSort('calidad_pct')} className="py-3.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 cursor-pointer hover:text-white select-none">Rank</th>
                    <th className="py-3.5 px-3 sticky left-[54px] z-20 bg-[#0B0F19] border-r border-white/10">Ejecutivo</th>
                    {[
                      { key: 'cantidad', label: 'Gestiones', cls: 'text-cyan-300' },
                      { key: 'cp_pct', label: '% CP', cls: 'text-emerald-300' },
                      { key: 'calidad_pct', label: 'Calidad', cls: 'text-purple-300' },
                      { key: 'copa_pct', label: 'COPA', cls: 'text-emerald-300' },
                      { key: 'riesgo_pct', label: 'Riesgo', cls: 'text-rose-300' },
                      { key: 'motivo_pct', label: 'Motivos', cls: 'text-amber-300' },
                      { key: 'ppm_avg', label: 'PPM', cls: 'text-sky-300' }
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
                          <td className="py-3 px-2 text-center font-mono text-emerald-300">{exec.cp_pct.toFixed(1)}%</td>
                          <td className="py-3 px-2 text-center font-mono">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black border ${
                              exec.calidad_pct >= 60 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35' :
                              exec.calidad_pct >= 45 ? 'bg-purple-500/20 text-purple-300 border-purple-500/35' :
                              'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            }`}>
                              {exec.calidad_pct.toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-3 px-2 text-center font-mono text-emerald-300 font-bold">{exec.copa_pct.toFixed(1)}%</td>
                          <td className={`py-3 px-2 text-center font-mono font-bold ${exec.riesgo_pct >= 10 ? 'text-rose-300 bg-rose-500/[0.07]' : 'text-gray-300'}`}>
                            {exec.riesgo_pct.toFixed(2)}%
                          </td>
                          <td className="py-3 px-2 text-center font-mono text-amber-300">{exec.motivo_pct.toFixed(1)}%</td>
                          <td className="py-3 px-2 text-center font-mono text-sky-300">{exec.ppm_avg.toFixed(1)}</td>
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
      {/* SUB-TAB 3: CARTERAS & MANDANTES */}
      {/* ========================================================================= */}
      {tab === 'carteras' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Desempeño Integral por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Volumen, tasa de compromiso, calidad QA, riesgo legal y ritmo vocal consolidados</p>
            </div>
            <span className="text-xs font-black text-blue-400 bg-blue-500/10 border border-blue-500/30 px-3 py-1 rounded-xl">
              {por_empresa.length} Carteras Auditadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {por_empresa.map(cartera => (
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
                        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                          {cartera.cantidad.toLocaleString('es-CL')} gestiones · CP {cartera.cp_pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                      cartera.calidad_pct >= 60 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                      cartera.calidad_pct >= 45 ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' :
                      'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}>
                      QA {cartera.calidad_pct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="space-y-2 mb-4">
                    {[
                      { label: '📋 Calidad Pauta', val: cartera.calidad_pct, bar: 'bg-purple-400', text: 'text-purple-300', max: 100 },
                      { label: '🤝 Compromiso (COPA)', val: cartera.copa_pct, bar: 'bg-emerald-400', text: 'text-emerald-300', max: 100 },
                      { label: '🚨 Riesgo Legal', val: cartera.riesgo_pct, bar: 'bg-rose-400', text: 'text-rose-300', max: 25 }
                    ].map(b => (
                      <div key={b.label}>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className={b.text}>{b.label}</span>
                          <span className="text-white font-mono">{b.val.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className={`h-full ${b.bar}`} style={{ width: `${Math.min((b.val * 100) / b.max, 100)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 text-[10px] text-gray-400 flex justify-between font-mono">
                  <span>Motivos: <b className="text-amber-300">{cartera.motivo_pct.toFixed(1)}%</b></span>
                  <span>Ritmo: <b className="text-cyan-300">{cartera.ppm_avg.toFixed(1)} PPM</b></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° INTEGRAL DEL EJECUTIVO (PORTAL) */}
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
                  Ficha 360° Integral del Ejecutivo
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones: <b className="text-white font-mono">{selectedExecutive.cantidad.toLocaleString('es-CL')}</b></span>
                  <span>•</span>
                  <span>Tasa CP: <b className="text-emerald-400 font-mono text-sm">{selectedExecutive.cp_pct.toFixed(1)}%</b></span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {[
                { label: 'Calidad Pauta QA', val: `${selectedExecutive.calidad_pct.toFixed(1)}%`, cls: 'text-purple-300' },
                { label: 'Cierre COPA', val: `${selectedExecutive.copa_pct.toFixed(1)}%`, cls: 'text-emerald-300' },
                { label: 'Riesgo Legal', val: `${selectedExecutive.riesgo_pct.toFixed(2)}%`, cls: 'text-rose-300' },
                { label: 'Motivos No Pago', val: `${selectedExecutive.motivo_pct.toFixed(1)}%`, cls: 'text-amber-300' },
                { label: 'Velocidad Vocal', val: `${selectedExecutive.ppm_avg.toFixed(1)} PPM`, cls: 'text-sky-300' },
                { label: 'Mix CP / CD / CI', val: `${selectedExecutive.casos_cp} / ${selectedExecutive.casos_cd} / ${selectedExecutive.casos_ci}`, cls: 'text-gray-200' }
              ].map(m => (
                <div key={m.label} className="bg-[#0B0F19] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-gray-400 uppercase font-bold">{m.label}</div>
                  <div className={`text-lg font-black font-mono mt-1 ${m.cls}`}>{m.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Consolidado gerencial 360° para revisión 1 a 1
              </span>
              <button
                onClick={() => copiarPautaIntegral(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Ficha Integral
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
