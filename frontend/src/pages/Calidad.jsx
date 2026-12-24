import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import AppleEmoji from '../components/AppleEmoji';
import EjecutivosComparativaChart, { useEjecutivosCompare } from '../components/EjecutivosComparativaChart';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import VariableDetalleModal from '../components/VariableDetalleModal';
import { exportCalidadPdf } from '../utils/calidadPdf';
import { formatFilterList } from '../utils/pdfTheme';
import { SERVER_URL } from '../utils/apiUrl';
import axios from 'axios';
import {
  BarChart,
  Bar,
  ComposedChart,
  Line,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  AreaChart,
  Area,
  ReferenceLine,
  ReferenceArea,
  LabelList
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

// 16 DIMENSIONES DE CALIDAD: CADA UNA CON SU COLOR, FASE Y REGLA DE CONTACTO (runner.py)
const PROTOCOL_META = {
  // FASE 1: APERTURA & VALIDACIÓN LEGAL (Azul / Celeste / Índigo)
  SALUDO: {
    name: 'Saludo Protocolar',
    fase: 'Fase 1: Apertura & Legal',
    faseNum: 1,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '👋',
    color: '#0ea5e9',
    desc: 'Saludo formal de bienvenida, identificación institucional y respeto inicial.'
  },
  PRESENTACION: {
    name: 'Presentación Ejecutivo',
    fase: 'Fase 1: Apertura & Legal',
    faseNum: 1,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '👤',
    color: '#06b6d4',
    desc: 'Mención clara de nombre y apellido del ejecutivo de cobranza.'
  },
  EMPEX: {
    name: 'Empresa / Mandante',
    fase: 'Fase 1: Apertura & Legal',
    faseNum: 1,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '🏢',
    color: '#3b82f6',
    desc: 'Mención clara del mandante o acreedor dueño de la deuda (BancoEstado, Itaú, Los Andes, etc.).'
  },
  ENCARGO: {
    name: 'Empresa Externa',
    fase: 'Fase 1: Apertura & Legal',
    faseNum: 1,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '🏛️',
    color: '#2563eb',
    desc: 'Identificación de InverCard u otra empresa externa actuando por encargo o mandato.'
  },
  GRABADO: {
    name: 'Aviso Ley Grabación',
    fase: 'Fase 1: Apertura & Legal',
    faseNum: 1,
    appliesTo: ['CD', 'CP'],
    appliesLabel: 'CD + CP',
    icon: '🎙️',
    color: '#6366f1',
    desc: 'Notificación legal obligatoria de llamada grabada/monitoreada en contacto directo.'
  },

  // FASE 2: CONTACTO, IDENTIFICACIÓN & TRATO (Verde / Esmeralda / Menta / Lima)
  TITULAR: {
    name: 'Validación Titular',
    fase: 'Fase 2: Contacto & Trato',
    faseNum: 2,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '🎯',
    color: '#10b981',
    desc: 'Confirmación inequívoca de estar hablando directamente o consultando por el titular.'
  },
  FAMILIAR: {
    name: 'Manejo Tercero / Familiar',
    fase: 'Fase 2: Contacto & Trato',
    faseNum: 2,
    appliesTo: ['CI'],
    appliesLabel: 'Solo CI',
    icon: '👥',
    color: '#14b8a6',
    desc: 'Protocolo de resguardo de información crediticia ante terceros o familiares.'
  },
  CORDIALIDAD: {
    name: 'Trato Respetuoso',
    fase: 'Fase 2: Contacto & Trato',
    faseNum: 2,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '✨',
    color: '#22c55e',
    desc: 'Tono modulado, empático, firme pero libre de hostilidad verbal.'
  },
  RECADO: {
    name: 'Dejar Recado Formal',
    fase: 'Fase 2: Contacto & Trato',
    faseNum: 2,
    appliesTo: ['CI'],
    appliesLabel: 'Solo CI',
    icon: '📝',
    color: '#84cc16',
    desc: 'Mensaje formal de contacto sin vulnerar secreto financiero ante terceros.'
  },

  // FASE 3: NEGOCIACIÓN & CAUSALIDAD (Ámbar / Naranja / Dorado / Carmín)
  INFORMACION: {
    name: 'Información Deuda',
    fase: 'Fase 3: Negociación & Causal',
    faseNum: 3,
    appliesTo: ['CD', 'CP'],
    appliesLabel: 'CD + CP',
    icon: '📊',
    color: '#f59e0b',
    desc: 'Explicación detallada de montos adeudados, días de mora e intereses vigentes.'
  },
  MOTIVO: {
    name: 'Indagación Motivo No Pago',
    fase: 'Fase 3: Negociación & Causal',
    faseNum: 3,
    appliesTo: ['CD', 'CP'],
    appliesLabel: 'CD + CP',
    icon: '🔎',
    color: '#f97316',
    desc: 'Pregunta activa sobre las circunstancias que originaron el retraso.'
  },
  OFERTA: {
    name: 'Propuesta / Alternativa',
    fase: 'Fase 3: Negociación & Causal',
    faseNum: 3,
    appliesTo: ['CD', 'CP'],
    appliesLabel: 'CD + CP',
    icon: '💡',
    color: '#eab308',
    desc: 'Planteamiento de alternativas de refinanciamiento, convenios o facilidades.'
  },
  CANALES: {
    name: 'Canales de Pago',
    fase: 'Fase 3: Negociación & Causal',
    faseNum: 3,
    appliesTo: ['CD', 'CP'],
    appliesLabel: 'CD + CP',
    icon: '💳',
    color: '#f43f5e',
    desc: 'Instrucción precisa sobre portales web, transferencias bancarias o sucursales.'
  },

  // FASE 4: CIERRE FORMAL & ACUERDOS (Violeta / Púrpura / Rosa / Fucsia)
  COPA: {
    name: 'Compromiso de Pago (COPA)',
    fase: 'Fase 4: Cierre & Acuerdos',
    faseNum: 4,
    appliesTo: ['CP'],
    appliesLabel: 'Solo CP',
    icon: '✍️',
    color: '#8b5cf6',
    desc: 'Fijación de monto específico acordado y fecha perentoria para el abono.'
  },
  DUDAS: {
    name: 'Aclaración de Dudas',
    fase: 'Fase 4: Cierre & Acuerdos',
    faseNum: 4,
    appliesTo: ['CP'],
    appliesLabel: 'Solo CP',
    icon: '❓',
    color: '#ec4899',
    desc: 'Consulta expresa al cliente sobre dudas antes de culminar la llamada.'
  },
  CIERRE: {
    name: 'Despedida Protocolar',
    fase: 'Fase 4: Cierre & Acuerdos',
    faseNum: 4,
    appliesTo: ['CI', 'CD', 'CP'],
    appliesLabel: 'Todos',
    icon: '🏁',
    color: '#d946ef',
    desc: 'Cierre formal, recordatorio del contacto o compromiso y despedida cortés.'
  }
};

const PROTOCOL_ORDER = Object.keys(PROTOCOL_META);

const isVarApplicable = (varKey, contSel = []) => {
  const allowed = PROTOCOL_META[varKey]?.appliesTo || ['CI', 'CD', 'CP'];
  if (!contSel || contSel.length === 0) return true;
  return allowed.some(c => contSel.includes(c));
};

const RANKING_FASES = [
  { id: '1', label: 'Fase 1: Apertura & Legal', short: 'F1 Legal', color: '#0ea5e9', textCls: 'text-sky-400', vars: ['SALUDO', 'PRESENTACION', 'EMPEX', 'ENCARGO', 'GRABADO'] },
  { id: '2', label: 'Fase 2: Contacto & Trato', short: 'F2 Trato', color: '#10b981', textCls: 'text-emerald-400', vars: ['TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO'] },
  { id: '3', label: 'Fase 3: Negociación', short: 'F3 Negoc.', color: '#f59e0b', textCls: 'text-amber-400', vars: ['INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES'] },
  { id: '4', label: 'Fase 4: Cierre & Acuerdos', short: 'F4 Cierre', color: '#a855f7', textCls: 'text-purple-400', vars: ['COPA', 'DUDAS', 'CIERRE'] }
];

const SHORT_VAR_LABEL = {
  SALUDO: 'Saludo',
  PRESENTACION: 'Present.',
  EMPEX: 'Mandante',
  GRABADO: 'Grabado',
  TITULAR: 'Titular',
  FAMILIAR: 'Tercero',
  CORDIALIDAD: 'Trato',
  RECADO: 'Recado',
  ENCARGO: 'Emp. Ext.',
  INFORMACION: 'Info Deuda',
  MOTIVO: 'Motivo',
  OFERTA: 'Oferta',
  CANALES: 'Canales',
  COPA: 'COPA',
  DUDAS: 'Dudas',
  CIERRE: 'Cierre'
};

const ALL_VAR_KEYS = RANKING_FASES.flatMap(f => f.vars);

const calcExecPhase = (exec, vars, contSel = []) => {
  if (!exec || !vars.length) return null;
  const validVals = vars
    .filter(k => isVarApplicable(k, contSel) && exec[k] !== null && exec[k] !== undefined)
    .map(k => Number(exec[k]));
  if (!validVals.length) return null;
  const sum = validVals.reduce((acc, v) => acc + v, 0);
  return Number((sum / validVals.length).toFixed(1));
};

const PhaseRadialGauge = ({ label, sublabel, value, color, active, onClick }) => {
  const isDisabled = value === null || value === undefined;
  const pct = isDisabled ? 0 : Math.max(0, Math.min(100, Number(value || 0)));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const status = isDisabled
    ? { text: 'N/A', cls: 'text-gray-400 bg-gray-800/80 border-white/10' }
    : pct >= 70
    ? { text: 'Óptimo', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' }
    : pct >= 50
    ? { text: 'Atención', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' }
    : { text: 'Crítico', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/35' };

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={isDisabled ? undefined : onClick}
      className={`w-full text-left flex items-center gap-3.5 p-3 rounded-2xl border transition-all duration-200 ${
        isDisabled
          ? 'bg-[#070b13]/80 border-white/5 opacity-40 grayscale cursor-not-allowed'
          : active
          ? 'bg-white/10 border-cyan-400/70 shadow-[0_0_20px_rgba(34,211,238,0.22)] ring-1 ring-cyan-400/30 cursor-pointer'
          : 'bg-[#0B0F19]/75 border-white/10 hover:border-white/25 hover:bg-[#0B0F19] cursor-pointer'
      }`}
    >
      <div className="relative w-[72px] h-[72px] shrink-0 flex items-center justify-center">
        <svg className="w-[72px] h-[72px] -rotate-90" viewBox="0 0 64 64">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="6"
          />
          {!isDisabled && (
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              style={{ transition: 'stroke-dashoffset 0.35s ease-out', filter: `drop-shadow(0 0 6px ${color}66)` }}
            />
          )}
        </svg>
        <span className={`absolute font-black font-mono tracking-tight ${isDisabled ? 'text-xs text-gray-500' : 'text-base text-white'}`}>
          {isDisabled ? 'N/A' : `${pct.toFixed(0)}%`}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <span className="text-[11px] font-black text-white uppercase tracking-tight leading-snug">
            {label}
          </span>
          <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border shrink-0 ${status.cls}`}>
            {status.text}
          </span>
        </div>
        <p className="text-[10px] text-gray-400 leading-snug">
          {isDisabled ? 'No aplica al tipo de contacto seleccionado' : active ? 'Filtro activo · clic para ver todas las fases' : sublabel}
        </p>
      </div>
    </button>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const meta = PROTOCOL_META[label] || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3.5 rounded-xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center justify-center "><AppleEmoji emoji={meta.icon || '📌'} className="w-4 h-4" /></span>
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

const EvolucionTooltip = ({ active, payload, mode = 'tendencia' }) => {
  if (active && payload && payload.length) {
    const row = payload[0].payload || {};
    const val = Number(row.FINAL ?? payload[0].value ?? 0);
    const ma7 = row.MA7 !== null && row.MA7 !== undefined ? Number(row.MA7) : null;
    const gest = Number(row.total_gestiones || 0);
    const raw = String(row.fecha || '');
    const fechaFmt = raw.length === 8 ? `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}` : raw;
    const status = val >= 70
      ? { label: 'Óptimo', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40', color: '#10b981' }
      : val >= 50
      ? { label: 'Atención', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40', color: '#f59e0b' }
      : { label: 'Crítico', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/40', color: '#f43f5e' };

    const fasesRows = [
      { k: 'FASE_1', label: 'F1 Apertura', color: '#38bdf8' },
      { k: 'FASE_2', label: 'F2 Trato/Valid.', color: '#a855f7' },
      { k: 'FASE_3', label: 'F3 Gestión/Deuda', color: '#f59e0b' },
      { k: 'FASE_4', label: 'F4 Cierre', color: '#10b981' },
    ].filter(f => row[f.k] !== null && row[f.k] !== undefined);

    return (
      <div className="bg-[#0B0F19]/95 border border-white/15 p-3.5 rounded-2xl shadow-2xl backdrop-blur-xl min-w-[210px]">
        <div className="flex items-center justify-between gap-3 mb-1.5 border-b border-white/10 pb-1.5">
          <span className="text-[10px] font-bold text-gray-300 uppercase font-mono">{fechaFmt}</span>
          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${status.cls}`}>
            {status.label}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <div className="text-[9px] uppercase font-bold text-gray-400">Nota Final</div>
            <div className="text-xl font-black font-mono leading-tight" style={{ color: status.color }}>
              {val.toFixed(1)}%
            </div>
          </div>
          {ma7 !== null && (
            <div className="text-right">
              <div className="text-[9px] uppercase font-bold text-cyan-400">Tendencia 7d</div>
              <div className="text-sm font-black font-mono text-cyan-300">{ma7.toFixed(1)}%</div>
            </div>
          )}
        </div>
        {gest > 0 && (
          <div className="mt-1.5 text-[10px] text-gray-400 flex justify-between">
            <span>Gestiones del día</span>
            <span className="font-mono font-bold text-white">{gest.toLocaleString('es-CL')}</span>
          </div>
        )}
        {fasesRows.length > 0 && (
          <div className={`mt-2 pt-2 border-t border-white/10 grid grid-cols-2 gap-x-3 gap-y-1 ${mode === 'fases' ? '' : 'opacity-85'}`}>
            {fasesRows.map(f => (
              <div key={f.k} className="flex items-center justify-between gap-1.5 text-[10px]">
                <span className="font-bold truncate" style={{ color: f.color }}>{f.label.split(' ')[0]}</span>
                <span className="font-mono font-black text-gray-200">{Number(row[f.k]).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        )}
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

const EXEC_COMPARE_COLORS = [
  '#22d3ee', // cyan
  '#a855f7', // purple
  '#10b981', // emerald
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#3b82f6', // blue
  '#ec4899', // pink
  '#eab308'  // yellow
];

const splitNameTwoLines = (nombre) => {
  const words = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return [words.join(' ') || '—'];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
};

const TwoLineAxisTick = ({ x, y, payload }) => {
  const lines = splitNameTwoLines(payload?.value || '');
  return (
    <g transform={`translate(${x},${y})`}>
      {lines.map((line, i) => (
        <text
          key={i}
          x={0}
          y={0}
          dy={11 + i * 11}
          textAnchor="end"
          transform="rotate(-22)"
          fill="#cbd5e1"
          fontSize={9.5}
          fontWeight={700}
        >
          {line}
        </text>
      ))}
    </g>
  );
};

const RankingCompareTooltip = ({ active, payload, comparedExecs = [] }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  const execEntries = payload
    .filter(p => p.dataKey && p.dataKey.startsWith('__E_') && p.value !== null && p.value !== undefined)
    .map(p => {
      const idx = Number(p.dataKey.replace('__E_', '').replace('__', ''));
      const fullName = comparedExecs[idx]?.nombre_ejecutivo || p.name;
      return { ...p, fullName };
    })
    .sort((a, b) => Number(b.value) - Number(a.value));
  const avgEntry = payload.find(p => p.dataKey === '__TEAM_AVG__' && p.value !== null && p.value !== undefined);

  return (
    <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-2xl shadow-2xl backdrop-blur-md min-w-[250px] z-50">
      <div className="border-b border-white/10 pb-1.5 mb-2">
        <p className="text-[9px] font-black uppercase tracking-widest text-cyan-400">
          {row.phaseShort || 'Variable'}
        </p>
        <p className="text-xs font-black text-white leading-tight">{row.fullLabel || row.label}</p>
      </div>
      <div className="space-y-1.5">
        {execEntries.map((item) => (
          <div key={item.dataKey} className="flex items-start justify-between gap-3 text-[11px]">
            <span className="flex items-start gap-1.5 text-gray-200 font-bold max-w-[225px]">
              <span className="w-2.5 h-2.5 rounded-full shrink-0 mt-1" style={{ backgroundColor: item.color }} />
              <span className="whitespace-normal break-words leading-snug">{item.fullName}</span>
            </span>
            <span className="font-mono font-black text-white shrink-0 pt-0.5">{Number(item.value).toFixed(1)}%</span>
          </div>
        ))}
        {avgEntry && (
          <div className="pt-1.5 mt-1 border-t border-white/10 flex items-center justify-between gap-3 text-[11px]">
            <span className="text-gray-400 font-bold">Prom. Evaluación</span>
            <span className="font-mono font-black text-slate-200">{Number(avgEntry.value).toFixed(1)}%</span>
          </div>
        )}
      </div>
    </div>
  );
};

const Calidad = ({
  data,
  evolucion = [],
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = [],
  excludedVars = [],
  rulesVersion = 0,
  onExcludedVarsChange,
  onRulesUpdated,
  onOpenAuditoriaIA = null,
}) => {
  const [tab, setTab] = useState('protocolo'); // 'protocolo' | 'ranking' | 'carteras' | 'evolucion'
  const [faseFiltro, setFaseFiltro] = useState('todas');
  const [rankingData, setRankingData] = useState([]);
  const [carterasData, setCarterasData] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [searchEjecutivo, setSearchEjecutivo] = useState('');
  const [filtroDesempeno, setFiltroDesempeno] = useState('todos'); // 'todos' | 'top' | 'medio' | 'urgente'
  const [rankingViewMode, setRankingViewMode] = useState('variables'); // 'variables' | 'fases'
  const [rankingFase, setRankingFase] = useState('todas'); // 'todas' | '1' | '2' | '3' | '4'
  const [rankingSort, setRankingSort] = useState({ key: 'FINAL', dir: 'desc' });
  const [comparePreset, setComparePreset] = useState('auto'); // 'auto' | 'top' | 'bottom' | 'custom'
  const [compareExecNames, setCompareExecNames] = useState([]);
  const [compareChartType, setCompareChartType] = useState('bars'); // 'bars' | 'radar'
  const [showTeamAvgLine, setShowTeamAvgLine] = useState(true);
  const [selectedExecutive, setSelectedExecutive] = useState(null);
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [evidenciaModal, setEvidenciaModal] = useState({ open: false, tipo: 'FINAL', title: '', subtitle: '', emps: null, ejes: null });
  const [varDetalleModal, setVarDetalleModal] = useState({ open: false, variable: '', title: '', subtitle: '', color: '#38bdf8' });
  const [evolHeroMode, setEvolHeroMode] = useState('tendencia'); // 'tendencia' | 'fases'
  const [showEvolVol, setShowEvolVol] = useState(true);
  const [aporteGroupBy, setAporteGroupBy] = useState('ejecutivo'); // 'ejecutivo' | 'empresa'
  const [aporteFase, setAporteFase] = useState('todas'); // 'todas' | '1' | '2' | '3' | '4'
  const [aporteData, setAporteData] = useState({ totales_fase: {}, rows: [] });
  const [loadingAporte, setLoadingAporte] = useState(false);

  // REGLAS DE PAUTA POR CARTERA Y SIMULADOR AD-HOC
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [rulesByCartera, setRulesByCartera] = useState({});
  const [rulesEmpresas, setRulesEmpresas] = useState([]);
  const [modalEmpresa, setModalEmpresa] = useState('');
  const [modalExcluded, setModalExcluded] = useState([]);
  const [savingRules, setSavingRules] = useState(false);
  const [rulesToast, setRulesToast] = useState('');
  const [resumenKpi, setResumenKpi] = useState(null);
  const [coberturaCapas, setCoberturaCapas] = useState(null);
  const [capasOpen, setCapasOpen] = useState(true);

  const formatDurCorta = (sec) => {
    if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '—';
    const s = Math.max(0, Math.round(Number(sec)));
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  };

  const formatDurTotal = (sec) => {
    if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '—';
    const s = Math.max(0, Number(sec));
    if (s < 3600) return `${Math.round(s / 60).toLocaleString('es-CL')} min`;
    return `${(s / 3600).toLocaleString('es-CL', { maximumFractionDigits: 1 })} hrs`;
  };

  const kpisRef = useRef(null);
  const matrizRef = useRef(null);
  const cardsRef = useRef(null);
  const evolucionRef = useRef(null);
  const rankingChartRef = useRef(null);
  const aporteRef = useRef(null);

  const loadRulesConfig = useCallback(async (preferEmpresa = '') => {
    try {
      const res = await api.get('/calidad/reglas');
      const rules = res.data?.rules || {};
      const empresas = res.data?.empresas || [];
      setRulesByCartera(rules);
      setRulesEmpresas(empresas);
      const target = preferEmpresa || (empsSel.length === 1 ? empsSel[0] : '') || empresas[0] || '';
      if (target) {
        setModalEmpresa(target);
        setModalExcluded(rules[target] || []);
      }
    } catch (err) {
      console.error('Error cargando reglas QA por cartera:', err);
    }
  }, [empsSel]);

  useEffect(() => {
    loadRulesConfig();
  }, [loadRulesConfig, rulesVersion]);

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
        if (excludedVars && excludedVars.length > 0) params.append('excluir', excludedVars.join(','));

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
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel, excludedVars, rulesVersion]);

  useEffect(() => {
    let isMounted = true;
    const fetchResumenKpi = async () => {
      try {
        const params = new URLSearchParams();
        if (fechaInicio) params.append('inicio', fechaInicio);
        if (fechaFin) params.append('fin', fechaFin);
        if (empsSel && empsSel.length > 0) params.append('empresas', empsSel.join(','));
        if (ejesSel && ejesSel.length > 0) params.append('ejecutivos', ejesSel.join(','));
        if (contSel && contSel.length > 0) params.append('contactos', contSel.join(','));
        const [res, capasRes] = await Promise.all([
          api.get(`/calidad/resumen-kpi?${params.toString()}`).catch(() => ({ data: null })),
          api.get(`/calidad/cobertura-capas?${params.toString()}`).catch(() => ({ data: null }))
        ]);
        if (isMounted) {
          if (res.data) setResumenKpi(res.data);
          setCoberturaCapas(capasRes.data || null);
        }
      } catch (err) {
        console.error('Error cargando resumen KPI de calidad:', err);
      }
    };
    fetchResumenKpi();
    return () => { isMounted = false; };
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel]);

  useEffect(() => {
    if (tab !== 'incumplimientos') return;
    let isMounted = true;
    const fetchAporte = async () => {
      setLoadingAporte(true);
      try {
        const params = new URLSearchParams();
        params.append('groupBy', aporteGroupBy);
        if (fechaInicio) params.append('inicio', fechaInicio);
        if (fechaFin) params.append('fin', fechaFin);
        if (empsSel && empsSel.length > 0) params.append('empresas', empsSel.join(','));
        if (ejesSel && ejesSel.length > 0) params.append('ejecutivos', ejesSel.join(','));
        if (contSel && contSel.length > 0) params.append('contactos', contSel.join(','));
        if (excludedVars && excludedVars.length > 0) params.append('excluir', excludedVars.join(','));

        const res = await api.get(`/calidad/aporte-incumplimiento?${params.toString()}`);
        if (isMounted) setAporteData(res.data || { totales_fase: {}, rows: [] });
      } catch (e) {
        console.error('Error cargando aporte de incumplimiento:', e);
        if (isMounted) setAporteData({ totales_fase: {}, rows: [] });
      } finally {
        if (isMounted) setLoadingAporte(false);
      }
    };
    fetchAporte();
    return () => { isMounted = false; };
  }, [tab, aporteGroupBy, fechaInicio, fechaFin, empsSel, ejesSel, contSel, excludedVars, rulesVersion]);

  const aporteRanking = useMemo(() => {
    const raw = aporteData?.rows || [];
    const sorted = [...raw]
      .map((r) => {
        const f = r.fases?.[aporteFase] || { app: 0, fail: 0, tasa: 0, aporte_pct: 0, worst_var: null };
        return {
          entidad: r.entidad,
          gestiones: r.gestiones,
          app: f.app || 0,
          fail: f.fail || 0,
          tasa: f.tasa || 0,
          aporte_pct: f.aporte_pct || 0,
          worst_var: f.worst_var || null,
          f1_aporte: r.fases?.[1]?.aporte_pct || 0,
          f2_aporte: r.fases?.[2]?.aporte_pct || 0,
          f3_aporte: r.fases?.[3]?.aporte_pct || 0,
          f4_aporte: r.fases?.[4]?.aporte_pct || 0,
        };
      })
      .sort((a, b) => (b.aporte_pct - a.aporte_pct) || (b.fail - a.fail));

    let acc = 0;
    return sorted.map((item, idx) => {
      acc = Math.min(100, Number((acc + item.aporte_pct).toFixed(2)));
      return { ...item, rank: idx + 1, pareto_acum: acc };
    });
  }, [aporteData, aporteFase]);

  const toggleManualVar = useCallback((varKey) => {
    if (!onExcludedVarsChange) return;
    const exists = excludedVars.includes(varKey);
    const next = exists
      ? excludedVars.filter(v => v !== varKey)
      : [...excludedVars, varKey];
    onExcludedVarsChange(next);
  }, [excludedVars, onExcludedVarsChange]);

  const handleSelectModalEmpresa = useCallback((emp) => {
    setModalEmpresa(emp);
    setModalExcluded(rulesByCartera[emp] || []);
  }, [rulesByCartera]);

  const handleSaveCarteraRule = useCallback(async () => {
    if (!modalEmpresa || savingRules) return;
    setSavingRules(true);
    try {
      const res = await api.put('/calidad/reglas', {
        empresa: modalEmpresa,
        excluded: modalExcluded
      });
      const updated = res.data?.rules || {};
      setRulesByCartera(updated);
      setRulesToast(`Regla guardada para ${modalEmpresa}`);
      setTimeout(() => setRulesToast(''), 3000);
      onRulesUpdated?.();
    } catch (err) {
      console.error('Error guardando regla por cartera:', err);
      alert('No se pudo guardar la regla en la base de datos.');
    } finally {
      setSavingRules(false);
    }
  }, [modalEmpresa, modalExcluded, savingRules, onRulesUpdated]);

  // EXTRACCIÓN Y CÁLCULOS MACRO (EN ORDEN LÓGICO DE LAS 4 FASES)
  const variablesProtocolo = useMemo(() => {
    if (!data || !Array.isArray(data)) return [];
    const byKey = new Map(
      data
        .filter(d => d.item !== 'FINAL' && PROTOCOL_META[d.item])
        .map(d => [d.item, d])
    );
    return PROTOCOL_ORDER.map(k => byKey.get(k)).filter(Boolean);
  }, [data]);

  const datoFinal = useMemo(() => {
    if (!data || !Array.isArray(data)) return null;
    return data.find(d => d.item === 'FINAL');
  }, [data]);

  const totalFinal = datoFinal ? Number(datoFinal.promedio) : 0;

  // CÁLCULO DE PROMEDIOS POR FASE (SOLO VARIABLES APLICABLES AL TIPO DE CONTACTO)
  const promediosPorFase = useMemo(() => {
    const fases = { 1: [], 2: [], 3: [], 4: [] };
    variablesProtocolo.forEach(v => {
      const meta = PROTOCOL_META[v.item];
      if (meta && fases[meta.faseNum] && isVarApplicable(v.item, contSel) && v.promedio !== null && v.promedio !== undefined) {
        fases[meta.faseNum].push(Number(v.promedio));
      }
    });

    const calcAvg = arr => arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null;

    return {
      fase1: calcAvg(fases[1]),
      fase2: calcAvg(fases[2]),
      fase3: calcAvg(fases[3]),
      fase4: calcAvg(fases[4])
    };
  }, [variablesProtocolo, contSel]);

  // VARIABLES FILTRADAS POR FASE O CRITICIDAD + VARIABLES ACTIVAS PARA GRÁFICO
  const criticosCount = useMemo(
    () => variablesProtocolo.filter(
      v => isVarApplicable(v.item, contSel) && v.promedio !== null && v.promedio !== undefined && Number(v.promedio) < 50
    ).length,
    [variablesProtocolo, contSel]
  );

  const aplicablesTotalCount = useMemo(
    () => variablesProtocolo.filter(v => isVarApplicable(v.item, contSel) && v.promedio !== null && v.promedio !== undefined).length,
    [variablesProtocolo, contSel]
  );

  const variablesFiltradas = useMemo(() => {
    if (faseFiltro === 'todas') return variablesProtocolo;
    if (faseFiltro === 'criticos') {
      return variablesProtocolo.filter(
        v => isVarApplicable(v.item, contSel) && v.promedio !== null && v.promedio !== undefined && Number(v.promedio) < 50
      );
    }
    const num = parseInt(faseFiltro);
    return variablesProtocolo.filter(v => PROTOCOL_META[v.item]?.faseNum === num);
  }, [variablesProtocolo, faseFiltro, contSel]);

  const variablesBarChart = useMemo(
    () => variablesFiltradas.filter(v => isVarApplicable(v.item, contSel) && v.promedio !== null && v.promedio !== undefined),
    [variablesFiltradas, contSel]
  );

  // SUBMUESTREO DE EVOLUCIÓN PARA SPARKLINES Y GRÁFICO GENERAL (EVITA LAG EN RENDER DE 700+ DÍAS)
  const evolucionSpark = useMemo(() => {
    if (!Array.isArray(evolucion) || evolucion.length <= 75) return evolucion || [];
    const step = Math.ceil(evolucion.length / 75);
    const sampled = evolucion.filter((_, i) => i % step === 0);
    const last = evolucion[evolucion.length - 1];
    if (sampled[sampled.length - 1] !== last) sampled.push(last);
    return sampled;
  }, [evolucion]);

  // SERIE, MEDIA MÓVIL, DESCOMPOSICIÓN POR FASES Y BANDAS DINÁMICAS PARA EVOLUCIÓN HISTÓRICA PROMEDIO FINAL
  const evolucionHero = useMemo(() => {
    const arr = Array.isArray(evolucion) ? evolucion : [];
    const fmtFechaCorta = (f) => {
      const s = String(f || '');
      return s.length === 8 ? `${s.slice(6, 8)}/${s.slice(4, 6)}` : s;
    };

    const faseKeys = { 1: [], 2: [], 3: [], 4: [] };
    Object.entries(PROTOCOL_META).forEach(([k, meta]) => {
      if (isVarApplicable(k, contSel) && !excludedVars.includes(k)) {
        faseKeys[meta.faseNum]?.push(k);
      }
    });

    const enriched = arr.map((d, idx) => {
      const winStart = Math.max(0, idx - 6);
      const winVals = arr.slice(winStart, idx + 1).map(x => Number(x.FINAL)).filter(v => !Number.isNaN(v));
      const ma7 = winVals.length ? Number((winVals.reduce((a, b) => a + b, 0) / winVals.length).toFixed(1)) : null;

      const calcFase = (num) => {
        const vs = (faseKeys[num] || [])
          .map(k => d[k])
          .filter(v => v !== null && v !== undefined && !Number.isNaN(Number(v)))
          .map(Number);
        return vs.length ? Number((vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(1)) : null;
      };

      return {
        ...d,
        MA7: ma7,
        FASE_1: calcFase(1),
        FASE_2: calcFase(2),
        FASE_3: calcFase(3),
        FASE_4: calcFase(4),
        total_gestiones: Number(d.total_gestiones || 0)
      };
    });

    const series = enriched.length <= 160
      ? enriched
      : (() => {
          const step = Math.ceil(enriched.length / 160);
          const s = enriched.filter((_, i) => i % step === 0);
          const last = enriched[enriched.length - 1];
          if (s[s.length - 1] !== last) s.push(last);
          return s;
        })();

    const vals = enriched.map(d => Number(d.FINAL)).filter(v => !Number.isNaN(v));
    if (!vals.length) {
      return {
        series: [], yMin: 0, yMax: 100, yMaxVol: 100, off70: 0.3, off50: 0.5,
        criticos: 0, atencion: 0, optimos: 0, minVal: 0, maxVal: 0,
        minFecha: '', maxFecha: '', totalGestiones: 0, deltaMitades: 0, ultimaNota: 0
      };
    }

    const phaseValuesInSeries = [];
    series.forEach(d => {
      ['FINAL', 'MA7', 'FASE_1', 'FASE_2', 'FASE_3', 'FASE_4'].forEach(k => {
        const v = Number(d[k]);
        if (d[k] !== null && d[k] !== undefined && !Number.isNaN(v)) phaseValuesInSeries.push(v);
      });
    });

    let minItem = enriched[0];
    let maxItem = enriched[0];
    enriched.forEach(d => {
      if (Number(d.FINAL) < Number(minItem.FINAL)) minItem = d;
      if (Number(d.FINAL) > Number(maxItem.FINAL)) maxItem = d;
    });

    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const yBaseMin = Math.min(minVal, ...(phaseValuesInSeries.length ? phaseValuesInSeries : [minVal]));
    const yBaseMax = Math.max(maxVal, ...(phaseValuesInSeries.length ? phaseValuesInSeries : [maxVal]));
    const yMin = Math.max(0, Math.floor((yBaseMin - 6) / 5) * 5);
    const yMax = Math.min(100, Math.max(85, Math.ceil((yBaseMax + 5) / 5) * 5));
    const span = Math.max(1, yMax - yMin);
    const clamp01 = v => Math.max(0, Math.min(1, v));

    const maxVol = Math.max(1, ...enriched.map(d => Number(d.total_gestiones || 0)));
    const totalGestiones = enriched.reduce((acc, d) => acc + Number(d.total_gestiones || 0), 0);

    const mid = Math.floor(vals.length / 2);
    const h1 = vals.slice(0, Math.max(1, mid));
    const h2 = vals.slice(Math.max(1, mid));
    const avg1 = h1.reduce((a, b) => a + b, 0) / h1.length;
    const avg2 = h2.reduce((a, b) => a + b, 0) / h2.length;
    const deltaMitades = vals.length >= 2 ? Number((avg2 - avg1).toFixed(1)) : 0;

    return {
      series,
      yMin,
      yMax,
      yMaxVol: Math.ceil(maxVol * 3.2),
      off70: clamp01((yMax - 70) / span),
      off50: clamp01((yMax - 50) / span),
      criticos: vals.filter(v => v < 50).length,
      atencion: vals.filter(v => v >= 50 && v < 70).length,
      optimos: vals.filter(v => v >= 70).length,
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1)),
      minFecha: fmtFechaCorta(minItem?.fecha),
      maxFecha: fmtFechaCorta(maxItem?.fecha),
      totalGestiones,
      deltaMitades,
      ultimaNota: Number(vals[vals.length - 1].toFixed(1))
    };
  }, [evolucion, contSel, excludedVars]);

  const rankingColumns = useMemo(() => {
    const hiddenSet = new Set([
      ...(excludedVars || []),
      ...((data || []).filter(d => d.excludedByRule).map(d => d.item))
    ]);

    if (rankingViewMode === 'fases') {
      const fases = (rankingFase === 'todas'
        ? RANKING_FASES
        : RANKING_FASES.filter(f => f.id === rankingFase)
      ).filter(f => f.vars.some(k => isVarApplicable(k, contSel) && !hiddenSet.has(k)));
      return fases.map(f => {
        const activeCount = f.vars.filter(k => isVarApplicable(k, contSel) && !hiddenSet.has(k)).length;
        return {
          key: `FASE_${f.id}`,
          label: f.short,
          fullLabel: f.label,
          color: f.color,
          textCls: f.textCls,
          phaseShort: `${activeCount} vars`,
          getVal: (exec) => calcExecPhase(exec, f.vars, contSel)
        };
      });
    }

    const activeFases = rankingFase === 'todas'
      ? RANKING_FASES
      : RANKING_FASES.filter(f => f.id === rankingFase);
    return activeFases.flatMap(f =>
      f.vars
        .filter(k => isVarApplicable(k, contSel) && !hiddenSet.has(k))
        .map(k => ({
          key: k,
          label: SHORT_VAR_LABEL[k] || k,
          fullLabel: PROTOCOL_META[k]?.name || k,
          color: PROTOCOL_META[k]?.color || f.color,
          textCls: f.textCls,
          phaseShort: f.short,
          getVal: (exec) => (exec[k] === null || exec[k] === undefined ? null : Number(Number(exec[k]).toFixed(1)))
        }))
    );
  }, [rankingViewMode, rankingFase, contSel, excludedVars, data]);

  const toggleRankingSort = useCallback((key) => {
    setRankingSort(prev =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }, []);

  const rankByExec = useMemo(() => {
    const sorted = [...rankingData].sort((a, b) => {
      const diff = Number(b.FINAL || 0) - Number(a.FINAL || 0);
      if (diff !== 0) return diff;
      return Number(b.total_gestiones || 0) - Number(a.total_gestiones || 0);
    });
    const map = new Map();
    sorted.forEach((r, i) => map.set(r.nombre_ejecutivo, i + 1));
    return map;
  }, [rankingData]);

  // RANKING FILTRADO Y ORDENADO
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

    const { key, dir } = rankingSort;
    const factor = dir === 'asc' ? 1 : -1;
    const phaseMatch = RANKING_FASES.find(f => `FASE_${f.id}` === key);
    result.sort((a, b) => {
      const rawA = phaseMatch ? calcExecPhase(a, phaseMatch.vars, contSel) : a[key];
      const rawB = phaseMatch ? calcExecPhase(b, phaseMatch.vars, contSel) : b[key];
      const va = rawA === null || rawA === undefined ? (dir === 'asc' ? 999 : -1) : Number(rawA);
      const vb = rawB === null || rawB === undefined ? (dir === 'asc' ? 999 : -1) : Number(rawB);
      return (va - vb) * factor;
    });
    return result;
  }, [rankingData, searchEjecutivo, filtroDesempeno, rankingSort, contSel]);

  const comparedExecs = useMemo(() => {
    if (!rankingFiltrado.length) return [];
    if (comparePreset === 'top') {
      return [...rankingFiltrado]
        .sort((a, b) => Number(b.FINAL || 0) - Number(a.FINAL || 0))
        .slice(0, 5);
    }
    if (comparePreset === 'bottom') {
      return [...rankingFiltrado]
        .sort((a, b) => Number(a.FINAL || 0) - Number(b.FINAL || 0))
        .slice(0, 5);
    }
    if (comparePreset === 'custom') {
      const picked = rankingFiltrado.filter(e => compareExecNames.includes(e.nombre_ejecutivo));
      if (picked.length > 0) return picked.slice(0, 8);
    }
    const maxAuto = rankingFiltrado.length <= 6 ? rankingFiltrado.length : 5;
    return rankingFiltrado.slice(0, maxAuto);
  }, [rankingFiltrado, comparePreset, compareExecNames]);

  const compareColorMap = useMemo(() => {
    const map = new Map();
    comparedExecs.forEach((exec, idx) => {
      map.set(exec.nombre_ejecutivo, EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length]);
    });
    return map;
  }, [comparedExecs]);

  const toggleCompareExec = useCallback((nombre) => {
    setCompareExecNames(prev => {
      const base = comparePreset === 'custom'
        ? prev
        : comparedExecs.map(e => e.nombre_ejecutivo);
      if (base.includes(nombre)) {
        return base.filter(n => n !== nombre);
      }
      const next = [...base, nombre];
      return next.length > 8 ? next.slice(next.length - 8) : next;
    });
    setComparePreset('custom');
  }, [comparePreset, comparedExecs]);

  const {
    comparePreset: carterasComparePreset,
    setComparePreset: setCarterasComparePreset,
    showTeamAvgLine: carterasShowTeamAvgLine,
    setShowTeamAvgLine: setCarterasShowTeamAvgLine,
    compareChartType: carterasCompareChartType,
    setCompareChartType: setCarterasCompareChartType,
    comparedExecs: comparedCarteras,
    compareColorMap: carterasCompareColorMap,
    toggleCompareExec: toggleCompareCartera
  } = useEjecutivosCompare({
    rankingFiltrado: carterasData,
    entityKey: 'empresa',
    getScore: useCallback((c) => Number(c?.FINAL || 0), [])
  });

  const rankingCompareChartData = useMemo(() => {
    if (!rankingColumns.length || !comparedExecs.length) return [];
    return rankingColumns.map(col => {
      const valsAll = rankingFiltrado
        .map(e => col.getVal(e))
        .filter(v => v !== null && v !== undefined);
      const teamAvg = valsAll.length
        ? Number((valsAll.reduce((s, v) => s + v, 0) / valsAll.length).toFixed(1))
        : null;
      const point = {
        key: col.key,
        label: col.label,
        fullLabel: col.fullLabel,
        phaseShort: col.phaseShort,
        color: col.color,
        __TEAM_AVG__: teamAvg
      };
      comparedExecs.forEach((exec, idx) => {
        const val = col.getVal(exec);
        point[`__E_${idx}__`] = val !== null && val !== undefined ? Number(val.toFixed(1)) : null;
      });
      return point;
    });
  }, [rankingColumns, comparedExecs, rankingFiltrado]);

  // EXPORTAR A CSV (INCLUYE LAS 16 VARIABLES Y LAS 4 FASES)
  const exportarCSV = useCallback(() => {
    if (!rankingData.length) return;
    const headers = [
      "Ranking", "Ejecutivo", "Gestiones", "Nota Final",
      "Fase 1 Apertura Legal", "Fase 2 Contacto Trato", "Fase 3 Negociacion", "Fase 4 Cierre Acuerdos",
      ...ALL_VAR_KEYS
    ];
    const rows = rankingData.map((e, idx) => {
      const f1 = calcExecPhase(e, RANKING_FASES[0].vars, contSel);
      const f2 = calcExecPhase(e, RANKING_FASES[1].vars, contSel);
      const f3 = calcExecPhase(e, RANKING_FASES[2].vars, contSel);
      const f4 = calcExecPhase(e, RANKING_FASES[3].vars, contSel);
      return [
        idx + 1,
        `"${e.nombre_ejecutivo}"`,
        e.total_gestiones,
        `${e.FINAL}%`,
        f1 === null ? 'N/A' : `${f1}%`,
        f2 === null ? 'N/A' : `${f2}%`,
        f3 === null ? 'N/A' : `${f3}%`,
        f4 === null ? 'N/A' : `${f4}%`,
        ...ALL_VAR_KEYS.map(k => (e[k] === null || e[k] === undefined ? 'N/A' : `${Number(e[k]).toFixed(1)}%`))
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
  }, [rankingData, contSel]);

  // COPIAR PAUTA DE COACHING DE EJECUTIVO (SOLO VARIABLES APLICABLES)
  const copiarCoaching = useCallback((exec) => {
    if (!exec) return;
    const scores = Object.keys(PROTOCOL_META)
      .filter(key => isVarApplicable(key, contSel) && exec[key] !== null && exec[key] !== undefined)
      .map(key => ({
        key,
        name: PROTOCOL_META[key].name,
        fase: PROTOCOL_META[key].fase,
        score: Number(exec[key])
      }))
      .sort((a, b) => a.score - b.score);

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
  }, [contSel]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const estadoTxt = totalFinal >= 75 ? 'Excelente' : totalFinal >= 55 ? 'En Norma' : 'Bajo Meta';
      const faseTxt = faseFiltro === 'todas' ? 'Todas (4 Fases)' : faseFiltro === 'criticos' ? 'Críticas (<50%)' : `Fase ${faseFiltro}`;
      const exclTxt = excludedVars.length > 0 ? ` · Excluidas: ${excludedVars.join(', ')}` : '';
      const muestraTxt = resumenKpi?.total_casos
        ? `${Number(resumenKpi.total_casos).toLocaleString('es-CL')} casos${resumenKpi.duracion_total_seg ? ` · ${formatDurTotal(resumenKpi.duracion_total_seg)}` : ''}`
        : `${rankingFiltrado.length} ejecutivos`;
      const empTxt = formatFilterList(empsSel, 'Todas las carteras', 3);
      const execBaseTxt = ejesSel?.length
        ? `${formatFilterList(ejesSel, 'Todos', 3)} (${muestraTxt})`
        : muestraTxt;
      const coachingFilters = [];
      if (searchEjecutivo.trim()) coachingFilters.push(`Búsqueda: "${searchEjecutivo.trim()}"`);
      if (filtroDesempeno !== 'todos') coachingFilters.push(`Nivel: ${filtroDesempeno.toUpperCase()}`);
      if (rankingFase !== 'todas') coachingFilters.push(`Fase Coaching: F${rankingFase}`);
      if (rankingViewMode === 'fases') coachingFilters.push('Vista: 4 Fases');
      const execFullTxt = coachingFilters.length
        ? `${execBaseTxt} · ${coachingFilters.join(' · ')}`
        : execBaseTxt;

      const periodoTxt = `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`;
      const contactoTxt = contSel?.length ? contSel.join(', ') : 'Todos (CI, CD, CP)';
      const scopeParts = [
        periodoTxt,
        empsSel?.length ? formatFilterList(empsSel, '', 2) : 'Todas carteras',
        contSel?.length ? contSel.join('/') : 'CI+CD+CP',
        ejesSel?.length ? formatFilterList(ejesSel, '', 1) : (searchEjecutivo.trim() ? `"${searchEjecutivo.trim()}"` : null),
      ].filter(Boolean);

      const meta = [
        ['Período Analizado', periodoTxt],
        ['Carteras / Empresas', empTxt],
        ['Tipo de Contacto', contactoTxt],
        ['Ejecutivos & Muestra', execFullTxt],
        ['Protocolo & Alcance', `${aplicablesTotalCount} variables activas · Vista: ${faseTxt}${exclTxt}`],
        ['Cumplimiento Global', `${totalFinal}% (${estadoTxt})`]
      ];

      await exportCalidadPdf({
        refs: { kpisRef, matrizRef, cardsRef, evolucionRef, rankingChartRef, aporteRef },
        meta,
        rankingRows: rankingFiltrado,
        rankingColumns,
        rankByExec,
        scopeText: scopeParts.join(' · '),
        includeAporte: prevTab === 'incumplimientos',
        onEnterProtocoloTab: async () => {
          if (prevTab !== 'protocolo') {
            setTab('protocolo');
            await new Promise((r) => setTimeout(r, 480));
          }
        },
        onEnterRankingTab: async () => {
          setTab('ranking');
          await new Promise((r) => setTimeout(r, 480));
        }
      });
    } catch (err) {
      console.error('Error generando informe PDF de Calidad:', err);
      alert('No se pudo generar el informe PDF. Revisa la consola para más detalle.');
    } finally {
      setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, totalFinal, faseFiltro, fechaInicio, fechaFin, empsSel, contSel, ejesSel, searchEjecutivo, filtroDesempeno, rankingFase, rankingViewMode, aplicablesTotalCount, rankingFiltrado, rankingColumns, rankByExec, excludedVars, resumenKpi]);

  if (!data || data.length === 0 || (data.length === 1 && data[0].promedio === 0)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 md:p-24 text-gray-500 border border-dashed border-white/15 rounded-3xl bg-[#0B0F19]/80 backdrop-blur-md">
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
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl backdrop-blur-xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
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
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex items-center gap-1 w-full sm:w-auto justify-between">
            <button
              onClick={() => setTab('protocolo')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'protocolo'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="📋" className="w-3.5 h-3.5" />
              <span>Protocolo & Fases</span>
            </button>
            <button
              onClick={() => setTab('ranking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'ranking'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🏆" className="w-3.5 h-3.5" />
              <span>Ranking Coaching</span>
            </button>
            <button
              onClick={() => setTab('carteras')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'carteras'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" />
              <span>Carteras</span>
            </button>
            <button
              onClick={() => setTab('incumplimientos')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'incumplimientos'
                  ? 'bg-gradient-to-r from-rose-600 to-orange-600 text-white shadow-lg shadow-rose-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
            >
              <AppleEmoji emoji="⚠️" className="w-3.5 h-3.5" />
              <span>Aporte Incumplimiento</span>
            </button>
          </div>

          <button
            onClick={() => {
              loadRulesConfig(empsSel.length === 1 ? empsSel[0] : modalEmpresa);
              setShowRulesModal(true);
            }}
            title="Activar/desactivar variables o definir reglas por cartera"
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${
              excludedVars.length > 0 || Object.keys(rulesByCartera).length > 0
                ? 'bg-amber-500/15 text-amber-200 border-amber-400/50 hover:border-amber-300 shadow-lg shadow-amber-500/10'
                : 'bg-[#0B0F19] text-gray-300 hover:text-white border-white/10 hover:border-amber-400/50'
            }`}
          >
            <AppleEmoji emoji="⚙️" className="w-3.5 h-3.5" />
            <span>Pauta &amp; Reglas</span>
            {(excludedVars.length > 0 || Object.keys(rulesByCartera).length > 0) && (
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono bg-amber-400/20 text-amber-200 border border-amber-400/40">
                {excludedVars.length > 0 ? `-${excludedVars.length}` : `${Object.keys(rulesByCartera).length}C`}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              const faseTipo = faseFiltro !== 'todas' ? `FASE_${faseFiltro}` : 'FINAL';
              const faseLabel = faseFiltro !== 'todas'
                ? (FASES_DEF.find(f => f.id === faseFiltro)?.label || `Fase ${faseFiltro}`)
                : 'Todas las Fases';
              setEvidenciaModal({
                open: true,
                tipo: faseTipo,
                title: `Incumplimientos de Calidad — ${faseLabel}`,
                subtitle: 'Llamadas reales donde no se cumplió al menos un protocolo obligatorio aplicable',
              });
            }}
            title="Ver llamadas reales que no cumplen la pauta de calidad"
            className="flex items-center gap-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 hover:text-white border border-rose-500/40 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
            <span>Ver Incumplimientos</span>
          </button>

          <button
            onClick={exportarCSV}
            title="Descargar reporte consolidado en CSV"
            className="hidden sm:flex items-center gap-2 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-emerald-500/50 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            title="Descargar informe ejecutivo en PDF (Tema Oscuro Brain)"
            className="flex items-center gap-2 bg-gradient-to-r from-cyan-500/15 to-blue-500/15 text-cyan-200 hover:text-white border border-cyan-400/40 hover:border-cyan-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait shadow-lg shadow-cyan-500/10"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* BARRA DE EXCLUSIONES / REGLAS ACTIVAS */}
      {(excludedVars.length > 0 || Object.keys(rulesByCartera).length > 0) && (
        <div className="bg-[#141d2f]/80 border border-amber-400/25 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <AppleEmoji emoji="🎛️" className="w-3.5 h-3.5" /> Recálculo Activo:
            </span>
            {excludedVars.map(v => (
              <button
                key={v}
                type="button"
                onClick={() => toggleManualVar(v)}
                title="Clic para volver a activar esta variable"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-rose-500/15 text-rose-200 border border-rose-500/35 hover:bg-rose-500/25 cursor-pointer transition-all"
              >
                <span>{SHORT_VAR_LABEL[v] || v}</span>
                <span className="text-rose-400">✕</span>
              </button>
            ))}
            {Object.keys(rulesByCartera).length > 0 && (
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-500/15 text-indigo-200 border border-indigo-400/30">
                Reglas guardadas en {Object.keys(rulesByCartera).length} cartera(s):{' '}
                {Object.entries(rulesByCartera).map(([emp, vars]) => `${emp} (${vars.map(x => SHORT_VAR_LABEL[x] || x).join(', ')})`).join(' · ')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {excludedVars.length > 0 && (
              <button
                type="button"
                onClick={() => onExcludedVarsChange?.([])}
                className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 cursor-pointer transition-all"
              >
                Restaurar Todas
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                loadRulesConfig(empsSel.length === 1 ? empsSel[0] : modalEmpresa);
                setShowRulesModal(true);
              }}
              className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/35 cursor-pointer transition-all"
            >
              Configurar
            </button>
          </div>
        </div>
      )}

      {/* 4 MACRO KPI CARDS NO REDUNDANTES (NOTA + VOLUMEN + DURACIÓN + COBERTURA) */}
      {(() => {
        const totalCasos = Number(resumenKpi?.total_casos || 0);
        const cp = Number(resumenKpi?.casos_cp || 0);
        const cd = Number(resumenKpi?.casos_cd || 0);
        const ci = Number(resumenKpi?.casos_ci || 0);
        const pctOf = (n) => (totalCasos > 0 ? Math.round((n * 100) / totalCasos) : 0);
        const diasCount = Number(resumenKpi?.dias_count || 0);
        const promDiario = diasCount > 0 ? Math.round(totalCasos / diasCount) : 0;
        const conAudioTotal = Number(resumenKpi?.con_audio_total || 0);
        const cortesAbruptos = Number(resumenKpi?.cortes_abruptos || 0);
        const cortesPct = conAudioTotal > 0 ? ((cortesAbruptos * 100) / conAudioTotal).toFixed(1) : null;

        return (
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: NOTA GLOBAL QA + NOTA HASTA CORTE */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all">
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
                <span className="text-4xl sm:text-5xl font-black text-white font-mono leading-none">{totalFinal}%</span>
                <span className="text-xs text-gray-400 font-bold">Meta 80%</span>
              </div>
              <div className="w-full bg-gray-800/80 h-1.5 rounded-full overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    totalFinal >= 75 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
                    totalFinal >= 55 ? 'bg-gradient-to-r from-amber-500 to-yellow-400' :
                    'bg-gradient-to-r from-rose-500 to-red-400'
                  }`}
                  style={{ width: `${Math.min(totalFinal, 100)}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>{aplicablesTotalCount} vars activas</span>
                {resumenKpi?.nota_justa_pct !== null && resumenKpi?.nota_justa_pct !== undefined && (
                  <span className="text-cyan-300 font-bold">Hasta corte: {resumenKpi.nota_justa_pct}%</span>
                )}
              </div>
            </div>

            {/* KPI 2: VOLUMEN DE CASOS EVALUADOS Y MIX POR CONTACTO */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Casos Evaluados</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="📞" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-2 mb-2.5">
                <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                  {resumenKpi ? totalCasos.toLocaleString('es-CL') : '—'}
                </span>
                <span className="text-[10px] text-gray-400 font-bold uppercase">registros</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 font-mono">
                  CP {pctOf(cp)}% · {cp.toLocaleString('es-CL')}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/25 font-mono">
                  CD {pctOf(cd)}%
                </span>
                <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/25 font-mono">
                  CI {pctOf(ci)}%
                </span>
              </div>
            </div>

            {/* KPI 3: DURACIÓN TOTAL / PROMEDIO Y VELOCIDAD (PPM) */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-indigo-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Duración de Audio</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="⏱️" className="w-4 h-4" /></span>
              </div>
              {resumenKpi?.duracion_promedio_seg !== null && resumenKpi?.duracion_promedio_seg !== undefined ? (
                <>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <div>
                      <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                        {formatDurCorta(resumenKpi.duracion_promedio_seg)}
                      </span>
                      <span className="text-[10px] text-gray-400 font-bold ml-1.5">prom.</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 text-[11px] font-black font-mono">
                      {formatDurTotal(resumenKpi.duracion_total_seg)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                    <span>Ritmo: <b className="text-gray-200 font-mono">{resumenKpi.ppm_promedio || 0}</b> PPM</span>
                    {resumenKpi.palabras_promedio ? (
                      <span><b className="text-gray-200 font-mono">{resumenKpi.palabras_promedio}</b> pal/llamada</span>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                      {resumenKpi?.ppm_promedio || 0}
                    </span>
                    <span className="text-xs text-gray-400 font-bold">PPM prom.</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Velocidad promedio de locución en muestra
                  </div>
                </>
              )}
            </div>

            {/* KPI 4: COBERTURA OPERATIVA Y CORTES TEMPRANOS */}
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-purple-500/40 transition-all">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">Alcance &amp; Cobertura</span>
                <span className="inline-flex items-center justify-center"><AppleEmoji emoji="👥" className="w-4 h-4" /></span>
              </div>
              <div className="flex items-baseline gap-3 mb-2">
                <div>
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
                    {resumenKpi ? resumenKpi.ejecutivos_count : '—'}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">ejec.</span>
                </div>
                <span className="text-gray-600 font-bold">/</span>
                <div>
                  <span className="text-2xl sm:text-3xl font-black text-purple-300 font-mono leading-none">
                    {resumenKpi ? resumenKpi.carteras_count : '—'}
                  </span>
                  <span className="text-[10px] text-gray-400 font-bold ml-1">carteras</span>
                </div>
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-400 font-medium">
                <span>{diasCount} día(s) · ~{promDiario.toLocaleString('es-CL')}/día</span>
                {cortesPct !== null && (
                  <span className="text-amber-300 font-bold" title={`${cortesAbruptos.toLocaleString('es-CL')} llamadas cortadas antes de completar gestión`}>
                    Cortes: {cortesPct}%
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* PANEL DE ARQUITECTURA EN 3 CAPAS (DETERMINISTA · ML · IA) */}
      {coberturaCapas?.available && coberturaCapas.total_capa1 > 0 && (
        <div className="bg-[#141d2f]/80 backdrop-blur-md border border-indigo-500/25 rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2 ${capasOpen ? 'mb-3' : ''}`}>
            <button
              type="button"
              onClick={() => setCapasOpen(prev => !prev)}
              className="text-left flex-1 cursor-pointer group"
              title={capasOpen ? 'Contraer panel de 3 capas' : 'Expandir panel de 3 capas'}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <AppleEmoji emoji="🧠" className="w-4 h-4" />
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white group-hover:text-cyan-300 transition-colors">
                  Arquitectura de Análisis en 3 Capas (Determinista · ML · IA)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
                  {coberturaCapas.concluyentes_pct}% Concluyente · {coberturaCapas.escalados_pct}% Escalado a IA
                </span>
                {!capasOpen && coberturaCapas.ml_confianza_prom !== null && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#0B0F19] text-gray-300 border border-white/10 font-mono">
                    Confianza ML: {coberturaCapas.ml_confianza_prom}%
                  </span>
                )}
              </div>
              {capasOpen && (
                <p className="text-[11px] text-gray-400 mt-1">
                  La <b className="text-gray-200">Capa 1 (Determinista)</b> evalúa el 100% con reglas exactas de protocolo; la{' '}
                  <b className="text-cyan-300">Capa 2 (ML en CPU)</b> mide la confianza estadística y filtra casos ambiguos o riesgosos para que la{' '}
                  <b className="text-purple-300">Capa 3 (IA Qwen 2.5)</b> audite semánticamente solo ese subconjunto no concluyente más muestra de coaching.
                </p>
              )}
            </button>
            <div className="flex items-center gap-2 shrink-0">
              {capasOpen && coberturaCapas.ml_confianza_prom !== null && (
                <div className="px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-cyan-500/30 text-right">
                  <div className="text-[9px] font-black uppercase tracking-widest text-cyan-400">Confianza Promedio ML</div>
                  <div className="text-lg font-black font-mono text-white leading-tight">{coberturaCapas.ml_confianza_prom}%</div>
                </div>
              )}
              <button
                type="button"
                onClick={() => setCapasOpen(prev => !prev)}
                className="px-2.5 py-1.5 rounded-xl bg-[#0B0F19] hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-wider text-gray-300 hover:text-white cursor-pointer transition-all"
              >
                {capasOpen ? 'Contraer ▲' : 'Expandir ▼'}
              </button>
            </div>
          </div>

          {capasOpen && (
            <>
              {/* Barra de flujo Capa 1+2 vs Escalado Capa 3 */}
          <div className="mb-3.5">
            <div className="w-full h-2.5 rounded-full bg-[#0B0F19] overflow-hidden flex border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-700"
                style={{ width: `${Math.min(100, coberturaCapas.concluyentes_pct)}%` }}
                title={`Concluyente en Capa 1+2: ${coberturaCapas.concluyentes_total.toLocaleString('es-CL')} llamadas (${coberturaCapas.concluyentes_pct}%)`}
              />
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-amber-400 transition-all duration-700"
                style={{ width: `${Math.min(100, coberturaCapas.escalados_pct)}%` }}
                title={`Escalado a Capa 3 IA: ${coberturaCapas.escalados_total.toLocaleString('es-CL')} llamadas (${coberturaCapas.escalados_pct}%)`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {/* Capa 1 */}
            <div className="bg-[#0B0F19]/80 border border-emerald-500/20 rounded-xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Capa 1 · Determinista</span>
                <span className="text-[10px] font-mono font-bold text-emerald-300">100% volumen</span>
              </div>
              <div className="text-base font-black font-mono text-white">
                {coberturaCapas.total_capa1.toLocaleString('es-CL')} <span className="text-[10px] font-sans font-normal text-gray-400">llamadas</span>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">
                Audita las 16 variables de pauta QA por posición y diccionarios exactos. Nota oficial: <b className="text-white">{totalFinal}%</b>.
              </p>
            </div>

            {/* Capa 2 */}
            <div className="bg-[#0B0F19]/80 border border-cyan-500/20 rounded-xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400">Capa 2 · ML CPU (Filtro)</span>
                <span className="text-[10px] font-mono font-bold text-cyan-300">
                  {coberturaCapas.concluyentes_pct}% resuelto
                </span>
              </div>
              <div className="text-base font-black font-mono text-white">
                {coberturaCapas.concluyentes_total.toLocaleString('es-CL')}{' '}
                <span className="text-[10px] font-sans font-normal text-gray-400">concluyentes sin IA</span>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">
                Confianza media <b className="text-cyan-300">{coberturaCapas.ml_confianza_prom ?? '—'}%</b>. Deriva a IA solo el{' '}
                <b className="text-amber-300">{coberturaCapas.escalados_pct}%</b> no concluyente o crítico.
              </p>
            </div>

            {/* Capa 3 (clickable para ir directo a Auditoría IA filtrada a escaladas) */}
            <button
              type="button"
              onClick={() => {
                if (onOpenAuditoriaIA) {
                  onOpenAuditoriaIA('escaladas');
                } else {
                  setEvidenciaModal({
                    open: true,
                    tipo: 'ESCALAR_LLM',
                    title: `Casos Escalados a Capa 3 IA (${coberturaCapas.escalados_total.toLocaleString('es-CL')})`,
                    subtitle: 'Llamadas no concluyentes, posible falso CP, baja confianza ML (<58%) o riesgo verbal derivadas a Qwen',
                  });
                }
              }}
              title="Clic para abrir el módulo Auditoría IA con los resultados de estas llamadas"
              className="text-left bg-[#0B0F19]/80 hover:bg-[#13192c] border border-purple-500/25 hover:border-purple-400/60 rounded-xl p-3 cursor-pointer transition-all group"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">Capa 3 · IA Semántica (Qwen)</span>
                <span className="text-[10px] font-mono font-bold text-purple-300 group-hover:text-white transition-colors">
                  {coberturaCapas.escalados_pct}% · Ir a Auditoría IA →
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-base font-black font-mono text-white">
                  {coberturaCapas.escalados_total.toLocaleString('es-CL')}{' '}
                  <span className="text-[10px] font-sans font-normal text-gray-400">escaladas a IA</span>
                </div>
                {coberturaCapas.ia_nota_prom !== null && (
                  <span className="text-[10px] font-mono font-bold text-purple-300">
                    Nota IA: {coberturaCapas.ia_nota_prom}%
                  </span>
                )}
              </div>
              <p className="text-[10px] text-gray-400 mt-1">
                Motivos: <b className="text-rose-300">{coberturaCapas.motivos_escalado.riesgo.toLocaleString('es-CL')}</b> riesgo ·{' '}
                <b className="text-amber-300">{coberturaCapas.motivos_escalado.falso_cp.toLocaleString('es-CL')}</b> posible falso CP ·{' '}
                <b className="text-cyan-300">{coberturaCapas.motivos_escalado.baja_confianza.toLocaleString('es-CL')}</b> baja conf. (&lt;58%).{' '}
                <span className="text-gray-500">({coberturaCapas.ia_auditadas_total.toLocaleString('es-CL')} fichas en BD IA incl. coaching)</span>
              </p>
            </button>
          </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: PROTOCOLO & 4 FASES DE COBRANZA */}
      {/* ========================================================================= */}
      {tab === 'protocolo' && (
        <div className="space-y-6">
          {/* PANEL PRINCIPAL: MATRIZ DE ADHERENCIA (BARRAS COMPACTAS + UMBRALES) + RADIALES POR FASE */}
          <div ref={matrizRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-7 rounded-3xl border border-white/10 shadow-2xl relative flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg md:text-xl font-black text-white uppercase flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                      Matriz de Adherencia a Pauta QA
                    </h3>
                    {contSel.length > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-500/15 text-purple-300 border border-purple-400/40">
                        Contacto {contSel.join('+')} · {variablesBarChart.length} aplicables
                      </span>
                    )}
                    {faseFiltro !== 'todas' && (
                      <button
                        type="button"
                        onClick={() => setFaseFiltro('todas')}
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 hover:bg-cyan-500 hover:text-white transition-colors cursor-pointer"
                      >
                        ✕ Ver Todas ({aplicablesTotalCount})
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 font-medium">Cumplimiento porcentual por ítem con etiquetas de datos y bandas de estado</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">Meta 80%</span>
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">Óptimo ≥70%</span>
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30">Atención ≥50%</span>
                </div>
              </div>

              <div className="flex-1 min-h-[340px] md:min-h-[410px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    key={`${faseFiltro}-${contSel.join(',')}`}
                    data={variablesBarChart}
                    barCategoryGap="12%"
                    margin={{ top: 26, bottom: 58, left: -12, right: 12 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis
                      dataKey="item"
                      stroke="#9CA3AF"
                      interval={0}
                      angle={-38}
                      textAnchor="end"
                      fontSize={10}
                      fontWeight="700"
                      height={74}
                      tickFormatter={val => PROTOCOL_META[val]?.name || val}
                    />
                    <YAxis
                      stroke="#64748b"
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 70, 80, 100]}
                      tickFormatter={v => `${v}%`}
                      fontSize={10}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <ReferenceLine
                      y={80}
                      stroke="#22d3ee"
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                      label={{ value: 'Meta 80%', fill: '#22d3ee', fontSize: 10, fontWeight: 700, position: 'insideTopRight' }}
                    />
                    <ReferenceLine
                      y={70}
                      stroke="#10b981"
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      label={{ value: 'Óptimo 70%', fill: '#34d399', fontSize: 10, fontWeight: 700, position: 'insideTopRight' }}
                    />
                    <ReferenceLine
                      y={50}
                      stroke="#f59e0b"
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      label={{ value: 'Atención 50%', fill: '#fbbf24', fontSize: 10, fontWeight: 700, position: 'insideTopRight' }}
                    />
                    <Bar
                      dataKey="promedio"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={52}
                      isAnimationActive={!exportingPdf}
                      animationDuration={220}
                      animationEasing="ease-out"
                    >
                      {variablesBarChart.map((entry) => {
                        const meta = PROTOCOL_META[entry.item] || {};
                        return <Cell key={entry.item} fill={meta.color || '#38bdf8'} />;
                      })}
                      <LabelList
                        dataKey="promedio"
                        position="top"
                        formatter={(val) => `${Number(val).toFixed(0)}%`}
                        style={{ fill: '#f8fafc', fontSize: 10, fontWeight: 800, fontFamily: 'monospace' }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* RADIALES DE CUMPLIMIENTO POR FASE (SELECTOR ÚNICO DE FASES) */}
            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2.5 pb-3 border-b border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm md:text-base font-black text-white uppercase tracking-tight">
                      Cumplimiento Radial por Fase
                    </h3>
                    <p className="text-[11px] text-gray-400">Selecciona una fase o vuelve a todas</p>
                  </div>
                  <span className="text-xs font-black font-mono px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {totalFinal}%
                  </span>
                </div>

                {/* ACCESOS RÁPIDOS: TODAS / CRÍTICOS */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFaseFiltro('todas')}
                    className={`flex-1 py-1.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                      faseFiltro === 'todas'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                        : 'bg-[#0B0F19]/80 text-gray-300 border-white/10 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    Todas ({aplicablesTotalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFaseFiltro(faseFiltro === 'criticos' ? 'todas' : 'criticos')}
                    className={`flex-1 py-1.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                      faseFiltro === 'criticos'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-400/50 shadow-[0_0_12px_rgba(244,63,94,0.2)]'
                        : 'bg-[#0B0F19]/80 text-rose-300/80 border-white/10 hover:border-rose-400/40 hover:text-rose-300'
                    }`}
                  >
                    <AppleEmoji emoji="⚠️" className="w-3.5 h-3.5" />
                    <span>Críticos ({criticosCount})</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 flex-1 justify-center">
                <PhaseRadialGauge
                  label="Fase 1: Apertura & Legal"
                  sublabel="Saludo, Presentación, Mandante, Emp. Externa, Grabado"
                  value={promediosPorFase.fase1}
                  color="#0ea5e9"
                  active={faseFiltro === '1'}
                  onClick={() => setFaseFiltro(faseFiltro === '1' ? 'todas' : '1')}
                />
                <PhaseRadialGauge
                  label="Fase 2: Contacto & Trato"
                  sublabel="Titular, Tercero, Cordialidad, Recado"
                  value={promediosPorFase.fase2}
                  color="#10b981"
                  active={faseFiltro === '2'}
                  onClick={() => setFaseFiltro(faseFiltro === '2' ? 'todas' : '2')}
                />
                <PhaseRadialGauge
                  label="Fase 3: Negociación"
                  sublabel="Información, Motivo, Oferta, Canales"
                  value={promediosPorFase.fase3}
                  color="#f59e0b"
                  active={faseFiltro === '3'}
                  onClick={() => setFaseFiltro(faseFiltro === '3' ? 'todas' : '3')}
                />
                <PhaseRadialGauge
                  label="Fase 4: Cierre & Acuerdos"
                  sublabel="COPA, Dudas, Cierre Formal"
                  value={promediosPorFase.fase4}
                  color="#a855f7"
                  active={faseFiltro === '4'}
                  onClick={() => setFaseFiltro(faseFiltro === '4' ? 'todas' : '4')}
                />
              </div>
            </div>
          </div>

          {/* GRID DE LAS 16 DIMENSIONES DETALLADAS CON MINI GRÁFICO DIARIO INCORPORADO */}
          <div ref={cardsRef}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
              <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest flex items-center gap-2">
                <AppleEmoji emoji="📊" className="w-4 h-4" /> Desglose Individual y Evolución Diaria ({variablesFiltradas.length} Protocolos)
              </h4>
              <span className="text-[11px] text-gray-400 font-medium">
                Color suave por estado: Verde Óptimo (≥70%) · Ámbar Atención (50–69%) · Rojo Crítico (&lt;50%)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {variablesFiltradas.map((variable) => {
                const meta = PROTOCOL_META[variable.item] || { name: variable.item, fase: 'Protocolo', appliesLabel: 'Todos', icon: '📌', color: '#38bdf8' };
                const isContactApplicable = isVarApplicable(variable.item, contSel);
                const isManualOff = excludedVars.includes(variable.item);
                const isRuleOff = Boolean(variable.excludedByRule) && !isManualOff;
                const applicable = isContactApplicable && !isManualOff && !isRuleOff && variable.promedio !== null && variable.promedio !== undefined;
                const score = applicable ? Number(variable.promedio) : null;
                const isOptimal = applicable && score >= 70;
                const isWarning = applicable && score >= 50 && score < 70;

                const statusCardStyle = !applicable
                  ? 'bg-[#070b13]/90 border-white/10 opacity-55 grayscale'
                  : isOptimal
                  ? 'bg-gradient-to-br from-emerald-500/[0.11] via-[#141d2f]/90 to-[#0d1527]/95 border-emerald-500/30 hover:border-emerald-400/55 shadow-[0_12px_30px_rgba(16,185,129,0.08)]'
                  : isWarning
                  ? 'bg-gradient-to-br from-amber-500/[0.11] via-[#141d2f]/90 to-[#0d1527]/95 border-amber-500/30 hover:border-amber-400/55 shadow-[0_12px_30px_rgba(245,158,11,0.08)]'
                  : 'bg-gradient-to-br from-rose-500/[0.12] via-[#141d2f]/90 to-[#0d1527]/95 border-rose-500/35 hover:border-rose-400/60 shadow-[0_12px_30px_rgba(244,63,94,0.10)]';

                const phaseTextClass = !applicable
                  ? 'text-gray-500'
                  : isOptimal
                  ? 'text-emerald-300/85'
                  : isWarning
                  ? 'text-amber-300/85'
                  : 'text-rose-300/85';

                return (
                  <div
                    key={variable.item}
                    className={`backdrop-blur-md p-5 rounded-3xl border transition-all duration-300 group flex flex-col justify-between ${statusCardStyle}`}
                  >
                    <div>
                      {/* HEADER TARJETA: FASE COMPLETA CON SALTO DE LÍNEA + TOGGLE MANUAL + STATUS */}
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <span className={`text-[10px] font-black uppercase tracking-wider leading-snug whitespace-normal break-words ${phaseTextClass}`}>
                          {meta.fase}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isContactApplicable && (
                            <button
                              type="button"
                              onClick={() => toggleManualVar(variable.item)}
                              title={isManualOff ? 'Activar esta variable en el cálculo' : 'Desactivar esta variable y recalcular nota global'}
                              className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase cursor-pointer transition-all border ${
                                isManualOff
                                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50 hover:bg-cyan-500/35'
                                  : 'bg-white/5 text-gray-400 border-white/10 hover:text-rose-300 hover:border-rose-400/40'
                              }`}
                            >
                              {isManualOff ? 'Activar' : 'Omitir'}
                            </button>
                          )}
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                            !applicable ? 'bg-gray-800/90 text-gray-300 border border-white/10' :
                            isOptimal ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' :
                            isWarning ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                            'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          }`}>
                            {!applicable ? (isManualOff ? 'Omitida' : isRuleOff ? 'Regla' : 'N/A') : isOptimal ? 'Óptimo' : isWarning ? 'Atención' : 'Crítico'}
                          </span>
                        </div>
                      </div>

                      {/* ICONO Y NOMBRE COMPLETO DE LA VARIABLE */}
                      <div className="flex items-start gap-2.5 mb-2">
                        <span
                          className="inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 mt-0.5"
                          style={{ backgroundColor: `${meta.color}18`, borderColor: `${meta.color}40` }}
                        >
                          <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
                        </span>
                        <h5 className="text-sm font-black text-white tracking-tight leading-snug whitespace-normal break-words transition-colors">
                          {meta.name}
                        </h5>
                      </div>

                      {/* DESCRIPCIÓN OPERATIVA */}
                      <p className="text-[11px] text-gray-300/80 leading-relaxed mb-3 whitespace-normal break-words">
                        {meta.desc}
                      </p>

                      {/* NOTA CONSOLIDADA Y BARRA */}
                      <div className="mb-2">
                        <div className="flex justify-between items-baseline mb-1.5">
                          <span className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1.5">
                            <span>Cumplimiento</span>
                            <span className="px-1.5 py-0.2 rounded bg-white/5 border border-white/10 text-[8px] font-black text-gray-300">
                              {meta.appliesLabel}
                            </span>
                          </span>
                          {applicable ? (
                            <span className="text-3xl sm:text-[32px] font-black font-mono leading-none tracking-tight" style={{ color: meta.color }}>
                              {score}%
                            </span>
                          ) : (
                            <span className="text-xl font-black font-mono text-gray-500 leading-none">
                              N/A
                            </span>
                          )}
                        </div>
                        <div className="w-full bg-[#0B0F19]/80 h-2 rounded-full overflow-hidden border border-white/5">
                          {applicable && (
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{
                                width: `${Math.min(score, 100)}%`,
                                backgroundColor: meta.color
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* MINI GRÁFICO DE EVOLUCIÓN DIARIA O AVISO NO APLICA */}
                    <div className="mt-3 pt-3 border-t border-white/10">
                      {!applicable ? (
                        <div className="h-[88px] flex flex-col items-center justify-center text-center px-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-gray-300">
                            {isManualOff
                              ? 'Omitida manualmente en esta vista'
                              : isRuleOff
                              ? 'Excluida por regla de cartera'
                              : `No se mide en ${contSel.length > 0 ? contSel.join(' / ') : 'este filtro'}`}
                          </span>
                          <span className="text-[10px] text-gray-400 mt-1">
                            {isManualOff
                              ? 'Excluida del cálculo global · clic en Activar para incluir'
                              : isRuleOff
                              ? 'No exigida para la(s) cartera(s) filtrada(s)'
                              : `Aplica únicamente en ${meta.appliesLabel}`}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between items-center mb-1 px-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                              <AppleEmoji emoji="📈" className="w-4 h-4" /> Curva Diaria
                            </span>
                            <span className="text-[9px] font-mono text-gray-500 font-bold">
                              {evolucion.length} días
                            </span>
                          </div>

                          <div className="h-[75px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <AreaChart data={evolucionSpark} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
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
                                  strokeWidth={2}
                                  dot={false}
                                  isAnimationActive={false}
                                />
                              </AreaChart>
                            </ResponsiveContainer>
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setVarDetalleModal({
                                open: true,
                                variable: variable.item,
                                title: meta.name,
                                subtitle: `${meta.fase} · Aplica en ${meta.appliesLabel} · ${meta.desc}`,
                                color: meta.color || '#38bdf8'
                              })}
                              className="w-full py-2 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 hover:border-cyan-400/60 text-[10px] font-black uppercase tracking-wider text-cyan-200 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
                              <span>Inspeccionar a Fondo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEvidenciaModal({
                                open: true,
                                tipo: variable.item,
                                title: `Casos que No Cumplen: ${meta.name}`,
                                subtitle: `${meta.fase} · Aplica en ${meta.appliesLabel} · ${meta.desc}`
                              })}
                              className="w-full py-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-400/50 text-[10px] font-black uppercase tracking-wider text-rose-200 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
                              <span>Ver Casos que No Cumplen</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BANNER FOOTER: PANEL EJECUTIVO DE NOTA FINAL (TENDENCIA, FASES E INSPECCIÓN PROFUNDA) */}
          <div ref={evolucionRef} className={`bg-[#141d2f]/90 backdrop-blur-md p-6 md:p-8 rounded-3xl border shadow-2xl relative overflow-hidden ${
            evolucionHero.criticos > 0 ? 'border-rose-500/35' : 'border-cyan-500/30'
          }`}>
            {/* CABECERA PRINCIPAL + ACCIONES DE INSPECCIÓN */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-5 gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${evolucionHero.criticos > 0 ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                  <h4 className="text-white font-black text-lg md:text-xl uppercase tracking-tight">
                    Evaluación Global &amp; Evolución Histórica (Nota Final)
                  </h4>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                    evolucionHero.deltaMitades > 0.3
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : evolucionHero.deltaMitades < -0.3
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : 'bg-slate-700/60 text-slate-300 border-slate-600'
                  }`}>
                    {evolucionHero.deltaMitades > 0 ? `↗ +${evolucionHero.deltaMitades}` : evolucionHero.deltaMitades < 0 ? `↘ ${evolucionHero.deltaMitades}` : '→ 0.0'} pts vs 1ª mitad
                  </span>
                </div>
                <p className="text-xs text-gray-400 font-medium mt-1">
                  Consolidado ponderado de las {aplicablesTotalCount} variables aplicables ({evolucionHero.series.length} jornadas · rango {evolucionHero.minVal}% – {evolucionHero.maxVal}%)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto justify-start xl:justify-end">
                {/* Selector de Vista */}
                <div className="inline-flex bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setEvolHeroMode('tendencia')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                      evolHeroMode === 'tendencia'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Tendencia + Volumen
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvolHeroMode('fases')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                      evolHeroMode === 'fases'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Desglose 4 Fases
                  </button>
                </div>

                {/* Botones de Inspección a Fondo + Casos (igual que las tarjetas individuales) */}
                <button
                  type="button"
                  onClick={() => setVarDetalleModal({
                    open: true,
                    variable: 'FINAL',
                    title: 'Nota Final QA (Evaluación Global)',
                    subtitle: `Consolidado global ponderado (${aplicablesTotalCount} variables aplicables) · Meta ≥80% · Óptimo ≥70%`,
                    color: '#22d3ee'
                  })}
                  className="py-2 px-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 hover:border-cyan-400/70 text-[10px] font-black uppercase tracking-wider text-cyan-200 hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <AppleEmoji emoji="📊" className="w-3.5 h-3.5" />
                  <span>Inspeccionar a Fondo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEvidenciaModal({
                    open: true,
                    tipo: 'FINAL',
                    title: 'Casos con Incumplimientos de Calidad (Nota Final)',
                    subtitle: `Auditar grabaciones reales con fallos en el protocolo aplicable (${aplicablesTotalCount} variables)`
                  })}
                  className="py-2 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 hover:border-rose-400/60 text-[10px] font-black uppercase tracking-wider text-rose-200 hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
                  <span>Ver Casos con Fallos</span>
                </button>
              </div>
            </div>

            {/* MINI KPI STRIP DEL PERÍODO */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-5">
              <div className="bg-[#0B0F19]/85 border border-cyan-500/30 rounded-2xl px-3.5 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-wider text-cyan-400">Nota Global</div>
                <div className="text-2xl font-black font-mono text-white leading-tight mt-0.5">{totalFinal}%</div>
                <div className="text-[9px] text-gray-400">Meta 80% ({(Number(totalFinal) - 80).toFixed(1)} pts)</div>
              </div>
              <div className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl px-3.5 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-wider text-gray-400">Última Jornada</div>
                <div className={`text-2xl font-black font-mono leading-tight mt-0.5 ${
                  evolucionHero.ultimaNota >= 70 ? 'text-emerald-400' : evolucionHero.ultimaNota >= 50 ? 'text-amber-400' : 'text-rose-400'
                }`}>{evolucionHero.ultimaNota}%</div>
                <div className="text-[9px] text-gray-400">
                  vs prom. {(evolucionHero.ultimaNota - Number(totalFinal)).toFixed(1) >= 0 ? `+${(evolucionHero.ultimaNota - Number(totalFinal)).toFixed(1)}` : (evolucionHero.ultimaNota - Number(totalFinal)).toFixed(1)} pts
                </div>
              </div>
              <div className="bg-[#0B0F19]/85 border border-emerald-500/25 rounded-2xl px-3.5 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-wider text-emerald-400">Pico Máximo</div>
                <div className="text-2xl font-black font-mono text-emerald-300 leading-tight mt-0.5">{evolucionHero.maxVal}%</div>
                <div className="text-[9px] text-gray-400">Día {evolucionHero.maxFecha || '—'}</div>
              </div>
              <div className="bg-[#0B0F19]/85 border border-rose-500/25 rounded-2xl px-3.5 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-wider text-rose-400">Piso Mínimo</div>
                <div className="text-2xl font-black font-mono text-rose-300 leading-tight mt-0.5">{evolucionHero.minVal}%</div>
                <div className="text-[9px] text-gray-400">Día {evolucionHero.minFecha || '—'}</div>
              </div>
              <div className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl px-3.5 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-wider text-gray-400">Volumen Período</div>
                <div className="text-2xl font-black font-mono text-white leading-tight mt-0.5">
                  {evolucionHero.totalGestiones.toLocaleString('es-CL')}
                </div>
                <div className="text-[9px] text-gray-400">llamadas evaluadas</div>
              </div>
              <div className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl px-3.5 py-2.5 flex flex-col justify-between">
                <div className="text-[9px] font-black uppercase tracking-wider text-gray-400">Distribución Días</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[9px] font-black">{evolucionHero.optimos}d Ópt</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-black">{evolucionHero.atencion}d Ate</span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[9px] font-black">{evolucionHero.criticos}d Crít</span>
                </div>
              </div>
            </div>

            {/* LEYENDA DINÁMICA DEL GRÁFICO */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1 text-[10px]">
              {evolHeroMode === 'tendencia' ? (
                <div className="flex flex-wrap items-center gap-4 text-gray-300 font-bold">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-1 rounded-full bg-emerald-400 inline-block"></span> Nota Final Diaria
                  </span>
                  <span className="flex items-center gap-1.5 text-cyan-300">
                    <span className="w-4 border-t-2 border-dashed border-cyan-400 inline-block"></span> Media Móvil 7 días
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowEvolVol(v => !v)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                      showEvolVol
                        ? 'text-sky-300 bg-sky-500/10 border-sky-500/35'
                        : 'text-gray-500 bg-white/5 border-white/10 line-through'
                    }`}
                    title="Mostrar u ocultar barras de cantidad de gestiones diarias"
                  >
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-400/40 border border-sky-400/70 inline-block"></span>
                    <span>Barras: N° Gestiones (eje der.)</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3.5 font-bold">
                  <span className="flex items-center gap-1.5 text-white"><span className="w-3 h-1 bg-slate-200 rounded inline-block"></span> Nota Global</span>
                  <span className="flex items-center gap-1.5 text-sky-400"><span className="w-3 h-1 bg-sky-400 rounded inline-block"></span> F1 Apertura</span>
                  <span className="flex items-center gap-1.5 text-purple-400"><span className="w-3 h-1 bg-purple-400 rounded inline-block"></span> F2 Trato/Valid.</span>
                  <span className="flex items-center gap-1.5 text-amber-400"><span className="w-3 h-1 bg-amber-400 rounded inline-block"></span> F3 Gestión/Deuda</span>
                  <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-3 h-1 bg-emerald-400 rounded inline-block"></span> F4 Cierre</span>
                </div>
              )}
              <span className="text-[10px] text-gray-500 font-mono">Hover para detalle diario por fase y volumen</span>
            </div>

            {/* GRÁFICO COMPUESTO PRINCIPAL */}
            <div className="h-[250px] md:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={evolucionHero.series} margin={{ top: 14, right: evolHeroMode === 'tendencia' && showEvolVol ? 6 : 14, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="gradFinalStroke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset={`${evolucionHero.off70 * 100}%`} stopColor="#10b981" />
                      <stop offset={`${evolucionHero.off70 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off50 * 100}%`} stopColor="#f59e0b" />
                      <stop offset={`${evolucionHero.off50 * 100}%`} stopColor="#f43f5e" />
                      <stop offset="100%" stopColor="#f43f5e" />
                    </linearGradient>
                    <linearGradient id="gradFinalFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.38} />
                      <stop offset={`${evolucionHero.off70 * 100}%`} stopColor="#10b981" stopOpacity={0.16} />
                      <stop offset={`${evolucionHero.off70 * 100}%`} stopColor="#f59e0b" stopOpacity={0.26} />
                      <stop offset={`${evolucionHero.off50 * 100}%`} stopColor="#f59e0b" stopOpacity={0.18} />
                      <stop offset={`${evolucionHero.off50 * 100}%`} stopColor="#f43f5e" stopOpacity={0.42} />
                      <stop offset="100%" stopColor="#f43f5e" stopOpacity={0.14} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  {evolucionHero.yMin < 50 && (
                    <ReferenceArea yAxisId="pct" y1={evolucionHero.yMin} y2={Math.min(50, evolucionHero.yMax)} fill="#f43f5e" fillOpacity={0.07} />
                  )}
                  <XAxis
                    dataKey="fecha"
                    stroke="#9CA3AF"
                    fontSize={10}
                    minTickGap={28}
                    tickFormatter={val => {
                      const s = String(val || '');
                      return s.length === 8 ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(2, 4)}` : s;
                    }}
                  />
                  <YAxis
                    yAxisId="pct"
                    stroke="#64748b"
                    domain={[evolucionHero.yMin, evolucionHero.yMax]}
                    tickFormatter={v => `${v}%`}
                    fontSize={10}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="vol"
                    orientation="right"
                    domain={[0, evolucionHero.yMaxVol]}
                    hide={evolHeroMode !== 'tendencia' || !showEvolVol}
                    width={44}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#7dd3fc', fontSize: 9.5 }}
                    tickFormatter={v => (v === 0 ? '0' : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                  />
                  <Tooltip content={<EvolucionTooltip mode={evolHeroMode} />} />
                  <ReferenceLine yAxisId="pct" y={80} stroke="#22d3ee" strokeDasharray="3 3" label={{ value: 'Meta 80%', fill: '#22d3ee', fontSize: 10, fontWeight: 700, position: 'insideTopRight' }} />
                  <ReferenceLine yAxisId="pct" y={70} stroke="#10b981" strokeDasharray="5 4" label={{ value: 'Óptimo 70%', fill: '#34d399', fontSize: 10, fontWeight: 700, position: 'insideBottomRight' }} />
                  <ReferenceLine yAxisId="pct" y={50} stroke="#f43f5e" strokeDasharray="5 4" label={{ value: 'Crítico 50%', fill: '#fb7185', fontSize: 10, fontWeight: 700, position: 'insideTopLeft' }} />

                  {evolHeroMode === 'tendencia' ? (
                    <>
                      {showEvolVol && (
                        <Bar
                          yAxisId="vol"
                          name="Gestiones del día"
                          dataKey="total_gestiones"
                          fill="#38bdf8"
                          fillOpacity={0.22}
                          stroke="#38bdf8"
                          strokeOpacity={0.38}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={22}
                          isAnimationActive={false}
                        />
                      )}
                      <Area
                        yAxisId="pct"
                        type="monotone"
                        dataKey="FINAL"
                        stroke="url(#gradFinalStroke)"
                        fill="url(#gradFinalFill)"
                        strokeWidth={2.75}
                        dot={{ r: 2.5, strokeWidth: 0, fill: '#e2e8f0', fillOpacity: 0.7 }}
                        activeDot={{ r: 5, stroke: '#0B0F19', strokeWidth: 2, fill: '#22d3ee' }}
                        isAnimationActive={false}
                      />
                      <Line
                        yAxisId="pct"
                        type="monotone"
                        dataKey="MA7"
                        stroke="#22d3ee"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={false}
                        isAnimationActive={false}
                      />
                    </>
                  ) : (
                    <>
                      <Area
                        yAxisId="pct"
                        type="monotone"
                        dataKey="FINAL"
                        stroke="#e2e8f0"
                        fill="#94a3b8"
                        fillOpacity={0.08}
                        strokeWidth={2}
                        strokeDasharray="4 3"
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line yAxisId="pct" type="monotone" dataKey="FASE_1" stroke="#38bdf8" strokeWidth={2.2} dot={false} connectNulls isAnimationActive={false} />
                      <Line yAxisId="pct" type="monotone" dataKey="FASE_2" stroke="#a855f7" strokeWidth={2.2} dot={false} connectNulls isAnimationActive={false} />
                      <Line yAxisId="pct" type="monotone" dataKey="FASE_3" stroke="#f59e0b" strokeWidth={2.2} dot={false} connectNulls isAnimationActive={false} />
                      <Line yAxisId="pct" type="monotone" dataKey="FASE_4" stroke="#10b981" strokeWidth={2.2} dot={false} connectNulls isAnimationActive={false} />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: RANKING & COACHING DE EJECUTIVOS */}
      {/* ========================================================================= */}
      {tab === 'ranking' && (
        <div className="space-y-5">
          {/* BARRA DE HERRAMIENTAS: BÚSQUEDA, NIVEL, MODO VARIABLES/FASES Y ACORTE POR FASE */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-4 md:p-5 rounded-3xl border border-white/10 space-y-3.5 shadow-xl">
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <span className="inline-flex items-center justify-center absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500">
                  <AppleEmoji emoji="🔍" className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Buscar ejecutivo por nombre..."
                  value={searchEjecutivo}
                  onChange={e => setSearchEjecutivo(e.target.value)}
                  className="w-full bg-[#0B0F19] text-white pl-10 pr-8 h-10 rounded-xl border border-white/10 text-xs font-bold focus:border-cyan-400 focus:outline-none transition-all placeholder-gray-500"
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
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroDesempeno === 'todos'
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todos ({rankingData.length})
                </button>
                <button
                  onClick={() => setFiltroDesempeno('top')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroDesempeno === 'top'
                      ? 'bg-emerald-500 text-white border-emerald-400'
                      : 'bg-[#0B0F19] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                  }`}
                >
                  Top (&ge;65%)
                </button>
                <button
                  onClick={() => setFiltroDesempeno('medio')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroDesempeno === 'medio'
                      ? 'bg-amber-500 text-white border-amber-400'
                      : 'bg-[#0B0F19] text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                  }`}
                >
                  Medio (50-64%)
                </button>
                <button
                  onClick={() => setFiltroDesempeno('urgente')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer border transition-all ${
                    filtroDesempeno === 'urgente'
                      ? 'bg-rose-500 text-white border-rose-400'
                      : 'bg-[#0B0F19] text-rose-400 border-rose-500/30 hover:bg-rose-500/10'
                  }`}
                >
                  Urgente (&lt;50%)
                </button>
              </div>
            </div>

            {/* FILA 2: MODO DE COLUMNAS (16 VARIABLES vs 4 FASES) + ACORTAR POR FASE */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 pt-3 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Detalle:</span>
                <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('variables')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'variables'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    16 Variables
                  </button>
                  <button
                    type="button"
                    onClick={() => setRankingViewMode('fases')}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      rankingViewMode === 'fases'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                        : 'text-gray-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Acortar a Fases (4)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 mr-1">Fase:</span>
                <button
                  type="button"
                  onClick={() => setRankingFase('todas')}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    rankingFase === 'todas'
                      ? 'bg-white/15 text-white border-white/30'
                      : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  Todas
                </button>
                {RANKING_FASES.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRankingFase(rankingFase === f.id ? 'todas' : f.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                      rankingFase === f.id
                        ? 'bg-white/15 text-white border-white/35 shadow-sm'
                        : `bg-[#0B0F19] ${f.textCls} border-white/10 hover:border-white/25`
                    }`}
                    style={rankingFase === f.id ? { borderColor: f.color, color: f.color, backgroundColor: `${f.color}18` } : {}}
                  >
                    {f.short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* GRÁFICO COMPARATIVO DE VARIABLES Y EJECUTIVOS EN EVALUACIÓN */}
          {rankingFiltrado.length > 0 && rankingColumns.length > 0 && (
            <div ref={rankingChartRef} className="bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl space-y-4">
              <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3">
                <div>
                  <h3 className="text-base md:text-lg font-black text-white uppercase tracking-tight flex items-center gap-2">
                    <AppleEmoji emoji="📊" className="w-5 h-5" />
                    Comparativa de Ejecutivos por {rankingViewMode === 'fases' ? 'Fase' : 'Variable'}
                  </h3>
                  <p className="text-[11px] text-gray-400 font-medium mt-0.5">
                    Comparando <span className="text-cyan-400 font-bold">{comparedExecs.length}</span> de {rankingFiltrado.length} ejecutivos en evaluación · {rankingColumns.length} {rankingViewMode === 'fases' ? 'fases' : 'variables aplicables'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* PRESETS DE SELECCIÓN */}
                  <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                    {[
                      { id: 'auto', label: 'Según Tabla' },
                      { id: 'top', label: 'Mejores 5' },
                      { id: 'bottom', label: 'Menor Nota (5)' }
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setComparePreset(p.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                          comparePreset === p.id
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                            : 'text-gray-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* TOGGLE PROMEDIO GRUPO */}
                  <button
                    type="button"
                    onClick={() => setShowTeamAvgLine(v => !v)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                      showTeamAvgLine
                        ? 'bg-white/15 text-white border-white/30'
                        : 'bg-[#0B0F19] text-gray-400 border-white/10 hover:text-white'
                    }`}
                  >
                    Prom. Grupo
                  </button>

                  {/* SELECTOR DE TIPO DE GRÁFICO (BARRAS vs RADAR) */}
                  <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setCompareChartType('bars')}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        compareChartType === 'bars'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                          : 'text-gray-400 hover:text-white border border-transparent'
                      }`}
                    >
                      Barras
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareChartType('radar')}
                      disabled={rankingColumns.length < 3}
                      title={rankingColumns.length < 3 ? 'Se requieren al menos 3 variables para vista Radar' : 'Vista Radar comparativa'}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                        rankingColumns.length < 3
                          ? 'opacity-40 cursor-not-allowed text-gray-600 border border-transparent'
                          : compareChartType === 'radar'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40 cursor-pointer'
                          : 'text-gray-400 hover:text-white border border-transparent cursor-pointer'
                      }`}
                    >
                      Radar
                    </button>
                  </div>
                </div>
              </div>

              {/* CHIPS DE EJECUTIVOS EN COMPARACIÓN */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {comparedExecs.map((exec, idx) => {
                  const color = EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length];
                  return (
                    <button
                      key={`chip-${exec.nombre_ejecutivo}`}
                      type="button"
                      onClick={() => toggleCompareExec(exec.nombre_ejecutivo)}
                      title={`Clic para quitar a ${exec.nombre_ejecutivo} de la comparativa`}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 hover:border-rose-400/50 text-[11px] font-bold text-gray-200 transition-all cursor-pointer group text-left"
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="whitespace-normal break-words leading-tight max-w-[180px]">
                        {splitNameTwoLines(exec.nombre_ejecutivo).map((ln, li) => (
                          <span key={li} className="block">{ln}</span>
                        ))}
                      </span>
                      <span className="font-mono text-[10px] font-black text-gray-400 shrink-0">{Number(exec.FINAL || 0)}%</span>
                      <span className="text-gray-500 group-hover:text-rose-400 text-[10px] shrink-0">✕</span>
                    </button>
                  );
                })}
                <span className="text-[10px] text-gray-500 font-semibold ml-1">
                  Usa el botón <span className="text-cyan-400 font-bold">+ Comp</span> en la tabla para agregar o quitar ejecutivos (máx. 8).
                </span>
              </div>

              {/* ÁREA DEL GRÁFICO */}
              <div className="h-[340px] md:h-[380px] w-full pt-2">
                {compareChartType === 'radar' && rankingColumns.length >= 3 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={rankingCompareChartData} margin={{ top: 14, right: 32, bottom: 14, left: 32 }}>
                      <PolarGrid stroke="rgba(255,255,255,0.12)" />
                      <PolarAngleAxis
                        dataKey="label"
                        tick={{ fill: '#cbd5e1', fontSize: 11, fontWeight: 700 }}
                      />
                      <PolarRadiusAxis
                        angle={90}
                        domain={[0, 100]}
                        tick={{ fill: '#64748b', fontSize: 10 }}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip content={<RankingCompareTooltip comparedExecs={comparedExecs} />} />
                      <Legend
                        wrapperStyle={{ fontSize: '10px', paddingTop: '8px' }}
                        formatter={(val) => (
                          <span className="text-gray-300 font-bold inline-block align-middle whitespace-normal leading-tight max-w-[175px]">
                            {val}
                          </span>
                        )}
                      />
                      {showTeamAvgLine && (
                        <Radar
                          name="Prom. Grupo"
                          dataKey="__TEAM_AVG__"
                          stroke="#e2e8f0"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          fill="#e2e8f0"
                          fillOpacity={0.05}
                          isAnimationActive={false}
                        />
                      )}
                      {comparedExecs.map((exec, idx) => {
                        const color = EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length];
                        return (
                          <Radar
                            key={`radar-${exec.nombre_ejecutivo}`}
                            name={exec.nombre_ejecutivo}
                            dataKey={`__E_${idx}__`}
                            stroke={color}
                            strokeWidth={2.2}
                            fill={color}
                            fillOpacity={0.14}
                            isAnimationActive={false}
                          />
                        );
                      })}
                    </RadarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={rankingCompareChartData}
                      margin={{ top: 14, right: 16, left: -12, bottom: 28 }}
                      barGap={2}
                      barCategoryGap="18%"
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#cbd5e1', fontSize: 10, fontWeight: 700 }}
                        interval={0}
                        angle={rankingColumns.length > 8 ? -28 : 0}
                        textAnchor={rankingColumns.length > 8 ? 'end' : 'middle'}
                        height={rankingColumns.length > 8 ? 56 : 30}
                        stroke="rgba(255,255,255,0.15)"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }}
                        tickFormatter={(v) => `${v}%`}
                        stroke="rgba(255,255,255,0.15)"
                      />
                      <ReferenceLine y={70} stroke="#10b981" strokeDasharray="4 4" strokeOpacity={0.65} />
                      <ReferenceLine y={50} stroke="#f43f5e" strokeDasharray="4 4" strokeOpacity={0.65} />
                      <Tooltip content={<RankingCompareTooltip comparedExecs={comparedExecs} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                      <Legend
                        verticalAlign="top"
                        wrapperStyle={{ fontSize: '10px', paddingBottom: '10px' }}
                        formatter={(val) => (
                          <span className="text-gray-300 font-bold inline-block align-middle whitespace-normal leading-tight max-w-[175px]">
                            {val}
                          </span>
                        )}
                      />
                      {comparedExecs.map((exec, idx) => {
                        const color = EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length];
                        return (
                          <Bar
                            key={`bar-${exec.nombre_ejecutivo}`}
                            dataKey={`__E_${idx}__`}
                            name={exec.nombre_ejecutivo}
                            fill={color}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={20}
                            isAnimationActive={false}
                          />
                        );
                      })}
                      {showTeamAvgLine && (
                        <Line
                          type="monotone"
                          dataKey="__TEAM_AVG__"
                          name="Prom. Grupo"
                          stroke="#e2e8f0"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={{ r: 3, fill: '#e2e8f0', strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                          isAnimationActive={false}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* TABLA PRINCIPAL DE RANKING CON TODAS LAS VARIABLES O ACORTADA A FASES */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table
                className="w-full table-fixed text-left text-xs border-collapse"
                style={{ minWidth: `${392 + (2 + rankingColumns.length) * 88}px` }}
              >
                <colgroup>
                  <col style={{ width: '56px' }} />
                  <col style={{ width: '210px' }} />
                  <col />
                  <col />
                  {rankingColumns.map(col => (
                    <col key={`col-${col.key}`} />
                  ))}
                  <col style={{ width: '126px' }} />
                </colgroup>
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0F19] text-[10px] font-black uppercase tracking-wider text-gray-400">
                    <th
                      onClick={() => toggleRankingSort('FINAL')}
                      title="Ordenar por posición global"
                      className="py-3.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 cursor-pointer hover:text-white select-none"
                    >
                      Rank
                    </th>
                    <th className="py-3.5 px-3 sticky left-[56px] z-20 bg-[#0B0F19] border-r border-white/10">
                      Ejecutivo
                    </th>
                    <th
                      onClick={() => toggleRankingSort('total_gestiones')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Gest. {rankingSort.key === 'total_gestiones' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    <th
                      onClick={() => toggleRankingSort('FINAL')}
                      className="py-3.5 px-2 text-center cursor-pointer hover:text-white select-none whitespace-nowrap"
                    >
                      Nota {rankingSort.key === 'FINAL' ? (rankingSort.dir === 'desc' ? '▼' : '▲') : ''}
                    </th>
                    {rankingColumns.map(col => (
                      <th
                        key={col.key}
                        onClick={() => toggleRankingSort(col.key)}
                        title={`${col.fullLabel} (${col.phaseShort}) — clic para ordenar`}
                        className="py-2.5 px-1.5 text-center cursor-pointer hover:bg-white/5 select-none border-l border-white/[0.05]"
                      >
                        <div className={`text-[8px] font-black tracking-widest truncate ${col.textCls}`}>
                          {col.phaseShort}
                        </div>
                        <div className="text-[10px] font-black text-gray-200 mt-0.5 flex items-center justify-center gap-0.5 truncate">
                          <span className="truncate">{col.label}</span>
                          {rankingSort.key === col.key && (
                            <span className="text-cyan-400 text-[9px] shrink-0">{rankingSort.dir === 'desc' ? '▼' : '▲'}</span>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="py-3.5 px-2 text-center whitespace-nowrap border-l border-white/10">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] font-medium">
                  {rankingFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan={5 + rankingColumns.length} className="py-12 text-center text-gray-500">
                        {loadingExtras ? 'Cargando ranking de calidad...' : 'No se encontraron ejecutivos con el filtro aplicado.'}
                      </td>
                    </tr>
                  ) : (
                    rankingFiltrado.map((exec) => {
                      const finalScore = Number(exec.FINAL || 0);
                      const trueRank = rankByExec.get(exec.nombre_ejecutivo) || 0;

                      return (
                        <tr
                          key={exec.nombre_ejecutivo}
                          className="hover:bg-white/[0.04] transition-colors group"
                        >
                          {/* POSICIÓN REAL GLOBAL / MEDALLA */}
                          <td className="py-3 px-2 text-center font-black sticky left-0 z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/5">
                            {trueRank === 1 ? (
                              <span className="inline-flex items-center justify-center drop-shadow-[0_0_8px_rgba(234,179,8,0.5)]">
                                <AppleEmoji emoji="🥇" className="w-5 h-5" />
                              </span>
                            ) : trueRank === 2 ? (
                              <span className="inline-flex items-center justify-center drop-shadow-[0_0_8px_rgba(209,213,219,0.5)]">
                                <AppleEmoji emoji="🥈" className="w-5 h-5" />
                              </span>
                            ) : trueRank === 3 ? (
                              <span className="inline-flex items-center justify-center drop-shadow-[0_0_8px_rgba(217,119,6,0.5)]">
                                <AppleEmoji emoji="🥉" className="w-5 h-5" />
                              </span>
                            ) : (
                              <span className="text-gray-400 font-mono text-xs">{trueRank}°</span>
                            )}
                          </td>

                          {/* NOMBRE COMPLETO DEL EJECUTIVO CON SALTO DE LÍNEA */}
                          <td className="py-3 px-3 font-bold text-white group-hover:text-cyan-400 transition-colors sticky left-[56px] z-10 bg-[#11192b] group-hover:bg-[#192338] border-r border-white/10 whitespace-normal break-words leading-snug">
                            <div className="flex items-start gap-2">
                              {compareColorMap.has(exec.nombre_ejecutivo) && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 mt-1 shadow-sm"
                                  style={{ backgroundColor: compareColorMap.get(exec.nombre_ejecutivo) }}
                                  title="Incluido en gráfico comparativo"
                                />
                              )}
                              <span>{exec.nombre_ejecutivo}</span>
                            </div>
                          </td>

                          {/* GESTIONES EVALUADAS */}
                          <td className="py-3 px-2 text-center font-mono text-gray-300 whitespace-nowrap">
                            {Number(exec.total_gestiones || 0).toLocaleString()}
                          </td>

                          {/* NOTA GLOBAL CON PILL COLOR */}
                          <td className="py-3 px-2 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono ${
                              finalScore >= 70 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' :
                              finalScore >= 50 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35' :
                              'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            }`}>
                              {finalScore}%
                            </span>
                          </td>

                          {/* CELDAS DE VARIABLES O FASES CON SEMÁFORO (O N/A SI NO TIENE GESTIONES DE ESE CONTACTO) */}
                          {rankingColumns.map(col => {
                            const val = col.getVal(exec);
                            if (val === null || val === undefined) {
                              return (
                                <td
                                  key={col.key}
                                  title={`${exec.nombre_ejecutivo} · ${col.fullLabel}: N/A`}
                                  className="py-3 px-1.5 text-center font-mono text-[11px] font-bold border-l border-white/[0.04] whitespace-nowrap text-gray-600 bg-[#0B0F19]/40"
                                >
                                  —
                                </td>
                              );
                            }
                            const cellCls =
                              val >= 70
                                ? 'text-emerald-300 bg-emerald-500/[0.06]'
                                : val >= 50
                                ? 'text-amber-300 bg-amber-500/[0.05]'
                                : 'text-rose-300 bg-rose-500/[0.07]';
                            return (
                              <td
                                key={col.key}
                                title={`${exec.nombre_ejecutivo} · ${col.fullLabel}: ${val}%`}
                                className={`py-3 px-1.5 text-center font-mono text-[11px] font-bold border-l border-white/[0.04] whitespace-nowrap ${cellCls}`}
                              >
                                {val.toFixed(0)}%
                              </td>
                            );
                          })}

                          {/* BOTÓN COMPARAR + FICHA COACHING */}
                          <td className="py-3 px-2 text-center border-l border-white/10 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleCompareExec(exec.nombre_ejecutivo)}
                                title={compareColorMap.has(exec.nombre_ejecutivo) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                                className={`px-2 py-1.5 rounded-xl border transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer ${
                                  compareColorMap.has(exec.nombre_ejecutivo)
                                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                                    : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                                }`}
                              >
                                {compareColorMap.has(exec.nombre_ejecutivo) ? '✓' : '+ Comp'}
                              </button>
                              <button
                                onClick={() => setSelectedExecutive(exec)}
                                className="px-2 py-1.5 rounded-xl bg-[#0B0F19] text-cyan-400 hover:text-white hover:bg-cyan-600 border border-cyan-500/30 transition-all font-black text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <AppleEmoji emoji="🎯" className="w-3.5 h-3.5" />
                                <span>Ficha</span>
                              </button>
                            </div>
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
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <h3 className="text-lg font-black text-white uppercase">Cumplimiento por Cartera / Mandante</h3>
              <p className="text-xs text-gray-400">Comportamiento del estándar QA segregado por cliente contratante</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setRankingViewMode('variables')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'variables'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Variables
                </button>
                <button
                  type="button"
                  onClick={() => setRankingViewMode('fases')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    rankingViewMode === 'fases'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                      : 'text-gray-400 hover:text-white border border-transparent'
                  }`}
                >
                  Fases (4)
                </button>
              </div>
              <span className="text-xs font-black text-purple-400 bg-purple-500/10 border border-purple-500/30 px-3 py-1.5 rounded-xl">
                {carterasData.length} Carteras Auditadas
              </span>
            </div>
          </div>

          <EjecutivosComparativaChart
            title={`Comparativa de Carteras por ${rankingViewMode === 'fases' ? 'Fase' : 'Variable'}`}
            subtitleNoun={rankingViewMode === 'fases' ? 'fases' : 'variables aplicables'}
            entityKey="empresa"
            entityPlural="carteras"
            autoPresetLabel="Primeras"
            hintLocationText="en cada tarjeta"
            rankingFiltrado={carterasData}
            rankingColumns={rankingColumns}
            comparedExecs={comparedCarteras}
            comparePreset={carterasComparePreset}
            setComparePreset={setCarterasComparePreset}
            showTeamAvgLine={carterasShowTeamAvgLine}
            setShowTeamAvgLine={setCarterasShowTeamAvgLine}
            compareChartType={carterasCompareChartType}
            setCompareChartType={setCarterasCompareChartType}
            toggleCompareExec={toggleCompareCartera}
            topPresetLabel="Mejores 5"
            bottomPresetLabel="Menor Nota (5)"
            formatScore={(c) => `${Number(c?.FINAL || 0).toFixed(0)}%`}
            decimals={1}
            fixedDomain={[0, 100]}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carterasData.map((cartera) => {
              const score = Number(cartera.FINAL || 0);
              const gestiones = Number(cartera.total_gestiones || 0);
              const f1 = calcExecPhase(cartera, RANKING_FASES[0].vars, contSel);
              const f3 = calcExecPhase(cartera, RANKING_FASES[2].vars, contSel);
              const f4 = calcExecPhase(cartera, RANKING_FASES[3].vars, contSel);

              return (
                <div
                  key={cartera.empresa}
                  className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-2xl border border-white/10 shadow-xl hover:border-purple-500/40 transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center "><AppleEmoji emoji="🏢" className="w-6 h-6" /></span>
                        <div>
                          <h4 className="text-base font-black text-white group-hover:text-purple-400 transition-colors uppercase">
                            {cartera.empresa}
                          </h4>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {gestiones.toLocaleString()} gestiones evaluadas
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleCompareCartera(cartera.empresa)}
                          title={carterasCompareColorMap.has(cartera.empresa) ? 'Quitar del gráfico comparativo' : 'Agregar al gráfico comparativo'}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            carterasCompareColorMap.has(cartera.empresa)
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-400/50'
                              : 'bg-[#0B0F19] text-gray-400 hover:text-cyan-300 border-white/10 hover:border-cyan-500/35'
                          }`}
                        >
                          {carterasCompareColorMap.has(cartera.empresa) ? '✓' : '+ Comp'}
                        </button>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          score >= 65 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                          score >= 50 ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                          'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                        }`}>
                          {score >= 65 ? 'En SLA' : score >= 50 ? 'Regular' : 'En Riesgo'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between mb-4 bg-[#0B0F19] p-3 rounded-xl border border-white/10">
                      <span className="text-xs text-gray-400 font-bold uppercase">Nota Global SLA</span>
                      <span className="text-2xl font-black text-white font-mono">{score}%</span>
                    </div>

                    {/* DESGLOSE DE FASES MINI */}
                    <div className="space-y-2 mb-4">
                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-sky-400">Fase 1: Legal & Apertura</span>
                          <span className="text-white font-mono">{f1 === null ? 'N/A' : `${f1}%`}</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-sky-400" style={{ width: `${f1 || 0}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-amber-400">Fase 3: Negociación</span>
                          <span className="text-white font-mono">{f3 === null ? 'N/A' : `${f3}%`}</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-400" style={{ width: `${f3 || 0}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-bold mb-1">
                          <span className="text-purple-400">Fase 4: Cierre Formal</span>
                          <span className="text-white font-mono">{f4 === null ? 'N/A' : `${f4}%`}</span>
                        </div>
                        <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
                          <div className="h-full bg-purple-400" style={{ width: `${f4 || 0}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-gray-500 flex flex-wrap justify-between items-center gap-2">
                    <span>Aviso Legal Grabación: {cartera.GRABADO === null || cartera.GRABADO === undefined ? 'N/A' : `${cartera.GRABADO}%`}</span>
                    <div className="flex items-center gap-2">
                      {cartera.excludedVars?.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-400/30 font-bold">
                          Sin {cartera.excludedVars.length} var(s)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          loadRulesConfig(cartera.empresa);
                          setShowRulesModal(true);
                        }}
                        className="px-2 py-0.5 rounded bg-white/5 hover:bg-amber-500/20 text-gray-300 hover:text-amber-200 border border-white/10 hover:border-amber-400/40 font-black uppercase cursor-pointer transition-all"
                      >
                        Reglas
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: RANKING DE APORTE AL INCUMPLIMIENTO (PARETO POR FASE) */}
      {/* ========================================================================= */}
      {tab === 'incumplimientos' && (
        <div ref={aporteRef} className="space-y-6 animate-in fade-in duration-300">
          {/* Controles de Agrupación y Fase */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-5 sm:p-6 rounded-3xl border border-rose-500/25 shadow-2xl space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">
                  Pareto de Responsabilidad Operativa
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                  <AppleEmoji emoji="⚠️" className="w-5 h-5" /> Ranking de Aporte al Incumplimiento por Fase
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Mide qué {aporteGroupBy === 'empresa' ? 'carteras/empresas' : 'ejecutivos'} concentran el mayor porcentaje del volumen total de fallos en cada fase del protocolo.
                </p>
              </div>

              <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1 self-start">
                <button
                  type="button"
                  onClick={() => setAporteGroupBy('ejecutivo')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    aporteGroupBy === 'ejecutivo'
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/20'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <AppleEmoji emoji="👤" className="w-3.5 h-3.5" /> Por Ejecutivos
                </button>
                <button
                  type="button"
                  onClick={() => setAporteGroupBy('empresa')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    aporteGroupBy === 'empresa'
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/20'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" /> Por Empresas
                </button>
              </div>
            </div>

            {/* Selector de Fase */}
            <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10">
              {[
                { id: 'todas', label: 'Global (4 Fases)', color: 'from-rose-600 to-orange-600' },
                { id: '1', label: 'Fase 1: Apertura & Legal', color: 'from-sky-600 to-blue-600' },
                { id: '2', label: 'Fase 2: Contacto & Trato', color: 'from-emerald-600 to-teal-600' },
                { id: '3', label: 'Fase 3: Negociación', color: 'from-amber-600 to-orange-600' },
                { id: '4', label: 'Fase 4: Cierre & Acuerdos', color: 'from-purple-600 to-indigo-600' },
              ].map((f) => {
                const active = aporteFase === f.id;
                const totInfo = aporteData?.totales_fase?.[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAporteFase(f.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border cursor-pointer transition-all flex items-center gap-2 ${
                      active
                        ? `bg-gradient-to-r ${f.color} text-white border-white/25 shadow-lg`
                        : 'bg-[#0B0F19]/80 text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <span>{f.label}</span>
                    {totInfo && (
                      <span className="px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-mono">
                        {totInfo.tasa}% incump.
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {loadingAporte ? (
            <div className="py-16 text-center text-xs font-black uppercase tracking-widest text-rose-300 animate-pulse bg-[#141d2f]/60 rounded-3xl border border-white/10">
              Calculando aporte al incumplimiento por fase...
            </div>
          ) : (
            <>
              {/* 4 KPIs Resumen de la Fase Seleccionada */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#141d2f]/85 border border-rose-500/30 rounded-3xl p-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">Tasa Incumplimiento Fase</span>
                  <p className="text-3xl font-black font-mono text-rose-300 mt-1">
                    {aporteData?.totales_fase?.[aporteFase]?.tasa ?? 0}%
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {(aporteData?.totales_fase?.[aporteFase]?.fail ?? 0).toLocaleString('es-CL')} puntos fallidos de {(aporteData?.totales_fase?.[aporteFase]?.app ?? 0).toLocaleString('es-CL')} evaluados
                  </p>
                </div>

                <div className="bg-[#141d2f]/85 border border-amber-500/30 rounded-3xl p-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">Mayor Aporte (#1)</span>
                  <p className="text-sm font-black text-white mt-1 leading-snug">
                    {aporteRanking[0]?.entidad || '—'}
                  </p>
                  <p className="text-lg font-black font-mono text-amber-300 mt-1">
                    {aporteRanking[0]?.aporte_pct ?? 0}% del total de fallos
                  </p>
                </div>

                <div className="bg-[#141d2f]/85 border border-cyan-500/30 rounded-3xl p-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-300">Concentración Top 3 (Pareto)</span>
                  <p className="text-3xl font-black font-mono text-cyan-300 mt-1">
                    {aporteRanking.slice(0, 3).reduce((s, r) => s + r.aporte_pct, 0).toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    De los incumplimientos se originan en los 3 primeros
                  </p>
                </div>

                <div className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Entidades Evaluadas</span>
                  <p className="text-3xl font-black font-mono text-white mt-1">{aporteRanking.length}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Ordenadas de mayor a menor impacto en el incumplimiento
                  </p>
                </div>
              </div>

              {/* Gráfico Top 10 Aporte al Incumplimiento */}
              {aporteRanking.length > 0 && (
                <div className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                      <AppleEmoji emoji="📊" className="w-4 h-4" /> Top 10 Mayor % de Aporte al Incumplimiento
                    </h4>
                    <span className="text-[11px] text-slate-400 font-mono">
                      La suma de todos los participantes = 100% de los fallos de la fase
                    </span>
                  </div>

                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={aporteRanking.slice(0, 10)}
                        margin={{ top: 20, right: 20, left: -10, bottom: 72 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                        <XAxis dataKey="entidad" tick={<TwoLineAxisTick />} interval={0} height={68} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} unit="%" />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0B0F19', border: '1px solid #334155', borderRadius: 12, fontSize: 12 }}
                          formatter={(val, name, props) => [
                            `${val}% (${props?.payload?.fail?.toLocaleString('es-CL')} pts fallidos · Tasa propia ${props?.payload?.tasa}%)`,
                            'Aporte al Incumplimiento'
                          ]}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.entidad || ''}
                        />
                        <Bar dataKey="aporte_pct" radius={[8, 8, 0, 0]} maxBarSize={42}>
                          {aporteRanking.slice(0, 10).map((entry, idx) => (
                            <Cell key={entry.entidad} fill={idx < 3 ? '#f43f5e' : idx < 6 ? '#f59e0b' : '#38bdf8'} />
                          ))}
                          <LabelList dataKey="aporte_pct" position="top" formatter={(v) => `${v}%`} style={{ fill: '#f8fafc', fontSize: 10, fontWeight: 800, fontFamily: 'monospace' }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Tabla Completa Pareto */}
              <div className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                <h4 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <AppleEmoji emoji="📋" className="w-4 h-4" /> Detalle Completo de Aporte por {aporteGroupBy === 'empresa' ? 'Empresa / Cartera' : 'Ejecutivo'}
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                        <th className="py-2.5 pr-3">#</th>
                        <th className="py-2.5 px-3">{aporteGroupBy === 'empresa' ? 'Empresa / Cartera' : 'Ejecutivo'}</th>
                        <th className="py-2.5 px-3 text-right">Gestiones</th>
                        <th className="py-2.5 px-3 text-right">Tasa Incump.</th>
                        <th className="py-2.5 px-3 text-right">Pts. Fallidos</th>
                        <th className="py-2.5 px-3 min-w-[160px]">% Aporte a la Fase</th>
                        <th className="py-2.5 px-3 text-right">Pareto Acum.</th>
                        <th className="py-2.5 px-3">Foco Principal</th>
                        <th className="py-2.5 pl-3 text-right">Evidencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {aporteRanking.map((r) => (
                        <tr key={r.entidad} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 pr-3 font-mono font-black text-slate-400">
                            <span className={`px-2 py-0.5 rounded-md ${r.rank <= 3 ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : ''}`}>
                              #{r.rank}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-bold text-white whitespace-normal break-words max-w-[240px]">
                            {r.entidad}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-300">
                            {r.gestiones.toLocaleString('es-CL')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-amber-300">
                            {r.tasa}%
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-300">
                            {r.fail.toLocaleString('es-CL')}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-[#0B0F19] rounded-full overflow-hidden border border-white/5">
                                <div
                                  className={`h-full rounded-full ${r.rank <= 3 ? 'bg-rose-500' : r.rank <= 6 ? 'bg-amber-400' : 'bg-cyan-400'}`}
                                  style={{ width: `${Math.min(100, r.aporte_pct * 2.5)}%` }}
                                />
                              </div>
                              <span className="font-mono font-black text-white w-14 text-right">{r.aporte_pct}%</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-cyan-300">
                            {r.pareto_acum}%
                          </td>
                          <td className="py-3 px-3">
                            {r.worst_var ? (
                              <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold text-rose-200">
                                {PROTOCOL_META[r.worst_var]?.name || r.worst_var}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => setEvidenciaModal({
                                open: true,
                                tipo: aporteFase === 'todas' ? 'FINAL' : `FASE_${aporteFase}`,
                                title: `Incumplimientos — ${r.entidad}`,
                                subtitle: `${aporteFase === 'todas' ? 'Todas las fases' : `Fase ${aporteFase}`} · Aporte ${r.aporte_pct}% (${r.fail.toLocaleString('es-CL')} pts fallidos)`,
                                emps: aporteGroupBy === 'empresa' ? [r.entidad] : null,
                                ejes: aporteGroupBy === 'ejecutivo' ? [r.entidad] : null,
                              })}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-[10px] font-black uppercase text-rose-200 cursor-pointer inline-flex items-center gap-1"
                            >
                              <AppleEmoji emoji="🔍" className="w-3 h-3" /> Casos
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FICHA 360° DE COACHING INDIVIDUAL */}
      {/* ========================================================================= */}
      {selectedExecutive && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/40 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            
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
                { label: 'Fase 1: Legal', val: calcExecPhase(selectedExecutive, RANKING_FASES[0].vars, contSel), color: 'text-sky-400 border-sky-500/30' },
                { label: 'Fase 2: Contacto', val: calcExecPhase(selectedExecutive, RANKING_FASES[1].vars, contSel), color: 'text-emerald-400 border-emerald-500/30' },
                { label: 'Fase 3: Negociación', val: calcExecPhase(selectedExecutive, RANKING_FASES[2].vars, contSel), color: 'text-amber-400 border-amber-500/30' },
                { label: 'Fase 4: Cierre', val: calcExecPhase(selectedExecutive, RANKING_FASES[3].vars, contSel), color: 'text-purple-400 border-purple-500/30' }
              ].map((f, i) => (
                <div key={i} className={`bg-[#0B0F19] p-3 rounded-xl border ${f.color} flex flex-col justify-between`}>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">{f.label}</span>
                  <span className="text-xl font-black font-mono text-white mt-1">{f.val === null ? 'N/A' : `${f.val}%`}</span>
                </div>
              ))}
            </div>

            {/* RADAR DE FORTALEZAS Y DEBILIDADES (SOLO VARIABLES APLICABLES) */}
            {(() => {
              const items = Object.keys(PROTOCOL_META)
                .filter(k => isVarApplicable(k, contSel) && selectedExecutive[k] !== null && selectedExecutive[k] !== undefined)
                .map(k => ({
                  key: k,
                  name: PROTOCOL_META[k].name,
                  fase: PROTOCOL_META[k].fase,
                  score: Number(selectedExecutive[k])
                }))
                .sort((a, b) => a.score - b.score);

              const peores = items.slice(0, 3);
              const mejores = [...items].reverse().slice(0, 3);

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  {/* FORTALEZAS */}
                  <div className="bg-emerald-950/20 border border-emerald-500/30 p-4 rounded-xl">
                    <h5 className="text-xs font-black uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                      <AppleEmoji emoji="✨" className="w-4 h-4" /> Fortalezas Principales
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
                      <AppleEmoji emoji="⚠️" className="w-4 h-4" /> Oportunidades de Mejora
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
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
              <span className="text-[11px] text-gray-500">
                Pauta pre-diseñada lista para feedback 1 a 1 de supervisión
              </span>
              <button
                onClick={() => copiarCoaching(selectedExecutive)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-cyan-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta de Coaching
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL DE CONFIGURACIÓN DE PAUTA QA & REGLAS POR CARTERA */}
      {showRulesModal && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowRulesModal(false); }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 font-['Montserrat']"
        >
          <div className="bg-[#141d2f] border border-amber-400/35 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 md:p-8 relative">
            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="absolute top-6 right-6 w-8 h-8 rounded-full bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="flex items-start gap-3 mb-6 pr-10">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-xl shrink-0">
                <AppleEmoji emoji="⚙️" className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  Calibración de Protocolo QA &amp; Recálculo de Nota
                </span>
                <h3 className="text-xl font-black text-white">
                  Activar / Desactivar Variables por Cartera o Vista
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  Las variables excluidas pasan a <b className="text-gray-200">N/A</b> y la <b className="text-cyan-300">Nota Global (FINAL)</b>, fases, ranking y PDF se recalculan automáticamente sin considerarlas.
                </p>
              </div>
            </div>

            {/* SECCIÓN 1: REGLAS PERMANENTES POR CARTERA */}
            <div className="bg-[#0B0F19]/90 border border-white/10 rounded-2xl p-5 mb-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-4">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                    <AppleEmoji emoji="🏢" className="w-4 h-4" /> Reglas Permanentes por Cartera (Base de Datos)
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Define qué ítems no son obligatorios para una cartera específica (ej. quitar &quot;Aviso Llamada Grabada&quot;).
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto">
                  <select
                    value={modalEmpresa}
                    onChange={(e) => handleSelectModalEmpresa(e.target.value)}
                    className="bg-[#141d2f] text-white border border-white/15 rounded-xl px-3 py-2 text-xs font-bold focus:border-cyan-400 focus:outline-none w-full md:w-64"
                  >
                    {rulesEmpresas.length === 0 && <option value="">Sin carteras detectadas</option>}
                    {rulesEmpresas.map(emp => (
                      <option key={emp} value={emp}>
                        {emp}{(rulesByCartera[emp]?.length || 0) > 0 ? ` (${rulesByCartera[emp].length} excl.)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {modalEmpresa && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
                    {PROTOCOL_ORDER.map(key => {
                      const meta = PROTOCOL_META[key];
                      const isExcluded = modalExcluded.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setModalExcluded(prev =>
                              prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]
                            )
                          }
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2 ${
                            isExcluded
                              ? 'bg-rose-950/35 border-rose-500/45 text-gray-300'
                              : 'bg-emerald-950/20 border-emerald-500/30 text-white hover:border-emerald-400/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[9px] font-black uppercase tracking-wider text-gray-400 truncate">
                              F{meta.faseNum} · {meta.appliesLabel}
                            </div>
                            <div className={`text-xs font-bold leading-snug mt-0.5 ${isExcluded ? 'line-through text-gray-400' : 'text-white'}`}>
                              {meta.name}
                            </div>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                            isExcluded
                              ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                              : 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                          }`}>
                            {isExcluded ? 'OFF' : 'ON'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                    <span className="text-[11px] text-gray-400">
                      Cartera <b className="text-white">{modalEmpresa}</b>:{' '}
                      <b className="text-emerald-300">{PROTOCOL_ORDER.length - modalExcluded.length} activas</b> ·{' '}
                      <b className="text-rose-300">{modalExcluded.length} excluidas</b>
                    </span>
                    <div className="flex items-center gap-2">
                      {modalExcluded.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setModalExcluded([])}
                          className="px-3 py-2 rounded-xl text-xs font-black uppercase bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 cursor-pointer transition-all"
                        >
                          Activar Todas
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveCarteraRule}
                        disabled={savingRules}
                        className="px-4 py-2 rounded-xl text-xs font-black uppercase bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/20 cursor-pointer disabled:opacity-50 transition-all"
                      >
                        {savingRules ? 'Guardando...' : 'Guardar Regla en BD'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* SECCIÓN 2: SIMULADOR RÁPIDO EN PANTALLA (SIN GUARDAR EN BD) */}
            <div className="bg-[#0B0F19]/90 border border-white/10 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <AppleEmoji emoji="🎛️" className="w-4 h-4" /> Simulador en Vivo (Afecta Toda la Vista Actual)
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Apaga variables temporalmente para medir su impacto en el cumplimiento general sin alterar las reglas guardadas.
                  </p>
                </div>
                {excludedVars.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onExcludedVarsChange?.([])}
                    className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase bg-white/5 hover:bg-white/10 text-gray-200 border border-white/10 cursor-pointer transition-all"
                  >
                    Restaurar ({excludedVars.length})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {PROTOCOL_ORDER.map(key => {
                  const active = !excludedVars.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleManualVar(key)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase border cursor-pointer transition-all ${
                        active
                          ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/30 hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/40'
                          : 'bg-rose-500/20 text-rose-200 border-rose-500/50 line-through'
                      }`}
                    >
                      {SHORT_VAR_LABEL[key] || key}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* TOAST DE COPIADO AL PORTAPAPELES */}
      {(copyToast || rulesToast) && createPortal(
        <div className="fixed bottom-6 right-6 z-[110] bg-emerald-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-in slide-in-from-bottom duration-300 font-['Montserrat']">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> {rulesToast || 'Pauta de coaching copiada al portapapeles'}
        </div>,
        document.body
      )}

      <EvidenciaCasosModal
        isOpen={evidenciaModal.open}
        onClose={() => setEvidenciaModal(prev => ({ ...prev, open: false }))}
        endpoint="/calidad/evidencia"
        tipo={evidenciaModal.tipo}
        title={evidenciaModal.title}
        subtitle={evidenciaModal.subtitle}
        accentColor="#f43f5e"
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={evidenciaModal.emps || empsSel}
        ejesSel={evidenciaModal.ejes || ejesSel}
        contSel={contSel}
        excluirVars={excludedVars}
      />

      <VariableDetalleModal
        isOpen={varDetalleModal.open}
        onClose={() => setVarDetalleModal(prev => ({ ...prev, open: false }))}
        variable={varDetalleModal.variable}
        modulo="calidad"
        title={varDetalleModal.title}
        subtitle={varDetalleModal.subtitle}
        accentColor={varDetalleModal.color}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={empsSel}
        ejesSel={ejesSel}
        contSel={contSel}
        onOpenEvidencia={(ev) => setEvidenciaModal({
          open: true,
          tipo: ev.tipo,
          title: ev.title,
          subtitle: ev.subtitle,
          emps: ev.emps,
          ejes: ev.ejes,
        })}
      />

    </div>
  );
};

export default Calidad;
