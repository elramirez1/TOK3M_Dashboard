import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import ExcelFilter from './components/ExcelFilter';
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
import Login from './components/Login';
import logo from './assets/logo.jpg';

// Detectamos la URL del servidor dinámicamente
const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';
  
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
  const [selectedYear, setSelectedYear] = useState(2025);
  const [selectedTheme, setSelectedTheme] = useState('emerald');
  const years = [2026, 2025, 2024];

  const currentTheme = THEMES[selectedTheme] || THEMES.emerald;

  const { days, dayLabels, emptyOffset, monthPositions } = useMemo(() => {
    const arr = [];
    const startDate = new Date(selectedYear, 0, 1);
    const endDate = new Date(selectedYear, 11, 31);
    // Orden estricto de Lunes a Domingo de arriba hacia abajo
    const labels = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'];

    let current = new Date(startDate);
    while (current <= endDate) {
      arr.push(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
    // Desplazamiento inicial para alinear: Lunes = índice 0 (Dom=0 -> 6, Lun=1 -> 0, etc.)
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
    <div className="relative bg-[#0d1527]/40 backdrop-blur-md border border-white/10 p-5 sm:p-7 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.35)] overflow-hidden">
      {/* HEADER DE ACTIVIDAD ANUAL */}
      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div 
            className="w-10 h-10 rounded-2xl flex items-center justify-center text-lg border transition-all"
            style={{ 
              backgroundColor: `${currentTheme.accent}15`, 
              borderColor: `${currentTheme.accent}40`,
              boxShadow: `0 0 15px ${currentTheme.accent}25` 
            }}
          >
            📅
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]" style={{ fontWeight: 900 }}>
              MAPA DE ACTIVIDAD ANUAL <span className="text-emerald-400 font-black ml-1.5 px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm tracking-normal">[{selectedYear}]</span>
            </h3>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
              DENSIDAD HISTÓRICA DE GESTIONES Y AUDITORÍAS — {selectedYear}
            </span>
          </div>
        </div>

        {/* SELECTOR DE PALETA Y LEYENDA */}
        <div className="flex flex-wrap items-center gap-3">
          {/* BOTONES DE COLOR / PALETA */}
          <div className="flex items-center gap-1.5 bg-[#070A11]/60 px-2.5 py-1.5 rounded-xl border border-white/10">
            <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest mr-1">TEMA</span>
            {Object.values(THEMES).map(t => (
              <button
                key={t.id}
                onClick={() => setSelectedTheme(t.id)}
                title={t.name}
                className={`w-4 h-4 rounded-full transition-all duration-300 ${
                  selectedTheme === t.id ? 'scale-125 ring-2 ring-white shadow-lg' : 'opacity-40 hover:opacity-100 hover:scale-110'
                }`}
                style={{ backgroundColor: t.accent }}
              />
            ))}
          </div>

          {/* LEYENDA DINÁMICA */}
          <div className="flex gap-2 items-center bg-[#070A11]/60 px-3.5 py-1.5 rounded-xl border border-white/10">
            <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Menos</span>
            {currentTheme.legend.map((cls, i) => (
              <div key={i} className={`w-3.5 h-3.5 rounded-sm ${cls}`} />
            ))}
            <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Más</span>
          </div>
        </div>
      </div>

      {/* ÁREA DEL CALENDARIO CON SCROLL HORIZONTAL FLUIDO */}
      <div className="relative z-10 overflow-x-auto custom-scrollbar">
        <div className="min-w-[880px] flex gap-6 items-start pb-2">
          <div className="flex-1 flex flex-col">
            {/* CABECERA DE MESES (ALINEADOS POR COLUMNA) */}
            <div className="relative h-5 ml-9 mb-2 text-[10px] font-black text-gray-400 uppercase tracking-wider select-none">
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
              {/* DÍAS DE LA SEMANA (LUNES A DOMINGO, ARRIBA A ABAJO) */}
              <div className="grid grid-rows-7 h-[140px] text-[9px] font-black text-gray-400 uppercase py-0.5 select-none w-6 shrink-0">
                {dayLabels.map(label => (
                  <span key={label} className="flex items-center leading-none">{label}</span>
                ))}
              </div>

              {/* MATRIZ DE DÍAS (53 COLUMNAS X 7 FILAS) */}
              <div className="grid grid-flow-col grid-rows-7 gap-1.5 flex-1 h-[140px]">
                {Array.from({ length: emptyOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="w-full h-full bg-transparent" />
                ))}
                
                {days.map(date => {
                  const count = data[date] || 0;
                  const d = new Date(date + 'T12:00:00');
                  const infoText = `${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}: ${count} llamadas`;
                  return (
                    <div 
                      key={date}
                      title={infoText}
                      className={`w-full h-full rounded-sm transition-all duration-200 hover:scale-[1.8] hover:z-50 hover:brightness-125 cursor-pointer ${getIntensity(date)}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* SELECTOR DE AÑO */}
          <div className="flex flex-col gap-2 border-l border-white/10 pl-5">
            <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest text-center">AÑO</span>
            {years.map(y => (
              <button
                key={y}
                onClick={() => setSelectedYear(y)}
                className={`text-xs font-black px-4 py-2 rounded-xl transition-all ${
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
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [palabraKPI, setPalabraKPI] = useState("Cargando..."); 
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

  const modulos = [
    { id: 'pipeline', icon: '⚡', name: 'PIPELINE CORE', kpi: 'CORE', color: '#10b981', colorClass: 'text-emerald-400', desc: 'Descarga SFTP, cruce BBDD, transcripción Whisper Turbo GPU y scoring analítico.' },
    { id: 'operacion', icon: '⚙️', name: 'OPERACIÓN & RATIOS', kpi: 'OPS', color: '#38bdf8', colorClass: 'text-sky-400', desc: 'Embudo de conversión: Gestiones CRM vs Grabaciones PBX vs Transcripciones Whisper vs QA.' },
    { id: 'resumen', icon: '📊', name: 'RESUMEN EJECUTIVO', kpi: 'LIVE', color: '#3b82f6', colorClass: 'text-blue-500', desc: 'Panel macro de tendencias, efectividad global, contacto y comparativas.' },
    { id: 'calidad', icon: '🎯', name: 'PAUTA DE CALIDAD', kpi: 'CALI', color: '#8b5cf6', colorClass: 'text-purple-500', desc: 'Cumplimiento normativo, notas por protocolo, saludo y validación legal.' },
    { id: 'auditoria_ia', icon: '🧠', name: 'AUDITORÍA IA & COACHING', kpi: 'IA', color: '#a855f7', colorClass: 'text-purple-400', desc: 'Resumen semántico, detección de acuerdos, pauta objetiva y coaching LLM.' },
    { id: 'riesgo', icon: '🚨', name: 'MATRIZ DE RIESGO', kpi: 'RISK', color: '#ef4444', colorClass: 'text-red-500', desc: 'Alertas de reclamos Sernac, CMF, amenazas judiciales y trato agresivo.' },
    { id: 'emocional', icon: '🎭', name: 'ANÁLISIS EMOCIONAL', kpi: 'EMOC', color: '#ec4899', colorClass: 'text-pink-500', desc: 'Detección de estados anímicos, frustración, enojo y cordialidad.' },
    { id: 'pago', icon: '💰', name: 'MOTIVOS DE PAGO', kpi: 'PAGO', color: '#f59e0b', colorClass: 'text-amber-500', desc: 'Clasificación de objeciones, cesantía, insolvencia y excusas de deuda.' },
    { id: 'ppm', icon: '⏱️', name: 'PPM Y RITMO', kpi: 'TIME', color: '#06b6d4', colorClass: 'text-cyan-500', desc: 'Velocidad de locución en palabras por minuto y tiempos de silencio.' },
    { id: 'textmining', icon: '🔍', name: 'TEXT MINING', kpi: 'MINING', color: '#14b8a6', colorClass: 'text-teal-400', desc: 'Frecuencias semánticas, términos recurrentes y léxico de cobranza.' },
    { id: 'cubo', icon: '🧊', name: 'CUBO MULTIDIMENSIONAL', kpi: 'OLAP', color: '#6366f1', colorClass: 'text-indigo-400', desc: 'Explorador multidimensional flexible por cartera, tramo y ejecutivo.' },
    { id: 'correlacion', icon: '📐', name: 'CORRELACIÓN & DISPERSIÓN', kpi: 'R²', color: '#ec4899', colorClass: 'text-pink-400', desc: 'Matriz de Pearson, dispersión interactiva, regresión lineal y cuadrantes de desempeño.' }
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
        if (res.data) {
          setPipelineTelemetry(res.data);
        }
      } catch (e) {
        // fallback silencioso
      }
    };
    checkPipelineStatus();
    const interval = setInterval(checkPipelineStatus, 2500);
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
      .catch(e => console.error("Error Heatmap:", e));

    api.get('/textmining/data', config)
      .then(res => {
        if (res.data && res.data.length > 0) {
          setPalabraKPI(res.data[0].word || res.data[0].palabra);
        } else {
          setPalabraKPI("N/A");
        }
      })
      .catch(e => {
        console.error("Error Word KPI:", e);
        setPalabraKPI("Error");
      });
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
      
      if (listas.empresas.length === 0) {
        setListas({
          empresas: [...new Set(resR.data.por_empresa?.map(x => x.EMPRESA))].sort(),
          ejecutivos: [...new Set(resR.data.por_ejecutivo?.map(x => x.NOMBRE_EJECUTIVO))].sort(),
          contactos: [...new Set(resR.data.por_contacto?.map(x => x.CODIGO_CONTACTO || x.codigo_contacto))].filter(Boolean).sort()
        });
      }

      if (view === 'calidad') {
        const [resC, resE] = await Promise.all([api.get('/calidad/cumplimiento', { params, ...config }), api.get('/calidad/evolucion', { params, ...config })]);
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
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel, listas.empresas.length]);

  useEffect(() => { 
    fetchData(); 
    if(view === 'menu') fetchMenuData(); 
  }, [fetchData, view]);

  if (!token) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white p-4 md:p-8 pb-16 md:pb-[84px] font-['Montserrat'] overflow-x-hidden flex flex-col relative">

      {/* HEADER PRINCIPAL */}
      <header className="max-w-7xl mx-auto w-full flex flex-col lg:flex-row justify-between items-center border-b border-gray-800 pb-6 mb-6 md:mb-10 relative z-50 gap-4 lg:gap-0">
        
        {/* LOGO */}
        <div className="flex items-center shrink-0 cursor-pointer" onClick={() => { setView('menu'); setMenuAbierto(false); }}>
          <img 
            src="/LogoTok3m.png" 
            onError={(e) => { e.target.src = logo; }}
            alt="TOK3M Logo" 
            className="h-10 md:h-12 w-auto object-contain transition-opacity hover:opacity-90"
          />
        </div>

        {/* DOCK NAVEGACIÓN MODERNO CON TOOLTIPS Y MINI KPIS */}
        <nav className="flex-1 flex flex-wrap justify-center items-center gap-1.5 lg:px-4 w-full">
          {modulos.map(m => {
            const isActive = view === m.id;
            return (
              <button
                key={m.id}
                onClick={() => { setView(m.id); setMenuAbierto(false); }}
                className={`relative flex flex-col items-center justify-center p-2 lg:px-3 lg:py-1.5 rounded-xl transition-all duration-300 group/nav ${
                  isActive ? 'bg-white/10 ring-1 ring-white/20' : 'hover:bg-white/5 opacity-40 grayscale hover:opacity-100 hover:grayscale-0'
                }`}
              >
                {/* TOOLTIP FLOTANTE */}
                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-700 px-2 py-1 rounded text-[8px] font-bold uppercase tracking-tight opacity-0 group-hover/nav:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-[60] hidden lg:block">
                  {m.name}
                </div>

                <span className="text-2xl lg:text-xl leading-none">{m.icon}</span>
                <span
                  className={`text-[7px] lg:text-[8px] font-bold tracking-tight hidden lg:block mt-1 transition-colors duration-300 ${
                    isActive ? '' : '!text-gray-500'
                  }`}
                  style={isActive ? { color: m.color } : {}}
                >
                  {m.kpi}
                </span>
              </button>
            );
          })}
        </nav>

        {/* ACCIONES Y STATUS DERECHA */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#111827]/80 p-1.5 rounded-2xl border border-gray-800/60">
            <button 
              onClick={() => { setView('menu'); setMenuAbierto(false); }} 
              className="bg-blue-900/10 text-blue-400 px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-500/20 uppercase tracking-tight hover:bg-blue-600 hover:text-white transition-all"
            >
              HUB
            </button>
            
            {/* STATUS BADGE EN VIVO */}
            <div className="flex flex-col items-center justify-center px-2 min-w-[75px] border-x border-gray-800/50 shrink-0">
              <div className="relative w-4 h-4 flex items-center justify-center -mt-0.5">
                <div className={`absolute w-full h-full rounded-full opacity-30 animate-ping ${pipelineTelemetry.isRunning ? 'bg-emerald-400' : 'bg-blue-400'}`}></div>
                <div className={`relative w-2 h-2 rounded-full shadow-[0_0_8px_rgba(0,255,136,0.8)] ${pipelineTelemetry.isRunning ? 'bg-[#00FF88]' : 'bg-[#3B82F6]'} animate-pulse`}></div>
              </div>
              <span className="text-[10px] font-bold text-white leading-none tracking-tight">
                {pipelineTelemetry.isRunning ? `${pipelineTelemetry.progress}%` : 'ONLINE'}
              </span>
              <span className="text-[6px] font-bold text-gray-500 uppercase tracking-widest mt-1">
                {pipelineTelemetry.isRunning ? '⚡ PROCESO' : '👾 GPU QA'}
              </span>
            </div>

            <button 
              onClick={() => { localStorage.clear(); window.location.reload(); }} 
              className="bg-red-900/20 text-red-400 px-3 py-1.5 rounded-xl text-xs font-bold border border-red-500/20 uppercase tracking-tight hover:bg-red-600 hover:text-white transition-all"
            >
              OUT
            </button>
          </div>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="max-w-7xl mx-auto w-full flex-1 relative z-10">
        {view === 'menu' ? (
          <div className="space-y-8 animate-in fade-in duration-300">
            {/* HEATMAP TRANSLÚCIDO ESTILO TOK3M */}
            <Heatmap data={heatmapData} />

            {/* GRID DE MÓDULOS ASPECT-SQUARE ESTILO SIGNATURE TOK3M */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 lg:gap-5 justify-items-center items-center w-full max-w-6xl mx-auto">
              {modulos.map(m => {
                const getVal = () => {
                  if (m.id === 'resumen') return Number(stats.total_llamadas || 0).toLocaleString();
                  if (m.id === 'calidad') return stats.promedio_calidad || '0%';
                  if (m.id === 'riesgo') return stats.porcentaje_riesgo || '0%';
                  if (m.id === 'emocional') return stats.promedio_emocion || '0%';
                  if (m.id === 'pago') return stats.porcentaje_motivo || '0%';
                  if (m.id === 'ppm') return Number(stats.promedio_ppm || 0).toFixed(1);
                  if (m.id === 'textmining') return palabraKPI.toUpperCase();
                  if (m.id === 'pipeline') return pipelineTelemetry.isRunning ? `${pipelineTelemetry.progress}%` : 'CORE';
                  if (m.id === 'operacion') return 'EMBUDO';
                  if (m.id === 'correlacion') return 'PEARSON';
                  return 'DATA';
                };

                return (
                  <div 
                    key={m.id} 
                    onClick={() => setView(m.id)} 
                    className="relative bg-[#141d2f] backdrop-blur-md border border-white/10 rounded-2xl lg:rounded-3xl hover:border-blue-500/50 cursor-pointer group transition-all duration-500 flex flex-col justify-center items-center w-full aspect-square shadow-[0_15px_35px_rgba(0,0,0,0.4)] overflow-hidden p-4 sm:p-6"
                  >
                    {/* OVERLAY DESCRIPCIÓN EN HOVER */}
                    <div className="absolute inset-0 z-30 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 rounded-2xl lg:rounded-3xl text-center">
                      <span className="text-2xl mb-2">{m.icon}</span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white mb-1">{m.name}</span>
                      <p className="text-[10px] lg:text-[11px] font-bold text-blue-200/90 leading-relaxed font-['Montserrat']">
                        {m.desc}
                      </p>
                    </div>

                    {/* CONTENIDO DE ÍCONO Y VALOR */}
                    <div className="w-full flex-1 flex flex-col items-center justify-center relative min-h-0">
                      <span className="leading-none group-hover:scale-110 transition-transform duration-500 drop-shadow-[0_0_15px_rgba(255,255,255,0.1)] text-5xl sm:text-6xl mb-2">
                        {m.icon}
                      </span>
                      <div className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: m.color }}>
                        {getVal()}
                      </div>
                      {/* ETIQUETA TEXTO INFERIOR */}
                      <span className="block w-full text-center truncate uppercase tracking-wider mt-2 font-bold font-['Montserrat'] text-gray-300 group-hover:text-white text-[10px] sm:text-[11px]" title={m.name}>
                        {m.name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* VISTAS DE MÓDULOS Y FILTROS */
          <div className="space-y-6">
            {view !== 'pipeline' && view !== 'operacion' && (
              <div className="relative z-40 flex flex-col md:flex-row items-center gap-4 bg-[#111827]/90 backdrop-blur-md p-5 md:p-6 rounded-2xl lg:rounded-3xl border border-gray-800 shadow-2xl">
                
                {/* 1. SELECTORES DE FECHA */}
                <div className="flex w-full md:w-auto gap-3">
                  <div className="relative flex-1">
                    <label className="absolute -top-2 left-3 bg-[#111827] px-1 text-[8px] font-black text-blue-400 uppercase tracking-widest z-10">
                      Desde
                    </label>
                    <input 
                      type="date" 
                      value={fechaInicio} 
                      onChange={e => setFechaInicio(e.target.value)} 
                      className="w-full bg-[#0B0F19] h-11 px-3 border border-gray-700/80 rounded-xl text-[11px] font-bold text-white [color-scheme:dark]" 
                    />
                  </div>
                  <div className="relative flex-1">
                    <label className="absolute -top-2 left-3 bg-[#111827] px-1 text-[8px] font-black text-blue-400 uppercase tracking-widest z-10">
                      Hasta
                    </label>
                    <input 
                      type="date" 
                      value={fechaFin} 
                      onChange={e => setFechaFin(e.target.value)} 
                      className="w-full bg-[#0B0F19] h-11 px-3 border border-gray-700/80 rounded-xl text-[11px] font-bold text-white [color-scheme:dark]" 
                    />
                  </div>
                </div>

                {/* 2. FILTROS AVANZADOS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-row w-full md:w-auto gap-3 items-center">
                  <div className="w-full md:w-44 relative">
                    <ExcelFilter 
                      label="Empresas" 
                      options={listas.empresas} 
                      selected={empsSel} 
                      onChange={setEmpsSel} 
                      align="left"
                    />
                  </div>
                  <div className="w-full md:w-44 relative">
                    <ExcelFilter 
                      label="Ejecutivos" 
                      options={listas.ejecutivos} 
                      selected={ejesSel} 
                      onChange={setEjesSel} 
                      align="left"
                    />
                  </div>
                  <div className="w-full md:w-44 relative">
                    <ExcelFilter 
                      label="Contactos" 
                      options={listas.contactos} 
                      selected={contSel} 
                      onChange={setContSel} 
                      align="right"
                    />
                  </div>
                  
                  {/* 3. BOTÓN RESET */}
                  <button 
                    onClick={resetFiltros} 
                    className="w-full md:w-auto bg-blue-900/20 text-blue-400 h-11 px-6 rounded-xl text-[10px] font-black border border-blue-500/30 hover:bg-blue-600 hover:text-white active:scale-95 transition-all uppercase tracking-widest cursor-pointer"
                  >
                    🔄 RESET
                  </button>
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
               {view === 'pago' && <Motivos data={datosMotivos} evolucion={datosEvolucion} />}
               {view === 'emocional' && <Emocional data={datosEmocion} evolucion={datosEvolucion} />}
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
            </div>
          </div>
        )}
      </main>

      {/* FOOTER ULTRA-SLIM ESTILO STATUS BAR TOK3M */}
      <footer className="fixed bottom-0 left-0 w-full px-4 sm:px-8 h-10 sm:h-11 flex items-center justify-between border-t border-gray-800/80 bg-[#0B0F19]/95 backdrop-blur-md z-50">
        
        {/* IZQUIERDA: RESUMEN DISCRETO */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black text-white">{Number(stats.total_llamadas || 0).toLocaleString()}</span>
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest hidden sm:inline">Auditorías</span>
        </div>

        {/* CENTRO: TELEMETRÍA EN LÍNEA ULTRA COMPACTA (SIN ENGORDAR EL FOOTER) */}
        <div className="flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity" onClick={() => setView('pipeline')}>
          {pipelineTelemetry.isRunning ? (
            <div className="flex items-center gap-2 sm:gap-3 text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping shrink-0" />
              
              {/* PROCESO ACTIVO */}
              <span className="text-[10px] sm:text-[11px] font-black uppercase text-gray-200 tracking-tight">
                {footerActiveProgress?.stageName || 'PROCESO'}:{' '}
                <span className="text-[#00FF88] font-black">{footerActiveProgress?.pct || 0}%</span>
              </span>

              {/* BARRA SLIM DEL PROCESO */}
              <div className="w-14 sm:w-24 bg-gray-800 h-1.5 rounded-full overflow-hidden shrink-0 shadow-inner">
                <div 
                  className="bg-[#00FF88] h-full transition-all duration-300 shadow-[0_0_6px_rgba(0,255,136,0.8)]" 
                  style={{ width: `${footerActiveProgress?.pct || 0}%` }} 
                />
              </div>

              {/* SEPARADOR DISCRETO */}
              <span className="text-gray-700 text-[10px]">|</span>

              {/* CUMPLIMIENTO GENERAL */}
              <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-gray-400">
                GLOBAL <span className="text-cyan-400 font-bold">{pipelineTelemetry.progress}%</span>
              </span>
            </div>
          ) : pipelineTelemetry.currentStage === 'completado' ? (
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>PIPELINE FINALIZADO (100%)</span>
              <span className="text-gray-600 hidden sm:inline">·</span>
              <span className="text-gray-400 hidden sm:inline">{Number(pipelineTelemetry.stats?.transcripciones || 0).toLocaleString()} AUDITADAS</span>
            </div>
          ) : (
            <div className="text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>{new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </div>
          )}
        </div>

        {/* DERECHA: PROTOCOLO & SUITE */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest hidden sm:inline">V3.0</span>
          <span className="text-[9px] font-black text-emerald-400 bg-emerald-950/40 border border-emerald-500/20 px-2 py-0.5 rounded-md">
            TOK3M SUITE
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;