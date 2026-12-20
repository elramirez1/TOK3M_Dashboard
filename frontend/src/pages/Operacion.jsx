import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, Legend
} from 'recharts';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import { exportOperacionPdf } from '../utils/operacionPdf';

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

export default function Operacion({
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [yearFilter, setYearFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('embudo'); // 'embudo' | 'matriz'
  const [exportingPdf, setExportingPdf] = useState(false);

  const kpisRef = useRef(null);
  const chartsRef = useRef(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await api.get('/operacion/resumen');
      setData(res.data);
      setError(null);
    } catch (err) {
      console.error('Error cargando métricas operativas:', err);
      setError('No se pudieron cargar los datos operativos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await api.post('/operacion/refresh');
      setTimeout(() => {
        fetchData();
        setRefreshing(false);
      }, 3500);
    } catch (err) {
      console.error('Error al solicitar recálculo:', err);
      setRefreshing(false);
    }
  };

  // Sincronización con rango global de fechas (si viene del header) + filtro año local
  const filteredMonths = useMemo(() => {
    if (!data?.meses) return [];
    const ymStart = fechaInicio ? parseInt(fechaInicio.slice(0, 7).replace('-', ''), 10) : null;
    const ymEnd = fechaFin ? parseInt(fechaFin.slice(0, 7).replace('-', ''), 10) : null;

    return data.meses.filter((m) => {
      const ymNum = Number(m.ym || 0);
      if (ymStart && ymEnd && (ymNum < ymStart || ymNum > ymEnd)) return false;
      const matchYear = yearFilter === 'ALL' || String(m.anio) === String(yearFilter);
      const matchSearch =
        searchTerm === '' ||
        m.periodo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(m.ym).includes(searchTerm);
      return matchYear && matchSearch;
    });
  }, [data, yearFilter, searchTerm, fechaInicio, fechaFin]);

  // Recalcula métricas globales dinámicamente según los meses filtrados
  const globalScoped = useMemo(() => {
    if (!data?.resumen_global) return {};
    if (!fechaInicio && !fechaFin && yearFilter === 'ALL' && !searchTerm) {
      return data.resumen_global;
    }
    if (filteredMonths.length === 0) {
      return {
        total_gestiones: 0, sin_contacto: 0, contacto_efectivo: 0, tasa_contactabilidad: 0,
        total_grabaciones: 0, total_transcripciones: 0, tasa_cobertura_transcripcion: 0,
        duracion_audio_horas: 0, total_palabras: 0, factor_aceleracion: 0,
        duracion_audio_prom_seg: 0, tiempo_transcripcion_prom_seg: 0, ppm_promedio: 0,
        total_auditadas: 0, tasa_cobertura_qa: 0, tasa_efectividad_global: 0, calidad_promedio: 0
      };
    }

    let tg = 0, sc = 0, ce = 0, grab = 0, tr = 0, hrs = 0, pal = 0, aud = 0;
    let wDur = 0, sumDur = 0, wInf = 0, sumInf = 0, wPpm = 0, sumPpm = 0, wCal = 0, sumCal = 0, wRtf = 0, sumRtf = 0;

    for (const m of filteredMonths) {
      const mTg = Number(m.total_gestiones || 0);
      const mTr = Number(m.total_transcripciones || 0);
      const mAud = Number(m.total_auditadas || 0);
      tg += mTg;
      sc += Number(m.sin_contacto || 0);
      ce += Number(m.contacto_efectivo || 0);
      grab += Number(m.total_grabaciones || 0);
      tr += mTr;
      hrs += Number(m.duracion_audio_horas || 0);
      pal += Number(m.total_palabras || 0);
      aud += mAud;
      if (m.duracion_audio_prom_seg > 0 && mTr > 0) { sumDur += m.duracion_audio_prom_seg * mTr; wDur += mTr; }
      if (m.tiempo_transcripcion_prom_seg > 0 && mTr > 0) { sumInf += m.tiempo_transcripcion_prom_seg * mTr; wInf += mTr; }
      if (m.factor_aceleracion > 0 && mTr > 0) { sumRtf += m.factor_aceleracion * mTr; wRtf += mTr; }
      if (m.ppm_promedio > 0 && mTr > 0) { sumPpm += m.ppm_promedio * mTr; wPpm += mTr; }
      if (m.calidad_promedio > 0 && mAud > 0) { sumCal += m.calidad_promedio * mAud; wCal += mAud; }
    }

    return {
      total_gestiones: tg,
      sin_contacto: sc,
      contacto_efectivo: ce,
      tasa_contactabilidad: tg > 0 ? Number(((ce * 100) / tg).toFixed(1)) : 0,
      total_grabaciones: grab,
      total_transcripciones: tr,
      tasa_cobertura_transcripcion: ce > 0 ? Number(((tr * 100) / ce).toFixed(1)) : 0,
      duracion_audio_horas: Number(hrs.toFixed(1)),
      total_palabras: pal,
      duracion_audio_prom_seg: wDur > 0 ? Number((sumDur / wDur).toFixed(1)) : 0,
      tiempo_transcripcion_prom_seg: wInf > 0 ? Number((sumInf / wInf).toFixed(2)) : 0,
      factor_aceleracion: wRtf > 0 ? Number((sumRtf / wRtf).toFixed(1)) : 0,
      ppm_promedio: wPpm > 0 ? Math.round(sumPpm / wPpm) : 0,
      total_auditadas: aud,
      tasa_cobertura_qa: tr > 0 ? Number(((aud * 100) / tr).toFixed(1)) : 0,
      tasa_efectividad_global: tg > 0 ? Number(((aud * 100) / tg).toFixed(1)) : 0,
      calidad_promedio: wCal > 0 ? Number((sumCal / wCal).toFixed(1)) : 0,
    };
  }, [data, filteredMonths, fechaInicio, fechaFin, yearFilter, searchTerm]);

  // Datos visuales del Embudo + Tendencia cronológica
  const funnelData = useMemo(() => ([
    { etapa: '1. Gestiones CRM', valor: Number(globalScoped.total_gestiones || 0), color: '#3b82f6' },
    { etapa: '2. Grabaciones PBX', valor: Number(globalScoped.total_grabaciones || 0), color: '#6366f1' },
    { etapa: '3. Contacto Efectivo', valor: Number(globalScoped.contacto_efectivo || 0), color: '#10b981' },
    { etapa: '4. Whisper GPU', valor: Number(globalScoped.total_transcripciones || 0), color: '#14b8a6' },
    { etapa: '5. Auditadas QA', valor: Number(globalScoped.total_auditadas || 0), color: '#a855f7' },
  ]), [globalScoped]);

  const trendData = useMemo(() => {
    return [...filteredMonths]
      .sort((a, b) => Number(a.ym) - Number(b.ym))
      .slice(-18)
      .map((m) => ({
        periodo: `${String(m.periodo).slice(0, 3)} ${String(m.anio).slice(2)}`,
        contactabilidad: Number(m.tasa_contactabilidad || 0),
        cobWhisper: Number(m.tasa_cobertura_transcripcion || 0),
        cobQa: Number(m.tasa_cobertura_qa || 0),
        calidad: Number(m.calidad_promedio || 0),
      }));
  }, [filteredMonths]);

  const exportCSV = () => {
    if (!filteredMonths.length) return;
    const headers = [
      'Periodo', 'Año', 'Mes', 'Total Gestiones', 'Sin Contacto (SC)', 'Contacto Efectivo',
      'Contacto Directo (CD)', 'Contacto Titular (CP)', 'Contacto Tercero (CI)', 'Tasa Contactabilidad (%)',
      'Total Grabaciones PBX', 'Total Transcripciones', 'Cobertura Transcripción (%)',
      'Duración Audio (Horas)', 'Duración Promedio (seg)', 'Tiempo Transcripción Prom (seg)',
      'RTF Ratio (%)', 'Factor Aceleración (x)', 'Total Palabras', 'Palabras Promedio', 'PPM Promedio',
      'Total Auditadas QA', 'Cobertura QA (%)', 'Efectividad Global (%)', 'Calidad Promedio (%)'
    ];
    const rows = filteredMonths.map((m) => [
      `"${m.periodo}"`, m.anio, m.mes, m.total_gestiones, m.sin_contacto, m.contacto_efectivo,
      m.contacto_directo, m.contacto_titular, m.contacto_tercero, m.tasa_contactabilidad,
      m.total_grabaciones, m.total_transcripciones, m.tasa_cobertura_transcripcion,
      m.duracion_audio_horas, m.duracion_audio_prom_seg, m.tiempo_transcripcion_prom_seg,
      m.rtf_ratio, m.factor_aceleracion, m.total_palabras, m.palabras_promedio, m.ppm_promedio,
      m.total_auditadas, m.tasa_cobertura_qa, m.tasa_efectividad_global, m.calidad_promedio
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TOK3M_Operacion_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (exportingPdf || !data) return;
    setExportingPdf(true);
    try {
      await exportOperacionPdf({
        refs: { kpisRef, chartsRef },
        meta: {
          periodo: fechaInicio && fechaFin ? `${fechaInicio} a ${fechaFin}` : (yearFilter === 'ALL' ? 'Histórico Completo' : `Año ${yearFilter}`),
          carteras: 'Consolidado Plataforma (CRM + PBX)',
          ejecutivos: `${filteredMonths.length} meses evaluados`,
          contactos: 'SC / CD / CP / CI',
          casos: Number(globalScoped.total_gestiones || 0),
        },
        months: filteredMonths,
      });
    } catch (e) {
      console.error('Error exportando PDF Operación:', e);
    } finally {
      setExportingPdf(false);
    }
  };

  const hasNonDateFilter = empsSel.length > 0 || ejesSel.length > 0 || contSel.length > 0;

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-[#141D2F] border border-[#283548]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-32 rounded-2xl bg-[#141D2F] border border-[#283548]" />)}
        </div>
        <div className="h-80 rounded-2xl bg-[#141D2F] border border-[#283548]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER EJECUTIVO */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141D2F] via-[#111827] to-[#0F172A] border border-[#283548] p-5 shadow-xl">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-300 border border-blue-500/30">
                <AppleEmoji emoji="⚙️" size={14} /> Embudo End-to-End & GPU RTF
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-cyan-300 border border-slate-700">
                {filteredMonths.length} Periodos Mensuales
              </span>
              {(fechaInicio || fechaFin) && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Rango: {fechaInicio || '…'} → {fechaFin || '…'}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Operación, Conversión PBX & Eficiencia Whisper
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Consolidado histórico de marcaciones CRM, grabaciones de conmutador Asterisk/Issabel, transcripción GPU y cobertura de auditoría QA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0B0F19] border border-[#283548]">
              {[
                { id: 'embudo', label: 'Embudo & Tendencia', emoji: '📊' },
                { id: 'matriz', label: 'Matriz Mensual', emoji: '📋' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === t.id
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <AppleEmoji emoji={t.emoji} size={13} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-emerald-500/50 text-emerald-300 border border-[#283548] font-bold px-3 py-2 rounded-xl text-xs transition-all"
            >
              CSV
            </button>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className={`flex items-center gap-1.5 bg-[#0B0F19] hover:border-blue-500/50 text-blue-300 border border-[#283548] font-bold px-3 py-2 rounded-xl text-xs transition-all ${refreshing ? 'opacity-50' : ''}`}
            >
              <span className={refreshing ? 'animate-spin' : ''}><AppleEmoji emoji="🔄" size={13} /></span>
              {refreshing ? 'Recalculando...' : 'Recalcular'}
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-500/20 transition-all disabled:opacity-50"
            >
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        {/* Barra de filtros locales */}
        <div className="mt-4 pt-4 border-t border-[#283548]/80 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Año:</span>
            {['ALL', '2026', '2025', '2024'].map((yr) => (
              <button
                key={yr}
                onClick={() => setYearFilter(yr)}
                className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all ${
                  yearFilter === yr
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                    : 'bg-[#0B0F19] text-slate-400 border-[#283548] hover:text-white'
                }`}
              >
                {yr === 'ALL' ? 'Histórico Completo' : yr}
              </button>
            ))}
          </div>

          <input
            type="text"
            placeholder="Filtrar mes o periodo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 bg-[#0B0F19] h-9 px-3 border border-[#283548] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        {hasNonDateFilter && (
          <div className="mt-3 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
            Nota: El embudo CRM/PBX se consolida por mes calendario; los filtros de cartera, ejecutivo o contacto no desagregan grabaciones PBX históricas.
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-semibold">{error}</div>
      )}

      {/* 5 CARDS MACRO */}
      {data && (
        <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-[#141D2F] border border-blue-500/25 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-blue-400 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider">1. Gestiones CRM</span>
              <AppleEmoji emoji="📞" size={18} />
            </div>
            <div className="text-2xl font-black text-white">{Number(globalScoped.total_gestiones || 0).toLocaleString('es-CL')}</div>
            <div className="mt-2.5 pt-2.5 border-t border-[#283548] space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-400"><span>Sin Contacto:</span><span className="font-bold text-slate-200">{Number(globalScoped.sin_contacto || 0).toLocaleString('es-CL')}</span></div>
              <div className="flex justify-between text-slate-400"><span>Con Contacto:</span><span className="font-bold text-emerald-400">{Number(globalScoped.contacto_efectivo || 0).toLocaleString('es-CL')}</span></div>
              <div className="flex justify-between text-blue-300 font-bold"><span>Contactabilidad:</span><span>{globalScoped.tasa_contactabilidad}%</span></div>
            </div>
          </div>

          <div className="bg-[#141D2F] border border-indigo-500/25 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-indigo-400 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider">2. Grabaciones PBX</span>
              <AppleEmoji emoji="🎧" size={18} />
            </div>
            <div className="text-2xl font-black text-white">{Number(globalScoped.total_grabaciones || 0).toLocaleString('es-CL')}</div>
            <div className="mt-2.5 pt-2.5 border-t border-[#283548] space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-400"><span>Central PBX:</span><span className="font-bold text-slate-200">Asterisk / Issabel</span></div>
              <div className="flex justify-between text-slate-400"><span>Ratio vs CRM:</span><span className="font-bold text-indigo-300">{((globalScoped.total_grabaciones / Math.max(1, globalScoped.total_gestiones)) * 100).toFixed(1)}%</span></div>
              <div className="flex justify-between text-indigo-300 font-bold"><span>Audio:</span><span>WAV / GSM 8kHz</span></div>
            </div>
          </div>

          <div className="bg-[#141D2F] border border-teal-500/25 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-teal-400 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider">3. Whisper GPU</span>
              <AppleEmoji emoji="🎙️" size={18} />
            </div>
            <div className="text-2xl font-black text-white">{Number(globalScoped.total_transcripciones || 0).toLocaleString('es-CL')}</div>
            <div className="mt-2.5 pt-2.5 border-t border-[#283548] space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-400"><span>Cob. vs Contacto:</span><span className="font-bold text-teal-300">{globalScoped.tasa_cobertura_transcripcion}%</span></div>
              <div className="flex justify-between text-slate-400"><span>Horas Audio:</span><span className="font-bold text-slate-200">{Number(globalScoped.duracion_audio_horas || 0).toLocaleString('es-CL')} hrs</span></div>
              <div className="flex justify-between text-teal-300 font-bold"><span>Palabras:</span><span>{(Number(globalScoped.total_palabras || 0) / 1000000).toFixed(1)}M</span></div>
            </div>
          </div>

          <div className="bg-[#141D2F] border border-amber-500/25 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-amber-400 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider">4. Eficiencia RTF</span>
              <AppleEmoji emoji="⚡" size={18} />
            </div>
            <div className="text-2xl font-black text-amber-400">{globalScoped.factor_aceleracion}x</div>
            <div className="mt-2.5 pt-2.5 border-t border-[#283548] space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-400"><span>Duración Prom:</span><span className="font-bold text-slate-200">{globalScoped.duracion_audio_prom_seg}s</span></div>
              <div className="flex justify-between text-slate-400"><span>Inferencia GPU:</span><span className="font-bold text-slate-200">{globalScoped.tiempo_transcripcion_prom_seg}s/llam</span></div>
              <div className="flex justify-between text-amber-300 font-bold"><span>Ritmo PPM:</span><span>{globalScoped.ppm_promedio} PPM</span></div>
            </div>
          </div>

          <div className="bg-[#141D2F] border border-purple-500/25 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-purple-400 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider">5. Auditoría QA</span>
              <AppleEmoji emoji="🎯" size={18} />
            </div>
            <div className="text-2xl font-black text-white">{Number(globalScoped.total_auditadas || 0).toLocaleString('es-CL')}</div>
            <div className="mt-2.5 pt-2.5 border-t border-[#283548] space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-400"><span>Cob. vs Transcritas:</span><span className="font-bold text-purple-300">{globalScoped.tasa_cobertura_qa}%</span></div>
              <div className="flex justify-between text-slate-400"><span>Efectiv. Global:</span><span className="font-bold text-slate-200">{globalScoped.tasa_efectividad_global}%</span></div>
              <div className="flex justify-between text-purple-300 font-bold"><span>Nota QA Prom:</span><span>{globalScoped.calidad_promedio}%</span></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: EMBUDO VISUAL & TENDENCIA */}
      {activeTab === 'embudo' && data && (
        <div ref={chartsRef} className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
            <h3 className="text-sm font-extrabold text-white mb-1">Embudo de Conversión Operativo</h3>
            <p className="text-xs text-slate-400 mb-4">Volumen absoluto retenido desde marcación CRM hasta scoring QA.</p>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical" margin={{ top: 5, right: 25, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${Math.round(v / 1000)}k`} stroke="#334155" />
                  <YAxis type="category" dataKey="etapa" width={135} tick={{ fill: '#e2e8f0', fontSize: 11, fontWeight: 700 }} stroke="#334155" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                    formatter={(v) => [Number(v).toLocaleString('es-CL'), 'Volumen']}
                  />
                  <Bar dataKey="valor" radius={[0, 6, 6, 0]} maxBarSize={28}>
                    {funnelData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="xl:col-span-7 rounded-2xl bg-[#141D2F] border border-[#283548] p-5 shadow-xl">
            <h3 className="text-sm font-extrabold text-white mb-1">Evolución Mensual de Tasas Operativas (%)</h3>
            <p className="text-xs text-slate-400 mb-4">Contactabilidad, cobertura Whisper sobre contactos y cobertura QA.</p>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="periodo" tick={{ fill: '#94a3b8', fontSize: 10 }} stroke="#334155" />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} stroke="#334155" domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                    formatter={(v, name) => [`${Number(v).toFixed(1)}%`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="contactabilidad" name="Contactabilidad" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="cobWhisper" name="Cob. Whisper" stroke="#14b8a6" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="cobQa" name="Cob. QA" stroke="#a855f7" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 (O DEBAJO EN MODO MATRIZ): TABLA MENSUAL */}
      {activeTab === 'matriz' && (
        <div className="rounded-2xl bg-[#141D2F] border border-[#283548] overflow-hidden shadow-xl">
          <div className="p-4 border-b border-[#283548] flex justify-between items-center bg-[#111827]/70">
            <div>
              <h3 className="text-sm font-extrabold text-white">Matriz Operativa Mensual & Desglose de Ratios</h3>
              <p className="text-xs text-slate-400">Volumen CRM, PBX, Whisper GPU, factor RTF y cobertura de calidad.</p>
            </div>
            <span className="text-xs font-bold text-blue-300 bg-blue-500/10 px-3 py-1 rounded-xl border border-blue-500/20">
              {filteredMonths.length} Periodos
            </span>
          </div>

          <div className="overflow-x-auto max-h-[560px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-[#0B0F19]">
                <tr className="text-slate-400 uppercase tracking-wider text-[10px] font-black border-b border-[#283548]">
                  <th className="p-3.5 pl-5">Periodo</th>
                  <th className="p-3.5 text-right">Gestiones CRM</th>
                  <th className="p-3.5 text-right">Sin Contacto</th>
                  <th className="p-3.5 text-right">Contacto Ef.</th>
                  <th className="p-3.5 text-center">Contactab.</th>
                  <th className="p-3.5 text-right">Grab. PBX</th>
                  <th className="p-3.5 text-right">Transcritas</th>
                  <th className="p-3.5 text-center">Cob. Whisper</th>
                  <th className="p-3.5 text-right">Audio (hrs)</th>
                  <th className="p-3.5 text-center">RTF</th>
                  <th className="p-3.5 text-right">PPM</th>
                  <th className="p-3.5 text-right">Auditadas QA</th>
                  <th className="p-3.5 text-center pr-5">Calidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283548]/50 font-medium">
                {filteredMonths.map((m, idx) => (
                  <tr key={m.ym} className={`hover:bg-white/[0.03] ${idx % 2 === 0 ? 'bg-[#141D2F]' : 'bg-[#111827]'}`}>
                    <td className="p-3 pl-5 font-extrabold text-white whitespace-nowrap">
                      <span className="text-blue-300">{m.periodo}</span>{' '}
                      <span className="text-[10px] text-slate-400">{m.anio}</span>
                    </td>
                    <td className="p-3 text-right font-mono text-slate-200">{Number(m.total_gestiones || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-right font-mono text-slate-400">{Number(m.sin_contacto || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-right font-mono font-bold text-emerald-400">{Number(m.contacto_efectivo || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-center font-mono font-bold text-white">{m.tasa_contactabilidad}%</td>
                    <td className="p-3 text-right font-mono text-indigo-300">{Number(m.total_grabaciones || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-right font-mono font-bold text-teal-300">{Number(m.total_transcripciones || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-center font-mono font-bold text-cyan-300">{m.tasa_cobertura_transcripcion}%</td>
                    <td className="p-3 text-right font-mono text-slate-300">{m.duracion_audio_horas > 0 ? `${m.duracion_audio_horas}h` : '--'}</td>
                    <td className="p-3 text-center font-mono font-bold text-amber-300">{m.factor_aceleracion > 0 ? `${m.factor_aceleracion}x` : '--'}</td>
                    <td className="p-3 text-right font-mono text-cyan-300">{m.ppm_promedio > 0 ? m.ppm_promedio : '--'}</td>
                    <td className="p-3 text-right font-mono font-bold text-purple-300">{Number(m.total_auditadas || 0).toLocaleString('es-CL')}</td>
                    <td className="p-3 text-center pr-5 font-mono font-bold text-emerald-300">{m.calidad_promedio > 0 ? `${m.calidad_promedio}%` : '--'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
