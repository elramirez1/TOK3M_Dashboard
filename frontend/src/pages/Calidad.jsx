import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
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

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

// 16 DIMENSIONES DE CALIDAD: CADA UNA CON SU COLOR DISTINTIVO, SEGMENTADAS EN 4 FASES DE COBRANZA
const PROTOCOL_META = {
  // FASE 1: APERTURA & VALIDACIÓN LEGAL (Azul / Celeste / Índigo)
  SALUDO: { 
    name: 'Saludo Protocolar', 
    fase: 'Fase 1: Apertura & Legal', 
    faseNum: 1, 
    icon: '👋', 
    color: '#0ea5e9', // Sky Blue
    desc: 'Saludo formal de bienvenida, identificación institucional y respeto inicial.' 
  },
  PRESENTACION: { 
    name: 'Presentación Ejecutivo', 
    fase: 'Fase 1: Apertura & Legal', 
    faseNum: 1, 
    icon: '👤', 
    color: '#06b6d4', // Cyan
    desc: 'Mención clara de nombre y apellido del ejecutivo de cobranza.' 
  },
  EMPEX: { 
    name: 'Empresa / Mandante', 
    fase: 'Fase 1: Apertura & Legal', 
    faseNum: 1, 
    icon: '🏢', 
    color: '#3b82f6', // Electric Blue
    desc: 'Identificación de la agencia externa y mención del mandante/acreedor.' 
  },
  GRABADO: { 
    name: 'Aviso Ley Grabación', 
    fase: 'Fase 1: Apertura & Legal', 
    faseNum: 1, 
    icon: '🎙️', 
    color: '#6366f1', // Indigo Neon
    desc: 'Notificación legal obligatoria de llamada grabada/monitoreada para fines de calidad.' 
  },

  // FASE 2: CONTACTO, IDENTIFICACIÓN & TRATO (Verde / Esmeralda / Menta / Lima)
  TITULAR: { 
    name: 'Validación Titular', 
    fase: 'Fase 2: Contacto & Trato', 
    faseNum: 2, 
    icon: '🎯', 
    color: '#10b981', // Emerald
    desc: 'Confirmación inequívoca de estar hablando directamente con el deudor titular.' 
  },
  FAMILIAR: { 
    name: 'Manejo Tercero / Familiar', 
    fase: 'Fase 2: Contacto & Trato', 
    faseNum: 2, 
    icon: '👥', 
    color: '#14b8a6', // Teal
    desc: 'Protocolo de resguardo de información crediticia ante terceros o familiares.' 
  },
  CORDIALIDAD: { 
    name: 'Trato Respetuoso', 
    fase: 'Fase 2: Contacto & Trato', 
    faseNum: 2, 
    icon: '✨', 
    color: '#22c55e', // Vibrant Green
    desc: 'Tono modulado, empático, firme pero libre de hostilidad verbal.' 
  },
  RECADO: { 
    name: 'Dejar Recado Formal', 
    fase: 'Fase 2: Contacto & Trato', 
    faseNum: 2, 
    icon: '📝', 
    color: '#84cc16', // Lime
    desc: 'Mensaje formal de contacto sin vulnerar secreto financiero ante terceros.' 
  },
  ENCARGO: { 
    name: 'Compromiso de Encargo', 
    fase: 'Fase 2: Contacto & Trato', 
    faseNum: 2, 
    icon: '🤝', 
    color: '#059669', // Deep Mint
    desc: 'Acuerdo con el tercero para transmitir la urgencia del llamado al titular.' 
  },

  // FASE 3: NEGOCIACIÓN & CAUSALIDAD (Ámbar / Naranja / Dorado / Carmín)
  INFORMACION: { 
    name: 'Información Deuda', 
    fase: 'Fase 3: Negociación & Causal', 
    faseNum: 3, 
    icon: '📊', 
    color: '#f59e0b', // Amber
    desc: 'Explicación detallada de montos adeudados, días de mora e intereses vigentes.' 
  },
  MOTIVO: { 
    name: 'Indagación Motivo No Pago', 
    fase: 'Fase 3: Negociación & Causal', 
    faseNum: 3, 
    icon: '🔎', 
    color: '#f97316', // Orange
    desc: 'Pregunta activa sobre las circunstancias que originaron el retraso.' 
  },
  OFERTA: { 
    name: 'Propuesta / Alternativa', 
    fase: 'Fase 3: Negociación & Causal', 
    faseNum: 3, 
    icon: '💡', 
    color: '#eab308', // Warm Gold
    desc: 'Planteamiento de alternativas de refinanciamiento, convenios o facilidades.' 
  },
  CANALES: { 
    name: 'Canales de Pago', 
    fase: 'Fase 3: Negociación & Causal', 
    faseNum: 3, 
    icon: '💳', 
    color: '#f43f5e', // Rose Coral
    desc: 'Instrucción precisa sobre portales web, transferencias bancarias o sucursales.' 
  },

  // FASE 4: CIERRE FORMAL & ACUERDOS (Violeta / Púrpura / Rosa / Fucsia)
  COPA: { 
    name: 'Compromiso de Pago (COPA)', 
    fase: 'Fase 4: Cierre & Acuerdos', 
    faseNum: 4, 
    icon: '✍️', 
    color: '#8b5cf6', // Violet
    desc: 'Fijación de monto específico acordado y fecha perentoria para el abono.' 
  },
  DUDAS: { 
    name: 'Aclaración de Dudas', 
    fase: 'Fase 4: Cierre & Acuerdos', 
    faseNum: 4, 
    icon: '❓', 
    color: '#ec4899', // Pink
    desc: 'Consulta expresa al cliente sobre dudas antes de culminar la llamada.' 
  },
  CIERRE: { 
    name: 'Despedida Protocolar', 
    fase: 'Fase 4: Cierre & Acuerdos', 
    faseNum: 4, 
    icon: '🏁', 
    color: '#d946ef', // Fuchsia Neon
    desc: 'Cierre formal, recordatorio del compromiso pactado y despedida cortés.' 
  }
};

const FASES_CONFIG = [
  { id: 'todas', label: 'Todas las Fases (16)', color: 'text-white border-white/20' },
  { id: '1', label: 'Fase 1: Apertura & Legal', color: 'text-sky-400 border-sky-500/30 bg-sky-500/10' },
  { id: '2', label: 'Fase 2: Contacto & Trato', color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
  { id: '3', label: 'Fase 3: Negociación', color: 'text-amber-400 border-amber-500/30 bg-amber-500/10' },
  { id: '4', label: 'Fase 4: Cierre & Acuerdos', color: 'text-purple-400 border-purple-500/30 bg-purple-500/10' },
  { id: 'criticos', label: '⚠️ Críticos (<50%)', color: 'text-rose-400 border-rose-500/30 bg-rose-500/10' }
];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = PROTOCOL_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm">{meta.icon || '📌'}</span>
          <span className="text-white text-xs font-black uppercase tracking-wider">{meta.name || label}</span>
        </div>
        <p className="text-[10px] text-gray-400 mb-2 font-medium">{meta.fase || 'Protocolo QA'}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-white font-mono">{Number(payload[0].value).toFixed(1)}%</span>
          <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-widest">Cumplimiento</span>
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
        <p className="text-sm font-black font-mono" style={{ color: itemColor || '#38bdf8' }}>
          {Number(val).toFixed(1)}%
        </p>
      </div>
    );
  }
  return null;
};

const Calidad = ({ data, evolucion = [], fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [] }) => {
  const [tab, setTab] = useState('protocolo'); // 'protocolo' | 'ranking' | 'carteras' | 'evolucion'
  const [faseFiltro, setFaseFiltro] = useState('todas');
  const [rankingData, setRankingData] = useState([]);
  const [carterasData, setCarterasData] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroDesempeno, setFiltroDesempeno] = useState('todos'); // 'todos' | 'top' | 'medio' | 'urgente'
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);

  // CARGAR DATOS AVANZADOS (RANKING Y CARTERAS) DESDE EL BACKEND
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

        const [rankRes, cartRes] = await Promise.all([
          api.get(`/calidad/ranking?${params.toString()}`).catch(() => ({ data: [] })),
          api.get(`/calidad/carteras?${params.toString()}`).catch(() => ({ data: [] }))
        ]);

        if (isMounted) {
          setRankingData(rankRes.data || []);
          setCarterasData(cartRes.data || []);
        }
      } catch (err) {
        console.error("Error al cargar ranking y carteras de calidad:", err);
      } finally {
        if (isMounted) setLoadingExtras(false);
      }
    };

    fetchExtras();
    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  // EXTRACCIÓN Y CÁLCULOS MACRO
  const variablesProtocolo = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    return data.filter(d => d.item !== 'FINAL' && PROTOCOL_META[d.item]);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalFinal = datoFinal ? Number(datoFinal.promedio) : 0;

  // CÁLCULO DE PROMEDIOS POR FASE
  const promediosPorFase = useMemo(() => {
    const fases = { 1: [], 2: [], 3: [], 4: [] };
    variablesProtocolo.forEach(v => {
      const meta = PROTOCOL_META[v.item];
      if (meta && fases[meta.faseNum]) {
        fases[meta.faseNum].push(Number(v.promedio) || 0);
      }
    });

    const calcAvg = arr => arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;

    return {
      fase1: calcAvg(fases[1]),
      fase2: calcAvg(fases[2]),
      fase3: calcAvg(fases[3]),
      fase4: calcAvg(fases[4])
    };
  }, [variablesProtocolo]);

  // MAYOR BRECHA (PUNTO CRÍTICO) Y MEJOR PRÁCTICA
  const { mejorVariable, peorVariable } = useMemo(() => {
    if (!variablesProtocolo.length) return { mejorVariable: null, peorVariable: null };
    const ordenado = [...variablesProtocolo].sort((a, b) => b.promedio - a.promedio);
    return {
      mejorVariable: ordenado[0],
      peorVariable: ordenado[ordenado.length - 1]
    };
  }, [variablesProtocolo]);

  // VARIABLES FILTRADAS POR CHIP
  const variablesFiltradas = useMemo(() => {
    if (faseFiltro === 'todas') return variablesProtocolo;
    if (faseFiltro === 'criticos') return variablesProtocolo.filter(v => v.promedio < 50);
    const num = parseInt(faseFiltro);
    return variablesProtocolo.filter(v => PROTOCOL_META[v.item]?.faseNum === num);
  }, [variablesProtocolo, faseFiltro]);

  // RANKING FILTRADO
  const rankingFiltrado = useMemo(() => {
    let result = [...rankingData];
    if (searchEjecutivo.trim()) {
      const q = searchEjecutivo.toLowerCase();
      result = result.filter(r => (r.nombre_ejecutivo || '').toLowerCase().includes(q));
    }
    if (filtroDesempeno === 'top') {
      result = result.filter(r => (r.FINAL || 0) >= 65);
    } else if (filtroDesempeno === 'medio') {
      result = result.filter(r => (r.FINAL || 0) >= 50 && (r.FINAL || 0) < 65);
    } else if (filtroDesempeno === 'urgente') {
      result = result.filter(r => (r.FINAL || 0) < 50);
    }
    return result;
  }, [rankingData, searchEjecutivo, filtroDesempeno]);

  // EXPORTAR A CSV
  const exportarCSV = useCallback(() => {
    if (!rankingData.length) return;
    const headers = ["Ranking", "Ejecutivo", "Gestiones", "Nota Final", "Apertura Legal", "Contacto Trato", "Negociacion", "Cierre Acuerdos"];
    const rows = rankingData.map((e, idx) => {
      const f1 = ((e.SALUDO + e.PRESENTACION + e.EMPEX + e.GRABADO) / 4).toFixed(1);
      const f2 = ((e.TITULAR + e.FAMILIAR + e.CORDIALIDAD + e.RECADO + e.ENCARGO) / 5).toFixed(1);
      const f3 = ((e.INFORMACION + e.MOTIVO + e.OFERTA + e.CANALES) / 4).toFixed(1);
      const f4 = ((e.COPA + e.DUDAS + e.CIERRE) / 3).toFixed(1);
      return [
        idx + 1,
        `"${e.nombre_ejecutivo}"`,
        e.total_gestiones,
        `${e.FINAL}%`,
        `${f1}%`,
        `${f2}%`,
        `${f3}%`,
        `${f4}%`
      ].join(',');
    });
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `TOKEM_Auditoria_Calidad_Ranking_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rankingData]);

  // COPIAR PAUTA DE COACHING DE EJECUTIVO
  const copiarCoaching = useCallback((exec) => {
    if (!exec) return;
    const scores = Object.keys(PROTOCOL_META).map(key => ({
      key,
      name: PROTOCOL_META[key].name,
      fase: PROTOCOL_META[key].fase,
      score: Number(exec[key] || 0)
    })).sort((a, b) => a.score - b.score);

    const peores = scores.slice(0, 3);
    const mejores = [...scores].reverse().slice(0, 3);

    const texto = `PAUTA DE COACHING INDIVIDUAL QA - TOK3M
EJECUTIVO: ${exec.nombre_ejecutivo}
EVALUACIÓN GLOBAL: ${exec.FINAL}% (${exec.FINAL >= 70 ? '🟢 ÓPTIMO' : exec.FINAL >= 50 ? '🟡 REGULAR' : '🔴 URGENTE'})
TOTAL GESTIONES AUDITADAS: ${exec.total_gestiones}

🎯 FORTALEZAS DESTACADAS:
${mejores.map(m => `  • ${m.name}: ${m.score}% (${m.fase})`).join('\n')}

⚠️ OPORTUNIDADES DE MEJORA PRIORITARIAS:
${peores.map(p => `  • ${p.name}: ${p.score}% (${p.fase})`).join('\n')}

💡 PLAN DE ACCIÓN RECOMENDADO:
  1. Reforzar protocolo en: ${peores[0]?.name || 'Negociación'} mediante escucha activa y simulación de llamada.
  2. Implementar checklist visual en puesto de trabajo antes de iniciar llamada.
  3. Revisión de progreso programada en 7 días calendario.
`;

    navigator.clipboard.writeText(texto).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 3000);
    });
  }, []);

  if (!data || data.length === 0 || (data.length === 1 && data[0].promedio === 0)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border-2 border-dashed border-gray-800/80 rounded-[2.5rem] bg-[#0B0F19]/80 backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-3xl mb-4 text-cyan-400">
          🎯
        </div>
        <p className="font-black tracking-widest uppercase text-center text-base md:text-lg text-white">No hay datos de calidad disponibles</p>
        <p className="text-xs mt-2 text-gray-400 text-center max-w-md">Asegúrate de que el rango de fechas y filtros seleccionados contengan gestiones evaluadas por el motor de calidad.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">
      
      {/* HEADER PRINCIPAL CON TABS Y ACCIONES */}
      <div className="bg-[#111827]/90 border border-gray-800/80 p-5 md:p-6 rounded-[2rem] shadow-2xl backdrop-blur-xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(16,185,129,0.2)]">
            🎯
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-emerald-400">Speech Analytics & QA</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                16 DIMENSIONES CROMÁTICAS
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Control de Calidad & Coaching
            </h2>
          </div>
        </div>

        {/* NAVEGACIÓN ENTRE SUB-TABS */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-gray-800 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('protocolo')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'protocolo'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              📋 Protocolo & Fases
            </button>
            <button
              onClick={() => setTab('ranking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'ranking'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              🏆 Ranking Coaching
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              🏢 Carteras
            </button>
            <button
              onClick={() => setTab('evolucion')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                tab === 'evolucion'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-lg shadow-amber-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              📈 Evolución
            </button>
          </div>

          <button
            onClick={exportarCSV}
            title="Descargar reporte consolidado en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-gray-700/80 hover:border-emerald-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            📥 Exportar CSV
          </button>
        </div>
      </div>

      {/* 4 MACRO KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: NOTA GLOBAL QA */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-all pointer-events-none" />
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Cumplimiento Global</span>
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
              totalFinal >= 75 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
              totalFinal >= 55 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
              'bg-rose-500/20 text-rose-400 border border-rose-500/30'
            }`}>
              {totalFinal >= 75 ? 'Excelente' : totalFinal >= 55 ? 'En Norma' : 'Bajo Meta'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{totalFinal}%</span>
            <span className="text-xs text-gray-400 font-bold">Meta 80%</span>
          </div>
          <div className="w-full bg-gray-800/80 h-2 rounded-full overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-1000 ${
                totalFinal >= 75 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
                totalFinal >= 55 ? 'bg-gradient-to-r from-amber-500 to-yellow-400' :
                'bg-gradient-to-r from-rose-500 to-red-400'
              }`}
              style={{ width: `${Math.min(totalFinal, 100)}%` }}
            />
          </div>
        </div>

        {/* KPI 2: FASE 1 APERTURA & VALIDACIÓN LEGAL */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-sky-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">Apertura & Legal</span>
            <span className="text-xs">🛡️</span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{promediosPorFase.fase1}%</span>
            <span className="text-[10px] text-gray-400 font-medium">4 variables</span>
          </div>
          <div className="text-[11px] text-gray-400 truncate">
            Saludo, Presentación, Mandante y Grabación
          </div>
        </div>

        {/* KPI 3: FASE 3 NEGOCIACIÓN & CAUSAL */}
        <div className="bg-[#111827] border border-gray-800/80 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-amber-500/40 transition-all">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">Negociación & Acuerdos</span>
            <span className="text-xs">💼</span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-black text-white font-mono">{promediosPorFase.fase3}%</span>
            <span className="text-[10px] text-gray-400 font-medium">Cierre: {promediosPorFase.fase4}%</span>
          </div>
          <div className="text-[11px] text-gray-400 truncate">
            Monto deuda, Motivo no pago y Solución
          </div>
        </div>

        {/* KPI 4: MAYOR BRECHA (PUNTO CRÍTICO) */}
        <div className="bg-[#111827] border border-rose-500/30 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-rose-500/60 transition-all bg-gradient-to-br from-[#111827] to-rose-950/20">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Punto Más Crítico</span>
            <span className="text-xs animate-pulse">⚠️</span>
          </div>
          {peorVariable ? (
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-black text-rose-300 font-mono">{peorVariable.promedio}%</span>
                <span className="text-xs text-white font-bold truncate">{PROTOCOL_META[peorVariable.item]?.name || peorVariable.item}</span>
              </div>
              <p className="text-[10px] text-gray-400 truncate">
                {PROTOCOL_META[peorVariable.item]?.fase || 'Prioridad en Coaching'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-500">Sin datos de brechas</p>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: PROTOCOLO & 4 FASES DE COBRANZA */}
      {/* ========================================================================= */}
      {tab === 'protocolo' && (
        <div className="space-y-6">
          {/* CHIPS DE FILTRO POR FASE */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 mr-2">Filtrar Fase:</span>
            {FASES_CONFIG.map(f => (
              <button
                key={f.id}
                onClick={() => setFaseFiltro(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${
                  faseFiltro === f.id
                    ? `${f.color} bg-white/10 shadow-lg`
                    : 'text-gray-400 border-gray-800 bg-[#111827] hover:border-gray-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* GRÁFICO PRINCIPAL DE CUMPLIMIENTO CON CADA VARIABLE EN SU COLOR PROPIO */}
          <div className="bg-[#111827] p-5 md:p-8 rounded-[2rem] border border-gray-800/80 shadow-2xl relative">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-2">
              <div>
                <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                  Matriz de Adherencia a Pauta QA
                </h3>
                <p className="text-xs text-gray-400 font-medium">Cumplimiento porcentual por ítem con código cromático individual</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-sky-400 font-bold"><span className="w-2 h-2 rounded-full bg-sky-400"></span> Fase 1: Legal</span>
                <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-2 h-2 rounded-full bg-emerald-400"></span> Fase 2: Trato</span>
                <span className="flex items-center gap-1.5 text-amber-400 font-bold"><span className="w-2 h-2 rounded-full bg-amber-400"></span> Fase 3: Negociación</span>
                <span className="flex items-center gap-1.5 text-purple-400 font-bold"><span className="w-2 h-2 rounded-full bg-purple-400"></span> Fase 4: Cierre</span>
              </div>
            </div>

            <div className="h-[320px] md:h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={variablesFiltradas} margin={{ bottom: 40, left: -20, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="item" 
                    stroke="#9CA3AF" 
                    interval={0} 
                    angle={-45} 
                    textAnchor="end" 
                    fontSize={10} 
                    fontWeight="800"
                    height={60}
                    tickFormatter={val => PROTOCOL_META[val]?.name ? PROTOCOL_META[val].name.slice(0, 14) : val}
                  />
                  <YAxis stroke="#4B5563" domain={[0, 100]} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: '#1F2937', opacity: 0.3 }} />
                  <ReferenceLine y={80} stroke="#10b981" strokeDasharray="4 4" label={{ value: 'Meta 80%', fill: '#10b981', fontSize: 10, position: 'right' }} />
                  <Bar dataKey="promedio" radius={[6, 6, 0, 0]} barSize={26}>
                    {variablesFiltradas.map((entry) => {
                      const meta = PROTOCOL_META[entry.item] || {};
                      return <Cell key={entry.item} fill={meta.color || '#38bdf8'} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* GRID DE LAS 16 DIMENSIONES DETALLADAS CON MINI GRÁFICO DIARIO INCORPORADO */}
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <span>📊</span> Desglose Individual y Evolución Diaria ({variablesFiltradas.length} Protocolos)
              </h4>
              <span className="text-[11px] text-gray-500 font-medium">
                Pasa el cursor sobre cada curva para auditar días específicos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = PROTOCOL_META[variable.item] || { name: variable.item, fase: 'Protocolo', icon: '📌', color: '#38bdf8' };
                const score = Number(variable.promedio);
                const isOptimal = score >= 70;
                const isWarning = score >= 50 && score < 70;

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
                      {/* HEADER TARJETA: FASE Y STATUS */}
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 truncate max-w-[130px]" title={meta.fase}>
                          {meta.fase}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                          isOptimal ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                          isWarning ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                          'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                        }`}>
                          {isOptimal ? 'Óptimo' : isWarning ? 'Atención' : 'Crítico'}
                        </span>
                      </div>

                      {/* ICONO Y NOMBRE DE LA VARIABLE */}
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xl">{meta.icon}</span>
                        <h5 
                          className="text-sm font-black text-white tracking-tight truncate transition-colors" 
                          title={meta.name}
                        >
                          {meta.name}
                        </h5>
                      </div>

                      {/* DESCRIPCIÓN OPERATIVA */}
                      <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed mb-3 min-h-[30px]">
                        {meta.desc}
                      </p>

                      {/* NOTA CONSOLIDADA Y BARRA */}
                      <div className="mb-2">
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="text-[10px] font-bold text-gray-500 uppercase">Cumplimiento Ponderado</span>
                          <span className="text-xl font-black font-mono" style={{ color: meta.color }}>
                            {score}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(score, 100)}%`,
                              backgroundColor: meta.color
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* MINI GRÁFICO DE EVOLUCIÓN DIARIA (SPARKLINE AREACHART) */}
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
                              <linearGradient id={`spark-${variable.item}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={meta.color} stopOpacity={0.45} />
                                <stop offset="95%" stopColor={meta.color} stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <Tooltip content={<SparklineTooltip itemColor={meta.color} itemName={meta.name} />} />
                            <Area
                              type="monotone"
                              dataKey={variable.item}
                              stroke={meta.color}
                              fill={`url(#spark-${variable.item})`}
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

          {/* BANNER FOOTER: EVOLUCIÓN PROMEDIO FINAL (ESTILO SIGNATURE RESTAURADO Y POTENCIADO) */}
          <div className="bg-[#111827] p-6 md:p-8 rounded-[2rem] border-2 border-emerald-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Evolución Histórica Promedio Final
                </h4>
                <p className="text-xs text-gray-400 font-medium">Tendencia consolidada de adherencia frente a la meta del 80%</p>
              </div>
              <div className="text-3xl md:text-4xl font-black text-white bg-emerald-500/10 px-4 py-2 rounded-xl border border-emerald-500/30 font-mono">
                {totalFinal}%
              </div>
            </div>

            <div className="h-[140px] md:h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucion}>
                  <defs>
                    <linearGradient id="gradTotalFinal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="fecha" 
                    stroke="#9CA3AF" 
                    fontSize={10} 
                    tickFormatter={val => String(val).slice(-4)} 
                  />
                  <YAxis stroke="#4B5563" domain={[0, 100]} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={80} stroke="#10b981" strokeDasharray="4 4" label={{ value: 'Meta 80%', fill: '#10b981', fontSize: 10, position: 'right' }} />
                  <Area 
                    type="monotone" 
                    dataKey="FINAL" 
                    stroke="#34d399" 
                    fill="url(#gradTotalFinal)" 
                    strokeWidth={3.5} 
                    dot={{ r: 3, fill: '#34d399', strokeWidth: 2, stroke: '#111827' }} 
                    animationDuration={1500}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING & COACHING DE EJECUTIVOS */}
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
                className="w-full bg-[#0B0F19] text-white pl-10 pr-4 py-2.5 rounded-xl border border-gray-700 text-xs font-bold focus:border-cyan-500 focus:outline-none transition-all placeholder-gray-500"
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

            {/* FILTROS RÁPIDOS POR NIVEL DE DESEMPEÑO */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setFiltroDesempeno('todos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroDesempeno === 'todos'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0B0F19] text-gray-400 border-gray-800 hover:text-white'
                }`}
              >
                Todos ({rankingData.length})
              </button>
              <button
                onClick={() => setFiltroDesempeno('top')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroDesempeno === 'top'
                    ? 'bg-emerald-500 text-white border-emerald-400'
                    : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                }`}
              >
                Top (&ge;65%)
              </button>
              <button
                onClick={() => setFiltroDesempeno('medio')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroDesempeno === 'medio'
                    ? 'bg-amber-500 text-white border-amber-400'
                    : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                }`}
              >
                Medio (50-64%)
              </button>
              <button
                onClick={() => setFiltroDesempeno('urgente')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
                  filtroDesempeno === 'urgente'
                    ? 'bg-rose-500 text-white border-rose-400'
                    : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                }`}
              >
                Urgente Coaching (&lt;50%)
              </button>
            </div>
          </div>

          {/* TABLA PRINCIPAL DE RANKING */}
          <div className="bg-[#111827] rounded-[2rem] border border-gray-800 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-800 bg-[#0B0F19]/80 text-[10px] font-black uppercase tracking-widest text-gray-400">
                    <th className="py-4 px-4 text-center w-16">Rank</th>
                    <th className="py-4 px-4">Ejecutivo</th>
                    <th className="py-4 px-3 text-right">Gestiones</th>
                    <th className="py-4 px-3 text-right">Fase 1 (Legal)</th>
                    <th className="py-4 px-3 text-right">Fase 3 (Negoc.)</th>
                    <th className="py-4 px-3 text-right">Fase 4 (Cierre)</th>
                    <th className="py-4 px-4 text-center w-36">Nota Global</th>
                    <th className="py-4 px-4 text-center w-28">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60 font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking de calidad...' : 'No se encontraron ejecutivos con el filtro aplicado.'}
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec, idx) => {
                      const finalScore = Number(exec.FINAL || 0);
                      const f1 = Number(((exec.SALUDO + exec.PRESENTACION + exec.EMPEX + exec.GRABADO) / 4).toFixed(1));
                      const f3 = Number(((exec.INFORMACION + exec.MOTIVO + exec.OFERTA + exec.CANALES) / 4).toFixed(1));
                      const f4 = Number(((exec.COPA + exec.DUDAS + exec.CIERRE) / 3).toFixed(1));

                      return (
                        <tr 
                          key={exec.nombre_ejecutivo}
                          className="hover:bg-gray-800/30 transition-colors group"
                        >
                          {/* POSICIÓN / MEDALLA */}
                          <td className="py-3.5 px-4 text-center font-black">
                            {idx === 0 ? (
                              <span className="text-xl drop-shadow-[0_0_8px_rgba(234,179,8,0.5)]">🥇</span>
                            ) : idx === 1 ? (
                              <span className="text-xl drop-shadow-[0_0_8px_rgba(209,213,219,0.5)]">🥈</span>
                            ) : idx === 2 ? (
                              <span className="text-xl drop-shadow-[0_0_8px_rgba(217,119,6,0.5)]">🥉</span>
                            ) : (
                              <span className="text-gray-500 font-mono text-xs">{idx + 1}°</span>
                            )}
                          </td>

                          {/* NOMBRE EJECUTIVO */}
                          <td className="py-3.5 px-4 font-bold text-white group-hover:text-cyan-400 transition-colors">
                            {exec.nombre_ejecutivo}
                          </td>

                          {/* GESTIONES EVALUADAS */}
                          <td className="py-3.5 px-3 text-right font-mono text-gray-300">
                            {Number(exec.total_gestiones || 0).toLocaleString()}
                          </td>

                          {/* FASE 1 LEGAL */}
                          <td className="py-3.5 px-3 text-right font-mono text-sky-400">
                            {f1}%
                          </td>

                          {/* FASE 3 NEGOCIACIÓN */}
                          <td className="py-3.5 px-3 text-right font-mono text-amber-400">
                            {f3}%
                          </td>

                          {/* FASE 4 CIERRE */}
                          <td className="py-3.5 px-3 text-right font-mono text-purple-400">
                            {f4}%
                          </td>

                          {/* NOTA GLOBAL CON PILL COLOR */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono ${
                                finalScore >= 65 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                                finalScore >= 50 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                                'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}>
                                {finalScore}%
                              </span>
                            </div>
                          </td>

                          {/* BOTÓN FICHA COACHING */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => setSelectedExecutive(exec)}
                              className="px-3 py-1.5 rounded-xl bg-[#0B0F19] text-cyan-400 hover:text-white hover:bg-cyan-600 border border-cyan-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer"
                            >
                              🎯 Ficha 360°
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
              <h3 className="text-lg font-black text-white uppercase">Cumplimiento por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Comportamiento del estándar QA segregado por cliente contratante</p>
            </div>
            <span className="text-xs font-black text-purple-400 bg-purple-500/10 border border-purple-500/30 px-3 py-1 rounded-xl">
              {carterasData.length} Carteras Auditadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasData.map((cartera) => {
              const score = Number(cartera.FINAL || 0);
              const gestiones = Number(cartera.total_gestiones || 0);
              const f1 = Number(((cartera.SALUDO + cartera.PRESENTACION + cartera.EMPEX + cartera.GRABADO) / 4).toFixed(1));
              const f3 = Number(((cartera.INFORMACION + cartera.MOTIVO + cartera.OFERTA + cartera.CANALES) / 4).toFixed(1));
              const f4 = Number(((cartera.COPA + cartera.DUDAS + cartera.CIERRE) / 3).toFixed(1));

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#111827] p-6 rounded-2xl border border-gray-800 shadow-xl hover:border-purple-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🏢</span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-purple-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString()} gestiones evaluadas
                          </span>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        score >= 65 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                        score >= 50 ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                        'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}>
                        {score >= 65 ? 'En SLA' : score >= 50 ? 'Regular' : 'En Riesgo'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-gray-800">
                      <span className="text-xs text-gray-400 font-bold uppercase">Nota Global SLA</span>
                      <span className="text-2xl font-black text-white font-mono">{score}%</span>
                    </div>

                    {/* DESGLOSE DE FASES MINI */}
                    <div className="space-y-2 mb-4">
                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-sky-400">Fase 1: Legal & Apertura</span>
                          <span className="text-white font-mono">{f1}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-sky-400" style={{ width: `${f1}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-amber-400">Fase 3: Negociación</span>
                          <span className="text-white font-mono">{f3}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-400" style={{ width: `${f3}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-purple-400">Fase 4: Cierre Formal</span>
                          <span className="text-white font-mono">{f4}%</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-purple-400" style={{ width: `${f4}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-800 text-[10px] text-gray-500 flex justify-between">
                    <span>Aviso Legal Grabación: {cartera.GRABADO}%</span>
                    <span>COPA Acordado: {cartera.COPA}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: EVOLUCIÓN HISTÓRICA */}
      {/* ========================================================================= */}
      {tab === 'evolucion' && (
        <div className="space-y-6">
          <div className="bg-[#111827] p-6 md:p-8 rounded-[2rem] border border-gray-800 shadow-2xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-2">
              <div>
                <h4 className="text-white font-black text-lg md:text-xl uppercase flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                  Evolución Histórica de Calidad (FINAL)
                </h4>
                <p className="text-xs text-gray-400 font-medium">Comportamiento cronológico diario frente a la meta corporativa del 80%</p>
              </div>
              <div className="text-3xl font-black text-white bg-emerald-500/10 px-4 py-2 rounded-xl border border-emerald-500/30 font-mono">
                {totalFinal}%
              </div>
            </div>

            <div className="h-[280px] md:h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolucion || []}>
                  <defs>
                    <linearGradient id="colorFinal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                  <XAxis 
                    dataKey="fecha" 
                    stroke="#9CA3AF" 
                    fontSize={10} 
                    tickFormatter={val => String(val).slice(-4)} 
                  />
                  <YAxis stroke="#4B5563" domain={[0, 100]} fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={80} stroke="#10b981" strokeDasharray="4 4" label={{ value: 'Meta 80%', fill: '#10b981', fontSize: 10, position: 'right' }} />
                  <Area
                    type="monotone"
                    dataKey="FINAL"
                    stroke="#10b981"
                    strokeWidth={3}
                    fill="url(#colorFinal)"
                    dot={{ r: 3, fill: '#10b981', strokeWidth: 2, stroke: '#111827' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE COACHING INDIVIDUAL */}
      {/* ========================================================================= */}
      {selectedExecutive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-[#111827] border border-cyan-500/40 rounded-[2rem] w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            
            {/* BOTÓN CERRAR */}
            <button
              onClick={() => setSelectedExecutive(null)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            {/* HEADER DEL EJECUTIVO */}
            <div className="flex items-start gap-4 mb-6 pr-10">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-3xl">
                👨‍💼
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
                  Ficha 360° de Speech Coaching
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  {selectedExecutive.nombre_ejecutivo}
                </h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>Gestiones Auditadas: <b className="text-white font-mono">{selectedExecutive.total_gestiones}</b></span>
                  <span>•</span>
                  <span>Nota Global: <b className="text-cyan-400 font-mono text-sm">{selectedExecutive.FINAL}%</b></span>
                </div>
              </div>
            </div>

            {/* DESGLOSE POR LAS 4 FASES */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              {[
                { label: 'Fase 1: Legal', val: ((selectedExecutive.SALUDO + selectedExecutive.PRESENTACION + selectedExecutive.EMPEX + selectedExecutive.GRABADO) / 4).toFixed(1), color: 'text-sky-400 border-sky-500/30' },
                { label: 'Fase 2: Contacto', val: ((selectedExecutive.TITULAR + selectedExecutive.FAMILIAR + selectedExecutive.CORDIALIDAD + selectedExecutive.RECADO + selectedExecutive.ENCARGO) / 5).toFixed(1), color: 'text-emerald-400 border-emerald-500/30' },
                { label: 'Fase 3: Negociación', val: ((selectedExecutive.INFORMACION + selectedExecutive.MOTIVO + selectedExecutive.OFERTA + selectedExecutive.CANALES) / 4).toFixed(1), color: 'text-amber-400 border-amber-500/30' },
                { label: 'Fase 4: Cierre', val: ((selectedExecutive.COPA + selectedExecutive.DUDAS + selectedExecutive.CIERRE) / 3).toFixed(1), color: 'text-purple-400 border-purple-500/30' }
              ].map((f, i) => (
                <div key={i} className={`bg-[#0B0F19] p-3 rounded-xl border ${f.color} flex flex-col justify-between`}>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">{f.label}</span>
                  <span className="text-xl font-black font-mono text-white mt-1">{f.val}%</span>
                </div>
              ))}
            </div>

            {/* RADAR DE FORTALEZAS Y DEBILIDADES */}
            {(() => {
              const items = Object.keys(PROTOCOL_META).map(k => ({
                key: k,
                name: PROTOCOL_META[k].name,
                fase: PROTOCOL_META[k].fase,
                score: Number(selectedExecutive[k] || 0)
              })).sort((a, b) => a.score - b.score);

              const peores = items.slice(0, 3);
              const mejores = [...items].reverse().slice(0, 3);

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  {/* FORTALEZAS */}
                  <div className="bg-emerald-950/20 border border-emerald-500/30 p-4 rounded-xl">
                    <h5 className="text-xs font-black uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                      <span>✨</span> Fortalezas Principales
                    </h5>
                    <div className="space-y-2">
                      {mejores.map(m => (
                        <div key={m.key} className="flex justify-between items-center text-xs">
                          <span className="text-gray-300 font-medium truncate pr-2">{m.name}</span>
                          <span className="font-mono font-black text-emerald-400">{m.score}%</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* OPORTUNIDADES DE MEJORA */}
                  <div className="bg-rose-950/20 border border-rose-500/30 p-4 rounded-xl">
                    <h5 className="text-xs font-black uppercase tracking-wider text-rose-400 mb-2 flex items-center gap-1.5">
                      <span>⚠️</span> Oportunidades de Mejora
                    </h5>
                    <div className="space-y-2">
                      {peores.map(p => (
                        <div key={p.key} className="flex justify-between items-center text-xs">
                          <span className="text-gray-300 font-medium truncate pr-2">{p.name}</span>
                          <span className="font-mono font-black text-rose-400">{p.score}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* BOTÓN DE ACCIÓN COACHING */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-800">
              <span className="text-[11px] text-gray-500">
                Pauta pre-diseñada lista para feedback 1 a 1 de supervisión
              </span>
              <button
                onClick={() => copiarCoaching(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-cyan-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>📋</span> Copiar Pauta de Coaching
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST DE COPIADO AL PORTAPAPELES */}
      {copyToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300">
          <span>✅</span> Pauta de coaching copiada al portapapeles
        </div>
      )}

    </div>
  );
};

export default Calidad;
