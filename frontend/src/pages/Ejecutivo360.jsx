import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import { exportEjecutivo360Pdf } from '../utils/ejecutivo360Pdf';
import { SERVER_URL } from '../utils/apiUrl';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  ReferenceLine,
  ReferenceArea,
  LabelList,
  Cell,
  Legend,
} from 'recharts';

const api = axios.create({ baseURL: SERVER_URL });

const CAL_META = {
  SALUDO: { name: 'Saludo Protocolar', fase: 'Fase 1: Apertura & Legal', faseId: '1', icon: '👋', color: '#0ea5e9', applies: 'CI·CD·CP', desc: 'Saludo cordial inicial ("buenos días/tardes", "hola") al iniciar el contacto.' },
  PRESENTACION: { name: 'Presentación Ejecutivo', fase: 'Fase 1: Apertura & Legal', faseId: '1', icon: '👨‍💼', color: '#38bdf8', applies: 'CI·CD·CP', desc: 'El ejecutivo se identifica con su nombre y/o apellido al cliente.' },
  EMPEX: { name: 'Empresa / Mandante', fase: 'Fase 1: Apertura & Legal', faseId: '1', icon: '🏢', color: '#0284c7', applies: 'CI·CD·CP', desc: 'Menciona explícitamente la empresa acreedora o mandante de la deuda.' },
  ENCARGO: { name: 'Empresa Externa', fase: 'Fase 1: Apertura & Legal', faseId: '1', icon: '🏛️', color: '#2563eb', applies: 'CI·CD·CP', desc: 'Indica el nombre de la empresa de cobranza externa que realiza la gestión.' },
  GRABADO: { name: 'Aviso de Grabación', fase: 'Fase 1: Apertura & Legal', faseId: '1', icon: '🎙️', color: '#6366f1', applies: 'CD·CP', desc: 'Informa al inicio de la llamada que la conversación está siendo grabada.' },
  TITULAR: { name: 'Validación Titular', fase: 'Fase 2: Contacto & Trato', faseId: '2', icon: '👤', color: '#10b981', applies: 'CI·CD·CP', desc: 'Valida identidad del interlocutor (nombre completo, RUT o confirmación de titular).' },
  FAMILIAR: { name: 'Indagación Familiar', fase: 'Fase 2: Contacto & Trato', faseId: '2', icon: '👥', color: '#34d399', applies: 'CI', desc: 'En contacto con tercero, consulta vínculo o relación con el titular sin revelar deuda.' },
  CORDIALIDAD: { name: 'Trato Cordial', fase: 'Fase 2: Contacto & Trato', faseId: '2', icon: '🤝', color: '#14b8a6', applies: 'CI·CD·CP', desc: 'Mantiene trato respetuoso y cortés ("por favor", "muchas gracias", "disculpe").' },
  RECADO: { name: 'Recado Estructurado', fase: 'Fase 2: Contacto & Trato', faseId: '2', icon: '📝', color: '#059669', applies: 'CI', desc: 'Deja mensaje claro solicitando que el titular devuelva el llamado con teléfono/horario.' },
  INFORMACION: { name: 'Información de Deuda', fase: 'Fase 3: Negociación', faseId: '3', icon: '💳', color: '#f59e0b', applies: 'CD·CP', desc: 'Entrega detalle concreto de la deuda: monto, cuotas, días de mora o producto.' },
  MOTIVO: { name: 'Indagación Motivo', fase: 'Fase 3: Negociación', faseId: '3', icon: '🔎', color: '#fbbf24', applies: 'CD·CP', desc: 'Consulta activamente la razón o dificultad por la cual no se ha podido pagar.' },
  OFERTA: { name: 'Oferta de Solución', fase: 'Fase 3: Negociación', faseId: '3', icon: '💡', color: '#f97316', applies: 'CD·CP', desc: 'Propone alternativa de regularización (abono, repactación, descuento o cuota).' },
  CANALES: { name: 'Canales de Pago', fase: 'Fase 3: Negociación', faseId: '3', icon: '🌐', color: '#fb923c', applies: 'CD·CP', desc: 'Indica dónde o cómo pagar (sucursal, portal web, transferencia, Servipag, etc.).' },
  COPA: { name: 'Compromiso Pago (COPA)', fase: 'Fase 4: Cierre & Acuerdos', faseId: '4', icon: '✅', color: '#a855f7', applies: 'CP', desc: 'Confirma y recapitula monto, fecha exacta y medio de pago del compromiso.' },
  DUDAS: { name: 'Cierre de Dudas', fase: 'Fase 4: Cierre & Acuerdos', faseId: '4', icon: '❓', color: '#c084fc', applies: 'CP', desc: 'Consulta si el cliente tiene alguna duda adicional antes de finalizar.' },
  CIERRE: { name: 'Despedida Formal', fase: 'Fase 4: Cierre & Acuerdos', faseId: '4', icon: '🏁', color: '#8b5cf6', applies: 'CI·CD·CP', desc: 'Realiza despedida formal y cordial al término de la llamada.' },
};

const RISK_META = {
  INSULTO: { name: 'Hostilidad y Groserías', icon: '🤬', color: '#f43f5e', sev: 'CRÍTICA', desc: 'Insultos, garabatos o agresividad verbal hacia o desde el interlocutor.' },
  RECLAMO: { name: 'Amenaza SERNAC / Reclamo', icon: '⚖️', color: '#ef4444', sev: 'ALTA', desc: 'Escalamiento regulatorio (SERNAC, CMF), denuncias o exigencia de cese.' },
  INCUMPLIMIENTO: { name: 'Vulneración Ley Cobranza', icon: '🚫', color: '#fb7185', sev: 'CRÍTICA', desc: 'Revelación de deuda o monto en Contacto Indirecto (terceros).' },
  EQUIVOCADO: { name: 'Número Equivocado', icon: '📵', color: '#f59e0b', sev: 'MEDIA', desc: 'Número reasignado, chip nuevo o titular desconocido en ese teléfono.' },
  'YA PAGO': { name: 'Cliente Ya Pagó', icon: '💳', color: '#38bdf8', sev: 'MEDIA', desc: 'Acreditación de pago o transferencia previa que requiere conciliación.' },
};

const MOT_META = {
  CESANTE: { name: 'Cesantía / Sin Empleo', icon: '💼', color: '#f59e0b', desc: 'Titular declara pérdida de empleo, término de contrato, finiquito o falta de fuente laboral.' },
  ILIQUIDEZ: { name: 'Falta Liquidez / Espera Sueldo', icon: '⏳', color: '#fbbf24', desc: 'Falta temporal de caja o espera de fecha de sueldo, quincena o depósito para abonar.' },
  SOBREENDEUDADO: { name: 'Sobreendeudamiento', icon: '💳', color: '#f97316', desc: 'Carga de múltiples deudas o prioridad en gastos básicos del hogar que impiden pagar.' },
  ENFERMEDAD: { name: 'Enfermedad / Salud', icon: '⚠️', color: '#fb7185', desc: 'Licencia médica, hospitalización o problema de salud propio o de un familiar cercano.' },
  DESCONOCE: { name: 'Desconoce Deuda', icon: '❓', color: '#38bdf8', desc: 'El interlocutor niega haber contratado el producto, el monto o la vigencia de la deuda.' },
  SINIESTRO: { name: 'Siniestro / Robo', icon: '🚨', color: '#ef4444', desc: 'Robo, hurto, fraude, accidente o pérdida del bien asociado a la obligación.' },
  'FUERA PAIS': { name: 'Fuera del País', icon: '🌐', color: '#22d3ee', desc: 'Estadía temporal o residencia en el extranjero que dificulta la regularización.' },
  OLVIDO: { name: 'Olvido / Boleta', icon: '📅', color: '#a855f7', desc: 'Descuido de fecha de vencimiento o falta de recepción de la boleta/estado de cuenta.' },
  FALLECIDO: { name: 'Fallecimiento', icon: '📜', color: '#94a3b8', desc: 'Se informa el fallecimiento del titular de la deuda.' },
  CATASTROFE: { name: 'Catástrofe / Emergencia', icon: '🔥', color: '#6366f1', desc: 'Afectación por incendio, terremoto, temporal u otra emergencia mayor.' },
  'NO QUIERE': { name: 'Renuencia / No Quiere', icon: '🚫', color: '#f43f5e', desc: 'Negativa directa y explícita a pagar sin manifestar incapacidad económica.' },
};

const EMO_META = {
  ALIVIO: { name: 'Alivio', tipo: 'Positiva', color: '#10b981', desc: 'Expresiones de tranquilidad o alivio del cliente tras recibir una solución clara.' },
  COLABORACION: { name: 'Colaboración Cliente', tipo: 'Positiva', color: '#34d399', desc: 'Disposición activa del cliente para escuchar opciones, entregar datos y avanzar.' },
  EMPATIA_EJEC: { name: 'Empatía Ejecutivo', tipo: 'Positiva', color: '#22d3ee', desc: 'Validación emocional y tono comprensivo del ejecutivo frente a la situación del cliente.' },
  PREOCUPACION: { name: 'Preocupación', tipo: 'Tensión', color: '#f59e0b', desc: 'Inquietud declarada por intereses, cobranza, DICOM o impacto financiero.' },
  SATURACION: { name: 'Saturación Cobranza', tipo: 'Tensión', color: '#fb923c', desc: 'Molestia por insistencia de llamados o reiteración de contactos previos.' },
  ENOJO: { name: 'Enojo / Molestia', tipo: 'Tensión', color: '#ef4444', desc: 'Irritación, tono elevado o frustración manifiesta durante la llamada.' },
  EVASION: { name: 'Evasión / Resistencia', tipo: 'Tensión', color: '#a855f7', desc: 'Respuestas evasivas, postergación ambigua o intento de cortar sin acordar.' },
  TRISTEZA: { name: 'Tristeza / Afectación', tipo: 'Tensión', color: '#60a5fa', desc: 'Afectación anímica o emocional declarada por problemas personales/económicos.' },
  MIEDO: { name: 'Miedo / Temor Legal', tipo: 'Tensión', color: '#f472b6', desc: 'Temor frente a embargo, demanda judicial o consecuencias crediticias.' },
};

const IA_7_LABELS = [
  { key: 'p1', label: '1. Saludo y Presentación' },
  { key: 'p2', label: '2. Identificación Interlocutor' },
  { key: 'p3', label: '3. Aviso Ley Grabación' },
  { key: 'p4', label: '4. Info Deuda y Empresa' },
  { key: 'p5', label: '5. Indagación Motivo No Pago' },
  { key: 'p6', label: '6. Oferta y Canales de Pago' },
  { key: 'p7', label: '7. Cierre Formal y Compromiso' },
];

const formatDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return `${m}m ${String(r).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};

const PhaseRadialRing = ({ label, value, teamValue, color }) => {
  const r = 30;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(value || 0)));
  const offset = c - (pct / 100) * c;
  const diff = Number((pct - Number(teamValue || 0)).toFixed(1));
  return (
    <div className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl p-4 flex items-center gap-3.5 hover:border-white/25 transition-all">
      <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 76 76">
          <circle cx="38" cy="38" r={r} fill="none" stroke="#1e293b" strokeWidth="7" />
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-sm font-black font-mono text-white">{pct.toFixed(0)}%</span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-black text-white leading-snug">{label}</p>
        <p className="text-[11px] font-mono text-slate-400">
          Equipo: <b className="text-slate-200">{Number(teamValue || 0).toFixed(1)}%</b>
        </p>
        <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black font-mono border ${
          diff >= 0
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
            : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
        }`}>
          {diff >= 0 ? `+${diff}` : diff} pts vs eq.
        </span>
      </div>
    </div>
  );
};

const MiniCardHoverTip = ({ title, badge, desc }) => {
  if (!desc) return null;
  return (
    <div className="hidden group-hover:block absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 z-50 pointer-events-none bg-[#0B0F19]/95 border border-cyan-400/45 rounded-xl p-3 shadow-2xl backdrop-blur-xl text-left">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-black text-cyan-300 leading-tight">{title}</span>
        {badge && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">{badge}</span>}
      </div>
      <p className="text-[11px] text-slate-200 leading-relaxed">{desc}</p>
    </div>
  );
};

const DeltaPill = ({ diff, suffix = ' pts', invert = false }) => {
  if (diff === null || diff === undefined || Number.isNaN(Number(diff))) return null;
  const n = Number(diff);
  const good = invert ? n <= 0 : n >= 0;
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono border ${
      good
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
    }`}>
      {n > 0 ? `+${n.toFixed(1)}` : n.toFixed(1)}{suffix} vs eq.
    </span>
  );
};

const MiniEvolutionSparkline = ({ series = [], dataKey, color = '#22d3ee', unit = '%', gradId }) => {
  const validSeries = (series || []).filter((d) => d[dataKey] !== null && d[dataKey] !== undefined && Number.isFinite(Number(d[dataKey])));
  if (validSeries.length < 2) return null;
  const chartData = validSeries.map((d) => ({
    dia: `${String(d.fecha || '').slice(6, 8)}/${String(d.fecha || '').slice(4, 6)}`,
    val: Number(d[dataKey]),
  }));
  return (
    <div className="h-[38px] w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 2, left: 2, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.4} />
              <stop offset="95%" stopColor={color} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0]?.payload;
              return (
                <div className="bg-[#0B0F19]/95 border border-white/15 px-2 py-1 rounded-lg text-[10px] font-mono text-white shadow-xl">
                  <span className="text-slate-400 mr-1.5">{p.dia}:</span>
                  <b style={{ color }}>{unit === '' ? Math.round(p.val).toLocaleString('es-CL') : `${p.val}${unit}`}</b>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="val" stroke={color} strokeWidth={1.8} fill={`url(#${gradId})`} isAnimationActive={false} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

const ExecVsTeamBarChart = ({
  items = [],
  metaMap = {},
  domain = [0, 100],
  height = 260,
  bottomMargin = 45,
  getBarColor,
  isItemBetter,
  decimals = 0,
  refLines = [],
}) => {
  if (!items || !items.length) return null;
  const chartData = items.map((r) => ({ ...r, label: metaMap[r.key]?.name || r.key }));
  return (
    <div className="space-y-1.5">
      <div className="w-full bg-[#0B0F19]/60 rounded-2xl p-3 border border-white/5" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 10, left: -15, bottom: bottomMargin }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 9.5, fontWeight: 700 }} angle={-30} textAnchor="end" interval={0} />
            <YAxis domain={domain} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              cursor={{ fill: 'rgba(56, 189, 248, 0.06)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload || {};
                const execVal = Number(row.exec || 0);
                const teamVal = Number(row.team || 0);
                const diff = Number((execVal - teamVal).toFixed(decimals > 0 ? decimals : 1));
                const better = typeof isItemBetter === 'function' ? isItemBetter(row) : execVal >= teamVal;
                return (
                  <div className="bg-[#0B0F19]/95 border border-cyan-500/40 p-3 rounded-xl shadow-2xl backdrop-blur-xl min-w-[210px] space-y-1.5">
                    <p className="text-xs font-black text-cyan-300 leading-tight">{row.label}</p>
                    <div className="space-y-0.5 text-[11px] font-mono">
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-300">Ejecutivo:</span>
                        <b className="text-white">{execVal}%</b>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-300">Equipo:</span>
                        <b className="text-slate-200">{teamVal}%</b>
                      </div>
                      <div className="flex justify-between gap-4 pt-1 border-t border-white/10">
                        <span className="text-slate-400">Diferencia:</span>
                        <b className={better ? 'text-emerald-300' : 'text-rose-300'}>
                          {diff >= 0 ? `+${diff}` : diff} pts {better ? '▲' : '▼'}
                        </b>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            {refLines.map((rl) => (
              <ReferenceLine key={rl.y} y={rl.y} stroke={rl.stroke} strokeDasharray="3 3" />
            ))}
            <Bar dataKey="exec" name="exec" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false}>
              {chartData.map((entry) => (
                <Cell key={entry.key} fill={typeof getBarColor === 'function' ? getBarColor(entry) : '#38bdf8'} />
              ))}
              <LabelList
                dataKey="exec"
                content={(props) => {
                  const { x, y, width, value, index } = props;
                  const item = chartData[index];
                  if (!item || x === undefined || y === undefined) return null;
                  const isAbove = Number(item.exec || 0) >= Number(item.team || 0);
                  const better = typeof isItemBetter === 'function' ? isItemBetter(item) : isAbove;
                  const cx = x + width / 2;
                  const numTxt = decimals > 0 ? Number(value || 0).toFixed(decimals) : Math.round(Number(value || 0));
                  return (
                    <g>
                      <text
                        x={cx}
                        y={Math.max(10, y - 13)}
                        textAnchor="middle"
                        fill={better ? '#34d399' : '#fb7185'}
                        fontSize={9}
                        fontWeight={900}
                      >
                        {isAbove ? '▲' : '▼'}
                      </text>
                      <text
                        x={cx}
                        y={Math.max(19, y - 4)}
                        textAnchor="middle"
                        fill="#f8fafc"
                        fontSize={9}
                        fontWeight={800}
                        fontFamily="monospace"
                      >
                        {numTxt}%
                      </text>
                    </g>
                  );
                }}
              />
            </Bar>
            <Bar dataKey="team" name="team" fill="#64748b" radius={[6, 6, 0, 0]} maxBarSize={12} opacity={0.5} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-4 text-[10px] font-bold text-slate-400">
        <span className="inline-flex items-center gap-1 text-emerald-300">▲/▼ Verde = Mejor que equipo</span>
        <span className="inline-flex items-center gap-1 text-rose-300">▲/▼ Rojo = Peor que equipo</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-500/60 inline-block" /> Barra gris = Equipo</span>
      </div>
    </div>
  );
};

export default function Ejecutivo360({
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const [sectionTab, setSectionTab] = useState('global'); // 'global' | 'calidad' | 'riesgo' | 'motivos' | 'emocional' | 'ppm' | 'carteras'
  const [ejecutivosList, setEjecutivosList] = useState([]);
  const [selectedExec, setSelectedExec] = useState('');
  const [searchExec, setSearchExec] = useState('');
  const [execSortOrder, setExecSortOrder] = useState('qa_asc'); // 'qa_asc' | 'qa_desc'
  const [execStatusFilter, setExecStatusFilter] = useState('todos'); // 'todos' | 'critico' | 'atencion' | 'optimo'
  const [data, setData] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [histVis, setHistVis] = useState({
    calidad: true, copa: true, ppm: true, riesgo: true, motivos: true, balance: true,
  });
  const [copyToast, setCopyToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [coachingModalOpen, setCoachingModalOpen] = useState(false);
  const [coachingDraft, setCoachingDraft] = useState('');

  const kpisRef = useRef(null);
  const coachingRef = useRef(null);
  const evolucionRef = useRef(null);
  const calidadRef = useRef(null);
  const riesgoRef = useRef(null);
  const motivosRef = useRef(null);
  const emocionalRef = useRef(null);
  const ppmRef = useRef(null);
  const carterasRef = useRef(null);
  const [evidenciaModal, setEvidenciaModal] = useState({
    open: false,
    endpoint: '/calidad/evidencia',
    tipo: 'FINAL',
    title: '',
    subtitle: '',
    accentColor: '#38bdf8',
  });

  useEffect(() => {
    let mounted = true;
    const loadExecs = async () => {
      setLoadingList(true);
      try {
        const params = {};
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsSel.length > 0) params.empresas = empsSel.join(',');
        if (contSel.length > 0) params.contactos = contSel.join(',');

        const res = await api.get('/ejecutivo360/ejecutivos', { params });
        if (!mounted) return;
        const rows = res.data || [];
        setEjecutivosList(rows);

        if (ejesSel.length > 0 && rows.some((r) => r.nombre === ejesSel[0])) {
          setSelectedExec(ejesSel[0]);
        } else if (rows.length > 0 && !rows.some((r) => r.nombre === selectedExec)) {
          setSelectedExec(rows[0].nombre);
        }
      } catch (e) {
        console.error('Error cargando ejecutivos 360:', e);
      } finally {
        if (mounted) setLoadingList(false);
      }
    };
    loadExecs();
    return () => { mounted = false; };
  }, [fechaInicio, fechaFin, empsSel, contSel, ejesSel]);

  useEffect(() => {
    if (!selectedExec) return;
    let mounted = true;
    const load360 = async () => {
      setLoadingData(true);
      try {
        const params = { ejecutivo: selectedExec };
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsSel.length > 0) params.empresas = empsSel.join(',');
        if (contSel.length > 0) params.contactos = contSel.join(',');

        const res = await api.get('/ejecutivo360', { params });
        if (mounted) setData(res.data);
      } catch (e) {
        console.error('Error cargando ficha 360:', e);
        if (mounted) setData(null);
      } finally {
        if (mounted) setLoadingData(false);
      }
    };
    load360();
    return () => { mounted = false; };
  }, [selectedExec, fechaInicio, fechaFin, empsSel, contSel]);

  const execRosterCounts = useMemo(() => {
    const base = ejesSel.length > 0
      ? ejecutivosList.filter((e) => ejesSel.includes(e.nombre))
      : ejecutivosList;
    return {
      total: base.length,
      critico: base.filter((e) => Number(e.calidad || 0) < 65).length,
      atencion: base.filter((e) => Number(e.calidad || 0) >= 65 && Number(e.calidad || 0) < 85).length,
      optimo: base.filter((e) => Number(e.calidad || 0) >= 85).length,
    };
  }, [ejecutivosList, ejesSel]);

  const filteredExecOptions = useMemo(() => {
    const q = searchExec.trim().toLowerCase();
    let list = ejesSel.length > 0
      ? ejecutivosList.filter((e) => ejesSel.includes(e.nombre))
      : [...ejecutivosList];

    if (q) {
      list = list.filter((e) => e.nombre.toLowerCase().includes(q));
    }
    if (execStatusFilter === 'critico') {
      list = list.filter((e) => Number(e.calidad || 0) < 65);
    } else if (execStatusFilter === 'atencion') {
      list = list.filter((e) => Number(e.calidad || 0) >= 65 && Number(e.calidad || 0) < 85);
    } else if (execStatusFilter === 'optimo') {
      list = list.filter((e) => Number(e.calidad || 0) >= 85);
    }

    list.sort((a, b) => {
      const qaDiff = Number(a.calidad || 0) - Number(b.calidad || 0);
      if (qaDiff !== 0) return execSortOrder === 'qa_asc' ? qaDiff : -qaDiff;
      return Number(b.gestiones || 0) - Number(a.gestiones || 0);
    });
    return list;
  }, [ejecutivosList, ejesSel, searchExec, execStatusFilter, execSortOrder]);

  const coachingPlan = useMemo(() => {
    if (!data?.calidad_16) return { fortalezas: [], brechas: [] };
    const valid = data.calidad_16.filter((x) => x.exec > 0 || x.team > 0);
    return {
      fortalezas: [...valid].sort((a, b) => (b.diff - a.diff) || (b.exec - a.exec)).slice(0, 4),
      brechas: [...valid].sort((a, b) => (a.exec - b.exec) || (a.diff - b.diff)).slice(0, 4),
    };
  }, [data]);

  const handleExportCsv = useCallback(() => {
    if (!data) return;
    const k = data.kpis;
    const rows = [
      ['Seccion', 'Indicador', 'Ejecutivo', 'Equipo', 'Diferencia'],
      ['Global', 'Gestiones Totales', k.total_gestiones, '-', '-'],
      ['Global', 'CI / CD / CP', `${k.ci} / ${k.cd} / ${k.cp}`, '-', '-'],
      ['Calidad', 'Calidad QA Final (%)', `${k.calidad_final}%`, `${k.calidad_team}%`, `${(k.calidad_final - k.calidad_team).toFixed(1)}`],
      ['Calidad', 'Nota Justa Hasta Corte (%)', `${k.nota_justa_pct}%`, '-', '-'],
      ['Calidad', 'Compromiso COPA (%)', `${k.copa}%`, `${k.copa_team}%`, `${(k.copa - k.copa_team).toFixed(1)}`],
      ['Riesgo', 'Exposicion Riesgo (%)', `${k.riesgo_pct}%`, `${k.riesgo_team}%`, `${(k.riesgo_pct - k.riesgo_team).toFixed(2)}`],
      ['Motivos', 'Incidencia Motivos CD+CP (%)', `${k.motivos_pct}%`, `${k.motivos_team}%`, `${(k.motivos_pct - k.motivos_team).toFixed(1)}`],
      ['PPM', 'Ritmo Promedio (PPM)', k.ppm_prom, k.ppm_team, `${k.ppm_prom - k.ppm_team}`],
      ['Emocional', 'Contencion Empatica (%)', `${k.contencion_pct ?? 0}%`, `${k.contencion_team ?? 0}%`, '-'],
      ['Emocional', 'Balance Neto Emocional', k.balance_neto, '-', '-'],
      ...data.calidad_16.map((c) => ['Calidad_Protocolo', CAL_META[c.key]?.name || c.key, `${c.exec}%`, `${c.team}%`, c.diff]),
      ...data.riesgo.map((r) => ['Riesgo_Dimension', RISK_META[r.key]?.name || r.key, `${r.exec}%`, `${r.team}%`, r.diff]),
      ...data.motivos.map((m) => ['Motivo_No_Pago', MOT_META[m.key]?.name || m.key, `${m.exec}%`, `${m.team}%`, m.diff]),
      ...data.emocional.map((e) => ['Emocional_Senal', EMO_META[e.key]?.name || e.key, `${e.exec}%`, `${e.team}%`, e.diff]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_Ficha360_${data.ejecutivo.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [data]);

  const buildCoachingText = useCallback(() => {
    if (!data) return '';
    const k = data.kpis;
    return [
      `FICHA 360° COACHING EJECUTIVO — ${data.ejecutivo}`,
      `Rank Calidad: #${data.ranking?.calidad_pos || '—'} de ${data.ranking?.total_ejecutivos || '—'} · Gestiones: ${k.total_gestiones.toLocaleString('es-CL')} (CI ${k.ci} / CD ${k.cd} / CP ${k.cp})`,
      ``,
      `INDICADORES VS EQUIPO:`,
      `• Calidad QA: ${k.calidad_final}% (Eq. ${k.calidad_team}%) | Nota Justa: ${k.nota_justa_pct}%`,
      `• COPA (CP): ${k.copa}% (Eq. ${k.copa_team}%)`,
      `• Riesgo Global: ${k.riesgo_pct}% (Eq. ${k.riesgo_team}%)`,
      `• Ritmo PPM: ${k.ppm_prom} (Eq. ${k.ppm_team}) | Corte Abrupto: ${k.corte_abrupto_pct}%`,
      `• Contención Empática: ${k.contencion_pct ?? '—'}% (Eq. ${k.contencion_team ?? '—'}%) | Balance Neto: ${k.balance_neto}`,
      ``,
      `FORTALEZAS DESTACADAS:`,
      ...coachingPlan.fortalezas.map((f) => `  + ${CAL_META[f.key]?.name || f.key}: ${f.exec}% (${f.diff >= 0 ? '+' : ''}${f.diff} pts vs eq.)`),
      ``,
      `BRECHAS PRIORITARIAS A TRABAJAR:`,
      ...coachingPlan.brechas.map((b) => `  - ${CAL_META[b.key]?.name || b.key}: ${b.exec}% (${b.diff >= 0 ? '+' : ''}${b.diff} pts vs eq.)`),
      ``,
      `COMPROMISOS DE COACHING (completar en reunión 1-a-1):`,
      `  1. `,
      `  2. `,
    ].join('\n');
  }, [data, coachingPlan]);

  const handleOpenCoachingModal = useCallback(() => {
    setCoachingDraft(buildCoachingText());
    setCoachingModalOpen(true);
  }, [buildCoachingText]);

  const handleCopyCoaching = useCallback((customText) => {
    const txt = typeof customText === 'string' && customText.trim() ? customText : buildCoachingText();
    if (!txt) return;
    navigator.clipboard?.writeText(txt);
    setCopyToast(true);
    setTimeout(() => setCopyToast(false), 2600);
  }, [buildCoachingText]);

  const handleExportPdf = useCallback(async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    const prevTab = sectionTab;
    try {
      if (prevTab !== 'global') {
        setSectionTab('global');
        await new Promise((r) => setTimeout(r, 550));
      }
      const k = data.kpis;
      const periodoTxt = fechaInicio && fechaFin ? `${fechaInicio} al ${fechaFin}` : 'Histórico Completo';
      const metaItems = [
        ['Ejecutivo Auditado', data.ejecutivo],
        ['Período Analizado', periodoTxt],
        ['Rank en Equipo', `#${data.ranking?.calidad_pos || '—'} Calidad / #${data.ranking?.volumen_pos || '—'} Volumen (${data.ranking?.total_ejecutivos || '—'} ejec.)`],
        ['Volumen & Mix', `${k.total_gestiones.toLocaleString('es-CL')} gestiones (CI ${k.ci} · CD ${k.cd} · CP ${k.cp})`],
        ['Calidad QA & COPA', `QA ${k.calidad_final}% (Justa ${k.nota_justa_pct}%) · COPA ${k.copa}%`],
        ['Riesgo, Ritmo & Clima', `Riesgo ${k.riesgo_pct}% · ${k.ppm_prom} PPM · Contención ${k.contencion_pct ?? '—'}%`],
      ];

      await exportEjecutivo360Pdf({
        ejecutivo: data.ejecutivo,
        metaItems,
        refs: {
          kpisRef,
          coachingRef,
          evolucionRef,
          calidadRef,
          riesgoRef,
          motivosRef,
          emocionalRef,
          ppmRef,
          carterasRef,
        },
      });
    } finally {
      if (prevTab !== 'global') {
        setSectionTab(prevTab);
      }
      setExportingPdf(false);
    }
  }, [data, exportingPdf, sectionTab, fechaInicio, fechaFin]);

  const k = data?.kpis;

  const modalEjesSel = useMemo(
    () => (selectedExec ? [selectedExec] : ejesSel),
    [selectedExec, ejesSel]
  );

  const tabs = [
    { id: 'global', icon: '📊', label: 'Visión 360°' },
    { id: 'calidad', icon: '🎯', label: 'Calidad (16)' },
    { id: 'riesgo', icon: '🚨', label: 'Riesgo (5)' },
    { id: 'motivos', icon: '💰', label: 'Motivos (11)' },
    { id: 'emocional', icon: '🎭', label: 'Emocional' },
    { id: 'ppm', icon: '⏱️', label: 'PPM & Corte' },
    { id: 'carteras', icon: '🧠', label: 'Carteras & IA' },
  ];

  const showSection = (id) => sectionTab === 'global' || sectionTab === id;

  return (
    <div className="space-y-6 font-['Montserrat'] text-white pb-14">
      {/* HEADER PRINCIPAL DEL MÓDULO (ESTILO CALIDAD / RIESGO) */}
      <div className="bg-[#141d2f]/90 backdrop-blur-md p-5 sm:p-6 rounded-3xl border border-white/10 shadow-2xl space-y-5">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
              <AppleEmoji emoji="👨‍💼" className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                  Expediente 360° Integral
                </span>
                {data?.ranking?.calidad_pos && (
                  <span className="text-[10px] font-black font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                    Rank Calidad #{data.ranking.calidad_pos} de {data.ranking.total_ejecutivos}
                  </span>
                )}
                {data?.ranking?.volumen_pos && (
                  <span className="text-[10px] font-black font-mono px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/35">
                    Rank Volumen #{data.ranking.volumen_pos} de {data.ranking.total_ejecutivos}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                {selectedExec || 'Selecciona un Ejecutivo'}
              </h2>
              {k && (
                <p className="text-xs text-slate-400">
                  <b className="text-white">{k.total_gestiones.toLocaleString('es-CL')}</b> gestiones auditadas ·
                  Sustantivas (&ge;30s): <b className="text-cyan-300">{k.sustantivas_pct}%</b> ·
                  Duración prom: <b className="text-white">{formatDur(k.dur_prom_seg)}</b> ·
                  Total hablado: <b className="text-white">{formatDur(k.dur_total_seg)}</b>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!selectedExec}
              onClick={() => setEvidenciaModal({
                open: true,
                endpoint: '/calidad/evidencia',
                tipo: 'FINAL',
                title: `Incumplimientos de Calidad — ${selectedExec}`,
                subtitle: 'Llamadas donde el ejecutivo omitió algún protocolo obligatorio aplicable',
                accentColor: '#38bdf8',
              })}
              className="flex items-center gap-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/40 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji="🔍" className="w-3.5 h-3.5" />
              <span>Incumplimientos</span>
            </button>
            <button
              type="button"
              disabled={!selectedExec}
              onClick={() => setEvidenciaModal({
                open: true,
                endpoint: '/riesgo/evidencia',
                tipo: 'FINAL',
                title: `Alertas de Riesgo — ${selectedExec}`,
                subtitle: 'Llamadas con groserías, reclamos SERNAC, vulneración de ley o ya pagó',
                accentColor: '#ef4444',
              })}
              className="flex items-center gap-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji="🚨" className="w-3.5 h-3.5" />
              <span>Alertas Riesgo</span>
            </button>
            <button
              type="button"
              disabled={!data}
              onClick={handleOpenCoachingModal}
              title="Generar, editar y copiar pauta de feedback 1-a-1 (Fortalezas, Brechas y KPIs vs Equipo)"
              className="flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji="📋" className="w-3.5 h-3.5" />
              <span>Pauta Coaching</span>
            </button>
            <button
              type="button"
              disabled={!data}
              onClick={handleExportCsv}
              title="Descargar ficha completa en CSV"
              className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-emerald-500/50 text-gray-300 hover:text-white border border-white/10 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={!data || exportingPdf}
              onClick={handleExportPdf}
              title="Descargar infografía visual completa de los 7 módulos en PDF (Tema Oscuro Brain)"
              className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-200 border border-cyan-400/40 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji={exportingPdf ? '⏳' : '📑'} className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'Generando Infografía...' : 'Infografía PDF'}</span>
            </button>
          </div>
        </div>

        {/* Roster Visual de Ejecutivos Ordenado por Nota QA con Semáforo */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchExec}
                onChange={(e) => setSearchExec(e.target.value)}
                placeholder="Buscar ejecutivo..."
                className="w-full sm:w-56 bg-[#0B0F19] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 outline-none"
              />
              <div className="bg-[#0B0F19] p-1 rounded-xl border border-white/10 inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setExecSortOrder('qa_asc')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                    execSortOrder === 'qa_asc'
                      ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Peor → Mejor QA
                </button>
                <button
                  type="button"
                  onClick={() => setExecSortOrder('qa_desc')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                    execSortOrder === 'qa_desc'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mejor → Peor QA
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'todos', label: `Todos (${execRosterCounts.total})`, activeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
                { id: 'critico', label: `Críticos <65% (${execRosterCounts.critico})`, dot: 'bg-rose-500', activeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/50' },
                { id: 'atencion', label: `Atención 65-84% (${execRosterCounts.atencion})`, dot: 'bg-amber-400', activeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
                { id: 'optimo', label: `Óptimos >=85% (${execRosterCounts.optimo})`, dot: 'bg-emerald-400', activeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExecStatusFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    execStatusFilter === f.id
                      ? f.activeCls
                      : 'bg-[#0B0F19]/80 text-slate-400 border-white/10 hover:text-white'
                  }`}
                >
                  {f.dot && <span className={`w-2 h-2 rounded-full ${f.dot}`} />}
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {loadingList ? (
              <div className="col-span-full py-6 text-center text-xs text-cyan-300 animate-pulse">
                Cargando ejecutivos ordenados por nota de calidad...
              </div>
            ) : filteredExecOptions.length === 0 ? (
              <div className="col-span-full py-6 text-center text-xs text-slate-400">
                No hay ejecutivos disponibles con los filtros seleccionados.
              </div>
            ) : (
              filteredExecOptions.map((e, idx) => {
                const qa = Number(e.calidad || 0);
                const risk = Number(e.riesgo || 0);
                const isSelected = selectedExec === e.nombre;
                const isCrit = qa < 65;
                const isWarn = qa >= 65 && qa < 85;

                const toneCls = isCrit
                  ? 'bg-rose-500/[0.08] border-rose-500/35 hover:border-rose-400/65'
                  : isWarn
                  ? 'bg-amber-500/[0.08] border-amber-500/35 hover:border-amber-400/65'
                  : 'bg-emerald-500/[0.08] border-emerald-500/35 hover:border-emerald-400/65';

                const qaColor = isCrit ? 'text-rose-300' : isWarn ? 'text-amber-300' : 'text-emerald-300';
                const dotColor = isCrit ? 'bg-rose-500' : isWarn ? 'bg-amber-400' : 'bg-emerald-400';

                return (
                  <button
                    key={e.nombre}
                    type="button"
                    onClick={() => setSelectedExec(e.nombre)}
                    className={`text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${toneCls} ${
                      isSelected ? 'ring-2 ring-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.22)]' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                        <span className="text-[10px] font-mono font-black text-slate-400">#{idx + 1}</span>
                        <span className="text-xs font-black text-white leading-snug whitespace-normal break-words">
                          {e.nombre}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span>{Number(e.gestiones).toLocaleString('es-CL')} gest.</span>
                        <span>COPA <b className="text-slate-200">{e.copa ?? 0}%</b></span>
                        <span className={risk >= 5 ? 'text-rose-300 font-bold' : ''}>
                          Riesgo {risk}%
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-lg font-black font-mono leading-none ${qaColor}`}>
                        {qa.toFixed(1)}%
                      </div>
                      <div className="text-[9px] font-black uppercase text-slate-400 mt-0.5">
                        {isCrit ? 'Coachear' : isWarn ? 'Atención' : 'Óptimo'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Barra de Secciones por Módulo */}
        <div className="flex flex-wrap gap-1.5 pt-2">
          {tabs.map((t) => {
            const active = sectionTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSectionTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
                  active
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border-cyan-400/60 shadow-lg shadow-cyan-500/20'
                    : 'bg-[#0B0F19]/80 text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                }`}
              >
                <AppleEmoji emoji={t.icon} className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loadingData || !data ? (
        <div className="py-24 text-center text-xs font-black uppercase tracking-widest text-cyan-300 animate-pulse bg-[#141d2f]/70 rounded-3xl border border-white/10">
          {loadingData ? 'Consolidando los 7 módulos en la Ficha 360°...' : 'Sin datos para los filtros seleccionados.'}
        </div>
      ) : (
        <>
          {/* KPIs MAESTROS TRANSVERSALES (SIEMPRE VISIBLES) */}
          <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#141d2f]/90 border border-white/10 rounded-3xl p-5 space-y-2 shadow-xl flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Volumen &amp; Contactabilidad</span>
                  <AppleEmoji emoji="📞" className="w-4 h-4" />
                </div>
                <p className="text-3xl font-black font-mono text-white">{k.total_gestiones.toLocaleString('es-CL')}</p>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">CI {k.ci}</span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">CD {k.cd}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">CP {k.cp}</span>
                </div>
              </div>
              <MiniEvolutionSparkline series={data.evolucion} dataKey="gestiones" color="#38bdf8" unit="" gradId="e360-vol" />
            </div>

            <div className="bg-[#141d2f]/90 border border-cyan-500/30 rounded-3xl p-5 space-y-2 shadow-xl flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-300">Calidad QA &amp; Nota Justa</span>
                  <AppleEmoji emoji="🎯" className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2.5">
                  <p className="text-3xl font-black font-mono text-cyan-300">{k.calidad_final}%</p>
                  <span className="text-xs font-mono text-slate-400">/ Justa <b className="text-white">{k.nota_justa_pct}%</b></span>
                </div>
                <DeltaPill diff={k.calidad_final - k.calidad_team} />
              </div>
              <MiniEvolutionSparkline series={data.evolucion} dataKey="calidad" color="#22d3ee" unit="%" gradId="e360-cal" />
            </div>

            <div className="bg-[#141d2f]/90 border border-emerald-500/30 rounded-3xl p-5 space-y-2 shadow-xl flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">Efectividad COPA (CP)</span>
                  <AppleEmoji emoji="✅" className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2.5">
                  <p className="text-3xl font-black font-mono text-emerald-300">{k.copa}%</p>
                  <span className="text-xs font-mono text-slate-400">Corte abrupto <b className="text-amber-300">{k.corte_abrupto_pct}%</b></span>
                </div>
                <DeltaPill diff={k.copa - k.copa_team} />
              </div>
              <MiniEvolutionSparkline series={data.evolucion} dataKey="copa" color="#10b981" unit="%" gradId="e360-copa" />
            </div>

            <div className="bg-[#141d2f]/90 border border-rose-500/30 rounded-3xl p-5 space-y-2 shadow-xl flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">Riesgo, Ritmo &amp; Clima</span>
                  <AppleEmoji emoji="🚨" className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-3">
                  <p className="text-3xl font-black font-mono text-rose-300">{k.riesgo_pct}%</p>
                  <span className="text-xs font-mono text-amber-300">{k.ppm_prom} PPM</span>
                  <span className="text-xs font-mono text-pink-300">Cont. {k.contencion_pct ?? '—'}%</span>
                </div>
                <DeltaPill diff={k.riesgo_pct - k.riesgo_team} suffix="%" invert />
              </div>
              <MiniEvolutionSparkline series={data.evolucion} dataKey="riesgo" color="#f43f5e" unit="%" gradId="e360-risk" />
            </div>
          </div>

          {/* SECCIÓN GLOBAL: DIAGNÓSTICO COACHING + EVOLUCIÓN HISTÓRICA */}
          {sectionTab === 'global' && (
            <div className="space-y-6">
              <div ref={coachingRef} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-emerald-500/[0.06] border border-emerald-500/30 rounded-3xl p-5 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                    <AppleEmoji emoji="🏆" className="w-4 h-4" /> Top Fortalezas del Ejecutivo vs Equipo
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {coachingPlan.fortalezas.map((f) => (
                      <div key={f.key} className="bg-[#0B0F19]/85 px-3.5 py-2.5 rounded-2xl border border-white/5 flex justify-between items-center gap-2">
                        <span className="text-xs font-bold text-white leading-snug">{CAL_META[f.key]?.name || f.key}</span>
                        <div className="text-right font-mono shrink-0">
                          <div className="text-sm font-black text-emerald-300">{f.exec}%</div>
                          <div className="text-[9px] text-emerald-400">{f.diff >= 0 ? `+${f.diff}` : f.diff} pts</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-rose-500/[0.06] border border-rose-500/30 rounded-3xl p-5 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-rose-300 flex items-center gap-2">
                    <AppleEmoji emoji="🎯" className="w-4 h-4" /> Brechas Prioritarias a Coachear
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {coachingPlan.brechas.map((b) => (
                      <div key={b.key} className="bg-[#0B0F19]/85 px-3.5 py-2.5 rounded-2xl border border-white/5 flex justify-between items-center gap-2">
                        <span className="text-xs font-bold text-white leading-snug">{CAL_META[b.key]?.name || b.key}</span>
                        <div className="text-right font-mono shrink-0">
                          <div className="text-sm font-black text-rose-300">{b.exec}%</div>
                          <div className="text-[9px] text-slate-400">Eq. {b.team}%</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {data.evolucion?.length > 0 && (() => {
                const top3Motivos = [...(data.motivos || [])]
                  .sort((a, b) => Number(b.exec || 0) - Number(a.exec || 0))
                  .slice(0, 3);
                const motColors = ['#f59e0b', '#fb923c', '#a855f7'];
                const histData = data.evolucion.map((d) => {
                  const row = {
                    ...d,
                    dia: `${String(d.fecha).slice(6, 8)}/${String(d.fecha).slice(4, 6)}`,
                  };
                  top3Motivos.forEach((m, idx) => {
                    row[`__M${idx}__`] = d[m.key] !== null && d[m.key] !== undefined ? Number(d[m.key]) : 0;
                  });
                  return row;
                });
                const toggleHist = (kName) => setHistVis((p) => ({ ...p, [kName]: !p[kName] }));

                return (
                  <div ref={evolucionRef} className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h4 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                          <AppleEmoji emoji="📈" className="w-4 h-4" /> Evolución Histórica Integral 360° (Multi-Escala Sincronizada)
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Dos paneles sincronizados por día para que escalas pequeñas (Riesgo %, Top 3 Motivos, Balance) no queden aplastadas por Calidad/PPM.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { id: 'calidad', label: 'Calidad %', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/50' },
                          { id: 'copa', label: 'COPA %', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
                          { id: 'ppm', label: 'PPM', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
                          { id: 'riesgo', label: 'Riesgo %', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/50' },
                          { id: 'motivos', label: 'Top 3 Motivos', cls: 'bg-orange-500/20 text-orange-200 border-orange-400/50' },
                          { id: 'balance', label: 'Bal. Emocional', cls: 'bg-pink-500/20 text-pink-200 border-pink-400/50' },
                        ].map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => toggleHist(b.id)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border cursor-pointer transition-all ${
                              histVis[b.id] ? b.cls : 'bg-[#0B0F19] text-slate-500 border-white/10'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                        <span className="text-[10px] font-mono text-slate-400 ml-1">{data.evolucion.length}d</span>
                      </div>
                    </div>

                    {/* Panel 1: Calidad %, COPA % (Eje Izq 0-100) + PPM (Eje Der) */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                        1. Desempeño Protocolar &amp; Ritmo (Calidad % / COPA % · Eje Der: PPM)
                      </div>
                      <div className="h-[210px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={histData} syncId="e360-hist" margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <ReferenceArea yAxisId="left" y1={85} y2={100} fill="#10b981" fillOpacity={0.07} />
                            <ReferenceArea yAxisId="left" y1={65} y2={85} fill="#f59e0b" fillOpacity={0.05} />
                            <ReferenceArea yAxisId="left" y1={0} y2={65} fill="#ef4444" fillOpacity={0.06} />
                            <XAxis dataKey="dia" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                            <YAxis yAxisId="left" domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                            <YAxis yAxisId="right" orientation="right" domain={['dataMin - 15', 'dataMax + 15']} tick={{ fill: '#fbbf24', fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#0B0F19', border: '1px solid #334155', borderRadius: 12, fontSize: 11, color: '#f8fafc' }}
                              labelStyle={{ color: '#38bdf8', fontWeight: 800, marginBottom: 4 }}
                              itemStyle={{ color: '#f8fafc', fontWeight: 700 }}
                            />
                            <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', paddingBottom: '4px' }} />
                            <ReferenceLine yAxisId="left" y={85} stroke="#10b981" strokeDasharray="3 3" />
                            <ReferenceLine yAxisId="left" y={65} stroke="#ef4444" strokeDasharray="3 3" />
                            {histVis.calidad && <Area yAxisId="left" type="monotone" dataKey="calidad" name="Calidad QA %" stroke="#38bdf8" fill="#38bdf824" strokeWidth={2.4} isAnimationActive={false} />}
                            {histVis.copa && <Line yAxisId="left" type="monotone" dataKey="copa" name="COPA %" stroke="#10b981" strokeWidth={2.2} dot={{ r: 2.5 }} isAnimationActive={false} />}
                            {histVis.ppm && <Line yAxisId="right" type="monotone" dataKey="ppm" name="PPM (Eje Der.)" stroke="#fbbf24" strokeWidth={2} strokeDasharray="4 2" dot={{ r: 2 }} isAnimationActive={false} />}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Panel 2: % Riesgos + Top 3 Motivos (Eje Izq) + Balance Emocional (Eje Der con 0) */}
                    <div className="space-y-1 pt-2 border-t border-white/10">
                      <div className="text-[10px] font-black uppercase tracking-wider text-rose-300">
                        2. Riesgo %, Top 3 Motivos ({top3Motivos.map((m) => MOT_META[m.key]?.name || m.key).join(' · ') || '—'}) &amp; Balance Emocional (Eje Der.)
                      </div>
                      <div className="h-[205px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={histData} syncId="e360-hist" margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis dataKey="dia" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                            <YAxis yAxisId="left" domain={[0, 'auto']} tick={{ fill: '#fda4af', fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                            <YAxis yAxisId="right" orientation="right" tick={{ fill: '#f472b6', fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#0B0F19', border: '1px solid #334155', borderRadius: 12, fontSize: 11, color: '#f8fafc' }}
                              labelStyle={{ color: '#38bdf8', fontWeight: 800, marginBottom: 4 }}
                              itemStyle={{ color: '#f8fafc', fontWeight: 700 }}
                            />
                            <Legend verticalAlign="top" wrapperStyle={{ fontSize: '10px', paddingBottom: '4px' }} />
                            <ReferenceLine yAxisId="right" y={0} stroke="#64748b" strokeDasharray="3 3" />
                            {histVis.motivos && top3Motivos.map((m, idx) => (
                              <Bar
                                key={m.key}
                                yAxisId="left"
                                dataKey={`__M${idx}__`}
                                stackId="mot"
                                name={MOT_META[m.key]?.name || m.key}
                                fill={motColors[idx % motColors.length]}
                                maxBarSize={16}
                                fillOpacity={0.78}
                                isAnimationActive={false}
                              />
                            ))}
                            {histVis.riesgo && <Line yAxisId="left" type="monotone" dataKey="riesgo" name="Riesgo %" stroke="#f43f5e" strokeWidth={2.5} dot={{ r: 3, fill: '#f43f5e' }} isAnimationActive={false} />}
                            {histVis.balance && <Line yAxisId="right" type="monotone" dataKey="balance_neto" name="Balance Emocional (Eje Der.)" stroke="#ec4899" strokeWidth={2.2} dot={{ r: 2.5, fill: '#ec4899' }} isAnimationActive={false} />}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* SECCIÓN MÓDULO 1: CALIDAD & 16 PROTOCOLOS */}
          {showSection('calidad') && (
            <div ref={calidadRef} className="bg-[#141d2f]/85 border border-purple-500/25 rounded-3xl p-5 sm:p-6 space-y-6 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-purple-300">Módulo Calidad</span>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="🎯" className="w-5 h-5" /> Pauta de Calidad: 4 Fases &amp; 16 Protocolos vs Equipo
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-xl bg-purple-500/15 border border-purple-500/35 text-xs font-black font-mono text-purple-200">
                  FINAL {k.calidad_final}% (Eq. {k.calidad_team}%)
                </span>
              </div>

              {/* 4 Radial Gauges por Fase */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {(data.fases || []).map((f, idx) => (
                  <PhaseRadialRing
                    key={f.id}
                    label={f.name}
                    value={f.exec}
                    teamValue={f.team}
                    color={['#0ea5e9', '#10b981', '#f59e0b', '#a855f7'][idx % 4]}
                  />
                ))}
              </div>

              {/* Matriz BarChart */}
              <ExecVsTeamBarChart
                items={data.calidad_16}
                metaMap={CAL_META}
                domain={[0, 100]}
                height={265}
                bottomMargin={45}
                refLines={[{ y: 85, stroke: '#10b981' }, { y: 65, stroke: '#ef4444' }]}
                getBarColor={(e) => (e.exec >= 85 ? '#10b981' : e.exec >= 65 ? '#f59e0b' : '#f43f5e')}
                isItemBetter={(e) => Number(e.exec || 0) >= Number(e.team || 0)}
              />

              {/* Tarjetas individuales 16 protocolos con botón Ver No Cumplen */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.calidad_16.map((v) => {
                  const meta = CAL_META[v.key] || { name: v.key, fase: 'Protocolo', icon: '📌', color: '#38bdf8', applies: 'CI·CD·CP' };
                  const opt = v.exec >= 85;
                  const warn = v.exec >= 65 && v.exec < 85;
                  const cardTone = opt
                    ? 'bg-emerald-500/[0.08] border-emerald-500/30'
                    : warn
                    ? 'bg-amber-500/[0.08] border-amber-500/30'
                    : 'bg-rose-500/[0.10] border-rose-500/35';
                  return (
                    <div key={v.key} className={`group relative hover:z-40 rounded-2xl border p-4 flex flex-col justify-between gap-3 ${cardTone}`}>
                      <MiniCardHoverTip title={meta.name} badge={meta.applies} desc={meta.desc} />
                      <div>
                        <div className="flex justify-between items-center gap-1 mb-2">
                          <span className="text-[9px] font-black uppercase text-slate-400">{meta.fase}</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[8px] font-mono text-slate-300">{meta.applies}</span>
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
                          <span className="text-xs font-black text-white leading-snug">{meta.name}</span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-2xl font-black font-mono text-white">{v.exec}%</span>
                          <DeltaPill diff={v.diff} />
                        </div>
                        <div className="w-full h-1.5 bg-[#0B0F19] rounded-full overflow-hidden mt-2">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, v.exec)}%`, backgroundColor: meta.color }} />
                        </div>
                        <div className="mt-1.5">
                          <MiniEvolutionSparkline series={data.evolucion} dataKey={v.key} color={meta.color} unit="%" gradId={`e360-item-${v.key}`} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEvidenciaModal({
                          open: true,
                          endpoint: '/calidad/evidencia',
                          tipo: v.key,
                          title: `No Cumplen "${meta.name}" — ${selectedExec}`,
                          subtitle: `${meta.fase} · Aplica en ${meta.applies}`,
                          accentColor: '#f43f5e',
                        })}
                        className="w-full py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[10px] font-black uppercase text-slate-200 hover:text-white cursor-pointer flex items-center justify-center gap-1"
                      >
                        <AppleEmoji emoji="🔍" className="w-3 h-3" /> Ver No Cumplen
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECCIÓN MÓDULO 2: RIESGO & COMPLIANCE */}
          {showSection('riesgo') && (
            <div ref={riesgoRef} className="bg-[#141d2f]/85 border border-rose-500/25 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">Módulo Riesgo &amp; Compliance</span>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="🚨" className="w-5 h-5" /> Exposición Regulatoria y Hostilidad (5 Dimensiones)
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs font-black font-mono text-rose-200">
                  Global {k.riesgo_pct}% (Eq. {k.riesgo_team}%)
                </span>
              </div>

              <ExecVsTeamBarChart
                items={data.riesgo}
                metaMap={RISK_META}
                domain={[0, 'auto']}
                height={235}
                bottomMargin={34}
                decimals={2}
                getBarColor={(e) => RISK_META[e.key]?.color || '#ef4444'}
                isItemBetter={(e) => Number(e.exec || 0) <= Number(e.team || 0)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {data.riesgo.map((r) => {
                  const meta = RISK_META[r.key] || { name: r.key, icon: '🚨', color: '#ef4444', sev: 'ALTA', desc: '' };
                  const safe = r.exec < 2.0;
                  const mod = r.exec >= 2.0 && r.exec < 5.0;
                  const tone = safe ? 'bg-emerald-500/[0.08] border-emerald-500/30' : mod ? 'bg-amber-500/[0.09] border-amber-500/30' : 'bg-rose-500/[0.12] border-rose-500/40';
                  return (
                    <div key={r.key} className={`group relative hover:z-40 rounded-2xl border p-4 flex flex-col justify-between gap-2.5 ${tone}`}>
                      <MiniCardHoverTip title={meta.name} badge={`Sev. ${meta.sev}`} desc={meta.desc} />
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">Sev. {meta.sev}</span>
                          <span className="text-[9px] font-mono text-slate-400">Eq. {r.team}%</span>
                        </div>
                        <div className="flex items-center gap-2 min-h-[2rem]">
                          <AppleEmoji emoji={meta.icon} className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-black text-white leading-snug">{meta.name}</span>
                        </div>
                      </div>
                      <div className="space-y-2 mt-auto">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-2xl font-black font-mono" style={{ color: meta.color }}>{r.exec}%</span>
                          <DeltaPill diff={r.diff} suffix="%" invert />
                        </div>
                        <MiniEvolutionSparkline series={data.evolucion} dataKey={r.key} color={meta.color} unit="%" gradId={`e360-risk-${r.key}`} />
                        <button
                          type="button"
                          onClick={() => setEvidenciaModal({
                            open: true,
                            endpoint: '/riesgo/evidencia',
                            tipo: r.key,
                            title: `Evidencia "${meta.name}" — ${selectedExec}`,
                            subtitle: meta.desc,
                            accentColor: meta.color,
                          })}
                          className="w-full py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase text-white cursor-pointer flex items-center justify-center gap-1"
                        >
                          <AppleEmoji emoji="🔍" className="w-3 h-3" /> Ver Casos Reales
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECCIÓN MÓDULO 3: MOTIVOS DE NO PAGO */}
          {showSection('motivos') && (
            <div ref={motivosRef} className="bg-[#141d2f]/85 border border-amber-500/25 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">Módulo Motivos de No Pago (Excluye CI · CD+CP)</span>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="💰" className="w-5 h-5" /> Tipología de Objeciones Capturadas (11 Variables)
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-black font-mono text-amber-200">
                  Incidencia {k.motivos_pct}% (Eq. {k.motivos_team}%)
                </span>
              </div>

              <ExecVsTeamBarChart
                items={data.motivos}
                metaMap={MOT_META}
                domain={[0, 'auto']}
                height={245}
                bottomMargin={44}
                decimals={1}
                getBarColor={(e) => MOT_META[e.key]?.color || '#f59e0b'}
                isItemBetter={(e) => Number(e.exec || 0) <= Number(e.team || 0)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.motivos.map((m) => {
                  const meta = MOT_META[m.key] || { name: m.key, icon: '💰', color: '#f59e0b' };
                  return (
                    <div key={m.key} className="group relative hover:z-40 bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-2.5">
                      <MiniCardHoverTip title={meta.name} badge="CD+CP" desc={meta.desc} />
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <AppleEmoji emoji={meta.icon} className="w-4 h-4" />
                            <span className="text-xs font-black text-white">{meta.name}</span>
                          </div>
                          <span className="text-[9px] font-mono text-slate-400">Eq. {m.team}%</span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-2xl font-black font-mono" style={{ color: meta.color }}>{m.exec}%</span>
                          <span className="text-[10px] font-mono text-slate-300">{m.diff >= 0 ? `+${m.diff}` : m.diff} pts</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#141d2f] rounded-full overflow-hidden mt-2">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.exec * 6)}%`, backgroundColor: meta.color }} />
                        </div>
                        <div className="mt-1.5">
                          <MiniEvolutionSparkline series={data.evolucion} dataKey={m.key} color={meta.color} unit="%" gradId={`e360-mot-${m.key}`} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEvidenciaModal({
                          open: true,
                          endpoint: '/motivos/evidencia',
                          tipo: m.key,
                          title: `Motivo "${meta.name}" — ${selectedExec}`,
                          subtitle: 'Llamadas CD/CP donde se verbalizó este motivo de no pago',
                          accentColor: meta.color,
                        })}
                        className="w-full py-1.5 rounded-xl bg-white/5 hover:bg-amber-500/20 border border-white/10 text-[10px] font-black uppercase text-slate-200 hover:text-white cursor-pointer flex items-center justify-center gap-1"
                      >
                        <AppleEmoji emoji="🔍" className="w-3 h-3" /> Ver Casos Reales
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECCIÓN MÓDULO 4: EMOCIONAL & CLIMA CONVERSACIONAL */}
          {showSection('emocional') && (
            <div ref={emocionalRef} className="bg-[#141d2f]/85 border border-pink-500/25 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-pink-300">Módulo Análisis Emocional (Excluye CI · CD+CP)</span>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="🎭" className="w-5 h-5" /> Clima Conversacional, Posturas y Contención Empática
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-mono">
                  <span className="px-3 py-1 rounded-xl bg-pink-500/15 border border-pink-500/35 text-pink-200 font-black">
                    Contención: {k.contencion_pct ?? '—'}% ({k.casos_contenidos}/{k.casos_tension})
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 font-black">
                    Balance Neto: {k.balance_neto >= 0 ? `+${k.balance_neto}` : k.balance_neto}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {data.posturas.map((p) => (
                  <div key={p.key} className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl p-4">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Postura {p.key}</span>
                    <p className="text-2xl font-black font-mono text-white mt-1">{p.pct}%</p>
                    <p className="text-[10px] font-mono text-slate-500">{p.count.toLocaleString('es-CL')} gestiones</p>
                  </div>
                ))}
              </div>

              <ExecVsTeamBarChart
                items={data.emocional}
                metaMap={EMO_META}
                domain={[0, 'auto']}
                height={245}
                bottomMargin={42}
                decimals={1}
                getBarColor={(e) => EMO_META[e.key]?.color || '#ec4899'}
                isItemBetter={(e) => {
                  const isPos = EMO_META[e.key]?.tipo === 'Positiva';
                  return isPos ? Number(e.exec || 0) >= Number(e.team || 0) : Number(e.exec || 0) <= Number(e.team || 0);
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.emocional.map((e) => {
                  const meta = EMO_META[e.key] || { name: e.key, tipo: 'Señal', color: '#ec4899' };
                  return (
                    <div key={e.key} className="group relative hover:z-40 bg-[#0B0F19]/75 border border-white/10 rounded-2xl px-4 py-3 flex flex-col gap-1.5">
                      <MiniCardHoverTip title={meta.name} badge={meta.tipo} desc={meta.desc} />
                      <div className="flex items-center justify-between">
                        <div>
                          <span className={`text-[9px] font-black uppercase ${meta.tipo === 'Positiva' ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {meta.tipo}
                          </span>
                          <p className="text-xs font-black text-white">{meta.name}</p>
                        </div>
                        <div className="text-right font-mono">
                          <p className="text-lg font-black" style={{ color: meta.color }}>{e.exec}%</p>
                          <p className="text-[10px] text-slate-500">Eq. {e.team}%</p>
                        </div>
                      </div>
                      <MiniEvolutionSparkline series={data.evolucion} dataKey={e.key} color={meta.color} unit="%" gradId={`e360-emo-${e.key}`} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECCIÓN MÓDULO 5: PPM, EMBUDO DE CORTE & OPERACIÓN */}
          {showSection('ppm') && (
            <div ref={ppmRef} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[#141d2f]/85 border border-cyan-500/25 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-300">Módulo PPM y Ritmo</span>
                  <h4 className="text-base font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="⏱️" className="w-4 h-4" /> Distribución por Bandas de Velocidad ({k.ppm_prom} PPM)
                  </h4>
                </div>
                <div className="space-y-2">
                  {(data.ppm_bandas || []).map((b) => (
                    <div key={b.banda} className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-mono">
                      <span className="font-sans font-bold text-white">{b.banda}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400">{b.casos} casos</span>
                        <span className="text-cyan-300 font-black">QA {b.calidad ?? 0}%</span>
                        <span className="text-emerald-300 font-black">COPA {b.copa ?? 0}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#141d2f]/85 border border-sky-500/25 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-sky-300">Embudo de Corte &amp; Nota Justa</span>
                  <h4 className="text-base font-black text-white flex items-center gap-2">
                    <AppleEmoji emoji="⚡" className="w-4 h-4" /> Dónde Cortan las Llamadas del Ejecutivo
                  </h4>
                </div>
                <div className="space-y-2">
                  {(data.embudo_corte || []).map((c) => (
                    <div key={c.fase} className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-mono">
                      <span className="font-sans font-bold text-white">{c.fase}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400">{c.total} ({c.dur_prom ?? 0}s)</span>
                        <span className="text-slate-300">Trad. {c.nota_tradicional}%</span>
                        <span className="text-cyan-300 font-black">Justa {c.nota_justa}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN MÓDULO 6: CARTERAS & AUDITORÍA IA */}
          {showSection('carteras') && (
            <div ref={carterasRef} className="space-y-4">
              {data.carteras?.length > 0 && (
                <div className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                  <h4 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <AppleEmoji emoji="🏢" className="w-4 h-4" /> Desempeño del Ejecutivo por Cartera / Mandante
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                          <th className="py-2 pr-4">Cartera / Mandante</th>
                          <th className="py-2 px-3 text-right">Gestiones</th>
                          <th className="py-2 px-3 text-right">Calidad QA</th>
                          <th className="py-2 px-3 text-right">COPA</th>
                          <th className="py-2 px-3 text-right">Riesgo</th>
                          <th className="py-2 pl-3 text-right">PPM</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono">
                        {data.carteras.map((c) => (
                          <tr key={c.empresa} className="hover:bg-white/5">
                            <td className="py-2.5 pr-4 font-sans font-bold text-white">{c.empresa}</td>
                            <td className="py-2.5 px-3 text-right text-slate-300">{Number(c.gestiones).toLocaleString('es-CL')}</td>
                            <td className="py-2.5 px-3 text-right font-black text-cyan-300">{c.calidad ?? 0}%</td>
                            <td className="py-2.5 px-3 text-right font-black text-emerald-300">{c.copa ?? 0}%</td>
                            <td className="py-2.5 px-3 text-right font-black text-rose-300">{c.riesgo ?? 0}%</td>
                            <td className="py-2.5 pl-3 text-right text-amber-300">{c.ppm ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="bg-[#141d2f]/85 border border-purple-500/30 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-purple-300">Módulo Auditoría Semántica IA</span>
                    <h4 className="text-base font-black text-white flex items-center gap-2">
                      <AppleEmoji emoji="🧠" className="w-5 h-5" /> Pauta Objetiva 7 Ítems &amp; Expedientes Coaching Qwen
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                    <span className="px-2.5 py-1 rounded-xl bg-purple-500/15 border border-purple-500/35 text-purple-200">
                      Auditadas: <b>{data.ia_auditoria?.summary?.auditadas ?? 0}</b>
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-200">
                      Nota IA: <b>{data.ia_auditoria?.summary?.nota_ia_prom ?? 0}%</b>
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200">
                      Acuerdos: <b>{data.ia_auditoria?.summary?.acuerdos ?? 0}</b>
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200">
                      Alertas IA: <b>{data.ia_auditoria?.summary?.alertas_ia ?? 0}</b>
                    </span>
                  </div>
                </div>

                {Number(data.ia_auditoria?.summary?.auditadas || 0) === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    Aún no hay llamadas auditadas por Capa 3 (Qwen IA) para este ejecutivo en el periodo filtrado.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {IA_7_LABELS.map((item) => {
                        const val = Number(data.ia_auditoria.summary?.[item.key] || 0);
                        return (
                          <div key={item.key} className="bg-[#0B0F19]/85 border border-white/10 rounded-2xl p-3 text-center">
                            <p className="text-[10px] font-bold text-slate-300 leading-snug mb-1">{item.label}</p>
                            <p className={`text-lg font-black font-mono ${val >= 80 ? 'text-emerald-300' : val >= 55 ? 'text-amber-300' : 'text-rose-300'}`}>
                              {val.toFixed(0)}%
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                      {data.ia_auditoria.casos.map((c) => {
                        const hasRisk = Boolean(c.infraccion_ley) || (c.tipo_riesgo && !['ninguno', 'no aplica', 'sin riesgo', 'n/a', ''].includes(String(c.tipo_riesgo).trim().toLowerCase()));
                        return (
                          <div key={c.id} className={`bg-[#0B0F19]/85 border rounded-2xl p-4 space-y-2 text-xs ${hasRisk ? 'border-rose-500/40' : 'border-white/10'}`}>
                            <div className="flex flex-wrap justify-between items-center gap-2 font-mono text-[10px] text-slate-400">
                              <span>{c.fecha_gestion} · {c.empresa} ({c.codigo_contacto})</span>
                              <div className="flex items-center gap-1.5">
                                {c.modelo_ia && (
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                    c.modelo_ia.includes('7b')
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                      : 'bg-slate-800 text-slate-400 border-white/10'
                                  }`}>
                                    {c.modelo_ia}
                                  </span>
                                )}
                                <span className="font-black text-purple-300">IA {c.nota_calidad_ia}%</span>
                              </div>
                            </div>
                            {hasRisk && (
                              <div className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-[10px] font-black text-rose-200">
                                🚨 Alerta: {c.tipo_riesgo || 'Infracción Ley'}
                              </div>
                            )}
                            {c.items_fallados && (
                              <div className="text-[10px] text-amber-300 font-semibold">
                                <b>Ítems fallados:</b> {c.items_fallados}
                              </div>
                            )}
                            <p className="text-slate-200 leading-relaxed">{c.resumen_ejecutivo}</p>
                            {c.coaching_accionable && (
                              <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-2">
                                <b>Coaching IA:</b> {c.coaching_accionable}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <EvidenciaCasosModal
        isOpen={evidenciaModal.open}
        onClose={() => setEvidenciaModal((prev) => ({ ...prev, open: false }))}
        endpoint={evidenciaModal.endpoint}
        tipo={evidenciaModal.tipo}
        title={evidenciaModal.title}
        subtitle={evidenciaModal.subtitle}
        accentColor={evidenciaModal.accentColor}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        empsSel={empsSel}
        ejesSel={modalEjesSel}
        contSel={contSel}
      />

      {coachingModalOpen && createPortal(
        <div className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 font-['Montserrat']">
          <div className="bg-[#0F172A] border border-emerald-500/35 rounded-3xl w-full max-w-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                  Herramienta de Supervisión 1-a-1
                </span>
                <h3 className="text-lg font-black text-white flex items-center gap-2 mt-0.5">
                  <AppleEmoji emoji="📋" className="w-5 h-5" /> Pauta de Coaching — {selectedExec}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCoachingModalOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                ✕ Cerrar
              </button>
            </div>

            <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-2xl p-3.5 text-xs text-cyan-100 leading-relaxed">
              <b className="text-cyan-300">¿Para qué sirve este botón?</b> Consolida automáticamente los resultados comparativos del ejecutivo vs el equipo (Calidad, COPA, Riesgo, PPM y Contención), sus <b>Fortalezas</b> y sus <b>Brechas prioritarias</b> en un acta editable lista para copiar y pegar en Teams, WhatsApp, Correo o tu registro de feedback 1-a-1.
            </div>

            <textarea
              rows={13}
              value={coachingDraft}
              onChange={(e) => setCoachingDraft(e.target.value)}
              className="w-full bg-[#0B0F19] border border-white/15 focus:border-emerald-400 rounded-2xl p-4 text-xs font-mono text-slate-100 leading-relaxed outline-none resize-y"
            />

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setCoachingModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => { handleCopyCoaching(coachingDraft); setCoachingModalOpen(false); }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer flex items-center gap-2 shadow-lg shadow-emerald-500/20"
              >
                <AppleEmoji emoji="📋" className="w-4 h-4" /> Copiar Pauta Completa
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {copyToast && (
        <div className="fixed bottom-6 right-6 z-[130] bg-emerald-500 text-white px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2">
          <AppleEmoji emoji="✅" className="w-4 h-4" /> Pauta de Coaching 360° copiada al portapapeles
        </div>
      )}
    </div>
  );
}
