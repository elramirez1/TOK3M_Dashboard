import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import axios from 'axios';
import ExcelFilter from './components/ExcelFilter';
import AppleEmoji from './components/AppleEmoji';
import Login from './components/Login';
import logo from './assets/logo.jpg';
import { SERVER_URL } from './utils/apiUrl';
import { useTheme } from './context/ThemeContext';

const Resumen = lazy(() => import('./pages/Resumen'));
const Calidad = lazy(() => import('./pages/Calidad'));
const Riesgo = lazy(() => import('./pages/Riesgo'));
const Motivos = lazy(() => import('./pages/Motivos'));
const Emocional = lazy(() => import('./pages/Emocional'));
const Ppm = lazy(() => import('./pages/Ppm'));
const TextMining = lazy(() => import('./pages/TextMining'));
const Cubo = lazy(() => import('./pages/Cubo'));
const Pipeline = lazy(() => import('./pages/Pipeline'));
const Operacion = lazy(() => import('./pages/Operacion'));
const Correlacion = lazy(() => import('./pages/Correlacion'));
const AuditoriaIA = lazy(() => import('./pages/AuditoriaIA'));
const ImpactoPago = lazy(() => import('./pages/ImpactoPago'));
const QABot = lazy(() => import('./pages/QABot'));
const Ejecutivo360 = lazy(() => import('./pages/Ejecutivo360'));
const TorreControl = lazy(() => import('./pages/TorreControl'));
const Usuarios = lazy(() => import('./pages/Usuarios'));

const ModuleFallback = () => (
  <div className="space-y-6 animate-pulse py-6">
    <div className="h-24 rounded-2xl bg-[#141D2F] border border-[#283548]" />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-28 rounded-2xl bg-[#141D2F] border border-[#283548]" />
      ))}
    </div>
    <div className="h-80 rounded-2xl bg-[#141D2F] border border-[#283548]" />
  </div>
);

const api = axios.create({ baseURL: SERVER_URL });

class ModuleErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, errorMsg: error?.message || 'Error inesperado al renderizar el módulo.' };
  }
  componentDidCatch(error, info) {
    console.error('Error en módulo:', error, info);
  }
  componentDidUpdate(prevProps) {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false, errorMsg: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-[#141d2f]/90 border border-rose-500/35 rounded-3xl p-8 text-center space-y-4">
          <p className="text-sm font-black uppercase tracking-wider text-rose-300">
            No se pudo cargar este módulo en la vista actual
          </p>
          <p className="text-xs text-gray-400 font-mono max-w-xl mx-auto">{this.state.errorMsg}</p>
          <button
            type="button"
            onClick={() => { this.setState({ hasError: false, errorMsg: '' }); this.props.onGoHub?.(); }}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            Volver al HUB
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [userRole, setUserRole] = useState(() => (localStorage.getItem('role') || 'ADMIN').toUpperCase());
  const [allowedModules, setAllowedModules] = useState(() => {
    try {
      const raw = localStorage.getItem('modulos');
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [view, setView] = useState('menu');
  const [iaFiltroInicial, setIaFiltroInicial] = useState(null);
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
  const [datosCuboAgg, setDatosCuboAgg] = useState(null);
  const [cuboGroupBy, setCuboGroupBy] = useState('ejecutivo');
  const [cuboSubGroup, setCuboSubGroup] = useState('');
  const [cuboColGroup, setCuboColGroup] = useState('');
  const cuboDimsRef = useRef({ groupBy: 'ejecutivo', subGroup: '', colGroup: '' });
  const cuboAggCacheRef = useRef(new Map());
  const [corrNivel, setCorrNivel] = useState('ejecutivo');
  const corrNivelRef = useRef('ejecutivo');
  const [datosCorrAgg, setDatosCorrAgg] = useState(null);
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [empsSel, setEmpsSel] = useState([]);
  const [ejesSel, setEjesSel] = useState([]);
  const [contSel, setContSel] = useState([]);
  const [calExcludedVars, setCalExcludedVars] = useState([]);
  const [calRulesVersion, setCalRulesVersion] = useState(0);
  const calExcludedRef = useRef([]);
  const [ppmMinDur, setPpmMinDur] = useState(0);
  const ppmMinDurRef = useRef(0);
  const [tmExcludeScript, setTmExcludeScript] = useState(false);
  const tmExcludeScriptRef = useRef(false);
  const [tmMinDur, setTmMinDur] = useState(0);
  const tmMinDurRef = useRef(0);
  const listasLoadedRef = useRef(false);

  const username = (localStorage.getItem('user') || 'USER').toUpperCase();
  const { isLight, toggleTheme } = useTheme();

  const syncSessionProfile = useCallback(async () => {
    const activeToken = localStorage.getItem('token');
    if (!activeToken) return;
    try {
      const res = await api.get('/usuarios/me', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
          'x-tokem-user': localStorage.getItem('user') || '',
        },
      });
      if (res.data) {
        const nextRole = String(res.data.role || 'USER').toUpperCase();
        const nextMods = Array.isArray(res.data.modulos) ? res.data.modulos : [];
        if (res.data.username) localStorage.setItem('user', res.data.username);
        localStorage.setItem('role', nextRole);
        localStorage.setItem('modulos', JSON.stringify(nextMods));
        setUserRole(nextRole);
        setAllowedModules(nextMods);
      }
    } catch (e) {
      if (e.response?.status === 401) {
        localStorage.clear();
        setToken(null);
      }
    }
  }, []);

  useEffect(() => {
    if (token) syncSessionProfile();
  }, [token, syncSessionProfile]);

  const handleLogin = (data) => {
    localStorage.setItem('token', data.token);
    if (data.username || data.user) localStorage.setItem('user', data.username || data.user);
    if (data.role) {
      const r = String(data.role).toUpperCase();
      localStorage.setItem('role', r);
      setUserRole(r);
    }
    if (Array.isArray(data.modulos)) {
      localStorage.setItem('modulos', JSON.stringify(data.modulos));
      setAllowedModules(data.modulos);
    }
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

  const allModules = useMemo(() => [
    { id: 'pipeline', icon: '⚡', name: 'PIPELINE CORE', kpi: 'CORE', color: '#06b6d4', colorClass: 'text-cyan-400', desc: 'Descarga SFTP, cruce BBDD, transcripción Whisper Turbo GPU y scoring híbrido v2.4.' },
    { id: 'resumen', icon: '📊', name: 'RESUMEN EJECUTIVO', kpi: 'LIVE', color: '#3b82f6', colorClass: 'text-blue-400', desc: 'Panel macro integral: calendario anual, tendencia, calidad, COPA, riesgo y rankings.' },
    { id: 'calidad', icon: '🎯', name: 'PAUTA DE CALIDAD', kpi: 'CALI', color: '#8b5cf6', colorClass: 'text-purple-400', desc: 'Cumplimiento normativo, notas por protocolo, saludo, validación legal y embudo de corte.' },
    { id: 'pago', icon: '💰', name: 'MOTIVOS DE PAGO', kpi: 'PAGO', color: '#f59e0b', colorClass: 'text-amber-400', desc: 'Clasificación de objeciones, cesantía, insolvencia y excusas de deuda.' },
    { id: 'riesgo', icon: '🚨', name: 'MATRIZ DE RIESGO', kpi: 'RISK', color: '#ef4444', colorClass: 'text-red-400', desc: 'Alertas de reclamos Sernac, CMF, amenazas judiciales y trato agresivo.' },
    { id: 'emocional', icon: '🎭', name: 'ANÁLISIS EMOCIONAL', kpi: 'EMOC', color: '#ec4899', colorClass: 'text-pink-400', desc: 'Clima conversacional, posturas del cliente, saturación, colaboración y empatía.' },
    { id: 'ppm', icon: '⏱️', name: 'PPM Y RITMO', kpi: 'TIME', color: '#22d3ee', colorClass: 'text-cyan-400', desc: 'Velocidad de locución en PPM, bandas óptimas (130-165) e impacto en calidad/COPA.' },
    { id: 'textmining', icon: '🔍', name: 'TEXT MINING', kpi: 'TEXT', color: '#14b8a6', colorClass: 'text-teal-400', desc: 'Nube polarizada, red PMI, trigramas, Fightin\' Words CP vs CD, tendencias y KWIC forense.' },
    { id: 'torre_control', icon: '🛡️', name: 'TORRE DE CONTROL', kpi: 'CTRL', color: '#22d3ee', colorClass: 'text-cyan-400', desc: 'Vista total de todos los indicadores, triage de incidencias y salto directo a investigación.' },
    { id: 'correlacion', icon: '📐', name: 'CORRELACIÓN & DISPERSIÓN', kpi: 'R²', color: '#f472b6', colorClass: 'text-pink-400', desc: 'Pearson ponderado, R², regresión lineal, matriz v2.5 y cuadrantes de desempeño.' },
    { id: 'cubo', icon: '🧊', name: 'CUBO OLAP', kpi: '3D', color: '#6366f1', colorClass: 'text-indigo-400', desc: 'Explorador multidimensional en tiempo real con tabla dinámica 3D, agregación SQL ponderada y métricas v2.5.' },
    { id: 'ejecutivo360', icon: '👤', name: 'FICHA 360° EJECUTIVO', kpi: '360°', color: '#38bdf8', colorClass: 'text-sky-400', desc: 'Radiografía integral de un ejecutivo: Calidad, COPA, Riesgo, Emocional, PPM, Corte, IA y Coaching.' },
    { id: 'auditoria_ia', icon: '🧠', name: 'AUDITORÍA IA & COACHING', kpi: 'IA', color: '#a855f7', colorClass: 'text-purple-400', desc: 'Resumen semántico, detección de acuerdos, pauta objetiva y coaching LLM.' },
    { id: 'impacto_pago', icon: '💳', name: 'IMPACTO EN PAGO', kpi: 'CASH', color: '#10b981', colorClass: 'text-emerald-400', desc: 'Cruce por RUT pagador: lift de los 16 protocolos QA, COPA cumplida, emociones, PPM y conversión.' },
    { id: 'operacion', icon: '⚙️', name: 'OPERACIÓN & RATIOS', kpi: 'OPS', color: '#38bdf8', colorClass: 'text-sky-400', desc: 'Embudo de conversión: Gestiones CRM vs Grabaciones PBX vs Transcripciones Whisper vs QA.' },
    { id: 'bot_qa', icon: '🤖', name: 'QA BOT GUARDIAN', kpi: 'BOTS', color: '#10b981', colorClass: 'text-emerald-400', desc: 'Auditoría especializada de bots: falsos silencios, falsos compromisos, leyes Q y transcripciones.' },
    { id: 'usuarios', icon: '👥', name: 'GESTIÓN DE USUARIOS', kpi: 'USERS', color: '#38bdf8', colorClass: 'text-sky-400', desc: 'Control de accesos: creación de usuarios, roles, claves y asignación de módulos.' }
  ], []);

  const modulos = useMemo(() => {
    if (!Array.isArray(allowedModules)) {
      return userRole === 'ADMIN' ? allModules : allModules.filter((m) => m.id !== 'usuarios');
    }
    const allowedSet = new Set(allowedModules);
    if (userRole === 'ADMIN') allowedSet.add('usuarios');
    return allModules.filter((m) => allowedSet.has(m.id));
  }, [allModules, allowedModules, userRole]);

  useEffect(() => {
    if (view !== 'menu' && !modulos.some((m) => m.id === view)) {
      setView('menu');
    }
  }, [view, modulos]);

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

    api.get('/textmining/data?exclude_script=1&summary_only=1', config)
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : (res.data?.words || []);
        if (list.length > 0) {
          setPalabraKPI(list[0].word || list[0].palabra);
        } else {
          setPalabraKPI('N/A');
        }
      })
      .catch(() => setPalabraKPI('N/A'));
  };

  useEffect(() => {
    if (!token) return;
    let active = true;
    const config = { headers: { Authorization: `Bearer ${token}` } };
    const params = {
      inicio: fechaInicio,
      fin: fechaFin,
      empresas: empsSel.join(','),
      contactos: contSel.join(','),
    };

    api.get('/resumen/filtros', { params, ...config })
      .then((res) => {
        if (!active || !res.data) return;
        const nextEmps = Array.isArray(res.data.empresas) ? res.data.empresas : [];
        const nextEjes = Array.isArray(res.data.ejecutivos) ? res.data.ejecutivos : [];
        const nextCont = Array.isArray(res.data.contactos) ? res.data.contactos : [];
        setListas({
          empresas: nextEmps,
          ejecutivos: nextEjes,
          contactos: nextCont,
        });
        const validEjes = new Set(nextEjes);
        setEjesSel((prev) => {
          const filtered = prev.filter((e) => validEjes.has(e));
          return filtered.length === prev.length ? prev : filtered;
        });
        const validEmps = new Set(nextEmps);
        setEmpsSel((prev) => {
          const filtered = prev.filter((e) => validEmps.has(e));
          return filtered.length === prev.length ? prev : filtered;
        });
      })
      .catch((e) => console.error('Error refrescando listas de filtros:', e));

    return () => { active = false; };
  }, [token, fechaInicio, fechaFin, empsSel, contSel]);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setCargando(true);
    const config = { headers: { Authorization: `Bearer ${token}` } };
    const params = { inicio: fechaInicio, fin: fechaFin, empresas: empsSel.join(','), ejecutivos: ejesSel.join(','), contactos: contSel.join(',') };

    try {
      const needGraficos = view === 'resumen';
      const requests = [api.get('/stats', { params, ...config })];
      if (needGraficos) requests.push(api.get('/resumen/graficos', { params, ...config }));

      const [resS, resR] = await Promise.all(requests);
      setStats(resS.data);
      if (resR?.data) {
        setGraficos(resR.data);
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
        const ppmParams = ppmMinDurRef.current > 0 ? { ...params, min_dur: ppmMinDurRef.current } : params;
        const resP = await api.get('/ppm/data', { params: ppmParams, ...config });
        setDatosPpm(resP.data); setDatosEvolucionPpm(resP.data.evolucion || []);
      } else if (view === 'textmining') {
        const tmParams = {
          ...params,
          ...(tmExcludeScriptRef.current ? { exclude_script: 1 } : {}),
          ...(tmMinDurRef.current > 0 ? { min_dur: tmMinDurRef.current } : {})
        };
        const resTM = await api.get('/textmining/data', { params: tmParams, ...config });
        setDatosTextMining(resTM.data);
      } else if (view === 'cubo') {
        const g = cuboDimsRef.current.groupBy;
        const sg = cuboDimsRef.current.subGroup || '';
        const cg = cuboDimsRef.current.colGroup || '';
        const cacheKey = `${params.inicio}|${params.fin}|${params.empresas}|${params.ejecutivos}|${params.contactos}|${g}|${sg}|${cg}`;
        const cached = cuboAggCacheRef.current.get(cacheKey);
        if (cached) {
          setDatosCuboAgg(cached);
        } else {
          const cuboParams = {
            ...params,
            group_by: g,
            ...(sg ? { sub_group: sg } : {}),
            ...(cg ? { col_group: cg } : {})
          };
          const resAgg = await api.get('/cubo/aggregate', { params: cuboParams, ...config });
          if (cuboAggCacheRef.current.size >= 40) {
            const firstKey = cuboAggCacheRef.current.keys().next().value;
            cuboAggCacheRef.current.delete(firstKey);
          }
          cuboAggCacheRef.current.set(cacheKey, resAgg.data);
          setDatosCuboAgg(resAgg.data);
        }
      } else if (view === 'correlacion') {
        const nivel = corrNivelRef.current;
        if (nivel === 'registro') {
          const resCB = await api.get('/cubo/data', { params, ...config });
          setDatosCubo(resCB.data);
        } else {
          const grp = nivel === 'fecha' ? 'fecha_id' : nivel;
          const resCA = await api.get('/cubo/aggregate', { params: { ...params, group_by: grp }, ...config });
          setDatosCorrAgg(resCA.data);
        }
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

  const handlePpmMinDurChange = useCallback(async (nextMinDur) => {
    const cleanDur = Number(nextMinDur || 0) >= 30 ? 30 : 0;
    ppmMinDurRef.current = cleanDur;
    setPpmMinDur(cleanDur);
    if (!token || view !== 'ppm') return;
    setCargando(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      const params = {
        inicio: fechaInicio,
        fin: fechaFin,
        empresas: empsSel.join(','),
        ejecutivos: ejesSel.join(','),
        contactos: contSel.join(','),
        ...(cleanDur > 0 ? { min_dur: cleanDur } : {})
      };
      const resP = await api.get('/ppm/data', { params, ...config });
      setDatosPpm(resP.data);
      setDatosEvolucionPpm(resP.data.evolucion || []);
    } catch (err) {
      console.error('Error refrescando PPM por duración:', err);
    } finally {
      setCargando(false);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const handleCuboDimensionsChange = useCallback(async (nextGroup, nextSub = '', nextCol = '') => {
    const cleanSub = nextSub && nextSub !== nextGroup ? nextSub : '';
    const cleanCol = nextCol && nextCol !== nextGroup && nextCol !== cleanSub ? nextCol : '';
    cuboDimsRef.current = { groupBy: nextGroup, subGroup: cleanSub, colGroup: cleanCol };
    setCuboGroupBy(nextGroup);
    setCuboSubGroup(cleanSub);
    setCuboColGroup(cleanCol);
    if (!token || view !== 'cubo') return;

    const baseKey = `${fechaInicio}|${fechaFin}|${empsSel.join(',')}|${ejesSel.join(',')}|${contSel.join(',')}`;
    const cacheKey = `${baseKey}|${nextGroup}|${cleanSub}|${cleanCol}`;
    const cached = cuboAggCacheRef.current.get(cacheKey);
    if (cached) {
      setDatosCuboAgg({ ...cached, query_ms: 0, client_cached: true });
      return;
    }

    // Reutilización instantánea al transponer 1 fila ↔ 1 columna (0 ms, 0 egress)
    if (!cleanSub && cleanCol) {
      const transposedKey = `${baseKey}|${cleanCol}||${nextGroup}`;
      const transposedSource = cuboAggCacheRef.current.get(transposedKey);
      if (transposedSource && Array.isArray(transposedSource.rows)) {
        const transposedPayload = {
          ...transposedSource,
          group_by: nextGroup,
          sub_group: null,
          col_group: cleanCol,
          query_ms: 0,
          client_cached: true,
          rows: transposedSource.rows.map((r) => ({
            ...r,
            dim_primary: r.dim_col,
            dim_col: r.dim_primary
          }))
        };
        cuboAggCacheRef.current.set(cacheKey, transposedPayload);
        setDatosCuboAgg(transposedPayload);
        return;
      }
    }

    setCargando(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      const params = {
        inicio: fechaInicio,
        fin: fechaFin,
        empresas: empsSel.join(','),
        ejecutivos: ejesSel.join(','),
        contactos: contSel.join(','),
        group_by: nextGroup,
        ...(cleanSub ? { sub_group: cleanSub } : {}),
        ...(cleanCol ? { col_group: cleanCol } : {})
      };
      const resAgg = await api.get('/cubo/aggregate', { params, ...config });
      if (cuboAggCacheRef.current.size >= 40) {
        const firstKey = cuboAggCacheRef.current.keys().next().value;
        cuboAggCacheRef.current.delete(firstKey);
      }
      cuboAggCacheRef.current.set(cacheKey, resAgg.data);
      setDatosCuboAgg(resAgg.data);
    } catch (err) {
      console.error('Error actualizando dimensiones Cubo OLAP:', err);
    } finally {
      setCargando(false);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const handleCorrNivelChange = useCallback(async (nextNivel) => {
    corrNivelRef.current = nextNivel;
    setCorrNivel(nextNivel);
    if (!token || view !== 'correlacion') return;
    setCargando(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      const params = {
        inicio: fechaInicio,
        fin: fechaFin,
        empresas: empsSel.join(','),
        ejecutivos: ejesSel.join(','),
        contactos: contSel.join(','),
      };
      if (nextNivel === 'registro') {
        const resCB = await api.get('/cubo/data', { params, ...config });
        setDatosCubo(resCB.data);
      } else {
        const grp = nextNivel === 'fecha' ? 'fecha_id' : nextNivel;
        const resCA = await api.get('/cubo/aggregate', { params: { ...params, group_by: grp }, ...config });
        setDatosCorrAgg(resCA.data);
      }
    } catch (err) {
      console.error('Error actualizando nivel Correlación:', err);
    } finally {
      setCargando(false);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const refreshTextMining = useCallback(async (nextExclude = tmExcludeScriptRef.current, nextMinDur = tmMinDurRef.current) => {
    if (!token || view !== 'textmining') return;
    setCargando(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      const params = {
        inicio: fechaInicio,
        fin: fechaFin,
        empresas: empsSel.join(','),
        ejecutivos: ejesSel.join(','),
        contactos: contSel.join(','),
        ...(nextExclude ? { exclude_script: 1 } : {}),
        ...(nextMinDur > 0 ? { min_dur: nextMinDur } : {})
      };
      const resTM = await api.get('/textmining/data', { params, ...config });
      setDatosTextMining(resTM.data);
    } catch (err) {
      console.error('Error refrescando Text Mining:', err);
    } finally {
      setCargando(false);
    }
  }, [token, view, fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  const handleTmExcludeScriptChange = useCallback((nextExclude) => {
    const cleanFlag = Boolean(nextExclude);
    tmExcludeScriptRef.current = cleanFlag;
    setTmExcludeScript(cleanFlag);
    refreshTextMining(cleanFlag, tmMinDurRef.current);
  }, [refreshTextMining]);

  const handleTmMinDurChange = useCallback((nextMinDur) => {
    const cleanDur = Number(nextMinDur || 0) >= 30 ? 30 : 0;
    tmMinDurRef.current = cleanDur;
    setTmMinDur(cleanDur);
    refreshTextMining(tmExcludeScriptRef.current, cleanDur);
  }, [refreshTextMining]);

  useEffect(() => {
    fetchData();
    if (view === 'menu' || view === 'resumen') fetchMenuData();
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

      {/* HEADER PRINCIPAL ESTILO AGENTE TOK3M WEB (SIN STATUS 10/10) */}
      <header className="w-[88%] max-w-[960px] mx-auto flex flex-col lg:flex-row justify-between items-center border-b border-gray-800 h-auto lg:h-24 py-6 lg:py-0 relative z-50 gap-4 lg:gap-0">

        {/* LOGO: Pegado al extremo izquierdo */}
        <div className="relative flex items-center justify-center lg:justify-start w-full lg:w-[170px] h-[80px] lg:h-full shrink-0">
          <img
            src={isLight ? '/Logo_QA_LIGHT.png' : '/Logo_QA.png'}
            alt="TOK3M QA Logo"
            className="lg:absolute lg:top-1/2 lg:left-0 lg:-translate-y-[60%] h-[100px] lg:h-[145px] w-auto object-contain z-[60] transform transition-all duration-300 cursor-pointer"
            onClick={() => setView('menu')}
            onError={(e) => {
              e.currentTarget.src = '/Logo_agente.png';
              e.currentTarget.onerror = () => { e.currentTarget.src = logo; };
            }}
          />
        </div>

        {/* NAVEGACIÓN: Centrada con emojis tamaño Agente TOK3M Web */}
        <nav className="flex-1 flex flex-wrap justify-center lg:flex-nowrap items-center gap-1 lg:px-3 w-full">
          {modulos.map((m) => {
            const isActive = view === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setView(m.id)}
                aria-label={m.name}
                className={`relative flex flex-col items-center justify-center p-2 lg:p-1 rounded-xl transition-all duration-300 group/nav cursor-pointer ${
                  isActive
                    ? 'bg-white/10 ring-1 ring-white/20'
                    : 'hover:bg-white/5 opacity-40 grayscale hover:opacity-100 hover:grayscale-0'
                }`}
              >
                {/* TOOLTIP AL PASAR EL MOUSE */}
                <div
                  className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 border border-gray-700 px-2 py-1 rounded text-[8px] font-bold uppercase tracking-tight text-white opacity-0 group-hover/nav:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-[80] hidden lg:block"
                  style={{ borderColor: `${m.color}66` }}
                >
                  {m.name}
                </div>

                <AppleEmoji emoji={m.icon} className="w-7 h-7 lg:w-6 lg:h-6" />
                <span
                  className={`text-[7px] lg:text-[8px] font-bold tracking-tight hidden lg:block mt-1 transition-colors duration-300 truncate max-w-[40px] text-center ${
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

        {/* BOTONES DERECHA: HUB / TEMA / OUT + USUARIO */}
        <div className="relative flex flex-col items-center w-full lg:w-auto shrink-0 lg:pl-4 lg:border-l border-gray-800">
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-center gap-1.5 bg-[#111827]/50 p-1.5 rounded-2xl border border-gray-800/40 w-full sm:w-auto">
            <button
              onClick={() => setView('menu')}
              className="bg-blue-900/10 text-blue-500 px-3.5 py-2 rounded-xl text-xs font-bold border border-blue-500/20 uppercase tracking-tight hover:bg-blue-600 hover:text-white transition-all flex-1 lg:flex-none cursor-pointer"
            >
              HUB
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={isLight ? 'Cambiar a Modo Noche' : 'Cambiar a Modo Día'}
              aria-label={isLight ? 'Cambiar a Modo Noche' : 'Cambiar a Modo Día'}
              className="px-2.5 py-2 rounded-xl text-sm border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 transition-all cursor-pointer shrink-0 flex items-center justify-center"
            >
              {isLight ? '🌙' : '☀️'}
            </button>
            <button
              onClick={() => { localStorage.clear(); window.location.reload(); }}
              className="bg-red-900/20 text-red-500 px-3.5 py-2 rounded-xl text-xs font-bold border border-red-500/20 uppercase tracking-tight hover:bg-red-600 hover:text-white transition-all flex-1 lg:flex-none cursor-pointer"
            >
              OUT
            </button>
          </div>

          <div className="mt-4 lg:mt-2 w-full flex items-center justify-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${pipelineTelemetry.isRunning ? 'bg-[#00FF88] animate-ping' : 'bg-emerald-500'}`} />
            <p className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest truncate max-w-[190px] text-center">
              USER: <span className="text-white">{username}</span> <span className="text-cyan-400">({userRole})</span>
            </p>
          </div>
        </div>
      </header>

      {/* CUERPO PRINCIPAL */}
      <main className="flex-1 w-full flex flex-col pt-4 md:pt-6 px-2 relative z-10">
        {view === 'menu' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 lg:gap-4 justify-items-center items-center px-2 lg:px-0 w-[85%] max-w-[920px] mx-auto my-auto animate-fade-in">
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
                  className="hub-module-card relative bg-[#141d2f] backdrop-blur-md border border-white/10 rounded-2xl lg:rounded-3xl hover:border-blue-500/50 cursor-pointer group transition-all duration-500 flex flex-col justify-center items-center w-full aspect-square shadow-[0_15px_35px_rgba(0,0,0,0.4)] overflow-hidden p-4 sm:p-6 hover:shadow-[0_20px_45px_rgba(24,224,250,0.15)] hover:-translate-y-1"
                >
                  {/* OVERLAY DESCRIPCIÓN */}
                  <div className="hub-card-overlay absolute inset-0 z-30 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center rounded-2xl lg:rounded-3xl p-3 lg:p-3.5 gap-2">
                    <p className="text-[10px] lg:text-[11px] font-bold text-center leading-snug text-blue-200 font-montserrat overflow-hidden">
                      {m.desc}
                    </p>
                    <span
                      className="text-[9px] font-black px-2 py-0.5 rounded-full border uppercase tracking-wider shrink-0"
                      style={{
                        backgroundColor: `${m.color}18`,
                        borderColor: `${m.color}44`,
                        color: m.color
                      }}
                    >
                      {getVal()}
                    </span>
                  </div>

                  {/* CONTENEDOR DE EMOJI Y TEXTO */}
                  <div className="w-full flex-1 flex flex-col items-center justify-center relative min-h-0 px-1">
                    <div className="leading-none group-hover:scale-110 transition-transform duration-500 drop-shadow-[0_0_15px_rgba(255,255,255,0.1)] flex items-center justify-center">
                      <AppleEmoji emoji={m.icon} className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16" />
                    </div>
                    <span className="block w-full text-center whitespace-normal break-words leading-snug uppercase tracking-wider mt-2 sm:mt-3 font-bold font-montserrat text-white text-[10px] sm:text-[11px] lg:text-[12px]">
                      {m.name}
                    </span>
                  </div>
                </div>
              );
            })}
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
              <ModuleErrorBoundary viewKey={view} onGoHub={() => setView('menu')}>
              <Suspense fallback={<ModuleFallback />}>
              {view === 'resumen' && (
                <Resumen
                  graficos={graficos}
                  heatmapData={heatmapData}
                  isFetching={cargando}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  onSelectDate={(ymd) => { setFechaInicio(ymd); setFechaFin(ymd); }}
                  onClearDateFilter={() => { setFechaInicio(''); setFechaFin(''); }}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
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
                  onOpenAuditoriaIA={(preset) => {
                    setIaFiltroInicial(preset || 'escaladas');
                    setView('auditoria_ia');
                  }}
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
              {view === 'ppm' && (
                <Ppm
                  data={datosPpm}
                  evolucion={datosEvolucionPpm}
                  isFetching={cargando}
                  minDur={ppmMinDur}
                  onChangeMinDur={handlePpmMinDurChange}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'textmining' && (
                <TextMining
                  data={datosTextMining}
                  isFetching={cargando}
                  excludeScript={tmExcludeScript}
                  minDur={tmMinDur}
                  onToggleExcludeScript={handleTmExcludeScriptChange}
                  onToggleMinDur={handleTmMinDurChange}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'cubo' && (
                <Cubo
                  data={datosCuboAgg}
                  isFetching={cargando}
                  groupBy={cuboGroupBy}
                  subGroup={cuboSubGroup}
                  colGroup={cuboColGroup}
                  onChangeDimensions={handleCuboDimensionsChange}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'correlacion' && (
                <Correlacion
                  data={corrNivel === 'registro' ? datosCubo : datosCorrAgg}
                  isFetching={cargando}
                  nivelAgregacion={corrNivel}
                  onChangeNivelAgregacion={handleCorrNivelChange}
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'auditoria_ia' && (
                <AuditoriaIA
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                  initialFiltroRapido={iaFiltroInicial}
                  onConsumeInitialFiltro={() => setIaFiltroInicial(null)}
                  onNavigateToPipeline={() => setView('pipeline')}
                />
              )}
              {view === 'impacto_pago' && (
                <ImpactoPago
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'pipeline' && <Pipeline />}
              {view === 'operacion' && (
                <Operacion
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'bot_qa' && (
                <QABot
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                />
              )}
              {view === 'torre_control' && (
                <TorreControl
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                  onInvestigate={({ targetView, empresa, ejecutivo }) => {
                    if (empresa) setEmpsSel([empresa]);
                    if (ejecutivo) setEjesSel([ejecutivo]);
                    if (targetView) setView(targetView);
                  }}
                />
              )}
              {view === 'ejecutivo360' && (
                <Ejecutivo360
                  fechaInicio={fechaInicio}
                  fechaFin={fechaFin}
                  empsSel={empsSel}
                  ejesSel={ejesSel}
                  contSel={contSel}
                />
              )}
              {view === 'usuarios' && userRole === 'ADMIN' && (
                <Usuarios
                  allModules={allModules}
                  onPermissionsUpdated={syncSessionProfile}
                />
              )}
              </Suspense>
              </ModuleErrorBoundary>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER INFERIOR IDENTICO A BRAIN TOK3M */}
      <footer className="fixed bottom-0 left-0 right-0 h-16 bg-[#0a0f18]/95 backdrop-blur-md border-t border-gray-800 z-50 flex items-center justify-between px-4 sm:px-8">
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
