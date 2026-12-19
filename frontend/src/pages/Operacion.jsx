import React, { useState, useEffect, useMemo } from 'react';
import AppleEmoji from '../components/AppleEmoji';
import axios from 'axios';

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

export default function Operacion() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [yearFilter, setYearFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

  const exportCSV = () => {
    if (!data || !data.meses) return;
    const headers = [
      'Periodo', 'Año', 'Mes', 'Total Gestiones', 'Sin Contacto (SC)', 'Contacto Efectivo',
      'Contacto Directo (CD)', 'Contacto Titular (CP)', 'Contacto Tercero (CI)', 'Tasa Contactabilidad (%)',
      'Total Grabaciones PBX', 'Total Transcripciones', 'Cobertura Transcripción (%)',
      'Duración Audio (Horas)', 'Duración Promedio (seg)', 'Tiempo Transcripción Prom (seg)',
      'RTF Ratio (%)', 'Factor Aceleración (x)', 'Total Palabras', 'Palabras Promedio', 'PPM Promedio',
      'Total Auditadas QA', 'Cobertura QA (%)', 'Efectividad Global (%)', 'Calidad Promedio (%)',
      'Riesgo (%)', 'Motivo No Pago (%)'
    ];

    const rows = filteredMonths.map(m => [
      `"${m.periodo}"`, m.anio, m.mes, m.total_gestiones, m.sin_contacto, m.contacto_efectivo,
      m.contacto_directo, m.contacto_titular, m.contacto_tercero, m.tasa_contactabilidad,
      m.total_grabaciones, m.total_transcripciones, m.tasa_cobertura_transcripcion,
      m.duracion_audio_horas, m.duracion_audio_prom_seg, m.tiempo_transcripcion_prom_seg,
      m.rtf_ratio, m.factor_aceleracion, m.total_palabras, m.palabras_promedio, m.ppm_promedio,
      m.total_auditadas, m.tasa_cobertura_qa, m.tasa_efectividad_global, m.calidad_promedio,
      m.porcentaje_riesgo, m.porcentaje_motivo
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TOK3M_Operacion_Consolidada_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredMonths = useMemo(() => {
    if (!data || !data.meses) return [];
    return data.meses.filter(m => {
      const matchYear = yearFilter === 'ALL' || String(m.anio) === String(yearFilter);
      const matchSearch = searchTerm === '' || 
        m.periodo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(m.ym).includes(searchTerm);
      return matchYear && matchSearch;
    });
  }, [data, yearFilter, searchTerm]);

  const global = data?.resumen_global || {};

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* HEADER DE MÓDULO OPERACIÓN */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md p-6 rounded-2xl lg:rounded-3xl border border-white/10 shadow-2xl">
        <div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center "><AppleEmoji emoji="⚙️" className="w-8 h-8" /></span>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                MÓDULO DE OPERACIÓN & EMBUDO GENERAL
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase tracking-widest">
                  End-to-End
                </span>
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">
                Consolidado histórico de marcaciones CRM, grabaciones de conmutador, transcripción neuronal Whisper y auditoría de calidad.
              </p>
            </div>
          </div>
        </div>

        {/* ACCIONES Y RECARGA */}
        <div className="flex items-center gap-3 w-full lg:w-auto justify-end">
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-black border border-emerald-500/30 font-bold px-4 py-2.5 rounded-xl text-xs transition-all shadow-[0_0_15px_rgba(16,185,129,0.15)]"
          >
            <AppleEmoji emoji="📥" className="w-4 h-4" /> Exportar CSV
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className={`flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition-all shadow-[0_0_15px_rgba(59,130,246,0.3)] ${refreshing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <span className={refreshing ? 'animate-spin' : ''}><AppleEmoji emoji="🔄" className="w-4 h-4" /></span>
            {refreshing ? 'Recalculando...' : 'Recalcular'}
          </button>
        </div>
      </div>

      {/* 5 CARDS MACRO: EMBUDO DE CONVERSIÓN DE PROCESO */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          
          {/* CARD 1: CRM GESTIONES */}
          <div className="bg-[#141d2f]/90 border border-blue-500/20 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-blue-500/50 transition-all shadow-lg">
            <div className="flex items-center justify-between text-blue-400 mb-2">
              <span className="text-xs font-black uppercase tracking-wider">1. Gestiones CRM</span>
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="📞" className="w-5 h-5" /></span>
            </div>
            <div className="text-2xl lg:text-3xl font-black text-white tracking-tight">
              {Number(global.total_gestiones || 0).toLocaleString()}
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-gray-400">
                <span>Sin Contacto (SC):</span>
                <span className="font-bold text-gray-300">{Number(global.sin_contacto || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Con Contacto:</span>
                <span className="font-bold text-emerald-400">{Number(global.contacto_efectivo || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-blue-400 font-bold mt-1">
                <span>Contactabilidad:</span>
                <span>{global.tasa_contactabilidad}%</span>
              </div>
            </div>
          </div>

          {/* CARD 2: PBX GRABACIONES */}
          <div className="bg-[#141d2f]/90 border border-indigo-500/20 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-indigo-500/50 transition-all shadow-lg">
            <div className="flex items-center justify-between text-indigo-400 mb-2">
              <span className="text-xs font-black uppercase tracking-wider">2. Grabaciones PBX</span>
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="🎧" className="w-5 h-5" /></span>
            </div>
            <div className="text-2xl lg:text-3xl font-black text-white tracking-tight">
              {Number(global.total_grabaciones || 0).toLocaleString()}
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-gray-400">
                <span>Central PBX:</span>
                <span className="font-bold text-gray-300">Asterisk / Issabel</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Ratio PBX vs CRM:</span>
                <span className="font-bold text-indigo-300">
                  {((global.total_grabaciones / Math.max(1, global.total_gestiones)) * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between text-indigo-400 font-bold mt-1">
                <span>Formato:</span>
                <span className="text-[10px] bg-indigo-950 px-1.5 py-0.5 rounded border border-indigo-800">WAV / GSM 8kHz</span>
              </div>
            </div>
          </div>

          {/* CARD 3: TRANSCRIPCIÓN WHISPER */}
          <div className="bg-[#141d2f]/90 border border-teal-500/20 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-teal-500/50 transition-all shadow-lg">
            <div className="flex items-center justify-between text-teal-400 mb-2">
              <span className="text-xs font-black uppercase tracking-wider">3. Whisper GPU</span>
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="🎙️" className="w-5 h-5" /></span>
            </div>
            <div className="text-2xl lg:text-3xl font-black text-white tracking-tight">
              {Number(global.total_transcripciones || 0).toLocaleString()}
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-gray-400">
                <span>Cobertura vs Contacto:</span>
                <span className="font-bold text-teal-300">{global.tasa_cobertura_transcripcion}%</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Horas de Audio:</span>
                <span className="font-bold text-gray-300">{Number(global.duracion_audio_horas || 0).toLocaleString()} hrs</span>
              </div>
              <div className="flex justify-between text-teal-400 font-bold mt-1">
                <span>Palabras Totales:</span>
                <span>{(Number(global.total_palabras || 0) / 1000000).toFixed(1)}M</span>
              </div>
            </div>
          </div>

          {/* CARD 4: RENDIMIENTO & RTF */}
          <div className="bg-[#141d2f]/90 border border-amber-500/20 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-amber-500/50 transition-all shadow-lg">
            <div className="flex items-center justify-between text-amber-400 mb-2">
              <span className="text-xs font-black uppercase tracking-wider">4. Eficiencia RTF</span>
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="⚡" className="w-5 h-5" /></span>
            </div>
            <div className="text-2xl lg:text-3xl font-black text-amber-400 tracking-tight">
              {global.factor_aceleracion}x
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-gray-400">
                <span>Duración Promedio:</span>
                <span className="font-bold text-gray-300">{global.duracion_audio_prom_seg}s</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Cómputo Inferencia:</span>
                <span className="font-bold text-gray-300">{global.tiempo_transcripcion_prom_seg}s / llam</span>
              </div>
              <div className="flex justify-between text-amber-400 font-bold mt-1">
                <span>Ritmo Habla (PPM):</span>
                <span>{global.ppm_promedio} PPM</span>
              </div>
            </div>
          </div>

          {/* CARD 5: QA SCORING AUDITADAS */}
          <div className="bg-[#141d2f]/90 border border-purple-500/20 rounded-2xl p-4 sm:p-5 relative overflow-hidden group hover:border-purple-500/50 transition-all shadow-lg">
            <div className="flex items-center justify-between text-purple-400 mb-2">
              <span className="text-xs font-black uppercase tracking-wider">5. Auditoría QA</span>
              <span className="inline-flex items-center justify-center "><AppleEmoji emoji="🎯" className="w-5 h-5" /></span>
            </div>
            <div className="text-2xl lg:text-3xl font-black text-white tracking-tight">
              {Number(global.total_auditadas || 0).toLocaleString()}
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-gray-400">
                <span>Cobertura vs Transcritas:</span>
                <span className="font-bold text-purple-300">{global.tasa_cobertura_qa}%</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Efectividad Global:</span>
                <span className="font-bold text-gray-300">{global.tasa_efectividad_global}%</span>
              </div>
              <div className="flex justify-between text-purple-400 font-bold mt-1">
                <span>Nota Calidad Prom:</span>
                <span>{global.calidad_promedio}%</span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* BARRA DE FILTROS Y CONTROLES */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-[#141d2f]/85 backdrop-blur-md p-4 rounded-2xl border border-white/10">
        
        {/* FILTROS POR AÑO */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider mr-2">Año:</span>
          {['ALL', '2026', '2025', '2024'].map(yr => (
            <button
              key={yr}
              onClick={() => setYearFilter(yr)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                yearFilter === yr
                  ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]'
                  : 'bg-[#1e293b]/60 text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              {yr === 'ALL' ? 'Histórico Completo' : yr}
            </button>
          ))}
        </div>

        {/* BUSCADOR */}
        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Filtrar mes o periodo..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-[#0B0F19] h-9 px-3 border border-gray-700/80 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-all"
          />
        </div>
      </div>

      {/* TABLA PRINCIPAL OPERATIVA CON RATIOS, TASAS Y DURACIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md rounded-2xl lg:rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
        
        <div className="p-5 border-b border-white/10 flex justify-between items-center bg-[#141d2f]/50">
          <div>
            <h2 className="text-sm md:text-base font-black text-white uppercase tracking-wider">
              📊 Matriz Operativa Mensual & Desglose de Ratios
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Indicadores detallados de volumen, duraciones, velocidad GPU (RTF) y tasa de cobertura de pauta de calidad.
            </p>
          </div>
          <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-3 py-1 rounded-xl border border-blue-500/20">
            {filteredMonths.length} Periodos analizados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0B0F19] text-gray-400 uppercase tracking-wider text-[10px] font-black border-b border-white/10 select-none">
                <th className="p-3.5 pl-5">Periodo</th>
                <th className="p-3.5 text-right">Gestiones CRM</th>
                <th className="p-3.5 text-right">Sin Contacto (SC)</th>
                <th className="p-3.5 text-right">Contacto Efectivo</th>
                <th className="p-3.5 text-center">Contactabilidad</th>
                <th className="p-3.5 text-right">Grabaciones PBX</th>
                <th className="p-3.5 text-right">Transcritas</th>
                <th className="p-3.5 text-center">Cob. Transcripción</th>
                <th className="p-3.5 text-right">Audio (hrs)</th>
                <th className="p-3.5 text-right">Dur. Prom</th>
                <th className="p-3.5 text-right">Inferencia GPU</th>
                <th className="p-3.5 text-center">Aceleración RTF</th>
                <th className="p-3.5 text-right">Ritmo PPM</th>
                <th className="p-3.5 text-right">Auditadas QA</th>
                <th className="p-3.5 text-center">Cob. QA</th>
                <th className="p-3.5 text-center pr-5">Calidad Prom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] font-medium">
              {loading ? (
                <tr>
                  <td colSpan="16" className="p-12 text-center text-gray-400">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-bold">Cargando métricas operativas...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredMonths.length === 0 ? (
                <tr>
                  <td colSpan="16" className="p-10 text-center text-gray-500">
                    No se encontraron periodos para el filtro seleccionado.
                  </td>
                </tr>
              ) : (
                filteredMonths.map((m, idx) => {
                  const qaPercent = m.tasa_cobertura_qa;
                  let qaBadgeClass = 'bg-gray-800 text-gray-400 border-gray-700';
                  if (qaPercent >= 90) qaBadgeClass = 'bg-emerald-950/80 text-emerald-400 border-emerald-800/80';
                  else if (qaPercent > 10) qaBadgeClass = 'bg-amber-950/80 text-amber-400 border-amber-800/80';

                  return (
                    <tr 
                      key={m.ym} 
                      className={`hover:bg-[#1a2333]/60 transition-colors ${idx % 2 === 0 ? 'bg-[#0d1527]/60' : 'bg-[#0f172a]/20'}`}
                    >
                      {/* PERIODO */}
                      <td className="p-3.5 pl-5 font-black text-white whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="text-blue-400">{m.periodo}</span>
                          <span className="text-[9px] bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded font-bold">
                            {m.anio}
                          </span>
                        </div>
                      </td>

                      {/* GESTIONES */}
                      <td className="p-3.5 text-right font-bold text-gray-200">
                        {Number(m.total_gestiones || 0).toLocaleString()}
                      </td>

                      {/* SIN CONTACTO */}
                      <td className="p-3.5 text-right text-gray-400 text-[11px]">
                        {Number(m.sin_contacto || 0).toLocaleString()}
                      </td>

                      {/* CONTACTO EFECTIVO */}
                      <td className="p-3.5 text-right font-bold text-emerald-400">
                        {Number(m.contacto_efectivo || 0).toLocaleString()}
                      </td>

                      {/* TASA CONTACTABILIDAD */}
                      <td className="p-3.5 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-bold text-white text-[11px]">{m.tasa_contactabilidad}%</span>
                          <div className="w-12 bg-gray-800 rounded-full h-1.5 overflow-hidden hidden md:block">
                            <div 
                              className="bg-blue-500 h-full rounded-full" 
                              style={{ width: `${Math.min(100, m.tasa_contactabilidad * 3)}%` }}
                            ></div>
                          </div>
                        </div>
                      </td>

                      {/* GRABACIONES */}
                      <td className="p-3.5 text-right text-indigo-300 font-semibold">
                        {Number(m.total_grabaciones || 0).toLocaleString()}
                      </td>

                      {/* TRANSCRITAS */}
                      <td className="p-3.5 text-right font-bold text-teal-300">
                        {Number(m.total_transcripciones || 0).toLocaleString()}
                      </td>

                      {/* COBERTURA TRANSCRIPCIÓN */}
                      <td className="p-3.5 text-center">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          m.tasa_cobertura_transcripcion >= 90 
                            ? 'bg-teal-950/80 text-teal-400 border-teal-800/80' 
                            : m.tasa_cobertura_transcripcion > 0 
                            ? 'bg-amber-950/80 text-amber-400 border-amber-800/80' 
                            : 'bg-gray-800 text-gray-500 border-gray-700'
                        }`}>
                          {m.tasa_cobertura_transcripcion}%
                        </span>
                      </td>

                      {/* AUDIO HORAS */}
                      <td className="p-3.5 text-right text-gray-300 font-semibold">
                        {m.duracion_audio_horas > 0 ? `${m.duracion_audio_horas}h` : '--'}
                      </td>

                      {/* DURACIÓN PROMEDIO */}
                      <td className="p-3.5 text-right text-gray-300">
                        {m.duracion_audio_prom_seg > 0 ? `${m.duracion_audio_prom_seg}s` : '--'}
                      </td>

                      {/* TIEMPO INFERENCIA GPU */}
                      <td className="p-3.5 text-right text-amber-300 font-semibold">
                        {m.tiempo_transcripcion_prom_seg > 0 ? `${m.tiempo_transcripcion_prom_seg}s` : '--'}
                      </td>

                      {/* FACTOR ACELERACIÓN */}
                      <td className="p-3.5 text-center">
                        {m.factor_aceleracion > 0 ? (
                          <span className="text-[10px] font-black text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                            {m.factor_aceleracion}x
                          </span>
                        ) : (
                          <span className="text-gray-600">--</span>
                        )}
                      </td>

                      {/* PPM */}
                      <td className="p-3.5 text-right font-bold text-cyan-300">
                        {m.ppm_promedio > 0 ? `${m.ppm_promedio}` : '--'}
                      </td>

                      {/* AUDITADAS QA */}
                      <td className="p-3.5 text-right font-bold text-purple-300">
                        {Number(m.total_auditadas || 0).toLocaleString()}
                      </td>

                      {/* COBERTURA QA */}
                      <td className="p-3.5 text-center">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${qaBadgeClass}`}>
                          {m.tasa_cobertura_qa}%
                        </span>
                      </td>

                      {/* CALIDAD PROMEDIO */}
                      <td className="p-3.5 text-center pr-5">
                        {m.calidad_promedio > 0 ? (
                          <span className="font-bold text-emerald-400">
                            {m.calidad_promedio}%
                          </span>
                        ) : (
                          <span className="text-gray-600">--</span>
                        )}
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PIE DE TABLA CON EXPLICACIÓN METODOLÓGICA */}
        <div className="p-4 bg-[#0B0F19]/80 border-t border-white/10 text-[11px] text-gray-400 flex flex-col md:flex-row justify-between items-center gap-2">
          <div>
            <span className="font-bold text-gray-300">💡 Glosario Operativo: </span>
            <span className="text-gray-400">
              <b>Contactabilidad</b> = Contacto Efectivo (CD+CP+CI) / Total Gestiones • <b>RTF (Real-Time Factor)</b> = Tiempo de Inferencia GPU / Duración de Audio • <b>Cobertura QA</b> = Llamadas con Scoring de Pauta / Total Transcritas.
            </span>
          </div>
          <div className="text-[10px] text-gray-500 shrink-0">
            Fuente: TOKEM.db (SQLite WAL Mode)
          </div>
        </div>

      </div>

    </div>
  );
}
