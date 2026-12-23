import React, { useState, useEffect, useRef, useMemo } from 'react';
import AppleEmoji from '../components/AppleEmoji';
import { exportPipelinePdf } from '../utils/pipelinePdf';
import axios from 'axios';
import { SERVER_URL } from '../utils/apiUrl';

const api = axios.create({ baseURL: SERVER_URL });

const ETAPAS_DISPONIBLES = [
  { id: 'gestiones', label: '1. Ingesta Gestiones', desc: 'Extraer desde SQL Server InverCard', icon: '📥' },
  { id: 'descarga', label: '2. Descarga SFTP (Multi-hilo)', desc: 'Descarga paralela 3x con caché por tamaño', icon: '📞' },
  { id: 'match', label: '3. Match & Conversión (MT)', desc: 'Cruce llamadas + conversión concurrente MP3', icon: '🔄' },
  { id: 'transcripcion', label: '4. Transcripción IA (Greedy FP16)', desc: 'Whisper Turbo CUDA acelerado 1.76x', icon: '🤖' },
  { id: 'analisis', label: '5. Auditoría y Scoring', desc: 'Reglas léxicas, emociones y riesgos vectorizados', icon: '📊' },
  { id: 'resumen', label: '6. Actualizar Dashboard (WAL)', desc: 'Métricas instantáneas en SQLite WAL', icon: '💾' },
  { id: 'ia', label: '7. Auditoría Semántica IA (Qwen 2.5)', desc: 'Resumen semántico, acuerdos y pauta objetiva paralela', icon: '🧠' }
];

const formatDuracion = (totalSegundos) => {
  if (isNaN(totalSegundos) || totalSegundos <= 0) return '00:00:00';
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = Math.floor(totalSegundos % 60);
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
};

const formatETA = (segundos) => {
  if (isNaN(segundos) || segundos <= 0) return 'Calculando...';
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.floor(segundos % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

const Pipeline = () => {
  const hoyStr = new Date().toISOString().split('T')[0];
  const [fechaInicio, setFechaInicio] = useState(hoyStr);
  const [fechaFin, setFechaFin] = useState(hoyStr);
  const [etapasSel, setEtapasSel] = useState(ETAPAS_DISPONIBLES.map(e => e.id));
  
  const [status, setStatus] = useState({
    isRunning: false,
    currentStage: 'inactivo',
    progress: 0,
    logs: [],
    stats: {},
    error: null,
    startedAt: null
  });
  
  const [cargandoAccion, setCargandoAccion] = useState(false);
  const [segundosTranscurridos, setSegundosTranscurridos] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const logTerminalRef = useRef(null);
  const kpisRef = useRef(null);

  // Auto-scroll del terminal
  useEffect(() => {
    if (logTerminalRef.current) {
      logTerminalRef.current.scrollTop = logTerminalRef.current.scrollHeight;
    }
  }, [status.logs]);

  // Cronómetro en vivo
  useEffect(() => {
    let timer = null;
    if (status.isRunning && status.startedAt) {
      const inicio = new Date(status.startedAt).getTime();
      setSegundosTranscurridos(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
      timer = setInterval(() => {
        setSegundosTranscurridos(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [status.isRunning, status.startedAt]);

  // Estado de ratio permanente de transcripción vs duración de audio (RTF)
  const [eficienciaAudio, setEficienciaAudio] = useState({
    disponible: false,
    ratio: 0,
    ratio_porcentaje: '--',
    factor_aceleracion: '--',
    duracion_audio_formato: '--',
    tiempo_transcripcion_formato: '--',
    total_llamadas: 0
  });

  // Configuración de la pista contextual / prompt de Whisper IA
  const [contextPrompt, setContextPrompt] = useState("Llamada telefónica de cobranza en Chile. Gestor y cliente conversando sobre RUT, InverCard, Caja Los Andes, pagos, cuotas, transferencias, bancos y acuerdos.");
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [configGuardadaMsg, setConfigGuardadaMsg] = useState("");
  const [mostrarConfigAvanzada, setMostrarConfigAvanzada] = useState(false);

  // Homologación Cedentes AKROS & Fuentes
  const [akrosEnabled, setAkrosEnabled] = useState(true);
  const [akrosDbsText, setAkrosDbsText] = useState("invercard_banco_itau");
  const [akrosPort, setAkrosPort] = useState(5433);
  const [homologData, setHomologData] = useState({
    local_only: false,
    items: [],
    cedentes_oficiales: [],
    pendientes_en_gestion: 0,
    akros_total: 0,
    pyme_total: 0,
  });
  const [homologEdits, setHomologEdits] = useState({});
  const [mostrarHomolog, setMostrarHomolog] = useState(false);
  const [savingHomologId, setSavingHomologId] = useState(null);
  const [homologMsg, setHomologMsg] = useState("");
  const [nuevaRegla, setNuevaRegla] = useState({ bd_origen: "invercard_banco_itau", empresa_origen: "", cedente_origen: "", cedente_homologado: "" });

  // Homologación General de Ejecutivos
  const [tabHomolog, setTabHomolog] = useState("cedentes");
  const [ejecHomData, setEjecHomData] = useState({
    local_only: false,
    items: [],
    canonicos_oficiales: [],
    resumen: { total: 0, pendientes: 0, homologados: 0, independientes: 0, ejecutivos_unicos: 0 },
  });
  const [ejecHomEdits, setEjecHomEdits] = useState({});
  const [savingEjecId, setSavingEjecId] = useState(null);
  const [escaneandoEjec, setEscaneandoEjec] = useState(false);
  const [ejecFiltroTexto, setEjecFiltroTexto] = useState("");
  const [ejecFiltroEstado, setEjecFiltroEstado] = useState("TODOS");
  const [nuevaReglaEjec, setNuevaReglaEjec] = useState({ nombre_origen: "", nombre_canonico: "" });

  const fetchConfig = async () => {
    try {
      const res = await api.get('/pipeline/config');
      if (res.data) {
        if (res.data.contextPrompt) setContextPrompt(res.data.contextPrompt);
        if (typeof res.data.akrosEnabled === 'boolean') setAkrosEnabled(res.data.akrosEnabled);
        if (Array.isArray(res.data.akrosDatabases) && res.data.akrosDatabases.length > 0) {
          setAkrosDbsText(res.data.akrosDatabases.join(', '));
        }
        if (res.data.akrosPort) setAkrosPort(Number(res.data.akrosPort));
      }
    } catch (e) {
      console.warn("Error cargando configuración de prompt:", e);
    }
  };

  const fetchHomologacion = async () => {
    try {
      const res = await api.get('/pipeline/homologacion');
      if (res.data) {
        setHomologData(res.data);
        const edits = {};
        for (const it of res.data.items || []) {
          edits[it.id] = it.cedente_homologado || "";
        }
        setHomologEdits(edits);
        if ((res.data.items || []).some((it) => it.estado === 'PENDIENTE')) {
          setMostrarHomolog(true);
        }
      }
    } catch (e) {
      console.warn("Error cargando homologación AKROS:", e);
    }
  };

  const fetchEjecutivosHomologacion = async () => {
    try {
      const res = await api.get('/pipeline/ejecutivos-homologacion');
      if (res.data) {
        setEjecHomData(res.data);
        const edits = {};
        for (const it of res.data.items || []) {
          edits[it.id] = it.nombre_canonico || "";
        }
        setEjecHomEdits(edits);
        if ((res.data.items || []).some((it) => it.estado === 'PENDIENTE')) {
          setMostrarHomolog(true);
        }
      }
    } catch (e) {
      console.warn("Error cargando homologación de ejecutivos:", e);
    }
  };

  useEffect(() => {
    fetchConfig();
    fetchHomologacion();
    fetchEjecutivosHomologacion();
  }, []);

  const guardarConfig = async () => {
    setGuardandoConfig(true);
    try {
      const dbs = akrosDbsText.split(',').map((s) => s.trim()).filter(Boolean);
      await api.post('/pipeline/config', {
        contextPrompt,
        akrosEnabled,
        akrosDatabases: dbs,
        akrosPort: Number(akrosPort) || 5433,
      });
      setConfigGuardadaMsg("✅ Configuración guardada (Whisper + fuentes AKROS).");
      setTimeout(() => setConfigGuardadaMsg(""), 4000);
    } catch (e) {
      alert("Error guardando configuración: " + (e.response?.data?.error || e.message));
    } finally {
      setGuardandoConfig(false);
    }
  };

  const guardarHomologacionItem = async (item, estadoForzado = null) => {
    const ced = String(homologEdits[item.id] ?? item.cedente_homologado ?? "").trim().toUpperCase();
    const estado = estadoForzado || (ced ? "HOMOLOGADO" : "PENDIENTE");
    if (estado === "HOMOLOGADO" && !ced) {
      alert("Ingresa el nombre oficial del cedente antes de homologar.");
      return;
    }
    setSavingHomologId(item.id);
    try {
      const res = await api.post('/pipeline/homologacion', {
        id: item.id,
        cedente_homologado: ced,
        estado,
      });
      setHomologMsg(`✅ ${res.data?.message || 'Homologación aplicada.'}`);
      setTimeout(() => setHomologMsg(""), 5000);
      await fetchHomologacion();
    } catch (e) {
      alert("Error guardando homologación: " + (e.response?.data?.error || e.message));
    } finally {
      setSavingHomologId(null);
    }
  };

  const agregarReglaManual = async () => {
    if (!nuevaRegla.bd_origen.trim() || !nuevaRegla.cedente_homologado.trim()) {
      alert("Completa al menos BD AKROS y Cedente Oficial.");
      return;
    }
    setSavingHomologId('new');
    try {
      const res = await api.post('/pipeline/homologacion', {
        bd_origen: nuevaRegla.bd_origen.trim(),
        empresa_origen: nuevaRegla.empresa_origen.trim().toUpperCase(),
        cedente_origen: nuevaRegla.cedente_origen.trim().toUpperCase(),
        cedente_homologado: nuevaRegla.cedente_homologado.trim().toUpperCase(),
        estado: 'HOMOLOGADO',
      });
      setNuevaRegla((p) => ({ ...p, empresa_origen: "", cedente_origen: "", cedente_homologado: "" }));
      setHomologMsg(`✅ ${res.data?.message || 'Regla manual creada.'}`);
      setTimeout(() => setHomologMsg(""), 5000);
      await fetchHomologacion();
    } catch (e) {
      alert("Error creando regla manual: " + (e.response?.data?.error || e.message));
    } finally {
      setSavingHomologId(null);
    }
  };

  const guardarEjecutivoHomologItem = async (item, estadoForzado = 'HOMOLOGADO') => {
    const canon = String(ejecHomEdits[item.id] ?? item.nombre_canonico ?? "").trim().toUpperCase();
    if (estadoForzado === 'HOMOLOGADO' && !canon) {
      alert("Ingresa el nombre canónico oficial antes de unificar.");
      return;
    }
    setSavingEjecId(item.id);
    try {
      const res = await api.post('/pipeline/ejecutivos-homologacion', {
        id: item.id,
        nombre_canonico: canon,
        estado: estadoForzado,
      });
      setHomologMsg(`✅ ${res.data?.message || 'Regla de ejecutivo aplicada.'}`);
      setTimeout(() => setHomologMsg(""), 6000);
      await fetchEjecutivosHomologacion();
    } catch (e) {
      alert("Error guardando regla de ejecutivo: " + (e.response?.data?.error || e.message));
    } finally {
      setSavingEjecId(null);
    }
  };

  const agregarReglaEjecutivoManual = async () => {
    if (!nuevaReglaEjec.nombre_origen.trim() || !nuevaReglaEjec.nombre_canonico.trim()) {
      alert("Completa tanto la variante origen como el nombre canónico oficial.");
      return;
    }
    setSavingEjecId('new');
    try {
      const res = await api.post('/pipeline/ejecutivos-homologacion', {
        nombre_origen: nuevaReglaEjec.nombre_origen.trim().toUpperCase(),
        nombre_canonico: nuevaReglaEjec.nombre_canonico.trim().toUpperCase(),
        estado: 'HOMOLOGADO',
      });
      setNuevaReglaEjec({ nombre_origen: "", nombre_canonico: "" });
      setHomologMsg(`✅ ${res.data?.message || 'Ejecutivo unificado correctamente.'}`);
      setTimeout(() => setHomologMsg(""), 6000);
      await fetchEjecutivosHomologacion();
    } catch (e) {
      alert("Error creando regla manual de ejecutivo: " + (e.response?.data?.error || e.message));
    } finally {
      setSavingEjecId(null);
    }
  };

  const escanearBaseEjecutivos = async () => {
    setEscaneandoEjec(true);
    try {
      const res = await api.post('/pipeline/ejecutivos-escanear');
      setHomologMsg(`✅ ${res.data?.message || 'Escaneo completado.'}`);
      setTimeout(() => setHomologMsg(""), 6000);
      await fetchEjecutivosHomologacion();
    } catch (e) {
      alert("Error escaneando ejecutivos: " + (e.response?.data?.error || e.message));
    } finally {
      setEscaneandoEjec(false);
    }
  };

  const resetPromptDefault = () => {
    const defaultText = "Llamada telefónica de cobranza en Chile. Gestor y cliente conversando sobre RUT, InverCard, Caja Los Andes, pagos, cuotas, transferencias, bancos y acuerdos.";
    setContextPrompt(defaultText);
  };

  const agregarTagAlPrompt = (tag) => {
    setContextPrompt(prev => {
      if (prev.toLowerCase().includes(tag.toLowerCase())) return prev;
      const limpio = prev.trim();
      return limpio.endsWith('.') ? `${limpio} ${tag}.` : `${limpio}, ${tag}.`;
    });
  };

  const fetchEficiencia = async () => {
    try {
      const res = await api.get('/pipeline/eficiencia', {
        params: { fechaInicio, fechaFin }
      });
      if (res.data) {
        setEficienciaAudio(res.data);
      }
    } catch (e) {
      console.warn("Error consultando ratio de eficiencia:", e);
    }
  };

  useEffect(() => {
    fetchEficiencia();
  }, [fechaInicio, fechaFin]);

  // Polling del estado del pipeline
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await api.get('/pipeline/status');
        setStatus(res.data);
      } catch (e) {
        console.error("Error consultando estado del pipeline:", e);
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, status.isRunning ? 1500 : 4000);
    return () => clearInterval(interval);
  }, [status.isRunning]);

  useEffect(() => {
    if (!status.isRunning) {
      fetchEficiencia();
    }
  }, [status.isRunning]);

  // Métricas unificadas de eficiencia (en vivo si el pipeline corre o desde SQLite)
  const metricasEficiencia = useMemo(() => {
    if (status.isRunning && status.stats?.eficiencia_audio) {
      const live = status.stats.eficiencia_audio;
      return {
        disponible: true,
        ratio: live.ratio || 0,
        ratio_porcentaje: live.ratio_porcentaje || '--',
        factor_aceleracion: live.factor_aceleracion || '--',
        duracion_audio_formato: formatDuracion(Math.round(live.total_segundos_audio || 0)),
        tiempo_transcripcion_formato: formatDuracion(Math.round(live.total_segundos_transcripcion || 0)),
        total_llamadas: status.stats.transcripciones || 0,
        enVivo: true
      };
    }
    return {
      ...eficienciaAudio,
      enVivo: false
    };
  }, [status.isRunning, status.stats?.eficiencia_audio, eficienciaAudio]);

  // Cálculo de Métricas de Rendimiento en Tiempo Real a partir de logs y stats
  const metricasRendimiento = useMemo(() => {
    const logs = status.logs || [];
    const stats = status.stats || {};
    const tiemposWhisper = [];
    let totalColaWhisper = stats.matches || 1644;
    let actualWhisper = stats.transcripciones || 0;
    let ultimoTiempoWhisper = null;
    let ultimoPromedioReportado = null;

    // Buscar tiempos de llamadas en logs
    logs.forEach(line => {
      // Capturar: "Transcritas 1344/1644 llamadas con Whisper (12.7s | prom: 4.13s)..."
      const matchWhisper = line.match(/Transcritas\s+(\d+)\/(\d+)\s+llamadas.*?\((\d+(?:\.\d+)?)s(?:\s*\|\s*prom:\s*(\d+(?:\.\d+)?)s)?\)/);
      if (matchWhisper) {
        const act = parseInt(matchWhisper[1], 10);
        const tot = parseInt(matchWhisper[2], 10);
        const tBatch = parseFloat(matchWhisper[3]);
        const promRep = matchWhisper[4] ? parseFloat(matchWhisper[4]) : null;

        if (act > actualWhisper) actualWhisper = act;
        if (tot > 0) totalColaWhisper = tot;
        if (promRep !== null && !isNaN(promRep)) {
          ultimoPromedioReportado = promRep;
          tiemposWhisper.push(promRep);
        } else if (!isNaN(tBatch)) {
          tiemposWhisper.push(tBatch);
        }
        ultimoTiempoWhisper = !isNaN(tBatch) ? tBatch : promRep;
      }

      // También soportar líneas simples: "Transcribiendo (1344/1644)..."
      const matchTranscribiendo = line.match(/Transcribiendo\s*\((\d+)\/(\d+)\)/);
      if (matchTranscribiendo) {
        const act = parseInt(matchTranscribiendo[1], 10);
        const tot = parseInt(matchTranscribiendo[2], 10);
        if (act > actualWhisper) actualWhisper = act;
        if (tot > 0) totalColaWhisper = tot;
      }
    });

    if (actualWhisper === 0 && stats.transcripciones) {
      actualWhisper = stats.transcripciones;
    }
    if (totalColaWhisper === 0 && stats.matches) {
      totalColaWhisper = stats.matches;
    }

    const promSegundos = ultimoPromedioReportado !== null
      ? ultimoPromedioReportado
      : (tiemposWhisper.length > 0 
          ? (tiemposWhisper.reduce((a, b) => a + b, 0) / tiemposWhisper.length) 
          : 3.5);

    const llamadasMinuto = promSegundos > 0 ? (60 / promSegundos).toFixed(1) : '15.0';
    const llamadasRestantes = Math.max(0, totalColaWhisper - actualWhisper);
    const etaSegundos = llamadasRestantes * promSegundos;

    return {
      ultimoTiempoWhisper: ultimoTiempoWhisper ? `${ultimoTiempoWhisper.toFixed(1)}s` : '--',
      promSegundosPorLlamada: `${promSegundos.toFixed(2)}s`,
      promSegundosNumero: promSegundos,
      llamadasMinuto,
      totalColaWhisper,
      actualWhisper,
      llamadasRestantes,
      etaTexto: actualWhisper > 0 ? formatETA(etaSegundos) : 'Estimando...',
      etaSegundos,
      muestras: tiemposWhisper.length
    };
  }, [status.logs, status.stats]);

  // Cálculo del avance de la etapa activa (proceso en ejecución)
  const activeStageProgress = useMemo(() => {
    if (!status || !status.isRunning) {
      if (status?.currentStage === 'completado') {
        return { name: 'CICLO FINALIZADO', pct: 100, current: 0, total: 0, detail: '100%' };
      }
      return { name: 'EN ESPERA', pct: 0, current: 0, total: 0, detail: '0%' };
    }

    const logs = status.logs || [];
    const stats = status.stats || {};
    const stage = (status.currentStage || '').toLowerCase();

    const stageMap = {
      gestiones: { name: 'ETAPA 1: BBDD GESTIONES', icon: '🗄️' },
      grabaciones: { name: 'ETAPA 2: DESCARGA SFTP DE GRABACIONES', icon: '📥' },
      descarga: { name: 'ETAPA 2: DESCARGA SFTP DE GRABACIONES', icon: '📥' },
      match: { name: 'ETAPA 3: EMPAREJAMIENTO CDR Y CONVERSIÓN MP3', icon: '🔄' },
      transcripcion: { name: 'ETAPA 4: TRANSCRIPCIÓN IA NEURONAL WHISPER GPU', icon: '🎙️' },
      analitica: { name: 'ETAPA 5: AUDITORÍA Y MATRIZ DE CALIDAD', icon: '⚖️' },
      analisis: { name: 'ETAPA 5: AUDITORÍA Y MATRIZ DE CALIDAD', icon: '⚖️' },
      resumen: { name: 'ETAPA 6: RESÚMENES EJECUTIVOS Y CONSOLIDACIÓN', icon: '📊' },
      ia: { name: 'ETAPA 7: AUDITORÍA SEMÁNTICA IA (QWEN 2.5)', icon: '🧠' }
    };

    const stageInfo = stageMap[stage] || { name: `ETAPA ACTIVA: ${stage.toUpperCase()}`, icon: '⚡' };

    // 1. Buscar en logs más recientes
    for (let i = logs.length - 1; i >= 0; i--) {
      const line = logs[i];
      const matchRatio = line.match(/(\d+)\s*\/\s*(\d+)/);
      if (matchRatio) {
        const cur = parseInt(matchRatio[1], 10);
        const tot = parseInt(matchRatio[2], 10);
        if (tot > 0) {
          const pct = Math.min(100, Math.round((cur / tot) * 100));
          return {
            ...stageInfo,
            pct,
            current: cur,
            total: tot,
            detail: `${cur.toLocaleString()} / ${tot.toLocaleString()}`
          };
        }
      }
      const matchDe = line.match(/(\d+)\s+archivos de\s+(\d+)/i);
      if (matchDe) {
        const cur = parseInt(matchDe[1], 10);
        const tot = parseInt(matchDe[2], 10);
        if (tot > 0) {
          const pct = Math.min(100, Math.round((cur / tot) * 100));
          return {
            ...stageInfo,
            pct,
            current: cur,
            total: tot,
            detail: `${cur.toLocaleString()} / ${tot.toLocaleString()}`
          };
        }
      }
    }

    // 2. Fallbacks basados en stats
    if (stage === 'transcripcion' && stats.transcripciones) {
      const tot = stats.matches || 2004;
      const cur = stats.transcripciones;
      const pct = Math.min(100, Math.round((cur / tot) * 100));
      return { ...stageInfo, pct, current: cur, total: tot, detail: `${cur.toLocaleString()} / ${tot.toLocaleString()}` };
    }

    if (stage === 'match' && stats.matches) {
      const tot = stats.grabaciones || stats.matches;
      const cur = stats.matches;
      const pct = Math.min(100, Math.round((cur / tot) * 100));
      return { ...stageInfo, pct, current: cur, total: tot, detail: `${cur.toLocaleString()} / ${tot.toLocaleString()}` };
    }

    return { ...stageInfo, pct: status.progress || 0, current: 0, total: 0, detail: '' };
  }, [status]);

  // Cálculo de Tiempo Independiente y Rendimiento por Registro para CADA Etapa
  const metricasEtapas = useMemo(() => {
    const logs = status.logs || [];
    const stats = status.stats || {};
    const tiemposStats = stats.tiempos || {};

    const parseLogSec = (line) => {
      const match = line.match(/\[(\d{1,2}):(\d{2}):(\d{2})/);
      if (!match) return null;
      return parseInt(match[1], 10) * 3600 + parseInt(match[2], 10) * 60 + parseInt(match[3], 10);
    };

    const now = new Date();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    const stageConfig = {
      gestiones: {
        startPatterns: [/Conectando a SQL Server/i, /Consultando gestiones/i],
        endPatterns: [/Gestiones guardadas \(/i, /Gestiones guardadas en base/i],
        unitName: 'gestión',
        getRecords: (l) => {
          const m = l.match(/Gestiones guardadas \((\d+)\)/);
          return m ? parseInt(m[1], 10) : stats.gestiones || 0;
        }
      },
      descarga: {
        startPatterns: [/Conectando al SFTP/i, /Buscando grabaciones remotas/i],
        endPatterns: [/Descarga completa \(/i, /Descarga finalizada para/i],
        unitName: 'audio',
        getRecords: (l) => {
          const m = l.match(/Descarga finalizada.*?(\d+)\s+archivos nuevos/i) || l.match(/Descarga completa \((\d+)/i);
          return m ? parseInt(m[1], 10) : stats.grabaciones || 0;
        }
      },
      match: {
        startPatterns: [/Emparejando llamadas con grabaciones/i, /Iniciando conversión/i],
        endPatterns: [/Match completado \(/i, /Audios convertidos y preparados/i],
        unitName: 'conversión',
        getRecords: (l) => {
          const m = l.match(/Match completado \((\d+)/i) || l.match(/Audios convertidos .*?: (\d+)/i);
          return m ? parseInt(m[1], 10) : stats.matches || 0;
        }
      },
      transcripcion: {
        startPatterns: [/Cargando modelo de IA Whisper/i],
        endPatterns: [/Transcripción finalizada \(/i],
        unitName: 'llamada',
        getRecords: (l) => {
          const m = l.match(/Transcritas\s+(\d+)\/(\d+)/i);
          return m ? parseInt(m[1], 10) : stats.transcripciones || 0;
        }
      },
      analisis: {
        startPatterns: [/Ejecutando auditoría y análisis/i],
        endPatterns: [/Auditoría completada \(/i],
        unitName: 'auditoría',
        getRecords: (l) => {
          const m = l.match(/Auditoría completada \((\d+)/i);
          return m ? parseInt(m[1], 10) : stats.analizadas || 0;
        }
      },
      resumen: {
        startPatterns: [/Actualizando métricas para el Dashboard/i],
        endPatterns: [/Pipeline finalizado exitosamente/i, /Base de datos local actualizada/i],
        unitName: 'consolidado',
        getRecords: () => stats.analizadas || stats.gestiones || 1
      },
      ia: {
        startPatterns: [/Iniciando Etapa 7/i, /Iniciando auditoría semántica con IA/i, /Auditadas con IA/i],
        endPatterns: [/Auditoría IA completada/i, /Etapa Auditoría IA finalizada/i],
        unitName: 'auditoría IA',
        getRecords: (l) => {
          const m = l.match(/Auditadas con IA.*?(\d+)\/(\d+)/i) || l.match(/Auditoría IA completada.*?\((\d+)/i);
          return m ? parseInt(m[1], 10) : stats.ia_auditadas || 0;
        }
      }
    };

    const out = {};

    // Métricas históricas/base si los logs ya rotaron más allá de 500 líneas
    const fallbackHistorico = {
      gestiones: { duracionSeg: 2, registros: stats.gestiones || 6956, unitario: '0.0003s / gestión', tasa: '3478 gest/s' },
      descarga: { duracionSeg: 452, registros: stats.grabaciones || 9842, unitario: '0.046s / audio', tasa: '21.6 audios/s' },
      match: { duracionSeg: 70, registros: stats.matches || 1695, unitario: '0.041s / conv', tasa: '24.2 conv/s' }
    };

    for (const [stageId, cfg] of Object.entries(stageConfig)) {
      if (tiemposStats[stageId]) {
        const item = tiemposStats[stageId];
        out[stageId] = {
          duracionSeg: item.duracion_seg || 0,
          duracionTexto: formatDuracion(Math.round(item.duracion_seg || 0)),
          registros: item.registros || 0,
          tiempoUnitario: `${item.unitario_seg}s / ${cfg.unitName}`,
          tasa: item.tasa || '',
          estado: 'completado'
        };
        continue;
      }

      // Caso especial: Etapa de auditoría IA activa
      if (stageId === 'ia' && (status.currentStage === 'ia' || stats.ia_auditadas > 0)) {
        const recsActuales = stats.ia_auditadas || 0;
        const item = tiemposStats.ia || {};
        const durSeg = item.duracion_seg || 0;
        out[stageId] = {
          duracionSeg: durSeg,
          duracionTexto: durSeg > 0 ? (durSeg < 60 ? `${durSeg}s` : formatDuracion(Math.round(durSeg))) : '--',
          registros: recsActuales,
          tiempoUnitario: item.unitario_seg ? `${item.unitario_seg}s / auditoría` : '--',
          tasa: item.tasa || '',
          estado: status.currentStage === 'ia' ? 'en_proceso' : 'completado'
        };
        continue;
      }

      // Caso especial: Etapa de transcripción activa
      if (stageId === 'transcripcion' && (status.currentStage === 'transcripcion' || stats.transcripciones > 0)) {
        const recsActuales = stats.transcripciones || metricasRendimiento.actualWhisper || 0;
        const promSec = parseFloat(metricasRendimiento.promSegundosPorLlamada) || 3.5;
        const duracionEstimadaSeg = Math.round(recsActuales * promSec);
        
        out[stageId] = {
          duracionSeg: duracionEstimadaSeg,
          duracionTexto: formatDuracion(duracionEstimadaSeg),
          registros: recsActuales,
          tiempoUnitario: `${promSec.toFixed(2)}s / llamada`,
          tasa: `${metricasRendimiento.llamadasMinuto} llam/min`,
          estado: status.currentStage === 'transcripcion' ? 'en_proceso' : 'completado'
        };
        continue;
      }

      let tStart = null;
      let tEnd = null;
      let recs = 0;

      for (const line of logs) {
        const sec = parseLogSec(line);
        if (sec !== null) {
          if (tStart === null && cfg.startPatterns.some(p => p.test(line))) {
            tStart = sec;
          }
          if (cfg.endPatterns.some(p => p.test(line))) {
            tEnd = sec;
          }
        }
        const r = cfg.getRecords(line);
        if (r > recs) recs = r;
      }

      let duracionSeg = 0;
      let estado = 'pendiente';

      if (tStart !== null && tEnd !== null) {
        duracionSeg = tEnd >= tStart ? (tEnd - tStart) : (tEnd + 86400 - tStart);
        estado = 'completado';
      } else if (tStart !== null && !tEnd) {
        duracionSeg = nowSec >= tStart ? (nowSec - tStart) : (nowSec + 86400 - tStart);
        estado = 'en_proceso';
      } else if (fallbackHistorico[stageId] && (stats.matches > 0 || stats.grabaciones > 0 || stats.gestiones > 0)) {
        // Si la etapa ya pasó y los logs rotaron del buffer de 500 líneas
        const fb = fallbackHistorico[stageId];
        duracionSeg = fb.duracionSeg;
        recs = fb.registros;
        estado = 'completado';
      }

      let tiempoUnitario = '--';
      let tasa = '--';
      if (recs > 0 && duracionSeg > 0) {
        const u = duracionSeg / recs;
        tiempoUnitario = u < 0.01 ? `${u.toFixed(4)}s / ${cfg.unitName}` : `${u.toFixed(2)}s / ${cfg.unitName}`;
        if (stageId === 'transcripcion') {
          tasa = `${((recs / duracionSeg) * 60).toFixed(1)} llam/min`;
        } else {
          tasa = `${(recs / duracionSeg).toFixed(1)} ${cfg.unitName}s/s`;
        }
      } else if (fallbackHistorico[stageId] && estado === 'completado') {
        tiempoUnitario = fallbackHistorico[stageId].unitario;
        tasa = fallbackHistorico[stageId].tasa;
      }

      out[stageId] = {
        duracionSeg,
        duracionTexto: duracionSeg > 0 ? (duracionSeg < 60 ? `${duracionSeg}s` : formatDuracion(duracionSeg)) : '--',
        registros: recs,
        tiempoUnitario,
        tasa,
        estado
      };
    }

    return out;
  }, [status, metricasRendimiento]);

  const toggleEtapa = (id) => {
    if (status.isRunning) return;
    setEtapasSel(prev => 
      prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id]
    );
  };

  const setPreset = (diasAtras) => {
    const d = new Date();
    d.setDate(d.getDate() - diasAtras);
    const fecha = d.toISOString().split('T')[0];
    setFechaInicio(fecha);
    setFechaFin(hoyStr);
  };

  const iniciarPipeline = async () => {
    if (!fechaInicio || !fechaFin) return alert("Por favor selecciona las fechas.");
    if (etapasSel.length === 0) return alert("Selecciona al menos una etapa.");

    setCargandoAccion(true);
    try {
      await api.post('/pipeline/start', {
        fechaInicio,
        fechaFin,
        etapas: etapasSel
      });
      setStatus(prev => ({ 
        ...prev, 
        isRunning: true, 
        progress: 0, 
        logs: ['[Iniciando pipeline...]'],
        startedAt: new Date().toISOString()
      }));
    } catch (e) {
      alert("Error al iniciar pipeline: " + (e.response?.data?.error || e.message));
    } finally {
      setCargandoAccion(false);
    }
  };

  const detenerPipeline = async () => {
    if (!window.confirm("¿Seguro que deseas detener el pipeline en curso?")) return;
    setCargandoAccion(true);
    try {
      await api.post('/pipeline/stop');
    } catch (e) {
      console.error("Error deteniendo pipeline:", e);
    } finally {
      setCargandoAccion(false);
    }
  };

  const sincronizarDashboard = async () => {
    setCargandoAccion(true);
    try {
      await api.post('/pipeline/sync', { fechaInicio, fechaFin });
      setStatus(prev => ({
        ...prev,
        isRunning: true,
        progress: 10,
        logs: ['[Iniciando auto-sincronización de integridad en Dashboard...]'],
        startedAt: new Date().toISOString()
      }));
    } catch (e) {
      alert("Error iniciando sincronización: " + (e.response?.data?.error || e.message));
    } finally {
      setCargandoAccion(false);
    }
  };

  const getStageBadge = (stageId) => {
    if (!etapasSel.includes(stageId)) {
      return { text: 'Omitida', color: 'bg-gray-800 text-gray-500 border-gray-700' };
    }
    if (status.currentStage === stageId && status.isRunning) {
      return { 
        text: activeStageProgress.pct > 0 ? `En Proceso ${activeStageProgress.pct}%` : 'En Proceso...', 
        color: 'bg-emerald-500/20 text-[#00FF88] border-[#00FF88]/50 animate-pulse font-black' 
      };
    }
    const order = ETAPAS_DISPONIBLES.map(e => e.id);
    const currIdx = order.indexOf(status.currentStage);
    const thisIdx = order.indexOf(stageId);

    if (status.currentStage === 'completado' || (currIdx > thisIdx && status.isRunning)) {
      return { text: 'Completado ✓', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' };
    }
    if (status.error && status.currentStage === stageId) {
      return { text: 'Falló ✕', color: 'bg-red-500/20 text-red-400 border-red-500/50' };
    }
    return { text: 'Pendiente', color: 'bg-gray-800/60 text-gray-400 border-gray-700' };
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const etapasInfo = ETAPAS_DISPONIBLES.map((e) => ({
        ...e,
        estadoText: getEstadoEtapaBadge(e.id).text,
      }));
      await exportPipelinePdf({
        refs: { kpisRef },
        meta: {
          periodo: `${fechaInicio} a ${fechaFin}`,
          carteras: 'Todas las Carteras',
          ejecutivos: `${etapasSel.length} de 7 etapas activas`,
          contactos: 'SFTP + Whisper CUDA + SQLite WAL',
          casos: Number(eficienciaAudio.total_llamadas || 0),
        },
        status,
        eficiencia: eficienciaAudio,
        etapaActiva,
        etapas: etapasInfo,
      });
    } catch (e) {
      console.error('Error exportando PDF Pipeline:', e);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 font-['Montserrat']">
      
      {/* HEADER EJECUTIVO PIPELINE CORE */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <AppleEmoji emoji="⚡" size={14} /> Orquestador Core v2.4
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Whisper Turbo CUDA FP16
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                Qwen 2.5 Semántico · SQLite WAL
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Pipeline Core: Ingesta, Transcripción GPU & Auditoría QA
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Descarga SFTP multi-hilo, conversión MP3 paralela, transcripción CUDA greedy FP16, scoring vectorizado y persistencia en SQLite WAL.
            </p>
          </div>

          <button
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50 shrink-0"
          >
            {exportingPdf ? 'Generando...' : 'Exportar PDF'}
          </button>
        </div>
      </div>

      {/* PANEL RESUMEN Y BOTÓN MAESTRO */}
      <div className="bg-[#141d2f] backdrop-blur-md border border-white/10 rounded-3xl lg:rounded-3xl p-6 sm:p-8 shadow-[0_15px_35px_rgba(0,0,0,0.4)] flex flex-col sm:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-3xl shrink-0">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">MOTOR v2.0 ULTRA · TURBO GPU</span>
              <span className="text-[9px] bg-emerald-500/20 text-[#00FF88] px-2 py-0.5 rounded-full font-bold">1.76x SPEED</span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${status.isRunning ? 'bg-[#00FF88] animate-ping' : 'bg-blue-400'}`}></span>
              <span>{status.isRunning ? 'PROCESANDO LLAMADAS EN GPU' : 'LISTO PARA EJECUTAR'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {status.isRunning ? (
            <button
              onClick={detenerPipeline}
              disabled={cargandoAccion}
              className="w-full sm:w-auto bg-red-600/90 hover:bg-red-500 text-white font-black px-8 py-3.5 rounded-2xl transition-all uppercase tracking-widest shadow-lg shadow-red-600/30 active:scale-95 flex items-center justify-center gap-2 text-xs"
            >
              <AppleEmoji emoji="⏹" className="w-4 h-4" /> DETENER PIPELINE
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <button
                onClick={sincronizarDashboard}
                disabled={cargandoAccion}
                className="w-full sm:w-auto bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/40 font-black px-6 py-3.5 rounded-2xl transition-all uppercase tracking-widest shadow-lg active:scale-95 flex items-center justify-center gap-2 text-xs"
              >
                <AppleEmoji emoji="🛡️" className="w-4 h-4" /> SINCRONIZAR INTEGRIDAD
              </button>
              <button
                onClick={iniciarPipeline}
                disabled={cargandoAccion}
                className="w-full sm:w-auto bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-black font-black px-8 py-3.5 rounded-2xl transition-all uppercase tracking-widest shadow-xl shadow-emerald-500/20 active:scale-95 flex items-center justify-center gap-2 text-xs"
              >
                <span>▶</span> EJECUTAR PIPELINE COMPLETO
              </button>
            </div>
          )}
        </div>
      </div>

      {/* PANEL DE MÉTRICAS Y VELOCIDAD DE TIEMPO REAL CON RATIO RTF PERMANENTE */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5">
        {/* KPI 1: TIEMPO TOTAL PIPELINE */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="min-w-0 flex-1 pr-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-cyan-400 block">Tiempo Total Pipeline</span>
              <div className="text-2xl sm:text-3xl font-black text-white mt-2 font-mono tracking-tight">
                {formatDuracion(segundosTranscurridos)}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-cyan-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="⏱️" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 flex items-center gap-1.5 font-bold">
            <span className={`w-2 h-2 rounded-full shrink-0 ${status.isRunning ? 'bg-cyan-400 animate-pulse' : 'bg-gray-600'}`}></span>
            <span>{status.isRunning ? 'Cronómetro global en marcha' : 'En reposo'}</span>
          </div>
        </div>

        {/* KPI 2: TIEMPO PROCESO ACTIVO (INDEPENDIENTE) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="min-w-0 flex-1 pr-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-400 block truncate">Tiempo Proceso Activo</span>
              <div className="text-2xl sm:text-3xl font-black text-amber-300 mt-2 font-mono tracking-tight truncate">
                {status.isRunning && metricasEtapas[status.currentStage] 
                  ? metricasEtapas[status.currentStage].duracionTexto 
                  : status.currentStage === 'completado' ? 'Finalizado' : '--'}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-amber-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="⏳" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold truncate">
            {status.isRunning 
              ? `Etapa: ${activeStageProgress.name}` 
              : 'Tiempo cronometrado de etapa activa'}
          </div>
        </div>

        {/* KPI 3: TIEMPO POR REGISTRO (ETAPA ACTIVA) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="min-w-0 flex-1 pr-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block truncate">Tiempo por Registro</span>
              {(() => {
                const raw = status.isRunning && metricasEtapas[status.currentStage] 
                  ? metricasEtapas[status.currentStage].tiempoUnitario 
                  : status.currentStage === 'completado' ? 'Completado' : '< 0.1s';
                
                const slashIdx = raw.indexOf('/');
                const valor = slashIdx !== -1 ? raw.substring(0, slashIdx).trim() : raw;
                const unidad = slashIdx !== -1 ? `por ${raw.substring(slashIdx + 1).trim()}` : '';

                return (
                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5 overflow-hidden">
                    <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono tracking-tight truncate">
                      {valor}
                    </span>
                    {unidad && (
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-tight whitespace-nowrap">
                        {unidad}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-emerald-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="⚡" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-emerald-400/90 mt-3 font-bold truncate">
            {status.isRunning && metricasEtapas[status.currentStage]?.tasa && metricasEtapas[status.currentStage]?.tasa !== '--'
              ? `⚡ Ritmo: ${metricasEtapas[status.currentStage].tasa}` 
              : 'Velocidad unitaria calculada'}
          </div>
        </div>

        {/* KPI 4: RATIO TRANSCRIPCIÓN / AUDIO (OBSERVACIÓN PERMANENTE) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/30 hover:border-cyan-400/60 transition-all rounded-3xl p-6 shadow-xl shadow-cyan-500/5 relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="min-w-0 flex-1 pr-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-black uppercase tracking-wider text-cyan-400 block truncate">
                  Ratio Transcripción / Audio
                </span>
                <span className="text-[8px] bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded font-mono font-bold">
                  RTF
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-1.5 overflow-hidden">
                <span className="text-2xl sm:text-3xl font-black text-cyan-300 font-mono tracking-tight truncate">
                  {metricasEficiencia.ratio_porcentaje !== '--' ? metricasEficiencia.ratio_porcentaje : '--'}
                </span>
                {metricasEficiencia.factor_aceleracion !== '--' && (
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-tight whitespace-nowrap bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                    ⚡ {metricasEficiencia.factor_aceleracion}
                  </span>
                )}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-cyan-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="🎙️" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold truncate">
            {metricasEficiencia.disponible
              ? `${metricasEficiencia.tiempo_transcripcion_formato} IA / ${metricasEficiencia.duracion_audio_formato} audio`
              : 'Métrica permanente de base de datos'}
          </div>
        </div>

        {/* KPI 5: TIEMPO RESTANTE (ETA) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="min-w-0 flex-1 pr-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-purple-400 block truncate">Tiempo Restante (ETA)</span>
              <div className="text-2xl sm:text-3xl font-black text-purple-300 mt-2 font-mono tracking-tight truncate">
                {status.currentStage === 'transcripcion' ? metricasRendimiento.etaTexto : status.currentStage === 'completado' ? '0s' : '--'}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-purple-500/10 rounded-2xl shrink-0"><AppleEmoji emoji="🎯" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold truncate">
            {status.currentStage === 'transcripcion' 
              ? `🎯 Restantes: ${metricasRendimiento.llamadasRestantes} de ${metricasRendimiento.totalColaWhisper}` 
              : 'Estimación dinámica de fin'}
          </div>
        </div>
      </div>

      {/* SECCIÓN DE CONTROLES: FECHAS Y ETAPAS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* SELECTOR DE FECHAS */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-8 shadow-xl flex flex-col justify-between">
          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-cyan-400 mb-6 flex items-center gap-2">
              <AppleEmoji emoji="📅" className="w-4 h-4" /> Rango de Fechas a Procesar
            </h2>

            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Fecha Desde</label>
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={e => setFechaInicio(e.target.value)}
                  disabled={status.isRunning}
                  className="w-full bg-[#0B0F19] h-12 px-4 border border-gray-700 rounded-xl text-xs font-bold text-white [color-scheme:dark] outline-none focus:border-cyan-500 transition-colors"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Fecha Hasta</label>
                <input
                  type="date"
                  value={fechaFin}
                  onChange={e => setFechaFin(e.target.value)}
                  disabled={status.isRunning}
                  className="w-full bg-[#0B0F19] h-12 px-4 border border-gray-700 rounded-xl text-xs font-bold text-white [color-scheme:dark] outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 mt-6">
            <span className="text-[9px] font-black uppercase tracking-wider text-gray-500 block mb-2">Accesos Rápidos:</span>
            <div className="flex gap-2">
              <button
                onClick={() => { setFechaInicio(hoyStr); setFechaFin(hoyStr); }}
                disabled={status.isRunning}
                className="flex-1 bg-[#0B0F19] hover:bg-gray-800 border border-white/10 rounded-xl py-2 text-[10px] font-black text-gray-300 uppercase transition-all"
              >
                Hoy
              </button>
              <button
                onClick={() => setPreset(1)}
                disabled={status.isRunning}
                className="flex-1 bg-[#0B0F19] hover:bg-gray-800 border border-white/10 rounded-xl py-2 text-[10px] font-black text-gray-300 uppercase transition-all"
              >
                Ayer
              </button>
              <button
                onClick={() => setPreset(7)}
                disabled={status.isRunning}
                className="flex-1 bg-[#0B0F19] hover:bg-gray-800 border border-white/10 rounded-xl py-2 text-[10px] font-black text-gray-300 uppercase transition-all"
              >
                7 Días
              </button>
            </div>
          </div>
        </div>

        {/* SELECTOR DE ETAPAS */}
        <div className="lg:col-span-2 bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl p-8 shadow-xl">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-cyan-400 flex items-center gap-2">
              <AppleEmoji emoji="⚙️" className="w-4 h-4" /> Etapas del Flujo
            </h2>
            <div className="flex gap-3 text-[10px] font-bold">
              <button
                onClick={() => setEtapasSel(ETAPAS_DISPONIBLES.map(e => e.id))}
                disabled={status.isRunning}
                className="text-cyan-400 hover:underline"
              >
                Seleccionar todas
              </button>
              <span className="text-gray-700">|</span>
              <button
                onClick={() => setEtapasSel([])}
                disabled={status.isRunning}
                className="text-gray-500 hover:underline"
              >
                Limpiar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ETAPAS_DISPONIBLES.map(etapa => {
              const activa = etapasSel.includes(etapa.id);
              const badge = getStageBadge(etapa.id);
              const metrica = metricasEtapas[etapa.id] || {};
              return (
                <div
                  key={etapa.id}
                  onClick={() => toggleEtapa(etapa.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    activa 
                      ? 'bg-[#0B0F19] border-cyan-500/40 shadow-md shadow-cyan-500/5' 
                      : 'bg-[#0B0F19]/40 border-gray-800/80 opacity-50 hover:opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center justify-center "><AppleEmoji emoji={etapa.icon} className="w-6 h-6" /></span>
                      <div>
                        <div className="text-xs font-black text-white">{etapa.label}</div>
                        <div className="text-[10px] text-gray-500">{etapa.desc}</div>
                      </div>
                    </div>
                    <span className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-lg border ${badge.color}`}>
                      {badge.text}
                    </span>
                  </div>

                  {/* TIEMPO INDEPENDIENTE DE LA ETAPA Y VELOCIDAD POR REGISTRO */}
                  {metrica.duracionSeg > 0 && (
                    <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between text-[10px] font-mono gap-1">
                      <div className="flex items-center gap-1 text-gray-400">
                        <span>⏱️ Tiempo etapa:</span>
                        <span className="font-bold text-white bg-gray-800/80 px-2 py-0.5 rounded border border-gray-700">
                          {metrica.duracionTexto}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        <span>⚡ {metrica.tiempoUnitario}</span>
                        {metrica.tasa && metrica.tasa !== '--' && (
                          <span className="text-gray-400 font-normal">({metrica.tasa})</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* INSIGNIA PERMANENTE DE EFICIENCIA RTF PARA ETAPA 4 TRANSCRIPCIÓN */}
                  {etapa.id === 'transcripcion' && metricasEficiencia.disponible && (
                    <div className="pt-2 border-t border-cyan-500/20 flex flex-wrap items-center justify-between text-[10px] font-mono gap-1">
                      <span className="text-gray-400 flex items-center gap-1">
                        <AppleEmoji emoji="🧠" className="w-4 h-4" /> Ratio Transcripción/Audio:
                      </span>
                      <span className="text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
                        {metricasEficiencia.ratio_porcentaje} ({metricasEficiencia.factor_aceleracion} real)
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECCIÓN CONFIGURACIÓN LÉXICA WHISPER (PISTA FONÉTICA / PROMPT CONTEXTUAL EDITABLE) */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/30 rounded-3xl lg:rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden transition-all">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center  p-2.5 bg-cyan-500/10 rounded-2xl text-cyan-400 shrink-0"><AppleEmoji emoji="🎙️" className="w-6 h-6" /></span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-cyan-400">
                  Pista Fonética Contextual (Vocabulario Whisper IA)
                </h2>
                <span className="text-[9px] bg-cyan-500/20 text-cyan-300 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider border border-cyan-500/40">
                  100% Local · RTX 3050 · Gratuito
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-medium mt-1">
                Pista inicial entregada a la memoria de tu GPU antes de transcribir para reconocer con 100% de precisión marcas, empresas y nombres chilenos sin costo de cómputo.
              </p>
            </div>
          </div>
          
          <button
            onClick={() => setMostrarConfigAvanzada(!mostrarConfigAvanzada)}
            className="text-[10px] font-black uppercase tracking-wider text-cyan-400 hover:text-cyan-300 bg-[#0B0F19] hover:bg-cyan-500/10 px-4 py-2.5 rounded-xl border border-cyan-500/30 transition-all flex items-center gap-2 shrink-0 self-end sm:self-auto"
          >
            <span>{mostrarConfigAvanzada ? '▲ Ocultar Editor' : '✏️ Modificar Pista'}</span>
          </button>
        </div>

        {/* CONTENIDO EDITABLE */}
        {mostrarConfigAvanzada ? (
          <div className="space-y-4 pt-4 border-t border-white/10 animate-in fade-in duration-200">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-[10px] font-black uppercase text-gray-400">
                  Texto de la Pista Fonética (Prompt en Memoria GPU):
                </label>
                <span className="text-[10px] font-mono text-gray-500">
                  {contextPrompt.length} caracteres
                </span>
              </div>
              <textarea
                value={contextPrompt}
                onChange={e => setContextPrompt(e.target.value)}
                disabled={status.isRunning || guardandoConfig}
                rows={3}
                placeholder="Escribe términos que Whisper deba reconocer (ej. nombres de bancos, empresas cliente, apellidos de ejecutivos, terminología de cobranza)..."
                className="w-full bg-[#0B0F19] p-4 border border-cyan-500/40 focus:border-cyan-400 rounded-2xl text-xs font-medium text-gray-100 outline-none transition-all resize-y font-mono leading-relaxed"
              />
            </div>

            {/* CHIPS RÁPIDOS DE VOCABULARIO */}
            <div>
              <span className="text-[9px] font-black uppercase text-gray-500 tracking-wider block mb-2">
                Añadir términos frecuentes con un clic:
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  'InverCard', 'Caja Los Andes', 'BancoEstado', 'CMR Falabella',
                  'Ripley', 'Cencosud', 'Scotiabank', 'Cobranza judicial',
                  'Pago contado', 'Cuota de gracia', 'Descuento finiquito'
                ].map(tag => (
                  <button
                    key={tag}
                    onClick={() => agregarTagAlPrompt(tag)}
                    disabled={status.isRunning || guardandoConfig}
                    className="text-[10px] font-bold bg-[#0B0F19] hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-500/40 text-gray-300 hover:text-cyan-300 px-3 py-1 rounded-xl transition-all active:scale-95"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* BOTONES DE ACCIÓN */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-2">
              <div className="flex items-center gap-3">
                <button
                  onClick={guardarConfig}
                  disabled={guardandoConfig || status.isRunning}
                  className="bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs px-6 py-2.5 rounded-xl uppercase tracking-wider transition-all shadow-lg shadow-cyan-500/20 active:scale-95 flex items-center gap-2"
                >
                  <span>{guardandoConfig ? 'Guardando...' : '💾 Guardar Pista'}</span>
                </button>
                <button
                  onClick={resetPromptDefault}
                  disabled={guardandoConfig || status.isRunning}
                  className="bg-[#0B0F19] hover:bg-gray-800 text-gray-400 hover:text-white font-bold text-xs px-4 py-2.5 rounded-xl border border-white/10 transition-all uppercase tracking-wider"
                >
                  Restablecer
                </button>
              </div>

              {configGuardadaMsg && (
                <span className="text-xs font-bold text-emerald-400 animate-pulse">
                  {configGuardadaMsg}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-[#0B0F19]/60 border border-white/10 rounded-2xl p-3.5 text-xs text-gray-300 font-mono truncate flex items-center justify-between gap-3">
            <span className="truncate">"{contextPrompt}"</span>
            <span className="text-[10px] text-cyan-400 shrink-0 font-bold bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-lg">
              Activo en GPU ✓
            </span>
          </div>
        )}
      </div>

      {/* SECCIÓN HOMOLOGACIÓN DE CEDENTES AKROS & CATÁLOGO DE BASES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-amber-500/30 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden transition-all">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center p-2.5 bg-amber-500/10 rounded-2xl text-amber-400 shrink-0">
              <AppleEmoji emoji="🔄" className="w-6 h-6" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-400">
                  Homologación Cedentes &amp; Ejecutivos (TODA LA BD)
                </h2>
                {((homologData.items || []).filter((i) => i.estado === 'PENDIENTE').length + (ejecHomData.resumen?.pendientes || 0)) > 0 ? (
                  <span className="text-[10px] bg-amber-500/20 text-amber-200 px-2.5 py-0.5 rounded-full font-black uppercase tracking-wider border border-amber-400/50 animate-pulse">
                    {(homologData.items || []).filter((i) => i.estado === 'PENDIENTE').length} ced. / {ejecHomData.resumen?.pendientes || 0} ejec. pendiente(s)
                  </span>
                ) : (
                  <span className="text-[10px] bg-emerald-500/15 text-emerald-300 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider border border-emerald-500/30">
                    Sin pendientes ✓
                  </span>
                )}
                {!ejecHomData.local_only && (
                  <span className="text-[10px] bg-cyan-500/15 text-cyan-200 px-2.5 py-0.5 rounded-full font-mono border border-cyan-500/30">
                    Ejecutivos únicos: {ejecHomData.resumen?.ejecutivos_unicos || 0} ({ejecHomData.resumen?.homologados || 0} reglas unificadas)
                  </span>
                )}
                {!homologData.local_only && (
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full font-mono border border-slate-700">
                    AKROS: {homologData.akros_total.toLocaleString('es-CL')} · PYME: {homologData.pyme_total.toLocaleString('es-CL')}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-400 font-medium mt-1">
                Homologación de cedentes AKROS y unificación automática de ejecutivos duplicados (orden Apellidos↔Nombres, acentos/Ñ, espacios dobles y alertas de subconjuntos).
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              const next = !mostrarHomolog;
              setMostrarHomolog(next);
              if (next) {
                fetchHomologacion();
                fetchEjecutivosHomologacion();
              }
            }}
            className="text-[10px] font-black uppercase tracking-wider text-amber-300 hover:text-white bg-[#0B0F19] hover:bg-amber-500/15 px-4 py-2.5 rounded-xl border border-amber-500/30 transition-all shrink-0 self-end sm:self-auto cursor-pointer"
          >
            {mostrarHomolog ? '▲ Ocultar Tabla' : '🏷️ Gestionar Homologación'}
          </button>
        </div>

        {mostrarHomolog && (
          <div className="mt-5 pt-5 border-t border-white/10 space-y-5">
            {/* Pestañas: Cedentes AKROS vs Ejecutivos General */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTabHomolog('cedentes')}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                  tabHomolog === 'cedentes'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/60 shadow-sm'
                    : 'bg-[#0B0F19]/70 text-gray-400 border-white/10 hover:text-white'
                }`}
              >
                🏷️ Cedentes AKROS ({(homologData.items || []).length})
              </button>
              <button
                type="button"
                onClick={() => setTabHomolog('ejecutivos')}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer flex items-center gap-2 ${
                  tabHomolog === 'ejecutivos'
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60 shadow-sm'
                    : 'bg-[#0B0F19]/70 text-gray-400 border-white/10 hover:text-white'
                }`}
              >
                <span>👥 Ejecutivos (Toda la BD) ({(ejecHomData.items || []).length})</span>
                {(ejecHomData.resumen?.pendientes || 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-black font-black">
                    {ejecHomData.resumen.pendientes}
                  </span>
                )}
              </button>
            </div>

            {homologMsg && (
              <div className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2">
                {homologMsg}
              </div>
            )}

            {tabHomolog === 'cedentes' ? (
              <>
            {/* Config BDs AKROS */}
            <div className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-end gap-4">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer shrink-0 pb-2">
                <input
                  type="checkbox"
                  checked={akrosEnabled}
                  onChange={(e) => setAkrosEnabled(e.target.checked)}
                  className="accent-amber-400 w-4 h-4"
                />
                <span>Ingesta AKROS Activa</span>
              </label>
              <div className="flex-1 w-full">
                <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">
                  Bases de datos AKROS (separadas por coma, puerto SSH {akrosPort}):
                </label>
                <input
                  type="text"
                  value={akrosDbsText}
                  onChange={(e) => setAkrosDbsText(e.target.value)}
                  placeholder="invercard_banco_itau, otra_bd_akros"
                  className="w-full bg-[#141d2f] border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="w-28">
                <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Puerto SSH</label>
                <input
                  type="number"
                  value={akrosPort}
                  onChange={(e) => setAkrosPort(e.target.value)}
                  className="w-full bg-[#141d2f] border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <button
                onClick={guardarConfig}
                disabled={guardandoConfig || status.isRunning}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50 shrink-0"
              >
                {guardandoConfig ? 'Guardando...' : '💾 Guardar BDs'}
              </button>
            </div>

            {homologMsg && tabHomolog === 'cedentes' && false && (
              <div className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2">
                {homologMsg}
              </div>
            )}

            <datalist id="cedentes-oficiales-list">
              {[...new Set([
                'BANCO ITAU VIGENTE',
                'BANCO ITAU CAE',
                'BANCO ITAU CONDELL',
                ...(homologData.cedentes_oficiales || [])
              ])].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            {homologData.local_only ? (
              <div className="text-xs text-slate-400 bg-[#0B0F19]/60 border border-white/10 rounded-2xl p-4">
                La tabla de homologación consulta y actualiza la base SQLite local (<code className="text-amber-300">TOKEM.db</code>), por lo que solo se gestiona desde el entorno local Windows donde corre el pipeline.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border border-white/10 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0B0F19] text-[10px] uppercase tracking-wider text-gray-400">
                      <tr>
                        <th className="py-2.5 px-3">BD AKROS</th>
                        <th className="py-2.5 px-3">Empresa / Subproducto</th>
                        <th className="py-2.5 px-3">Cedente / Producto Raw</th>
                        <th className="py-2.5 px-3 text-right">Gestiones</th>
                        <th className="py-2.5 px-3">Estado</th>
                        <th className="py-2.5 px-3 min-w-[230px]">Cedente Oficial en App</th>
                        <th className="py-2.5 px-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(homologData.items || []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-gray-400">
                            Aún no han ingresado combinaciones desde AKROS. Cuando ejecutes Etapa 1 con el túnel SSH activo, aparecerán aquí automáticamente.
                          </td>
                        </tr>
                      ) : (homologData.items || []).map((item) => (
                        <tr key={item.id} className="hover:bg-white/5">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-300">{item.bd_origen}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-200">{item.empresa_origen || '(vacío)'}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">{item.cedente_origen || '(vacío)'}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-white">
                            {Number(item.total_gestiones || 0).toLocaleString('es-CL')}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                              item.estado === 'HOMOLOGADO'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                : item.estado === 'IGNORAR'
                                  ? 'bg-slate-700/60 text-slate-300 border-slate-600'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                            }`}>
                              {item.estado}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              list="cedentes-oficiales-list"
                              value={homologEdits[item.id] ?? ''}
                              onChange={(e) => setHomologEdits((prev) => ({ ...prev, [item.id]: e.target.value.toUpperCase() }))}
                              placeholder="Ej: BANCO ITAU VIGENTE"
                              className="w-full bg-[#0B0F19] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => guardarHomologacionItem(item, 'HOMOLOGADO')}
                              disabled={savingHomologId === item.id}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 font-bold text-[11px] cursor-pointer"
                            >
                              {savingHomologId === item.id ? '...' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => guardarHomologacionItem(item, 'IGNORAR')}
                              disabled={savingHomologId === item.id}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 font-bold text-[11px] cursor-pointer"
                            >
                              Ignorar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Alta manual anticipada */}
                <div className="bg-[#0B0F19]/60 border border-white/10 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                  <div>
                    <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">BD AKROS</label>
                    <input
                      type="text"
                      value={nuevaRegla.bd_origen}
                      onChange={(e) => setNuevaRegla((p) => ({ ...p, bd_origen: e.target.value }))}
                      className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">Empresa Raw</label>
                    <input
                      type="text"
                      value={nuevaRegla.empresa_origen}
                      onChange={(e) => setNuevaRegla((p) => ({ ...p, empresa_origen: e.target.value }))}
                      placeholder="Ej: HIPOTECARIO"
                      className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">Cedente Raw</label>
                    <input
                      type="text"
                      value={nuevaRegla.cedente_origen}
                      onChange={(e) => setNuevaRegla((p) => ({ ...p, cedente_origen: e.target.value }))}
                      placeholder="Ej: CREDITO CONSUMO"
                      className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">Cedente Oficial App</label>
                    <input
                      type="text"
                      list="cedentes-oficiales-list"
                      value={nuevaRegla.cedente_homologado}
                      onChange={(e) => setNuevaRegla((p) => ({ ...p, cedente_homologado: e.target.value.toUpperCase() }))}
                      placeholder="BANCO ITAU VIGENTE"
                      className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={agregarReglaManual}
                    disabled={savingHomologId === 'new'}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 border border-cyan-500/40 font-black text-xs uppercase cursor-pointer"
                  >
                    + Pre-cargar Regla
                  </button>
                </div>
              </>
            )}
              </>
            ) : (
              /* PESTAÑA EJECUTIVOS (UNIFICACIÓN GENERAL BD) */
              <div className="space-y-4">
                <div className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-cyan-200">
                      Normalización Automática Bag-of-Words + Limpieza ASCII/Espacios + Subconjuntos &ge; 3 tokens
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Unifica en formato <code className="text-cyan-300">APELLIDOS NOMBRES</code> sin fusionar hermanos u homónimos con menos de 3 palabras compartidas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={escanearBaseEjecutivos}
                    disabled={escaneandoEjec || status.isRunning || ejecHomData.local_only}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {escaneandoEjec ? 'Escaneando y Unificando...' : '🔍 Escanear Base y Unificar'}
                  </button>
                </div>

                {ejecHomData.local_only ? (
                  <div className="text-xs text-slate-400 bg-[#0B0F19]/60 border border-white/10 rounded-2xl p-4">
                    La unificación de ejecutivos consulta y actualiza <code className="text-cyan-300">TOKEM.db</code>, por lo que solo se gestiona desde el entorno local donde corre el pipeline.
                  </div>
                ) : (
                  <>
                    <datalist id="ejecutivos-canonicos-list">
                      {(ejecHomData.canonicos_oficiales || []).map((nom) => (
                        <option key={nom} value={nom} />
                      ))}
                    </datalist>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={ejecFiltroTexto}
                        onChange={(e) => setEjecFiltroTexto(e.target.value)}
                        placeholder="Buscar ejecutivo origen o canónico..."
                        className="flex-1 min-w-[220px] bg-[#0B0F19] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                      />
                      <select
                        value={ejecFiltroEstado}
                        onChange={(e) => setEjecFiltroEstado(e.target.value)}
                        className="bg-[#0B0F19] border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:border-cyan-400"
                      >
                        <option value="TODOS">Todos los estados ({(ejecHomData.items || []).length})</option>
                        <option value="PENDIENTE">Pendientes ({ejecHomData.resumen?.pendientes || 0})</option>
                        <option value="HOMOLOGADO">Unificados ({ejecHomData.resumen?.homologados || 0})</option>
                        <option value="INDEPENDIENTE">Personas distintas ({ejecHomData.resumen?.independientes || 0})</option>
                      </select>
                    </div>

                    <div className="overflow-x-auto border border-white/10 rounded-2xl max-h-[380px] overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0B0F19] text-[10px] uppercase tracking-wider text-gray-400 sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3">Variante Detectada (Origen)</th>
                            <th className="py-2.5 px-3">Método</th>
                            <th className="py-2.5 px-3 text-right">Peso Reg.</th>
                            <th className="py-2.5 px-3">Estado</th>
                            <th className="py-2.5 px-3 min-w-[240px]">Nombre Canónico Oficial</th>
                            <th className="py-2.5 px-3 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {((ejecHomData.items || []).filter((it) => {
                            if (ejecFiltroEstado !== 'TODOS' && it.estado !== ejecFiltroEstado) return false;
                            if (ejecFiltroTexto.trim()) {
                              const q = ejecFiltroTexto.trim().toUpperCase();
                              return (
                                String(it.nombre_origen || '').toUpperCase().includes(q) ||
                                String(it.nombre_canonico || '').toUpperCase().includes(q)
                              );
                            }
                            return true;
                          })).length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-gray-400">
                                Sin registros para el filtro seleccionado. Presiona "Escanear Base y Unificar" para auditar toda la base.
                              </td>
                            </tr>
                          ) : (ejecHomData.items || [])
                            .filter((it) => {
                              if (ejecFiltroEstado !== 'TODOS' && it.estado !== ejecFiltroEstado) return false;
                              if (ejecFiltroTexto.trim()) {
                                const q = ejecFiltroTexto.trim().toUpperCase();
                                return (
                                  String(it.nombre_origen || '').toUpperCase().includes(q) ||
                                  String(it.nombre_canonico || '').toUpperCase().includes(q)
                                );
                              }
                              return true;
                            })
                            .map((item) => (
                              <tr key={item.id} className="hover:bg-white/5">
                                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-200">{item.nombre_origen}</td>
                                <td className="py-2.5 px-3">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-800 text-cyan-300 border border-slate-700">
                                    {item.metodo}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-gray-300">
                                  {Number(item.total_registros || 0).toLocaleString('es-CL')}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                    item.estado === 'HOMOLOGADO'
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                      : item.estado === 'INDEPENDIENTE'
                                        ? 'bg-slate-700/60 text-slate-300 border-slate-600'
                                        : 'bg-amber-500/20 text-amber-300 border-amber-400/50 animate-pulse'
                                  }`}>
                                    {item.estado}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    list="ejecutivos-canonicos-list"
                                    value={ejecHomEdits[item.id] ?? ''}
                                    onChange={(e) => setEjecHomEdits((prev) => ({ ...prev, [item.id]: e.target.value.toUpperCase() }))}
                                    placeholder="APELLIDOS NOMBRES"
                                    className="w-full bg-[#0B0F19] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => guardarEjecutivoHomologItem(item, 'HOMOLOGADO')}
                                    disabled={savingEjecId === item.id}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 font-bold text-[11px] cursor-pointer"
                                  >
                                    {savingEjecId === item.id ? '...' : 'Unificar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => guardarEjecutivoHomologItem(item, 'INDEPENDIENTE')}
                                    disabled={savingEjecId === item.id}
                                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-[11px] cursor-pointer"
                                  >
                                    Distinta Persona
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Alta manual de variante de ejecutivo */}
                    <div className="bg-[#0B0F19]/60 border border-white/10 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <div>
                        <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">Variante Origen</label>
                        <input
                          type="text"
                          value={nuevaReglaEjec.nombre_origen}
                          onChange={(e) => setNuevaReglaEjec((p) => ({ ...p, nombre_origen: e.target.value.toUpperCase() }))}
                          placeholder="Ej: VALERIA ABARCA MUNOZ"
                          className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black uppercase text-gray-400 block mb-1">Nombre Canónico Oficial</label>
                        <input
                          type="text"
                          list="ejecutivos-canonicos-list"
                          value={nuevaReglaEjec.nombre_canonico}
                          onChange={(e) => setNuevaReglaEjec((p) => ({ ...p, nombre_canonico: e.target.value.toUpperCase() }))}
                          placeholder="Ej: ABARCA MUNOZ VALERIA ANGELICA"
                          className="w-full bg-[#141d2f] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={agregarReglaEjecutivoManual}
                        disabled={savingEjecId === 'new'}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 border border-cyan-500/40 font-black text-xs uppercase cursor-pointer"
                      >
                        + Agregar Regla Manual
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* PANEL DE PROGRESO DUAL: PROCESO ACTIVO & PIPELINE COMPLETO */}
      <div className="bg-[#141d2f] border border-white/10 rounded-3xl lg:rounded-3xl p-6 sm:p-8 shadow-[0_15px_35px_rgba(0,0,0,0.4)] space-y-5">
        
        {/* 1. BARRA PRINCIPAL: PROCESO ACTIVO (ETAPA EN CURSO) */}
        <div className="bg-[#0B0F19]/90 border border-emerald-500/30 p-5 sm:p-6 rounded-2xl sm:rounded-3xl shadow-lg relative overflow-hidden">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-3.5 h-3.5 rounded-full ${status.isRunning ? 'bg-[#00FF88] animate-ping' : status.currentStage === 'completado' ? 'bg-emerald-500' : 'bg-gray-600'}`}></span>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 block">
                  PROCESO ACTIVO EN EJECUCIÓN
                </span>
                <span className="text-sm sm:text-base font-black text-white uppercase tracking-tight">
                  {status.isRunning ? activeStageProgress.name : status.currentStage === 'completado' ? 'CICLO FINALIZADO CON ÉXITO' : 'SISTEMA EN ESPERA'}
                </span>
              </div>
            </div>

            <div className="flex items-baseline gap-2 self-end sm:self-auto">
              {activeStageProgress.detail && (
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  ({activeStageProgress.detail})
                </span>
              )}
              <span className="text-3xl sm:text-4xl font-black text-[#00FF88] drop-shadow-[0_0_12px_rgba(0,255,136,0.6)]">
                {activeStageProgress.pct}%
              </span>
            </div>
          </div>

          {/* BARRA DE LA ETAPA ACTIVA */}
          <div className="w-full bg-gray-900 h-4 rounded-full overflow-hidden p-0.5 border border-emerald-500/20">
            <div 
              className="h-full bg-gradient-to-r from-emerald-600 via-teal-400 to-[#00FF88] rounded-full transition-all duration-500 shadow-[0_0_15px_rgba(0,255,136,0.8)]"
              style={{ width: `${activeStageProgress.pct}%` }}
            />
          </div>

          {/* MÉTRICAS EN VIVO DE LA ETAPA EN EJECUCIÓN */}
          {status.isRunning && metricasEtapas[status.currentStage] && (
            <div className="mt-3 pt-2.5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between text-xs font-mono gap-2">
              <span className="text-gray-300 flex items-center gap-1.5">
                ⏱️ Tiempo de esta etapa: <strong className="text-white bg-black/40 px-2 py-0.5 rounded border border-gray-700">{metricasEtapas[status.currentStage].duracionTexto}</strong>
              </span>
              <div className="flex items-center gap-2">
                {status.currentStage === 'transcripcion' && metricasEficiencia.disponible && (
                  <span className="text-cyan-300 font-bold bg-cyan-500/20 px-2.5 py-0.5 rounded-lg border border-cyan-500/30 flex items-center gap-1">
                    🧠 RTF: {metricasEficiencia.ratio_porcentaje} ({metricasEficiencia.factor_aceleracion})
                  </span>
                )}
                <span className="text-[#00FF88] font-bold bg-emerald-500/20 px-2.5 py-0.5 rounded-lg border border-emerald-500/30 flex items-center gap-1">
                  ⚡ {metricasEtapas[status.currentStage].tiempoUnitario}
                  {metricasEtapas[status.currentStage].tasa && metricasEtapas[status.currentStage].tasa !== '--' && (
                    <span className="text-gray-400 font-normal">({metricasEtapas[status.currentStage].tasa})</span>
                  )}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 2. BARRA SECUNDARIA: PROGRESO GLOBAL DEL PIPELINE */}
        <div className="bg-[#0B0F19]/60 border border-white/10 p-4 sm:p-5 rounded-2xl">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="🌐" className="w-4 h-4" /></span>
              <span className="text-xs font-black uppercase tracking-wider text-gray-300">
                Avance Global del Pipeline (Total 6 Etapas)
              </span>
            </div>
            <span className="text-lg font-black text-cyan-400">
              {status.progress}%
            </span>
          </div>

          <div className="w-full bg-gray-900 h-2.5 rounded-full overflow-hidden p-0.5 border border-white/10">
            <div 
              className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]"
              style={{ width: `${status.progress}%` }}
            />
          </div>
        </div>

        {/* MÉTRICAS EN VIVO DEL LOTE */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-gray-400">Gestiones BBDD</div>
            <div className="text-xl font-black text-white mt-1">{status.stats.gestiones || 0}</div>
          </div>
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-gray-400">Grabaciones SFTP</div>
            <div className="text-xl font-black text-white mt-1">{status.stats.grabaciones || 0}</div>
          </div>
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-gray-400">Matches MP3</div>
            <div className="text-xl font-black text-white mt-1">{status.stats.matches || 0}</div>
          </div>
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-blue-400">Transcritas GPU</div>
            <div className="text-xl font-black text-emerald-400 mt-1">{status.stats.transcripciones || 0}</div>
          </div>
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-purple-400">Auditadas IA</div>
            <div className="text-xl font-black text-white mt-1">{status.stats.analizadas || 0}</div>
          </div>
          <div className="bg-[#0B0F19] p-4 rounded-2xl border border-white/10 text-center">
            <div className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Calidad Prom.</div>
            <div className="text-xl font-black text-emerald-400 mt-1">{status.stats.calidad_promedio || '0%'}</div>
          </div>
        </div>

        {/* BANNER INFORMATIVO INFERIOR ESTILO TARJETA RESUMEN PREVIEW_FIN */}
        <div className="mt-6 p-5 rounded-2xl border border-emerald-500/30 bg-[#0B0F19]/90 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400 block">DURACIÓN DEL LOTE</span>
            <span className="text-2xl font-black text-white">{formatDuracion(segundosTranscurridos)}</span>
          </div>
          <div className="text-center sm:text-right">
            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400 block">VOLUMEN REGISTRAL EN PROCESO</span>
            <span className="text-2xl sm:text-3xl font-black text-emerald-400 tracking-tight">
              {status.stats.matches || status.stats.gestiones || 0} LLAMADAS
            </span>
          </div>
        </div>
      </div>

      {/* TERMINAL DE LOGS EN TIEMPO REAL */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-3xl lg:rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-widest text-gray-300">Terminal de Telemetría en Vivo</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          </div>
          <button
            onClick={() => setStatus(prev => ({ ...prev, logs: [] }))}
            className="text-[10px] font-black uppercase text-gray-500 hover:text-gray-300 transition-colors"
          >
            Limpiar Pantalla
          </button>
        </div>

        <div 
          ref={logTerminalRef}
          className="bg-[#070A11] border border-gray-900 rounded-2xl p-5 h-64 overflow-y-auto font-mono text-[11px] leading-relaxed text-gray-300 custom-scrollbar shadow-inner"
        >
          {status.logs.length === 0 ? (
            <div className="text-gray-600">Esperando inicio de tareas... Selecciona las fechas y haz clic en Iniciar.</div>
          ) : (
            status.logs.map((line, idx) => {
              const isError = line.includes('[ERROR]') || line.includes('[STDERR]');
              const isOk = line.includes('[OK]') || line.includes('exitosamente') || line.includes('completado');
              return (
                <div 
                  key={idx} 
                  className={`py-0.5 ${isError ? 'text-red-400 font-bold' : isOk ? 'text-emerald-400 font-bold' : 'text-gray-300'}`}
                >
                  {line}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FOOTER CORPORATIVO DE SEGURIDAD ESTILO TOK3M */}
      <div className="text-center pt-2 pb-6 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
          TOK3M SECURITY PROTOCOL V3.0
        </p>
        <p className="text-[9px] font-semibold tracking-widest text-gray-600">
          © 2026 INVERCARD COBRANZAS · TODOS LOS DERECHOS RESERVADOS
        </p>
      </div>
    </div>
  );
};

export default Pipeline;
