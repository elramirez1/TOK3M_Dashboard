import React, { useState, useEffect, useCallback, useMemo } from 'react';
import AppleEmoji from '../components/AppleEmoji';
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

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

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

const AuditoriaIA = ({ fechaInicio, fechaFin, empsSel = [], ejesSel = [], contSel = [], onNavigateToPipeline }) => {
  const [resumen, setResumen] = useState(null);
  const [llamadas, setLlamadas] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [cargando, setCargando] = useState(true);
  
  // Filtros internos
  const [filtroRapido, setFiltroRapido] = useState('todos'); // 'todos' | 'firmes' | 'riesgo' | 'baja_calidad' | 'cesante'
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Modal Ficha 360°
  const [modalRowId, setModalRowId] = useState(null);
  const [detalleFicha, setDetalleFicha] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [mostrarTranscripcion, setMostrarTranscripcion] = useState(false);
  const [copiadoFeedback, setCopiadoFeedback] = useState(false);

  // Parámetros de petición unificados
  const getParams = useCallback((page = 1) => {
    const p = {
      page,
      limit: pagination.limit
    };
    if (fechaInicio) p.inicio = fechaInicio;
    if (fechaFin) p.fin = fechaFin;
    if (empsSel.length > 0) p.empresas = empsSel.join(',');
    if (ejesSel.length > 0) p.ejecutivos = ejesSel.join(',');
    if (contSel.length > 0) p.contactos = contSel.join(',');

    // Filtros rápidos
    if (filtroRapido === 'firmes') p.acuerdo = 'COMPROMISO_FIRME';
    if (filtroRapido === 'riesgo') p.riesgo = '1';
    if (filtroRapido === 'baja_calidad') p.notaMax = 70;
    if (filtroRapido === 'cesante') p.motivo = 'CESANTE';

    if (searchQuery.trim()) p.search = searchQuery.trim();

    return p;
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel, filtroRapido, searchQuery, pagination.limit]);

  // Cargar resumen y listado
  const fetchData = useCallback(async (page = 1) => {
    setCargando(true);
    try {
      const p = getParams(page);
      const [resResumen, resLlamadas] = await Promise.all([
        api.get('/ia/resumen', { params: p }),
        api.get('/ia/llamadas', { params: p })
      ]);
      setResumen(resResumen.data);
      setLlamadas(resLlamadas.data.llamadas || []);
      setPagination(resLlamadas.data.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      console.error('Error cargando datos de Auditoría IA:', err);
    } finally {
      setCargando(false);
    }
  }, [getParams]);

  useEffect(() => {
    fetchData(1);
  }, [fetchData]);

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
      
      {/* HEADER DE MÓDULO */}
      <div className="flex flex-col items-center text-center space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center  text-purple-400 animate-pulse"><AppleEmoji emoji="🧠" className="w-8 h-8" /></span>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-wider text-purple-400 drop-shadow-[0_0_20px_rgba(168,85,247,0.3)]">
              AUDITORÍA SEMÁNTICA IA & COACHING
            </h1>
          </div>
          <span className="rounded-full border border-purple-400/80 bg-purple-500/20 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.3)] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></span>
            QWEN 2.5 7B · LOCAL GPU
          </span>
        </div>

        {/* PILLS DE SISTEMAS CONECTADOS */}
        <div className="flex flex-wrap justify-center items-center gap-2.5 pt-1">
          <span className="rounded-full border border-purple-500/40 bg-purple-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-purple-300">
            COMPRENSIÓN DEL LENGUAJE REAL
          </span>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            DETECCIÓN DE ACUERDOS FIRMES
          </span>
          <span className="rounded-full border border-blue-500/40 bg-blue-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-blue-300">
            CHECKLIST 7 ÍTEMS CON CITAS TEXTUALES
          </span>
          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-red-300">
            COMPLIANCE LEY SERNAC
          </span>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            COACHING ACCIONABLE PARA EL GESTOR
          </span>
        </div>
      </div>

      {/* TARJETAS PRINCIPALES DE KPIS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* KPI 1: TOTAL LLAMADAS AUDITADAS */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-400 block">Llamadas Auditadas por IA</span>
              <div className="text-3xl sm:text-4xl font-black text-white mt-2 font-mono tracking-tight">
                {totalAuditadas.toLocaleString()}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-3 bg-purple-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="🎙️" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 flex items-center gap-1.5 font-bold">
            <span className="w-2 h-2 rounded-full bg-purple-400"></span>
            <span>Telemetría: {kpis.tiempo_promedio_inferencia || 0}s promedio por llamada</span>
          </div>
        </div>

        {/* KPI 2: TASA COMPROMISOS FIRMES */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">Tasa de Compromisos Firmes</span>
              <div className="text-3xl sm:text-4xl font-black text-emerald-400 mt-2 font-mono tracking-tight">
                {kpis.tasa_compromisos_firmes || 0}%
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-3 bg-emerald-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="🤝" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold">
            <span className="text-white font-black">{kpis.compromisos_firmes || 0}</span> compromisos con fecha y monto pactado
          </div>
        </div>

        {/* KPI 3: CALIDAD OBJETIVA PROMEDIO */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 block">Nota Promedio Calidad IA</span>
              <div className="text-3xl sm:text-4xl font-black text-cyan-300 mt-2 font-mono tracking-tight">
                {kpis.calidad_promedio_ia || 0}%
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-3 bg-cyan-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="⚖️" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold">
            Pauta estructurada de 7 ítems normativos
          </div>
        </div>

        {/* KPI 4: COMPLIANCE Y RIESGOS */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-red-400 block">Alertas de Compliance / Ley</span>
              <div className="text-3xl sm:text-4xl font-black text-red-400 mt-2 font-mono tracking-tight">
                {kpis.alertas_compliance || 0}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-3 bg-red-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="🚨" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold">
            <span className="text-red-400 font-bold">{kpis.tasa_alertas || 0}%</span> de llamadas con riesgo legal detectado
          </div>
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

      {/* SECCIÓN ANALÍTICA: DONUT DE ACUERDOS + TOP MOTIVOS TOK3M */}
      {totalAuditadas > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* GRÁFICO 1: DISTRIBUCIÓN DE ACUERDOS DE PAGO */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-black uppercase tracking-[0.2em] text-purple-400 flex items-center gap-2">
                  <AppleEmoji emoji="🤝" className="w-4 h-4" /> Desenlace de la Negociación
                </h2>
                <span className="text-[10px] text-gray-500 font-bold">{totalAuditadas} auditadas</span>
              </div>
              <div className="h-56 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dataDonutAcuerdos}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={4}
                    >
                      {dataDonutAcuerdos.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="#111827" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-gray-900 border border-gray-700 p-2.5 rounded-xl shadow-xl text-xs font-mono">
                              <span className="font-bold text-white block">{d.name}</span>
                              <span className="text-purple-400 font-bold">{d.value.toLocaleString()} llamadas ({d.porcentaje}%)</span>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* LEYENDA PERSONALIZADA */}
            <div className="grid grid-cols-2 gap-2 pt-4 border-t border-white/10">
              {dataDonutAcuerdos.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-[10px] font-bold p-1.5 rounded-lg bg-[#0B0F19]/60">
                  <div className="flex items-center gap-1.5 truncate pr-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                    <span className="text-gray-300 truncate">{item.name}</span>
                  </div>
                  <span className="text-white font-mono shrink-0">{item.porcentaje}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* GRÁFICO 2: TOP MOTIVOS DE NO PAGO TOK3M */}
          <div className="lg:col-span-2 bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-black uppercase tracking-[0.2em] text-purple-400 flex items-center gap-2">
                  <AppleEmoji emoji="🎯" className="w-4 h-4" /> Motivos de No Pago (Taxonomía Oficial TOK3M)
                </h2>
                <span className="text-[10px] bg-purple-500/10 text-purple-300 px-2 py-0.5 rounded-md font-bold">
                  Clasificación Contextual
                </span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dataBarrasMotivos} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                    <XAxis type="number" stroke="#6b7280" tick={{ fontSize: 10, fill: '#9ca3af' }} />
                    <YAxis dataKey="name" type="category" stroke="#6b7280" tick={{ fontSize: 9, fill: '#d1d5db', fontWeight: 'bold' }} width={90} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-gray-900 border border-gray-700 p-2.5 rounded-xl shadow-xl text-xs font-mono">
                              <span className="font-bold text-white block">{d.name}</span>
                              <span className="text-amber-400 font-bold">{d.cantidad.toLocaleString()} llamadas ({d.porcentaje}%)</span>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="cantidad" radius={[0, 8, 8, 0]}>
                      {dataBarrasMotivos.map((_, index) => (
                        <Cell key={`bar-${index}`} fill={COLORES_MOTIVOS[index % COLORES_MOTIVOS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="text-[10px] text-gray-500 pt-3 border-t border-white/10 flex items-center justify-between">
              <span>Taxonomía evaluada por comprensión semántica profunda de la justificación del cliente</span>
              <span className="text-purple-400 font-bold">TOK3M Speech Analytics</span>
            </div>
          </div>
        </div>
      )}

      {/* SECCIÓN EXPLORADOR: TABLA DE LLAMADAS & FILTROS RÁPIDOS */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
        
        {/* HEADER DE SECCIÓN Y CONTROLES */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-white/10 pb-6">
          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-purple-400 flex items-center gap-2">
              <AppleEmoji emoji="📋" className="w-4 h-4" /> Expedientes de Auditoría IA & Fichas de Coaching
            </h2>
            <div className="text-[10px] text-gray-500 font-bold mt-1">
              Haz clic en cualquier caso para ver la justificación pedagógica, citas textuales y checklist detallado
            </div>
          </div>

          {/* BUSCADOR */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <input
                type="text"
                placeholder="Buscar RUT, Teléfono, Ejecutivo o Resumen..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full bg-[#0B0F19] h-10 px-3 pl-8 border border-gray-700 rounded-xl text-xs font-bold text-white outline-none focus:border-purple-500 transition-colors"
              />
              <span className="inline-flex items-center justify-center absolute left-2.5 top-2.5 text-gray-500 "><AppleEmoji emoji="🔍" className="w-4 h-4" /></span>
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="absolute right-2.5 top-2.5 text-gray-400 hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="submit"
              className="bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/40 px-4 h-10 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              Buscar
            </button>
          </form>
        </div>

        {/* CHIPS DE FILTRO RÁPIDO */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 mr-2">Filtros Rápidos:</span>
          
          <button
            onClick={() => setFiltroRapido('todos')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
              filtroRapido === 'todos' 
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30' 
                : 'bg-[#0B0F19] text-gray-400 border border-white/10 hover:border-gray-700'
            }`}
          >
            Todos ({pagination.total})
          </button>

          <button
            onClick={() => setFiltroRapido('firmes')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
              filtroRapido === 'firmes' 
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' 
                : 'bg-[#0B0F19] text-emerald-400 border border-emerald-900/50 hover:border-emerald-700'
            }`}
          >
            <AppleEmoji emoji="🟢" className="w-4 h-4" /> Compromiso Firme
          </button>

          <button
            onClick={() => setFiltroRapido('riesgo')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
              filtroRapido === 'riesgo' 
                ? 'bg-red-600 text-white shadow-md shadow-red-600/30' 
                : 'bg-[#0B0F19] text-red-400 border border-red-900/50 hover:border-red-700'
            }`}
          >
            <AppleEmoji emoji="🚨" className="w-4 h-4" /> Alertas Compliance
          </button>

          <button
            onClick={() => setFiltroRapido('baja_calidad')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
              filtroRapido === 'baja_calidad' 
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30' 
                : 'bg-[#0B0F19] text-amber-400 border border-amber-900/50 hover:border-amber-700'
            }`}
          >
            <AppleEmoji emoji="⚠️" className="w-4 h-4" /> Calidad &lt; 70%
          </button>

          <button
            onClick={() => setFiltroRapido('cesante')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
              filtroRapido === 'cesante' 
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' 
                : 'bg-[#0B0F19] text-blue-400 border border-blue-900/50 hover:border-blue-700'
            }`}
          >
            <AppleEmoji emoji="💼" className="w-4 h-4" /> Cesantes
          </button>
        </div>

        {/* TABLA PRINCIPAL DE LLAMADAS */}
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400 border-b border-white/10">
              <tr>
                <th className="py-3 px-4">Fecha / Teléfono</th>
                <th className="py-3 px-4">Ejecutivo & Cartera</th>
                <th className="py-3 px-4">Resumen Ejecutivo IA</th>
                <th className="py-3 px-4">Motivo No Pago</th>
                <th className="py-3 px-4">Acuerdo de Pago</th>
                <th className="py-3 px-4 text-center">Calidad IA</th>
                <th className="py-3 px-4 text-center">Compliance</th>
                <th className="py-3 px-4 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] font-medium">
              {cargando ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-500">
                    <div className="animate-spin text-2xl mb-2">⏳</div>
                    Cargando auditorías semánticas IA...
                  </td>
                </tr>
              ) : llamadas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-500 font-bold">
                    No se encontraron llamadas que coincidan con los filtros.
                  </td>
                </tr>
              ) : (
                llamadas.map((c) => {
                  const nota = c.nota_calidad_ia || 0;
                  const notaColor = nota >= 80 ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' :
                                    nota >= 65 ? 'text-amber-400 bg-amber-500/10 border-amber-500/30' :
                                    'text-red-400 bg-red-500/10 border-red-500/30';
                  
                  const tieneAlerta = c.infraccion_ley === 1 || (c.tipo_riesgo && c.tipo_riesgo !== 'Ninguno');

                  return (
                    <tr 
                      key={c.rowid_transcripcion} 
                      className="hover:bg-purple-950/10 transition-colors cursor-pointer group"
                      onClick={() => abrirFicha(c.rowid_transcripcion)}
                    >
                      {/* FECHA Y TELÉFONO */}
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-white">{c.telefono}</div>
                        <div className="text-[10px] text-gray-500">{c.fecha_gestion} · {c.duracion_audio}</div>
                      </td>

                      {/* EJECUTIVO */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-200 truncate max-w-[140px]">{c.nombre_ejecutivo}</div>
                        <div className="text-[10px] text-purple-400 uppercase font-bold">{c.empresa}</div>
                      </td>

                      {/* RESUMEN EJECUTIVO */}
                      <td className="py-3 px-4 max-w-xs">
                        <p className="line-clamp-2 text-gray-300 text-[11px] leading-relaxed group-hover:text-white transition-colors">
                          {c.resumen_ejecutivo || 'Sin resumen disponible.'}
                        </p>
                      </td>

                      {/* MOTIVO TOK3M */}
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-gray-800 text-amber-300 border border-gray-700">
                          {c.motivo_categoria || 'SIN_OBJECION'}
                        </span>
                        {c.motivo_detalle && (
                          <div className="text-[10px] text-gray-500 truncate max-w-[120px] mt-0.5">
                            {c.motivo_detalle}
                          </div>
                        )}
                      </td>

                      {/* ESTADO ACUERDO */}
                      <td className="py-3 px-4">
                        <span 
                          className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border"
                          style={{
                            color: COLORES_ACUERDO[c.estado_acuerdo] || '#94a3b8',
                            backgroundColor: `${COLORES_ACUERDO[c.estado_acuerdo] || '#94a3b8'}15`,
                            borderColor: `${COLORES_ACUERDO[c.estado_acuerdo] || '#94a3b8'}40`
                          }}
                        >
                          {LABELS_ACUERDO[c.estado_acuerdo] || c.estado_acuerdo || 'Sin Acuerdo'}
                        </span>
                        {c.fecha_compromiso && c.fecha_compromiso !== 'No aplica' && (
                          <div className="text-[10px] text-emerald-400 font-mono mt-0.5 font-bold">
                            📅 {c.fecha_compromiso}
                          </div>
                        )}
                      </td>

                      {/* CALIDAD IA */}
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-mono font-black border ${notaColor}`}>
                          {nota}%
                        </span>
                        <div className="text-[9px] text-gray-500 mt-0.5">
                          {c.puntos_obtenidos || 0}/{c.puntos_maximos || 7} pts
                        </div>
                      </td>

                      {/* COMPLIANCE */}
                      <td className="py-3 px-4 text-center">
                        {tieneAlerta ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-red-500/20 text-red-400 border border-red-500/40">
                            <AppleEmoji emoji="🚨" className="w-4 h-4" /> {c.tipo_riesgo || 'Riesgo'}
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-500 font-bold">
                            ✓ Cumple
                          </span>
                        )}
                      </td>

                      {/* ACCIÓN */}
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={(e) => { e.stopPropagation(); abrirFicha(c.rowid_transcripcion); }}
                          className="bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border border-purple-500/30"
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

        {/* PAGINACIÓN */}
        {pagination.totalPages > 1 && (
          <div className="flex justify-between items-center pt-2 text-xs font-bold text-gray-400">
            <div>
              Mostrando página <span className="text-white font-mono">{pagination.page}</span> de <span className="text-white font-mono">{pagination.totalPages}</span> ({pagination.total} llamadas en total)
            </div>
            <div className="flex gap-2">
              <button
                disabled={pagination.page <= 1}
                onClick={() => fetchData(pagination.page - 1)}
                className="px-4 py-1.5 rounded-xl bg-[#0B0F19] hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-white uppercase text-[10px] tracking-wider transition-all"
              >
                ◀ Anterior
              </button>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchData(pagination.page + 1)}
                className="px-4 py-1.5 rounded-xl bg-[#0B0F19] hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-white uppercase text-[10px] tracking-wider transition-all"
              >
                Siguiente ▶
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL / DRAWER DE FICHA 360° DE AUDITORÍA IA                              */}
      {/* ========================================================================= */}
      {modalRowId && (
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
        </div>
      )}

    </div>
  );
};

export default AuditoriaIA;

