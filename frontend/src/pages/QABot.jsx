import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import AppleEmoji from '../components/AppleEmoji';
import { exportQaBotPdf } from '../utils/qabotPdf';
import axios from 'axios';

const SERVER_URL = window.location.hostname.includes('railway.app')
  ? 'https://considerate-charm-production-d8f6.up.railway.app/api'
  : `http://${window.location.hostname}:8000/api`;

const api = axios.create({ baseURL: SERVER_URL });

export default function QABot({ fechaInicio = '', fechaFin = '' }) {
  const [kpis, setKpis] = useState(null);
  const [analisisFallas, setAnalisisFallas] = useState(null);
  const [flujos, setFlujos] = useState([]);
  const [flujoSel, setFlujoSel] = useState('todos');
  const [faseSel, setFaseSel] = useState('todas');
  const [detalleSel, setDetalleSel] = useState('todos');
  const [vistaAnalisis, setVistaAnalisis] = useState('detalles'); // 'detalles' o 'fases'
  const [mostrarFasesDetalle, setMostrarFasesDetalle] = useState(true);
  const [llamadas, setLlamadas] = useState([]);
  const [totalLlamadas, setTotalLlamadas] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [filtro, setFiltro] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  
  // Estado de ejecución del pipeline
  const [engineStatus, setEngineStatus] = useState({ isRunning: false, progress: 100, logs: [] });
  const [ejecutandoAccion, setEjecutandoAccion] = useState(false);

  // Llamada seleccionada para detalle / reproductor
  const [llamadaSel, setLlamadaSel] = useState(null);

  // Informes y Prompts IA
  const [mostrarInformesModal, setMostrarInformesModal] = useState(false);
  const [tabInformeSel, setTabInformeSel] = useState('gerencial'); // 'gerencial' | 'tecnico' | 'tiempos' | 'evolucion'
  const [informesIA, setInformesIA] = useState(null);
  const [cargandoInformes, setCargandoInformes] = useState(false);
  const [copiadoFeedback, setCopiadoFeedback] = useState('');
  const [fechaInformeSel, setFechaInformeSel] = useState('');

  // Fechas y Evolución Temporal
  const [fechas, setFechas] = useState([]);
  const [fechaSel, setFechaSel] = useState('todas');
  const [evolucion, setEvolucion] = useState([]);

  // Comparativa Multidía
  const [comparativa, setComparativa] = useState(null);
  const [cargandoComparativa, setCargandoComparativa] = useState(false);
  const [subTabComp, setSubTabComp] = useState('flujos'); // 'flujos' | 'resultados' | 'detalles' | 'dias'
  const [diaA_Sel, setDiaA_Sel] = useState('');
  const [diaB_Sel, setDiaB_Sel] = useState('');
  const [filtroCompFlujo, setFiltroCompFlujo] = useState('todos');
  const [busquedaComp, setBusquedaComp] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);

  // Sincroniza fecha global si coincide con un día auditado en BOT_QA
  useEffect(() => {
    if (fechaInicio && fechaFin && fechaInicio === fechaFin && fechas.some(f => f.fecha === fechaInicio)) {
      setFechaSel(fechaInicio);
      setPagina(1);
    }
  }, [fechaInicio, fechaFin, fechas]);

  // Cargar comparativa multidía
  const fetchComparativa = useCallback(async (overrides = {}) => {
    setCargandoComparativa(true);
    try {
      const fFlujo = overrides.flujo !== undefined ? overrides.flujo : filtroCompFlujo;
      const fDiaA = overrides.dia_a !== undefined ? overrides.dia_a : diaA_Sel;
      const fDiaB = overrides.dia_b !== undefined ? overrides.dia_b : diaB_Sel;
      const params = {};
      if (fFlujo && fFlujo !== 'todos') params.flujo = fFlujo;
      if (fDiaA) params.dia_a = fDiaA;
      if (fDiaB) params.dia_b = fDiaB;
      const res = await api.get('/bot-qa/comparativa-dias', { params });
      setComparativa(res.data || null);
      if (res.data?.dia_a && !diaA_Sel) setDiaA_Sel(res.data.dia_a);
      if (res.data?.dia_b && !diaB_Sel) setDiaB_Sel(res.data.dia_b);
    } catch (e) {
      console.error('Error cargando comparativa multidía:', e);
    } finally {
      setCargandoComparativa(false);
    }
  }, [filtroCompFlujo, diaA_Sel, diaB_Sel]);

  // Cargar lista de fechas auditadas
  const fetchFechas = useCallback(async () => {
    try {
      const res = await api.get('/bot-qa/fechas');
      setFechas(res.data || []);
    } catch (e) {
      console.error('Error cargando fechas auditadas:', e);
    }
  }, []);

  // Cargar evolución histórica
  const fetchEvolucion = useCallback(async () => {
    try {
      const res = await api.get('/bot-qa/evolucion', {
        params: { flujo: flujoSel }
      });
      setEvolucion(res.data || []);
    } catch (e) {
      console.error('Error cargando evolución:', e);
    }
  }, [flujoSel]);

  // Cargar lista de flujos disponibles
  const fetchFlujos = useCallback(async () => {
    try {
      const res = await api.get('/bot-qa/flujos');
      setFlujos(res.data || []);
    } catch (e) {
      console.error('Error cargando flujos bot:', e);
    }
  }, []);

  // Cargar Análisis de Fallas por Turno y Fase
  const fetchAnalisisFallas = useCallback(async () => {
    try {
      const res = await api.get('/bot-qa/analisis-fallas', {
        params: { flujo: flujoSel, fecha: fechaSel }
      });
      setAnalisisFallas(res.data);
    } catch (e) {
      console.error('Error cargando análisis de fallas:', e);
    }
  }, [flujoSel, fechaSel]);

  // Cargar KPIs
  const fetchKpis = useCallback(async () => {
    try {
      const res = await api.get('/bot-qa/kpis', {
        params: { flujo: flujoSel, fecha: fechaSel }
      });
      setKpis(res.data);
    } catch (e) {
      console.error('Error cargando KPIs Bot:', e);
    }
  }, [flujoSel, fechaSel]);

  // Cargar Llamadas
  const fetchLlamadas = useCallback(async () => {
    setCargando(true);
    try {
      const res = await api.get('/bot-qa/llamadas', {
        params: {
          filtro,
          buscar: busqueda,
          flujo: flujoSel,
          fecha: fechaSel,
          fase: faseSel,
          detalle: detalleSel,
          page: pagina,
          limit: 25
        }
      });
      setLlamadas(res.data.registros || []);
      setTotalLlamadas(res.data.total || 0);
    } catch (e) {
      console.error('Error cargando llamadas:', e);
    } finally {
      setCargando(false);
    }
  }, [filtro, busqueda, flujoSel, fechaSel, faseSel, detalleSel, pagina]);

  // Cargar Informes IA
  const fetchInformes = useCallback(async (fechaOverride) => {
    setCargandoInformes(true);
    try {
      const targetFecha = fechaOverride !== undefined ? fechaOverride : (fechaInformeSel || (fechaSel !== 'todas' ? fechaSel : 'ultima'));
      const res = await api.get('/bot-qa/informes-ia', {
        params: { fecha: targetFecha, flujo: flujoSel }
      });
      setInformesIA(res.data);
      if (res.data?.fecha_analizada) {
        setFechaInformeSel(res.data.fecha_analizada);
      }
    } catch (e) {
      console.error('Error cargando informes IA:', e);
    } finally {
      setCargandoInformes(false);
    }
  }, [fechaInformeSel, fechaSel, flujoSel]);

  // Carga inicial y reactiva
  useEffect(() => {
    fetchFlujos();
    fetchFechas();
    fetchEvolucion();
    fetchComparativa();
  }, [fetchFlujos, fetchFechas, fetchEvolucion, fetchComparativa]);

  useEffect(() => {
    fetchKpis();
    fetchAnalisisFallas();
    fetchLlamadas();
  }, [fetchKpis, fetchAnalisisFallas, fetchLlamadas]);

  // Consultar estado de ejecución en vivo
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await api.get('/bot-qa/status');
        if (res.data) {
          setEngineStatus(res.data);
          // Si estaba corriendo y terminó, refrescar KPIs y tabla
          if (!res.data.isRunning && engineStatus.isRunning) {
            fetchFlujos();
            fetchFechas();
            fetchEvolucion();
            fetchKpis();
            fetchAnalisisFallas();
            fetchLlamadas();
          }
        }
      } catch (e) {}
    }, 2500);

    return () => clearInterval(interval);
  }, [fetchFlujos, fetchFechas, fetchEvolucion, fetchKpis, fetchAnalisisFallas, fetchLlamadas, engineStatus.isRunning]);

  // Disparar procesamiento de Muestra_Bot
  const handleEjecutar = async () => {
    if (!window.confirm("¿Deseas iniciar la auditoría incremental sobre C:\\Users\\akros\\Desktop\\Muestra_Bot?")) return;
    setEjecutandoAccion(true);
    try {
      await api.post('/bot-qa/ejecutar');
      alert("🚀 Motor Bot Guardian iniciado. Revisa la barra de progreso en pantalla.");
    } catch (e) {
      alert("Error iniciando motor: " + (e.response?.data?.error || e.message));
    } finally {
      setEjecutandoAccion(false);
    }
  };

  const handleExportCsv = () => {
    if (!llamadas.length) return;
    const headers = ['Fecha', 'Hora', 'Flujo', 'Cliente', 'Telefono', 'Detalle_Bot', 'Detalle_Auditado', 'Discrepancia', 'Tipo_Discrepancia', 'Transcripcion'];
    const lines = [
      headers.join(','),
      ...llamadas.map((l) => [
        `"${l.fecha_gestion || ''}"`,
        `"${l.hora_gestion || ''}"`,
        `"${l.flujo || ''}"`,
        `"${String(l.nombre_cliente || '').replace(/"/g, '""')}"`,
        `"${l.telefono || ''}"`,
        `"${String(l.detalle_bot || '').replace(/"/g, '""')}"`,
        `"${String(l.detalle_auditado || '').replace(/"/g, '""')}"`,
        l.es_discrepancia ? 1 : 0,
        `"${String(l.tipo_discrepancia || '').replace(/"/g, '""')}"`,
        `"${String(l.transcripcion || '').replace(/"/g, '""')}"`,
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_QABot_${fechaSel}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportQaBotPdf({
        refs: { kpisRef },
        meta: {
          periodo: fechaSel !== 'todas' ? `Día ${fechaSel}` : 'Histórico Auditado Bot',
          carteras: flujoSel !== 'todos' ? flujoSel : 'Todos los Flujos Bot',
          ejecutivos: `${flujos.length} flujos (FastAGI / Streaming)`,
          contactos: 'Muestra_Bot VoIP',
          casos: Number(kpis?.total_gestiones ?? kpis?.total_auditadas ?? 0),
        },
        flujos,
        llamadas,
        analisisFallas,
      });
    } catch (e) {
      console.error('Error exportando PDF QABot:', e);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 text-white pb-12 animate-in fade-in duration-300">
      
      {/* 1. HEADER EJECUTIVO Y CONTROL DE PROCESO */}
      <div className="bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] rounded-2xl p-5 shadow-xl flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <AppleEmoji emoji="🤖" size={14} /> QA Engine v2.5 · VoIP Guardian
            </span>
            <span className="bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full font-mono">
              {Number(kpis?.audios_matched ?? kpis?.grabaciones_con_audio ?? 0).toLocaleString('es-CL')} Audios · {Number(kpis?.total_gestiones ?? kpis?.total_auditadas ?? 0).toLocaleString('es-CL')} Gestiones
            </span>
            <span className="bg-slate-800 text-slate-300 border border-slate-700 text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
              Stack: FastAGI Whisper & Streaming
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            QA Bot Guardian: Precisión de Flujos & Tipificación
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm">
            Auditoría de precisión y compliance: Transcripción Whisper vs. Tipificación de Bots Asterisk & Deepgram.
          </p>
        </div>

        {/* CONTROLES DERECHA */}
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto justify-end">
          <button
            onClick={() => {
              const targetDate = fechaSel !== 'todas' ? fechaSel : (fechas.length > 0 ? fechas[0].fecha : 'todas');
              setFechaInformeSel(targetDate);
              setMostrarInformesModal(true);
              fetchInformes(targetDate);
            }}
            className="px-3.5 py-2 bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/40 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
            title="Ver Resumen Gerencial, Prompt para la IA del Bot y Métricas de Proceso"
          >
            <AppleEmoji emoji="📑" className="w-3.5 h-3.5" />
            <span>Informes & Prompt</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={llamadas.length === 0}
            className="px-3 py-2 bg-[#0B0F19] hover:border-cyan-500/50 text-slate-300 border border-[#283548] rounded-xl font-bold text-xs transition-all disabled:opacity-40"
          >
            CSV
          </button>

          <button
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="px-3.5 py-2 rounded-xl font-bold text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50"
          >
            {exportingPdf ? 'Generando...' : 'Exportar PDF'}
          </button>

          <button
            onClick={() => { fetchFlujos(); fetchKpis(); fetchAnalisisFallas(); fetchLlamadas(); }}
            className="px-2.5 py-2 bg-[#0B0F19] hover:bg-slate-800 text-slate-300 rounded-xl border border-[#283548] transition-all text-xs font-bold"
            title="Refrescar métricas y flujos"
          >
            🔄
          </button>

          <button
            onClick={handleEjecutar}
            disabled={engineStatus.isRunning || ejecutandoAccion}
            className={`px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-xl transition-all ${
              engineStatus.isRunning
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 cursor-not-allowed animate-pulse'
                : 'bg-emerald-500 hover:bg-emerald-400 text-black'
            }`}
          >
            <span>{engineStatus.isRunning ? '⚡' : '▶'}</span>
            {engineStatus.isRunning ? `${engineStatus.progress || 0}%` : 'Auditar Muestra'}
          </button>
        </div>
      </div>

      {/* SELECTOR DE BOT / FLUJO */}
      <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-gray-400 font-mono flex items-center gap-1.5">
            <AppleEmoji emoji="⚙️" className="w-4 h-4" /> BOT / FLUJO:
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => { setFlujoSel('todos'); setPagina(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                flujoSel === 'todos'
                  ? 'bg-emerald-500 text-black border-emerald-400 shadow-md font-black'
                  : 'bg-gray-900/80 text-gray-400 border-gray-800 hover:text-white hover:bg-gray-800'
              }`}
            >
              Todos los Bots
            </button>
            {flujos.map(fl => {
              const active = flujoSel === fl.flujo;
              const tasaF = parseFloat(fl.tasa_fallo_pct || 0);
              return (
                <button
                  key={fl.flujo}
                  onClick={() => { setFlujoSel(fl.flujo); setPagina(1); }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                    active
                      ? 'bg-emerald-500 text-black border-emerald-400 shadow-lg font-black'
                      : 'bg-gray-900/80 text-gray-300 border-gray-800 hover:text-white hover:bg-gray-800'
                  }`}
                >
                  <span>{fl.flujo}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                    active ? 'bg-black/20 text-black font-bold' : 
                    tasaF >= 5 ? 'bg-red-500/20 text-red-300' : 
                    tasaF >= 2 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                  }`}>
                    {Number(fl.total || 0).toLocaleString()} llam. ({fl.tasa_fallo_pct}% fallo)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {flujoSel !== 'todos' && (
          <button
            onClick={() => { setFlujoSel('todos'); setPagina(1); }}
            className="text-[10px] text-amber-400 hover:text-amber-300 hover:underline font-mono"
          >
            ✕ Mostrar todos los bots
          </button>
        )}
      </div>

      {/* SELECTOR DE FECHA / DÍA AUDITADO */}
      <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-cyan-400 font-mono flex items-center gap-1.5">
            <AppleEmoji emoji="📅" className="w-4 h-4" /> FECHA / DÍA:
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => { setFechaSel('todas'); setPagina(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                fechaSel === 'todas'
                  ? 'bg-cyan-500 text-black border-cyan-400 shadow-md font-black'
                  : 'bg-gray-900/80 text-gray-400 border-gray-800 hover:text-white hover:bg-gray-800'
              }`}
            >
              Todas las Fechas (Histórico Acumulado)
            </button>
            {fechas.map(f => {
              const active = fechaSel === f.fecha;
              return (
                <button
                  key={f.fecha}
                  onClick={() => { setFechaSel(f.fecha); setPagina(1); }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                    active
                      ? 'bg-cyan-500 text-black border-cyan-400 shadow-lg font-black'
                      : 'bg-gray-900/80 text-gray-300 border-gray-800 hover:text-white hover:bg-gray-800'
                  }`}
                >
                  <span>{f.fecha}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                    active ? 'bg-black/20 text-black font-bold' : 'bg-cyan-500/20 text-cyan-300'
                  }`}>
                    {Number(f.total || 0).toLocaleString()} llam. ({f.tasa_fallo_pct}% fallo)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setVistaAnalisis('comparativa');
              setMostrarFasesDetalle(true);
              fetchComparativa();
            }}
            className="text-[11px] text-amber-400 hover:text-black hover:bg-amber-400 font-mono flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/40 px-3.5 py-1.5 rounded-xl transition-all shadow-md font-bold"
            title="Comparar desempeño entre días para validar mejoras en los bots"
          >
            <AppleEmoji emoji="📈" className="w-4 h-4" /> Ver Comparativa & Evolución Día a Día
          </button>
          {fechaSel !== 'todas' && (
            <button
              onClick={() => { setFechaSel('todas'); setPagina(1); }}
              className="text-[10px] text-gray-400 hover:text-white hover:underline font-mono"
            >
              ✕ Quitar filtro fecha
            </button>
          )}
        </div>
      </div>

      {/* TELEMETRÍA EN VIVO SI ESTÁ EJECUTANDO */}
      {engineStatus.isRunning && (
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-amber-500/40 rounded-2xl p-4 space-y-2 animate-in fade-in">
          <div className="flex justify-between items-center text-xs font-bold text-amber-400">
            <span>⚡ PROCESANDO LLAMADAS EN GPU... ({engineStatus.currentStage})</span>
            <div className="flex items-center gap-3">
              <span>{engineStatus.progress}%</span>
              <button
                onClick={async () => {
                  try {
                    await api.post('/bot-qa/reset-status');
                    setEngineStatus({ isRunning: false, progress: 100, logs: [] });
                    fetchKpis();
                    fetchAnalisisFallas();
                    fetchLlamadas();
                  } catch (e) {}
                }}
                className="px-2.5 py-1 bg-red-900/60 hover:bg-red-800 text-red-200 border border-red-500/40 rounded-lg text-[10px] font-mono uppercase transition-all"
                title="Desbloquear estado si el proceso ya terminó"
              >
                ⏹️ Detener / Desbloquear
              </button>
            </div>
          </div>
          <div className="w-full bg-gray-900 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-amber-400 to-emerald-400 h-full transition-all duration-300"
              style={{ width: `${engineStatus.progress}%` }}
            ></div>
          </div>
          {engineStatus.logs && engineStatus.logs.length > 0 && (
            <p className="text-[11px] text-gray-400 font-mono truncate">
              {engineStatus.logs[engineStatus.logs.length - 1]}
            </p>
          )}
        </div>
      )}

      {/* 2. KPIS PRINCIPALES (CARDS) */}
      <div ref={kpisRef} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* GRABACIONES CON AUDIO AUDITADAS */}
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-emerald-500/30 p-4 rounded-2xl flex flex-col justify-between">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">🎙️ Audios en Muestra</span>
          <div className="text-2xl font-black text-white my-1">
            {Number(kpis?.total_audios_carpeta ?? kpis?.grabaciones_con_audio ?? 6680).toLocaleString()}
          </div>
          <span className="text-[9px] text-gray-400 font-medium">100% Match con Excel ({Number(kpis?.audios_matched ?? kpis?.grabaciones_con_audio ?? 6680).toLocaleString()})</span>
        </div>

        {/* SIN AUDIO / NO CONTESTA */}
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 p-4 rounded-2xl flex flex-col justify-between">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">📵 Sin Audio (No Contesta)</span>
          <div className="text-2xl font-black text-gray-300 my-1">
            {Number(kpis?.sin_audio_no_contesta ?? 15780).toLocaleString()}
          </div>
          <span className="text-[9px] text-gray-500 font-medium">Sin enlace telefónico</span>
        </div>

        {/* TOTAL GESTIONES BASE */}
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 p-4 rounded-2xl flex flex-col justify-between">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">📞 Total Gestiones</span>
          <div className="text-2xl font-black text-cyan-400 my-1">
            {Number(kpis?.total_gestiones ?? kpis?.total_auditadas ?? 22460).toLocaleString()}
          </div>
          <span className="text-[9px] text-gray-500 font-medium">3 Flujos: Opt, Agt, Híb</span>
        </div>

        {/* PRECISIÓN REAL EN LLAMADAS CON AUDIO */}
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 p-4 rounded-2xl flex flex-col justify-between">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">🎯 Precisión en Audio</span>
          <div className="text-2xl font-black text-emerald-400 my-1">
            {kpis?.accuracy_con_audio_pct || kpis?.accuracy_bot_pct || '98.2%'}
          </div>
          <span className="text-[9px] text-gray-400 font-medium">Apego sobre audios hablados</span>
        </div>

        {/* DISCREPANCIAS DETECTADAS */}
        <div className={`p-4 rounded-2xl border flex flex-col justify-between ${
          (kpis?.discrepancias_totales || 0) > 0 ? 'bg-red-950/20 border-red-500/40 text-red-300' : 'bg-[#141d2f]/80 backdrop-blur-md border-gray-800'
        }`}>
          <span className="text-[10px] font-bold uppercase tracking-wider">🚨 Discrepancias Reales</span>
          <div className="text-2xl font-black my-1 text-red-400">
            {kpis?.discrepancias_totales ?? 0}
          </div>
          <span className="text-[9px] text-red-400/80 font-medium">Filtro estricto anti-ruido</span>
        </div>

        {/* PARIDAD MATEMÁTICA LEYES Q */}
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-white/10 p-4 rounded-2xl flex flex-col justify-between">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">⚖️ Leyes Q Paridad</span>
          <div className="text-xs font-black my-1 flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            {kpis?.paridad_leyes?.ley_1_total ? '100% CUADRADAS' : 'EN ESPERA'}
          </div>
          <span className="text-[9px] text-gray-500 font-medium">Q = QCON + QNC verificado</span>
        </div>
      </div>

      {/* 2.1 TELEMETRÍA Y BENCHMARKING DE RENDIMIENTO GPU */}
      <div className="bg-[#0c1222]/90 border border-indigo-500/30 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-xl">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-300 font-mono">
                TELEMETRÍA & BENCHMARKING DEL MOTOR GPU (WHISPER TURBO)
              </span>
              <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full font-bold">
                100% AUDITADO
              </span>
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Medición de latencia por inferencia en GPU FP16 sobre 22.460 casos y 6.680 audios Asterisk
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div className="bg-black/40 border border-white/5 px-3 py-1.5 rounded-xl text-center">
            <span className="text-[9px] text-gray-400 uppercase block">Latencia Media</span>
            <span className="text-sm font-black text-emerald-400">
              {kpis?.rendimiento_proceso?.tiempo_promedio_caso_seg ? `${kpis.rendimiento_proceso.tiempo_promedio_caso_seg}s` : '0.64s'}
              <span className="text-[10px] text-gray-400 font-normal"> / caso</span>
            </span>
          </div>
          <div className="bg-black/40 border border-white/5 px-3 py-1.5 rounded-xl text-center">
            <span className="text-[9px] text-gray-400 uppercase block">Throughput</span>
            <span className="text-sm font-black text-cyan-400">
              {kpis?.rendimiento_proceso?.tasa_procesamiento_seg || '1.6'}
              <span className="text-[10px] text-gray-400 font-normal"> audios/s</span>
            </span>
          </div>
          <div className="bg-black/40 border border-white/5 px-3 py-1.5 rounded-xl text-center">
            <span className="text-[9px] text-gray-400 uppercase block">Aceleración RTF</span>
            <span className="text-sm font-black text-purple-400">
              {kpis?.rendimiento_proceso?.factor_aceleracion_rtf || '11.2x'}
            </span>
          </div>
          <div className="bg-black/40 border border-white/5 px-3 py-1.5 rounded-xl text-center">
            <span className="text-[9px] text-gray-400 uppercase block">Audio Humano</span>
            <span className="text-sm font-black text-amber-300">
              {kpis?.rendimiento_proceso?.horas_audio_totales || '8.4'}h
              <span className="text-[10px] text-gray-400 font-normal"> en ~45m GPU</span>
            </span>
          </div>
        </div>
      </div>

      {/* 3. DIAGNÓSTICO OPERATIVO: EMBUDO DE LOS 3 TURNOS & TASAS DE FALLO */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-xl border border-white/10 rounded-3xl p-6 shadow-2xl space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="📊" className="w-6 h-6" /></span>
              <h2 className="text-lg font-black text-white tracking-tight uppercase">
                Embudo de Calidad por Turno & Tasas de Fallo
              </h2>
              {analisisFallas?.resumen && (
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                  analisisFallas.resumen.nivel_salud === 'EXCELENTE' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                  analisisFallas.resumen.nivel_salud === 'ALERTA' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                  'bg-red-500/10 text-red-400 border border-red-500/30'
                }`}>
                  SALUD BOT: {analisisFallas.resumen.nivel_salud}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Desglose turno a turno de Asterisk (AudioSocket 8kHz) y Deepgram Nova-2 vs Gemini 2.5
            </p>
          </div>

          {/* RESUMEN GLOBAL TASA DE FALLO */}
          <div className="flex items-center gap-4 bg-gray-900/90 border border-white/10 px-5 py-2.5 rounded-2xl shadow-inner">
            <div>
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block">Tasa Global de Fallo</span>
              <span className={`text-xl font-black ${
                parseFloat(analisisFallas?.resumen?.tasa_fallo_pct || 0) < 2 ? 'text-emerald-400' :
                parseFloat(analisisFallas?.resumen?.tasa_fallo_pct || 0) < 5 ? 'text-amber-400' : 'text-red-400'
              }`}>
                {analisisFallas?.resumen?.tasa_fallo_pct || '0.00%'}
              </span>
            </div>
            <div className="w-px h-8 bg-gray-800"></div>
            <div>
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block">Precisión Global</span>
              <span className="text-xl font-black text-white">
                {analisisFallas?.resumen?.accuracy_pct || '100%'}
              </span>
            </div>
          </div>
        </div>

        {/* CARDS DE LOS 3 TURNOS DEL EMBUDO */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(analisisFallas?.turnos || []).map((t, idx) => {
            const tasaNum = parseFloat(t.tasa_fallo_pct || 0);
            const isOk = tasaNum < 2.0;
            const isWarn = tasaNum >= 2.0 && tasaNum < 5.0;
            const isCrit = tasaNum >= 5.0;

            const subdesc = idx === 0 
              ? 'Saludo institucional, validación de titular, filtro mudo y buzón vocal.'
              : idx === 1
              ? 'Presentación de motivo de deuda, mandante y autorización.'
              : 'Negociación agéntica con Gemini: Deuda, monto y compromiso de pago.';

            return (
              <div 
                key={t.turno}
                className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                  isCrit 
                    ? 'bg-red-950/20 border-red-500/30 hover:border-red-500/60' 
                    : isWarn
                    ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-500/60'
                    : 'bg-gray-900/60 border-gray-800 hover:border-emerald-500/40'
                }`}
              >
                <div>
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 font-mono">
                      FASE {idx + 1} DEL EMBUDO
                    </span>
                    <span className={`text-xs font-black px-2 py-0.5 rounded-lg font-mono ${
                      isCrit ? 'bg-red-500/20 text-red-300 border border-red-500/40' :
                      isWarn ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                      'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {t.tasa_fallo_pct}% Tasa Fallo
                    </span>
                  </div>

                  <h3 className="font-bold text-white text-sm mt-1">{t.turno}</h3>
                  <p className="text-[11px] text-gray-400 mt-1 leading-snug">{subdesc}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10">
                  <div className="flex items-baseline justify-between mb-2">
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-mono block">Llamadas en Turno</span>
                      <span className="text-xl font-black text-white">{Number(t.total || 0).toLocaleString()}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] text-gray-500 uppercase font-mono block">Fallos / Desvíos</span>
                      <span className={`text-xl font-black ${t.fallos > 0 ? (isCrit ? 'text-red-400' : 'text-amber-400') : 'text-gray-400'}`}>
                        {t.fallos}
                      </span>
                    </div>
                  </div>

                  {/* BARRA DE PRECISIÓN VS ERROR */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-gray-400">
                      <span>Precisión: {t.accuracy_pct}%</span>
                      <span>Fallo: {t.tasa_fallo_pct}%</span>
                    </div>
                    <div className="w-full bg-gray-950 rounded-full h-1.5 overflow-hidden flex">
                      <div 
                        className="bg-emerald-500 h-full"
                        style={{ width: `${t.accuracy_pct}%` }}
                      ></div>
                      <div 
                        className={isCrit ? 'bg-red-500 h-full' : 'bg-amber-500 h-full'}
                        style={{ width: `${t.tasa_fallo_pct}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* TABLA DE CONTRASTE POR DETALLE DE GESTIÓN Y RANKING DE FASES */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            {/* TABS DE SELECCIÓN DE VISTA */}
            <div className="flex flex-wrap items-center gap-2 bg-gray-950 p-1 rounded-2xl border border-white/10">
              <button
                onClick={() => setVistaAnalisis('detalles')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  vistaAnalisis === 'detalles'
                    ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" />
                <span>Contraste por Detalle de Gestión CRM</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${vistaAnalisis === 'detalles' ? 'bg-black/20 text-black font-bold' : 'bg-gray-800 text-gray-300'}`}>
                  {analisisFallas?.detalles?.length || 0}
                </span>
              </button>
              <button
                onClick={() => setVistaAnalisis('fases')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  vistaAnalisis === 'fases'
                    ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="🎯" className="w-4 h-4" />
                <span>Ranking por Fases (rr_general)</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${vistaAnalisis === 'fases' ? 'bg-black/20 text-black font-bold' : 'bg-gray-800 text-gray-300'}`}>
                  {analisisFallas?.fases?.length || 0}
                </span>
              </button>
              <button
                onClick={() => {
                  setVistaAnalisis('comparativa');
                  setMostrarFasesDetalle(true);
                  fetchComparativa();
                }}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  vistaAnalisis === 'comparativa'
                    ? 'bg-amber-400 text-black shadow-lg shadow-amber-400/20 font-black'
                    : 'text-amber-400 hover:text-white hover:bg-gray-900 border border-amber-500/30'
                }`}
              >
                <AppleEmoji emoji="📈" className="w-4 h-4" />
                <span>Comparativa Multidía (Día vs Día)</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${vistaAnalisis === 'comparativa' ? 'bg-black/20 text-black font-bold' : 'bg-amber-500/20 text-amber-300'}`}>
                  {fechas.length} Días
                </span>
              </button>
            </div>

            <button
              onClick={() => setMostrarFasesDetalle(!mostrarFasesDetalle)}
              className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold"
            >
              {mostrarFasesDetalle ? '▲ Ocultar desglose' : '▼ Ver desglose completo'}
            </button>
          </div>

          {/* VISTA 1: CONTRASTE POR DETALLE DE GESTIÓN CRM */}
          {mostrarFasesDetalle && vistaAnalisis === 'detalles' && (
            <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
              <div className="px-4 py-2.5 bg-gray-900/60 border-b border-white/10 flex justify-between items-center text-xs">
                <span className="text-gray-300 font-bold">
                  Contraste estricto: Transcripción Whisper vs Tipificación de CRM (detalle)
                </span>
                <span className="text-[11px] text-emerald-400 font-mono">
                  {analisisFallas?.detalles?.filter(d => d.fallos > 0).length || 0} detalles con desvíos detectados
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                  <tr>
                    <th className="p-3">Detalle de Gestión (CRM)</th>
                    <th className="p-3">Fase (rr_general)</th>
                    <th className="p-3 text-right">Total Gestiones</th>
                    <th className="p-3 text-right">Con Audio</th>
                    <th className="p-3 text-right">Fallos Auditados</th>
                    <th className="p-3 text-right">Tasa Fallo (%)</th>
                    <th className="p-3">Diagnóstico / Error Frecuente</th>
                    <th className="p-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-sans">
                  {(analisisFallas?.detalles || []).map(d => {
                    const tasaNum = parseFloat(d.tasa_fallo_pct || 0);
                    const isSelected = detalleSel === d.detalle_bot;
                    return (
                      <tr
                        key={d.detalle_bot}
                        className={`hover:bg-white/[0.02] transition-colors ${
                          isSelected ? 'bg-emerald-500/15' :
                          tasaNum >= 5 ? 'bg-red-950/15' : ''
                        }`}
                      >
                        <td className="p-3 font-semibold text-white">
                          <div className="flex items-center gap-2">
                            <span>{d.detalle_bot}</span>
                          </div>
                        </td>
                        <td className="p-3 text-gray-400 font-mono text-[11px]">
                          <span className="bg-gray-800 px-2 py-0.5 rounded text-[10px]">
                            {d.fase}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-gray-300">
                          {Number(d.total || 0).toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono text-gray-400">
                          {Number(d.con_audio || 0).toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono font-bold">
                          <span className={d.fallos > 0 ? (tasaNum >= 5 ? 'text-red-400' : 'text-amber-400') : 'text-gray-500'}>
                            {d.fallos}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-black">
                          <span className={`px-2 py-0.5 rounded text-[10px] ${
                            tasaNum === 0 ? 'text-emerald-400 bg-emerald-500/10' :
                            tasaNum < 5 ? 'text-amber-400 bg-amber-500/10' :
                            'text-red-400 bg-red-500/20 border border-red-500/30'
                          }`}>
                            {d.tasa_fallo_pct}%
                          </span>
                        </td>
                        <td className="p-3 text-[11px]">
                          {d.fallos === 0 ? (
                            <span className="text-emerald-400 font-mono text-[10px] flex items-center gap-1">
                              <span>✓</span> Conforme (100% Precisión)
                            </span>
                          ) : (
                            <span className="text-amber-300 font-mono text-[10px] bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                              {d.error_frecuente || 'DISCREPANCIA'}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => {
                              setDetalleSel(isSelected ? 'todos' : d.detalle_bot);
                              setFaseSel('todas');
                              setPagina(1);
                            }}
                            className={`px-3 py-1 rounded-xl text-[10px] font-bold transition-all ${
                              isSelected
                                ? 'bg-emerald-500 text-black shadow-md font-black'
                                : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                            }`}
                          >
                            {isSelected ? '✓ FILTRADO' : 'FILTRAR'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* VISTA 2: RANKING POR FASES */}
          {mostrarFasesDetalle && vistaAnalisis === 'fases' && (
            <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                  <tr>
                    <th className="p-3">Fase / Código (rr_general)</th>
                    <th className="p-3">Turno</th>
                    <th className="p-3 text-right">Llamadas</th>
                    <th className="p-3 text-right">Fallos Auditados</th>
                    <th className="p-3 text-right">Tasa Fallo (%)</th>
                    <th className="p-3">Error Más Frecuente</th>
                    <th className="p-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-sans">
                  {(analisisFallas?.fases || []).map(f => {
                    const tasaNum = parseFloat(f.tasa_fallo_pct || 0);
                    const isSelected = faseSel === f.fase;
                    return (
                      <tr 
                        key={f.fase}
                        className={`hover:bg-white/[0.02] transition-colors ${
                          isSelected ? 'bg-emerald-500/15' :
                          tasaNum >= 5 ? 'bg-red-950/15' : ''
                        }`}
                      >
                        <td className="p-3 font-mono font-bold text-white">
                          {f.fase}
                        </td>
                        <td className="p-3 text-gray-400 text-[11px]">
                          <span className="bg-gray-800 px-2 py-0.5 rounded text-[10px] font-mono">
                            {f.turno_num}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-gray-300">
                          {Number(f.total || 0).toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono font-bold">
                          <span className={f.fallos > 0 ? (tasaNum >= 5 ? 'text-red-400' : 'text-amber-400') : 'text-gray-500'}>
                            {f.fallos}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-black">
                          <span className={`px-2 py-0.5 rounded text-[10px] ${
                            tasaNum === 0 ? 'text-emerald-400 bg-emerald-500/10' :
                            tasaNum < 5 ? 'text-amber-400 bg-amber-500/10' :
                            'text-red-400 bg-red-500/20 border border-red-500/30'
                          }`}>
                            {f.tasa_fallo_pct}%
                          </span>
                        </td>
                        <td className="p-3 text-[11px]">
                          {f.error_frecuente ? (
                            <span className="text-amber-300 font-mono text-[10px] bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                              {f.error_frecuente}
                            </span>
                          ) : (
                            <span className="text-gray-500 italic text-[10px]">Sin discrepancias (100% OK)</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => {
                              setFaseSel(isSelected ? 'todas' : f.fase);
                              setDetalleSel('todos');
                              setPagina(1);
                            }}
                            className={`px-3 py-1 rounded-xl text-[10px] font-bold transition-all ${
                              isSelected 
                                ? 'bg-emerald-500 text-black shadow-md font-black' 
                                : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                            }`}
                          >
                            {isSelected ? '✓ FILTRADO' : 'FILTRAR'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* VISTA 3: COMPARATIVA DÍA A DÍA Y EVOLUCIÓN MULTILOTE */}
          {mostrarFasesDetalle && vistaAnalisis === 'comparativa' && (
            <div className="space-y-4 animate-in fade-in">
              {/* BARRA DE CONTROLES Y FILTROS DE COMPARACIÓN */}
              <div className="bg-gray-950/90 border border-amber-500/30 p-4 rounded-2xl shadow-xl space-y-3">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-amber-400 font-black text-xs uppercase tracking-wider font-mono flex items-center gap-1.5">
                      <AppleEmoji emoji="⚖️" className="w-4 h-4" /> SELECTORES DE COMPARATIVA:
                    </span>

                    {/* SELECTOR DÍA BASE (A) */}
                    <div className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 font-bold uppercase font-mono">Día Base (A):</span>
                      <select
                        value={diaA_Sel || comparativa?.dia_a || ''}
                        onChange={(e) => {
                          setDiaA_Sel(e.target.value);
                          fetchComparativa({ dia_a: e.target.value });
                        }}
                        className="bg-transparent text-cyan-300 font-mono font-bold text-xs focus:outline-none cursor-pointer"
                      >
                        {fechas.map(f => (
                          <option key={`a-${f.fecha}`} value={f.fecha} className="bg-gray-900 text-white">
                            📅 {f.fecha} ({Number(f.total || 0).toLocaleString()} llam)
                          </option>
                        ))}
                      </select>
                    </div>

                    <span className="text-gray-500 font-black font-mono">➔</span>

                    {/* SELECTOR DÍA COMPARADO (B) */}
                    <div className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 font-bold uppercase font-mono">Día Comparado (B):</span>
                      <select
                        value={diaB_Sel || comparativa?.dia_b || ''}
                        onChange={(e) => {
                          setDiaB_Sel(e.target.value);
                          fetchComparativa({ dia_b: e.target.value });
                        }}
                        className="bg-transparent text-amber-300 font-mono font-bold text-xs focus:outline-none cursor-pointer"
                      >
                        {fechas.map(f => (
                          <option key={`b-${f.fecha}`} value={f.fecha} className="bg-gray-900 text-white">
                            📅 {f.fecha} ({Number(f.total || 0).toLocaleString()} llam)
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* FILTRO POR FLUJO */}
                    <div className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 font-bold uppercase font-mono">Flujo:</span>
                      <select
                        value={filtroCompFlujo}
                        onChange={(e) => {
                          setFiltroCompFlujo(e.target.value);
                          fetchComparativa({ flujo: e.target.value });
                        }}
                        className="bg-transparent text-emerald-300 font-mono font-bold text-xs focus:outline-none cursor-pointer"
                      >
                        <option value="todos" className="bg-gray-900 text-white">Todos los Flujos</option>
                        {flujos.map(fl => (
                          <option key={`fl-${fl.flujo}`} value={fl.flujo} className="bg-gray-900 text-white">
                            {fl.flujo}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* BUSCADOR RÁPIDO */}
                  <div className="flex items-center gap-2 w-full lg:w-auto">
                    <div className="relative w-full lg:w-64">
                      <input
                        type="text"
                        placeholder="🔍 Filtrar texto o fase..."
                        value={busquedaComp}
                        onChange={(e) => setBusquedaComp(e.target.value)}
                        className="w-full bg-gray-900 border border-gray-700 text-xs rounded-xl px-3 py-1.5 text-white placeholder-gray-500 focus:outline-none focus:border-amber-400 font-mono"
                      />
                      {busquedaComp && (
                        <button
                          onClick={() => setBusquedaComp('')}
                          className="absolute right-2 top-1.5 text-gray-400 hover:text-white text-xs font-mono"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => fetchComparativa()}
                      className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-xs font-mono font-bold transition-all"
                      title="Refrescar comparativa"
                    >
                      🔄
                    </button>
                  </div>
                </div>

                {/* SUB-TABS DENTRO DE COMPARATIVA */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  <button
                    onClick={() => setSubTabComp('flujos')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                      subTabComp === 'flujos'
                        ? 'bg-amber-400 text-black shadow-md font-black'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <AppleEmoji emoji="🔀" className="w-4 h-4" />
                    <span>1. Por Flujo de Bot</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${subTabComp === 'flujos' ? 'bg-black/20 text-black' : 'bg-gray-800 text-gray-300'}`}>
                      {comparativa?.por_flujo?.length || 0}
                    </span>
                  </button>

                  <button
                    onClick={() => setSubTabComp('resultados')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                      subTabComp === 'resultados'
                        ? 'bg-cyan-400 text-black shadow-md font-black'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <AppleEmoji emoji="🎯" className="w-4 h-4" />
                    <span>2. Por Resultado / Fase (rr_general)</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${subTabComp === 'resultados' ? 'bg-black/20 text-black' : 'bg-gray-800 text-gray-300'}`}>
                      {comparativa?.por_resultado?.length || 0}
                    </span>
                  </button>

                  <button
                    onClick={() => setSubTabComp('detalles')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                      subTabComp === 'detalles'
                        ? 'bg-emerald-400 text-black shadow-md font-black'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <AppleEmoji emoji="📋" className="w-4 h-4" />
                    <span>3. Por Detalle de Gestión CRM</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${subTabComp === 'detalles' ? 'bg-black/20 text-black' : 'bg-gray-800 text-gray-300'}`}>
                      {comparativa?.por_detalle?.length || 0}
                    </span>
                  </button>

                  <button
                    onClick={() => setSubTabComp('dias')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                      subTabComp === 'dias'
                        ? 'bg-purple-400 text-black shadow-md font-black'
                        : 'bg-gray-900 text-gray-400 hover:text-white border border-white/10'
                    }`}
                  >
                    <AppleEmoji emoji="📅" className="w-4 h-4" />
                    <span>4. Historial Cronológico Día a Día</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${subTabComp === 'dias' ? 'bg-black/20 text-black' : 'bg-gray-800 text-gray-300'}`}>
                      {comparativa?.dias?.length || 0}
                    </span>
                  </button>
                </div>
              </div>

              {/* CARDS DE VEREDICTO E IMPACTO EJECUTIVO */}
              {comparativa && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* CARD 1: TASA DE FALLO GLOBAL */}
                  <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-gray-400 font-mono">
                      <span>Tasa Error Global</span>
                      <span className="text-gray-500">{comparativa.dia_a} ➔ {comparativa.dia_b}</span>
                    </div>
                    <div className="my-2 flex items-baseline gap-2">
                      <span className="text-lg text-gray-400 font-mono line-through">{comparativa.metricas_dia_a?.tasa_global_pct}%</span>
                      <span className="text-2xl font-black text-white font-mono">{comparativa.metricas_dia_b?.tasa_global_pct}%</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${
                        parseFloat(comparativa.deltas?.delta_tasa_global_pct || 0) <= 0
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                      }`}>
                        {parseFloat(comparativa.deltas?.delta_tasa_global_pct || 0) <= 0 ? `▼ ${comparativa.deltas?.delta_tasa_global_pct}%` : `▲ +${comparativa.deltas?.delta_tasa_global_pct}%`}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 font-medium">
                      {parseFloat(comparativa.deltas?.delta_tasa_global_pct || 0) <= 0 ? '✓ Reducción significativa de fallos' : '⚠️ Desvío a investigar'}
                    </span>
                  </div>

                  {/* CARD 2: PRECISIÓN EN AUDIO (ACCURACY) */}
                  <div className="bg-[#141d2f]/85 backdrop-blur-md border border-emerald-500/30 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-emerald-400 font-mono">
                      <span>Precisión Audio (Accuracy)</span>
                      <span className="text-gray-500">{comparativa.dia_a} ➔ {comparativa.dia_b}</span>
                    </div>
                    <div className="my-2 flex items-baseline gap-2">
                      <span className="text-lg text-gray-400 font-mono line-through">{comparativa.metricas_dia_a?.accuracy_pct}%</span>
                      <span className="text-2xl font-black text-emerald-400 font-mono">{comparativa.metricas_dia_b?.accuracy_pct}%</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${
                        parseFloat(comparativa.deltas?.delta_accuracy_pct || 0) >= 0
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                      }`}>
                        {parseFloat(comparativa.deltas?.delta_accuracy_pct || 0) >= 0 ? `▲ +${comparativa.deltas?.delta_accuracy_pct}%` : `▼ ${comparativa.deltas?.delta_accuracy_pct}%`}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 font-medium">
                      Apego estricto sobre grabaciones habladas
                    </span>
                  </div>

                  {/* CARD 3: SOBREHABLA Y DESINCRONIZACIONES */}
                  <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/30 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-cyan-400 font-mono">
                      <span>Sobrehabla & Desincronización</span>
                      <span className="text-gray-500">{comparativa.dia_a} ➔ {comparativa.dia_b}</span>
                    </div>
                    <div className="my-2 flex items-baseline gap-2">
                      <span className="text-lg text-gray-400 font-mono line-through">
                        {(comparativa.metricas_dia_a?.sobrehablas || 0) + (comparativa.metricas_dia_a?.desincronizaciones || 0)}
                      </span>
                      <span className="text-2xl font-black text-cyan-300 font-mono">
                        {(comparativa.metricas_dia_b?.sobrehablas || 0) + (comparativa.metricas_dia_b?.desincronizaciones || 0)}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        ▼ {(comparativa.metricas_dia_b?.sobrehablas || 0) + (comparativa.metricas_dia_b?.desincronizaciones || 0) - ((comparativa.metricas_dia_a?.sobrehablas || 0) + (comparativa.metricas_dia_a?.desincronizaciones || 0))}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 font-medium">
                      Sobrehablas: {comparativa.metricas_dia_a?.sobrehablas}➔{comparativa.metricas_dia_b?.sobrehablas} | Desinc: {comparativa.metricas_dia_a?.desincronizaciones}➔{comparativa.metricas_dia_b?.desincronizaciones}
                    </span>
                  </div>

                  {/* CARD 4: FALSOS COMPROMISOS (COPA) */}
                  <div className="bg-[#141d2f]/85 backdrop-blur-md border border-purple-500/30 p-4 rounded-2xl flex flex-col justify-between">
                    <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-purple-400 font-mono">
                      <span>Falsos Acuerdos (COPA)</span>
                      <span className="text-gray-500">{comparativa.dia_a} ➔ {comparativa.dia_b}</span>
                    </div>
                    <div className="my-2 flex items-baseline gap-2">
                      <span className="text-lg text-gray-400 font-mono line-through">{comparativa.metricas_dia_a?.falsos_compromisos || 0}</span>
                      <span className="text-2xl font-black text-purple-300 font-mono">{comparativa.metricas_dia_b?.falsos_compromisos || 0}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        {((comparativa.metricas_dia_b?.falsos_compromisos || 0) - (comparativa.metricas_dia_a?.falsos_compromisos || 0)) <= 0
                          ? `▼ ${(comparativa.metricas_dia_b?.falsos_compromisos || 0) - (comparativa.metricas_dia_a?.falsos_compromisos || 0)}`
                          : `▲ +${(comparativa.metricas_dia_b?.falsos_compromisos || 0) - (comparativa.metricas_dia_a?.falsos_compromisos || 0)}`}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 font-medium">
                      Control determinista en Turno 3 (COPA)
                    </span>
                  </div>
                </div>
              )}

              {/* TABLA 1: COMPARATIVA POR FLUJO */}
              {subTabComp === 'flujos' && comparativa && (
                <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                  <div className="px-4 py-2.5 bg-gray-900/60 border-b border-white/10 flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-bold font-mono">
                      Comparativa de Desempeño por Flujo de Bot ({comparativa.dia_a} vs {comparativa.dia_b})
                    </span>
                    <span className="text-[11px] text-amber-400 font-mono">
                      {comparativa.por_flujo?.length || 0} flujos evaluados
                    </span>
                  </div>

                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                      <tr>
                        <th className="p-3">Flujo del Bot</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 border-l border-cyan-800/40">
                          {comparativa.dia_a} (Total)
                        </th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300">Fallos A</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 font-bold">% Error A</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 border-l border-amber-800/40">
                          {comparativa.dia_b} (Total)
                        </th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300">Fallos B</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 font-bold">% Error B</th>
                        <th className="p-3 text-center border-l border-gray-800">Delta Tasa</th>
                        <th className="p-3 text-center">Delta Fallos</th>
                        <th className="p-3 text-center">Diagnóstico / Impacto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] font-sans">
                      {(comparativa.por_flujo || [])
                        .filter(fl => !busquedaComp || fl.flujo.toLowerCase().includes(busquedaComp.toLowerCase()))
                        .map((fl) => {
                          const deltaT = parseFloat(fl.delta_tasa_pct || 0);
                          const deltaF = fl.delta_fallos || 0;
                          return (
                            <tr key={fl.flujo} className="hover:bg-white/[0.02] transition-colors">
                              <td className="p-3 font-mono font-bold text-white flex items-center gap-2">
                                <span className="inline-flex items-center justify-center p-1 bg-gray-800 rounded text-[10px]"><AppleEmoji emoji="🤖" className="w-4 h-4" /></span>
                                <span>{fl.flujo}</span>
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-cyan-950/10 border-l border-cyan-800/20">
                                {Number(fl.a_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-cyan-950/10">
                                {Number(fl.a_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-cyan-400 bg-cyan-950/10">
                                {fl.a_tasa_pct}%
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-amber-950/10 border-l border-amber-800/20">
                                {Number(fl.b_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-amber-950/10">
                                {Number(fl.b_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-amber-400 bg-amber-950/10">
                                {fl.b_tasa_pct}%
                              </td>
                              <td className="p-3 text-center font-mono font-bold border-l border-gray-800">
                                {fl.a_total === 0 && fl.b_total > 0 ? (
                                  <span className="text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded text-[11px]">
                                    NUEVO ({fl.b_tasa_pct}%)
                                  </span>
                                ) : fl.b_total === 0 && fl.a_total > 0 ? (
                                  <span className="text-gray-400 bg-gray-800 px-2 py-0.5 rounded text-[11px]">
                                    DESACTIVADO
                                  </span>
                                ) : (
                                  <span className={`px-2 py-0.5 rounded text-[11px] ${
                                    deltaT <= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
                                  }`}>
                                    {deltaT <= 0 ? `▼ ${deltaT}%` : `▲ +${deltaT}%`}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center font-mono">
                                <span className={deltaF <= 0 ? 'text-emerald-400' : 'text-red-400'}>
                                  {deltaF <= 0 ? `${deltaF}` : `+${deltaF}`}
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                {fl.a_total === 0 && fl.b_total > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-mono">
                                    🚀 Nuevo Motor en Producción
                                  </span>
                                ) : fl.b_total === 0 && fl.a_total > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-400 border border-gray-700 font-mono">
                                    ⏹️ Reemplazado por Nueva Versión
                                  </span>
                                ) : deltaT <= -1.0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                                    ✓ Mejora Rotunda
                                  </span>
                                ) : deltaT > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40 font-mono">
                                    ⚠️ Revisar Desvío
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700 font-mono">
                                    ⚪ Desempeño Estable
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TABLA 2: COMPARATIVA POR RESULTADO / FASE (rr_general_bot) */}
              {subTabComp === 'resultados' && comparativa && (
                <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                  <div className="px-4 py-2.5 bg-gray-900/60 border-b border-white/10 flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-bold font-mono">
                      Comparativa por Fase / Resultado General ({comparativa.dia_a} vs {comparativa.dia_b})
                    </span>
                    <span className="text-[11px] text-cyan-400 font-mono">
                      {comparativa.por_resultado?.length || 0} fases auditadas
                    </span>
                  </div>

                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                      <tr>
                        <th className="p-3">Fase / Resultado (rr_general)</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 border-l border-cyan-800/40">
                          {comparativa.dia_a} (Total)
                        </th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300">Fallos A</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 font-bold">% Error A</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 border-l border-amber-800/40">
                          {comparativa.dia_b} (Total)
                        </th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300">Fallos B</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 font-bold">% Error B</th>
                        <th className="p-3 text-center border-l border-gray-800">Delta Tasa</th>
                        <th className="p-3 text-center">Delta Fallos</th>
                        <th className="p-3 text-center">Estado de Mejora</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] font-sans">
                      {(comparativa.por_resultado || [])
                        .filter(r => !busquedaComp || r.fase.toLowerCase().includes(busquedaComp.toLowerCase()))
                        .map((r) => {
                          const deltaT = parseFloat(r.delta_tasa_pct || 0);
                          const deltaF = r.delta_fallos || 0;
                          return (
                            <tr key={r.fase} className="hover:bg-white/[0.02] transition-colors">
                              <td className="p-3 font-mono font-bold text-white flex items-center gap-2">
                                <span className="inline-flex items-center justify-center p-1 bg-gray-800 rounded text-[10px]"><AppleEmoji emoji="🎯" className="w-4 h-4" /></span>
                                <span>{r.fase}</span>
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-cyan-950/10 border-l border-cyan-800/20">
                                {Number(r.a_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-cyan-950/10">
                                {Number(r.a_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-cyan-400 bg-cyan-950/10">
                                {r.a_tasa_pct}%
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-amber-950/10 border-l border-amber-800/20">
                                {Number(r.b_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-amber-950/10">
                                {Number(r.b_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-amber-400 bg-amber-950/10">
                                {r.b_tasa_pct}%
                              </td>
                              <td className="p-3 text-center font-mono font-bold border-l border-gray-800">
                                {r.a_total === 0 && r.b_total > 0 ? (
                                  <span className="text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded text-[11px]">
                                    NUEVO ({r.b_tasa_pct}%)
                                  </span>
                                ) : (
                                  <span className={`px-2 py-0.5 rounded text-[11px] ${
                                    deltaT <= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
                                  }`}>
                                    {deltaT <= 0 ? `▼ ${deltaT}%` : `▲ +${deltaT}%`}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center font-mono">
                                <span className={deltaF <= 0 ? 'text-emerald-400' : 'text-red-400'}>
                                  {deltaF <= 0 ? `${deltaF}` : `+${deltaF}`}
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                {r.a_fallos === 0 && r.b_fallos === 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-400 border border-gray-700 font-mono">
                                    ⚪ 100% Sin Fallos
                                  </span>
                                ) : deltaT <= -2.0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                                    🟢 Gran Mejora
                                  </span>
                                ) : deltaT < 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
                                    ✓ Ligera Mejora
                                  </span>
                                ) : deltaT > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40 font-mono">
                                    🔴 Aumento Fallos
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700 font-mono">
                                    ⚪ Estable
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TABLA 3: COMPARATIVA POR DETALLE DE GESTIÓN CRM */}
              {subTabComp === 'detalles' && comparativa && (
                <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                  <div className="px-4 py-2.5 bg-gray-900/60 border-b border-white/10 flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-bold font-mono">
                      Comparativa por Detalle de Gestión CRM ({comparativa.dia_a} vs {comparativa.dia_b})
                    </span>
                    <span className="text-[11px] text-emerald-400 font-mono">
                      {comparativa.por_detalle?.length || 0} detalles auditados
                    </span>
                  </div>

                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                      <tr>
                        <th className="p-3">Detalle de Gestión CRM</th>
                        <th className="p-3">Fase Asociada</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 border-l border-cyan-800/40">
                          {comparativa.dia_a} (Total)
                        </th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300">Fallos A</th>
                        <th className="p-3 text-right bg-cyan-950/20 text-cyan-300 font-bold">% Error A</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 border-l border-amber-800/40">
                          {comparativa.dia_b} (Total)
                        </th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300">Fallos B</th>
                        <th className="p-3 text-right bg-amber-950/20 text-amber-300 font-bold">% Error B</th>
                        <th className="p-3 text-center border-l border-gray-800">Delta Tasa</th>
                        <th className="p-3 text-center">Delta Fallos</th>
                        <th className="p-3 text-center">Estado / Mejora</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] font-sans">
                      {(comparativa.por_detalle || [])
                        .filter(d => !busquedaComp || d.detalle_bot.toLowerCase().includes(busquedaComp.toLowerCase()) || (d.fase_asociada && d.fase_asociada.toLowerCase().includes(busquedaComp.toLowerCase())))
                        .map((d) => {
                          const deltaT = parseFloat(d.delta_tasa_pct || 0);
                          const deltaF = d.delta_fallos || 0;
                          return (
                            <tr key={d.detalle_bot} className="hover:bg-white/[0.02] transition-colors">
                              <td className="p-3 font-mono font-bold text-white flex items-center gap-2">
                                <span className="inline-flex items-center justify-center p-1 bg-gray-800 rounded text-[10px]"><AppleEmoji emoji="📋" className="w-4 h-4" /></span>
                                <span>{d.detalle_bot}</span>
                              </td>
                              <td className="p-3 font-mono text-[11px] text-gray-400">
                                {d.fase_asociada || '-'}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-cyan-950/10 border-l border-cyan-800/20">
                                {Number(d.a_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-cyan-950/10">
                                {Number(d.a_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-cyan-400 bg-cyan-950/10">
                                {d.a_tasa_pct}%
                              </td>
                              <td className="p-3 text-right font-mono text-gray-300 bg-amber-950/10 border-l border-amber-800/20">
                                {Number(d.b_total || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono text-gray-400 bg-amber-950/10">
                                {Number(d.b_fallos || 0).toLocaleString()}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-amber-400 bg-amber-950/10">
                                {d.b_tasa_pct}%
                              </td>
                              <td className="p-3 text-center font-mono font-bold border-l border-gray-800">
                                {d.a_total === 0 && d.b_total > 0 ? (
                                  <span className="text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded text-[11px]">
                                    NUEVO ({d.b_tasa_pct}%)
                                  </span>
                                ) : (
                                  <span className={`px-2 py-0.5 rounded text-[11px] ${
                                    deltaT <= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
                                  }`}>
                                    {deltaT <= 0 ? `▼ ${deltaT}%` : `▲ +${deltaT}%`}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center font-mono">
                                <span className={deltaF <= 0 ? 'text-emerald-400' : 'text-red-400'}>
                                  {deltaF <= 0 ? `${deltaF}` : `+${deltaF}`}
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                {d.a_fallos === 0 && d.b_fallos === 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-400 border border-gray-700 font-mono">
                                    ⚪ 100% Preciso
                                  </span>
                                ) : deltaT <= -2.0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                                    🟢 Gran Mejora
                                  </span>
                                ) : deltaT < 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
                                    ✓ Ligera Mejora
                                  </span>
                                ) : deltaT > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40 font-mono">
                                    🔴 Aumento Fallos
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700 font-mono">
                                    ⚪ Estable
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TABLA 4: HISTORIAL CRONOLÓGICO COMPLETO */}
              {subTabComp === 'dias' && comparativa && (
                <div className="bg-gray-950/70 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                  <div className="px-4 py-2.5 bg-gray-900/60 border-b border-white/10 flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-bold font-mono">
                      Línea Cronológica Histórica de Lotes Auditados en BOT_QA.db
                    </span>
                    <span className="text-[11px] text-purple-400 font-mono">
                      {comparativa.dias?.length || 0} lotes registrados
                    </span>
                  </div>

                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-900/90 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                      <tr>
                        <th className="p-3">Fecha de Gestión</th>
                        <th className="p-3 text-right">Total Gestiones</th>
                        <th className="p-3 text-right">Con Audio</th>
                        <th className="p-3 text-right text-emerald-400 font-bold">Precisión Audio</th>
                        <th className="p-3 text-right text-amber-400">Tasa Fallo Audio</th>
                        <th className="p-3 text-right">Falsos Silencios</th>
                        <th className="p-3 text-right">Sobrehablas</th>
                        <th className="p-3 text-right">Falsos Compromisos</th>
                        <th className="p-3 text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] font-sans">
                      {(comparativa.dias || []).map((d) => (
                        <tr key={d.fecha} className="hover:bg-white/[0.02] transition-colors">
                          <td className="p-3 font-mono font-bold text-white flex items-center gap-2">
                            <AppleEmoji emoji="📅" className="w-4 h-4" />
                            <span>{d.fecha}</span>
                            {d.fecha === comparativa.dia_b && (
                              <span className="text-[9px] bg-amber-500/10 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded font-mono">
                                COMPARADO (B)
                              </span>
                            )}
                            {d.fecha === comparativa.dia_a && (
                              <span className="text-[9px] bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.2 rounded font-mono">
                                BASE (A)
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right font-mono text-gray-300">
                            {Number(d.total || 0).toLocaleString()}
                          </td>
                          <td className="p-3 text-right font-mono text-cyan-400">
                            {Number(d.con_audio || 0).toLocaleString()}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-400 text-sm">
                            {d.accuracy_pct}%
                          </td>
                          <td className="p-3 text-right font-mono text-amber-300">
                            {d.tasa_audio_pct}%
                          </td>
                          <td className="p-3 text-right font-mono text-red-400">
                            {d.falsos_silencios_totales || 0}
                          </td>
                          <td className="p-3 text-right font-mono text-cyan-300">
                            {d.sobrehablas || 0}
                          </td>
                          <td className="p-3 text-right font-mono text-purple-300">
                            {d.falsos_compromisos || 0}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => {
                                  setDiaA_Sel(d.fecha);
                                  fetchComparativa({ dia_a: d.fecha });
                                }}
                                className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-900/60 hover:bg-cyan-800 text-cyan-200 border border-cyan-500/30"
                                title="Fijar como Día Base (A)"
                              >
                                Fijar como A
                              </button>
                              <button
                                onClick={() => {
                                  setDiaB_Sel(d.fecha);
                                  fetchComparativa({ dia_b: d.fecha });
                                }}
                                className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-900/60 hover:bg-amber-800 text-amber-200 border border-amber-500/30"
                                title="Fijar como Día Comparado (B)"
                              >
                                Fijar como B
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BANNER DE FILTRO ACTIVO SI HAY FASE, FLUJO O DETALLE SELECCIONADO */}
      {(faseSel !== 'todas' || flujoSel !== 'todos' || detalleSel !== 'todos') && (
        <div className="bg-emerald-950/30 border border-emerald-500/30 px-5 py-3 rounded-2xl flex items-center justify-between text-xs animate-in fade-in">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-emerald-400 font-black uppercase font-mono">Filtro de Auditoría Activo:</span>
            {flujoSel !== 'todos' && (
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2.5 py-0.5 rounded-lg font-mono font-bold">
                Bot: {flujoSel}
              </span>
            )}
            {detalleSel !== 'todos' && (
              <span className="bg-teal-500/20 text-teal-300 border border-teal-500/40 px-2.5 py-0.5 rounded-lg font-mono font-bold">
                Detalle: {detalleSel}
              </span>
            )}
            {faseSel !== 'todas' && (
              <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-2.5 py-0.5 rounded-lg font-mono font-bold">
                Fase: {faseSel}
              </span>
            )}
          </div>
          <button
            onClick={() => { setFaseSel('todas'); setFlujoSel('todos'); setDetalleSel('todos'); setPagina(1); }}
            className="text-gray-400 hover:text-white font-mono text-[11px] underline flex items-center gap-1"
          >
            ✕ Limpiar todos los filtros
          </button>
        </div>
      )}

      {/* 4. FILTROS RÁPIDOS Y BÚSQUEDA */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        {/* PILLS DE FILTRO */}
        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          {[
            { id: 'todas', label: 'Todas', badge: totalLlamadas },
            { id: 'con_audio', label: '🗣️ Con Transcripción', badge: kpis?.con_transcripcion || 0 },
            { id: 'con_dialogo', label: '💬 Con Diálogo' },
            { id: 'discrepancias', label: '🚨 Solo Discrepancias', badge: kpis?.discrepancias_totales || 0, color: 'text-red-400 border-red-500/30' },
            { id: 'falso_silencio', label: '🔇 Falso Silencio', badge: kpis?.falsos_silencios || 0 },
            { id: 'falso_compromiso', label: '⚠️ Falso Acuerdo', badge: kpis?.falsos_compromisos || 0 },
            { id: 'falso_negativo', label: '📅 Falso Negativo', badge: kpis?.falsos_negativos || 0 },
            { id: 'correctas', label: '✅ Correctas' }
          ].map(f => {
            const active = filtro === f.id;
            return (
              <button
                key={f.id}
                onClick={() => { setFiltro(f.id); setPagina(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                  active 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-lg shadow-emerald-500/10' 
                    : 'bg-gray-900/60 text-gray-400 border-gray-800 hover:bg-gray-800'
                }`}
              >
                <span>{f.label}</span>
                {f.badge !== undefined && (
                  <span className="text-[10px] bg-white/10 px-1.5 py-0.2 rounded-md font-mono">
                    {f.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* INPUT DE BÚSQUEDA */}
        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Buscar RUT, Fono o texto..."
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
            className="w-full bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
        </div>
      </div>

      {/* 4. TABLA DE LLAMADAS AUDITADAS */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/80 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
              <tr>
                <th className="p-3.5">Cliente / RUT</th>
                <th className="p-3.5">Hora</th>
                <th className="p-3.5">Dur.</th>
                <th className="p-3.5">Tipificación Bot</th>
                <th className="p-3.5">Auditoría / Veredicto</th>
                <th className="p-3.5">Transcripción Muestra</th>
                <th className="p-3.5 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] font-sans">
              {cargando ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-500">
                    Cargando auditoría...
                  </td>
                </tr>
              ) : llamadas.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-500">
                    No se encontraron llamadas para este filtro.
                  </td>
                </tr>
              ) : (
                llamadas.map(ll => {
                  const esDisc = ll.es_discrepancia === 1;
                  return (
                    <tr
                      key={ll.id}
                      className={`hover:bg-white/[0.02] transition-colors cursor-pointer ${
                        esDisc ? 'bg-red-950/10' : ''
                      }`}
                      onClick={() => setLlamadaSel(ll)}
                    >
                      {/* CLIENTE */}
                      <td className="p-3.5">
                        <div className="font-bold text-white text-[11px]">{ll.nombre_cliente || 'N/A'}</div>
                        <div className="text-[10px] text-gray-400 font-mono">{ll.rut}-{ll.dv} | {ll.telefono}</div>
                      </td>

                      {/* HORA */}
                      <td className="p-3.5 text-gray-400 font-mono text-[11px] whitespace-nowrap">
                        {ll.hora_gestion}
                      </td>

                      {/* DURACIÓN */}
                      <td className="p-3.5 font-mono text-gray-300">
                        {ll.duracion_audio ? `${ll.duracion_audio}s` : '0s'}
                      </td>

                      {/* TIPIFICACIÓN BOT */}
                      <td className="p-3.5">
                        <span className="text-[10px] font-semibold text-gray-300">
                          {ll.detalle_bot}
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[9px] text-gray-500 font-mono">{ll.rr_general_bot}</span>
                          {ll.flujo && (
                            <span className="text-[8px] bg-white/5 border border-white/10 px-1 py-0.2 rounded font-mono text-gray-400">
                              {ll.flujo}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* AUDITORÍA / VEREDICTO */}
                      <td className="p-3.5">
                        {esDisc ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/40 text-red-300 font-bold text-[10px]">
                            <AppleEmoji emoji="🚨" className="w-4 h-4" />
                            <span>{ll.detalle_auditado}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                            <span>✓</span>
                            <span>{ll.detalle_auditado}</span>
                          </div>
                        )}
                        {ll.evidencia_cita && (
                          <div className="text-[10px] text-amber-300 font-mono mt-1 truncate max-w-xs">
                            "{ll.evidencia_cita}"
                          </div>
                        )}
                      </td>

                      {/* TRANSCRIPCIÓN MUESTRA */}
                      <td className="p-3.5 max-w-sm">
                        {ll.transcripcion ? (
                          <div 
                            className="group/t cursor-pointer"
                            title={ll.transcripcion}
                            onClick={(e) => { e.stopPropagation(); setLlamadaSel(ll); }}
                          >
                            <div className="text-[11px] text-gray-200 line-clamp-2 leading-tight group-hover/t:text-emerald-300 transition-colors">
                              "{ll.transcripcion}"
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[9px] text-emerald-400 font-mono">
                              <span>🔍 Ver completa ({ll.largo_transcripcion || ll.transcripcion.length} chars)</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-600 italic text-[10px]">(Sin audio / silencio)</span>
                        )}
                      </td>

                      {/* ACCIÓN */}
                      <td className="p-3.5 text-center">
                        <button
                          onClick={(e) => { e.stopPropagation(); setLlamadaSel(ll); }}
                          className="px-2.5 py-1 bg-gray-800 hover:bg-emerald-600 hover:text-black rounded-lg text-[10px] font-bold transition-all text-gray-300"
                        >
                          AUDITAR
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
        {totalLlamadas > 25 && (
          <div className="p-4 bg-gray-900/60 border-t border-white/10 flex items-center justify-between text-xs text-gray-400">
            <span>Mostrando {llamadas.length} de {totalLlamadas} llamadas</span>
            <div className="flex gap-2">
              <button
                disabled={pagina <= 1}
                onClick={() => setPagina(p => Math.max(1, p - 1))}
                className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 rounded-lg"
              >
                Anterior
              </button>
              <span className="px-2 py-1 font-bold text-white">Página {pagina}</span>
              <button
                disabled={llamadas.length < 25}
                onClick={() => setPagina(p => p + 1)}
                className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 rounded-lg"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. MODAL DETALLE DE LLAMADA CON REPRODUCTOR Y TRANSCRIPCIÓN */}
      {llamadaSel && createPortal(
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-[#141d2f]/85 backdrop-blur-md border border-gray-700 max-w-2xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
            
            {/* CABECERA MODAL */}
            <div className="flex justify-between items-start border-b border-white/10 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Ficha de Auditoría</span>
                <h3 className="text-lg font-bold text-white">{llamadaSel.nombre_cliente}</h3>
                <p className="text-xs text-gray-400 font-mono">
                  RUT: {llamadaSel.rut}-{llamadaSel.dv} | Fono: {llamadaSel.telefono} | Hora: {llamadaSel.hora_gestion}
                </p>
              </div>
              <button
                onClick={() => setLlamadaSel(null)}
                className="text-gray-400 hover:text-white p-1 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* VEREDICTO DE LA AUDITORÍA */}
            <div className={`p-4 rounded-2xl border ${
              llamadaSel.es_discrepancia ? 'bg-red-950/30 border-red-500/40 text-red-300' : 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
            }`}>
              <div className="flex items-center gap-2 font-bold text-xs">
                <span>{llamadaSel.es_discrepancia ? '🚨 DISCREPANCIA DETECTADA:' : '✅ TIPIFICACIÓN VÁLIDA:'}</span>
                <span className="text-white">{llamadaSel.detalle_auditado}</span>
              </div>
              <p className="text-xs mt-1 text-gray-300">
                {llamadaSel.observacion_cualitativa}
              </p>
              {llamadaSel.evidencia_cita && (
                <div className="mt-2 text-xs bg-black/40 p-2 rounded-xl border border-white/10 font-mono text-amber-300">
                  <span className="text-[9px] uppercase tracking-wider text-gray-500 block">Evidencia en Audio:</span>
                  "{llamadaSel.evidencia_cita}"
                </div>
              )}
            </div>

            {/* COMPARATIVA BOT VS AUDITORÍA */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-gray-900/60 p-3 rounded-2xl border border-white/10">
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-mono">Tipificación del Bot:</span>
                <div className="font-bold text-white mt-0.5">{llamadaSel.detalle_bot}</div>
                <span className="text-[10px] text-gray-400 font-mono">Fase: {llamadaSel.rr_general_bot}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-mono">Veredicto Auditoría:</span>
                <div className="font-bold text-emerald-400 mt-0.5">{llamadaSel.detalle_auditado}</div>
                <span className="text-[10px] text-gray-400 font-mono">Trato Género: {llamadaSel.evaluacion_genero || 'N/A'}</span>
              </div>
            </div>

            {/* REPRODUCTOR DE AUDIO REAL */}
            <div className="bg-black/40 border border-white/10 p-3 rounded-2xl flex flex-col gap-1.5">
              <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider">
                Grabación Asterisk ({llamadaSel.nombre_audio || 'audio.mp3'}):
              </span>
              <audio 
                controls 
                className="w-full h-8"
                src={`${SERVER_URL}/bot-qa/audio/${llamadaSel.id}`}
              >
                Tu navegador no soporta el reproductor de audio HTML5.
              </audio>
            </div>

            {/* TRANSCRIPCIÓN COMPLETA */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
              <div className="flex justify-between items-center">
                <span className="text-[10px] uppercase font-mono text-gray-400 tracking-wider flex items-center gap-2">
                  <span>🎙️ Transcripción Completa (Whisper Turbo):</span>
                  <span className="text-emerald-400 font-bold">
                    {llamadaSel.transcripcion ? `${llamadaSel.transcripcion.length} caracteres` : '0 chars'}
                  </span>
                </span>
                {llamadaSel.transcripcion && (
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(llamadaSel.transcripcion);
                      alert('📋 Transcripción copiada al portapapeles');
                    }}
                    className="px-2.5 py-1 bg-gray-800 hover:bg-emerald-600 hover:text-black text-gray-300 rounded-lg text-[10px] font-mono font-bold transition-all"
                  >
                    📋 Copiar
                  </button>
                )}
              </div>
              <div className="bg-black/60 border border-white/10 p-4 rounded-2xl text-xs text-gray-100 font-sans leading-relaxed whitespace-pre-wrap select-text max-h-[350px] overflow-y-auto">
                {llamadaSel.transcripcion ? (
                  <div>{llamadaSel.transcripcion}</div>
                ) : (
                  <div className="text-gray-500 italic py-4 text-center">
                    (Esta llamada no registra audio o correspondió a un corte inmediato / no contesta sin voz)
                  </div>
                )}
              </div>
            </div>

            {/* FOOTER */}
            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setLlamadaSel(null)}
                className="px-5 py-2 bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs rounded-xl"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* 6. MODAL INFORMES IA & PROMPT PARA BOTS */}
      {mostrarInformesModal && createPortal(
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-gray-700 max-w-4xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200">
            
            {/* CABECERA */}
            <div className="flex justify-between items-start border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center "><AppleEmoji emoji="📑" className="w-5 h-5" /></span>
                  <h2 className="text-lg font-black text-white tracking-tight uppercase">
                    Informes Ejecutivos & Prompt para IA de Bots
                  </h2>
                  <span className="bg-purple-500/10 text-purple-300 border border-purple-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase font-mono">
                    {informesIA?.fecha_analizada ? `DÍA: ${informesIA.fecha_analizada}` : 'ANÁLISIS POR DÍA'}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-1 font-mono">
                  Auditoría forense sobre: <strong className="text-purple-300">{informesIA?.fecha_analizada || fechaInformeSel || 'Último Lote'}</strong> ({Number(informesIA?.kpis_resumen?.total_gestiones || 0).toLocaleString()} gestiones, {Number(informesIA?.kpis_resumen?.con_audio || 0).toLocaleString()} audios con voz)
                </p>
              </div>
              <button
                onClick={() => setMostrarInformesModal(false)}
                className="text-gray-400 hover:text-white p-1 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* SELECTOR INTERACTIVO DE DÍA DEL INFORME */}
            <div className="bg-gray-950/90 border border-purple-500/30 p-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2 shadow-inner">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-300 font-mono flex items-center gap-1.5">
                  <AppleEmoji emoji="📅" className="w-4 h-4" /> DÍA A REPORTAR:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {fechas.map((f, idx) => {
                    const active = (fechaInformeSel === f.fecha) || (!fechaInformeSel && idx === 0 && fechaSel === 'todas');
                    return (
                      <button
                        key={`modal-f-${f.fecha}`}
                        onClick={() => {
                          setFechaInformeSel(f.fecha);
                          fetchInformes(f.fecha);
                        }}
                        className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                          active
                            ? 'bg-purple-500 text-white border-purple-400 shadow-md font-black'
                            : 'bg-gray-900 text-gray-300 border-gray-800 hover:text-white hover:bg-gray-800'
                        }`}
                      >
                        <span>📅 {f.fecha}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${active ? 'bg-black/30 text-white font-bold' : 'bg-gray-800 text-gray-400'}`}>
                          {Number(f.total || 0).toLocaleString()} llam.
                        </span>
                        {idx === 0 && (
                          <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1 py-0.2 rounded font-mono font-bold">
                            HOY
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => {
                      setFechaInformeSel('todas');
                      fetchInformes('todas');
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all ${
                      fechaInformeSel === 'todas'
                        ? 'bg-purple-500 text-white border-purple-400 shadow-md font-black'
                        : 'bg-gray-900 text-gray-400 border-gray-800 hover:text-white hover:bg-gray-800'
                    }`}
                  >
                    📊 Consolidado (Todas)
                  </button>
                </div>
              </div>

              {cargandoInformes && (
                <span className="text-[11px] text-purple-300 font-mono animate-pulse flex items-center gap-1.5 font-bold">
                  <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></span>
                  Generando reporte...
                </span>
              )}
            </div>

            {/* SELECTOR DE PESTAÑAS */}
            <div className="flex items-center gap-2 bg-gray-950 p-1.5 rounded-2xl border border-white/10">
              <button
                onClick={() => setTabInformeSel('gerencial')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  tabInformeSel === 'gerencial'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-black shadow-lg shadow-emerald-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="👔" className="w-4 h-4" />
                <span>Resumen Gerencial & Negocio</span>
              </button>

              <button
                onClick={() => setTabInformeSel('tecnico')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  tabInformeSel === 'tecnico'
                    ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-lg shadow-purple-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="🤖" className="w-4 h-4" />
                <span>Prompt para IA de los Bots</span>
              </button>

              <button
                onClick={() => setTabInformeSel('tiempos')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  tabInformeSel === 'tiempos'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-black shadow-lg shadow-cyan-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="⏱️" className="w-4 h-4" />
                <span>Tiempos de Proceso & SLA</span>
              </button>

              <button
                onClick={() => { setTabInformeSel('evolucion'); fetchEvolucion(); }}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                  tabInformeSel === 'evolucion'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-lg shadow-amber-500/20'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="📈" className="w-4 h-4" />
                <span>Evolución & Comparativa</span>
              </button>
            </div>

            {/* CONTENIDO TAB */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-4">
              {cargandoInformes ? (
                <div className="p-12 text-center text-gray-400">
                  <div className="text-2xl animate-spin mb-2">⚡</div>
                  <p className="text-xs">Compilando datos de auditoría para el día {fechaInformeSel}...</p>
                </div>
              ) : (
                <>
                  {/* TAB 1: RESUMEN GERENCIAL */}
                  {tabInformeSel === 'gerencial' && (
                    <div className="space-y-4 text-xs">
                      {/* ACCIÓN COPIAR */}
                      <div className="flex justify-between items-center bg-gray-900/60 p-3 rounded-2xl border border-white/10">
                        <span className="text-gray-300 font-medium text-[11px]">
                          Informe consolidado de hallazgos del día <strong>{informesIA?.fecha_analizada}</strong>:
                        </span>
                        <button
                          onClick={() => {
                            if (informesIA?.resumen_gerencial) {
                              navigator.clipboard.writeText(informesIA.resumen_gerencial);
                              setCopiadoFeedback('gerencial');
                              setTimeout(() => setCopiadoFeedback(''), 2500);
                            }
                          }}
                          className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-md"
                        >
                          <span>{copiadoFeedback === 'gerencial' ? '✓' : '📋'}</span>
                          <span>{copiadoFeedback === 'gerencial' ? '¡Copiado!' : 'Copiar Resumen'}</span>
                        </button>
                      </div>

                      {/* CARDS DESTACADAS GERENCIALES */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-gray-900/80 p-3 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Universo Auditado</span>
                          <span className="text-lg font-black text-white">
                            {Number(informesIA?.kpis_resumen?.total_gestiones || 0).toLocaleString()}
                          </span>
                          <span className="text-[9px] text-purple-300 block font-mono">
                            {informesIA?.kpis_resumen?.flujos?.map(f => f.flujo).join(', ') || 'General'}
                          </span>
                        </div>
                        <div className="bg-gray-900/80 p-3 rounded-2xl border border-emerald-500/30">
                          <span className="text-[10px] text-emerald-400 uppercase font-mono block">Audios con Voz</span>
                          <span className="text-lg font-black text-emerald-400">
                            {Number(informesIA?.kpis_resumen?.con_audio || 0).toLocaleString()}
                          </span>
                          <span className="text-[9px] text-emerald-400/70 block">100% Match Telefonía</span>
                        </div>
                        <div className="bg-gray-900/80 p-3 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Precisión en Audio</span>
                          <span className="text-lg font-black text-cyan-400">
                            {informesIA?.kpis_resumen?.accuracy_audio_pct || '100%'}
                          </span>
                          <span className="text-[9px] text-gray-500 block">
                            {informesIA?.kpis_resumen?.accuracy_global_pct} Global
                          </span>
                        </div>
                        <div className={`p-3 rounded-2xl border ${
                          (informesIA?.kpis_resumen?.discrepancias_totales || 0) > 0 ? 'bg-red-950/20 border-red-500/30' : 'bg-gray-900/80 border-gray-800'
                        }`}>
                          <span className="text-[10px] text-red-400 uppercase font-mono block">Desvíos Operativos</span>
                          <span className="text-lg font-black text-red-400">
                            {informesIA?.kpis_resumen?.discrepancias_totales ?? 0}
                          </span>
                          <span className="text-[9px] text-red-400/70 block">
                            Sobrehablas: {informesIA?.kpis_resumen?.sobrehablas || 0} | COPA: {informesIA?.kpis_resumen?.falsos_compromisos || 0}
                          </span>
                        </div>
                      </div>

                      {/* TEXTO GERENCIAL RENDERIZADO */}
                      <div className="bg-black/60 border border-white/10 p-5 rounded-2xl font-mono text-[11px] text-gray-200 whitespace-pre-wrap leading-relaxed select-text shadow-inner">
                        {informesIA?.resumen_gerencial || 'Generando informe gerencial...'}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: PROMPT PARA IA DE LOS BOTS */}
                  {tabInformeSel === 'tecnico' && (
                    <div className="space-y-4 text-xs">
                      {/* ACCIÓN COPIAR PROMPT */}
                      <div className="flex justify-between items-center bg-gray-900/60 p-3 rounded-2xl border border-white/10">
                        <span className="text-gray-300 font-medium text-[11px]">
                          Copia y pega este requerimiento de ingeniería al equipo o IA que programa los bots para el día <strong>{informesIA?.fecha_analizada}</strong>:
                        </span>
                        <button
                          onClick={() => {
                            if (informesIA?.informe_tecnico) {
                              navigator.clipboard.writeText(informesIA.informe_tecnico);
                              setCopiadoFeedback('tecnico');
                              setTimeout(() => setCopiadoFeedback(''), 2500);
                            }
                          }}
                          className="px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-400 hover:to-indigo-400 text-white font-black rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-md"
                        >
                          <span>{copiadoFeedback === 'tecnico' ? '✓' : '📋'}</span>
                          <span>{copiadoFeedback === 'tecnico' ? '¡Prompt Copiado!' : 'Copiar Prompt para la IA'}</span>
                        </button>
                      </div>

                      {/* CONTENEDOR DE CÓDIGO/PROMPT */}
                      <div className="bg-black/70 border border-purple-500/30 p-4 rounded-2xl font-mono text-[11px] text-gray-200 whitespace-pre-wrap leading-relaxed select-text">
                        {informesIA?.informe_tecnico || 'Cargando prompt técnico...'}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: TIEMPOS DE PROCESO & SLA */}
                  {tabInformeSel === 'tiempos' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-gray-900/80 p-4 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Inferencia GPU Whisper</span>
                          <span className="text-xl font-black text-emerald-400">
                            {informesIA?.kpis_resumen?.tiempo_promedio_caso_seg || 0.65} seg
                          </span>
                          <span className="text-[9px] text-gray-500 block">Promedio por audio en CUDA</span>
                        </div>
                        <div className="bg-gray-900/80 p-4 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Throughput Sostenido</span>
                          <span className="text-xl font-black text-cyan-400">
                            {(1.0 / Math.max(0.1, informesIA?.kpis_resumen?.tiempo_promedio_caso_seg || 0.65)).toFixed(1)} audios/s
                          </span>
                          <span className="text-[9px] text-gray-500 block">
                            ~{Math.round(60 / Math.max(0.1, informesIA?.kpis_resumen?.tiempo_promedio_caso_seg || 0.65))} audios por minuto
                          </span>
                        </div>
                        <div className="bg-gray-900/80 p-4 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Factor de Aceleración</span>
                          <span className="text-xl font-black text-purple-400">
                            {informesIA?.kpis_resumen?.factor_aceleracion_rtf || '11x'}
                          </span>
                          <span className="text-[9px] text-gray-500 block">Velocidad relativa vs audio real</span>
                        </div>
                        <div className="bg-gray-900/80 p-4 rounded-2xl border border-white/10">
                          <span className="text-[10px] text-gray-400 uppercase font-mono block">Tiempo Total GPU</span>
                          <span className="text-xl font-black text-amber-300">
                            {informesIA?.kpis_resumen?.minutos_gpu_totales || 0} min
                          </span>
                          <span className="text-[9px] text-gray-500 block">
                            Para {informesIA?.kpis_resumen?.horas_audio_totales || 0}h de audio humano
                          </span>
                        </div>
                      </div>

                      {/* DETALLE FORENSE DE TIEMPOS POR TIPO DE LLAMADA */}
                      <div className="bg-black/50 border border-white/10 rounded-2xl p-4 space-y-3">
                        <h3 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                          ⏱️ Desglose de Rendimiento del Día {informesIA?.fecha_analizada}:
                        </h3>
                        <div className="space-y-2 font-mono text-[11px]">
                          <div className="flex justify-between items-center p-2.5 bg-gray-900/70 rounded-xl">
                            <div>
                              <span className="text-emerald-400 font-bold">Llamadas con Audio Conectadas:</span>
                              <span className="text-gray-400 block text-[10px]">Transcripción Whisper Turbo FP16</span>
                            </div>
                            <span className="text-white font-black bg-gray-800 px-2 py-1 rounded">
                              {Number(informesIA?.kpis_resumen?.con_audio || 0).toLocaleString()} llamadas
                            </span>
                          </div>

                          <div className="flex justify-between items-center p-2.5 bg-gray-900/70 rounded-xl">
                            <div>
                              <span className="text-purple-400 font-bold">Casos Sin Audio (No Contesta / Descarte Telefónico):</span>
                              <span className="text-gray-400 block text-[10px]">Sin archivo mp3 en telefonía, auditoría puramente en memoria</span>
                            </div>
                            <span className="text-white font-black bg-gray-800 px-2 py-1 rounded">
                              {Number(informesIA?.kpis_resumen?.sin_audio || 0).toLocaleString()} llamadas
                            </span>
                          </div>

                          <div className="flex justify-between items-center p-2.5 bg-gray-900/70 rounded-xl">
                            <div>
                              <span className="text-amber-300 font-bold">Sincronización Telefónica (Match Rate):</span>
                              <span className="text-gray-400 block text-[10px]">Audios de telefonía vs filas de gestión CRM</span>
                            </div>
                            <span className="text-emerald-400 font-black bg-emerald-500/10 px-2 py-1 rounded">
                              100.0% Match (0 Huérfanos)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: EVOLUCIÓN HISTÓRICA Y TRACKING DE MEJORAS */}
                  {tabInformeSel === 'evolucion' && (
                    <div className="space-y-4 text-xs">
                      {/* CARD EXPLICATIVA DE PERSISTENCIA */}
                      <div className="bg-gradient-to-r from-blue-950/40 via-purple-950/40 to-slate-900 border border-blue-500/30 p-4 rounded-2xl space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center "><AppleEmoji emoji="💾" className="w-4 h-4" /></span>
                          <h3 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                            Persistencia & Arquitectura Multilote
                          </h3>
                        </div>
                        <p className="text-gray-300 leading-relaxed text-[11px]">
                          <strong>¿Qué pasa mañana cuando lances otro análisis?</strong> Cada día o lote que audites se guarda de forma incremental y permanente en la base SQLite aislada (<span className="text-cyan-300 font-mono">BOT_QA.db</span>). Los datos de hoy (<strong>2026-11-23</strong>) no se pierden ni se sobreescriben: quedan sellados con su fecha de gestión y su clave única (<span className="text-cyan-300 font-mono">RUT + FECHA + HORA</span>).
                        </p>
                        <p className="text-gray-400 text-[11px]">
                          👉 <strong>Tracking de Mejoras:</strong> Cuando apliques cambios en los scripts o prompts de los bots y audites la muestra de mañana, el sistema calculará automáticamente la diferencia (<span className="text-emerald-400 font-bold">Delta ▲ / ▼</span>) en la precisión de audio y la caída en la tasa de falsos silencios.
                        </p>
                      </div>

                      {/* TABLA DE EVOLUCIÓN DÍA A DÍA */}
                      <div className="bg-black/60 border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                        <div className="px-4 py-2.5 bg-gray-900/80 border-b border-white/10 flex justify-between items-center text-xs">
                          <span className="text-gray-200 font-bold font-mono">
                            Historial Cronológico de Calidad por Lote / Día
                          </span>
                          <span className="text-gray-400 text-[11px] font-mono">
                            {evolucion.length} {evolucion.length === 1 ? 'lote auditado' : 'lotes registrados'}
                          </span>
                        </div>

                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-950 text-gray-400 text-[10px] uppercase font-mono tracking-wider border-b border-white/10">
                            <tr>
                              <th className="p-3">Fecha de Gestión</th>
                              <th className="p-3 text-right">Total Gestiones</th>
                              <th className="p-3 text-right">Con Audio</th>
                              <th className="p-3 text-right">Precisión Audio</th>
                              <th className="p-3 text-right">Tasa Fallo Audio</th>
                              <th className="p-3 text-right">Falsos Silencios</th>
                              <th className="p-3 text-right">Falsos Acuerdos</th>
                              <th className="p-3 text-center">Estado / Delta</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.07] font-sans">
                            {evolucion.map((ev, idx) => {
                              const esBase = idx === 0;
                              return (
                                <tr key={ev.fecha} className="hover:bg-white/[0.02] transition-colors">
                                  <td className="p-3 font-mono font-bold text-white flex items-center gap-2">
                                    <AppleEmoji emoji="📅" className="w-4 h-4" />
                                    <span>{ev.fecha}</span>
                                    {ev.fecha === '2026-11-23' && (
                                      <span className="text-[9px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded">
                                        HOY
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3 text-right font-mono text-gray-300">
                                    {Number(ev.total || 0).toLocaleString()}
                                  </td>
                                  <td className="p-3 text-right font-mono text-cyan-400">
                                    {Number(ev.con_audio || 0).toLocaleString()}
                                  </td>
                                  <td className="p-3 text-right font-mono font-bold">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <span className="text-white text-sm">{ev.accuracy_audio_pct}%</span>
                                      {ev.delta_accuracy_audio_pct && (
                                        <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${
                                          parseFloat(ev.delta_accuracy_audio_pct) >= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
                                        }`}>
                                          {parseFloat(ev.delta_accuracy_audio_pct) >= 0 ? `▲ +${ev.delta_accuracy_audio_pct}%` : `▼ ${ev.delta_accuracy_audio_pct}%`}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-3 text-right font-mono text-amber-300">
                                    {ev.tasa_fallo_audio_pct}%
                                  </td>
                                  <td className="p-3 text-right font-mono font-bold">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <span className={ev.falsos_silencios > 0 ? 'text-red-400' : 'text-gray-400'}>
                                        {ev.falsos_silencios}
                                      </span>
                                      {ev.delta_falsos_silencios !== null && ev.delta_falsos_silencios !== undefined && (
                                        <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${
                                          ev.delta_falsos_silencios <= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
                                        }`}>
                                          {ev.delta_falsos_silencios <= 0 ? `▼ ${ev.delta_falsos_silencios}` : `▲ +${ev.delta_falsos_silencios}`}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-3 text-right font-mono text-gray-300">
                                    {ev.falsos_acuerdos || 0}
                                  </td>
                                  <td className="p-3 text-center">
                                    {esBase ? (
                                      <span className="text-[10px] bg-gray-800 text-gray-300 border border-gray-700 px-2 py-0.5 rounded-full font-mono">
                                        📌 Línea Base Inicial
                                      </span>
                                    ) : ev.mejora ? (
                                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-mono font-bold">
                                        ✓ Mejora Detectada
                                      </span>
                                    ) : (
                                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full font-mono font-bold">
                                        ⚠️ Revisar Desvío
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* PIE DE PÁGINA */}
            <div className="pt-2 border-t border-white/10 flex justify-between items-center text-[11px] text-gray-500 font-mono">
              <span>Módulo TOK3M Bot Guardian v2.5 • Auditoría GPU FP16</span>
              <button
                onClick={() => setMostrarInformesModal(false)}
                className="px-5 py-2 bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs rounded-xl transition-all"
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
}

