import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  ScatterChart,
  Scatter,
  ZAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';
import axios from 'axios';
import { SERVER_URL } from '../utils/apiUrl';
import AppleEmoji from '../components/AppleEmoji';
import { exportImpactoPagoPdf } from '../utils/impactoPagoPdf';

const CHART_STYLE = {
  backgroundColor: '#0F172A',
  border: '1px solid #334155',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#F8FAFC',
};

const sortRows = (rows, sortKey, sortDir) => {
  if (!sortKey) return rows;
  return [...rows].sort((a, b) => {
    const va = a?.[sortKey];
    const vb = b?.[sortKey];
    if (typeof va === 'number' && typeof vb === 'number') {
      return sortDir === 'asc' ? va - vb : vb - va;
    }
    const sa = String(va ?? '').toLowerCase();
    const sb = String(vb ?? '').toLowerCase();
    return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
  });
};

const nextSort = (prev, key) =>
  prev.key === key
    ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
    : { key, dir: 'desc' };

/** Renders a scatter dot + SVG text label directly so Recharts 3 / html-to-image never drop labels. */
const renderLabeledScatterDot = (getText, labelColor, fontSize = 10) => (props) => {
  const { cx, cy, size, fill, fillOpacity, payload } = props;
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const r = Math.max(4, Math.min(11, Math.sqrt((size || 80) / Math.PI)));
  const txt = getText ? getText(payload) : '';
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={fill}
        fillOpacity={fillOpacity ?? 0.9}
        stroke="#0B0F19"
        strokeWidth={1.2}
      />
      {txt && (
        <text
          x={cx}
          y={cy - r - 5}
          textAnchor="middle"
          fill={labelColor}
          fontSize={fontSize}
          fontWeight={700}
          stroke="#0B0F19"
          strokeWidth={3}
          paintOrder="stroke"
        >
          {txt}
        </text>
      )}
    </g>
  );
};

function SortableTh({ label, subLabel = null, sortKey, sortState, onSort, align = 'left', compact = false, widthClass = '' }) {
  const active = sortState.key === sortKey;
  const alignCls = align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  const justifyCls = align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start';
  return (
    <th
      onClick={() => onSort(sortKey)}
      className={`${compact ? 'px-1.5 py-2' : 'px-3 py-2.5'} cursor-pointer select-none hover:text-white transition-colors align-bottom ${
        compact ? '' : 'whitespace-nowrap'
      } ${alignCls} ${widthClass} ${active ? 'text-emerald-300' : ''}`}
      title="Clic para ordenar"
    >
      <div className={`flex items-center gap-1 ${justifyCls}`}>
        <span className="leading-tight">{label}</span>
        <span className="text-[9px] opacity-80 shrink-0">{active ? (sortState.dir === 'asc' ? '▲' : '▼') : '⇅'}</span>
      </div>
      {subLabel && <div className="text-[9px] font-mono font-bold mt-0.5 leading-none">{subLabel}</div>}
    </th>
  );
}

function BloqueComparativo({
  emoji,
  titulo,
  subtitulo,
  chartTitle,
  chartDesc,
  tableTitle,
  tableDesc,
  colLabel,
  colCountLabel,
  accentClass = 'text-pink-300',
  rows = [],
  chartHeightClass = 'h-72',
  chartRef = null,
}) {
  const [sort, setSort] = useState({ key: 'lift_pts', dir: 'desc' });
  const sortedRows = sortRows(rows, sort.key, sort.dir);
  return (
  <div className="space-y-4">
    <div className="flex items-center gap-2 px-1">
      <AppleEmoji emoji={emoji} className="w-5 h-5" />
      <h3 className="text-base font-black text-white tracking-tight">{titulo}</h3>
      <span className="text-xs text-slate-400">· {subtitulo}</span>
    </div>

    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      <div ref={chartRef} className="xl:col-span-4 bg-[#111827] border border-slate-800 rounded-3xl p-4 flex flex-col gap-3">
        <div>
          <h4 className="text-sm font-black text-white">{chartTitle}</h4>
          <p className="text-[11px] text-slate-400 mt-0.5">{chartDesc}</p>
        </div>
        <div className="flex-1 w-full" style={{ minHeight: Math.max(165, rows.length * 29) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 5, right: 16, left: 4, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 10 }} unit=" pts" />
              <YAxis type="category" dataKey="label" width={125} interval={0} tick={{ fill: '#E2E8F0', fontSize: 10 }} />
              <ReferenceLine x={0} stroke="#64748B" />
              <Tooltip
                contentStyle={CHART_STYLE}
                itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                labelStyle={{ color: '#CBD5E1', fontWeight: 800, marginBottom: '2px' }}
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                formatter={(val, _n, p) => [
                  `${val > 0 ? '+' : ''}${val} pts (Sí: ${p.payload.tasa_si}% vs No: ${p.payload.tasa_no}%)`,
                  'Diferencia',
                ]}
              />
              <Bar dataKey="lift_pts" radius={[0, 6, 6, 0]} maxBarSize={16}>
                {rows.map((entry) => (
                  <Cell key={entry.key} fill={entry.lift_pts >= 0 ? '#10b981' : '#f43f5e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="xl:col-span-8 bg-[#111827] border border-slate-800 rounded-3xl p-4 flex flex-col gap-3">
        <div>
          <h4 className="text-sm font-black text-white">{tableTitle}</h4>
          <p className="text-[11px] text-slate-400 mt-0.5">{tableDesc}</p>
        </div>
        <div className="flex-1 flex flex-col justify-center">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-[#0B0F19] text-[10px] font-bold uppercase tracking-tight text-slate-400 border-b border-slate-800">
              <tr>
                <SortableTh compact label={colLabel} sortKey="label" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} />
                <SortableTh compact label="RUTs Sí" sortKey="n_si" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Pagos Sí" sortKey="pagos_si" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Tasa Sí" sortKey="tasa_si" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="RUTs No" sortKey="n_no" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Pagos No" sortKey="pagos_no" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Tasa No" sortKey="tasa_no" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Dif." sortKey="lift_pts" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="right" />
                <SortableTh compact label="Peso" sortKey="p_value" sortState={sort} onSort={(k) => setSort((p) => nextSort(p, k))} align="center" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sortedRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#1E293B]/40">
                  <td className="px-1 py-2 font-bold text-white leading-tight max-w-[130px]">{row.label}</td>
                  <td className="px-1 py-2 text-right font-mono text-slate-300 tabular-nums">{row.n_si.toLocaleString('es-CL')}</td>
                  <td className="px-1 py-2 text-right font-mono text-emerald-200 tabular-nums">{(row.pagos_si || 0).toLocaleString('es-CL')}</td>
                  <td className={`px-1 py-2 text-right font-mono font-bold tabular-nums ${accentClass}`}>{row.tasa_si}%</td>
                  <td className="px-1 py-2 text-right font-mono text-slate-400 tabular-nums">{row.n_no.toLocaleString('es-CL')}</td>
                  <td className="px-1 py-2 text-right font-mono text-slate-300 tabular-nums">{(row.pagos_no || 0).toLocaleString('es-CL')}</td>
                  <td className="px-1 py-2 text-right font-mono text-slate-400 tabular-nums">{row.tasa_no}%</td>
                  <td className={`px-1 py-2 text-right font-mono font-black whitespace-nowrap tabular-nums ${row.lift_pts >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {row.lift_pts >= 0 ? '+' : ''}{row.lift_pts} pts
                  </td>
                  <td className="px-1 py-2 text-center whitespace-nowrap">
                    <span
                      title={`Chi² = ${row.chi2} | p = ${row.p_value}`}
                      className={`inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        row.significativo
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-500 border border-slate-700/60'
                      }`}
                    >
                      {row.significativo ? '✓ Real' : '~ Azar'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
  );
}

export default function ImpactoPago({
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [excluirYaPago, setExcluirYaPago] = useState(true);
  const [vistaMapa, setVistaMapa] = useState('mapa'); // 'mapa' | 'barras'
  const [ordenSig, setOrdenSig] = useState('chi2');
  const [qaSort, setQaSort] = useState({ key: 'lift_pts', dir: 'desc' });
  const [ejSort, setEjSort] = useState({ key: 'tasa_pago_pct', dir: 'desc' });
  const [uploading, setUploading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const fileInputRef = useRef(null);
  const abortRef = useRef(null);
  const mapaRef = useRef(null);
  const qaChartsRef = useRef(null);
  const emoChartRef = useRef(null);
  const motivoChartRef = useRef(null);
  const riesgoChartRef = useRef(null);
  const ppmFasesRef = useRef(null);
  const duracionChartRef = useRef(null);
  const textMiningRef = useRef(null);
  const ejScatterRef = useRef(null);
  const ejChartRef = useRef(null);

  const fetchResumen = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`${SERVER_URL}/impacto-pago/resumen`, {
        signal: controller.signal,
        params: {
          inicio: fechaInicio,
          fin: fechaFin,
          empresas: empsSel.join(','),
          ejecutivos: ejesSel.join(','),
          contactos: contSel.join(','),
          excluirYaPago: excluirYaPago ? 'true' : 'false',
        },
      });
      setData(res.data);
    } catch (err) {
      if (axios.isCancel(err) || err?.code === 'ERR_CANCELED') return;
      setError(err?.response?.data?.error || err.message || 'Error cargando Impacto en Pago');
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel, excluirYaPago]);

  useEffect(() => {
    fetchResumen();
  }, [fetchResumen]);

  const handleBorrarArchivo = async () => {
    setUploading(true);
    setError('');
    try {
      await axios.delete(`${SERVER_URL}/impacto-pago/archivo`);
      await fetchResumen();
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Error eliminando archivo');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      setUploading(true);
      setError('');
      try {
        await axios.post(`${SERVER_URL}/impacto-pago/archivo`, {
          contenido: String(ev.target?.result || ''),
          nombre_archivo: file.name,
        });
        await fetchResumen();
      } catch (err) {
        setError(err?.response?.data?.error || err.message || 'Error subiendo archivo de RUTs');
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleExportPdf = async () => {
    if (!data || data.sin_archivo || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportImpactoPagoPdf({
        data,
        filtros: { fechaInicio, fechaFin, empresas: empsSel, ejecutivos: ejesSel, contactos: contSel },
        refs: {
          mapaRef,
          qaChartsRef,
          emoChartRef,
          motivoChartRef,
          riesgoChartRef,
          ppmFasesRef,
          duracionChartRef,
          textMiningRef,
          ejScatterRef,
          ejChartRef,
        },
      });
    } catch (err) {
      setError(err?.message || 'Error generando Informe PDF');
    } finally {
      setExportingPdf(false);
    }
  };

  const kpis = data?.kpis || {};
  const archivo = data?.archivo || {};

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER & GESTIÓN DE ARCHIVO DE PAGOS */}
      <div className="bg-[#111827] border border-emerald-500/30 rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <AppleEmoji emoji="💳" className="w-6 h-6" />
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
              Impacto de Variables en el Pago (Conversión por RUT)
            </h2>
            {!data?.sin_archivo && data && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                  archivo.simulado
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {archivo.simulado ? 'Simulación 10% (Temporal)' : 'Archivo Real Cargado'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Cruce a nivel RUT único (sin fecha de pago): mide qué protocolos QA, emociones, ritmo PPM, cortes y motivos impulsan la conversión real.
          </p>
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 inline-block">
            <strong>Alcance del módulo:</strong> solo funciona si cargas un archivo de RUTs pagadores (<span className="font-mono">.csv</span> / <span className="font-mono">.txt</span>). Sin nómina de pagos cargada no calcula métricas.
          </div>
          {!data?.sin_archivo && data && (
            <div className="text-[11px] text-slate-400 font-mono">
              Fuente: <span className="text-slate-200">{archivo.nombre_archivo}</span> ·{' '}
              <span className="text-emerald-300 font-bold">{Number(archivo.total_ruts_archivo || 0).toLocaleString('es-CL')}</span> RUTs pagadores
              {archivo.nota ? ` · ${archivo.nota}` : ''}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-700 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={excluirYaPago}
              onChange={(e) => setExcluirYaPago(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>Excluir llamadas &quot;Ya Pagó&quot;</span>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 text-xs font-bold cursor-pointer transition-colors"
          >
            📤 Subir RUTs (.csv/.txt)
          </button>
          {!data?.sin_archivo && data && (
            <>
              <button
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="px-3.5 py-2 rounded-xl bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer transition-colors"
              >
                {exportingPdf ? '⏳ Generando PDF...' : '📄 Informe PDF'}
              </button>
              <button
                onClick={handleBorrarArchivo}
                disabled={uploading}
                className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer transition-colors"
              >
                🗑️ Borrar
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-sm bg-[#111827] border border-slate-800 rounded-3xl">
          Calculando cruce por RUT único y métricas de impacto en pago...
        </div>
      ) : !data ? (
        <div className="p-10 text-center text-slate-400 text-sm bg-[#111827] border border-slate-800 rounded-3xl">
          No hay datos disponibles para mostrar.
        </div>
      ) : data.sin_archivo ? (
        <div className="p-10 text-center space-y-4 bg-[#111827] border border-slate-800 rounded-3xl">
          <div className="text-base font-bold text-white">No hay archivo de RUTs pagadores cargado</div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Sube un archivo `.csv` o `.txt` con los RUTs que pagaron en el mes para calcular el impacto real de todas las variables.
          </p>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              📤 Subir Archivo Real (.csv/.txt)
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4 MACRO KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[#111827] border border-emerald-500/30 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Tasa de Pago (RUTs Únicos)</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-black text-emerald-300">{kpis.tasa_pago_pct ?? 0}%</span>
                <span className="text-xs text-slate-400">
                  {Number(kpis.ruts_pagaron || 0).toLocaleString('es-CL')} / {Number(kpis.total_ruts || 0).toLocaleString('es-CL')} RUTs
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Base: {Number(kpis.llamadas_consideradas || 0).toLocaleString('es-CL')} gestiones filtradas
              </div>
            </div>

            <div className="bg-[#111827] border border-indigo-500/30 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Cumplimiento Real COPA</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-black text-indigo-300">{kpis.copa_cumplida_pct ?? 0}%</span>
                <span className="text-xs text-slate-400">
                  ({kpis.copa_pagaron || 0}/{kpis.copa_ruts || 0} con COPA)
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Sin COPA (CP): <span className="text-slate-200 font-semibold">{kpis.sin_copa_cp_tasa_pct ?? 0}%</span> · Pagos sin COPA: {kpis.pagos_sin_copa || 0}
              </div>
            </div>

            <div className="bg-[#111827] border border-amber-500/30 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Auditoría &quot;Ya Pagó&quot;</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-black text-amber-300">{kpis.ya_pago_veracidad_pct ?? 0}%</span>
                <span className="text-xs text-slate-400">
                  ({kpis.ya_pago_verificados || 0}/{kpis.ya_pago_ruts || 0} verificados)
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                RUTs que dijeron &quot;ya pagué&quot; y están en archivo
              </div>
            </div>

            <div className="bg-[#111827] border border-cyan-500/30 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Nota QA: Pagadores vs No</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-black text-cyan-300">{kpis.nota_pagadores ?? 0}%</span>
                <span className="text-xs text-slate-400">vs {kpis.nota_no_pagadores ?? 0}%</span>
                <span className={`text-xs font-bold ${(kpis.delta_nota_pag || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  ({(kpis.delta_nota_pag || 0) >= 0 ? '+' : ''}{kpis.delta_nota_pag ?? 0} pts)
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Diferencia promedio en nota QA</div>
            </div>
          </div>

          {/* MAPA COMPLETO: TODAS LAS VARIABLES DEL PROYECTO (PESO REAL VS AZAR) */}
          {(() => {
            const todasVars = (data.todas_variables || data.significativas || []).filter(
              (x) => x.n_si > 0 && x.n_no > 0
            );
            const sigCount = todasVars.filter((x) => x.significativo).length;
            const sortedTodas = [...todasVars].sort((a, b) =>
              ordenSig === 'lift' ? b.lift_pts - a.lift_pts : b.chi2 - a.chi2
            );
            const scatterPos = todasVars.filter((x) => x.significativo && x.lift_pts >= 0);
            const scatterNeg = todasVars.filter((x) => x.significativo && x.lift_pts < 0);
            const scatterAzar = todasVars.filter((x) => !x.significativo);

            return (
              <div ref={mapaRef} className="bg-[#111827] border border-emerald-500/30 rounded-3xl p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-white">
                      Mapa Completo: Todas las Variables del Proyecto ({todasVars.length} variables · {sigCount} con peso real p &lt; 0.05)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Incluye las 16 de Calidad, 9 Emociones/Posturas, 11 Motivos y 5 Riesgos. Tip: filtra por <strong className="text-white">CP</strong> arriba para aislar el efecto en titular.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
                    <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-slate-800">
                      <button
                        onClick={() => setVistaMapa('mapa')}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                          vistaMapa === 'mapa' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Mapa Impacto vs Certeza
                      </button>
                      <button
                        onClick={() => setVistaMapa('barras')}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                          vistaMapa === 'barras' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Barras ({todasVars.length})
                      </button>
                    </div>
                    {vistaMapa === 'barras' && (
                      <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-slate-800">
                        <button
                          onClick={() => setOrdenSig('chi2')}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                            ordenSig === 'chi2' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Fuerza (χ²)
                        </button>
                        <button
                          onClick={() => setOrdenSig('lift')}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                            ordenSig === 'lift' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Impacto (+ / −)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-slate-800 text-[11px] text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <span className="text-emerald-400 font-bold">● Arriba Derecha (Verde):</span> peso real positivo (`p &lt; 0.05`, impulsa el pago).
                  </div>
                  <div>
                    <span className="text-rose-400 font-bold">● Arriba Izquierda (Rojo):</span> peso real negativo (`p &lt; 0.05`, menor tasa de pago).
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold">● Bajo línea χ² = 3.84 (Gris):</span> sin efecto real (azar estadístico, ej. <span className="text-slate-200">Canales</span> si `p ≥ 0.05`).
                  </div>
                </div>

                {vistaMapa === 'mapa' ? (
                  <div className="h-96">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 26, right: 44, left: 16, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis
                          type="number"
                          dataKey="lift_pts"
                          name="Diferencia"
                          unit=" pts"
                          tick={{ fill: '#94A3B8', fontSize: 11 }}
                          label={{ value: 'Diferencia en Pago (Sí − No en pts)', position: 'insideBottom', offset: -10, fill: '#94A3B8', fontSize: 11 }}
                        />
                        <YAxis
                          type="number"
                          dataKey="chi2"
                          name="Fuerza Chi²"
                          tick={{ fill: '#94A3B8', fontSize: 11 }}
                          label={{ value: 'Fuerza Estadística (χ²)', angle: -90, position: 'insideLeft', fill: '#94A3B8', fontSize: 11 }}
                        />
                        <ZAxis type="number" dataKey="n_si" range={[60, 320]} name="Casos" />
                        <ReferenceLine x={0} stroke="#64748B" />
                        <ReferenceLine
                          y={3.84}
                          stroke="#f59e0b"
                          strokeDasharray="4 4"
                          label={{ value: 'Umbral real p < 0.05 (χ²=3.84)', position: 'insideTopRight', fill: '#fbbf24', fontSize: 10 }}
                        />
                        <Tooltip
                          cursor={{ strokeDasharray: '3 3', stroke: '#64748B' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const p = payload[0].payload;
                            return (
                              <div className="bg-[#0F172A] border border-slate-700 rounded-xl p-2.5 text-xs shadow-xl space-y-1">
                                <div className="font-black text-white">{p.label} <span className="text-[10px] font-normal text-slate-400">({p.grupo})</span></div>
                                <div className="text-slate-300">
                                  Sí: <strong className="text-white">{p.tasa_si}%</strong> ({p.n_si.toLocaleString('es-CL')}) · No: <strong className="text-white">{p.tasa_no}%</strong> ({p.n_no.toLocaleString('es-CL')})
                                </div>
                                <div className="flex items-center gap-2 font-mono text-[11px]">
                                  <span className={p.lift_pts >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                                    {p.lift_pts >= 0 ? '+' : ''}{p.lift_pts} pts
                                  </span>
                                  <span className="text-slate-400">χ²={p.chi2} · p={p.p_value}</span>
                                  <span className={p.significativo ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                                    {p.significativo ? '✓ Real' : '~ Azar'}
                                  </span>
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Scatter
                          name="Impulso Real (+)"
                          data={scatterPos}
                          fill="#10b981"
                          isAnimationActive={false}
                          shape={renderLabeledScatterDot((p) => p?.label, '#6ee7b7', 10)}
                        />
                        <Scatter
                          name="Señal Real (-)"
                          data={scatterNeg}
                          fill="#f43f5e"
                          isAnimationActive={false}
                          shape={renderLabeledScatterDot((p) => p?.label, '#fda4af', 10)}
                        />
                        <Scatter
                          name="Sin efecto / Azar"
                          data={scatterAzar}
                          fill="#64748b"
                          fillOpacity={0.55}
                          isAnimationActive={false}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ height: Math.max(320, sortedTodas.length * 24) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sortedTodas} layout="vertical" margin={{ top: 5, right: 28, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 11 }} unit=" pts" />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={165}
                          interval={0}
                          tick={({ x, y, payload }) => {
                            const item = sortedTodas.find((v) => v.label === payload.value);
                            return (
                              <text
                                x={x - 4}
                                y={y + 3}
                                textAnchor="end"
                                fill={item?.significativo ? '#F8FAFC' : '#64748B'}
                                fontSize={11}
                                fontWeight={item?.significativo ? 700 : 400}
                              >
                                {payload.value}
                              </text>
                            );
                          }}
                        />
                        <ReferenceLine x={0} stroke="#64748B" />
                        <Tooltip
                          contentStyle={CHART_STYLE}
                          itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                          labelStyle={{ color: '#CBD5E1', fontWeight: 800, marginBottom: '2px' }}
                          cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                          formatter={(val, _n, p) => [
                            `${val > 0 ? '+' : ''}${val} pts (Sí: ${p.payload.tasa_si}% vs No: ${p.payload.tasa_no}%) · χ²=${p.payload.chi2} · ${p.payload.significativo ? '✓ Real' : '~ Azar'}`,
                            p.payload.grupo,
                          ]}
                        />
                        <Bar dataKey="lift_pts" radius={[0, 6, 6, 0]} maxBarSize={15}>
                          {sortedTodas.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={!entry.significativo ? '#475569' : entry.lift_pts >= 0 ? '#10b981' : '#f43f5e'}
                              fillOpacity={entry.significativo ? 1 : 0.45}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            );
          })()}

          {/* BLOQUE 1: CALIDAD QA (PRINCIPAL) */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <AppleEmoji emoji="🎯" className="w-5 h-5" />
              <h3 className="text-base font-black text-white tracking-tight">1. Calidad QA vs Pago</h3>
              <span className="text-xs text-slate-400">· Protocolos de pauta y cumplimiento normativo</span>
            </div>

            <div ref={qaChartsRef} className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 flex flex-col justify-between space-y-3">
                <div>
                  <h4 className="text-sm font-black text-white">Impacto por Protocolo QA (Diferencia Sí − No)</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Verde: pagaron más cuando el ítem se cumplió · Rojo: pagaron menos (suele ocurrir en protocolos activados en mora difícil, como <span className="text-slate-200">Oferta</span>).
                  </p>
                </div>
                <div className="h-96">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.impacto_qa || []} layout="vertical" margin={{ top: 5, right: 24, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 11 }} unit=" pts" />
                      <YAxis type="category" dataKey="label" width={145} interval={0} tick={{ fill: '#E2E8F0', fontSize: 11 }} />
                      <ReferenceLine x={0} stroke="#64748B" />
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800, marginBottom: '2px' }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, _n, p) => [
                          `${val > 0 ? '+' : ''}${val} pts (Sí: ${p.payload.tasa_si}% vs No: ${p.payload.tasa_no}%)`,
                          'Diferencia',
                        ]}
                      />
                      <Bar dataKey="lift_pts" radius={[0, 6, 6, 0]} maxBarSize={16}>
                        {(data.impacto_qa || []).map((entry) => (
                          <Cell key={entry.key} fill={entry.lift_pts >= 0 ? '#10b981' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div>
                    <h4 className="text-sm font-black text-white">Nota QA Promedio vs Tasa de Pago</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      La barra <span className="text-amber-300 font-bold">ámbar</span> marca dónde se ubica el promedio del filtro actual.
                    </p>
                  </div>
                  {data.nota_stats && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold">
                        Promedio: {data.nota_stats.promedio}% ({data.nota_stats.tramo_promedio})
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 font-bold">
                        Mediana: {data.nota_stats.mediana}%
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                        50% central: {data.nota_stats.p25}%–{data.nota_stats.p75}%
                      </span>
                    </div>
                  )}
                </div>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.tramos_nota || []} margin={{ top: 22, right: 12, left: 0, bottom: 22 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="tramo" interval={0} angle={-25} textAnchor="end" tick={{ fill: '#CBD5E1', fontSize: 10 }} />
                      <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#c084fc', fontSize: 10 }} width={42} />
                      {kpis.tasa_pago_pct > 0 && (
                        <ReferenceLine
                          yAxisId="left"
                          y={kpis.tasa_pago_pct}
                          stroke="#10b981"
                          strokeDasharray="4 4"
                          label={{ value: `Media pago ${kpis.tasa_pago_pct}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                        />
                      )}
                      {data.nota_stats?.tramo_promedio && (
                        <ReferenceLine
                          yAxisId="left"
                          x={data.nota_stats.tramo_promedio}
                          stroke="#f59e0b"
                          strokeDasharray="3 3"
                          label={{ value: `▼ Prom ${data.nota_stats.promedio}%`, position: 'top', fill: '#fbbf24', fontSize: 10, fontWeight: 700 }}
                        />
                      )}
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, name, p) => {
                          if (name === 'ruts') {
                            return [`${Number(val).toLocaleString('es-CL')} RUTs (${p.payload.pct_volumen ?? 0}%)`, 'Volumen'];
                          }
                          return [
                            `${val}% (${p.payload.pagaron}/${p.payload.ruts} pagos)`,
                            p.payload.es_promedio ? 'Tasa de Pago ★ Tramo Promedio' : 'Tasa de Pago',
                          ];
                        }}
                      />
                      <Bar yAxisId="left" dataKey="tasa_pago_pct" radius={[8, 8, 0, 0]} maxBarSize={48}>
                        {(data.tramos_nota || []).map((entry) => (
                          <Cell
                            key={entry.tramo}
                            fill={entry.es_promedio ? '#f59e0b' : '#06b6d4'}
                          />
                        ))}
                      </Bar>
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="ruts"
                        stroke="#c084fc"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#c084fc', strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
              <div>
                <h4 className="text-sm font-black text-white">Detalle por Protocolo de Calidad QA (¿Pagan más cuando se cumple?)</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  <strong className="text-white">Cómo leer &quot;Diferencia&quot;:</strong> es <span className="font-mono text-emerald-300">Tasa Pago (Sí)</span> − <span className="font-mono text-slate-300">Tasa Pago (No)</span>. Ej.: si cumpliendo pagó <span className="font-mono">35%</span> y sin cumplir <span className="font-mono">28%</span>, da <span className="text-emerald-400 font-bold">+7.0 pts</span>.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#0B0F19] text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <SortableTh label="Protocolo QA" sortKey="label" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} />
                      <SortableTh label="Fase" sortKey="fase" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} />
                      <SortableTh label="RUTs Cumplen" sortKey="n_si" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Pagos (Sí)" sortKey="pagos_si" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Tasa Pago (Sí)" sortKey="tasa_si" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="RUTs No Cumplen" sortKey="n_no" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Pagos (No)" sortKey="pagos_no" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Tasa Pago (No)" sortKey="tasa_no" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Diferencia (Sí − No)" sortKey="lift_pts" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="right" />
                      <SortableTh label="Peso Real" sortKey="p_value" sortState={qaSort} onSort={(k) => setQaSort((p) => nextSort(p, k))} align="center" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sortRows(data.impacto_qa || [], qaSort.key, qaSort.dir).map((row) => (
                      <tr key={row.key} className="hover:bg-[#1E293B]/40">
                        <td className="px-3 py-2 font-bold text-white">{row.label}</td>
                        <td className="px-3 py-2 text-slate-400">{row.fase}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-300">{row.n_si.toLocaleString('es-CL')}</td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-200">{(row.pagos_si || 0).toLocaleString('es-CL')}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-emerald-300">{row.tasa_si}%</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-400">{row.n_no.toLocaleString('es-CL')}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-300">{(row.pagos_no || 0).toLocaleString('es-CL')}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-300">{row.tasa_no}%</td>
                        <td className={`px-3 py-2 text-right font-mono font-black ${row.lift_pts > 0 ? 'text-emerald-400' : row.lift_pts < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                          {row.lift_pts > 0 ? '+' : ''}{row.lift_pts} pts
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <span
                            title={`Chi² = ${row.chi2} | p = ${row.p_value}`}
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              row.significativo
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-500 border border-slate-700/60'
                            }`}
                          >
                            {row.significativo ? `✓ Real (p=${row.p_value})` : `~ Azar (p=${row.p_value})`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* BLOQUE 2: EMOCIONES & POSTURAS (PRINCIPAL) */}
          <BloqueComparativo
            emoji="🎭"
            titulo="2. Emociones, Posturas y Empatía vs Pago"
            subtitulo="Impacto del clima emocional en la recuperación"
            chartTitle="Diferencia en Pago por Señal Emocional (Sí − No)"
            chartDesc="Mide cuánto cambia la tasa de pago cuando aparece cada emoción o postura frente a cuando no aparece."
            tableTitle="Detalle Emocional y Posturas"
            tableDesc="Comparativa directa entre RUTs donde se detectó la señal (Pago Sí) vs el resto (Pago No)."
            colLabel="Señal"
            colCountLabel="Con Señal"
            accentClass="text-pink-300"
            rows={data.impacto_emociones || []}
            chartHeightClass="h-80"
            chartRef={emoChartRef}
          />

          {/* BLOQUE 3: MOTIVOS DE NO PAGO (MISMA VISTA COMPLETA) */}
          <BloqueComparativo
            emoji="💰"
            titulo="3. Motivos de No Pago vs Pago"
            subtitulo="Recuperabilidad según objeción o causa declarada por el cliente"
            chartTitle="Diferencia en Pago por Motivo (Sí − No)"
            chartDesc="Compara la tasa de pago de quienes declararon cada motivo frente al resto de RUTs."
            tableTitle="Detalle por Motivo de No Pago"
            tableDesc="Porcentaje de pago entre los RUTs que declararon el motivo (Pago Sí) vs quienes no lo declararon (Pago No)."
            colLabel="Motivo"
            colCountLabel="Con Motivo"
            accentClass="text-amber-300"
            rows={data.impacto_motivos || []}
            chartHeightClass="h-80"
            chartRef={motivoChartRef}
          />

          {/* BLOQUE 4: RIESGOS & LEY 19.628 (MISMA VISTA COMPLETA) */}
          <BloqueComparativo
            emoji="🚨"
            titulo="4. Riesgos & Ley 19.628 vs Pago"
            subtitulo="Impacto de alertas regulatorias, reclamos y mención de pago previo"
            chartTitle="Diferencia en Pago por Variable de Riesgo (Sí − No)"
            chartDesc="Compara la tasa de pago cuando el RUT presentó cada alerta frente a cuando no la presentó."
            tableTitle="Detalle Riesgos & Ley 19.628"
            tableDesc="Tasa de pago con la alerta presente (Pago Sí) vs ausente (Pago No)."
            colLabel="Riesgo"
            colCountLabel="Con Riesgo"
            accentClass="text-rose-300"
            rows={data.impacto_riesgos || []}
            chartHeightClass="h-64"
            chartRef={riesgoChartRef}
          />

          {/* BLOQUE 5: RITMO PPM, FASES DE CORTE & RANKING EJECUTIVOS */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <AppleEmoji emoji="⏱️" className="w-5 h-5" />
              <h3 className="text-base font-black text-white tracking-tight">5. Ritmo (PPM) &amp; Fases de Corte vs Pago</h3>
            </div>

            <div ref={ppmFasesRef} className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                <div className="space-y-2">
                  <div>
                    <h4 className="text-sm font-black text-white">Ritmo Conversacional (PPM) vs Pago</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      La barra <span className="text-amber-300 font-bold">ámbar</span> marca la banda donde se ubica el ritmo promedio del filtro actual.
                    </p>
                  </div>
                  {data.ppm_stats && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold">
                        Promedio: {data.ppm_stats.promedio} PPM ({data.ppm_stats.tramo_promedio})
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 font-bold">
                        Mediana: {data.ppm_stats.mediana} PPM
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                        50% central: {data.ppm_stats.p25}–{data.ppm_stats.p75} PPM
                      </span>
                    </div>
                  )}
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.bandas_ppm || []} margin={{ top: 22, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="banda" interval={0} tick={{ fill: '#CBD5E1', fontSize: 10 }} />
                      <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#c084fc', fontSize: 10 }} width={42} />
                      {kpis.tasa_pago_pct > 0 && (
                        <ReferenceLine
                          yAxisId="left"
                          y={kpis.tasa_pago_pct}
                          stroke="#10b981"
                          strokeDasharray="4 4"
                          label={{ value: `Media pago ${kpis.tasa_pago_pct}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                        />
                      )}
                      {data.ppm_stats?.tramo_promedio && (
                        <ReferenceLine
                          yAxisId="left"
                          x={data.ppm_stats.tramo_promedio}
                          stroke="#f59e0b"
                          strokeDasharray="3 3"
                          label={{ value: `▼ Prom ${data.ppm_stats.promedio} PPM`, position: 'top', fill: '#fbbf24', fontSize: 10, fontWeight: 700 }}
                        />
                      )}
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, name, p) => {
                          if (name === 'ruts') {
                            return [`${Number(val).toLocaleString('es-CL')} RUTs (${p.payload.pct_volumen ?? 0}%)`, 'Volumen'];
                          }
                          return [
                            `${val}% (${p.payload.pagaron}/${p.payload.ruts} pagos)`,
                            p.payload.es_promedio ? 'Tasa de Pago ★ Banda Promedio' : 'Tasa de Pago',
                          ];
                        }}
                      />
                      <Bar yAxisId="left" dataKey="tasa_pago_pct" radius={[6, 6, 0, 0]} maxBarSize={42}>
                        {(data.bandas_ppm || []).map((entry) => (
                          <Cell key={entry.banda} fill={entry.es_promedio ? '#f59e0b' : '#22d3ee'} />
                        ))}
                      </Bar>
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="ruts"
                        stroke="#c084fc"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#c084fc', strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 flex flex-col gap-3">
                <div>
                  <h4 className="text-sm font-black text-white">Fase de Corte de la Última Gestión vs Pago</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Conversión según en qué fase de la llamada terminó la última gestión del RUT.
                  </p>
                </div>
                <div className="flex-1 min-h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.fases_corte || []} margin={{ top: 18, right: 10, left: 0, bottom: 26 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="fase" interval={0} angle={-18} textAnchor="end" tick={{ fill: '#CBD5E1', fontSize: 9.5 }} />
                      <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#c084fc', fontSize: 10 }} width={42} />
                      {kpis.tasa_pago_pct > 0 && (
                        <ReferenceLine
                          yAxisId="left"
                          y={kpis.tasa_pago_pct}
                          stroke="#10b981"
                          strokeDasharray="4 4"
                          label={{ value: `Media pago ${kpis.tasa_pago_pct}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                        />
                      )}
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, name, p) =>
                          name === 'ruts'
                            ? [`${Number(val).toLocaleString('es-CL')} RUTs`, 'Volumen']
                            : [`${val}% (${p.payload.pagaron}/${p.payload.ruts} pagos)`, 'Tasa de Pago']
                        }
                      />
                      <Bar yAxisId="left" dataKey="tasa_pago_pct" fill="#818cf8" radius={[6, 6, 0, 0]} maxBarSize={42} />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="ruts"
                        stroke="#c084fc"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#c084fc', strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* BLOQUE 6: DURACIÓN DEL AUDIO VS PAGO */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <AppleEmoji emoji="🎧" className="w-5 h-5" />
              <h3 className="text-base font-black text-white tracking-tight">6. Duración del Audio vs Pago</h3>
              <span className="text-xs text-slate-400">· Conversión real según duración promedio de la llamada</span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
              <div ref={duracionChartRef} className="xl:col-span-5 bg-[#111827] border border-slate-800 rounded-3xl p-5 flex flex-col gap-3">
                <div className="space-y-2">
                  <div>
                    <h4 className="text-sm font-black text-white">Tasa de Pago por Tramo de Duración</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      La barra <span className="text-amber-300 font-bold">ámbar</span> marca dónde cae la duración promedio del filtro actual.
                    </p>
                  </div>
                  {data.dur_stats && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold">
                        Promedio: {data.dur_stats.promedio}s ({data.dur_stats.tramo_promedio})
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-teal-500/15 border border-teal-500/35 text-teal-200 font-bold">
                        Mediana: {data.dur_stats.mediana}s
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                        50% central: {data.dur_stats.p25}s–{data.dur_stats.p75}s
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.tramos_duracion || []} margin={{ top: 22, right: 10, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="banda" interval={0} tick={{ fill: '#CBD5E1', fontSize: 10 }} />
                      <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#c084fc', fontSize: 10 }} width={42} />
                      {kpis.tasa_pago_pct > 0 && (
                        <ReferenceLine
                          yAxisId="left"
                          y={kpis.tasa_pago_pct}
                          stroke="#10b981"
                          strokeDasharray="4 4"
                          label={{ value: `Media pago ${kpis.tasa_pago_pct}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                        />
                      )}
                      {data.dur_stats?.tramo_promedio && (
                        <ReferenceLine
                          yAxisId="left"
                          x={data.dur_stats.tramo_promedio}
                          stroke="#f59e0b"
                          strokeDasharray="3 3"
                          label={{ value: `▼ Prom ${data.dur_stats.promedio}s`, position: 'top', fill: '#fbbf24', fontSize: 10, fontWeight: 700 }}
                        />
                      )}
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, name, p) => {
                          if (name === 'ruts') {
                            return [`${Number(val).toLocaleString('es-CL')} RUTs (${p.payload.pct_volumen ?? 0}%)`, 'Volumen'];
                          }
                          return [
                            `${val}% (${p.payload.pagaron}/${p.payload.ruts} pagos)`,
                            p.payload.es_promedio ? 'Tasa de Pago ★ Tramo Promedio' : 'Tasa de Pago',
                          ];
                        }}
                      />
                      <Bar yAxisId="left" dataKey="tasa_pago_pct" radius={[6, 6, 0, 0]} maxBarSize={48}>
                        {(data.tramos_duracion || []).map((entry) => (
                          <Cell key={entry.banda} fill={entry.es_promedio ? '#f59e0b' : '#14b8a6'} />
                        ))}
                      </Bar>
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="ruts"
                        stroke="#c084fc"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#c084fc', strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-7 bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                <div>
                  <h4 className="text-sm font-black text-white">Detalle Operativo por Duración de Llamada</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Muestra dónde se concentra la caja (<span className="text-teal-300">% Pagos</span>), el promedio real en segundos, <span className="text-amber-300">Min/Pago</span> (minutos hablados por cada pago logrado), Nota QA y % COPA.
                  </p>
                </div>
                <div>
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[#0B0F19] text-[10px] font-bold uppercase tracking-tight text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-1.5 py-2.5">Tramo</th>
                        <th className="px-1.5 py-2.5 text-right">RUTs (% Vol)</th>
                        <th className="px-1.5 py-2.5 text-right">Pagaron (% Caja)</th>
                        <th className="px-1.5 py-2.5 text-right">Tasa Pago</th>
                        <th className="px-1.5 py-2.5 text-right">Dur. Prom</th>
                        <th className="px-1.5 py-2.5 text-right" title="Minutos totales de audio invertidos por cada pago obtenido">Min/Pago</th>
                        <th className="px-1.5 py-2.5 text-right">Nota QA</th>
                        <th className="px-1.5 py-2.5 text-right">COPA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {(data.tramos_duracion || []).map((t) => (
                        <tr key={t.banda} className={`hover:bg-[#1E293B]/40 ${t.es_promedio ? 'bg-amber-500/5' : ''}`}>
                          <td className="px-1.5 py-2.5 font-bold text-white whitespace-nowrap">
                            {t.banda}
                            {t.es_promedio && <span className="ml-1 text-[9px] text-amber-300">★</span>}
                          </td>
                          <td className="px-1.5 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                            {t.ruts.toLocaleString('es-CL')} <span className="text-[10px] text-slate-500">({t.pct_volumen ?? 0}%)</span>
                          </td>
                          <td className="px-1.5 py-2.5 text-right font-mono text-teal-300 font-bold tabular-nums">
                            {t.pagaron.toLocaleString('es-CL')} <span className="text-[10px] text-teal-400/80">({t.pct_pagos ?? 0}%)</span>
                          </td>
                          <td className="px-1.5 py-2.5 text-right font-mono font-black text-teal-400 tabular-nums">{t.tasa_pago_pct}%</td>
                          <td className="px-1.5 py-2.5 text-right font-mono text-slate-200 tabular-nums">{t.val_prom ?? 0}s</td>
                          <td className="px-1.5 py-2.5 text-right font-mono font-bold text-amber-300 tabular-nums">{t.min_por_pago ?? 0}m</td>
                          <td className="px-1.5 py-2.5 text-right font-mono text-cyan-300 tabular-nums">{t.nota_qa_pct ?? 0}%</td>
                          <td className="px-1.5 py-2.5 text-right font-mono text-indigo-300 tabular-nums">{t.copa_pct ?? 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* BLOQUE 7: TEXT MINING VS PAGO */}
          {(() => {
            const tm = data.text_mining_pago || {};
            const basePct = tm.baseline_pct ?? kpis.tasa_pago_pct ?? 0;
            const wordsChart = [
              ...(tm.palabras_pro_pago || []),
              ...[...(tm.palabras_no_pago || [])].reverse(),
            ].sort((a, b) => b.lift_pts - a.lift_pts);
            const bigramsChart = [
              ...(tm.bigramas_pro_pago || []),
              ...[...(tm.bigramas_no_pago || [])].reverse(),
            ].sort((a, b) => b.lift_pts - a.lift_pts);
            const tramosPal = tm.tramos_palabras || [];

            const renderTermChart = (title, desc, rows, yWidth = 115) => (
              <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 flex flex-col gap-3">
                <div>
                  <h4 className="text-sm font-black text-white">{title}</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                </div>
                <div className="flex-1 w-full" style={{ minHeight: Math.max(260, rows.length * 22) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} layout="vertical" margin={{ top: 5, right: 24, left: 6, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 10 }} unit=" pts" />
                      <YAxis type="category" dataKey="palabra" width={yWidth} interval={0} tick={{ fill: '#E2E8F0', fontSize: 10.5 }} />
                      <ReferenceLine x={0} stroke="#64748B" />
                      <Tooltip
                        contentStyle={CHART_STYLE}
                        itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                        labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        formatter={(val, _n, p) => [
                          `${val > 0 ? '+' : ''}${val} pts (${p.payload.tasa_pago_pct}% pago · ${p.payload.pagaron}/${p.payload.ruts} RUTs · χ²=${p.payload.chi2})`,
                          'vs Base',
                        ]}
                      />
                      <Bar dataKey="lift_pts" radius={[0, 6, 6, 0]} maxBarSize={15}>
                        {rows.map((entry) => (
                          <Cell key={entry.palabra} fill={entry.lift_pts >= 0 ? '#10b981' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );

            return (
              <div ref={textMiningRef} className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                  <AppleEmoji emoji="🔍" className="w-5 h-5" />
                  <h3 className="text-base font-black text-white tracking-tight">7. Text Mining vs Pago</h3>
                  <span className="text-xs text-slate-400">
                    · Palabras, frases (bigramas) y extensión del diálogo frente al promedio ({basePct}%)
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                  {renderTermChart(
                    'Palabras Clave que Separan Pagadores vs No Pagadores',
                    `Diferencia en puntos porcentuales respecto a la tasa base (${basePct}%). Verde = mayor pago · Rojo = menor pago.`,
                    wordsChart,
                    105
                  )}
                  {renderTermChart(
                    'Frases Clave (Bigramas de 2 Palabras) vs Pago',
                    'Contextos exactos en el diálogo (ej. "credito hipotecario", "cuota mantencion") ordenados por impacto.',
                    bigramsChart,
                    148
                  )}
                </div>

                {tramosPal.length > 0 && (
                  <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                    <div>
                      <h4 className="text-sm font-black text-white">Extensión del Diálogo (Cantidad de Palabras) vs Tasa de Pago y Volumen</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Barras: tasa de pago por cantidad promedio de palabras habladas · Línea morada: volumen de RUTs en cada tramo.
                      </p>
                    </div>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={tramosPal} margin={{ top: 18, right: 12, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                          <XAxis dataKey="banda" interval={0} tick={{ fill: '#CBD5E1', fontSize: 11 }} />
                          <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" />
                          <YAxis yAxisId="right" orientation="right" tick={{ fill: '#c084fc', fontSize: 10 }} width={44} />
                          {kpis.tasa_pago_pct > 0 && (
                            <ReferenceLine
                              yAxisId="left"
                              y={kpis.tasa_pago_pct}
                              stroke="#10b981"
                              strokeDasharray="4 4"
                              label={{ value: `Media pago ${kpis.tasa_pago_pct}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                            />
                          )}
                          <Tooltip
                            contentStyle={CHART_STYLE}
                            itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                            labelStyle={{ color: '#CBD5E1', fontWeight: 800 }}
                            cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                            formatter={(val, name, p) =>
                              name === 'ruts'
                                ? [`${Number(val).toLocaleString('es-CL')} RUTs (${p.payload.pct_volumen ?? 0}%)`, 'Volumen']
                                : [`${val}% (${p.payload.pagaron}/${p.payload.ruts} pagos)`, 'Tasa de Pago']
                            }
                          />
                          <Bar yAxisId="left" dataKey="tasa_pago_pct" fill="#14b8a6" radius={[6, 6, 0, 0]} maxBarSize={52} />
                          <Line
                            yAxisId="right"
                            type="monotone"
                            dataKey="ruts"
                            stroke="#c084fc"
                            strokeWidth={2.5}
                            dot={{ r: 3.5, fill: '#c084fc', strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {/* BLOQUE 8: RESUMEN EJECUTIVO & RANKING EJECUTIVOS (AL FINAL) */}
          {(() => {
            const allEjs = data.por_ejecutivo || [];
            const ejCols = data.ejecutivo_cols || {
              qa1: { key: 'INFORMACION', label: 'Información Deuda', lift_pts: 0 },
              qa2: { key: 'CORDIALIDAD', label: 'Trato Cordial', lift_pts: 0 },
              emo1: { key: 'EMPATIA_EJEC', label: 'Empatía del Ejecutivo', lift_pts: 0 },
            };
            const ejsVal = allEjs.filter((e) => e.ruts >= 10 && e.nota_qa_pct > 0);
            let pearsonR = 0;
            let avgNotaEj = 0;
            let avgPagoEj = 0;
            if (ejsVal.length >= 2) {
              avgNotaEj = Math.round((ejsVal.reduce((s, e) => s + e.nota_qa_pct, 0) / ejsVal.length) * 10) / 10;
              avgPagoEj = Math.round((ejsVal.reduce((s, e) => s + e.tasa_pago_pct, 0) / ejsVal.length) * 10) / 10;
              let num = 0, dx2 = 0, dy2 = 0;
              for (const e of ejsVal) {
                const dx = e.nota_qa_pct - avgNotaEj;
                const dy = e.tasa_pago_pct - avgPagoEj;
                num += dx * dy;
                dx2 += dx * dx;
                dy2 += dy * dy;
              }
              const den = Math.sqrt(dx2 * dy2);
              pearsonR = den > 0 ? Math.round((num / den) * 100) / 100 : 0;
            }
            const liderPago = [...ejsVal].sort((a, b) => b.tasa_pago_pct - a.tasa_pago_pct)[0];
            const liderQa1 = [...ejsVal].sort((a, b) => (b.qa1_pct || 0) - (a.qa1_pct || 0))[0];
            const focoCoaching = [...ejsVal]
              .filter((e) => e.ruts >= 25)
              .sort((a, b) => a.tasa_pago_pct - b.tasa_pago_pct)[0];

            const corrLabel =
              pearsonR >= 0.35
                ? 'Positiva (mayor QA acompaña más pago)'
                : pearsonR <= -0.35
                  ? 'Inversa (QA formal no garantiza pago)'
                  : 'Débil / Neutra (pesan más las variables clave que la nota global)';

            return (
              <div className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                  <AppleEmoji emoji="🏆" className="w-5 h-5" />
                  <h3 className="text-base font-black text-white tracking-tight">
                    8. Resumen del Equipo &amp; Ranking Ejecutivos (Nota QA vs Conversión Real)
                  </h3>
                </div>

                {/* 4 Tarjetas de síntesis ejecutiva */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-[#111827] border border-cyan-500/30 rounded-2xl p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Relación Nota QA ↔ Tasa Pago</div>
                    <div className="text-2xl font-black text-cyan-300">r = {pearsonR}</div>
                    <div className="text-[11px] text-slate-300">{corrLabel}</div>
                  </div>

                  <div className="bg-[#111827] border border-emerald-500/30 rounded-2xl p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Líder en Conversión Real</div>
                    <div className="text-sm font-black text-white leading-snug break-words">{liderPago?.nombre || '—'}</div>
                    <div className="text-xs text-emerald-300 font-bold">
                      {liderPago ? `${liderPago.tasa_pago_pct}% pago (${liderPago.pagaron}/${liderPago.ruts}) · QA ${liderPago.nota_qa_pct}%` : 'Sin datos'}
                    </div>
                  </div>

                  <div className="bg-[#111827] border border-indigo-500/30 rounded-2xl p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Mejor en {ejCols.qa1?.label || 'Driver #1'}
                    </div>
                    <div className="text-sm font-black text-white leading-snug break-words">{liderQa1?.nombre || '—'}</div>
                    <div className="text-xs text-indigo-300 font-bold">
                      {liderQa1 ? `${liderQa1.qa1_pct ?? 0}% · ${liderQa1.tasa_pago_pct}% pago` : 'Sin datos'}
                    </div>
                  </div>

                  <div className="bg-[#111827] border border-amber-500/30 rounded-2xl p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Oportunidad de Coaching</div>
                    <div className="text-sm font-black text-white leading-snug break-words">{focoCoaching?.nombre || '—'}</div>
                    <div className="text-xs text-amber-300 font-bold">
                      {focoCoaching ? `${focoCoaching.tasa_pago_pct}% pago (${focoCoaching.pagaron}/${focoCoaching.ruts}) · ${ejCols.qa1?.label}: ${focoCoaching.qa1_pct ?? 0}%` : 'Sin datos'}
                    </div>
                  </div>
                </div>

                {/* Gráfico de apoyo: Dispersión Nota QA vs Tasa de Pago */}
                <div ref={ejScatterRef} className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                  <div>
                    <h4 className="text-sm font-black text-white">Gráfico de Apoyo: Posicionamiento Nota QA vs Tasa de Pago por Ejecutivo</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Ejecutivos con ≥ 10 RUTs. Arriba derecha: alta Nota QA y alta conversión · Arriba izquierda: convierten bien pese a nota media · Tamaño = volumen de RUTs.
                    </p>
                  </div>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 26, right: 44, left: 16, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                        <XAxis
                          type="number"
                          dataKey="nota_qa_pct"
                          name="Nota QA"
                          unit="%"
                          domain={['auto', 'auto']}
                          tick={{ fill: '#94A3B8', fontSize: 11 }}
                          label={{ value: 'Nota QA Promedio (%)', position: 'insideBottom', offset: -10, fill: '#94A3B8', fontSize: 11 }}
                        />
                        <YAxis
                          type="number"
                          dataKey="tasa_pago_pct"
                          name="Tasa de Pago"
                          unit="%"
                          domain={['auto', 'auto']}
                          tick={{ fill: '#94A3B8', fontSize: 11 }}
                          label={{ value: 'Tasa de Pago (%)', angle: -90, position: 'insideLeft', fill: '#94A3B8', fontSize: 11 }}
                        />
                        <ZAxis type="number" dataKey="ruts" range={[80, 420]} name="RUTs" />
                        {avgNotaEj > 0 && (
                          <ReferenceLine
                            x={avgNotaEj}
                            stroke="#06b6d4"
                            strokeDasharray="4 4"
                            label={{ value: `Prom QA ${avgNotaEj}%`, position: 'top', fill: '#22d3ee', fontSize: 10 }}
                          />
                        )}
                        {avgPagoEj > 0 && (
                          <ReferenceLine
                            y={avgPagoEj}
                            stroke="#10b981"
                            strokeDasharray="4 4"
                            label={{ value: `Prom Pago ${avgPagoEj}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                          />
                        )}
                        <Tooltip
                          cursor={{ strokeDasharray: '3 3', stroke: '#64748B' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const e = payload[0].payload;
                            return (
                              <div className="bg-[#0F172A] border border-slate-700 rounded-xl p-2.5 text-xs shadow-xl space-y-1">
                                <div className="font-black text-white">{e.nombre}</div>
                                <div className="text-emerald-300 font-bold">
                                  Tasa Pago: {e.tasa_pago_pct}% ({e.pagaron}/{e.ruts} RUTs)
                                </div>
                                <div className="text-cyan-300">
                                  Nota QA: {e.nota_qa_pct}% · {ejCols.qa1?.label}: {e.qa1_pct ?? 0}% · {ejCols.qa2?.label}: {e.qa2_pct ?? 0}%
                                </div>
                                <div className="text-slate-400">
                                  {ejCols.emo1?.label}: {e.emo1_pct ?? 0}% · {e.palabras_prom ?? 0} pal. · PPM: {e.ppm_prom} · COPA: {e.copa_ruts > 0 ? `${e.copa_cumplida_pct}%` : '—'}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Scatter
                          name="Ejecutivos"
                          data={ejsVal}
                          fill="#10b981"
                          isAnimationActive={false}
                          shape={renderLabeledScatterDot(
                            (p) => String(p?.nombre || '').split(' ').slice(0, 2).join(' '),
                            '#E2E8F0',
                            9.5
                          )}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Tabla Ranking Ejecutivos */}
                <div className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                  <div>
                    <h4 className="text-sm font-black text-white">Tabla Detallada: Ranking Ejecutivos</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Las 2 columnas QA y la emoción se seleccionan <strong className="text-emerald-300">dinámicamente</strong> según las variables de mayor peso estadístico (χ²) en el filtro actual.
                    </p>
                  </div>
                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full table-fixed text-left border-collapse text-[11px] min-w-[920px]">
                      <thead className="sticky top-0 z-10 bg-[#0B0F19] text-[10px] font-bold uppercase tracking-tight text-slate-400 border-b border-slate-800">
                        <tr>
                          <SortableTh compact widthClass="w-[210px]" label="Ejecutivo" sortKey="nombre" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} />
                          <SortableTh compact widthClass="w-[64px]" label="RUTs" sortKey="ruts" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh compact widthClass="w-[68px]" label="Pagaron" sortKey="pagaron" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh compact widthClass="w-[74px]" label="Tasa Pago" sortKey="tasa_pago_pct" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh compact widthClass="w-[70px]" label="Nota QA" sortKey="nota_qa_pct" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh
                            compact
                            widthClass="w-[92px]"
                            label={ejCols.qa1?.label || 'QA #1'}
                            subLabel={
                              <span className={ejCols.qa1?.lift_pts >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {ejCols.qa1?.lift_pts >= 0 ? '+' : ''}{ejCols.qa1?.lift_pts ?? 0} pts
                              </span>
                            }
                            sortKey="qa1_pct"
                            sortState={ejSort}
                            onSort={(k) => setEjSort((p) => nextSort(p, k))}
                            align="right"
                          />
                          <SortableTh
                            compact
                            widthClass="w-[92px]"
                            label={ejCols.qa2?.label || 'QA #2'}
                            subLabel={
                              <span className={ejCols.qa2?.lift_pts >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {ejCols.qa2?.lift_pts >= 0 ? '+' : ''}{ejCols.qa2?.lift_pts ?? 0} pts
                              </span>
                            }
                            sortKey="qa2_pct"
                            sortState={ejSort}
                            onSort={(k) => setEjSort((p) => nextSort(p, k))}
                            align="right"
                          />
                          <SortableTh
                            compact
                            widthClass="w-[96px]"
                            label={ejCols.emo1?.label || 'Emoción'}
                            subLabel={
                              <span className={ejCols.emo1?.lift_pts >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {ejCols.emo1?.lift_pts >= 0 ? '+' : ''}{ejCols.emo1?.lift_pts ?? 0} pts
                              </span>
                            }
                            sortKey="emo1_pct"
                            sortState={ejSort}
                            onSort={(k) => setEjSort((p) => nextSort(p, k))}
                            align="right"
                          />
                          <SortableTh compact widthClass="w-[68px]" label="Palabras" sortKey="palabras_prom" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh compact widthClass="w-[62px]" label="PPM" sortKey="ppm_prom" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                          <SortableTh compact widthClass="w-[96px]" label="COPA" sortKey="copa_cumplida_pct" sortState={ejSort} onSort={(k) => setEjSort((p) => nextSort(p, k))} align="right" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {sortRows(allEjs, ejSort.key, ejSort.dir).map((ej) => (
                          <tr key={ej.nombre} className="hover:bg-[#1E293B]/40">
                            <td className="px-2 py-2 font-bold text-white leading-tight truncate" title={ej.nombre}>{ej.nombre}</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-slate-300">{ej.ruts}</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-emerald-300 font-bold">{ej.pagaron}</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums font-black text-emerald-400">{ej.tasa_pago_pct}%</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-cyan-300">{ej.nota_qa_pct}%</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-indigo-300">{ej.qa1_pct ?? 0}%</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-slate-300">{ej.qa2_pct ?? 0}%</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-pink-300">{ej.emo1_pct ?? 0}%</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-teal-300">{ej.palabras_prom ?? 0}</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-slate-400">{ej.ppm_prom ?? 0}</td>
                            <td className="px-1.5 py-2 text-right font-mono tabular-nums text-indigo-300 whitespace-nowrap">
                              {ej.copa_ruts > 0 ? `${ej.copa_cumplida_pct}% (${ej.copa_ruts})` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Gráfico de barras y líneas de apoyo a la tabla */}
                {ejsVal.length > 0 && (
                  <div ref={ejChartRef} className="bg-[#111827] border border-slate-800 rounded-3xl p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-white">
                          Comparativa Visual por Ejecutivo: Tasa de Pago vs Nota QA y {ejCols.qa1?.label || 'Driver #1'}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Barras verdes: <strong className="text-emerald-300">Tasa de Pago %</strong> · Línea cyan: <strong className="text-cyan-300">Nota QA %</strong> · Línea índigo: <strong className="text-indigo-300">{ejCols.qa1?.label || 'Driver #1'} %</strong> (ejecutivos ≥ 10 RUTs).
                        </p>
                      </div>
                    </div>
                    <div className="h-80">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={[...ejsVal].sort((a, b) => b.tasa_pago_pct - a.tasa_pago_pct)}
                          margin={{ top: 14, right: 18, left: 0, bottom: 48 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                          <XAxis
                            dataKey="nombre"
                            interval={0}
                            angle={-28}
                            textAnchor="end"
                            tickFormatter={(v) => String(v || '').split(' ').slice(0, 2).join(' ')}
                            tick={{ fill: '#CBD5E1', fontSize: 10 }}
                          />
                          <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} unit="%" domain={[0, 100]} />
                          {avgPagoEj > 0 && (
                            <ReferenceLine
                              y={avgPagoEj}
                              stroke="#10b981"
                              strokeDasharray="4 4"
                              label={{ value: `Prom Pago ${avgPagoEj}%`, position: 'insideTopRight', fill: '#34d399', fontSize: 10 }}
                            />
                          )}
                          <Tooltip
                            contentStyle={CHART_STYLE}
                            itemStyle={{ color: '#F8FAFC', fontWeight: 700 }}
                            labelStyle={{ color: '#CBD5E1', fontWeight: 800, marginBottom: '2px' }}
                            cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                            formatter={(val, name, p) => {
                              if (name === 'tasa_pago_pct') return [`${val}% (${p.payload.pagaron}/${p.payload.ruts} RUTs)`, 'Tasa de Pago'];
                              if (name === 'nota_qa_pct') return [`${val}%`, 'Nota QA'];
                              if (name === 'qa1_pct') return [`${val}%`, ejCols.qa1?.label || 'Driver #1'];
                              return [val, name];
                            }}
                          />
                          <Bar dataKey="tasa_pago_pct" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={34} />
                          <Line
                            type="monotone"
                            dataKey="nota_qa_pct"
                            stroke="#22d3ee"
                            strokeWidth={2.5}
                            dot={{ r: 3.5, fill: '#22d3ee', strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="qa1_pct"
                            stroke="#818cf8"
                            strokeWidth={2.5}
                            strokeDasharray="4 2"
                            dot={{ r: 3.5, fill: '#818cf8', strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
