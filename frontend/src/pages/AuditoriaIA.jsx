import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import AppleEmoji from '../components/AppleEmoji';
import { exportIaPdf } from '../utils/iaPdf';
import { SERVER_URL } from '../utils/apiUrl';
import axios from 'axios';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

const renderDeltaBarChart = (rawData = [], { heightClass = 'h-56', angle = 0, bottom = 8, maxBarSize = 20 } = {}) => {
  const data = (rawData || []).map((row) => {
    const diff = Math.round(((row.det_pct || 0) - (row.ia_pct || 0)) * 10) / 10;
    return {
      ...row,
      diff_pts: diff,
      delta_label: diff === 0 ? '0' : diff > 0 ? `+${diff}` : `${diff}`,
    };
  });
  return (
    <div className={heightClass}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 10, left: -15, bottom }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
          <XAxis
            dataKey="key"
            stroke="#64748b"
            tick={{ fontSize: 10, fill: '#cbd5e1', fontWeight: 700 }}
            angle={angle}
            textAnchor={angle ? 'end' : 'middle'}
            interval={0}
          />
          <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: '#94a3b8' }} unit="%" />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const row = payload[0].payload;
              return (
                <div className="bg-[#0B0F19] border border-[#334155] rounded-xl px-3 py-2 text-xs shadow-xl space-y-1">
                  <div className="font-extrabold text-white">{row.label} ({row.key})</div>
                  <div className="flex items-center justify-between gap-4 text-cyan-300">
                    <span>Determinista:</span><strong>{row.det_pct}%</strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-purple-300">
                    <span>Auditoría IA:</span><strong>{row.ia_pct}%</strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
                    <span className="text-amber-300 font-bold">Δ (Det − IA):</span>
                    <strong className={row.diff_pts === 0 ? 'text-emerald-300' : 'text-amber-300'}>
                      {row.delta_label} pts
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-emerald-300">
                    <span>Concordancia:</span><strong>{row.concordancia_pct}%</strong>
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="det_pct" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={maxBarSize} />
          <Bar dataKey="ia_pct" fill="#a855f7" radius={[4, 4, 0, 0]} maxBarSize={maxBarSize}>
            <LabelList dataKey="delta_label" position="top" style={{ fill: '#fbbf24', fontSize: 9, fontWeight: 800 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

const COLORES_ACUERDO = {
  COMPROMISO_FIRME: '#10b981',
  COMPROMISO_CONDICIONAL: '#38bdf8',
  NEGOCIACION_ABIERTA: '#f59e0b',
  SIN_ACUERDO: '#6b7280'
};

const LABELS_ACUERDO = {
  COMPROMISO_FIRME: 'Compromiso Firme',
  COMPROMISO_CONDICIONAL: 'Condicional',
  NEGOCIACION_ABIERTA: 'Negociación Abierta',
  SIN_ACUERDO: 'Sin Acuerdo'
};

const COLORES_MOTIVOS = [
  '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6',
  '#3b82f6', '#06b6d4', '#14b8a6', '#10b981', '#64748b'
];

const NOMBRES_ITEMS_CHECKLIST = {
  saludo_y_presentacion: '1. Saludo y Presentación',
  identificacion_interlocutor: '2. Identificación del Interlocutor',
  aviso_llamada_grabada: '3. Aviso Ley Grabación de Llamada',
  informacion_deuda_y_empresa: '4. Información de Deuda y Empresa',
  indagacion_motivo_no_pago: '5. Indagación Motivo de No Pago',
  oferta_y_canales_pago: '6. Oferta de Solución y Canales',
  cierre_formal_y_compromiso: '7. Cierre Formal y Despedida'
};

const AuditoriaIA = ({
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
  initialFiltroRapido = null,
  onConsumeInitialFiltro = null,
  onNavigateToPipeline,
}) => {
  const [activeTab, setActiveTab] = useState('alertas'); // 'alertas' | 'acuerdos' | 'contraste' | 'explorador'
  const [resumen, setResumen] = useState(null);
  const [contraste, setContraste] = useState(null);
  const [cargandoContraste, setCargandoContraste] = useState(false);
  const [contrasteVarSel, setContrasteVarSel] = useState('');
  const [varModalKey, setVarModalKey] = useState(null);
  const [contrasteFiltroDiv, setContrasteFiltroDiv] = useState('todos'); // 'todos' | 'riesgo' | 'delta20'
  const [llamadas, setLlamadas] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [cargando, setCargando] = useState(true);

  // Foco por defecto en ALERTAS, ERRORES Y DISCREPANCIAS ("Caja Negra")
  const [filtroRapido, setFiltroRapido] = useState(initialFiltroRapido || 'alertas');

  useEffect(() => {
    if (initialFiltroRapido) {
      setFiltroRapido(initialFiltroRapido);
      setActiveTab('explorador');
      onConsumeInitialFiltro?.();
      setTimeout(() => {
        bandejaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 250);
    }
  }, [initialFiltroRapido, onConsumeInitialFiltro]);
  const [falloItemSel, setFalloItemSel] = useState('');
  const [tipoRiesgoSel, setTipoRiesgoSel] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Ficha 360°
  const [modalRowId, setModalRowId] = useState(null);
  const [detalleFicha, setDetalleFicha] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [mostrarTranscripcion, setMostrarTranscripcion] = useState(false);
  const [copiadoFeedback, setCopiadoFeedback] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);
  const pautaRef = useRef(null);
  const chartsRef = useRef(null);
  const bandejaRef = useRef(null);

  // Filtros globales (KPIs y Pauta 7 Ítems sin distorsión)
  const getGlobalParams = useCallback(() => {
    const p = {};
    if (fechaInicio) p.inicio = fechaInicio;
    if (fechaFin) p.fin = fechaFin;
    if (empsSel.length > 0) p.empresas = empsSel.join(',');
    if (ejesSel.length > 0) p.ejecutivos = ejesSel.join(',');
    if (contSel.length > 0) p.contactos = contSel.join(',');
    return p;
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  // Filtros de la bandeja de llamadas (alertas/errores + ítem fallado)
  const getLlamadasParams = useCallback((page = 1) => {
    const p = {
      ...getGlobalParams(),
      page,
      limit: pagination.limit
    };
    if (filtroRapido === 'alertas') p.soloAlertas = '1';
    if (filtroRapido === 'escaladas') p.soloEscaladas = '1';
    if (filtroRapido === 'firmes') p.acuerdo = 'COMPROMISO_FIRME';
    if (filtroRapido === 'riesgo') p.riesgo = '1';
    if (filtroRapido === 'baja_calidad') p.notaMax = 69.9;
    if (filtroRapido === 'cesante') p.motivo = 'CESANTE';
    if (falloItemSel) p.falloItem = falloItemSel;
    if (tipoRiesgoSel) p.tipoRiesgo = tipoRiesgoSel;
    if (searchQuery.trim()) p.search = searchQuery.trim();
    return p;
  }, [getGlobalParams, filtroRapido, falloItemSel, tipoRiesgoSel, searchQuery, pagination.limit]);

  const fetchResumen = useCallback(async () => {
    try {
      const res = await api.get('/ia/resumen', { params: getGlobalParams() });
      setResumen(res.data);
    } catch (err) {
      console.error('Error cargando resumen Auditoría IA:', err);
    }
  }, [getGlobalParams]);

  const fetchLlamadas = useCallback(async (page = 1) => {
    setCargando(true);
    try {
      const resLlamadas = await api.get('/ia/llamadas', { params: getLlamadasParams(page) });
      setLlamadas(resLlamadas.data.llamadas || []);
      setPagination(resLlamadas.data.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      console.error('Error cargando listado Auditoría IA:', err);
    } finally {
      setCargando(false);
    }
  }, [getLlamadasParams]);

  const fetchData = useCallback((page = 1) => {
    fetchLlamadas(page);
  }, [fetchLlamadas]);

  const fetchContraste = useCallback(async () => {
    setCargandoContraste(true);
    try {
      const res = await api.get('/ia/contraste', { params: getGlobalParams() });
      setContraste(res.data);
    } catch (err) {
      console.error('Error cargando contraste Det vs IA:', err);
    } finally {
      setCargandoContraste(false);
    }
  }, [getGlobalParams]);

  useEffect(() => {
    fetchResumen();
  }, [fetchResumen]);

  useEffect(() => {
    fetchContraste();
  }, [fetchContraste]);

  useEffect(() => {
    fetchLlamadas(1);
  }, [fetchLlamadas]);

  // Manejar búsqueda con Enter o botón
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearchQuery(searchTerm);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setSearchQuery('');
  };

  // Abrir Ficha 360°
  const abrirFicha = async (rowid) => {
    setDetalleFicha(null);
    setModalRowId(rowid);
    setCargandoDetalle(true);
    setMostrarTranscripcion(false);
    setCopiadoFeedback(false);
    try {
      const res = await api.get(`/ia/llamada/${rowid}`);
      setDetalleFicha(res.data);
    } catch (err) {
      setModalRowId(null);
      setDetalleFicha(null);
      console.error('Error cargando expediente 360°:', err.response?.data?.error || err.message);
    } finally {
      setCargandoDetalle(false);
    }
  };

  const cerrarFicha = () => {
    setModalRowId(null);
    setDetalleFicha(null);
  };

  // Copiar feedback al portapapeles
  const copiarFeedback = () => {
    if (!detalleFicha) return;
    const texto = `📋 AUDITORÍA IA TOK3M · CASO #${detalleFicha.rowid_transcripcion}
📞 Teléfono: ${detalleFicha.telefono} | Ejecutivo: ${detalleFicha.nombre_ejecutivo} | Cartera: ${detalleFicha.empresa}
📅 Fecha: ${detalleFicha.fecha_gestion} | Calidad IA: ${detalleFicha.nota_calidad_ia}% (${detalleFicha.puntos_obtenidos}/${detalleFicha.puntos_maximos} pts)

📝 RESUMEN EJECUTIVO:
${detalleFicha.resumen_ejecutivo}

🎯 MOTIVO DE NO PAGO (TAXONOMÍA TOK3M):
• Categoría: [${detalleFicha.motivo_categoria}]
• Detalle: ${detalleFicha.motivo_detalle}
• Cita textual: "${detalleFicha.motivo_cita}"

🤝 NEGOCIACIÓN:
• Estado: ${detalleFicha.estado_acuerdo}
• Fecha compromiso: ${detalleFicha.fecha_compromiso || 'No aplica'}
• Monto acordado: ${detalleFicha.monto_comprometido || 'No aplica'}
• Canal: ${detalleFicha.canal_pago || 'No especificado'}

💡 COACHING PEDAGÓGICO:
${detalleFicha.justificacion_ia}
`;
    navigator.clipboard.writeText(texto);
    setCopiadoFeedback(true);
    setTimeout(() => setCopiadoFeedback(false), 3000);
  };

  const kpis = resumen?.kpis || {};
  const totalAuditadas = kpis.total_auditadas || 0;
  const pauta7 = useMemo(() => (Array.isArray(resumen?.pauta_7_items) ? resumen.pauta_7_items : []), [resumen]);
  const topRiesgos = useMemo(() => (Array.isArray(resumen?.top_riesgos) ? resumen.top_riesgos : []), [resumen]);
  const worstPautaItem = useMemo(() => {
    if (!pauta7.length) return null;
    return [...pauta7].sort((a, b) => b.fallo_pct - a.fallo_pct)[0];
  }, [pauta7]);
  const falloItemLabel = useMemo(() => {
    if (!falloItemSel) return '';
    return NOMBRES_ITEMS_CHECKLIST[falloItemSel] || falloItemSel;
  }, [falloItemSel]);

  const handleExportCsv = () => {
    if (!llamadas.length) return;
    const headers = ['Fecha', 'Ejecutivo', 'Cartera', 'Contacto', 'Acuerdo', 'Motivo', 'Nota_IA', 'Items_Fallados', 'Infraccion_Ley', 'Tipo_Riesgo', 'Resumen_Ejecutivo', 'Coaching'];
    const lines = [
      headers.join(','),
      ...llamadas.map((l) => [
        `"${l.fecha_gestion || ''}"`,
        `"${String(l.nombre_ejecutivo || '').replace(/"/g, '""')}"`,
        `"${String(l.empresa || '').replace(/"/g, '""')}"`,
        `"${l.codigo_contacto || ''}"`,
        `"${l.estado_acuerdo || ''}"`,
        `"${l.motivo_categoria || ''}"`,
        l.nota_calidad_ia ?? '',
        `"${String(l.items_fallados || '').replace(/"/g, '""')}"`,
        l.infraccion_ley ?? 0,
        `"${String(l.tipo_riesgo || '').replace(/"/g, '""')}"`,
        `"${String(l.resumen_ejecutivo || '').replace(/"/g, '""')}"`,
        `"${String(l.justificacion_ia || '').replace(/"/g, '""')}"`,
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_Auditoria_IA_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportIaPdf({
        refs: { kpisRef, pautaRef, chartsRef },
        meta: {
          periodo: fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : 'Histórico Completo',
          carteras: empsSel.length > 0 ? empsSel.join(', ') : 'Todas las Carteras',
          ejecutivos: ejesSel.length > 0 ? `${ejesSel.length} seleccionados` : 'Todos los Ejecutivos',
          contactos: contSel.length > 0 ? contSel.join(', ') : 'Todos (CP / CD / CI)',
          casos: totalAuditadas,
        },
        llamadas,
        kpis,
        pauta7,
      });
    } catch (e) {
      console.error('Error exportando PDF Auditoría IA:', e);
    } finally {
      setExportingPdf(false);
    }
  };

  // Datos para gráfico Donut de Acuerdos
  const dataDonutAcuerdos = useMemo(() => {
    return (resumen?.distribucion_acuerdos || []).map(a => ({
      name: LABELS_ACUERDO[a.nombre] || a.nombre,
      value: a.cantidad,
      porcentaje: a.porcentaje,
      rawKey: a.nombre,
      color: COLORES_ACUERDO[a.nombre] || '#94a3b8'
    }));
  }, [resumen]);

  // Datos para gráfico de Barras de Motivos
  const dataBarrasMotivos = useMemo(() => {
    return (resumen?.distribucion_motivos || []).slice(0, 8).map(m => ({
      name: m.nombre.replace(/_/g, ' '),
      cantidad: m.cantidad,
      porcentaje: m.porcentaje
    }));
  }, [resumen]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 font-['Montserrat'] pb-12">
      
      {/* HEADER EJECUTIVO DE MÓDULO */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-purple-500/15 text-purple-300 border border-purple-500/30">
                <AppleEmoji emoji="⚖️" size={14} /> Auditoría IA vs Determinista + Capa 4
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Comparadas: {Number(contraste?.kpis?.total_comparadas || 0).toLocaleString('es-CL')}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                Capa 4 Arbitradas: {Number(contraste?.capa4_resumen?.total_arbitradas || 0).toLocaleString('es-CL')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Auditoría IA &amp; Contraste vs Modelo Determinista
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Resultados comparativos en una sola vista (Calidad 16, Riesgos 5, Motivos 12, Emociones 6), hallazgos y recomendaciones de Capa 4 para calibrar diccionarios.py.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCsv}
              disabled={llamadas.length === 0}
              className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 border border-[#283548] font-bold px-3 py-2 rounded-xl text-xs transition-all disabled:opacity-40"
            >
              CSV
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingPdf || (contraste?.kpis?.total_comparadas || totalAuditadas) === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-500/20 transition-all disabled:opacity-40"
            >
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* 4 MACRO KPIS COMPARATIVOS (IA VS DETERMINISTA) */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141D2F] border border-[#283548] border-l-4 border-l-cyan-500 rounded-2xl p-4 shadow-lg">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Nota QA: Determinista vs IA</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-cyan-300">{contraste?.kpis?.nota_det_prom ?? 0}%</span>
            <span className="text-xs text-slate-500">vs</span>
            <span className="text-xl font-black text-purple-300">{contraste?.kpis?.nota_ia_prom ?? 0}%</span>
            <span className={`ml-auto px-2 py-0.5 rounded-full text-[11px] font-black ${Math.abs(contraste?.kpis?.delta_nota_prom ?? 0) <= 5 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
              {(contraste?.kpis?.delta_nota_prom ?? 0) > 0 ? `+${contraste.kpis.delta_nota_prom}` : (contraste?.kpis?.delta_nota_prom ?? 0)} pts
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {Number(contraste?.kpis?.total_comparadas || 0).toLocaleString('es-CL')} comparadas ({Number(contraste?.kpis?.total_escaladas || 0).toLocaleString('es-CL')} escaladas)
          </div>
        </div>

        <div className="bg-[#141D2F] border border-[#283548] border-l-4 border-l-emerald-500 rounded-2xl p-4 shadow-lg">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Concordancia Global (±15 pts)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-400">{contraste?.kpis?.concordancia_global_pct ?? 0}%</span>
            <span className="text-[11px] text-slate-400">16 ítems: <strong className="text-slate-200">{contraste?.calibracion_insights?.concordancia_media_16 ?? 0}%</strong></span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Capa 4: <strong className="text-cyan-300">{contraste?.capa4_resumen?.capa1_gana ?? 0}</strong> Det · <strong className="text-purple-300">{contraste?.capa4_resumen?.capa3_gana ?? 0}</strong> IA
          </div>
        </div>

        <div className="bg-[#141D2F] border border-[#283548] border-l-4 border-l-rose-500 rounded-2xl p-4 shadow-lg">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Desvío Riesgos (FP / FN)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-400">{contraste?.kpis?.riesgo_fp_llamadas ?? 0} FP</span>
            <span className="text-slate-500">·</span>
            <span className="text-2xl font-black text-rose-400">{contraste?.kpis?.riesgo_fn_llamadas ?? 0} FN</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Concordancia media riesgos: <strong className="text-slate-200">{contraste?.calibracion_insights?.concordancia_media_riesgos ?? 0}%</strong>
          </div>
        </div>

        <div className="bg-[#141D2F] border border-[#283548] border-l-4 border-l-purple-500 rounded-2xl p-4 shadow-lg">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">COPA (CP) &amp; Motivos</div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-xl font-black text-indigo-300">{contraste?.kpis?.copa_concordancia_pct ?? 0}% <span className="text-[10px] font-semibold text-slate-400">COPA</span></span>
            <span className="text-xl font-black text-purple-300">{contraste?.kpis?.concordancia_motivos_pct ?? 0}% <span className="text-[10px] font-semibold text-slate-400">Motivos</span></span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Acuerdo exacto en {Number(contraste?.kpis?.copa_n || 0).toLocaleString('es-CL')} gestiones CP
          </div>
        </div>
      </div>

        <div className="space-y-5">
          {cargandoContraste ? (
            <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-10 text-center text-slate-400 text-sm">
              Calculando matriz de contraste Determinista vs IA...
            </div>
          ) : !contraste || (contraste.kpis?.total_comparadas || 0) === 0 ? (
            <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-8 text-center space-y-2">
              <div className="text-base font-bold text-white">Sin llamadas comparables con Pauta 16 Ítems en este rango</div>
              <p className="text-xs text-slate-400 max-w-xl mx-auto">
                {contraste?.kpis?.total_joined > 0
                  ? `Se encontraron ${contraste.kpis.total_joined} llamadas cruzadas con Capa 1, pero aún corresponden al formato anterior de 7 ítems.`
                  : 'No hay auditorías IA cruzadas con Capa 1 para los filtros seleccionados.'}
              </p>
            </div>
          ) : (() => {
            const fases = [
              { id: 'Apertura', title: 'Fase 1: Apertura & Legal', color: 'border-cyan-500/40', badge: 'text-cyan-300 bg-cyan-500/10' },
              { id: 'Contacto', title: 'Fase 2: Contacto & Trato', color: 'border-indigo-500/40', badge: 'text-indigo-300 bg-indigo-500/10' },
              { id: 'Negociación', title: 'Fase 3: Negociación & Deuda', color: 'border-amber-500/40', badge: 'text-amber-300 bg-amber-500/10' },
              { id: 'Cierre', title: 'Fase 4: Cierre & COPA', color: 'border-emerald-500/40', badge: 'text-emerald-300 bg-emerald-500/10' },
            ];
            const insights = contraste.calibracion_insights || {};
            const divergentesFiltrados = (contraste.divergentes || []).filter((d) => {
              if (contrasteVarSel) {
                const inItems = (d.items_discrepantes || []).includes(contrasteVarSel);
                const inRisks = (d.det_riesgos || []).includes(contrasteVarSel) || (d.ia_riesgos || []).includes(contrasteVarSel);
                const inMot = d.motivo_det === contrasteVarSel || d.motivo_ia === contrasteVarSel;
                if (!inItems && !inRisks && !inMot) return false;
              }
              if (contrasteFiltroDiv === 'riesgo') return d.risk_mismatch;
              if (contrasteFiltroDiv === 'delta20') return Math.abs(d.delta_nota) >= 20;
              return true;
            });

            return (
              <>
                {/* 3. Gráfico Comparativo 16 Variables de Calidad (Determinista vs IA) */}
                <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-5 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Comparativa Visual: Pauta de Calidad 16 Ítems (Determinista vs IA)</h3>
                      <p className="text-[11px] text-slate-400">Cumplimiento % por protocolo. Haz clic en cualquier mini-tarjeta inferior para filtrar llamadas discrepantes.</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-cyan-300"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Determinista (Capa 1)</span>
                      <span className="flex items-center gap-1.5 text-purple-300"><span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> Auditoría IA (Capa 3)</span>
                      <span className="text-amber-300">Δ pts sobre barra</span>
                    </div>
                  </div>
                  {renderDeltaBarChart(contraste.pauta_16 || [], { heightClass: 'h-64', angle: -32, bottom: 28, maxBarSize: 18 })}
                </div>

                {/* 4. Mini-tarjetas de las 4 Fases & 16 Protocolos (Estilo Módulo Calidad) */}
                <div className="space-y-4">
                  {fases.map((fase) => {
                    const items = (contraste.pauta_16 || []).filter((x) => x.fase === fase.id);
                    if (!items.length) return null;
                    return (
                      <div key={fase.id} className={`bg-[#141D2F] border ${fase.color} rounded-2xl p-4 shadow-lg`}>
                        <div className="flex items-center justify-between mb-3">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${fase.badge}`}>{fase.title}</span>
                          <span className="text-[11px] text-slate-400">{items.length} variables</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                          {items.map((item) => {
                            const selected = contrasteVarSel === item.key;
                            return (
                              <div
                                key={item.key}
                                onClick={() => { setContrasteVarSel(selected ? '' : item.key); setVarModalKey(item.key); }}
                                className={`p-3 rounded-xl bg-[#0B0F19] border transition-all cursor-pointer ${selected ? 'border-purple-400 ring-1 ring-purple-400/50' : 'border-[#283548] hover:border-slate-500'}`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <div>
                                    <div className="text-xs font-extrabold text-white leading-tight">{item.label}</div>
                                    <div className="text-[10px] font-mono text-slate-500">{item.key} · n={item.n}</div>
                                  </div>
                                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${item.concordancia_pct >= 85 ? 'bg-emerald-500/20 text-emerald-300' : item.concordancia_pct >= 70 ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'}`}>
                                    {item.concordancia_pct}%
                                  </span>
                                </div>

                                <div className="mt-2.5 space-y-1.5">
                                  <div>
                                    <div className="flex justify-between text-[10px] mb-0.5">
                                      <span className="text-cyan-300 font-bold">Det</span>
                                      <span className="text-cyan-200 font-black">{item.det_pct}%</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                      <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${Math.min(100, item.det_pct)}%` }} />
                                    </div>
                                  </div>
                                  <div>
                                    <div className="flex justify-between text-[10px] mb-0.5">
                                      <span className="text-purple-300 font-bold">IA</span>
                                      <span className="text-purple-200 font-black">{item.ia_pct}%</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                      <div className="h-full bg-purple-500 rounded-full" style={{ width: `${Math.min(100, item.ia_pct)}%` }} />
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-2 pt-2 border-t border-[#1E293B] flex items-center justify-between text-[10px]">
                                  <span className={`font-bold ${Math.abs(item.diff_pts) <= 5 ? 'text-slate-400' : item.diff_pts > 0 ? 'text-amber-400' : 'text-sky-400'}`}>
                                    Δ {item.diff_pts > 0 ? `+${item.diff_pts}` : item.diff_pts} pts
                                  </span>
                                  <span className="text-slate-400">
                                    <strong className="text-amber-300">{item.fp}</strong> FP · <strong className="text-sky-300">{item.fn}</strong> FN
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 5. Riesgos & Ley 19.628 (5 Variables: Gráfica + Mini-tarjetas) */}
                <div className="bg-[#141D2F] border border-rose-500/30 rounded-2xl p-4 shadow-lg space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Riesgos &amp; Ley 19.628 — 5 Variables (Det vs IA)</h3>
                      <p className="text-[11px] text-slate-400">Comparación de alertas legales y operativas entre reglas léxicas y detección contextual.</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-cyan-300"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Determinista</span>
                      <span className="flex items-center gap-1.5 text-purple-300"><span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> IA</span>
                    </div>
                  </div>
                  {renderDeltaBarChart(contraste.riesgos_5 || [], { heightClass: 'h-48', angle: 0, bottom: 5, maxBarSize: 24 })}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {(contraste.riesgos_5 || []).map((rk) => {
                      const selected = contrasteVarSel === rk.key;
                      return (
                        <div
                          key={rk.key}
                          onClick={() => { setContrasteVarSel(selected ? '' : rk.key); setVarModalKey(rk.key); }}
                          className={`p-3 rounded-xl bg-[#0B0F19] border transition-all cursor-pointer ${selected ? 'border-rose-400 ring-1 ring-rose-400/50' : 'border-[#283548] hover:border-rose-500/50'}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <div className="text-xs font-extrabold text-white">{rk.label}</div>
                              <div className="text-[10px] font-mono text-slate-500">{rk.key}</div>
                            </div>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${rk.concordancia_pct >= 90 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                              {rk.concordancia_pct}%
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-2 text-center">
                            <div className="p-1.5 rounded-lg bg-[#141D2F] border border-[#1E293B]">
                              <div className="text-[9px] text-cyan-300 font-bold uppercase">Det</div>
                              <div className="text-sm font-black text-white">{rk.det_q}</div>
                              <div className="text-[10px] text-slate-400">{rk.det_pct}%</div>
                            </div>
                            <div className="p-1.5 rounded-lg bg-[#141D2F] border border-[#1E293B]">
                              <div className="text-[9px] text-purple-300 font-bold uppercase">IA</div>
                              <div className="text-sm font-black text-white">{rk.ia_q}</div>
                              <div className="text-[10px] text-slate-400">{rk.ia_pct}%</div>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                            <span>FP: <strong className="text-amber-300">{rk.fp}</strong></span>
                            <span>FN: <strong className="text-rose-300">{rk.fn}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Motivos de No Pago (12 Variables: Gráfica + Tarjetas Det vs IA) */}
                <div className="bg-[#141D2F] border border-amber-500/30 rounded-2xl p-4 shadow-lg space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Motivos de No Pago — 12 Categorías (Det vs IA)</h3>
                      <p className="text-[11px] text-slate-400">Concordancia exacta: <strong className="text-purple-300">{contraste.kpis.concordancia_motivos_pct ?? 0}%</strong> sobre {contraste.kpis.total_comparadas} llamadas. Haz clic en una tarjeta para filtrar.</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-cyan-300"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Determinista</span>
                      <span className="flex items-center gap-1.5 text-purple-300"><span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> IA</span>
                    </div>
                  </div>
                  {renderDeltaBarChart(contraste.motivos_12 || [], { heightClass: 'h-56', angle: -28, bottom: 28, maxBarSize: 18 })}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                    {(contraste.motivos_12 || []).map((m) => {
                      const selected = contrasteVarSel === m.key;
                      return (
                        <div
                          key={m.key}
                          onClick={() => { setContrasteVarSel(selected ? '' : m.key); setVarModalKey(m.key); }}
                          className={`p-3 rounded-xl bg-[#0B0F19] border transition-all cursor-pointer ${selected ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-[#283548] hover:border-amber-500/50'}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <div className="text-xs font-extrabold text-white leading-tight">{m.label}</div>
                              <div className="text-[10px] font-mono text-slate-500">{m.key}</div>
                            </div>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${m.concordancia_pct >= 90 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                              {m.concordancia_pct}%
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-2 text-center">
                            <div className="p-1.5 rounded-lg bg-[#141D2F] border border-[#1E293B]">
                              <div className="text-[9px] text-cyan-300 font-bold uppercase">Det</div>
                              <div className="text-sm font-black text-white">{m.det_q}</div>
                              <div className="text-[10px] text-slate-400">{m.det_pct}%</div>
                            </div>
                            <div className="p-1.5 rounded-lg bg-[#141D2F] border border-[#1E293B]">
                              <div className="text-[9px] text-purple-300 font-bold uppercase">IA</div>
                              <div className="text-sm font-black text-white">{m.ia_q}</div>
                              <div className="text-[10px] text-slate-400">{m.ia_pct}%</div>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                            <span>FP: <strong className="text-amber-300">{m.fp}</strong></span>
                            <span>FN: <strong className="text-sky-300">{m.fn}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5b. Emociones 6 (Gráfica + Mini-tarjetas) */}
                {(contraste.emociones_6 || []).length > 0 && (
                  <div className="bg-[#141D2F] border border-violet-500/30 rounded-2xl p-4 shadow-lg space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">Emociones &amp; Empatía — 6 Variables (Det vs IA)</h3>
                        <p className="text-[11px] text-slate-400">Detección contextual de emociones del cliente y empatía del ejecutivo.</p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-bold">
                        <span className="flex items-center gap-1.5 text-cyan-300"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Determinista</span>
                        <span className="flex items-center gap-1.5 text-purple-300"><span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> IA</span>
                      </div>
                    </div>
                    {renderDeltaBarChart(contraste.emociones_6 || [], { heightClass: 'h-48', angle: 0, bottom: 5, maxBarSize: 24 })}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      {(contraste.emociones_6 || []).map((em) => (
                        <div
                          key={em.key}
                          onClick={() => { setContrasteVarSel(contrasteVarSel === em.key ? '' : em.key); setVarModalKey(em.key); }}
                          className={`p-3 rounded-xl bg-[#0B0F19] border transition-all cursor-pointer ${contrasteVarSel === em.key ? 'border-violet-400 ring-1 ring-violet-400/50' : 'border-[#283548] hover:border-violet-500/50'}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="text-xs font-extrabold text-white leading-tight">{em.label}</div>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${em.concordancia_pct >= 85 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                              {em.concordancia_pct}%
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px]">
                            <span className="text-cyan-300">Det: <strong>{em.det_q}</strong> ({em.det_pct}%)</span>
                            <span className="text-purple-300">IA: <strong>{em.ia_q}</strong> ({em.ia_pct}%)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5c. Capa 5: Solo Recomendaciones cuando el Determinista Falla */}
                {(contraste.mejoras_determinista || []).length > 0 && (
                  <div className="bg-[#141D2F] border border-amber-500/30 rounded-2xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#283548] bg-[#111827]/70 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold text-amber-300">🛠️ Capa 5 — Recomendaciones cuando el Modelo Determinista Falla (diccionarios.py)</h3>
                        <p className="text-[11px] text-slate-400">Solo muestra variables donde la IA verificada detectó fallos del Determinista, con la acción exacta para corregir diccionarios.py.</p>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400">{contraste.mejoras_determinista.length} variables con ajuste</span>
                    </div>
                    <div className="overflow-x-auto max-h-72 overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#0B0F19] text-slate-400 uppercase text-[10px] sticky top-0">
                          <tr>
                            <th className="px-3 py-2">Variable</th>
                            <th className="px-3 py-2">Bloque</th>
                            <th className="px-3 py-2">Acción Sugerida</th>
                            <th className="px-3 py-2 text-right">Casos (FP / FN)</th>
                            <th className="px-3 py-2">Indicaciones / Frases Detectadas</th>
                            <th className="px-3 py-2">Ejemplos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]">
                          {contraste.mejoras_determinista.map((m) => (
                            <tr key={m.variable} className="hover:bg-[#1A2438]/70">
                              <td className="px-3 py-2 font-extrabold text-white font-mono">{m.variable}</td>
                              <td className="px-3 py-2 text-slate-400">{m.bloque}</td>
                              <td className="px-3 py-2">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.fn >= m.fp ? 'bg-sky-500/20 text-sky-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                  {m.fn >= m.fp ? 'Agregar / Ampliar FN' : 'Acotar / Excluir FP'}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-slate-200">
                                {m.casos} <span className="text-[10px] text-slate-400 font-normal">({m.fp} FP · {m.fn} FN)</span>
                              </td>
                              <td className="px-3 py-2 text-[11px] text-slate-300 max-w-md">
                                {(m.sugerencias || []).join(' · ') || 'Revisar casos divergentes'}
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex flex-wrap gap-1">
                                  {(m.rowids || []).slice(0, 3).map((rid) => (
                                    <button
                                      key={rid}
                                      onClick={() => abrirFicha(rid)}
                                      className="px-1.5 py-0.5 rounded bg-[#0B0F19] border border-[#283548] hover:border-purple-400 text-[10px] text-purple-300 cursor-pointer font-mono"
                                    >
                                      #{rid}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 7. Ranking Completo de Calibración por Ejecutivo (Todas las Variables) + Cartera */}
                <div className="space-y-4">
                  <div className="bg-[#141D2F] border border-[#283548] rounded-2xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#283548] bg-[#111827]/70 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">Calibración por Ejecutivo — Todas las Variables (Mayor Desvío Det vs IA)</h3>
                        <p className="text-[11px] text-slate-400">Incluye Calidad QA, COPA, Riesgos, Motivos, Emociones, dictámenes de Capa 4 y las variables con mayor discrepancia por ejecutivo.</p>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400">{(contraste.por_ejecutivo || []).length} ejecutivos</span>
                    </div>
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#0B0F19] text-slate-400 uppercase text-[10px] sticky top-0">
                          <tr>
                            <th className="px-3 py-2.5">Ejecutivo</th>
                            <th className="px-3 py-2.5 text-right">N</th>
                            <th className="px-3 py-2.5 text-right">QA Det %</th>
                            <th className="px-3 py-2.5 text-right">QA IA %</th>
                            <th className="px-3 py-2.5 text-right">Δ QA</th>
                            <th className="px-3 py-2.5 text-right">Concord.</th>
                            <th className="px-3 py-2.5 text-right">COPA (Det/IA)</th>
                            <th className="px-3 py-2.5 text-right">Riesgos (Det/IA)</th>
                            <th className="px-3 py-2.5 text-right">Motivos %</th>
                            <th className="px-3 py-2.5 text-right">Emoc. (Det/IA)</th>
                            <th className="px-3 py-2.5 text-right">Capa 4 (C1/C3)</th>
                            <th className="px-3 py-2.5">Variables con Desvío</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]">
                          {(contraste.por_ejecutivo || []).map((ej) => (
                            <tr key={ej.ejecutivo} className="hover:bg-[#1A2438]/70">
                              <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">{ej.ejecutivo}</td>
                              <td className="px-3 py-2 text-right text-slate-400">{ej.n}</td>
                              <td className="px-3 py-2 text-right font-bold text-cyan-300">{ej.nota_det}%</td>
                              <td className="px-3 py-2 text-right font-bold text-purple-300">{ej.nota_ia}%</td>
                              <td className={`px-3 py-2 text-right font-black ${Math.abs(ej.delta_nota) >= 20 ? 'text-rose-400' : 'text-amber-300'}`}>
                                {ej.delta_nota > 0 ? `+${ej.delta_nota}` : ej.delta_nota}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-300">{ej.concordancia_pct}%</td>
                              <td className="px-3 py-2 text-right text-[11px] whitespace-nowrap">
                                {ej.copa_n > 0 ? (
                                  <span><span className="text-cyan-300">{ej.copa_det_pct}%</span> / <span className="text-purple-300">{ej.copa_ia_pct}%</span></span>
                                ) : <span className="text-slate-500">—</span>}
                              </td>
                              <td className="px-3 py-2 text-right text-[11px] whitespace-nowrap">
                                <span className="text-cyan-300">{ej.riesgo_det_q}</span> / <span className="text-purple-300">{ej.riesgo_ia_q}</span>
                                <span className="text-slate-500 ml-1">({ej.riesgo_fp}FP/{ej.riesgo_fn}FN)</span>
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-purple-300">{ej.motivo_concord_pct}%</td>
                              <td className="px-3 py-2 text-right text-[11px] whitespace-nowrap">
                                <span className="text-cyan-300">{ej.emocion_det_q}</span> / <span className="text-purple-300">{ej.emocion_ia_q}</span>
                              </td>
                              <td className="px-3 py-2 text-right text-[11px] whitespace-nowrap">
                                <span className="text-cyan-300">{ej.capa1_gana}</span> / <span className="text-purple-300">{ej.capa3_gana}</span>
                              </td>
                              <td className="px-3 py-2 text-[11px] text-slate-300 max-w-xs truncate" title={(ej.top_vars_discrepantes || []).join(', ')}>
                                {(ej.top_vars_discrepantes || []).join(', ') || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-[#141D2F] border border-[#283548] rounded-2xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#283548] bg-[#111827]/70">
                      <h3 className="text-sm font-extrabold text-white">Desvío por Cartera</h3>
                      <p className="text-[11px] text-slate-400">Calibración por empresa mandante.</p>
                    </div>
                    <div className="overflow-x-auto max-h-64 overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#0B0F19] text-slate-400 uppercase text-[10px] sticky top-0">
                          <tr>
                            <th className="px-3 py-2">Cartera</th>
                            <th className="px-3 py-2 text-right">N</th>
                            <th className="px-3 py-2 text-right">Det %</th>
                            <th className="px-3 py-2 text-right">IA %</th>
                            <th className="px-3 py-2 text-right">Δ</th>
                            <th className="px-3 py-2 text-right">Concord. %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]">
                          {(contraste.por_empresa || []).map((em) => (
                            <tr key={em.empresa} className="hover:bg-[#1A2438]/70">
                              <td className="px-3 py-2 font-semibold text-white">{em.empresa}</td>
                              <td className="px-3 py-2 text-right text-slate-400">{em.n}</td>
                              <td className="px-3 py-2 text-right text-cyan-300">{em.nota_det}%</td>
                              <td className="px-3 py-2 text-right text-purple-300">{em.nota_ia}%</td>
                              <td className="px-3 py-2 text-right font-bold text-amber-300">{em.delta_nota > 0 ? `+${em.delta_nota}` : em.delta_nota}</td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-300">{em.concordancia_pct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* 8. Bandeja Interactiva de Casos Divergentes */}
                <div className="bg-[#141D2F] border border-[#283548] rounded-2xl shadow-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#283548] bg-[#111827]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">
                        Casos con Mayor Divergencia ({divergentesFiltrados.length})
                      </h3>
                      <p className="text-[11px] text-slate-400">Haz clic en cualquier llamada para abrir el expediente 360° y la transcripción.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'todos', label: 'Todos' },
                        { id: 'riesgo', label: 'Desvío Riesgo' },
                        { id: 'delta20', label: '|Δ Nota| ≥ 20 pts' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setContrasteFiltroDiv(f.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${contrasteFiltroDiv === f.id ? 'bg-purple-500/25 text-purple-200 border-purple-400/50' : 'bg-[#0B0F19] text-slate-400 border-[#283548]'}`}
                        >
                          {f.label}
                        </button>
                      ))}
                      {contrasteVarSel && (
                        <button
                          onClick={() => setContrasteVarSel('')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/50 cursor-pointer"
                        >
                          ✕ Variable: {contrasteVarSel}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#0B0F19] text-slate-400 uppercase text-[10px] sticky top-0">
                        <tr>
                          <th className="px-3 py-2.5">Fecha</th>
                          <th className="px-3 py-2.5">Ejecutivo</th>
                          <th className="px-3 py-2.5">Emp / Cont</th>
                          <th className="px-3 py-2.5 text-right">Det %</th>
                          <th className="px-3 py-2.5 text-right">IA %</th>
                          <th className="px-3 py-2.5 text-right">Δ</th>
                          <th className="px-3 py-2.5">Riesgos (Det vs IA)</th>
                          <th className="px-3 py-2.5">Motivo (Det vs IA)</th>
                          <th className="px-3 py-2.5">Ítems Discrepantes</th>
                          <th className="px-3 py-2.5">Dictamen Capa 4</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B]">
                        {divergentesFiltrados.map((d) => (
                          <tr
                            key={d.rowid_transcripcion}
                            onClick={() => abrirFicha(d.rowid_transcripcion)}
                            className="hover:bg-[#1E293B]/80 cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-2 font-mono text-slate-300">{d.fecha_gestion}</td>
                            <td className="px-3 py-2 font-semibold text-white">{d.nombre_ejecutivo}</td>
                            <td className="px-3 py-2 text-slate-400">{d.empresa} · {d.codigo_contacto}</td>
                            <td className="px-3 py-2 text-right font-bold text-cyan-300">{d.nota_det}%</td>
                            <td className="px-3 py-2 text-right font-bold text-purple-300">{d.nota_ia}%</td>
                            <td className={`px-3 py-2 text-right font-black ${d.delta_nota > 0 ? 'text-amber-400' : 'text-indigo-400'}`}>
                              {d.delta_nota > 0 ? `+${d.delta_nota}` : d.delta_nota}
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <span className="text-cyan-300">{d.det_riesgos?.length ? d.det_riesgos.join(', ') : '—'}</span>
                              <span className="mx-1 text-slate-500">vs</span>
                              <span className="text-purple-300">{d.ia_riesgos?.length ? d.ia_riesgos.join(', ') : '—'}</span>
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <span className="text-cyan-300">{d.motivo_det}</span>
                              <span className="mx-1 text-slate-500">vs</span>
                              <span className="text-purple-300">{d.motivo_ia}</span>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-300 max-w-xs truncate" title={(d.items_discrepantes || []).join(', ')}>
                              {(d.items_discrepantes || []).join(', ') || '—'}
                            </td>
                            <td className="px-3 py-2 text-[11px] max-w-sm">
                              {(d.capa4_dictamen || []).length > 0 ? (
                                <div className="space-y-0.5">
                                  {(d.capa4_dictamen || []).slice(0, 2).map((c, idx) => (
                                    <div key={idx} className="truncate" title={`${c.variable}: ${c.ganador} — ${c.razon}${c.ajuste_determinista && c.ajuste_determinista !== 'OK' ? ' | Ajuste: ' + c.ajuste_determinista : ''}`}>
                                      <span className={`font-bold ${c.ganador === 'CAPA_3' ? 'text-purple-300' : c.ganador === 'CAPA_1' ? 'text-cyan-300' : 'text-slate-400'}`}>
                                        {c.variable}→{c.ganador}
                                      </span>
                                      <span className="text-slate-400 ml-1">{c.razon}</span>
                                      {c.ajuste_determinista && c.ajuste_determinista !== 'OK' && (
                                        <span className="text-amber-300 ml-1">({c.ajuste_determinista})</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : <span className="text-slate-500">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      {/* ========================================================================= */}
      {/* MODAL DE DETALLE POR VARIABLE (POR QUÉ DE LAS DIFERENCIAS)               */}
      {/* ========================================================================= */}
      {varModalKey && contraste && createPortal((() => {
        const allVars = [
          ...(contraste.pauta_16 || []),
          ...(contraste.riesgos_5 || []),
          ...(contraste.motivos_12 || []),
          ...(contraste.emociones_6 || [])
        ];
        const meta = allVars.find((v) => v.key === varModalKey) || { key: varModalKey, label: varModalKey };
        const detVar = (contraste.detalle_por_variable || {})[varModalKey] || { capa1_gana: 0, capa3_gana: 0, ambiguo: 0, casos: [] };
        const mejoraVar = (contraste.mejoras_determinista || []).find((m) => m.variable === varModalKey);

        return (
          <div className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md">
            <div className="bg-[#141D2F] border border-purple-500/40 rounded-3xl w-full max-w-4xl max-h-[88vh] overflow-hidden shadow-2xl flex flex-col">
              <div className="px-6 py-4 border-b border-[#283548] bg-[#111827] flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-mono font-bold">{meta.key}</span>
                    {meta.fase && <span className="text-[11px] text-slate-400">{meta.fase}</span>}
                  </div>
                  <h3 className="text-lg font-extrabold text-white mt-0.5">{meta.label} — Por qué de las diferencias (Det vs IA)</h3>
                </div>
                <button
                  onClick={() => setVarModalKey(null)}
                  className="px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] hover:border-rose-400 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  ✕ Cerrar
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {/* Resumen Comparativo */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="p-3 rounded-xl bg-[#0B0F19] border border-[#283548]">
                    <div className="text-[10px] text-cyan-300 font-bold uppercase">Determinista</div>
                    <div className="text-xl font-black text-white">{meta.det_pct ?? 0}%</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B0F19] border border-[#283548]">
                    <div className="text-[10px] text-purple-300 font-bold uppercase">Auditoría IA</div>
                    <div className="text-xl font-black text-white">{meta.ia_pct ?? 0}%</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B0F19] border border-[#283548]">
                    <div className="text-[10px] text-emerald-300 font-bold uppercase">Concordancia</div>
                    <div className="text-xl font-black text-emerald-400">{meta.concordancia_pct ?? 0}%</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B0F19] border border-[#283548]">
                    <div className="text-[10px] text-amber-300 font-bold uppercase">FP / FN</div>
                    <div className="text-sm font-black text-white mt-1">
                      <span className="text-amber-300">{meta.fp ?? 0} FP</span> · <span className="text-sky-300">{meta.fn ?? 0} FN</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B0F19] border border-[#283548]">
                    <div className="text-[10px] text-indigo-300 font-bold uppercase">Árbitro Capa 4 (Quién Acertó)</div>
                    <div className="text-xs font-black text-white mt-1">
                      <span className="text-cyan-300">Det: {detVar.capa1_gana}</span> · <span className="text-purple-300">IA: {detVar.capa3_gana}</span>
                      {detVar.ambiguo > 0 && <span className="text-slate-400"> · Amb: {detVar.ambiguo}</span>}
                    </div>
                  </div>
                </div>

                {/* Recomendación de mejora para Determinista */}
                {mejoraVar && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                    <div className="text-xs font-extrabold text-amber-300">🛠️ Recomendación Capa 4 para diccionarios.py ({mejoraVar.tipo})</div>
                    <div className="text-xs text-slate-200">{(mejoraVar.sugerencias || []).join(' · ')}</div>
                  </div>
                )}

                {/* Listado de Casos Discrepantes */}
                <div className="bg-[#0B0F19] border border-[#283548] rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#283548] text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>Casos con Discrepancia en {meta.key} ({detVar.casos.length})</span>
                    <span className="text-[11px] font-normal text-slate-400">Clic en &quot;Ver 360°&quot; para abrir la transcripción</span>
                  </div>
                  {detVar.casos.length === 0 ? (
                    <div className="p-6 text-center text-xs text-emerald-400">
                      Sin discrepancias registradas en {meta.key} para este período.
                    </div>
                  ) : (
                    <div className="max-h-96 overflow-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-[#141D2F] text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-[#283548]">
                          <tr>
                            <th className="px-3 py-2.5 whitespace-nowrap">Caso / Fecha</th>
                            <th className="px-3 py-2.5">Ejecutivo / Cartera</th>
                            <th className="px-2.5 py-2.5 text-center w-14">Det</th>
                            <th className="px-2.5 py-2.5 text-center w-14">IA</th>
                            <th className="px-3 py-2.5 text-center whitespace-nowrap">Veredicto</th>
                            <th className="px-3 py-2.5">Evidencia y Ajuste</th>
                            <th className="px-3 py-2.5 text-right w-24">Detalle</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]">
                          {detVar.casos.map((c) => (
                            <tr key={`${c.rowid_transcripcion}-${c.det}-${c.ia}`} className="hover:bg-[#141D2F]/80 transition-colors align-top">
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <div className="font-mono font-bold text-slate-200">#{c.rowid_transcripcion}</div>
                                <div className="text-[10px] font-mono text-slate-500">{c.fecha_gestion}</div>
                              </td>
                              <td className="px-3 py-2.5 min-w-[150px]">
                                <div className="font-bold text-white leading-tight">{c.nombre_ejecutivo}</div>
                                <div className="text-[10px] text-slate-400 mt-0.5">{c.empresa} · <span className="font-mono text-slate-300">{c.codigo_contacto}</span></div>
                              </td>
                              <td className="px-2.5 py-2.5 text-center">
                                <span
                                  title={`Determinista: ${c.det === 1 ? 'Sí' : 'No'}`}
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black ${
                                    c.det === 1
                                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                      : 'bg-slate-800/80 text-slate-500 border border-slate-700/60'
                                  }`}
                                >
                                  {c.det === 1 ? '✓' : '✕'}
                                </span>
                              </td>
                              <td className="px-2.5 py-2.5 text-center">
                                <span
                                  title={`IA: ${c.ia === 1 ? 'Sí' : 'No'}`}
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black ${
                                    c.ia === 1
                                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                                      : 'bg-slate-800/80 text-slate-500 border border-slate-700/60'
                                  }`}
                                >
                                  {c.ia === 1 ? '✓' : '✕'}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                    c.ganador === 'CAPA_3'
                                      ? 'bg-purple-500/25 text-purple-200 border border-purple-500/30'
                                      : c.ganador === 'CAPA_1'
                                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/30'
                                        : 'bg-slate-700/70 text-slate-300'
                                  }`}
                                >
                                  {c.ganador === 'CAPA_3' ? 'Acertó IA' : c.ganador === 'CAPA_1' ? 'Acertó Det' : c.ganador === 'AMBIGUO' ? 'Ambiguo' : 'Pendiente'}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-[11px] text-slate-300 min-w-[220px]">
                                {c.razon ? (
                                  <div className="space-y-1">
                                    <div>{c.razon}</div>
                                    {c.ajuste_determinista && c.ajuste_determinista !== 'OK' && (
                                      <div className="inline-block px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px]">
                                        {c.ajuste_determinista}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-500">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                <button
                                  onClick={() => abrirFicha(c.rowid_transcripcion)}
                                  className="px-2.5 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-[11px] font-bold cursor-pointer transition-colors"
                                >
                                  Ver 360°
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })(), document.body)}

      {/* ========================================================================= */}
      {/* MODAL / DRAWER DE FICHA 360° DE AUDITORÍA IA                              */}
      {/* ========================================================================= */}
      {modalRowId && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#141d2f]/85 backdrop-blur-md border border-purple-500/40 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl relative flex flex-col">
            
            {/* MODAL HEADER */}
            <div className="sticky top-0 bg-[#141d2f]/90 backdrop-blur-md backdrop-blur-md px-6 py-5 border-b border-white/10 flex justify-between items-center z-10">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center  p-2.5 bg-purple-500/10 rounded-2xl text-purple-400"><AppleEmoji emoji="🧠" className="w-6 h-6" /></span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-purple-400">
                      EXPEDIENTE DE AUDITORÍA SEMÁNTICA
                    </span>
                    <span className="text-[10px] font-mono text-gray-500 font-bold">
                      CASO #{modalRowId}
                    </span>
                  </div>
                  <div className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <span>{detalleFicha?.nombre_ejecutivo || 'Cargando...'}</span>
                    <span className="text-xs text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded font-bold">
                      {detalleFicha?.empresa || ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={copiarFeedback}
                  className="bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/40 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5"
                  title="Copiar informe completo al portapapeles"
                >
                  <span>{copiadoFeedback ? '✓ Copiado' : '📋 Copiar'}</span>
                </button>
                <button
                  onClick={cerrarFicha}
                  className="w-9 h-9 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white flex items-center justify-center text-sm font-black transition-all"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* MODAL BODY */}
            {cargandoDetalle ? (
              <div className="py-20 text-center text-gray-500">
                <div className="animate-spin text-3xl mb-3">⏳</div>
                <div className="text-xs font-bold uppercase tracking-wider">Cargando expediente 360° desde base de datos...</div>
              </div>
            ) : detalleFicha && (
              <div className="p-6 sm:p-8 space-y-6">
                
                {/* 1. METADATOS BÁSICOS */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-xs font-mono">
                  <div>
                    <span className="text-[9px] font-black uppercase text-gray-500 block">Teléfono</span>
                    <span className="text-white font-bold">{detalleFicha.telefono}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-gray-500 block">RUT Cliente</span>
                    <span className="text-white font-bold">{detalleFicha.rut_cliente || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-gray-500 block">Fecha Gestión</span>
                    <span className="text-white font-bold">{detalleFicha.fecha_gestion} {detalleFicha.hora_gestion ? `(${detalleFicha.hora_gestion})` : ''}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-gray-500 block">Duración Audio</span>
                    <span className="text-purple-400 font-bold">{detalleFicha.duracion_audio}</span>
                  </div>
                </div>

                {/* 2. RESUMEN EJECUTIVO (EL CORAZÓN DE LA LLAMADA) */}
                <div className="bg-gradient-to-r from-purple-950/30 to-blue-950/20 border-l-4 border-purple-500 p-5 rounded-r-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">
                      RESUMEN EJECUTIVO DE LA CONVERSACIÓN
                    </span>
                    <span className="text-[9px] text-gray-500 font-mono">Generado por Qwen 2.5 7B</span>
                  </div>
                  <p className="text-sm text-gray-200 leading-relaxed font-medium">
                    "{detalleFicha.resumen_ejecutivo}"
                  </p>
                </div>

                {/* 3. NEGOCIACIÓN & MOTIVO DE NO PAGO (2 COLUMNAS) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  {/* BLOQUE NEGOCIACIÓN */}
                  <div className="bg-[#0B0F19] p-5 rounded-2xl border border-white/10 space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <AppleEmoji emoji="🤝" className="w-4 h-4" /> Estado de la Negociación
                    </div>
                    <div className="flex items-center gap-2">
                      <span 
                        className="px-3 py-1 rounded-xl text-xs font-black uppercase border"
                        style={{
                          color: COLORES_ACUERDO[detalleFicha.estado_acuerdo] || '#94a3b8',
                          backgroundColor: `${COLORES_ACUERDO[detalleFicha.estado_acuerdo] || '#94a3b8'}20`,
                          borderColor: `${COLORES_ACUERDO[detalleFicha.estado_acuerdo] || '#94a3b8'}50`
                        }}
                      >
                        {LABELS_ACUERDO[detalleFicha.estado_acuerdo] || detalleFicha.estado_acuerdo}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs font-mono pt-1">
                      <div className="flex justify-between py-1 border-b border-white/10">
                        <span className="text-gray-500">Fecha Compromiso:</span>
                        <span className="text-white font-bold">{detalleFicha.fecha_compromiso || 'No aplica'}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-white/10">
                        <span className="text-gray-500">Monto Acordado:</span>
                        <span className="text-white font-bold">{detalleFicha.monto_comprometido || 'No aplica'}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-white/10">
                        <span className="text-gray-500">Canal de Pago:</span>
                        <span className="text-white font-bold">{detalleFicha.canal_pago || 'No especificado'}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-gray-500">Postura Cliente:</span>
                        <span className="text-cyan-400 font-bold">{detalleFicha.postura_cliente || 'No informada'}</span>
                      </div>
                    </div>
                  </div>

                  {/* BLOQUE MOTIVO DE NO PAGO */}
                  <div className="bg-[#0B0F19] p-5 rounded-2xl border border-white/10 space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <AppleEmoji emoji="🎯" className="w-4 h-4" /> Motivo de No Pago (Taxonomía TOK3M)
                    </div>
                    <div>
                      <span className="px-3 py-1 rounded-xl text-xs font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        [{detalleFicha.motivo_categoria || 'SIN_OBJECION'}]
                      </span>
                    </div>
                    {detalleFicha.motivo_detalle && (
                      <p className="text-xs text-gray-300 font-medium">
                        {detalleFicha.motivo_detalle}
                      </p>
                    )}
                    {detalleFicha.motivo_cita && detalleFicha.motivo_cita !== 'No aplica' && (
                      <div className="bg-gray-900/80 p-2.5 rounded-xl border-l-2 border-amber-400 text-[11px] text-gray-400 italic">
                        💬 Evidencia textual: "{detalleFicha.motivo_cita}"
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. PAUTA DE CALIDAD OBJETIVA (CHECKLIST 7 ÍTEMS) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                      <AppleEmoji emoji="⚖️" className="w-4 h-4" /> Pauta de Calidad Objetiva (Checklist 7 Ítems con Citas)
                    </h3>
                    <div className="text-xs font-mono font-black text-white bg-cyan-500/10 border border-cyan-500/30 px-3 py-1 rounded-xl">
                      Nota Final: {detalleFicha.nota_calidad_ia}% ({detalleFicha.puntos_obtenidos}/{detalleFicha.puntos_maximos} pts)
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {detalleFicha.checklist && Object.keys(detalleFicha.checklist).length > 0 ? (
                      Object.entries(detalleFicha.checklist).map(([key, item]) => {
                        const cumple = item.cumple === true;
                        const label = NOMBRES_ITEMS_CHECKLIST[key] || key.replace(/_/g, ' ').toUpperCase();
                        return (
                          <div 
                            key={key} 
                            className={`p-3.5 rounded-2xl border transition-all ${
                              cumple 
                                ? 'bg-[#0B0F19]/80 border-emerald-950/80' 
                                : 'bg-red-950/15 border-red-900/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm">{cumple ? '✅' : '❌'}</span>
                                  <span className="text-xs font-black text-white">{label}</span>
                                </div>
                                <div className="text-[11px] text-gray-300 font-medium pl-6">
                                  {item.evaluacion || ''}
                                </div>
                                {item.cita && item.cita !== 'No aplica' && (
                                  <div className="text-[10px] text-gray-400 italic pl-6 pt-0.5">
                                    └─ Cita textual: "{item.cita}"
                                  </div>
                                )}
                              </div>
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border shrink-0 ${
                                cumple 
                                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' 
                                  : 'bg-red-500/15 text-red-400 border-red-500/30'
                              }`}>
                                {cumple ? 'Cumple (1 pt)' : 'Reprobado (0 pt)'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-xs text-gray-500 italic p-4 text-center">
                        No se detallaron ítems de checklist en esta llamada.
                      </div>
                    )}
                  </div>
                </div>

                {/* 5. COMPLIANCE & RIESGO LEGAL */}
                <div className={`p-4 rounded-2xl border ${
                  detalleFicha.infraccion_ley === 1 
                    ? 'bg-red-950/20 border-red-600/50' 
                    : 'bg-[#0B0F19] border-gray-800'
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                      <AppleEmoji emoji="⚖️" className="w-4 h-4" /> Compliance Legal & Ley de Cobranzas Extrajudiciales
                    </span>
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${
                      detalleFicha.infraccion_ley === 1 
                        ? 'bg-red-500 text-white border-red-400' 
                        : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    }`}>
                      {detalleFicha.infraccion_ley === 1 ? '⚠️ Infracción Detectada' : '✓ Conforme a la Ley'}
                    </span>
                  </div>
                  <div className="text-xs text-gray-300 mt-2 space-y-1">
                    <div>
                      <span className="text-gray-500 font-bold">Tipo de Riesgo: </span>
                      <span className="text-white font-bold">{detalleFicha.tipo_riesgo || 'Ninguno'}</span>
                    </div>
                    {detalleFicha.observacion_compliance && (
                      <p className="text-[11px] text-gray-400 leading-relaxed pt-1">
                        {detalleFicha.observacion_compliance}
                      </p>
                    )}
                  </div>
                </div>

                {/* 6. JUSTIFICACIÓN IA & PLAN DE COACHING PEDAGÓGICO */}
                <div className="bg-purple-950/20 border border-purple-500/30 p-5 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center "><AppleEmoji emoji="💡" className="w-5 h-5" /></span>
                    <h4 className="text-xs font-black uppercase tracking-wider text-purple-400">
                      Plan de Coaching Pedagógico & Feedback para el Supervisor
                    </h4>
                  </div>
                  <p className="text-xs text-purple-100 leading-relaxed font-medium">
                    {detalleFicha.justificacion_ia || 'Sin justificación de coaching generada.'}
                  </p>
                </div>

                {/* 7. TRANSCRIPCIÓN COMPLETA (ACORDEÓN) */}
                <div className="border border-white/10 rounded-2xl overflow-hidden">
                  <button
                    onClick={() => setMostrarTranscripcion(!mostrarTranscripcion)}
                    className="w-full bg-[#0B0F19] hover:bg-gray-800/80 p-4 flex justify-between items-center text-xs font-black uppercase tracking-wider text-gray-300 transition-colors"
                  >
                    <span>📜 Transcripción Completa del Audio ({detalleFicha.duracion_audio})</span>
                    <span>{mostrarTranscripcion ? '▲ Ocultar' : '▼ Ver Texto Completo'}</span>
                  </button>
                  {mostrarTranscripcion && (
                    <div className="p-5 bg-gray-950/80 text-xs text-gray-300 font-mono leading-relaxed max-h-72 overflow-y-auto whitespace-pre-wrap border-t border-white/10">
                      {detalleFicha.texto_transcripcion || 'Transcripción no disponible en base de datos.'}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* MODAL FOOTER */}
            <div className="sticky bottom-0 bg-[#141d2f]/90 backdrop-blur-md backdrop-blur-md px-6 py-4 border-t border-white/10 flex justify-end items-center gap-3">
              <button
                onClick={copiarFeedback}
                className="bg-purple-600 hover:bg-purple-500 text-white font-black px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-purple-600/30"
              >
                {copiadoFeedback ? '✓ Copiado al portapapeles' : 'Copiar Feedback para Supervisor'}
              </button>
              <button
                onClick={cerrarFicha}
                className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-black px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default AuditoriaIA;

