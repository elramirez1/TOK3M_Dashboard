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
  CartesianGrid
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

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
  const [activeTab, setActiveTab] = useState('alertas'); // 'alertas' | 'acuerdos' | 'explorador'
  const [resumen, setResumen] = useState(null);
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

  useEffect(() => {
    fetchResumen();
  }, [fetchResumen]);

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
    setModalRowId(rowid);
    setCargandoDetalle(true);
    setMostrarTranscripcion(false);
    setCopiadoFeedback(false);
    try {
      const res = await api.get(`/ia/llamada/${rowid}`);
      setDetalleFicha(res.data);
    } catch (err) {
      alert('Error cargando expediente 360°: ' + (err.response?.data?.error || err.message));
      setModalRowId(null);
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
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-300 border border-rose-500/30">
                <AppleEmoji emoji="🚨" size={14} /> Foco en Alertas, Brechas &amp; Caja Negra
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                Qwen 2.5 · Evaluadas: {Number(kpis.llamadas_evaluadas || 0).toLocaleString('es-CL')}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                Breves omitidas: {Number(kpis.llamadas_breves || 0).toLocaleString('es-CL')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Auditoría Semántica IA: Pauta 7 Ítems, Alertas &amp; Coaching
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Prioriza incumplimientos legales, fallos en la pauta objetiva de 7 ítems y discrepancias detectadas por el LLM sobre transcripciones reales.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'alertas', label: 'Alertas & Pauta 7', emoji: '🚨' },
                { id: 'acuerdos', label: 'Acuerdos & Motivos', emoji: '📊' },
                { id: 'explorador', label: 'Todas las Llamadas', emoji: '📋' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === t.id
                      ? 'bg-purple-500/25 text-purple-200 border border-purple-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <AppleEmoji emoji={t.emoji} size={13} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={handleExportCsv}
              disabled={llamadas.length === 0}
              className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 border border-[#283548] font-bold px-3 py-2 rounded-xl text-xs transition-all disabled:opacity-40"
            >
              CSV
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingPdf || totalAuditadas === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-500/20 transition-all disabled:opacity-40"
            >
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* 4 MACRO KPIS ORIENTADOS A RIESGO Y BRECHA */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => { setFiltroRapido('alertas'); setActiveTab('alertas'); }}
          className="cursor-pointer bg-[#141D2F] border border-rose-500/35 hover:border-rose-400 rounded-2xl p-4 shadow-lg transition-all"
        >
          <div className="flex justify-between items-center text-xs font-bold text-rose-300">
            <span>LLAMADAS CON HALLAZGO</span>
            <AppleEmoji emoji="🚨" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-400 font-mono">
              {Number(kpis.llamadas_con_alerta || 0).toLocaleString('es-CL')}
            </span>
            <span className="text-xs font-bold text-rose-300 bg-rose-500/15 px-2 py-0.5 rounded-md">
              {kpis.tasa_hallazgos || 0}% evaluadas
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Infracción legal, riesgo o nota IA &lt; 70%</p>
        </div>

        <div
          onClick={() => { setFiltroRapido('riesgo'); setActiveTab('alertas'); }}
          className="cursor-pointer bg-[#141D2F] border border-red-500/30 hover:border-red-400 rounded-2xl p-4 shadow-lg transition-all"
        >
          <div className="flex justify-between items-center text-xs font-bold text-red-300">
            <span>ALERTAS COMPLIANCE / LEY</span>
            <AppleEmoji emoji="⚖️" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-red-400 font-mono">
              {Number(kpis.alertas_compliance || 0).toLocaleString('es-CL')}
            </span>
            <span className="text-xs font-bold text-red-300 bg-red-500/15 px-2 py-0.5 rounded-md">
              {kpis.tasa_alertas || 0}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Riesgos SERNAC / privacidad / hostilidad</p>
        </div>

        <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-4 shadow-lg">
          <div className="flex justify-between items-center text-xs font-bold text-cyan-300">
            <span>NOTA PAUTA 7 ÍTEMS (IA)</span>
            <AppleEmoji emoji="📋" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-cyan-300 font-mono">{kpis.calidad_promedio_ia || 0}%</span>
            {worstPautaItem && (
              <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md truncate">
                Peor: {worstPautaItem.short} ({worstPautaItem.fallo_pct}% falla)
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Promedio sobre {Number(kpis.llamadas_evaluadas || 0).toLocaleString('es-CL')} llamadas sustantivas</p>
        </div>

        <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-4 shadow-lg">
          <div className="flex justify-between items-center text-xs font-bold text-emerald-300">
            <span>ACUERDOS FIRMES &amp; GPU</span>
            <AppleEmoji emoji="🤝" size={16} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-400 font-mono">{kpis.tasa_compromisos_firmes || 0}%</span>
            <span className="text-xs font-bold text-slate-300">({Number(kpis.compromisos_firmes || 0).toLocaleString('es-CL')} firmes)</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Inferencia promedio: {kpis.tiempo_promedio_inferencia || 0}s / llamada</p>
        </div>
      </div>

      {/* CASO VACÍO: SI NO HAY AUDITORÍAS EN ESTE PERÍODO */}
      {totalAuditadas === 0 && !cargando && (
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-dashed border-purple-500/40 rounded-3xl p-10 text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 rounded-3xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-3xl flex items-center justify-center mx-auto">
            🧠
          </div>
          <h2 className="text-lg font-black uppercase tracking-wider text-white">
            No hay auditorías IA registradas para los filtros seleccionados
          </h2>
          <p className="text-xs text-gray-400 max-w-xl mx-auto">
            Para auditar llamadas con el modelo neuronal local Qwen 2.5 7B, dirígete al módulo <strong className="text-purple-300">PIPELINE CORE</strong> y activa la <strong className="text-purple-300">Etapa 7: Auditoría Semántica IA</strong>. El motor procesará automáticamente todas las llamadas pendientes con checkpointing total.
          </p>
          {onNavigateToPipeline && (
            <button
              onClick={onNavigateToPipeline}
              className="bg-purple-600 hover:bg-purple-500 text-white font-black px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all shadow-lg shadow-purple-600/30"
            >
              Ir a Pipeline Core ►
            </button>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: ALERTAS, BRECHAS & RESUMEN PAUTA 7 ÍTEMS                         */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'alertas' && totalAuditadas > 0 && (
        <div className="space-y-6">

          {/* BLOQUE 1: RESUMEN PAUTA OBJETIVA DE 7 ÍTEMS */}
          <div ref={pautaRef} className="rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <AppleEmoji emoji="📊" size={16} />
                  Resumen Pauta Objetiva de 7 Ítems (Cumplimiento vs Falla)
                </h3>
                <p className="text-xs text-slate-400">
                  Haz clic en cualquier ítem para filtrar abajo las llamadas donde el ejecutivo lo incumplió.
                </p>
              </div>
              {falloItemSel && (
                <button
                  onClick={() => setFalloItemSel('')}
                  className="px-3 py-1 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-bold cursor-pointer"
                >
                  ✕ Quitar filtro: {falloItemLabel}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
              {pauta7.map((it) => {
                const active = falloItemSel === it.key;
                const crit = it.fallo_pct >= 40;
                const warn = it.fallo_pct >= 20 && it.fallo_pct < 40;
                return (
                  <button
                    key={it.key}
                    onClick={() => setFalloItemSel(active ? '' : it.key)}
                    className={`text-left p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-rose-500/20 border-rose-400 ring-1 ring-rose-400 shadow-lg'
                        : crit
                        ? 'bg-rose-950/25 border-rose-500/35 hover:border-rose-400'
                        : warn
                        ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-400'
                        : 'bg-[#0B0F19]/80 border-[#283548] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold text-white leading-snug">{it.label}</div>
                    <div>
                      <div className="flex items-baseline justify-between">
                        <span className={`text-xl font-black font-mono ${crit ? 'text-rose-400' : warn ? 'text-amber-300' : 'text-emerald-400'}`}>
                          {it.cumplimiento_pct}%
                        </span>
                        <span className="text-[10px] font-mono font-bold text-rose-300">
                          {it.fallo_pct}% falla
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1.5">
                        <div
                          className={`h-full rounded-full ${crit ? 'bg-rose-500' : warn ? 'bg-amber-400' : 'bg-emerald-500'}`}
                          style={{ width: `${it.cumplimiento_pct}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-1">
                        {it.fallos.toLocaleString('es-CL')} fallos / {it.evaluadas.toLocaleString('es-CL')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* BLOQUE 2: EJECUTIVOS CON MAYOR RIESGO + TOP ALERTAS DETECTADAS */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
              <h3 className="text-sm font-extrabold text-white mb-1 flex items-center gap-2">
                <AppleEmoji emoji="🎯" size={15} /> Ejecutivos con Mayor Foco de Riesgo / Coaching (Caja Negra)
              </h3>
              <p className="text-xs text-slate-400 mb-3">Ordenados por mayor cantidad de hallazgos críticos y menor nota IA (clic para filtrar).</p>
              <div className="overflow-x-auto max-h-64">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#0B0F19] text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th className="p-2.5">Ejecutivo</th>
                      <th className="p-2.5 text-right">Eval.</th>
                      <th className="p-2.5 text-right">Nota IA</th>
                      <th className="p-2.5 text-right">Alertas Ley</th>
                      <th className="p-2.5 text-right">Hallazgos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#283548]/50">
                    {(resumen?.ranking_ejecutivos || []).slice(0, 10).map((ej) => (
                      <tr
                        key={ej.nombre_ejecutivo}
                        onClick={() => { setSearchTerm(ej.nombre_ejecutivo); setSearchQuery(ej.nombre_ejecutivo); }}
                        className="hover:bg-white/[0.04] cursor-pointer"
                      >
                        <td className="p-2.5 font-bold text-white whitespace-normal leading-tight">{ej.nombre_ejecutivo}</td>
                        <td className="p-2.5 text-right font-mono text-slate-300">{ej.evaluadas || ej.total_llamadas}</td>
                        <td className={`p-2.5 text-right font-mono font-bold ${Number(ej.nota_ia) < 60 ? 'text-rose-400' : Number(ej.nota_ia) < 75 ? 'text-amber-300' : 'text-emerald-400'}`}>
                          {ej.nota_ia || 0}%
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-red-400">{ej.alertas_riesgo || 0}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-rose-300">{ej.total_hallazgos || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
              <div className="flex items-start justify-between gap-2 mb-1">
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <AppleEmoji emoji="⚠️" size={15} /> Tipologías de Riesgo Detectadas por IA
                </h3>
                {tipoRiesgoSel && (
                  <button
                    onClick={() => setTipoRiesgoSel('')}
                    className="text-[11px] font-bold text-rose-300 hover:underline cursor-pointer shrink-0"
                  >
                    ✕ Limpiar
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-400 mb-3">Haz clic en cualquier alerta para ver sus grabaciones abajo.</p>
              {topRiesgos.length > 0 ? (
                <div className="space-y-2">
                  {topRiesgos.map((r) => {
                    const active = tipoRiesgoSel === r.nombre;
                    return (
                      <button
                        key={r.nombre}
                        onClick={() => {
                          const next = active ? '' : r.nombre;
                          setTipoRiesgoSel(next);
                          setFiltroRapido('riesgo');
                          setFalloItemSel('');
                          setSearchTerm('');
                          setSearchQuery('');
                          setTimeout(() => {
                            bandejaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                          active
                            ? 'bg-rose-500/25 border-rose-400 ring-1 ring-rose-400 shadow-lg'
                            : 'bg-[#0B0F19]/80 border-rose-500/25 hover:border-rose-400'
                        }`}
                      >
                        <span className="font-bold text-rose-200 text-left">{r.nombre}</span>
                        <span className="font-mono font-black text-rose-400 bg-rose-500/15 px-2.5 py-0.5 rounded-lg">
                          {Number(r.cantidad).toLocaleString('es-CL')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 bg-[#0B0F19]/50 rounded-xl">
                  Sin infracciones legales tipificadas en este filtro.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: ACUERDOS, MOTIVOS & POSTURAS                                     */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'acuerdos' && totalAuditadas > 0 && (
        <div ref={chartsRef} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[#141D2F] border border-[#283548] rounded-2xl p-5 shadow-xl flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-white mb-1 flex items-center gap-2">
                <AppleEmoji emoji="🤝" size={15} /> Desenlace de la Negociación
              </h3>
              <p className="text-xs text-slate-400 mb-3">Clasificación semántica real del acuerdo.</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={dataDonutAcuerdos} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4}>
                      {dataDonutAcuerdos.map((entry, idx) => <Cell key={idx} fill={entry.color} stroke="#0B0F19" strokeWidth={2} />)}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                      formatter={(v, name, props) => [`${v} (${props.payload.porcentaje}%)`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#283548]">
              {dataDonutAcuerdos.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-[11px] font-bold p-1.5 rounded-lg bg-[#0B0F19]">
                  <span className="flex items-center gap-1.5 truncate pr-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-slate-300 truncate">{item.name}</span>
                  </span>
                  <span className="text-white font-mono">{item.porcentaje}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 bg-[#141D2F] border border-[#283548] rounded-2xl p-5 shadow-xl">
            <h3 className="text-sm font-extrabold text-white mb-1 flex items-center gap-2">
              <AppleEmoji emoji="🎯" size={15} /> Motivos de No Pago &amp; Postura del Cliente
            </h3>
            <p className="text-xs text-slate-400 mb-3">Objeciones contextuales extraídas por Qwen 2.5.</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dataBarrasMotivos} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                  <XAxis type="number" stroke="#6b7280" tick={{ fontSize: 10, fill: '#9ca3af' }} />
                  <YAxis dataKey="name" type="category" stroke="#6b7280" tick={{ fontSize: 10, fill: '#d1d5db', fontWeight: 'bold' }} width={115} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                    formatter={(v, _, p) => [`${v} (${p.payload.porcentaje}%)`, 'Llamadas']}
                  />
                  <Bar dataKey="cantidad" radius={[0, 8, 8, 0]} barSize={20}>
                    {dataBarrasMotivos.map((_, index) => <Cell key={index} fill={COLORES_MOTIVOS[index % COLORES_MOTIVOS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* BANDEJA PRIORIZADA DE HALLAZGOS / EXPLORADOR (VISIBLE EN TAB 1 Y TAB 3) */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {(activeTab === 'alertas' || activeTab === 'explorador') && totalAuditadas > 0 && (
        <div ref={bandejaRef} className="bg-[#141D2F] border border-[#283548] rounded-2xl shadow-xl overflow-hidden scroll-mt-6">
          <div className="p-4 border-b border-[#283548] flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-[#111827]/70">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'alertas', label: '🚨 Solo Alertas y Errores' },
                { id: 'escaladas', label: '🧠 Escaladas Capa 1+2' },
                { id: 'riesgo', label: '⚖️ Ley / Riesgo' },
                { id: 'baja_calidad', label: '📉 Nota < 70%' },
                { id: 'todos', label: '📋 Todas (incl. Correctas)' },
                { id: 'firmes', label: '🤝 Firmes' },
                { id: 'cesante', label: '💼 Cesantía' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  onClick={() => {
                    setFiltroRapido(btn.id);
                    if (btn.id !== 'riesgo') setTipoRiesgoSel('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    filtroRapido === btn.id
                      ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                      : 'bg-[#0B0F19] text-slate-400 border-[#283548] hover:text-white'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              {tipoRiesgoSel && (
                <button
                  onClick={() => setTipoRiesgoSel('')}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-red-500/20 text-red-200 border border-red-400/50 cursor-pointer"
                >
                  ✕ {tipoRiesgoSel}
                </button>
              )}
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full lg:w-auto">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar ejecutivo, RUT, fono o texto..."
                className="w-full lg:w-64 bg-[#0B0F19] border border-[#283548] rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
              {searchQuery && (
                <button type="button" onClick={handleClearSearch} className="text-xs text-rose-400 font-bold">✕</button>
              )}
              <button type="submit" className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold">
                Buscar
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B0F19] text-slate-400 uppercase tracking-wider text-[10px] font-black border-b border-[#283548]">
                  <th className="p-3.5 pl-4">Fecha / Contacto</th>
                  <th className="p-3.5">Ejecutivo &amp; Cartera</th>
                  <th className="p-3.5 text-center">Nota IA</th>
                  <th className="p-3.5">Ítems Fallados (Pauta 7)</th>
                  <th className="p-3.5">Alerta / Riesgo</th>
                  <th className="p-3.5">Hallazgo / Coaching</th>
                  <th className="p-3.5 text-center pr-4">Expediente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283548]/50">
                {cargando ? (
                  <tr>
                    <td colSpan="7" className="p-10 text-center text-xs text-purple-300 font-bold animate-pulse">
                      Consultando hallazgos de Auditoría IA...
                    </td>
                  </tr>
                ) : llamadas.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-10 text-center text-xs text-slate-400">
                      No hay llamadas en esta categoría de filtro. Prueba cambiar a "Todas (incl. Correctas)".
                    </td>
                  </tr>
                ) : (
                  llamadas.map((row) => {
                    const esAlerta = Number(row.infraccion_ley) === 1 || (row.tipo_riesgo && row.tipo_riesgo !== 'Ninguno' && !String(row.tipo_riesgo).includes('|'));
                    const nota = Number(row.nota_calidad_ia || 0);
                    const fallosArr = String(row.items_fallados || '')
                      .split(',')
                      .map((s) => s.trim())
                      .filter((s) => s && s !== 'Ninguno' && s !== 'Audio breve / Sin contacto efectivo');

                    return (
                      <tr key={row.rowid_transcripcion} onClick={() => abrirFicha(row.rowid_transcripcion)} className="hover:bg-white/[0.03] transition-colors cursor-pointer">
                        <td className="p-3 pl-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-white">{row.fecha_gestion}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{row.codigo_contacto} · {row.duracion_audio}</div>
                        </td>
                        <td className="p-3 min-w-[160px]">
                          <div className="font-bold text-white leading-tight">{row.nombre_ejecutivo}</div>
                          <div className="text-[10px] text-purple-300 font-semibold">{row.empresa}</div>
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <span className={`font-mono font-black text-sm ${nota >= 80 ? 'text-emerald-400' : nota >= 65 ? 'text-amber-300' : 'text-rose-400'}`}>
                            {nota.toFixed(0)}%
                          </span>
                          <div className="text-[10px] text-slate-400 font-mono">{row.puntos_obtenidos}/{row.puntos_maximos}</div>
                        </td>
                        <td className="p-3 max-w-[230px]">
                          {fallosArr.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {fallosArr.slice(0, 3).map((fk) => (
                                <span key={fk} className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                                  {(NOMBRES_ITEMS_CHECKLIST[fk] || fk).replace(/^\d+\.\s*/, '')}
                                </span>
                              ))}
                              {fallosArr.length > 3 && <span className="text-[10px] text-rose-300 font-bold">+{fallosArr.length - 3}</span>}
                            </div>
                          ) : (
                            <span className="text-[10px] text-emerald-400 font-bold">7/7 Cumple ✓</span>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {esAlerta ? (
                            <span className="px-2 py-0.5 rounded-lg bg-red-500/20 text-red-300 border border-red-500/40 text-[10px] font-bold">
                              {row.tipo_riesgo && row.tipo_riesgo !== 'Ninguno' ? row.tipo_riesgo : 'Infracción Ley'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500">Sin alerta</span>
                          )}
                        </td>
                        <td className="p-3 max-w-[260px]">
                          <p className="text-[11px] text-slate-300 line-clamp-2">{row.justificacion_ia || row.resumen_ejecutivo}</p>
                        </td>
                        <td className="p-3 text-center pr-4">
                          <button
                            onClick={(e) => { e.stopPropagation(); abrirFicha(row.rowid_transcripcion); }}
                            className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/40 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Ficha 360°
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-[#283548] flex items-center justify-between text-xs text-slate-400">
              <span>
                Mostrando página <b className="text-white">{pagination.page}</b> de <b className="text-white">{pagination.totalPages}</b> ({Number(pagination.total).toLocaleString('es-CL')} casos)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => fetchData(pagination.page - 1)}
                  className="px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] text-white disabled:opacity-40 cursor-pointer"
                >
                  ◀ Anterior
                </button>
                <button
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchData(pagination.page + 1)}
                  className="px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-[#283548] text-white disabled:opacity-40 cursor-pointer"
                >
                  Siguiente ▶
                </button>
              </div>
            </div>
          )}
        </div>
      )}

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

