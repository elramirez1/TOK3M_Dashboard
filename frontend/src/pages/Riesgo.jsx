import React, { useState, useMemo, useCallback } from 'react';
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
  ReferenceLine
} from 'recharts';

// 5 DIMENSIONES DE RIESGO: IDENTIDAD CROMÁTICA, CATEGORIZACIÓN Y SEVERIDAD REGULATORIA
const RISK_META = {
  INSULTO: {
    name: 'Agresión / Insulto Verbal',
    categoria: 'Convivencia & Conducta',
    catId: 'conducta',
    severidad: 'CRÍTICA',
    severidadColor: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
    icon: '🤬',
    color: '#ef4444', // Red 500
    desc: 'Detección de improperios, groserías, hostilidad manifiesta o faltas graves al respeto entre deudor y gestor.'
  },
  RECLAMO: {
    name: 'Reclamo Formal (SERNAC / CMF)',
    categoria: 'Legal & Regulatorio',
    catId: 'legal',
    severidad: 'ALTA',
    severidadColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    icon: '⚖️',
    color: '#f97316', // Orange 500
    desc: 'Manifestación expresa de ingresar reclamos formales ante SERNAC, CMF, abogados o demandas por acoso.'
  },
  INCUMPLIMIENTO: {
    name: 'Vulneración Ley de Cobranza',
    categoria: 'Legal & Regulatorio',
    catId: 'legal',
    severidad: 'CRÍTICA',
    severidadColor: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
    icon: '🚫',
    color: '#f43f5e', // Rose Neon
    desc: 'Infracción a leyes 19.496 / 21.320: omisión de aviso de grabación, presiones indebidas o amenazas improcedentes.'
  },
  EQUIVOCADO: {
    name: 'Número Equivocado / Riesgo Datos',
    categoria: 'Seguridad de Datos',
    catId: 'datos',
    severidad: 'MEDIA',
    severidadColor: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    icon: '📞',
    color: '#eab308', // Warm Gold
    desc: 'El contacto declara no conocer al titular. Riesgo inminente de vulnerar secreto bancario si se divulga deuda.'
  },
  'YA PAGO': {
    name: 'Abono Previo / Cobro No Debido',
    categoria: 'Operacional & Conciliación',
    catId: 'operacional',
    severidad: 'MODERADA',
    severidadColor: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
    icon: '💳',
    color: '#a855f7', // Purple Neon
    desc: 'El deudor afirma haber pagado antes del llamado. Genera severa fricción comercial y riesgo de reclamo infundado.'
  }
};

const CATEGORIAS_CONFIG = [
  { id: 'todas', label: 'Todas las Alertas (5)', color: 'text-white border-white/20' },
  { id: 'legal', label: '⚖️ Legal & Regulatorio', color: 'text-orange-400 border-orange-500/30 bg-orange-500/10' },
  { id: 'conducta', label: '🤬 Convivencia & Conducta', color: 'text-rose-400 border-rose-500/30 bg-rose-500/10' },
  { id: 'datos', label: '📞 Seguridad de Datos', color: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10' },
  { id: 'operacional', label: '💳 Operacional', color: 'text-purple-400 border-purple-500/30 bg-purple-500/10' }
];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = RISK_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-red-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm">{meta.icon || '🚨'}</span>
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

const SparklineTooltip = ({ active, payload, itemColor, itemName }) => {
  if (active && payload && payload.length) {
    const fecha = payload[0].payload?.fecha;
    const val = payload[0].value;
    const formatFecha = (f) => {
      if (!f) return '';
      const s = String(f);
      if (s.length === 8) {
        return `${s.slice(6, 8)}/${s.slice(4, 6)}`;
      }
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

const Riesgo = ({ data, evolucion = [], datosCubo = [], fechaInicio, fechaFin }) => {
  const [tab, setTab] = useState('matriz'); // 'matriz' | 'ranking' | 'carteras' | 'evolucion'
  const [catFiltro, setCatFiltro] = useState('todas');
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroSeveridad, setFiltroSeveridad] = useState('todos'); // 'todos' | 'critico' | 'moderado' | 'seguro'
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);

  // EXTRACCIÓN Y CÁLCULOS MACRO
  const variablesRiesgo = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    return data.filter(d => d.item !== 'FINAL' && RISK_META[d.item]);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalRiesgoGlobal = datoFinal ? Number(Number(datoFinal.promedio).toFixed(2)) : 0;

  // CÁLCULO DE MACRO KPIS
  const kpisCalculados = useMemo(() => {
    const mapa = {};
    variablesRiesgo.forEach(v => {
      mapa[v.item] = Number(v.promedio) || 0;
    });

    const riesgoLegal = Number(((mapa['RECLAMO'] || 0) + (mapa['INCUMPLIMIENTO'] || 0)).toFixed(2));
    const riesgoConducta = Number((mapa['INSULTO'] || 0).toFixed(2));
    const riesgoDatos = Number((mapa['EQUIVOCADO'] || 0).toFixed(2));

    // Variable con mayor tasa de incidencia
    const ordenado = [...variablesRiesgo].sort((a, b) => b.promedio - a.promedio);
    const mayorAlerta = ordenado[0] || null;

    return {
      riesgoLegal,
      riesgoConducta,
      riesgoDatos,
      mayorAlerta
    };
  }, [variablesRiesgo]);

  // VARIABLES FILTRADAS POR CHIP
  const variablesFiltradas = useMemo(() => {
    if (catFiltro === 'todas') return variablesRiesgo;
    return variablesRiesgo.filter(v => RISK_META[v.item]?.catId === catFiltro);
  }, [variablesRiesgo, catFiltro]);

  // RANKING DE EJECUTIVOS DERIVADO DE DATOS CUBO (RESILIENTE Y SIN LATENCIA)
  const rankingEjecutivos = useMemo(() => {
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
          risk_ya_pago: 0,
          registros_count: 0
        });
      }
      const item = mapa.get(nombre);
      const gestiones = Number(row.total_gestiones || 0);
      item.total_gestiones += gestiones;
      item.tiene_riesgo += Number(row.tiene_riesgo || 0);
      item.risk_insulto += Number(row.risk_insulto || 0);
      item.risk_reclamo += Number(row.risk_reclamo || 0);
      item.risk_incumplimiento += Number(row.risk_incumplimiento || 0);
      item.risk_equivocado += Number(row.risk_equivocado || 0);
      item.risk_ya_pago += Number(row.risk_ya_pago || 0);
      item.registros_count += 1;
    });

    return Array.from(mapa.values()).map(e => {
      const cnt = Math.max(1, e.registros_count);
      const gest = Math.max(1, e.total_gestiones);
      const tasaRiesgo = Number(((e.tiene_riesgo / gest) * 100).toFixed(2));
      return {
        nombre_ejecutivo: e.nombre_ejecutivo,
        total_gestiones: e.total_gestiones,
        tiene_riesgo: e.tiene_riesgo,
        tasa_riesgo: tasaRiesgo,
        insulto: Number((e.risk_insulto / cnt).toFixed(2)),
        reclamo: Number((e.risk_reclamo / cnt).toFixed(2)),
        incumplimiento: Number((e.risk_incumplimiento / cnt).toFixed(2)),
        equivocado: Number((e.risk_equivocado / cnt).toFixed(2)),
        ya_pago: Number((e.risk_ya_pago / cnt).toFixed(2))
      };
    }).sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
  }, [datosCubo]);

  // RANKING FILTRADO POR BÚSQUEDA Y NIVEL
  const rankingFiltrado = useMemo(() => {
    let result = [...rankingEjecutivos];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => r.nombre_ejecutivo.toLowerCase().includes(q));
    }
    if (filtroSeveridad === 'critico') {
      result = result.filter(r => r.tasa_riesgo >= 5.0);
    } else if (filtroSeveridad === 'moderado') {
      result = result.filter(r => r.tasa_riesgo >= 2.0 && r.tasa_riesgo < 5.0);
    } else if (filtroSeveridad === 'seguro') {
      result = result.filter(r => r.tasa_riesgo < 2.0);
    }
    return result;
  }, [rankingEjecutivos, searchEjecutivo, filtroSeveridad]);

  // EXPOSICIÓN POR CARTERA / MANDANTE
  const carterasRiesgo = useMemo(() => {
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
          registros_count: 0
        });
      }
      const item = mapa.get(empresa);
      item.total_gestiones += Number(row.total_gestiones || 0);
      item.tiene_riesgo += Number(row.tiene_riesgo || 0);
      item.risk_insulto += Number(row.risk_insulto || 0);
      item.risk_reclamo += Number(row.risk_reclamo || 0);
      item.risk_incumplimiento += Number(row.risk_incumplimiento || 0);
      item.registros_count += 1;
    });

    return Array.from(mapa.values()).map(c => {
      const cnt = Math.max(1, c.registros_count);
      const gest = Math.max(1, c.total_gestiones);
      const tasaRiesgo = Number(((c.tiene_riesgo / gest) * 100).toFixed(2));
      return {
        empresa: c.empresa,
        total_gestiones: c.total_gestiones,
        tiene_riesgo: c.tiene_riesgo,
        tasa_riesgo: tasaRiesgo,
        insulto: Number((c.risk_insulto / cnt).toFixed(2)),
        reclamo: Number((c.risk_reclamo / cnt).toFixed(2)),
        incumplimiento: Number((c.risk_incumplimiento / cnt).toFixed(2))
      };
    }).sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
  }, [datosCubo]);

  // EXPORTAR A CSV
  const exportarCSV = useCallback(() => {
    if (!rankingEjecutivos.length) return;
    const headers = ["Ranking Riesgo", "Ejecutivo", "Gestiones Totales", "Llamadas con Riesgo", "Tasa Riesgo Global", "Insulto %", "Reclamo %", "Incumplimiento %", "Equivocado %", "Ya Pago %"];
    const rows = rankingEjecutivos.map((e, idx) => [
      idx + 1,
      `"${e.nombre_ejecutivo}"`,
      e.total_gestiones,
      e.tiene_riesgo,
      `${e.tasa_riesgo}%`,
      `${e.insulto}%`,
      `${e.reclamo}%`,
      `${e.incumplimiento}%`,
      `${e.equivocado}%`,
      `${e.ya_pago}%`
    ].join(','));

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `TOKEM_Auditoria_Riesgo_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingEjecutivos]);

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
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border-2 border-dashed border-red-900/30 rounded-[2.5rem] bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-3xl mb-4 text-red-400">
          🛡️
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">Sin alertas de riesgo detectadas</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">La operación evaluada se encuentra dentro de los parámetros de seguridad y apego normativo.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">
      
      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#111827]/90 border border-gray-800/80 p-5 md:p-6 rounded-[2rem] shadow-2xl backdrop-blur-xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-500/20 to-orange-500/20 border border-red-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(239,68,68,0.2)]">
            🚨
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-red-400">Compliance & Regulatory Risk</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-red-500/10 text-red-400 border border-red-500/30">
                5 EJES CRÍTICOS
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Matriz de Riesgo & Cumplimiento Normativo
            </h2>
          </div>
        </div>

        {/* NAVEGACIÓN ENTRE SUB-TABS */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-gray-800 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('matriz')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'matriz'
                  ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg shadow-red-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              📋 Incidencias
            </button>
            <button
              onClick={() => setTab('ranking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'ranking'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-lg shadow-orange-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              ⚠️ Ranking Ejecutivos
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              🏢 Carteras
            </button>
            <button
              onClick={() => setTab('evolucion')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'evolucion'
                  ? 'bg-gradient-to-r from-yellow-600 to-amber-600 text-white shadow-lg shadow-yellow-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              📈 Tendencia
            </button>
          </div>

          <button
            onClick={exportarCSV}
            title="Descargar reporte de riesgo en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-gray-700/80 hover:border-red-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            📥 Exportar CSV
          </button>
        </div>
      </div>

      {/* 4 MACRO KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: TASA DE RIESGO GLOBAL */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-red-500/40 transition-all">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-red-500/5 rounded-full blur-2xl group-hover:bg-red-500/10 transition-all pointer-events-none" />
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Índice Exposición Global</span>
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
              totalRiesgoGlobal < 3.0 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
              totalRiesgoGlobal < 6.0 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
              'bg-rose-500/20 text-rose-400 border border-rose-500/30'
            }`}>
              {totalRiesgoGlobal < 3.0 ? 'Bajo Control' : totalRiesgoGlobal < 6.0 ? 'Precaución' : 'Alerta Crítica'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{totalRiesgoGlobal}%</span>
            <span className="text-xs text-gray-400 font-bold">Tolerancia &le;5%</span>
          </div>
          <div className="w-full bg-gray-800/80 h-2 rounded-full overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-1000 ${
                totalRiesgoGlobal < 3.0 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
                totalRiesgoGlobal < 6.0 ? 'bg-gradient-to-r from-amber-500 to-orange-400' :
                'bg-gradient-to-r from-rose-500 to-red-600'
              }`}
              style={{ width: `${Math.min(totalRiesgoGlobal * 10, 100)}%` }}
            />
          </div>
        </div>

        {/* KPI 2: EXPOSICIÓN LEGAL & REGULATORIA */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-orange-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-orange-400">Riesgo Legal / SERNAC</span>
            <span className="text-xs">⚖️</span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{kpisCalculados.riesgoLegal}%</span>
            <span className="text-[10px] text-gray-400 font-medium">Reclamo + Incumplimiento</span>
          </div>
          <div className="text-[11px] text-gray-400 truncate">
            Exposición regulatoria y demandas por acoso
          </div>
        </div>

        {/* KPI 3: FRICCIÓN VERBAL & AGRESIVIDAD */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-rose-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Fricción Verbal</span>
            <span className="text-xs">🤬</span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{kpisCalculados.riesgoConducta}%</span>
            <span className="text-[10px] text-gray-400 font-medium">Insultos detectados</span>
          </div>
          <div className="text-[11px] text-gray-400 truncate">
            Tensión comunicacional y agresividad
          </div>
        </div>

        {/* KPI 4: MAYOR ALERTA DETECTADA */}
        <div className="bg-[#111827] border border-rose-500/30 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-rose-500/60 transition-all bg-gradient-to-br from-[#111827] to-rose-950/20">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Mayor Foco de Alerta</span>
            <span className="text-xs animate-pulse">⚠️</span>
          </div>
          {kpisCalculados.mayorAlerta ? (
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-black text-rose-300 font-mono">{kpisCalculados.mayorAlerta.promedio}%</span>
                <span className="text-xs text-white font-bold truncate">{RISK_META[kpisCalculados.mayorAlerta.item]?.name || kpisCalculados.mayorAlerta.item}</span>
              </div>
              <p className="text-[10px] text-gray-400 truncate">
                {RISK_META[kpisCalculados.mayorAlerta.item]?.categoria || 'Atención prioritaria'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-500">Sin alertas detectadas</p>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: MATRIZ DE INCIDENCIAS & VARIABLES */}
      {/* ========================================================================= */}
      {tab === 'matriz' && (
        <div className="space-y-6">
          {/* CHIPS DE FILTRO POR CATEGORÍA */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mr-2">Filtrar Categoría:</span>
            {CATEGORIAS_CONFIG.map(f => (
              <button
                key={f.id}
                onClick={() => setCatFiltro(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${
                  catFiltro === f.id
                    ? `${f.color} bg-white/10 shadow-lg`
                    : 'text-gray-400 border-gray-800 bg-[#111827] hover:border-gray-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* GRÁFICO PRINCIPAL DE INCIDENCIAS CON CADA VARIABLE EN SU COLOR PROPIO */}
          <div className="bg-[#111827] p-5 md:p-8 rounded-[2rem] border border-gray-800/80 shadow-2xl relative">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-2">
              <div>
                <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
                  Matriz Comparativa de Incidencias Críticas
                </h3>
                <p className="text-xs text-gray-400 font-medium">Porcentaje de llamadas afectadas según cada tipología de riesgo normativo</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-rose-400 font-bold"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Insulto</span>
                <span className="flex items-center gap-1.5 text-orange-400 font-bold"><span className="w-2 h-2 rounded-full bg-orange-500"></span> Reclamo</span>
                <span className="flex items-center gap-1.5 text-pink-400 font-bold"><span className="w-2 h-2 rounded-full bg-pink-500"></span> Incumplimiento</span>
                <span className="flex items-center gap-1.5 text-yellow-400 font-bold"><span className="w-2 h-2 rounded-full bg-yellow-500"></span> Equivocado</span>
                <span className="flex items-center gap-1.5 text-purple-400 font-bold"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Ya Pagó</span>
              </div>
            </div>

            <div className="h-[300px] md:h-[380px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={variablesFiltradas} margin={{ bottom: 40, left: -20, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="item" 
                    stroke="#9CA3AF" 
                    interval={0} 
                    angle={-30} 
                    textAnchor="end" 
                    fontSize={11} 
                    fontWeight="800"
                    height={60}
                    tickFormatter={val => RISK_META[val]?.name ? RISK_META[val].name.slice(0, 18) : val}
                  />
                  <YAxis stroke="#4B5563" tickFormatter={(v) => `${v}%`} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: '#1F2937', opacity: 0.3 }} />
                  <ReferenceLine y={5.0} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Alerta 5%', fill: '#ef4444', fontSize: 10, position: 'right' }} />
                  <Bar dataKey="promedio" radius={[6, 6, 0, 0]} barSize={40}>
                    {variablesFiltradas.map((entry) => {
                      const meta = RISK_META[entry.item] || {};
                      return <Cell key={entry.item} fill={meta.color || '#ef4444'} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* GRID DE LAS 5 VARIABLES DE RIESGO CON MINI SPARKLINE DIARIO */}
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <span>🛡️</span> Desglose Individual & Curva Temporal Diaria
              </h4>
              <span className="text-[11px] text-gray-500 font-medium">
                Inspecciona cada curva para auditar picos de tensión en jornadas específicas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = RISK_META[variable.item] || { name: variable.item, categoria: 'Riesgo', icon: '🚨', color: '#ef4444', severidad: 'ALTA', severidadColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30' };
                const score = Number(variable.promedio);
                const isHighRisk = score >= 5.0;
                const isModerate = score >= 2.0 && score < 5.0;

                return (
                  <div
                    key={variable.item}
                    className="bg-[#111827] p-5 rounded-2xl border border-gray-800 shadow-xl transition-all duration-300 group flex flex-col justify-between hover:border-gray-600/60"
                    style={{
                      borderTopColor: meta.color,
                      borderTopWidth: '3px'
                    }}
                  >
                    <div>
                      {/* HEADER: CATEGORÍA Y SEVERIDAD */}
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 truncate max-w-[110px]" title={meta.categoria}>
                          {meta.categoria}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase border ${meta.severidadColor}`}>
                          {meta.severidad}
                        </span>
                      </div>

                      {/* ICONO Y TÍTULO */}
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xl">{meta.icon}</span>
                        <h5 className="text-xs font-black text-white tracking-tight truncate" title={meta.name}>
                          {meta.name}
                        </h5>
                      </div>

                      {/* DESCRIPCIÓN */}
                      <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed mb-3 min-h-[30px]">
                        {meta.desc}
                      </p>

                      {/* TASA DE INCIDENCIA Y BARRA */}
                      <div className="mb-2">
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="text-[10px] font-bold text-gray-500 uppercase">Tasa Incidencia</span>
                          <span className="text-xl font-black font-mono" style={{ color: meta.color }}>
                            {score.toFixed(2)}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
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

                    {/* MINI GRÁFICO DIARIO (SPARKLINE AREACHART) */}
                    <div className="mt-3 pt-3 border-t border-gray-800/80">
                      <div className="flex justify-between items-center mb-1 px-0.5">
                        <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                          <span>📈</span> Curva Diaria
                        </span>
                        <span className="text-[9px] font-mono text-gray-500 font-bold">
                          {evolucion.length} días
                        </span>
                      </div>

                      <div className="h-[75px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={evolucion} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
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
                              strokeWidth={2.5}
                              dot={false}
                              animationDuration={800}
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

          {/* BANNER FOOTER: TENDENCIA GLOBAL DE EXPOSICIÓN (CONSOLIDADO HISTÓRICO) */}
          <div className="bg-[#111827] p-6 md:p-8 rounded-[2rem] border-2 border-red-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
                  Tendencia de Exposición Global al Riesgo
                </h4>
                <p className="text-xs text-gray-400 font-medium">Evolución diaria de llamadas con al menos una alerta crítica frente al umbral máximo de tolerancia (5%)</p>
              </div>
              <div className="text-3xl md:text-4xl font-black text-white bg-red-500/10 px-4 py-2 rounded-xl border border-red-500/30 font-mono">
                {totalRiesgoGlobal}%
              </div>
            </div>

            <div className="h-[140px] md:h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucion}>
                  <defs>
                    <linearGradient id="gradRiskGlobal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="fecha" 
                    stroke="#9CA3AF" 
                    fontSize={10} 
                    tickFormatter={val => String(val).slice(-4)} 
                  />
                  <YAxis stroke="#4B5563" tickFormatter={v => `${v}%`} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={5.0} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Tolerancia Máxima 5%', fill: '#ef4444', fontSize: 10, position: 'right' }} />
                  <Area 
                    type="monotone" 
                    dataKey="FINAL" 
                    stroke="#ef4444" 
                    fill="url(#gradRiskGlobal)" 
                    strokeWidth={3.5} 
                    dot={{ r: 3, fill: '#ef4444', strokeWidth: 2, stroke: '#111827' }} 
                    animationDuration={1500}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING DE RIESGO POR EJECUTIVO (AUDITORÍA DE CONDUCTA) */}
      {/* ========================================================================= */}
      {tab === 'ranking' && (
        <div className="space-y-6">
          {/* BARRA DE HERRAMIENTAS Y BÚSQUEDA */}
          <div className="bg-[#111827] p-4 md:p-5 rounded-2xl border border-gray-800 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-sm">🔍</span>
              <input
                type="text"
                placeholder="Buscar ejecutivo por nombre..."
                value={searchEjecutivo}
                onChange={e => setSearchEjecutivo(e.target.value)}
                className="w-full bg-[#0B0F19] text-white pl-10 pr-4 py-2.5 rounded-xl border border-gray-700 text-xs font-bold focus:border-red-500 focus:outline-none transition-all placeholder-gray-500"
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

            {/* FILTROS RÁPIDOS POR SEVERIDAD */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setFiltroSeveridad('todos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroSeveridad === 'todos'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0B0F19] text-gray-400 border-gray-800 hover:text-white'
                }`}
              >
                Todos ({rankingEjecutivos.length})
              </button>
              <button
                onClick={() => setFiltroSeveridad('critico')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroSeveridad === 'critico'
                    ? 'bg-rose-500 text-white border-rose-400'
                    : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                }`}
              >
                Críticos (&ge;5%)
              </button>
              <button
                onClick={() => setFiltroSeveridad('moderado')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroSeveridad === 'moderado'
                    ? 'bg-amber-500 text-white border-amber-400'
                    : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                }`}
              >
                Moderados (2-5%)
              </button>
              <button
                onClick={() => setFiltroSeveridad('seguro')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroSeveridad === 'seguro'
                    ? 'bg-emerald-500 text-white border-emerald-400'
                    : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                }`}
              >
                Bajo Control (&lt;2%)
              </button>
            </div>
          </div>

          {/* TABLA PRINCIPAL DE AUDITORÍA DE RIESGO */}
          <div className="bg-[#111827] rounded-[2rem] border border-gray-800 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-800 bg-[#0B0F19]/80 text-[10px] font-black uppercase tracking-widest text-gray-400">
                    <th className="py-4 px-4 text-center w-16">Alerta</th>
                    <th className="py-4 px-4">Ejecutivo</th>
                    <th className="py-4 px-3 text-right">Gestiones</th>
                    <th className="py-4 px-3 text-right">Con Riesgo</th>
                    <th className="py-4 px-3 text-right">Insultos</th>
                    <th className="py-4 px-3 text-right">Reclamos</th>
                    <th className="py-4 px-3 text-right">Incump. Ley</th>
                    <th className="py-4 px-4 text-center w-36">Tasa Exposición</th>
                    <th className="py-4 px-4 text-center w-28">Mitigación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60 font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="py-12 text-center text-gray-500">
                        No se detectaron ejecutivos con el filtro de severidad aplicado.
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const isHigh = exec.tasa_riesgo >= 5.0;
                      const isMod = exec.tasa_riesgo >= 2.0 && exec.tasa_riesgo < 5.0;

                      return (
                        <tr 
                          key={exec.nombre_ejecutivo}
                          className="hover:bg-gray-800/30 transition-colors group"
                        >
                          {/* INDICADOR VISUAL DE SEMÁFORO */}
                          <td className="py-3.5 px-4 text-center font-black">
                            {isHigh ? (
                              <span className="text-xl animate-pulse" title="Riesgo Crítico">🔴</span>
                            ) : isMod ? (
                              <span className="text-xl" title="Riesgo Moderado">🟡</span>
                            ) : (
                              <span className="text-xl" title="Bajo Control">🟢</span>
                            )}
                          </td>

                          {/* NOMBRE EJECUTIVO */}
                          <td className="py-3.5 px-4 font-bold text-white group-hover:text-red-400 transition-colors">
                            {exec.nombre_ejecutivo}
                          </td>

                          {/* GESTIONES EVALUADAS */}
                          <td className="py-3.5 px-3 text-right font-mono text-gray-300">
                            {Number(exec.total_gestiones || 0).toLocaleString()}
                          </td>

                          {/* GESTIONES CON RIESGO */}
                          <td className="py-3.5 px-3 text-right font-mono text-red-400 font-bold">
                            {Number(exec.tiene_riesgo || 0).toLocaleString()}
                          </td>

                          {/* INSULTOS */}
                          <td className="py-3.5 px-3 text-right font-mono text-rose-400">
                            {exec.insulto}%
                          </td>

                          {/* RECLAMOS */}
                          <td className="py-3.5 px-3 text-right font-mono text-orange-400">
                            {exec.reclamo}%
                          </td>

                          {/* INCUMPLIMIENTO LEY */}
                          <td className="py-3.5 px-3 text-right font-mono text-pink-400">
                            {exec.incumplimiento}%
                          </td>

                          {/* TASA EXPOSICIÓN CON PILL COLOR */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono ${
                                isHigh ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                                isMod ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                                'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              }`}>
                                {exec.tasa_riesgo}%
                              </span>
                            </div>
                          </td>

                          {/* BOTÓN FICHA MITIGACIÓN */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => setSelectedExecutive(exec)}
                              className="px-3 py-1.5 rounded-xl bg-[#0B0F19] text-red-400 hover:text-white hover:bg-red-600 border border-red-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer"
                            >
                              🚨 Ficha 360°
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
      {/* SUB-TAB 3: EXPOSICIÓN POR CARTERA / MANDANTE */}
      {/* ========================================================================= */}
      {tab === 'carteras' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Exposición Normativa por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Riesgo regulatorio y quejas de clientes según empresa contratante</p>
            </div>
            <span className="text-xs font-black text-red-400 bg-red-500/10 border border-red-500/30 px-3 py-1 rounded-xl">
              {carterasRiesgo.length} Carteras Evaluadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasRiesgo.map((cartera) => {
              const score = cartera.tasa_riesgo;
              const gestiones = cartera.total_gestiones;
              const isHigh = score >= 5.0;
              const isMod = score >= 2.0 && score < 5.0;

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#111827] p-6 rounded-2xl border border-gray-800 shadow-xl hover:border-red-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🏢</span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-red-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString()} gestiones auditadas
                          </span>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        !isHigh && !isMod ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                        isMod ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                        'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}>
                        {!isHigh && !isMod ? 'Zona Segura' : isMod ? 'Atención' : 'Riesgo Crítico'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-gray-800">
                      <span className="text-xs text-gray-400 font-bold uppercase">Tasa de Exposición</span>
                      <span className="text-2xl font-black text-white font-mono">{score}%</span>
                    </div>

                    {/* MINI BARRAS DE FACTORES CRÍTICOS */}
                    <div className="space-y-2 mb-4">
                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-rose-400">🤬 Insultos / Hostilidad</span>
                          <span className="text-white font-mono">{cartera.insulto}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-rose-500" style={{ width: `${Math.min(cartera.insulto * 10, 100)}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-orange-400">⚖️ Reclamos SERNAC / CMF</span>
                          <span className="text-white font-mono">{cartera.reclamo}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-orange-500" style={{ width: `${Math.min(cartera.reclamo * 10, 100)}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-pink-400">🚫 Incumplimiento Ley</span>
                          <span className="text-white font-mono">{cartera.incumplimiento}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-pink-500" style={{ width: `${Math.min(cartera.incumplimiento * 10, 100)}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-800 text-[10px] text-gray-500 flex justify-between">
                    <span>Llamadas con Riesgo: <b>{cartera.tiene_riesgo.toLocaleString()}</b></span>
                    <span>Tolerancia: &le;5%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: TENDENCIA & DÍAS DE TENSIÓN */}
      {/* ========================================================================= */}
      {tab === 'evolucion' && (
        <div className="space-y-6">
          <div className="bg-[#111827] p-6 md:p-8 rounded-[2rem] border border-gray-800 shadow-2xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-2">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                  Evolución Histórica de Exposición al Riesgo
                </h4>
                <p className="text-xs text-gray-400 font-medium">Trayectoria temporal diaria de alertas frente al umbral corporativo de seguridad</p>
              </div>
              <div className="text-3xl font-black text-white bg-red-500/10 px-4 py-2 rounded-xl border border-red-500/30 font-mono">
                {totalRiesgoGlobal}%
              </div>
            </div>

            <div className="h-[280px] md:h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucion || []}>
                  <defs>
                    <linearGradient id="colorRiskFinal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="fecha" 
                    stroke="#9CA3AF" 
                    fontSize={10} 
                    tickFormatter={val => String(val).slice(-4)} 
                  />
                  <YAxis stroke="#4B5563" tickFormatter={v => `${v}%`} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={5.0} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Tolerancia Máxima 5%', fill: '#ef4444', fontSize: 10, position: 'right' }} />
                  <Area
                    type="monotone"
                    dataKey="FINAL"
                    stroke="#ef4444"
                    strokeWidth={3}
                    fill="url(#colorRiskFinal)"
                    dot={{ r: 3, fill: '#ef4444', strokeWidth: 2, stroke: '#111827' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE MITIGACIÓN & COMPLIANCE */}
      {/* ========================================================================= */}
      {selectedExecutive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-[#111827] border border-red-500/40 rounded-[2rem] w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            
            {/* BOTÓN CERRAR */}
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            {/* HEADER DEL EJECUTIVO */}
            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-3xl">
                ⚠️
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
                  Ficha 360° de Mitigación & Compliance
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones Evaluadas: <b className="text-white font-mono">{selectedExecutive.total_gestiones.toLocaleString()}</b></span>
                  <span>•</span>
                  <span>Llamadas con Alerta: <b className="text-red-400 font-mono">{selectedExecutive.tiene_riesgo.toLocaleString()}</b></span>
                  <span>•</span>
                  <span>Tasa de Riesgo: <b className="text-red-400 font-mono text-sm">{selectedExecutive.tasa_riesgo}%</b></span>
                </div>
              </div>
            </div>

            {/* DESGLOSE POR TIPOLOGÍAS DE RIESGO */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-6">
              {[
                { label: 'Insultos', val: selectedExecutive.insulto, color: 'text-rose-400 border-rose-500/30', icon: '🤬' },
                { label: 'Reclamos', val: selectedExecutive.reclamo, color: 'text-orange-400 border-orange-500/30', icon: '⚖️' },
                { label: 'Incump. Ley', val: selectedExecutive.incumplimiento, color: 'text-pink-400 border-pink-500/30', icon: '🚫' },
                { label: 'Equivocado', val: selectedExecutive.equivocado, color: 'text-yellow-400 border-yellow-500/30', icon: '📞' },
                { label: 'Ya Pagó', val: selectedExecutive.ya_pago, color: 'text-purple-400 border-purple-500/30', icon: '💳' }
              ].map((f, i) => (
                <div key={i} className={`bg-[#0B0F19] p-3 rounded-xl border ${f.color} flex flex-col justify-between`}>
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-gray-400 font-bold uppercase">{f.label}</span>
                    <span>{f.icon}</span>
                  </div>
                  <span className="text-lg font-black font-mono text-white mt-1">{f.val}%</span>
                </div>
              ))}
            </div>

            {/* DICTAMEN DE COMPLIANCE PREVENTIVO */}
            <div className="bg-[#0B0F19] border border-gray-800 p-5 rounded-2xl mb-6">
              <h5 className="text-xs font-black uppercase tracking-wider text-red-400 mb-2 flex items-center gap-2">
                <span>🛡️</span> Dictamen Preventivo de Operación
              </h5>
              <div className="space-y-2 text-xs text-gray-300 leading-relaxed">
                {selectedExecutive.incumplimiento > 3.0 && (
                  <p className="flex items-start gap-2">
                    <span className="text-rose-400">⚠️</span>
                    <span><b>Riesgo Legal Alto:</b> Se detecta recurrencia en omisión del aviso de grabación legal o presiones indebidas. Requiere refuerzo inmediato de la Ley 19.496.</span>
                  </p>
                )}
                {selectedExecutive.insulto > 2.0 && (
                  <p className="flex items-start gap-2">
                    <span className="text-orange-400">⚠️</span>
                    <span><b>Tensión Comunicacional:</b> Alta concentración de hostilidad verbal. Instruir técnicas de desescalamiento y contención emocional ante deudores agresivos.</span>
                  </p>
                )}
                {selectedExecutive.reclamo > 2.0 && (
                  <p className="flex items-start gap-2">
                    <span className="text-yellow-400">⚠️</span>
                    <span><b>Advertencias SERNAC / CMF:</b> Múltiples deudores han expresado intención de denuncia. Auditar las grabaciones de este ejecutivo para validar apego ético.</span>
                  </p>
                )}
                {selectedExecutive.tasa_riesgo < 2.0 && (
                  <p className="flex items-start gap-2 text-emerald-400">
                    <span>✅</span>
                    <span><b>Gestión Ejemplar:</b> El ejecutivo mantiene una operación controlada con bajísima exposición a quejas o infracciones normativas.</span>
                  </p>
                )}
              </div>
            </div>

            {/* BOTÓN DE ACCIÓN MITIGACIÓN */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-800">
              <span className="text-[11px] text-gray-500">
                Pauta de feedback preventivo y apercibimiento formal de supervisión
              </span>
              <button
                onClick={() => copiarMitigacion(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-red-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>📋</span> Copiar Pauta de Mitigación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST DE COPIADO AL PORTAPAPELES */}
      {copyToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-red-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300">
          <span>✅</span> Pauta de mitigación copiada al portapapeles
        </div>
      )}

    </div>
  );
};

export default Riesgo;
