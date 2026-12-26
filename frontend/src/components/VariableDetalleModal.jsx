import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  LabelList,
} from 'recharts';
import AppleEmoji from './AppleEmoji';
import { SERVER_URL } from '../utils/apiUrl';
import { formatFilterList } from '../utils/pdfTheme';
import { exportVariableDetallePng, exportVariableDetallePdf } from '../utils/variableDetallePdf';

const api = axios.create({ baseURL: SERVER_URL });

const TrendBadge = ({ veredicto, delta, unit }) => {
  const cfgMap = {
    mejorando: {
      cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45',
      icon: '📈',
      txt: 'Mejoró',
    },
    empeorando: {
      cls: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
      icon: '📉',
      txt: 'Empeoró',
    },
    subiendo: {
      cls: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
      icon: '📈',
      txt: 'En Alza',
    },
    bajando: {
      cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/45',
      icon: '📉',
      txt: 'A la Baja',
    },
    estable: {
      cls: 'bg-slate-700/60 text-slate-200 border-slate-600',
      icon: '➖',
      txt: 'Estable',
    },
  };
  const cfg = cfgMap[veredicto] || cfgMap.estable;
  const sign = delta > 0 ? '+' : '';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black uppercase border ${cfg.cls}`}>
      <AppleEmoji emoji={cfg.icon} className="w-3.5 h-3.5" />
      <span>{cfg.txt} ({sign}{delta}{unit === 'ppm' ? ' ppm' : ' pts'})</span>
    </span>
  );
};

const EXEC_LINE_COLORS = [
  '#22d3ee',
  '#f43f5e',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#3b82f6',
  '#ec4899',
  '#84cc16',
];

const ExecEvolTooltip = ({ active, payload, label, unit, execNames = [], promedioGlobal }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  const suffix = unit === 'ppm' ? ' ppm' : '%';
  const items = execNames
    .map((name, idx) => {
      const k = `__EX_${idx}__`;
      const val = row[k];
      if (val === null || val === undefined) return null;
      return {
        name,
        val: Number(val),
        gest: Number(row[`__EX_G_${idx}__`] || 0),
        color: EXEC_LINE_COLORS[idx % EXEC_LINE_COLORS.length],
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.val - a.val);

  if (!items.length) return null;

  return (
    <div className="bg-[#0B0F19]/95 border border-white/15 rounded-2xl p-3 shadow-2xl text-xs min-w-[230px]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5 mb-2">
        <span className="font-mono font-bold text-slate-300">{label}</span>
        <span className="text-[10px] font-mono text-slate-400">
          Prom: <b className="text-white">{Number(promedioGlobal || 0).toFixed(unit === 'ppm' ? 0 : 1)}{suffix}</b>
        </span>
      </div>
      <div className="space-y-1.5">
        {items.map((it) => (
          <div key={it.name} className="flex items-center justify-between gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 font-bold text-slate-200 max-w-[200px] truncate">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
              <span className="truncate">{it.name}</span>
            </span>
            <span className="font-mono font-black shrink-0" style={{ color: it.color }}>
              {it.val.toFixed(unit === 'ppm' ? 0 : 1)}{suffix}
              <span className="text-[9px] text-slate-400 font-normal ml-1">({it.gest})</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const EvolTooltip = ({ active, payload, unit, accentColor, eventLabel }) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-[#0B0F19]/95 border border-white/15 rounded-2xl p-3 shadow-2xl text-xs">
      <div className="font-mono font-bold text-slate-300 mb-1">{d.fecha}</div>
      <div className="font-black text-base font-mono" style={{ color: accentColor }}>
        {Number(d.valor || 0).toFixed(unit === 'ppm' ? 0 : 2)}{unit === 'ppm' ? ' ppm' : '%'}
      </div>
      <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
        <div>Gestiones: <b className="text-white">{Number(d.total_gestiones || 0).toLocaleString('es-CL')}</b></div>
        {eventLabel && (
          <div>{eventLabel}: <b className="text-rose-300">{Number(d.casos_evento || 0).toLocaleString('es-CL')}</b></div>
        )}
      </div>
    </div>
  );
};

export default function VariableDetalleModal({
  isOpen,
  onClose,
  variable, // e.g. 'CANALES', 'INSULTO', 'CESANTE', 'ENOJO'
  modulo,   // 'calidad' | 'riesgo' | 'motivos' | 'emocion' | 'ppm'
  title,
  subtitle,
  accentColor = '#38bdf8',
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
  onOpenEvidencia = null, // optional callback({ tipo, title, subtitle, emps, ejes })
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const [evolModo, setEvolModo] = useState('diaria'); // 'diaria' | 'mensual'
  const [execOrder, setExecOrder] = useState('peores'); // 'peores' | 'mejores' | 'aporte'
  const [execSearch, setExecSearch] = useState('');
  const [minGestExec, setMinGestExec] = useState(10);
  const [selectedExecs, setSelectedExecs] = useState([]);
  const [empOrder, setEmpOrder] = useState('aporte'); // 'aporte' | 'peores' | 'mejores'
  const [exportingType, setExportingType] = useState(null); // null | 'png' | 'pdf'

  const fullCardRef = useRef(null);
  const topSectionRef = useRef(null);
  const empSectionRef = useRef(null);
  const execChartsRef = useRef(null);

  const empsKey = Array.isArray(empsSel) ? empsSel.join(',') : '';
  const ejesKey = Array.isArray(ejesSel) ? ejesSel.join(',') : '';
  const contKey = Array.isArray(contSel) ? contSel.join(',') : '';

  useEffect(() => {
    if (!isOpen || !variable) return;
    let cancelled = false;
    const fetchDetalle = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = { variable };
        if (modulo) params.modulo = modulo;
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsKey) params.empresas = empsKey;
        if (ejesKey) params.ejecutivos = ejesKey;
        if (contKey) params.contactos = contKey;
        const res = await api.get('/cubo/variable-detalle', { params });
        if (!cancelled) {
          setData(res.data);
          setEvolModo((res.data?.serie_diaria?.length || 0) > 45 && (res.data?.serie_mensual?.length || 0) > 1 ? 'mensual' : 'diaria');
        }
      } catch (e) {
        if (!cancelled) {
          setError(e.response?.data?.error || e.message || 'Error consultando detalle de variable');
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchDetalle();
    return () => { cancelled = true; };
  }, [isOpen, variable, modulo, fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  const polarity = data?.polarity || 'higher_better';
  const unit = data?.unit || '%';
  const eventMode = data?.eventMode || 'fail';
  const eventLabel = eventMode === 'fail' ? 'Incumplimientos' : eventMode === 'hit' ? 'Incidencias' : null;
  const promedioGlobal = Number(data?.resumen?.promedio_actual || 0);

  const isWorstFirst = (a, b) => {
    if (polarity === 'higher_better') return a.valor - b.valor; // menor % es peor
    return b.valor - a.valor; // mayor % es peor (riesgo / tensión / etc.)
  };

  const ejecutivosFiltrados = useMemo(() => {
    const raw = data?.ejecutivos || [];
    const q = execSearch.trim().toLowerCase();
    const filtered = raw.filter((r) => {
      if (r.total_gestiones < minGestExec) return false;
      if (q && !String(r.entidad || '').toLowerCase().includes(q)) return false;
      return true;
    });
    const list = filtered.length > 0 || minGestExec === 0 ? filtered : raw.filter((r) => !q || String(r.entidad || '').toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      if (execOrder === 'aporte') return b.casos_evento - a.casos_evento || isWorstFirst(a, b);
      if (execOrder === 'mejores') return -isWorstFirst(a, b);
      return isWorstFirst(a, b);
    });
  }, [data, execSearch, minGestExec, execOrder, polarity]);

  const empresasOrdenadas = useMemo(() => {
    const raw = [...(data?.empresas || [])];
    return raw.sort((a, b) => {
      if (empOrder === 'aporte') return b.casos_evento - a.casos_evento;
      if (empOrder === 'mejores') return -isWorstFirst(a, b);
      return isWorstFirst(a, b);
    });
  }, [data, empOrder, polarity]);

  useEffect(() => {
    setSelectedExecs([]);
  }, [variable, modulo, fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  const chartSeries = useMemo(() => {
    if (!data) return [];
    return evolModo === 'mensual' && (data.serie_mensual?.length || 0) > 1
      ? data.serie_mensual
      : (data.serie_diaria || []);
  }, [data, evolModo]);

  const execChartData = useMemo(() => {
    return ejecutivosFiltrados.slice(0, 25).map((e) => {
      const isBad = polarity === 'higher_better' ? e.delta_vs_promedio < -4 : polarity === 'lower_better' ? e.delta_vs_promedio > 1 : false;
      const isGood = polarity === 'higher_better' ? e.delta_vs_promedio > 4 : polarity === 'lower_better' ? e.delta_vs_promedio < -1 : false;
      return {
        ...e,
        barColor: isBad ? '#f43f5e' : isGood ? '#10b981' : accentColor,
      };
    });
  }, [ejecutivosFiltrados, polarity, accentColor]);

  const activeExecNamesForEvol = useMemo(() => {
    const filteredSet = new Set(ejecutivosFiltrados.map((e) => e.entidad));
    const validSelected = selectedExecs.filter((n) => filteredSet.has(n));
    if (validSelected.length > 0) return validSelected.slice(0, 8);
    if (ejecutivosFiltrados.length <= 6) return ejecutivosFiltrados.map((e) => e.entidad);
    return ejecutivosFiltrados.slice(0, 5).map((e) => e.entidad);
  }, [ejecutivosFiltrados, selectedExecs]);

  const execEvolChartData = useMemo(() => {
    if (!data || !activeExecNamesForEvol.length) return [];
    const useMonthly = evolModo === 'mensual' && (data.serie_mensual?.length || 0) > 1;
    const rawMap = useMonthly ? (data.ejecutivo_series?.mensual || {}) : (data.ejecutivo_series?.diaria || {});
    const baseDates = chartSeries.map((d) => d.fecha);
    const byDate = {};
    baseDates.forEach((f) => { byDate[f] = { fecha: f }; });

    activeExecNamesForEvol.forEach((name, idx) => {
      const arr = rawMap[name] || [];
      arr.forEach((pt) => {
        if (!byDate[pt.fecha]) byDate[pt.fecha] = { fecha: pt.fecha };
        byDate[pt.fecha][`__EX_${idx}__`] = pt.valor;
        byDate[pt.fecha][`__EX_G_${idx}__`] = pt.total_gestiones;
      });
    });

    return Object.values(byDate).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  }, [data, activeExecNamesForEvol, evolModo, chartSeries]);

  const toggleExecSelection = (name) => {
    setSelectedExecs((prev) => {
      if (prev.includes(name)) return prev.filter((x) => x !== name);
      if (prev.length >= 8) return [...prev.slice(1), name];
      return [...prev, name];
    });
  };

  if (!isOpen) return null;

  const tend = data?.resumen?.tendencia || {};
  const formatVal = (v) => `${Number(v || 0).toFixed(unit === 'ppm' ? 0 : 2)}${unit === 'ppm' ? ' ppm' : '%'}`;
  const isExporting = Boolean(exportingType);

  const waitLayout = () =>
    new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 220)));
    });

  const scopeResumen = [
    fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : 'Histórico',
    `Empresas: ${formatFilterList(empsSel, 'Todas', 2)}`,
    `Ejecutivos: ${formatFilterList(ejesSel, 'Todos', 2)}`,
  ].join(' · ');

  const fileBase = `TOK3M_${String(variable || 'Variable').replace(/\s+/g, '_')}`;

  const handleExport = async (mode) => {
    if (isExporting || loading || !data) return;
    setExportingType(mode);
    try {
      await waitLayout();
      if (mode === 'png') {
        await exportVariableDetallePng(fullCardRef.current, fileBase);
      } else {
        await exportVariableDetallePdf({
          topEl: topSectionRef.current,
          empEl: empSectionRef.current,
          execChartsEl: execChartsRef.current,
          ejecutivos: ejecutivosFiltrados,
          unit,
          polarity,
          eventLabel,
          title: title || data?.label || variable,
          modulo: modulo || data?.modulo || '',
          scopeText: scopeResumen,
          fileBase,
        });
      }
    } catch (err) {
      console.error('Error exportando detalle:', err);
      alert('No se pudo exportar el detalle: ' + (err?.message || err));
    } finally {
      setExportingType(null);
    }
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[115] flex justify-center p-2 sm:p-5 bg-black/80 backdrop-blur-md font-['Montserrat'] ${
        isExporting ? 'items-start overflow-y-auto' : 'items-center'
      }`}
      onClick={(e) => { if (!isExporting && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={fullCardRef}
        className={`bg-[#0F172A] border border-white/15 rounded-3xl w-full max-w-6xl flex flex-col shadow-2xl ${
          isExporting ? 'max-h-none overflow-visible' : 'max-h-[94vh] overflow-hidden'
        }`}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-white/10 bg-[#141D2F] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border"
                style={{ color: accentColor, borderColor: `${accentColor}55`, backgroundColor: `${accentColor}1a` }}
              >
                Inspector Profundo · {modulo || data?.modulo || 'Variable'}
              </span>
              {data?.effectiveContacts?.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-cyan-300 border border-slate-700">
                  Contactos: {data.effectiveContacts.join(' + ')}
                </span>
              )}
              {data?.resumen?.tendencia?.veredicto && (
                <TrendBadge
                  veredicto={tend.veredicto}
                  delta={tend.delta_mitades}
                  unit={unit}
                />
              )}
            </div>
            <h3 className="text-lg sm:text-2xl font-black text-white">{title || data?.label || variable}</h3>
            {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
            <p className="text-[10px] text-slate-500 font-mono">{scopeResumen}</p>
          </div>

          <div data-no-export="true" className="flex flex-wrap items-center gap-2 self-end sm:self-center">
            {data && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => handleExport('png')}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 hover:text-white border border-cyan-500/40 text-xs font-black uppercase tracking-wider cursor-pointer transition-all disabled:opacity-50"
                  title="Descargar imagen PNG exacta de todo el detalle"
                >
                  <AppleEmoji emoji="🖼️" className="w-3.5 h-3.5" />
                  <span>{exportingType === 'png' ? 'Generando...' : 'Imagen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  disabled={isExporting}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-black uppercase tracking-wider cursor-pointer transition-all disabled:opacity-50"
                  title="Descargar informe PDF multipágina preservando la vista exacta"
                >
                  <AppleEmoji emoji="📄" className="w-3.5 h-3.5" />
                  <span>{exportingType === 'pdf' ? 'Generando...' : 'PDF'}</span>
                </button>
              </>
            )}
            {onOpenEvidencia && (
              <button
                type="button"
                onClick={() => onOpenEvidencia({
                  tipo: variable,
                  title: `${eventMode === 'fail' ? 'Incumplimientos' : 'Evidencia'}: ${title || data?.label || variable}`,
                  subtitle: subtitle || `Casos reales para filtros activos`,
                  emps: null,
                  ejes: null,
                })}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-500/40 text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
              >
                <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
                <span>Ver Casos Reales</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              ✕ Cerrar
            </button>
          </div>
        </div>

        {/* Body */}
        <div className={`flex-1 p-5 sm:p-6 space-y-6 ${isExporting ? 'overflow-visible' : 'overflow-y-auto'}`}>
          {loading ? (
            <div className="py-20 text-center text-xs font-black uppercase tracking-widest text-cyan-300 animate-pulse">
              Analizando evolución, ejecutivos y empresas para {title || variable}...
            </div>
          ) : error ? (
            <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs">
              Error cargando detalle: {error}
            </div>
          ) : !data || data.resumen?.total_gestiones === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">
              No hay gestiones aplicables para esta variable con los filtros actuales.
            </div>
          ) : (
            <>
              {/* BLOQUE 1 PARA PDF: KPIs + EVOLUCIÓN */}
              <div ref={topSectionRef} className={`space-y-5 rounded-2xl ${exportingType === 'pdf' ? 'bg-transparent' : 'bg-[#0F172A]'}`}>
              {/* Cabecera resumen visible dentro del bloque superior del PDF */}
              {exportingType === 'pdf' && (
                <div className="bg-[#141D2F] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest" style={{ color: accentColor }}>
                      {modulo || data?.modulo || 'Variable'} · Contactos: {(data?.effectiveContacts || []).join(' + ')}
                    </div>
                    <div className="text-lg font-black text-white">{title || data?.label || variable}</div>
                    <div className="text-[11px] text-slate-400">{subtitle}</div>
                  </div>
                  {tend?.veredicto && <TrendBadge veredicto={tend.veredicto} delta={tend.delta_mitades} unit={unit} />}
                </div>
              )}
              {/* KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-[#141D2F]/90 border border-white/10 rounded-2xl p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Promedio del Período</div>
                  <div className="text-3xl font-black font-mono mt-1" style={{ color: accentColor }}>
                    {formatVal(promedioGlobal)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    En <b className="text-white font-mono">{Number(data.resumen.total_gestiones).toLocaleString('es-CL')}</b> gestiones aplicables
                  </div>
                </div>

                <div className="bg-[#141D2F]/90 border border-white/10 rounded-2xl p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Evolución (1ª vs 2ª Mitad)</div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-base font-mono font-bold text-slate-300">{formatVal(tend.primera_mitad)}</span>
                    <span className="text-slate-500">→</span>
                    <span className="text-2xl font-mono font-black text-white">{formatVal(tend.segunda_mitad)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Cambio: <b className="text-white font-mono">{tend.delta_mitades > 0 ? '+' : ''}{tend.delta_mitades}{unit === 'ppm' ? ' ppm' : ' pts'}</b> ({tend.dias_analizados} días)
                  </div>
                </div>

                {eventLabel && (
                  <div className="bg-[#141D2F]/90 border border-white/10 rounded-2xl p-4">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Volumen de {eventLabel}</div>
                    <div className="text-3xl font-black font-mono text-rose-300 mt-1">
                      {Number(data.resumen.casos_evento || 0).toLocaleString('es-CL')}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {eventMode === 'fail'
                        ? `${(100 - promedioGlobal).toFixed(2)}% tasa de incumplimiento`
                        : `${promedioGlobal.toFixed(2)}% tasa de incidencia`}
                    </div>
                  </div>
                )}

                <div className="bg-[#141D2F]/90 border border-white/10 rounded-2xl p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Extremos en el Período</div>
                  {tend.mejor_dia && tend.peor_dia ? (
                    <div className="mt-1.5 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-emerald-300 font-bold">Mejor ({tend.mejor_dia.fecha}):</span>
                        <span className="font-mono font-black text-emerald-300">{formatVal(tend.mejor_dia.valor)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-rose-300 font-bold">Peor ({tend.peor_dia.fecha}):</span>
                        <span className="font-mono font-black text-rose-300">{formatVal(tend.peor_dia.valor)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 mt-2">Sin rango suficiente</div>
                  )}
                </div>
              </div>

              {/* Evolución Ampliada */}
              <div className="bg-[#141D2F]/80 border border-white/10 rounded-3xl p-5">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
                      <AppleEmoji emoji="📈" className="w-4 h-4" />
                      <span>Evolución Temporal · {title || data.label}</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Línea punteada marca el promedio global del filtro ({formatVal(promedioGlobal)})
                    </p>
                  </div>
                  {(data.serie_mensual?.length || 0) > 1 && (
                    <div className="flex bg-[#0B0F19] p-1 rounded-xl border border-white/10 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setEvolModo('diaria')}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${evolModo === 'diaria' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'}`}
                      >
                        Diaria ({data.serie_diaria.length}d)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEvolModo('mensual')}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${evolModo === 'mensual' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'}`}
                      >
                        Mensual ({data.serie_mensual.length}m)
                      </button>
                    </div>
                  )}
                </div>

                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="varDetGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={accentColor} stopOpacity={0.45} />
                          <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="fecha" tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={24} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} domain={['auto', 'auto']} />
                      <Tooltip content={<EvolTooltip unit={unit} accentColor={accentColor} eventLabel={eventLabel} />} />
                      <ReferenceLine y={promedioGlobal} stroke="#94a3b8" strokeDasharray="4 4" />
                      <Area
                        type="monotone"
                        dataKey="valor"
                        stroke={accentColor}
                        strokeWidth={2.5}
                        fill="url(#varDetGrad)"
                        dot={chartSeries.length <= 40 ? { r: 2.5, fill: '#fff', stroke: accentColor } : false}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              </div>

              {/* BLOQUE 2 PARA PDF: Empresas + Contactos */}
              <div ref={empSectionRef} className={`grid grid-cols-1 lg:grid-cols-3 gap-5 rounded-2xl ${exportingType === 'pdf' ? 'bg-transparent' : 'bg-[#0F172A]'}`}>
                {/* Empresas / Carteras */}
                <div className="lg:col-span-2 bg-[#141D2F]/80 border border-white/10 rounded-3xl p-5 flex flex-col">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
                        <AppleEmoji emoji="🏢" className="w-4 h-4" />
                        <span>Aporte y Desempeño por Empresa ({empresasOrdenadas.length})</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Muestra qué cartera concentra mayor volumen de {eventLabel ? eventLabel.toLowerCase() : 'gestiones'} y su brecha frente al promedio
                      </p>
                    </div>
                    <div className="flex bg-[#0B0F19] p-1 rounded-xl border border-white/10 text-[10px] font-bold">
                      {[
                        { id: 'aporte', label: 'Mayor Aporte' },
                        { id: 'peores', label: 'Peor Tasa' },
                        { id: 'mejores', label: 'Mejor Tasa' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEmpOrder(opt.id)}
                          className={`px-2.5 py-1 rounded-lg cursor-pointer ${empOrder === opt.id ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-slate-400 hover:text-white'}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {empresasOrdenadas.length > 0 && eventLabel && (
                    <div className="h-[190px] w-full mb-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={empresasOrdenadas.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                          <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 10 }} unit="%" />
                          <YAxis type="category" dataKey="entidad" width={150} tick={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 700 }} />
                          <Tooltip
                            formatter={(v) => [`${Number(v).toFixed(1)}%`, empOrder === 'aporte' ? `Aporte ${eventLabel}` : 'Tasa']}
                            contentStyle={{ backgroundColor: '#0B0F19', borderColor: 'rgba(255,255,255,0.15)', borderRadius: 12, fontSize: 11 }}
                          />
                          <Bar dataKey={empOrder === 'aporte' ? 'aporte_pct' : 'valor'} radius={[0, 6, 6, 0]} isAnimationActive={false}>
                            {empresasOrdenadas.slice(0, 10).map((entry, idx) => (
                              <Cell key={entry.entidad} fill={idx === 0 && empOrder !== 'mejores' ? '#f43f5e' : accentColor} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  <div className={`border border-white/10 rounded-2xl ${isExporting ? 'max-h-none overflow-visible' : 'overflow-x-auto max-h-[260px] overflow-y-auto'}`}>
                    <table className="w-full text-left text-xs">
                      <thead className={`bg-[#0B0F19] text-[10px] uppercase text-slate-400 ${isExporting ? '' : 'sticky top-0'}`}>
                        <tr>
                          <th className="py-2 px-3">Empresa / Cartera</th>
                          <th className="py-2 px-3 text-right">Gestiones</th>
                          <th className="py-2 px-3 text-right">Valor</th>
                          <th className="py-2 px-3 text-right">vs Prom.</th>
                          {eventLabel && <th className="py-2 px-3 text-right">{eventLabel}</th>}
                          {eventLabel && <th className="py-2 px-3 text-right">Aporte %</th>}
                          {onOpenEvidencia && <th className="py-2 px-3 text-right">Casos</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {empresasOrdenadas.map((r) => {
                          const isBad = polarity === 'higher_better' ? r.delta_vs_promedio < -2 : polarity === 'lower_better' ? r.delta_vs_promedio > 0.5 : false;
                          const isGood = polarity === 'higher_better' ? r.delta_vs_promedio > 2 : polarity === 'lower_better' ? r.delta_vs_promedio < -0.5 : false;
                          return (
                            <tr key={r.entidad} className="hover:bg-white/5">
                              <td className="py-2 px-3 font-bold text-white">{r.entidad}</td>
                              <td className="py-2 px-3 text-right font-mono text-slate-300">{r.total_gestiones.toLocaleString('es-CL')}</td>
                              <td className="py-2 px-3 text-right font-mono font-black text-white">{formatVal(r.valor)}</td>
                              <td className={`py-2 px-3 text-right font-mono font-bold ${isBad ? 'text-rose-400' : isGood ? 'text-emerald-400' : 'text-slate-400'}`}>
                                {r.delta_vs_promedio > 0 ? '+' : ''}{r.delta_vs_promedio}
                              </td>
                              {eventLabel && <td className="py-2 px-3 text-right font-mono text-rose-300">{r.casos_evento.toLocaleString('es-CL')}</td>}
                              {eventLabel && (
                                <td className="py-2 px-3 text-right font-mono font-bold text-amber-300">
                                  {r.aporte_pct.toFixed(1)}%
                                </td>
                              )}
                              {onOpenEvidencia && (
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => onOpenEvidencia({
                                      tipo: variable,
                                      title: `${title || data.label} — ${r.entidad}`,
                                      subtitle: `Empresa filtrada: ${r.entidad}`,
                                      emps: [r.entidad],
                                      ejes: null,
                                    })}
                                    className="px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
                                  >
                                    Ver
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Tipo de Contacto */}
                <div className="bg-[#141D2F]/80 border border-white/10 rounded-3xl p-5 flex flex-col">
                  <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2 mb-3">
                    <AppleEmoji emoji="📞" className="w-4 h-4" />
                    <span>Por Tipo de Contacto</span>
                  </h4>
                  <div className="space-y-3 flex-1">
                    {(data.contactos || []).map((c) => (
                      <div key={c.entidad} className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-3.5">
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs font-black text-cyan-300">{c.entidad}</span>
                          <span className="text-lg font-black font-mono text-white">{formatVal(c.valor)}</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden my-2">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, unit === 'ppm' ? (c.valor / 2.2) : c.valor)}%`, backgroundColor: accentColor }} />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>{c.total_gestiones.toLocaleString('es-CL')} gest. ({c.peso_pct}%)</span>
                          {eventLabel && <span className="text-rose-300">{c.casos_evento.toLocaleString('es-CL')} ({c.aporte_pct}%)</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* BLOQUE 3 PARA PDF: Ejecutivos Peores vs Mejores */}
              <div className="bg-[#141D2F]/80 border border-white/10 rounded-3xl p-5">
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 mb-4">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
                      <AppleEmoji emoji="👥" className="w-4 h-4" />
                      <span>Desempeño por Ejecutivo ({ejecutivosFiltrados.length} evaluados)</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Identifica rápidamente quiénes lideran, quiénes requieren coaching y cuánto aporta cada ejecutivo
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <input
                      type="text"
                      value={execSearch}
                      onChange={(e) => setExecSearch(e.target.value)}
                      placeholder="Buscar ejecutivo..."
                      className="bg-[#0B0F19] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 min-w-[170px]"
                    />
                    <select
                      value={minGestExec}
                      onChange={(e) => setMinGestExec(Number(e.target.value))}
                      className="bg-[#0B0F19] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 font-bold"
                    >
                      <option value={0}>Todas las gest.</option>
                      <option value={10}>Mín. 10 gest.</option>
                      <option value={30}>Mín. 30 gest.</option>
                      <option value={100}>Mín. 100 gest.</option>
                    </select>
                    <div className="flex bg-[#0B0F19] p-1 rounded-xl border border-white/10 text-[10px] font-bold">
                      {[
                        { id: 'peores', label: 'Peores primero' },
                        { id: 'mejores', label: 'Mejores primero' },
                        { id: 'aporte', label: 'Mayor Aporte' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExecOrder(opt.id)}
                          className={`px-2.5 py-1 rounded-lg cursor-pointer ${execOrder === opt.id ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'text-slate-400 hover:text-white'}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* GRÁFICOS DE APOYO: GENERAL DE EJECUTIVOS FILTRADOS + EVOLUCIÓN DE CADA EJECUTIVO FILTRADO */}
                {ejecutivosFiltrados.length > 0 && (
                  <div ref={execChartsRef} className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-5">
                    {/* Subgráfico 1: Comparativa General de Ejecutivos Filtrados */}
                    <div className="bg-[#0B0F19]/75 border border-white/10 rounded-2xl p-4 flex flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <h5 className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                            <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
                            <span>Comparativa General ({execChartData.length} de {ejecutivosFiltrados.length} filtrados)</span>
                          </h5>
                          <p className="text-[10px] text-slate-400">
                            {execOrder === 'aporte' && eventLabel
                              ? `Aporte % de ${eventLabel} · Línea en ${formatVal(promedioGlobal)}`
                              : `Resultado vs Promedio del equipo (${formatVal(promedioGlobal)}) · Clic en barra para aislar evolución`}
                          </p>
                        </div>
                      </div>
                      <div
                        className="w-full"
                        style={{ height: `${Math.min(520, Math.max(240, execChartData.length * 24 + 34))}px` }}
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={execChartData}
                            layout="vertical"
                            margin={{ top: 4, right: 54, left: 6, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                            <XAxis
                              type="number"
                              tick={{ fill: '#94a3b8', fontSize: 10 }}
                              domain={execOrder === 'aporte' && eventLabel ? [0, 'auto'] : (unit === 'ppm' ? [0, 'auto'] : [0, 100])}
                              tickFormatter={(v) => `${v}${execOrder === 'aporte' && eventLabel ? '%' : (unit === 'ppm' ? '' : '%')}`}
                            />
                            <YAxis
                              type="category"
                              dataKey="entidad"
                              width={195}
                              tick={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 700 }}
                              interval={0}
                            />
                            <Tooltip
                              formatter={(val, _name, props) => {
                                const row = props?.payload || {};
                                if (execOrder === 'aporte' && eventLabel) {
                                  return [`${Number(val).toFixed(1)}% (${row.casos_evento} casos · Nota ${formatVal(row.valor)})`, `Aporte ${eventLabel}`];
                                }
                                return [`${formatVal(val)} (${Number(row.total_gestiones || 0).toLocaleString('es-CL')} gest.)`, title || data.label];
                              }}
                              contentStyle={{ backgroundColor: '#0B0F19', borderColor: 'rgba(255,255,255,0.15)', borderRadius: 12, fontSize: 11 }}
                            />
                            {!(execOrder === 'aporte' && eventLabel) && (
                              <ReferenceLine
                                x={promedioGlobal}
                                stroke="#22d3ee"
                                strokeDasharray="4 4"
                                strokeWidth={1.5}
                              />
                            )}
                            <Bar
                              dataKey={execOrder === 'aporte' && eventLabel ? 'aporte_pct' : 'valor'}
                              radius={[0, 6, 6, 0]}
                              isAnimationActive={false}
                              className="cursor-pointer"
                              onClick={(barData) => {
                                if (barData?.entidad) toggleExecSelection(barData.entidad);
                              }}
                            >
                              {execChartData.map((entry) => {
                                const isSel = activeExecNamesForEvol.includes(entry.entidad);
                                return (
                                  <Cell
                                    key={entry.entidad}
                                    fill={entry.barColor}
                                    fillOpacity={selectedExecs.length > 0 && !isSel ? 0.35 : 0.92}
                                    stroke={isSel && selectedExecs.length > 0 ? '#ffffff' : 'none'}
                                    strokeWidth={isSel && selectedExecs.length > 0 ? 1.5 : 0}
                                  />
                                );
                              })}
                              <LabelList
                                dataKey={execOrder === 'aporte' && eventLabel ? 'aporte_pct' : 'valor'}
                                position="right"
                                formatter={(v) => execOrder === 'aporte' && eventLabel ? `${Number(v).toFixed(1)}%` : formatVal(v)}
                                style={{ fill: '#e2e8f0', fontSize: 10, fontWeight: 800, fontFamily: 'monospace' }}
                              />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Subgráfico 2: Evolución Temporal de Cada Ejecutivo Filtrado */}
                    <div className="bg-[#0B0F19]/75 border border-white/10 rounded-2xl p-4 flex flex-col">
                      <div className="flex flex-wrap items-start justify-between gap-2 mb-2.5">
                        <div>
                          <h5 className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                            <AppleEmoji emoji="📈" className="w-3.5 h-3.5" />
                            <span>
                              Evolución por Ejecutivo ({evolModo === 'mensual' && (data.serie_mensual?.length || 0) > 1 ? 'Mensual' : 'Diaria'})
                            </span>
                          </h5>
                          <p className="text-[10px] text-slate-400">
                            {selectedExecs.length > 0
                              ? `Mostrando ${activeExecNamesForEvol.length} seleccionado(s) vs promedio (${formatVal(promedioGlobal)})`
                              : `Mostrando ${activeExecNamesForEvol.length} de ${ejecutivosFiltrados.length} filtrado(s) · clic en un ejecutivo para alternar`}
                          </p>
                        </div>
                        {selectedExecs.length > 0 && (
                          <button
                            type="button"
                            data-no-export="true"
                            onClick={() => setSelectedExecs([])}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer border border-white/10"
                          >
                            Volver a Auto ({Math.min(ejecutivosFiltrados.length, ejecutivosFiltrados.length <= 6 ? 6 : 5)})
                          </button>
                        )}
                      </div>

                      {/* Chips selectores de ejecutivos filtrados */}
                      <div className="flex flex-wrap gap-1.5 mb-3 max-h-[76px] overflow-y-auto pr-1">
                        {ejecutivosFiltrados.slice(0, 20).map((e) => {
                          const activeIdx = activeExecNamesForEvol.indexOf(e.entidad);
                          const isActive = activeIdx !== -1;
                          const color = isActive ? EXEC_LINE_COLORS[activeIdx % EXEC_LINE_COLORS.length] : '#64748b';
                          return (
                            <button
                              key={e.entidad}
                              type="button"
                              onClick={() => toggleExecSelection(e.entidad)}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-white/10 text-white border-white/30'
                                  : 'bg-[#141D2F]/70 text-slate-400 border-white/5 hover:text-slate-200 hover:border-white/20'
                              }`}
                              title="Clic para mostrar u ocultar su curva de evolución"
                            >
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                              <span className="truncate max-w-[165px]">{e.entidad}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex-1 min-h-[240px] w-full">
                        {execEvolChartData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={execEvolChartData} margin={{ top: 8, right: 14, left: -10, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                              <XAxis dataKey="fecha" tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={22} />
                              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} domain={['auto', 'auto']} />
                              <Tooltip
                                content={
                                  <ExecEvolTooltip
                                    unit={unit}
                                    execNames={activeExecNamesForEvol}
                                    promedioGlobal={promedioGlobal}
                                  />
                                }
                              />
                              <ReferenceLine
                                y={promedioGlobal}
                                stroke="#94a3b8"
                                strokeDasharray="4 4"
                                label={{ value: `Prom ${formatVal(promedioGlobal)}`, fill: '#94a3b8', fontSize: 9.5, position: 'insideTopRight' }}
                              />
                              {activeExecNamesForEvol.map((name, idx) => (
                                <Line
                                  key={name}
                                  type="monotone"
                                  dataKey={`__EX_${idx}__`}
                                  name={name}
                                  stroke={EXEC_LINE_COLORS[idx % EXEC_LINE_COLORS.length]}
                                  strokeWidth={2.2}
                                  dot={execEvolChartData.length <= 28 ? { r: 2.5 } : false}
                                  activeDot={{ r: 5 }}
                                  connectNulls
                                  isAnimationActive={false}
                                />
                              ))}
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-full flex items-center justify-center text-xs text-slate-500">
                            Sin serie temporal disponible para la selección actual.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className={`border border-white/10 rounded-2xl ${isExporting ? 'max-h-none overflow-visible' : 'overflow-x-auto max-h-[340px] overflow-y-auto'}`}>
                  <table className="w-full text-left text-xs">
                    <thead className={`bg-[#0B0F19] text-[10px] uppercase text-slate-400 ${isExporting ? '' : 'sticky top-0 z-10'}`}>
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Ejecutivo</th>
                        <th className="py-2.5 px-3 text-right">Gestiones</th>
                        <th className="py-2.5 px-3 min-w-[160px]">Resultado</th>
                        <th className="py-2.5 px-3 text-right">vs Prom.</th>
                        {eventLabel && <th className="py-2.5 px-3 text-right">{eventLabel}</th>}
                        {eventLabel && <th className="py-2.5 px-3 text-right">Aporte %</th>}
                        {onOpenEvidencia && <th className="py-2.5 px-3 text-right">Evidencia</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {ejecutivosFiltrados.map((e, i) => {
                        const isBad = polarity === 'higher_better' ? e.delta_vs_promedio < -4 : polarity === 'lower_better' ? e.delta_vs_promedio > 1 : false;
                        const isGood = polarity === 'higher_better' ? e.delta_vs_promedio > 4 : polarity === 'lower_better' ? e.delta_vs_promedio < -1 : false;
                        const activeEvolIdx = activeExecNamesForEvol.indexOf(e.entidad);
                        const isInEvol = activeEvolIdx !== -1;
                        return (
                          <tr
                            key={e.entidad}
                            onClick={() => toggleExecSelection(e.entidad)}
                            className={`hover:bg-white/5 cursor-pointer transition-colors ${isInEvol && selectedExecs.length > 0 ? 'bg-cyan-500/5' : ''}`}
                            title="Clic para destacar o comparar su evolución en el gráfico"
                          >
                            <td className="py-2 px-3 font-mono text-slate-500">{i + 1}</td>
                            <td className="py-2 px-3 font-bold text-white whitespace-normal break-words max-w-[240px]">
                              <span className="inline-flex items-center gap-1.5">
                                {isInEvol && (
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: EXEC_LINE_COLORS[activeEvolIdx % EXEC_LINE_COLORS.length] }}
                                  />
                                )}
                                <span>{e.entidad}</span>
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-300">{e.total_gestiones.toLocaleString('es-CL')}</td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 bg-slate-800 h-2 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.min(100, unit === 'ppm' ? (e.valor / 2.2) : e.valor)}%`,
                                      backgroundColor: isBad ? '#f43f5e' : isGood ? '#10b981' : accentColor,
                                    }}
                                  />
                                </div>
                                <span className={`font-mono font-black w-14 text-right ${isBad ? 'text-rose-300' : isGood ? 'text-emerald-300' : 'text-white'}`}>
                                  {formatVal(e.valor)}
                                </span>
                              </div>
                            </td>
                            <td className={`py-2 px-3 text-right font-mono font-bold ${isBad ? 'text-rose-400' : isGood ? 'text-emerald-400' : 'text-slate-400'}`}>
                              {e.delta_vs_promedio > 0 ? '+' : ''}{e.delta_vs_promedio}
                            </td>
                            {eventLabel && <td className="py-2 px-3 text-right font-mono text-rose-300">{e.casos_evento.toLocaleString('es-CL')}</td>}
                            {eventLabel && <td className="py-2 px-3 text-right font-mono font-bold text-amber-300">{e.aporte_pct.toFixed(1)}%</td>}
                            {onOpenEvidencia && (
                              <td className="py-2 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    onOpenEvidencia({
                                      tipo: variable,
                                      title: `${title || data.label} — ${e.entidad}`,
                                      subtitle: `Ejecutivo: ${e.entidad}`,
                                      emps: null,
                                      ejes: [e.entidad],
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
                                >
                                  Ver casos
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

