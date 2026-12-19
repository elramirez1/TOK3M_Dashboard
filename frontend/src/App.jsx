import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import ExcelFilter from './components/ExcelFilter';
import AppleEmoji from './components/AppleEmoji';
import Resumen from './pages/Resumen';
import Calidad from './pages/Calidad';
import Riesgo from './pages/Riesgo';
import Motivos from './pages/Motivos';
import Emocional from './pages/Emocional';
import Ppm from './pages/Ppm';
import TextMining from './pages/TextMining';
import Cubo from './pages/Cubo';
import Pipeline from './pages/Pipeline';
import Operacion from './pages/Operacion';
import Correlacion from './pages/Correlacion';
import AuditoriaIA from './pages/AuditoriaIA';
import QABot from './pages/QABot';
import Login from './components/Login';
import logo from './assets/logo.jpg';

// Detectamos la URL del servidor dinámicamente
const SERVER_URL = window.location.hostname.includes('railway.app')
  ? 'https://considerate-charm-production-d8f6.up.railway.app/api'
  : `http://${window.location.hostname}:8000/api`;

const api = axios.create({ baseURL: SERVER_URL });

const THEMES = {
  emerald: {
    id: 'emerald',
    name: 'Cyber Emerald',
    accent: '#00FF88',
    level0: 'bg-white/[0.03] border border-white/[0.05]',
    level1: 'bg-emerald-950/70 border border-emerald-900/60',
    level2: 'bg-emerald-700/80 border border-emerald-600/50 shadow-[0_0_8px_rgba(16,185,129,0.35)]',
    level3: 'bg-emerald-500 border border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.55)]',
    level4: 'bg-[#00FF88] border border-white shadow-[0_0_16px_rgba(0,255,136,0.9)]',
    legend: [
      'bg-white/[0.04] border border-white/10',
      'bg-emerald-950 border border-emerald-900',
      'bg-emerald-700 border border-emerald-600',
      'bg-emerald-500 border border-emerald-400',
      'bg-[#00FF88] border border-white shadow-[0_0_8px_rgba(0,255,136,0.8)]'
    ]
  },
  cyan: {
    id: 'cyan',
    name: 'Electric Cyan',
    accent: '#00F0FF',
    level0: 'bg-white/[0.03] border border-white/[0.05]',
    level1: 'bg-cyan-950/70 border border-cyan-900/60',
    level2: 'bg-cyan-700/80 border border-cyan-600/50 shadow-[0_0_8px_rgba(6,182,212,0.35)]',
    level3: 'bg-cyan-400 border border-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.55)]',
    level4: 'bg-[#00F0FF] border border-white shadow-[0_0_16px_rgba(0,240,255,0.9)]',
    legend: [
      'bg-white/[0.04] border border-white/10',
      'bg-cyan-950 border border-cyan-900',
      'bg-cyan-700 border border-cyan-600',
      'bg-cyan-400 border border-cyan-300',
      'bg-[#00F0FF] border border-white shadow-[0_0_8px_rgba(0,240,255,0.8)]'
    ]
  },
  fuchsia: {
    id: 'fuchsia',
    name: 'Neon Cyber',
    accent: '#FF007A',
    level0: 'bg-white/[0.03] border border-white/[0.05]',
    level1: 'bg-purple-950/70 border border-purple-900/60',
    level2: 'bg-purple-700/80 border border-purple-600/50 shadow-[0_0_8px_rgba(168,85,247,0.35)]',
    level3: 'bg-fuchsia-500 border border-fuchsia-400 shadow-[0_0_12px_rgba(217,70,239,0.55)]',
    level4: 'bg-[#FF007A] border border-white shadow-[0_0_16px_rgba(255,0,122,0.9)]',
    legend: [
      'bg-white/[0.04] border border-white/10',
      'bg-purple-950 border border-purple-900',
      'bg-purple-700 border border-purple-600',
      'bg-fuchsia-500 border border-fuchsia-400',
      'bg-[#FF007A] border border-white shadow-[0_0_8px_rgba(255,0,122,0.8)]'
    ]
  },
  amber: {
    id: 'amber',
    name: 'Solar Amber',
    accent: '#FFB800',
    level0: 'bg-white/[0.03] border border-white/[0.05]',
    level1: 'bg-amber-950/70 border border-amber-900/60',
    level2: 'bg-amber-700/80 border border-amber-600/50 shadow-[0_0_8px_rgba(245,158,11,0.35)]',
    level3: 'bg-amber-500 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.55)]',
    level4: 'bg-[#FFB800] border border-white shadow-[0_0_16px_rgba(255,184,0,0.9)]',
    legend: [
      'bg-white/[0.04] border border-white/10',
      'bg-amber-950 border border-amber-900',
      'bg-amber-700 border border-amber-600',
      'bg-amber-500 border border-amber-400',
      'bg-[#FFB800] border border-white shadow-[0_0_8px_rgba(255,184,0,0.8)]'
    ]
  }
};

const Heatmap = ({ data }) => {
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedTheme, setSelectedTheme] = useState('cyan');
  const years = [2026, 2025, 2024];

  const currentTheme = THEMES[selectedTheme] || THEMES.cyan;

  const { days, dayLabels, emptyOffset, monthPositions } = useMemo(() => {
    const arr = [];
    const startDate = new Date(selectedYear, 0, 1);
    const endDate = new Date(selectedYear, 11, 31);
    const labels = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'];

    let current = new Date(startDate);
    while (current <= endDate) {
      arr.push(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
    const emptyOffset = (new Date(selectedYear, 0, 1).getDay() + 6) % 7;

    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthPositions = [];
    for (let m = 0; m < 12; m++) {
      const d = new Date(selectedYear, m, 1);
      const diffTime = d - startDate;
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const weekCol = Math.floor((diffDays + emptyOffset) / 7);
      monthPositions.push({ month: months[m], col: weekCol });
    }

    return { days: arr, dayLabels: labels, emptyOffset, monthPositions };
  }, [selectedYear]);

  const maxVal = useMemo(() => {
    const values = Object.values(data || {});
    return values.length > 0 ? Math.max(...values) : 1;
  }, [data]);

  const getIntensity = (date) => {
    const val = data[date] || 0;
    if (val === 0) return currentTheme.level0;
    const percent = val / maxVal;
    if (percent < 0.25) return currentTheme.level1;
    if (percent < 0.50) return currentTheme.level2;
    if (percent < 0.75) return currentTheme.level3;
    return currentTheme.level4;
  };

  return (
    <div className="relative bg-[#141d2f]/80 backdrop-blur-md border border-white/10 p-5 sm:p-7 rounded-3xl shadow-[0_15px_35px_rgba(0,0,0,0.35)] overflow-hidden">
      {/* HEADER DE ACTIVIDAD ANUAL */}
      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-5">
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center border transition-all shrink-0"
            style={{
              backgroundColor: `${currentTheme.accent}15`,
              borderColor: `${currentTheme.accent}40`,
              boxShadow: `0 0 18px ${currentTheme.accent}25`
            }}
          >
            <AppleEmoji emoji="📅" className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                Mapa de Actividad Anual
              </h3>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-widest"
                style={{
                  backgroundColor: `${currentTheme.accent}18`,
                  borderColor: `${currentTheme.accent}44`,
                  color: currentTheme.accent
                }}
              >
                {selectedYear}
              </span>
            </div>
            <span className="text-[11px] text-gray-400 block mt-0.5">
              Densidad histórica de gestiones auditadas por día
            </span>
          </div>
        </div>

        {/* SELECTOR DE PALETA Y LEYENDA */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-[#0B0F19]/80 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mr-1">Tema</span>
            {Object.values(THEMES).map(t => (
              <button
                key={t.id}
                onClick={() => setSelectedTheme(t.id)}
                title={t.name}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-300 cursor-pointer ${
                  selectedTheme === t.id ? 'scale-125 ring-2 ring-white shadow-lg' : 'opacity-45 hover:opacity-100 hover:scale-110'
                }`}
                style={{ backgroundColor: t.accent }}
              />
            ))}
          </div>

          <div className="flex gap-1.5 items-center bg-[#0B0F19]/80 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Menos</span>
            {currentTheme.legend.map((cls, i) => (
              <div key={i} className={`w-3 h-3 rounded-sm ${cls}`} />
            ))}
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Más</span>
          </div>
        </div>
      </div>

      {/* ÁREA DEL CALENDARIO */}
      <div className="relative z-10 overflow-x-auto custom-scrollbar">
        <div className="min-w-[860px] flex gap-6 items-start pb-1">
          <div className="flex-1 flex flex-col">
            <div className="relative h-5 ml-9 mb-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider select-none">
              {monthPositions.map(({ month, col }) => (
                <span
                  key={month}
                  className="absolute"
                  style={{ left: `${(col / 53) * 100}%` }}
                >
                  {month}
                </span>
              ))}
            </div>

            <div className="flex items-start gap-3">
              <div className="grid grid-rows-7 h-[132px] text-[9px] font-bold text-gray-400 uppercase py-0.5 select-none w-6 shrink-0">
                {dayLabels.map(label => (
                  <span key={label} className="flex items-center leading-none">{label}</span>
                ))}
              </div>

              <div className="grid grid-flow-col grid-rows-7 gap-1.5 flex-1 h-[132px]">
                {Array.from({ length: emptyOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="w-full h-full bg-transparent" />
                ))}

                {days.map(date => {
                  const count = data[date] || 0;
                  const d = new Date(date + 'T12:00:00');
                  const infoText = `${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}: ${count.toLocaleString()} llamadas`;
                  return (
                    <div
                      key={date}
                      title={infoText}
                      className={`w-full h-full rounded-sm transition-all duration-200 hover:scale-[1.75] hover:z-50 hover:brightness-125 cursor-pointer ${getIntensity(date)}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* SELECTOR DE AÑO */}
          <div className="flex flex-col gap-2 border-l border-white/10 pl-5">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest text-center">Año</span>
            {years.map(y => (
              <button
                key={y}
                onClick={() => setSelectedYear(y)}
                className={`text-xs font-black px-4 py-2 rounded-xl transition-all cursor-pointer ${
                  selectedYear === y
                    ? 'text-black shadow-lg scale-105'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
                style={selectedYear === y ? { backgroundColor: currentTheme.accent, boxShadow: `0 0 15px ${currentTheme.accent}60` } : {}}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [view, setView] = useState('menu');
  const [cargando, setCargando] = useState(false);
  const [palabraKPI, setPalabraKPI] = useState('...');
  const [stats, setStats] = useState({ total_llamadas: 0, promedio_calidad: '0.0%', porcentaje_riesgo: '0.00%', porcentaje_motivo: '0.00%', promedio_emocion: '0.0%', promedio_ppm: 0 });
  const [heatmapData, setHeatmapData] = useState({});
  const [graficos, setGraficos] = useState({ por_dia: [], por_empresa: [], por_contacto: [], por_ejecutivo: [] });
  const [listas, setListas] = useState({ empresas: [], ejecutivos: [], contactos: [] });
  const [datosCalidad, setDatosCalidad] = useState([]);
  const [datosEvolucion, setDatosEvolucion] = useState([]);
  const [datosRiesgo, setDatosRiesgo] = useState([]);
  const [datosMotivos, setDatosMotivos] = useState([]);
  const [datosEmocion, setDatosEmocion] = useState([]);
  const [datosPpm, setDatosPpm] = useState({ stats: {} });
  const [datosEvolucionPpm, setDatosEvolucionPpm] = useState([]);
  const [datosTextMining, setDatosTextMining] = useState([]);
  const [datosCubo, setDatosCubo] = useState([]);
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [empsSel, setEmpsSel] = useState([]);
  const [ejesSel, setEjesSel] = useState([]);
  const [contSel, setContSel] = useState([]);
  const [calExcludedVars, setCalExcludedVars] = useState([]);
  const [calRulesVersion, setCalRulesVersion] = useState(0);
  const calExcludedRef = useRef([]);
  const listasLoadedRef = useRef(false);

  const username = (localStorage.getItem('user') || 'DANIEL').toUpperCase();

  const handleLogin = (data) => {
    localStorage.setItem('token', data.token);
    setToken(data.token);
  };

  const resetFiltros = () => {
    setFechaInicio('');
    setFechaFin('');
    setEmpsSel([]);
    setEjesSel([]);
    setContSel([]);
  };

  const selectedYearPreset = useMemo(() => {
    if (!fechaInicio && !fechaFin) return 'all';
    for (const yr of ['2026', '2025', '2024']) {
      if (fechaInicio.startsWith(`${yr}-`) && fechaFin.startsWith(`${yr}-`)) {
        return yr;
      }
    }
    return 'custom';
  }, [fechaInicio, fechaFin]);

  const selectedMonthPreset = useMemo(() => {
    if (!['2026', '2025', '2024'].includes(selectedYearPreset)) return '';
    const mStart = fechaInicio.slice(5, 7);
    const mEnd = fechaFin.slice(5, 7);
    if (fechaInicio.endsWith('-01') && mStart === mEnd) return mStart;
    return '';
  }, [fechaInicio, fechaFin, selectedYearPreset]);

  const applyYearPreset = (yr) => {
    if (yr === 'all') {
      setFechaInicio('');
      setFechaFin('');
      return;
    }
    setFechaInicio(`${yr}-01-01`);
    setFechaFin(`${yr}-12-31`);
  };

  const applyMonthPreset = (mm) => {
    const yr = ['2026', '2025', '2024'].includes(selectedYearPreset) ? selectedYearPreset : '2026';
    if (!mm) {
      setFechaInicio(`${yr}-01-01`);
      setFechaFin(`${yr}-12-31`);
      return;
    }
    const lastDay = new Date(Number(yr), Number(mm), 0).getDate();
    setFechaInicio(`${yr}-${mm}-01`);
    setFechaFin(`${yr}-${mm}-${String(lastDay).padStart(2, '0')}`);
  };

  const hasActiveFilters = Boolean(
    fechaInicio || fechaFin || empsSel.length > 0 || ejesSel.length > 0 || contSel.length > 0
  );

  const modulos = [
    { id: 'pipeline', icon: '⚡', name: 'PIPELINE CORE', kpi: 'CORE', color: '#06b6d4', colorClass: 'text-cyan-400', desc: 'Descarga SFTP, cruce BBDD, transcripción Whisper Turbo GPU y scoring híbrido v2.4.' },
    { id: 'calidad', icon: '🎯', name: 'PAUTA DE CALIDAD', kpi: 'CALI', color: '#8b5cf6', colorClass: 'text-purple-400', desc: 'Cumplimiento normativo, notas por protocolo, saludo, validación legal y embudo de corte.' },
    { id: 'riesgo', icon: '🚨', name: 'MATRIZ DE RIESGO', kpi: 'RISK', color: '#ef4444', colorClass: 'text-red-400', desc: 'Alertas de reclamos Sernac, CMF, amenazas judiciales y trato agresivo.' },
    { id: 'pago', icon: '💰', name: 'MOTIVOS DE PAGO', kpi: 'PAGO', color: '#f59e0b', colorClass: 'text-amber-400', desc: 'Clasificación de objeciones, cesantía, insolvencia y excusas de deuda.' },
    { id: 'emocional', icon: '🎭', name: 'ANÁLISIS EMOCIONAL', kpi: 'EMOC', color: '#ec4899', colorClass: 'text-pink-400', desc: 'Detección de estados anímicos, frustración, enojo, alivio y cordialidad.' },
    { id: 'bot_qa', icon: '🤖', name: 'QA BOT GUARDIAN', kpi: 'BOTS', color: '#10b981', colorClass: 'text-emerald-400', desc: 'Auditoría especializada de bots: falsos silencios, falsos compromisos, leyes Q y transcripciones.' },
    { id: 'operacion', icon: '⚙️', name: 'OPERACIÓN & RATIOS', kpi: 'OPS', color: '#38bdf8', colorClass: 'text-sky-400', desc: 'Embudo de conversión: Gestiones CRM vs Grabaciones PBX vs Transcripciones Whisper vs QA.' },
    { id: 'resumen', icon: '📊', name: 'RESUMEN EJECUTIVO', kpi: 'LIVE', color: '#3b82f6', colorClass: 'text-blue-400', desc: 'Panel macro de tendencias, efectividad global, contacto y comparativas.' },
    { id: 'auditoria_ia', icon: '🧠', name: 'AUDITORÍA IA & COACHING', kpi: 'IA', color: '#a855f7', colorClass: 'text-purple-400', desc: 'Resumen semántico, detección de acuerdos, pauta objetiva y coaching LLM.' },
    { id: 'ppm', icon: '⏱️', name: 'PPM Y RITMO', kpi: 'TIME', color: '#22d3ee', colorClass: 'text-cyan-400', desc: 'Velocidad de locución en palabras por minuto y tiempos de silencio.' },
    { id: 'textmining', icon: '🔍', name: 'TEXT MINING', kpi: 'TEXT', color: '#14b8a6', colorClass: 'text-teal-400', desc: 'Frecuencias semánticas, términos recurrentes y léxico de cobranza.' },
    { id: 'cubo', icon: '🧊', name: 'CUBO MULTIDIMENSIONAL', kpi: 'OLAP', color: '#6366f1', colorClass: 'text-indigo-400', desc: 'Explorador multidimensional flexible por cartera, tramo y ejecutivo.' },
    { id: 'correlacion', icon: '📐', name: 'CORRELACIÓN & DISPERSIÓN', kpi: 'R²', color: '#f472b6', colorClass: 'text-pink-400', desc: 'Matriz de Pearson, dispersión interactiva, regresión lineal y cuadrantes de desempeño.' }
  ];

  const [pipelineTelemetry, setPipelineTelemetry] = useState({
    isRunning: false,
    currentStage: '',
    progress: 0,
    stats: {},
    logs: []
  });

  useEffect(() => {
    const checkPipelineStatus = async () => {
      try {
        const res = await api.get('/pipeline/status');
        const next = res.data;
        if (!next) return;
        setPipelineTelemetry(prev => {
          const sameRun = prev.isRunning === Boolean(next.isRunning);
          const sameStage = prev.currentStage === (next.currentStage || '');
          const sameProg = prev.progress === (next.progress || 0);
          const sameLogs = (prev.logs?.length || 0) === (next.logs?.length || 0);
          const sameStats = JSON.stringify(prev.stats || {}) === JSON.stringify(next.stats || {});
          if (sameRun && sameStage && sameProg && sameLogs && sameStats) {
            return prev;
          }
          return next;
        });
      } catch (e) {
        // fallback silencioso
      }
    };
    checkPipelineStatus();
    const interval = setInterval(checkPipelineStatus, 3500);
    return () => clearInterval(interval);
  }, []);

  const footerActiveProgress = useMemo(() => {
    if (!pipelineTelemetry.isRunning) return null;
    const logs = pipelineTelemetry.logs || [];
    const stage = (pipelineTelemetry.currentStage || '').toLowerCase();
    const stageLabels = {
      gestiones: 'BBDD GESTIONES',
      grabaciones: 'DESCARGA SFTP',
      match: 'MATCH MP3',
      transcripcion: 'WHISPER GPU',
      analitica: 'AUDITORÍA QA',
      resumen: 'RESUMEN OLAP'
    };
    const stageName = stageLabels[stage] || stage.toUpperCase();

    for (let i = logs.length - 1; i >= 0; i--) {
      const line = logs[i];
      const m = line.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) {
        const cur = parseInt(m[1], 10);
        const tot = parseInt(m[2], 10);
        if (tot > 0) {
          return {
            stageName,
            pct: Math.min(100, Math.round((cur / tot) * 100)),
            detail: `${cur.toLocaleString()}/${tot.toLocaleString()}`
          };
        }
      }
    }
    return { stageName, pct: pipelineTelemetry.progress || 0, detail: '' };
  }, [pipelineTelemetry]);

  const fetchMenuData = async () => {
    if (!token) return;
    const config = { headers: { Authorization: `Bearer ${token}` } };

    api.get('/heatmap', config)
      .then(res => setHeatmapData(res.data))
      .catch(e => console.error('Error Heatmap:', e));

    api.get('/textmining/data', config)
      .then(res => {
        if (res.data && res.data.length > 0) {
          setPalabraKPI(res.data[0].word || res.data[0].palabra);
        } else {
          setPalabraKPI('N/A');
        }
      })
      .catch(() => setPalabraKPI('N/A'));
  };

  const fetchData = useCallback(async () => {
    if (!token) return;
    setCargando(true);
    const config = { headers: { Authorization: `Bearer ${token}` } };
    const params = { inicio: fechaInicio, fin: fechaFin, empresas: empsSel.join(','), ejecutivos: ejesSel.join(','), contactos: contSel.join(',') };

    try {
      const [resS, resR] = await Promise.all([
        api.get('/stats', { params, ...config }),
        api.get('/resumen/graficos', { params, ...config })
      ]);
      setStats(resS.data);
      setGraficos(resR.data);

      if (!listasLoadedRef.current) {
        listasLoadedRef.current = true;
        setListas({
          empresas: [...new Set(resR.data.por_empresa?.map(x => x.EMPRESA))].sort(),
          ejecutivos: [...new Set(resR.data.por_ejecutivo?.map(x => x.NOMBRE_EJECUTIVO))].sort(),
          contactos: [...new Set(resR.data.por_contacto?.map(x => x.CODIGO_CONTACTO || x.codigo_contacto))].filter(Boolean).sort()
        });
      }

      if (view === 'calidad') {
        const calParams = calExcludedRef.current.length
          ? { ...params, excluir: calExcludedRef.current.join(',') }
          : params;
        const [resC, resE] = await Promise.all([
          api.get('/calidad/cumplimiento', { params: calParams, ...config }),
          api.get('/calidad/evolucion', { params: calParams, ...config })
        ]);
        setDatosCalidad(resC.data); setDatosEvolucion(resE.data);
      } else if (view === 'riesgo') {
        const [resC, resE] = await Promise.all([api.get('/riesgo/cumplimiento', { params, ...config }), api.get('/riesgo/evolucion', { params, ...config })]);
        setDatosRiesgo(resC.data); setDatosEvolucion(resE.data);
      } else if (view === 'pago') {
        const [resM, resE] = await Promise.all([api.get('/motivos/cumplimiento', { params, ...config }), api.get('/motivos/evolucion', { params, ...config })]);
        setDatosMotivos(resM.data); setDatosEvolucion(resE.data);
      } else if (view === 'emocional') {
        const [resEm, resEv] = await Promise.all([api.get('/emocion/cumplimiento', { params, ...config }), api.get('/emocion/evolucion', { params, ...config })]);
        setDatosEmocion(resEm.data); setDatosEvolucion(resEv.data);
      } else if (view === 'ppm') {
        const resP = await api.get('/ppm/data', { params, ...config });
        setDatosPpm(resP.data); setDatosEvolucionPpm(resP.data.evolucion || []);
      } else if (view === 'textmining') {
        const resTM = await api.get('/textmining/data', { params, ...config });
        setDatosTextMining(resTM.data);
      } else if (view === 'cubo' || view === 'correlacion') {
        const resCB = await api.get('/cubo/data', { params, ...config });
        setDatosCubo(resCB.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCargando(false);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const refreshCalidadOnly = useCallback(async (nextExcluded = calExcludedRef.current) => {
    if (!token || view !== 'calidad') return;
    const config = { headers: { Authorization: `Bearer ${token}` } };
    const params = {
      inicio: fechaInicio,
      fin: fechaFin,
      empresas: empsSel.join(','),
      ejecutivos: ejesSel.join(','),
      contactos: contSel.join(','),
      ...(nextExcluded && nextExcluded.length > 0 ? { excluir: nextExcluded.join(',') } : {})
    };
    try {
      const [resC, resE] = await Promise.all([
        api.get('/calidad/cumplimiento', { params, ...config }),
        api.get('/calidad/evolucion', { params, ...config })
      ]);
      setDatosCalidad(resC.data);
      setDatosEvolucion(resE.data);
    } catch (err) {
      console.error('Error refrescando Calidad:', err);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const handleCalExcludedChange = useCallback((nextVars) => {
    calExcludedRef.current = nextVars;
    setCalExcludedVars(nextVars);
    refreshCalidadOnly(nextVars);
  }, [refreshCalidadOnly]);

  const handleCalRulesUpdated = useCallback(() => {
    setCalRulesVersion(v => v + 1);
    refreshCalidadOnly(calExcludedRef.current);
  }, [refreshCalidadOnly]);

  useEffect(() => {
    fetchData();
    if (view === 'menu') fetchMenuData();
  }, [fetchData, view]);

  if (!token) {
    return <Login onLogin={handleLogin} />;
  }

  const activeModule = modulos.find(m => m.id === view);

  return (
    <div className="min-h-screen bg-[#0B0F19] p-4 md:p-8 lg:p-12 pb-24 md:pb-28 lg:pb-32 text-white font-['Montserrat'] overflow-x-hidden flex flex-col relative">

      {/* --- MARCA DE AGUA LATERAL ESTILO BRAIN TOK3M --- */}
      <div className="fixed -right-[300px] md:-right-[400px] top-1/2 -translate-y-1/2 w-[700px] md:w-[900px] h-auto pointer-events-none opacity-[0.07] z-0 select-none rotate-6">
        <img
          src="/icons/tokem_logo_agua.png"
          alt=""
          className="w-full h-full object-contain"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>
      <div className="hidden lg:block fixed -left-[300px] md:-left-[400px] top-1/2 -translate-y-1/2 w-[700px] md:w-[900px] h-auto pointer-events-none opacity-[0.07] z-0 select-none -rotate-6">
        <img
          src="/icons/tokem_logo_agua.png"
          alt=""
          className="w-full h-full object-contain"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>

      {/* HEADER PRINCIPAL IDÉNTICO A BRAIN TOK3M */}
      <header className="max-w-7xl mx-auto flex flex-col lg:flex-row justify-between items-center border-b border-gray-800 h-auto lg:h-24 py-6 lg:py-0 relative z-50 gap-4 lg:gap-0 w-full">

        {/* LOGO FLOTANTE EXTREMO IZQUIERDO */}
        <div className="relative flex items-center justify-center lg:justify-start w-full lg:w-[180px] h-[80px] lg:h-full shrink-0">
          <img
            src="/Logo_agente.png"
            alt="TOK3M Logo"
            className="lg:absolute lg:top-1/2 lg:left-0 lg:-translate-y-[60%] h-[100px] lg:h-[150px] w-auto object-contain z-[60] transform transition-all duration-300 cursor-pointer hover:brightness-110"
            onClick={() => setView('menu')}
            onError={(e) => {
              e.currentTarget.src = '/LogoTok3m.png';
              e.currentTarget.onerror = () => { e.currentTarget.src = logo; };
            }}
          />
        </div>

        {/* DOCK DE NAVEGACIÓN EN CABECERA: LIMPIO CON TOOLTIP INFERIOR */}
        <nav className="flex-1 flex flex-wrap justify-center lg:flex-nowrap items-center gap-2 xl:gap-3 lg:px-4 w-full">
          {modulos.map((m) => {
            const isActive = view === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setView(m.id)}
                aria-label={m.name}
                className={`relative flex items-center justify-center w-11 h-11 xl:w-12 xl:h-12 rounded-2xl transition-all duration-300 group/nav cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-white/10 ring-1 ring-white/25 scale-105'
                    : 'hover:bg-white/5 opacity-65 grayscale hover:opacity-100 hover:grayscale-0 hover:scale-105'
                }`}
                style={isActive ? { boxShadow: `0 0 18px ${m.color}33` } : {}}
              >
                {/* TOOLTIP FLOTANTE INFERIOR */}
                <div
                  className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-[#0b0f19] border border-gray-700 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white opacity-0 group-hover/nav:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap shadow-2xl z-[80]"
                  style={{ borderColor: `${m.color}66` }}
                >
                  {m.name}
                </div>

                <AppleEmoji emoji={m.icon} className="w-6 h-6 xl:w-7 xl:h-7" />
                {isActive && (
                  <span
                    className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-5 h-1 rounded-full"
                    style={{ backgroundColor: m.color }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* ACCIONES DERECHA: HUB / OUT + USUARIO */}
        <div className="relative flex flex-col items-center w-full lg:w-auto shrink-0 lg:pl-4 lg:border-l border-gray-800">
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-center gap-1.5 bg-[#111827]/50 p-1.5 rounded-2xl border border-gray-800/40 w-full sm:w-auto">
            <button
              onClick={() => setView('menu')}
              className="bg-blue-900/10 text-blue-400 px-4 py-2 rounded-xl text-xs font-bold border border-blue-500/20 uppercase tracking-tight hover:bg-blue-600 hover:text-white transition-all flex-1 lg:flex-none cursor-pointer"
            >
              HUB
            </button>
            <button
              onClick={() => { localStorage.clear(); window.location.reload(); }}
              className="bg-red-900/20 text-red-400 px-4 py-2 rounded-xl text-xs font-bold border border-red-500/20 uppercase tracking-tight hover:bg-red-600 hover:text-white transition-all flex-1 lg:flex-none cursor-pointer"
            >
              OUT
            </button>
          </div>

          <div className="mt-3 lg:mt-2 w-full flex items-center justify-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${pipelineTelemetry.isRunning ? 'bg-[#00FF88] animate-ping' : 'bg-emerald-400'}`} />
            <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest truncate max-w-[180px] text-center">
              USER: <span className="text-white">{username}</span>
            </p>
          </div>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="flex-1 w-full flex flex-col pt-6 md:pt-10 px-2 relative z-10">
        {view === 'menu' ? (
          <div className="w-full flex flex-col gap-10 my-auto animate-fade-in">
            {/* GRID DE MÓDULOS ASPECT-SQUARE IDÉNTICO A BRAIN TOK3M */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 lg:gap-5 justify-items-center items-center px-4 w-[96%] max-w-7xl mx-auto">
              {modulos.map((m) => {
                const getVal = () => {
                  if (m.id === 'resumen') return `${Number(stats.total_llamadas || 0).toLocaleString()} gestiones`;
                  if (m.id === 'calidad') return `Calidad ${stats.promedio_calidad || '0%'}`;
                  if (m.id === 'riesgo') return `Riesgo ${stats.porcentaje_riesgo || '0%'}`;
                  if (m.id === 'emocional') return `Emoción ${stats.promedio_emocion || '0%'}`;
                  if (m.id === 'pago') return `Motivos ${stats.porcentaje_motivo || '0%'}`;
                  if (m.id === 'ppm') return `${Number(stats.promedio_ppm || 0).toFixed(0)} PPM`;
                  if (m.id === 'textmining') return `Top: ${(palabraKPI || 'N/A').toUpperCase()}`;
                  if (m.id === 'pipeline') return pipelineTelemetry.isRunning ? `Proceso ${pipelineTelemetry.progress}%` : 'CORE ACTIVO';
                  return m.kpi;
                };

                return (
                  <div
                    key={m.id}
                    onClick={() => setView(m.id)}
                    className="relative bg-[#141d2f] backdrop-blur-md border border-white/10 rounded-3xl hover:border-blue-500/50 cursor-pointer group transition-all duration-500 flex flex-col justify-center items-center w-full aspect-square shadow-[0_15px_35px_rgba(0,0,0,0.4)] overflow-hidden p-5 hover:shadow-[0_20px_45px_rgba(24,224,250,0.15)] hover:-translate-y-1.5"
                  >
                    {/* OVERLAY DESCRIPCIÓN IDÉNTICO A BRAIN TOK3M */}
                    <div className="absolute inset-0 z-30 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center rounded-3xl p-5 sm:p-6 gap-2.5">
                      <p className="text-xs sm:text-sm font-bold text-center leading-relaxed text-blue-200 font-montserrat">
                        {m.desc}
                      </p>
                      <span
                        className="text-[10px] font-black px-2.5 py-0.5 rounded-full border uppercase tracking-widest"
                        style={{
                          backgroundColor: `${m.color}18`,
                          borderColor: `${m.color}44`,
                          color: m.color
                        }}
                      >
                        {getVal()}
                      </span>
                    </div>

                    {/* CONTENEDOR DE EMOJI Y TEXTO IDÉNTICO A BRAIN TOK3M */}
                    <div className="w-full flex-1 flex flex-col items-center justify-center relative min-h-0 px-1">
                      <div className="leading-none group-hover:scale-110 transition-transform duration-500 drop-shadow-[0_0_20px_rgba(255,255,255,0.15)] flex items-center justify-center">
                        <AppleEmoji emoji={m.icon} className="w-12 h-12 sm:w-[60px] sm:h-[60px] xl:w-[72px] xl:h-[72px]" />
                      </div>
                      <span className="block w-full text-center whitespace-normal break-words leading-snug uppercase tracking-wider mt-4 sm:mt-5 font-bold font-montserrat text-white text-xs sm:text-sm lg:text-[13px] xl:text-sm">
                        {m.name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* HEATMAP ANUAL INTEGRADO ESTILO BRAIN */}
            <div className="px-4 w-[96%] max-w-7xl mx-auto">
              <Heatmap data={heatmapData} />
            </div>
          </div>
        ) : (
          /* VISTAS DE MÓDULOS CON HERO BANNER ESTILO BRAIN TOK3M */
          <div className="w-full max-w-7xl mx-auto flex flex-col gap-6 animate-fade-in">

            {/* BANNER HERO DEL MÓDULO + BOTÓN VOLVER AL HUB */}
            {activeModule && (
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#141d2f]/90 backdrop-blur-md p-5 sm:p-6 rounded-3xl border border-white/10 shadow-[0_15px_35px_rgba(0,0,0,0.3)]">
                <div className="flex items-center gap-4">
                  <div
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${activeModule.color}18`,
                      borderColor: `${activeModule.color}40`,
                      boxShadow: `0 0 20px ${activeModule.color}30`
                    }}
                  >
                    <AppleEmoji emoji={activeModule.icon} className="w-7 h-7 sm:w-8 sm:h-8" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-widest"
                        style={{
                          backgroundColor: `${activeModule.color}22`,
                          borderColor: `${activeModule.color}44`,
                          color: activeModule.color
                        }}
                      >
                        {activeModule.kpi} · TOK3M QA
                      </span>
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider hidden sm:inline">
                        {Number(stats.total_llamadas || 0).toLocaleString()} gestiones en alcance
                      </span>
                    </div>
                    <h1 className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight mt-1">
                      {activeModule.name}
                    </h1>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {activeModule.desc}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setView('menu')}
                  className="flex items-center gap-2 bg-[#1e293b] hover:bg-cyan-600 hover:text-white text-gray-200 font-bold px-4 py-2.5 rounded-xl border border-white/10 transition-all duration-300 text-xs uppercase tracking-wider self-stretch sm:self-auto justify-center cursor-pointer shrink-0"
                >
                  <span>←</span>
                  <span>Volver al HUB</span>
                </button>
              </div>
            )}

            {/* BARRA GLOBAL DE FILTROS ESTILO BRAIN */}
            {view !== 'pipeline' && view !== 'operacion' && view !== 'bot_qa' && (
              <div className="relative z-40 bg-[#141d2f]/85 backdrop-blur-md p-4 sm:p-5 rounded-3xl border border-white/10 shadow-[0_15px_35px_rgba(0,0,0,0.3)] space-y-3.5">
                {/* FILA 1: SELECTOR DIRECTO DE AÑO / MES + RANGO EXACTO */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">
                      Período:
                    </span>
                    <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                      {[
                        { id: 'all', label: 'Todo' },
                        { id: '2026', label: '2026' },
                        { id: '2025', label: '2025' },
                        { id: '2024', label: '2024' }
                      ].map(y => (
                        <button
                          key={y.id}
                          type="button"
                          onClick={() => applyYearPreset(y.id)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            selectedYearPreset === y.id
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                              : 'text-gray-400 hover:text-white border border-transparent'
                          }`}
                        >
                          {y.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={selectedMonthPreset}
                      onChange={e => applyMonthPreset(e.target.value)}
                      aria-label="Filtrar por mes"
                      className="bg-[#0B0F19] h-10 px-3 border border-white/10 focus:border-cyan-400 rounded-xl text-[11px] font-bold text-gray-200 outline-none transition-colors cursor-pointer"
                    >
                      <option value="">Todos los meses</option>
                      <option value="01">Enero</option>
                      <option value="02">Febrero</option>
                      <option value="03">Marzo</option>
                      <option value="04">Abril</option>
                      <option value="05">Mayo</option>
                      <option value="06">Junio</option>
                      <option value="07">Julio</option>
                      <option value="08">Agosto</option>
                      <option value="09">Septiembre</option>
                      <option value="10">Octubre</option>
                      <option value="11">Noviembre</option>
                      <option value="12">Diciembre</option>
                    </select>
                  </div>

                  {/* FECHAS EXACTAS CON ETIQUETA INTEGRADA */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full lg:w-auto">
                    <label className="flex items-center justify-between gap-2.5 bg-[#0B0F19] h-10 px-3.5 border border-white/10 focus-within:border-cyan-400 rounded-xl transition-colors cursor-text">
                      <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest shrink-0">
                        Desde
                      </span>
                      <input
                        type="date"
                        value={fechaInicio}
                        onChange={e => setFechaInicio(e.target.value)}
                        className="bg-transparent text-[11px] font-bold text-white outline-none [color-scheme:dark] w-full sm:w-auto"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2.5 bg-[#0B0F19] h-10 px-3.5 border border-white/10 focus-within:border-cyan-400 rounded-xl transition-colors cursor-text">
                      <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest shrink-0">
                        Hasta
                      </span>
                      <input
                        type="date"
                        value={fechaFin}
                        onChange={e => setFechaFin(e.target.value)}
                        className="bg-transparent text-[11px] font-bold text-white outline-none [color-scheme:dark] w-full sm:w-auto"
                      />
                    </label>
                  </div>
                </div>

                {/* FILA 2: SEGMENTACIÓN POR CARTERA / EJECUTIVO / CONTACTO + RESET */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
                  <div className="lg:col-span-4 relative">
                    <ExcelFilter
                      label="Empresas"
                      options={listas.empresas}
                      selected={empsSel}
                      onChange={setEmpsSel}
                      align="left"
                    />
                  </div>
                  <div className="lg:col-span-4 relative">
                    <ExcelFilter
                      label="Ejecutivos"
                      options={listas.ejecutivos}
                      selected={ejesSel}
                      onChange={setEjesSel}
                      align="left"
                    />
                  </div>
                  <div className="lg:col-span-2 relative">
                    <ExcelFilter
                      label="Contactos"
                      options={listas.contactos}
                      selected={contSel}
                      onChange={setContSel}
                      align="right"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <button
                      type="button"
                      onClick={resetFiltros}
                      disabled={!hasActiveFilters}
                      className={`w-full h-10 px-4 rounded-xl text-[10px] font-black border transition-all uppercase tracking-widest inline-flex items-center justify-center gap-2 ${
                        hasActiveFilters
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40 hover:bg-cyan-600 hover:text-white cursor-pointer active:scale-95 shadow-[0_0_15px_rgba(34,211,238,0.15)]'
                          : 'bg-[#0B0F19]/60 text-gray-500 border-white/10 cursor-default opacity-60'
                      }`}
                    >
                      <AppleEmoji emoji="🔄" className="w-3.5 h-3.5" />
                      <span>Limpiar</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* RENDERIZADO DE PÁGINAS */}
            <div className="w-full overflow-hidden">
              {view === 'resumen' && <Resumen graficos={graficos} />}
              {view === 'calidad' && (
                <Calidad
                  data={datosCalidad}
                  evolucion={datosEvolucion}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                  excludedVars={calExcludedVars}
                  rulesVersion={calRulesVersion}
                  onExcludedVarsChange={handleCalExcludedChange}
                  onRulesUpdated={handleCalRulesUpdated}
                />
              )}
              {view === 'riesgo' && (
                <Riesgo
                  data={datosRiesgo}
                  evolucion={datosEvolucion}
                  datosCubo={datosCubo}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'pago' && (
                <Motivos
                  data={datosMotivos}
                  evolucion={datosEvolucion}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'emocional' && (
                <Emocional
                  data={datosEmocion}
                  evolucion={datosEvolucion}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'ppm' && <Ppm data={datosPpm} evolucion={datosEvolucionPpm} />}
              {view === 'textmining' && <TextMining data={datosTextMining} isFetching={cargando} />}
              {view === 'cubo' && <Cubo data={datosCubo} />}
              {view === 'correlacion' && <Correlacion data={datosCubo} />}
              {view === 'auditoria_ia' && (
                <AuditoriaIA
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                  onNavigateToPipeline={() => setView('pipeline')}
                />
              )}
              {view === 'pipeline' && <Pipeline />}
              {view === 'operacion' && <Operacion />}
              {view === 'bot_qa' && <QABot />}
            </div>
          </div>
        )}
      </main>

      {/* FOOTER INFERIOR IDENTICO A BRAIN TOK3M */}
      <footer className="fixed bottom-0 left-0 right-0 h-14 sm:h-16 bg-[#0a0f18]/95 backdrop-blur-md border-t border-gray-800 z-50 flex items-center justify-between px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-2.5 w-2.5 relative shrink-0">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${pipelineTelemetry.isRunning ? 'bg-[#00FF88]' : 'bg-cyan-400'}`}></span>
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${pipelineTelemetry.isRunning ? 'bg-[#00FF88]' : 'bg-cyan-500'}`}></span>
          </span>
          <span className="text-[10px] sm:text-xs font-bold text-gray-300 uppercase tracking-widest hidden sm:inline">
            TOK3M QA · AUDITORÍA DE COBRANZA CON WHISPER GPU & IA SEMÁNTICA
          </span>
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest sm:hidden">
            TOK3M QA ACTIVE
          </span>
        </div>

        <div className="flex items-center gap-3 text-[10px] font-mono text-gray-500">
          {pipelineTelemetry.isRunning ? (
            <button
              onClick={() => setView('pipeline')}
              className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold cursor-pointer hover:bg-emerald-500/20 transition-colors"
            >
              <span>{footerActiveProgress?.stageName || 'PROCESO'}: {footerActiveProgress?.pct || 0}%</span>
              <span className="text-gray-500">|</span>
              <span className="text-cyan-400">GLOBAL {pipelineTelemetry.progress}%</span>
            </button>
          ) : (
            <span className="hidden md:inline px-2.5 py-1 rounded-full bg-[#111827] border border-gray-800 text-cyan-400 font-bold">
              HYBRID v2.4 + LLM CORE · {Number(stats.total_llamadas || 0).toLocaleString()} AUDITS
            </span>
          )}
          <span className="text-gray-400 font-bold">TOK3M SUITE</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
