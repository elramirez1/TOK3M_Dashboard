import React, { useState, useMemo, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine
} from 'recharts';
import AppleEmoji from '../components/AppleEmoji';
import { exportCuboPdf } from '../utils/cuboPdf';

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
  { key: 'tasa_contencion', label: 'Tasa Contención', short: 'Contenc.', cat: 'Emoción', unit: '%', polarity: 'higher_better' },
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
  { id: 'fecha_id', label: 'Día', emoji: '📅' },
  { id: 'contacto', label: 'Contacto', emoji: '📞' },
];

const PRESETS = [
  {
    id: 'ejecutivo',
    label: 'Vista Ejecutiva',
    emoji: '⚡',
    metrics: ['cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tiene_motivo', 'tasa_contencion', 'ppm'],
  },
  {
    id: 'riesgo',
    label: 'Compliance & Riesgo',
    emoji: '🚨',
    metrics: ['cal_grabado', 'cal_titular', 'tiene_riesgo_pct', 'risk_insulto', 'risk_reclamo', 'risk_equivocado', 'risk_ya_pago'],
  },
  {
    id: 'clima',
    label: 'Clima & Posturas v2.5',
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

function fmtDimLabel(val, dimId) {
  const s = String(val ?? 'SIN DATO');
  if (dimId === 'fecha_id' && s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (dimId === 'mes' && s.length === 6) return `${s.slice(0, 4)}-${s.slice(4, 6)}`;
  return s;
}

function fmtCell(val, meta) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const n = Number(val);
  if (meta?.key === 'ppm' && n <= 0) return '—';
  if (meta?.unit === 'q') return Math.round(n).toLocaleString('es-CL');
  if (meta?.unit === 'PPM') return n.toFixed(0);
  if (meta?.unit === '%') return `${n.toFixed(1)}%`;
  return n.toFixed(1);
}

export default function Cubo({
  data,
  isFetching = false,
  groupBy = 'ejecutivo',
  subGroup = '',
  onChangeDimensions,
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const [activeTab, setActiveTab] = useState('tabla'); // 'tabla' | 'chart'
  const [metricasActivas, setMetricasActivas] = useState([
    'cal_nota_final', 'cal_copa', 'tiene_riesgo_pct', 'tiene_motivo', 'tasa_contencion', 'ppm'
  ]);
  const [showPicker, setShowPicker] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [minGestiones, setMinGestiones] = useState(0);
  const [sortCol, setSortCol] = useState({ key: 'total_gestiones', dir: 'desc' });
  const [chartMetric, setChartMetric] = useState('cal_nota_final');
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);
  const chartRef = useRef(null);

  // Normaliza respuesta SQL (/api/cubo/aggregate) o fallback seguro
  const isAggPayload = data && !Array.isArray(data) && Array.isArray(data.rows);
  const rawRows = isAggPayload ? data.rows : [];
  const globalTotals = isAggPayload ? (data.global_totals || {}) : {};
  const queryMs = isAggPayload ? data.query_ms : null;
  const hasData = rawRows.length > 0;

  const activeDim = data?.group_by || groupBy;
  const activeSubDim = data?.sub_group || subGroup || '';
  const dimMeta = DIMENSIONES.find((d) => d.id === activeDim) || DIMENSIONES[0];
  const subDimMeta = DIMENSIONES.find((d) => d.id === activeSubDim) || null;

  const activeMetas = useMemo(
    () => metricasActivas.map((k) => METRIC_MAP[k]).filter(Boolean),
    [metricasActivas]
  );

  // Formateo, búsqueda, filtro volumen y ordenamiento
  const rowsProcesadas = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const mapped = rawRows
      .map((r) => ({
        ...r,
        label: fmtDimLabel(r.dim_primary, activeDim),
        sublabel: activeSubDim ? fmtDimLabel(r.dim_secondary, activeSubDim) : null,
      }))
      .filter((r) => {
        if (minGestiones > 0 && r.total_gestiones < minGestiones) return false;
        if (!q) return true;
        return (
          r.label.toLowerCase().includes(q) ||
          (r.sublabel && r.sublabel.toLowerCase().includes(q))
        );
      });

    const { key, dir } = sortCol;
    mapped.sort((a, b) => {
      const av = key === 'label' ? a.label : key === 'sublabel' ? (a.sublabel || '') : a[key];
      const bv = key === 'label' ? b.label : key === 'sublabel' ? (b.sublabel || '') : b[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return mapped;
  }, [rawRows, activeDim, activeSubDim, searchText, minGestiones, sortCol]);

  // Rangos min/max por columna para heatmap visual calibrado por polaridad
  const rangos = useMemo(() => {
    const res = {};
    for (const m of activeMetas) {
      const vals = rowsProcesadas
        .map((r) => r[m.key])
        .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)) && !(m.key === 'ppm' && Number(v) <= 0))
        .map(Number);
      res[m.key] = vals.length > 0 ? { min: Math.min(...vals), max: Math.max(...vals) } : { min: 0, max: 0 };
    }
    return res;
  }, [rowsProcesadas, activeMetas]);

  const getHeatmapStyle = (valor, meta) => {
    if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) return {};
    if (meta?.key === 'ppm' && Number(valor) <= 0) return {};
    if (meta?.polarity === 'neutral') {
      return { backgroundColor: 'rgba(56, 189, 248, 0.06)', color: '#bae6fd' };
    }
    const rng = rangos[meta.key];
    if (!rng || rng.max === rng.min) return {};
    let ratio = (Number(valor) - rng.min) / (rng.max - rng.min);
    if (meta.polarity === 'lower_better') ratio = 1 - ratio;
    const r = ratio < 0.5 ? 244 : Math.floor(244 * (1 - ratio) * 2);
    const g = ratio > 0.5 ? 200 : Math.floor(200 * ratio * 2);
    return {
      backgroundColor: `rgba(${r}, ${g}, 40, 0.14)`,
      color: ratio >= 0.6 ? '#6ee7b7' : ratio <= 0.35 ? '#fda4af' : '#fde68a',
      borderLeft: `2px solid rgba(${r}, ${g}, 40, 0.45)`,
    };
  };

  // Datos para gráfica comparativa (Top 15 de la métrica seleccionada)
  const chartRows = useMemo(() => {
    const mKey = METRIC_MAP[chartMetric] ? chartMetric : activeMetas[0]?.key || 'cal_nota_final';
    return rowsProcesadas
      .filter((r) => r[mKey] !== null && r[mKey] !== undefined && !(mKey === 'ppm' && r[mKey] <= 0))
      .slice(0, 15)
      .map((r) => ({
        name: r.sublabel ? `${r.label} (${r.sublabel})` : r.label,
        val: Number(r[mKey]),
        gestiones: r.total_gestiones,
      }));
  }, [rowsProcesadas, chartMetric, activeMetas]);

  const activeChartMeta = METRIC_MAP[chartMetric] || activeMetas[0] || METRIC_CATALOG[0];

  const toggleSort = (key) => {
    setSortCol((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }));
  };

  const toggleMetrica = (key) => {
    setMetricasActivas((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const exportarExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const sheetRows = [];

      // Fila total ponderado arriba
      if (globalTotals) {
        const totRow = { [dimMeta.label.toUpperCase()]: 'TOTAL / PROM. PONDERADO GLOBAL' };
        if (subDimMeta) totRow[subDimMeta.label.toUpperCase()] = 'TODOS';
        totRow['GESTIONES'] = Number(globalTotals.total_gestiones || 0);
        activeMetas.forEach((m) => {
          totRow[`${m.label} (${m.unit})`] = globalTotals[m.key] ?? '';
        });
        sheetRows.push(totRow);
      }

      rowsProcesadas.forEach((r) => {
        const item = { [dimMeta.label.toUpperCase()]: r.label };
        if (subDimMeta) item[subDimMeta.label.toUpperCase()] = r.sublabel;
        item['GESTIONES'] = r.total_gestiones;
        activeMetas.forEach((m) => {
          const val = r[m.key];
          item[`${m.label} (${m.unit})`] = val === null || val === undefined ? '' : Number(val);
        });
        sheetRows.push(item);
      });

      const ws = XLSX.utils.json_to_sheet(sheetRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Cubo_OLAP');
      XLSX.writeFile(wb, `TOK3M_Cubo_${activeDim}${activeSubDim ? `_${activeSubDim}` : ''}.xlsx`);
    } catch (error) {
      console.error('Error al exportar Excel:', error);
    }
  };

  const handleExportPdf = async () => {
    if (exportingPdf || !hasData) return;
    setExportingPdf(true);
    try {
      await exportCuboPdf({
        refs: { kpisRef, chartRef },
        meta: {
          periodo: fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : 'Histórico Completo',
          carteras: empsSel.length > 0 ? empsSel.join(', ') : 'Todas las Carteras',
          ejecutivos: ejesSel.length > 0 ? `${ejesSel.length} seleccionados` : 'Todos los Ejecutivos',
          contactos: contSel.length > 0 ? contSel.join(', ') : 'Todos (CP / CD / CI)',
          casos: Number(globalTotals.total_gestiones || 0),
        },
        rows: rowsProcesadas,
        activeMetas,
        dimLabel: dimMeta.label,
        subDimLabel: subDimMeta?.label || null,
        globalTotals,
      });
    } catch (e) {
      console.error('Error exportando PDF Cubo:', e);
    } finally {
      setExportingPdf(false);
    }
  };

  // Skeleton inicial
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
          Ajusta el rango de fechas o limpia los filtros activos para explorar los agregados multidimensionales.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10 relative">
      {/* Indicador flotante al recargar o pivotear */}
      {isFetching && hasData && (
        <div className="fixed top-20 right-6 z-40 flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/95 border border-indigo-500/40 shadow-xl backdrop-blur-md text-xs font-semibold text-indigo-300">
          <span className="w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          Reagregando cubo OLAP...
        </div>
      )}

      {/* ── Header Ejecutivo ── */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                <AppleEmoji emoji="🧊" size={14} /> Cubo Multidimensional OLAP v2.5
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Agregación SQL Ponderada Exacta
              </span>
              {queryMs !== null && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  ⚡ {queryMs} ms ({rowsProcesadas.length} filas)
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Explorador OLAP & Tabla Dinámica Ponderada
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Agrupamiento instantáneo en servidor con promedios ponderados por volumen y cruce 2D entre dimensiones operativas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'tabla', label: 'Tabla OLAP', emoji: '📋' },
                { id: 'chart', label: 'Comparativa', emoji: '📊' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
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
              onClick={exportarExcel}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/20 transition-all"
            >
              <AppleEmoji emoji="📊" size={14} />
              Excel
            </button>

            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50"
            >
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        {/* ── Barra de Dimensiones (Fila Principal × Sub-dimensión 2D) & Presets ── */}
        <div className="mt-5 pt-4 border-t border-[#283548]/80 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              1. Dimensión Principal (Filas)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DIMENSIONES.map((d) => {
                const active = activeDim === d.id;
                return (
                  <button
                    key={d.id}
                    onClick={() => onChangeDimensions && onChangeDimensions(d.id, activeSubDim === d.id ? '' : activeSubDim)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? 'bg-indigo-600/30 border-indigo-400 text-white shadow'
                        : 'bg-[#0B0F19] border-[#283548] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <AppleEmoji emoji={d.emoji} size={13} />
                    <span>{d.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              2. Sub-dimensión Pivot (Opcional)
            </label>
            <select
              value={activeSubDim}
              onChange={(e) => onChangeDimensions && onChangeDimensions(activeDim, e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs font-semibold text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">Sin cruce secundario (1D)</option>
              {DIMENSIONES.filter((d) => d.id !== activeDim).map((d) => (
                <option key={d.id} value={d.id}>× {d.label}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => setMetricasActivas(p.metrics)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] hover:border-cyan-500/50 text-[11px] font-bold text-slate-300 transition-all"
                title={`Cargar preset ${p.label}`}
              >
                <AppleEmoji emoji={p.emoji} size={12} />
                <span>{p.label}</span>
              </button>
            ))}
            <button
              onClick={() => setShowPicker((s) => !s)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                showPicker
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-800 text-white border-slate-700 hover:border-slate-500'
              }`}
            >
              {showPicker ? 'Ocultar Columnas' : `⚙ Columnas (${metricasActivas.length})`}
            </button>
          </div>
        </div>

        {/* Selector Expandible de Columnas (52 métricas v2.5) */}
        {showPicker && (
          <div className="mt-4 pt-4 border-t border-[#283548] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {CATEGORIAS.map((cat) => (
              <div key={cat} className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  {cat}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {METRIC_CATALOG.filter((m) => m.cat === cat).map((m) => {
                    const active = metricasActivas.includes(m.key);
                    return (
                      <button
                        key={m.key}
                        onClick={() => toggleMetrica(m.key)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                            : 'bg-[#0B0F19] border-[#283548] text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {m.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 4 Macro KPIs Globales Ponderados ── */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>VOLUMEN & GRANULARIDAD</span>
            <AppleEmoji emoji="🧊" size={16} />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white">
            {Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL')}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {rowsProcesadas.length} grupos ({dimMeta.label}{subDimMeta ? ` × ${subDimMeta.label}` : ''}) · {Number(globalTotals.filas_origen || 0).toLocaleString('es-CL')} celdas base
          </p>
        </div>

        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>CALIDAD QA & COMPROMISO</span>
            <AppleEmoji emoji="🎯" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-purple-300">
              {fmtCell(globalTotals.cal_nota_final, METRIC_MAP.cal_nota_final)} <span className="text-xs font-bold">pts</span>
            </span>
            <span className="text-sm font-bold text-emerald-400">
              COPA {fmtCell(globalTotals.cal_copa, METRIC_MAP.cal_copa)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Promedio exacto ponderado por gestiones</p>
        </div>

        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>RIESGO & MOTIVOS NO PAGO</span>
            <AppleEmoji emoji="🚨" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-rose-400">
              {fmtCell(globalTotals.tiene_riesgo_pct, METRIC_MAP.tiene_riesgo_pct)}
            </span>
            <span className="text-sm font-bold text-amber-300">
              Motivos {fmtCell(globalTotals.tiene_motivo, METRIC_MAP.tiene_motivo)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {Number(globalTotals.tiene_riesgo || 0).toLocaleString('es-CL')} gestiones con alerta regulatoria/riesgo
          </p>
        </div>

        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>CONTENCIÓN & RITMO PPM</span>
            <AppleEmoji emoji="⏱️" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-cyan-300">
              {globalTotals.ppm > 0 ? `${Number(globalTotals.ppm).toFixed(0)} PPM` : '—'}
            </span>
            <span className="text-sm font-bold text-emerald-300">
              Cont. {fmtCell(globalTotals.tasa_contencion, METRIC_MAP.tasa_contencion)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {Number(globalTotals.casos_contenidos || 0)}/{Number(globalTotals.casos_tension || 0)} casos en tensión contenidos
          </p>
        </div>
      </div>

      {/* ── TAB 1: TABLA OLAP DINÁMICA ── */}
      {activeTab === 'tabla' && (
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] shadow-xl overflow-hidden">
          {/* Toolbar de búsqueda y filtro */}
          <div className="p-4 border-b border-[#283548] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111827]/70">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={`Buscar ${dimMeta.label.toLowerCase()}${subDimMeta ? ` o ${subDimMeta.label.toLowerCase()}` : ''}...`}
                className="w-full px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 font-semibold">Volumen mín:</span>
              {[0, 10, 50].map((v) => (
                <button
                  key={v}
                  onClick={() => setMinGestiones(v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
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

          <div className="overflow-x-auto overflow-y-auto max-h-[620px] relative">
            <table className="w-full text-left border-separate border-spacing-0 text-xs">
              <thead className="sticky top-0 z-30 bg-[#0B0F19]">
                <tr>
                  <th
                    onClick={() => toggleSort('label')}
                    className="px-4 py-3.5 font-extrabold text-white uppercase tracking-wider text-[11px] border-b border-[#283548] sticky left-0 z-40 bg-[#0B0F19] border-r border-[#283548] cursor-pointer hover:text-indigo-300 min-w-[180px]"
                  >
                    {dimMeta.label} {sortCol.key === 'label' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  {subDimMeta && (
                    <th
                      onClick={() => toggleSort('sublabel')}
                      className="px-4 py-3.5 font-extrabold text-indigo-300 uppercase tracking-wider text-[11px] border-b border-[#283548] border-r border-[#283548] cursor-pointer min-w-[130px]"
                    >
                      {subDimMeta.label} {sortCol.key === 'sublabel' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                  )}
                  <th
                    onClick={() => toggleSort('total_gestiones')}
                    className="px-4 py-3.5 font-extrabold text-emerald-400 uppercase tracking-wider text-[11px] border-b border-[#283548] text-right cursor-pointer whitespace-nowrap"
                  >
                    Σ Gestiones {sortCol.key === 'total_gestiones' ? (sortCol.dir === 'asc' ? '↑' : '↓') : ''}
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

                {/* Fila Total / Promedio Global Ponderado fija bajo el header */}
                {globalTotals && (
                  <tr className="bg-[#182238] border-b-2 border-indigo-500/40 font-extrabold">
                    <td className="px-4 py-2.5 text-indigo-300 sticky left-0 z-40 bg-[#182238] border-r border-[#283548] border-b border-indigo-500/40">
                      TOTAL / PROM. PONDERADO
                    </td>
                    {subDimMeta && (
                      <td className="px-4 py-2.5 text-slate-400 border-r border-[#283548] border-b border-indigo-500/40">
                        Consolidado
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-300 border-b border-indigo-500/40">
                      {Number(globalTotals.total_gestiones || 0).toLocaleString('es-CL')}
                    </td>
                    {activeMetas.map((m) => (
                      <td key={m.key} className="px-3.5 py-2.5 text-right font-mono text-white border-b border-indigo-500/40">
                        {fmtCell(globalTotals[m.key], m)}
                      </td>
                    ))}
                  </tr>
                )}
              </thead>

              <tbody className="divide-y divide-[#283548]/50">
                {rowsProcesadas.map((fila, i) => (
                  <tr key={`${fila.label}_${fila.sublabel || ''}_${i}`} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-2.5 font-bold text-slate-200 sticky left-0 z-10 bg-[#111827] border-r border-[#283548] whitespace-normal leading-tight min-w-[180px] max-w-[260px]">
                      {fila.label}
                    </td>
                    {subDimMeta && (
                      <td className="px-4 py-2.5 text-slate-300 font-semibold border-r border-[#283548]/60 whitespace-normal leading-tight">
                        {fila.sublabel}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-400/90 border-r border-[#283548]/40">
                      {fila.total_gestiones.toLocaleString('es-CL')}
                    </td>
                    {activeMetas.map((m) => (
                      <td
                        key={m.key}
                        className="px-3.5 py-2.5 text-right font-mono font-bold whitespace-nowrap"
                        style={getHeatmapStyle(fila[m.key], m)}
                      >
                        {fmtCell(fila[m.key], m)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 2: GRÁFICA COMPARATIVA TOP 15 ── */}
      {activeTab === 'chart' && (
        <div ref={chartRef} className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Comparativa Top 15 — {activeChartMeta.label} ({activeChartMeta.unit})
              </h3>
              <p className="text-xs text-slate-400">
                Línea punteada indica la media global ponderada ({fmtCell(globalTotals[activeChartMeta.key], activeChartMeta)}).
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
                  tick={{ fill: '#e2e8f0', fontSize: 11, fontWeight: 600 }}
                  stroke="#334155"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#f8fafc' }}
                  formatter={(v) => [fmtCell(v, activeChartMeta), activeChartMeta.label]}
                />
                {globalTotals[activeChartMeta.key] !== null && globalTotals[activeChartMeta.key] !== undefined && (
                  <ReferenceLine x={Number(globalTotals[activeChartMeta.key])} stroke="#fbbf24" strokeDasharray="4 4" strokeWidth={2} />
                )}
                <Bar dataKey="val" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {chartRows.map((entry, idx) => {
                    const g = Number(globalTotals[activeChartMeta.key] ?? 0);
                    let fill = '#6366f1';
                    if (activeChartMeta.polarity === 'higher_better') fill = entry.val >= g ? '#10b981' : '#f43f5e';
                    else if (activeChartMeta.polarity === 'lower_better') fill = entry.val <= g ? '#10b981' : '#f43f5e';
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
