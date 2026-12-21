import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import axios from 'axios';
import AppleEmoji from '../components/AppleEmoji';
import EvidenciaCasosModal from '../components/EvidenciaCasosModal';
import { exportTorreControlPdf } from '../utils/torreControlPdf';

const SERVER_URL = window.location.hostname.includes('railway.app')
  ? 'https://considerate-charm-production-d8f6.up.railway.app/api'
  : `http://${window.location.hostname}:8000/api`;

const api = axios.create({ baseURL: SERVER_URL });

const SEV_STYLE = {
  CRITICA: {
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    card: 'bg-rose-500/[0.09] border-rose-500/35 hover:border-rose-400/65',
    label: 'CRÍTICA',
  },
  ALTA: {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    card: 'bg-amber-500/[0.08] border-amber-500/35 hover:border-amber-400/65',
    label: 'ALTA',
  },
  ATENCION: {
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/45',
    card: 'bg-cyan-500/[0.06] border-cyan-500/25 hover:border-cyan-400/55',
    label: 'ATENCIÓN',
  },
};

export default function TorreControl({
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
  onInvestigate,
}) {
  const [data, setData] = useState(null);
  const [matrizRows, setMatrizRows] = useState([]);
  const [groupBy, setGroupBy] = useState('ejecutivo'); // 'ejecutivo' | 'empresa'
  const [colGroup, setColGroup] = useState('todo'); // 'todo' | 'calidad' | 'riesgo' | 'resto'
  const [alertFilter, setAlertFilter] = useState('todas'); // 'todas' | 'criticas' | 'con_alerta'
  const [searchRow, setSearchRow] = useState('');
  const [sortCfg, setSortCfg] = useState({ key: 'alertas_criticas', dir: 'desc' });
  const [loading, setLoading] = useState(true);
  const [loadingMatriz, setLoadingMatriz] = useState(true);
  const [sevFilter, setSevFilter] = useState('TODAS');
  const [exportingPdf, setExportingPdf] = useState(false);

  const [evidenciaModal, setEvidenciaModal] = useState({
    open: false,
    endpoint: '/riesgo/evidencia',
    tipo: 'FINAL',
    title: '',
    subtitle: '',
    accentColor: '#ef4444',
    empsOverride: null,
    ejesOverride: null,
  });

  const dominiosRef = useRef(null);
  const incidenciasRef = useRef(null);
  const focosRef = useRef(null);

  const empsKey = (empsSel || []).join(',');
  const ejesKey = (ejesSel || []).join(',');
  const contKey = (contSel || []).join(',');

  useEffect(() => {
    let mounted = true;
    const loadTorre = async () => {
      setLoading(true);
      try {
        const params = {};
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsKey) params.empresas = empsKey;
        if (ejesKey) params.ejecutivos = ejesKey;
        if (contKey) params.contactos = contKey;

        const res = await api.get('/torre-control', { params });
        if (mounted) setData(res.data);
      } catch (e) {
        console.error('Error cargando Torre de Control:', e);
        if (mounted) setData(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadTorre();
    return () => { mounted = false; };
  }, [fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  useEffect(() => {
    let mounted = true;
    const loadMatriz = async () => {
      setLoadingMatriz(true);
      try {
        const params = { groupBy };
        if (fechaInicio) params.inicio = fechaInicio;
        if (fechaFin) params.fin = fechaFin;
        if (empsKey) params.empresas = empsKey;
        if (ejesKey) params.ejecutivos = ejesKey;
        if (contKey) params.contactos = contKey;

        const res = await api.get('/torre-control/matriz', { params });
        if (mounted) setMatrizRows(res.data?.rows || []);
      } catch (e) {
        console.error('Error cargando matriz gigante:', e);
        if (mounted) setMatrizRows([]);
      } finally {
        if (mounted) setLoadingMatriz(false);
      }
    };
    loadMatriz();
    return () => { mounted = false; };
  }, [groupBy, fechaInicio, fechaFin, empsKey, ejesKey, contKey]);

  const toggleSort = useCallback((key) => {
    setSortCfg((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  }, []);

  const matrizFiltrada = useMemo(() => {
    const q = searchRow.trim().toLowerCase();
    let list = [...matrizRows];
    if (q) list = list.filter((r) => String(r.entidad || '').toLowerCase().includes(q));
    if (alertFilter === 'criticas') list = list.filter((r) => r.alertas_criticas > 0);
    else if (alertFilter === 'con_alerta') list = list.filter((r) => r.alertas_total > 0);

    const { key, dir } = sortCfg;
    list.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === 'string' && typeof bv === 'string') {
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const an = Number(av ?? -999999);
      const bn = Number(bv ?? -999999);
      return dir === 'asc' ? an - bn : bn - an;
    });
    return list;
  }, [matrizRows, searchRow, alertFilter, sortCfg]);

  const handleExportMatrizCsv = useCallback(() => {
    if (!matrizFiltrada.length) return;
    const headers = [
      'Rank', groupBy === 'empresa' ? 'Empresa' : 'Ejecutivo', 'Alertas_Criticas', 'Alertas',
      'Gestiones', 'CI', 'CD', 'CP', '%CP', 'Dur_Prom_s', '%Sustantivas',
      'Calidad_QA_%', 'Nota_Justa_%', 'F1_%', 'F2_%', 'F3_%', 'F4_%', 'COPA_%',
      'Riesgo_%', 'Ley_Cobranza', 'SERNAC', 'Insulto', 'Equivocado', 'Ya_Pago',
      'Motivos_%', 'Top_Motivo', 'Contencion_%', 'Postura_Tensa_%', 'Empatia_%', 'Balance_Neto',
      'PPM', '%Fuera_Banda', '%Corte_Abrupto', 'IA_Auditadas', 'Nota_IA_%', 'Alertas_IA'
    ];
    const lines = [
      headers.join(','),
      ...matrizFiltrada.map((row, idx) => [
        idx + 1,
        `"${String(row.entidad).replace(/"/g, '""')}"`,
        row.alertas_criticas,
        `"${(row.alertas || []).map((a) => a.label).join(' | ')}"`,
        row.gestiones, row.ci, row.cd, row.cp, row.cp_pct, row.dur_prom, row.sustantivas_pct,
        row.calidad, row.nota_justa, row.f1, row.f2, row.f3, row.f4, row.copa,
        row.riesgo_pct, row.incumplimiento, row.reclamo, row.insulto, row.equivocado, row.yapago,
        row.motivos_pct, `"${row.top_motivo}"`, row.contencion_pct ?? '', row.postura_tensa_pct, row.empatia_pct, row.balance_neto,
        row.ppm_prom, row.fuera_banda_pct, row.corte_abrupto_pct, row.ia_auditadas, row.ia_nota_prom, row.ia_alertas
      ].join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TOK3M_Matriz_Control_${groupBy}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [matrizFiltrada, groupBy]);

  const incidenciasFiltradas = useMemo(() => {
    const list = data?.incidencias || [];
    if (sevFilter === 'TODAS') return list;
    return list.filter((i) => i.severidad === sevFilter);
  }, [data, sevFilter]);

  const sevCounts = useMemo(() => {
    const list = data?.incidencias || [];
    return {
      TODAS: list.length,
      CRITICA: list.filter((i) => i.severidad === 'CRITICA').length,
      ALTA: list.filter((i) => i.severidad === 'ALTA').length,
      ATENCION: list.filter((i) => i.severidad === 'ATENCION').length,
    };
  }, [data]);

  const handleExportPdf = useCallback(async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    try {
      const r = data.resumen || {};
      const d = data.dominios || {};
      const periodoTxt = fechaInicio && fechaFin ? `${fechaInicio} al ${fechaFin}` : 'Histórico Completo';
      const metaItems = [
        ['Período Analizado', periodoTxt],
        ['Alcance Auditado', `${Number(r.total_gestiones || 0).toLocaleString('es-CL')} gestiones (CI ${r.ci} · CD ${r.cd} · CP ${r.cp})`],
        ['Calidad QA & COPA', `QA ${d.calidad?.final_pct ?? 0}% (Justa ${d.calidad?.nota_justa_pct ?? 0}%) · COPA ${d.calidad?.copa_pct ?? 0}%`],
        ['Riesgo & Compliance', `${d.riesgo?.riesgo_pct ?? 0}% (${d.riesgo?.incumplimiento ?? 0} Ley · ${d.riesgo?.reclamo ?? 0} SERNAC)`],
        ['Clima, Ritmo & Cortes', `Contención ${d.emocional?.contencion_pct ?? '—'}% · ${d.ppm_corte?.ppm_prom ?? 0} PPM · Corte ${d.ppm_corte?.corte_abrupto_pct ?? 0}%`],
        ['Incidencias Activas', `${sevCounts.TODAS} focos detectados (${sevCounts.CRITICA} críticas · ${sevCounts.ALTA} altas)`],
      ];
      await exportTorreControlPdf({
        metaItems,
        refs: { dominiosRef, incidenciasRef, focosRef },
      });
    } finally {
      setExportingPdf(false);
    }
  }, [data, exportingPdf, fechaInicio, fechaFin, sevCounts]);

  const r = data?.resumen || {};
  const d = data?.dominios || {};

  const modalEmps = useMemo(
    () => (evidenciaModal.empsOverride ? evidenciaModal.empsOverride : empsSel),
    [evidenciaModal.empsOverride, empsSel]
  );
  const modalEjes = useMemo(
    () => (evidenciaModal.ejesOverride ? evidenciaModal.ejesOverride : ejesSel),
    [evidenciaModal.ejesOverride, ejesSel]
  );

  const openEntityEvidence = (row, endpoint, tipo, title, subtitle, accentColor = '#ef4444') => {
    setEvidenciaModal({
      open: true,
      endpoint,
      tipo,
      title: `${title} — ${row.entidad}`,
      subtitle,
      accentColor,
      empsOverride: groupBy === 'empresa' ? [row.entidad] : null,
      ejesOverride: groupBy === 'ejecutivo' ? [row.entidad] : null,
    });
  };

  const showCal = colGroup === 'todo' || colGroup === 'calidad';
  const showRisk = colGroup === 'todo' || colGroup === 'riesgo';
  const showRest = colGroup === 'todo' || colGroup === 'resto';

  const ThSort = ({ colKey, label, align = 'right', cls = '' }) => (
    <th
      onClick={() => toggleSort(colKey)}
      className={`py-2.5 px-2.5 font-black uppercase tracking-wider text-[10px] cursor-pointer select-none whitespace-nowrap hover:text-white transition-colors ${
        align === 'left' ? 'text-left' : 'text-right'
      } ${cls}`}
    >
      {label} {sortCfg.key === colKey ? (sortCfg.dir === 'desc' ? '▼' : '▲') : ''}
    </th>
  );

  return (
    <div className="space-y-6 font-['Montserrat'] text-white pb-14">
      {/* CABECERA COMPACTA DE TORRE DE CONTROL */}
      <div className="bg-[#141d2f]/90 backdrop-blur-md border border-cyan-500/25 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <AppleEmoji emoji="🛡️" className="w-9 h-9" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                Matriz Maestra de Control Total
              </span>
              {sevCounts.CRITICA > 0 && (
                <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-500/45 animate-pulse">
                  {sevCounts.CRITICA} Incidencias Críticas
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Torre de Control General &amp; Matriz de Alertas
            </h2>
            {data && (
              <p className="text-xs text-slate-400">
                Alcance: <b className="text-white">{Number(r.total_gestiones || 0).toLocaleString('es-CL')}</b> gestiones ·{' '}
                <b className="text-cyan-300">{r.carteras_activas}</b> carteras ·{' '}
                <b className="text-emerald-300">{r.ejecutivos_activos}</b> ejecutivos ·{' '}
                Sustantivas (&ge;30s): <b className="text-white">{r.sustantivas_pct}%</b> · Duración prom: <b className="text-white">{r.dur_prom_seg}s</b>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!matrizFiltrada.length}
            onClick={handleExportMatrizCsv}
            className="flex items-center gap-1.5 bg-[#0B0F19] hover:border-emerald-500/50 text-gray-200 border border-white/10 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>Sábana Matriz CSV</span>
          </button>
          <button
            type="button"
            disabled={!data || exportingPdf}
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 text-cyan-200 border border-cyan-400/40 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📑'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando Infografía...' : 'Infografía PDF'}</span>
          </button>
        </div>
      </div>

      {/* BLOQUE PRINCIPAL: MATRIZ GIGANTE CROSS-MÓDULO CON ALERTAS */}
      <div className="bg-[#141d2f]/90 backdrop-blur-md border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Ejecutivos / Empresas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setGroupBy('ejecutivo')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                  groupBy === 'ejecutivo'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="👨‍💼" className="w-3.5 h-3.5" /> Por Ejecutivos
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('empresa')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                  groupBy === 'empresa'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AppleEmoji emoji="🏢" className="w-3.5 h-3.5" /> Por Empresas
              </button>
            </div>

            {/* Filtro alertas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              {[
                { id: 'todas', label: `Todas (${matrizRows.length})` },
                { id: 'criticas', label: `Críticas (${matrizRows.filter((x) => x.alertas_criticas > 0).length})` },
                { id: 'con_alerta', label: `Con Alertas (${matrizRows.filter((x) => x.alertas_total > 0).length})` },
              ].map((af) => (
                <button
                  key={af.id}
                  type="button"
                  onClick={() => setAlertFilter(af.id)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                    alertFilter === af.id
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-500/45'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {af.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de bloques de columnas */}
            <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 inline-flex items-center gap-1">
              {[
                { id: 'todo', label: 'Matriz Total' },
                { id: 'calidad', label: 'Calidad & Fases' },
                { id: 'riesgo', label: 'Riesgo & Ley' },
                { id: 'resto', label: 'Motivos·Emoc·PPM·IA' },
              ].map((cg) => (
                <button
                  key={cg.id}
                  type="button"
                  onClick={() => setColGroup(cg.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                    colGroup === cg.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/45'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cg.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchRow}
              onChange={(e) => setSearchRow(e.target.value)}
              placeholder={`Buscar ${groupBy === 'empresa' ? 'empresa' : 'ejecutivo'}...`}
              className="w-48 bg-[#0B0F19] border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Haz clic en cualquier encabezado para ordenar · Haz clic en los números de <b className="text-rose-300">Ley / SERNAC / Insulto</b> o en <b className="text-cyan-300">QA %</b> para abrir la evidencia real de llamadas al instante.
        </p>

        {loadingMatriz ? (
          <div className="py-16 text-center text-xs font-black uppercase tracking-widest text-cyan-300 animate-pulse">
            Construyendo Matriz Maestra Cross-Módulo...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B0F19]/80 max-h-[68vh]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 z-30 bg-[#070B14] border-b border-white/15">
                {/* Agrupadores de Dominio */}
                <tr className="text-[9px] font-black uppercase tracking-widest border-b border-white/10">
                  <th colSpan={4} className="py-1.5 px-3 bg-[#070B14] text-cyan-300 sticky left-0 z-40 border-r border-white/10">
                    Identificación &amp; Alertas Activas
                  </th>
                  <th colSpan={4} className="py-1.5 px-2 text-center text-slate-300 border-r border-white/10">
                    Volumen &amp; Audio
                  </th>
                  {showCal && (
                    <th colSpan={7} className="py-1.5 px-2 text-center text-purple-300 bg-purple-500/10 border-r border-white/10">
                      Módulo Calidad &amp; 4 Fases
                    </th>
                  )}
                  {showRisk && (
                    <th colSpan={6} className="py-1.5 px-2 text-center text-rose-300 bg-rose-500/10 border-r border-white/10">
                      Riesgo &amp; Ley 19.628 (Clic = Evidencia)
                    </th>
                  )}
                  {showRest && (
                    <>
                      <th colSpan={2} className="py-1.5 px-2 text-center text-amber-300 bg-amber-500/10 border-r border-white/10">
                        Motivos (CD+CP)
                      </th>
                      <th colSpan={4} className="py-1.5 px-2 text-center text-pink-300 bg-pink-500/10 border-r border-white/10">
                        Clima Emocional
                      </th>
                      <th colSpan={3} className="py-1.5 px-2 text-center text-cyan-300 bg-cyan-500/10 border-r border-white/10">
                        Ritmo PPM &amp; Cortes
                      </th>
                      <th colSpan={3} className="py-1.5 px-2 text-center text-indigo-300 bg-indigo-500/10">
                        Auditoría IA Qwen
                      </th>
                    </>
                  )}
                </tr>

                {/* Columnas reales */}
                <tr className="text-slate-400">
                  <th className="py-2.5 px-2 text-center sticky left-0 z-40 bg-[#070B14] border-r border-white/5">#</th>
                  <ThSort colKey="entidad" label={groupBy === 'empresa' ? 'Empresa / Cartera' : 'Ejecutivo'} align="left" cls="sticky left-8 z-40 bg-[#070B14] min-w-[205px] border-r border-white/5" />
                  <ThSort colKey="alertas_criticas" label="Alertas" align="left" cls="min-w-[165px] bg-[#070B14] border-r border-white/5" />
                  <th className="py-2.5 px-2 text-center bg-[#070B14] border-r border-white/10 text-[10px] font-black uppercase">Acción</th>

                  <ThSort colKey="gestiones" label="Gest." />
                  <ThSort colKey="cp_pct" label="% CP" />
                  <ThSort colKey="dur_prom" label="Dur(s)" />
                  <ThSort colKey="sustantivas_pct" label="% >=30s" cls="border-r border-white/10" />

                  {showCal && (
                    <>
                      <ThSort colKey="calidad" label="QA %" cls="text-cyan-300" />
                      <ThSort colKey="nota_justa" label="Justa %" />
                      <ThSort colKey="f1" label="F1" />
                      <ThSort colKey="f2" label="F2" />
                      <ThSort colKey="f3" label="F3" />
                      <ThSort colKey="f4" label="F4" />
                      <ThSort colKey="copa" label="COPA %" cls="text-emerald-300 border-r border-white/10" />
                    </>
                  )}

                  {showRisk && (
                    <>
                      <ThSort colKey="riesgo_pct" label="Riesgo %" cls="text-rose-300" />
                      <ThSort colKey="incumplimiento" label="Ley" cls="text-rose-300" />
                      <ThSort colKey="reclamo" label="SERNAC" cls="text-amber-300" />
                      <ThSort colKey="insulto" label="Insulto" cls="text-red-300" />
                      <ThSort colKey="equivocado" label="Equiv." />
                      <ThSort colKey="yapago" label="Ya Pagó" cls="border-r border-white/10" />
                    </>
                  )}

                  {showRest && (
                    <>
                      <ThSort colKey="motivos_pct" label="Mot. %" cls="text-amber-300" />
                      <ThSort colKey="top_motivo" label="Top Motivo" align="left" cls="border-r border-white/10 min-w-[130px]" />

                      <ThSort colKey="contencion_pct" label="Cont. %" cls="text-pink-300" />
                      <ThSort colKey="postura_tensa_pct" label="Tensa %" />
                      <ThSort colKey="empatia_pct" label="Empat. %" />
                      <ThSort colKey="balance_neto" label="Bal. Neto" cls="border-r border-white/10" />

                      <ThSort colKey="ppm_prom" label="PPM" cls="text-cyan-300" />
                      <ThSort colKey="fuera_banda_pct" label="Fuera %" />
                      <ThSort colKey="corte_abrupto_pct" label="Corte %" cls="border-r border-white/10" />

                      <ThSort colKey="ia_auditadas" label="Aud. IA" />
                      <ThSort colKey="ia_nota_prom" label="Nota IA" />
                      <ThSort colKey="ia_alertas" label="Alert. IA" />
                    </>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5 font-mono text-[11px]">
                {matrizFiltrada.map((row, idx) => (
                  <tr key={row.entidad} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2.5 px-2 text-center sticky left-0 z-20 bg-[#0B0F19] border-r border-white/5 font-bold text-slate-400">
                      {idx + 1}
                    </td>

                    <td className="py-2.5 px-2.5 sticky left-8 z-20 bg-[#0B0F19] border-r border-white/5 font-sans font-black text-white whitespace-normal break-words max-w-[230px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (groupBy === 'ejecutivo') onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.entidad });
                          else onInvestigate?.({ targetView: 'calidad', empresa: row.entidad });
                        }}
                        className="text-left hover:text-cyan-300 transition-colors cursor-pointer"
                        title={groupBy === 'ejecutivo' ? 'Abrir Ficha 360° de este ejecutivo' : 'Enfocar módulos en esta empresa'}
                      >
                        {row.entidad}
                      </button>
                    </td>

                    <td className="py-2.5 px-2.5 border-r border-white/5 font-sans">
                      {row.alertas.length === 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                          Sin Alertas
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {row.alertas.map((a) => (
                            <span
                              key={a.code}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                                a.sev === 'crit'
                                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                                  : 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                              }`}
                            >
                              {a.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-2 text-center border-r border-white/10 font-sans whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEntityEvidence(
                            row,
                            '/calidad/evidencia',
                            'FINAL',
                            'Incumplimientos QA',
                            'Llamadas con incumplimiento de protocolo',
                            '#a855f7'
                          )}
                          title="Ver llamadas que no cumplen calidad"
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-purple-500/25 border border-white/10 text-[9px] font-black text-purple-200 cursor-pointer"
                        >
                          🔍
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (groupBy === 'ejecutivo') onInvestigate?.({ targetView: 'ejecutivo360', ejecutivo: row.entidad });
                            else onInvestigate?.({ targetView: 'riesgo', empresa: row.entidad });
                          }}
                          className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/35 text-[9px] font-black text-cyan-200 cursor-pointer"
                        >
                          {groupBy === 'ejecutivo' ? '360°' : 'Foco'}
                        </button>
                      </div>
                    </td>

                    <td className="py-2.5 px-2.5 text-right text-slate-200 font-bold">{row.gestiones.toLocaleString('es-CL')}</td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300">{row.cp_pct}%</td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300">{row.dur_prom}s</td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300 border-r border-white/10">{row.sustantivas_pct}%</td>

                    {showCal && (
                      <>
                        <td className="py-2.5 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEntityEvidence(row, '/calidad/evidencia', 'FINAL', 'Incumplimientos QA', 'Protocolos omitidos', '#38bdf8')}
                            className={`font-black cursor-pointer hover:underline ${
                              row.calidad < 65 ? 'text-rose-300' : row.calidad < 80 ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {row.calidad}%
                          </button>
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-300">{row.nota_justa}%</td>
                        <td className={`py-2.5 px-2.5 text-right ${row.f1 < 65 ? 'text-rose-300' : 'text-slate-300'}`}>{row.f1}%</td>
                        <td className={`py-2.5 px-2.5 text-right ${row.f2 < 65 ? 'text-rose-300' : 'text-slate-300'}`}>{row.f2}%</td>
                        <td className={`py-2.5 px-2.5 text-right ${row.f3 < 40 ? 'text-rose-300' : 'text-slate-300'}`}>{row.f3}%</td>
                        <td className={`py-2.5 px-2.5 text-right ${row.f4 < 65 ? 'text-rose-300' : 'text-slate-300'}`}>{row.f4}%</td>
                        <td className="py-2.5 px-2.5 text-right font-bold text-emerald-300 border-r border-white/10">{row.copa}%</td>
                      </>
                    )}

                    {showRisk && (
                      <>
                        <td className={`py-2.5 px-2.5 text-right font-black ${row.riesgo_pct >= 5 ? 'text-rose-300' : row.riesgo_pct >= 2 ? 'text-amber-300' : 'text-emerald-300'}`}>
                          {row.riesgo_pct}%
                        </td>
                        <td className="py-2.5 px-2.5 text-right">
                          {row.incumplimiento > 0 ? (
                            <button
                              type="button"
                              onClick={() => openEntityEvidence(row, '/riesgo/evidencia', 'INCUMPLIMIENTO', 'Ley de Cobranza (CI)', 'Revelación de deuda a tercero', '#ef4444')}
                              className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/50 font-black cursor-pointer hover:bg-rose-500/40"
                            >
                              {row.incumplimiento}
                            </button>
                          ) : <span className="text-slate-600">0</span>}
                        </td>
                        <td className="py-2.5 px-2.5 text-right">
                          {row.reclamo > 0 ? (
                            <button
                              type="button"
                              onClick={() => openEntityEvidence(row, '/riesgo/evidencia', 'RECLAMO', 'Amenaza SERNAC / Reclamo', 'Escalamiento regulatorio o cese', '#ef4444')}
                              className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-500/50 font-black cursor-pointer hover:bg-amber-500/40"
                            >
                              {row.reclamo}
                            </button>
                          ) : <span className="text-slate-600">0</span>}
                        </td>
                        <td className="py-2.5 px-2.5 text-right">
                          {row.insulto > 0 ? (
                            <button
                              type="button"
                              onClick={() => openEntityEvidence(row, '/riesgo/evidencia', 'INSULTO', 'Hostilidad y Groserías', 'Lenguaje ofensivo detectado', '#f43f5e')}
                              className="px-1.5 py-0.5 rounded bg-red-500/25 text-red-200 border border-red-500/50 font-black cursor-pointer hover:bg-red-500/40"
                            >
                              {row.insulto}
                            </button>
                          ) : <span className="text-slate-600">0</span>}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-300">{row.equivocado}</td>
                        <td className="py-2.5 px-2.5 text-right text-slate-300 border-r border-white/10">{row.yapago}</td>
                      </>
                    )}

                    {showRest && (
                      <>
                        <td className="py-2.5 px-2.5 text-right font-bold text-amber-300">{row.motivos_pct}%</td>
                        <td className="py-2.5 px-2.5 text-left font-sans text-[10px] text-slate-200 border-r border-white/10 whitespace-nowrap">{row.top_motivo}</td>

                        <td className={`py-2.5 px-2.5 text-right font-bold ${row.contencion_pct !== null && row.contencion_pct < 15 ? 'text-rose-300' : 'text-pink-300'}`}>
                          {row.contencion_pct !== null ? `${row.contencion_pct}%` : '—'}
                        </td>
                        <td className={`py-2.5 px-2.5 text-right ${row.postura_tensa_pct >= 15 ? 'text-amber-300' : 'text-slate-300'}`}>{row.postura_tensa_pct}%</td>
                        <td className="py-2.5 px-2.5 text-right text-cyan-300">{row.empatia_pct}%</td>
                        <td className={`py-2.5 px-2.5 text-right border-r border-white/10 ${row.balance_neto >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {row.balance_neto >= 0 ? `+${row.balance_neto}` : row.balance_neto}
                        </td>

                        <td className={`py-2.5 px-2.5 text-right font-bold ${row.ppm_prom > 0 && (row.ppm_prom < 110 || row.ppm_prom > 190) ? 'text-amber-300' : 'text-cyan-300'}`}>
                          {row.ppm_prom}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-300">{row.fuera_banda_pct}%</td>
                        <td className={`py-2.5 px-2.5 text-right border-r border-white/10 ${row.corte_abrupto_pct >= 45 ? 'text-rose-300 font-bold' : 'text-slate-300'}`}>
                          {row.corte_abrupto_pct}%
                        </td>

                        <td className="py-2.5 px-2.5 text-right text-slate-300">{row.ia_auditadas}</td>
                        <td className="py-2.5 px-2.5 text-right text-indigo-300 font-bold">{row.ia_nota_prom}%</td>
                        <td className="py-2.5 px-2.5 text-right">
                          {row.ia_alertas > 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-200 border border-indigo-400/50 font-black">
                              {row.ia_alertas}
                            </span>
                          ) : <span className="text-slate-600">0</span>}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RESUMEN 8 DOMINIOS + BANDEJA DE INCIDENCIAS */}
      {!loading && data && (
        <>
          <div ref={dominiosRef} className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              { id: 'calidad', title: 'Calidad QA', val: `${d.calidad?.final_pct ?? 0}%`, sub: `Justa ${d.calidad?.nota_justa_pct ?? 0}%`, icon: '🎯', cls: 'border-purple-500/30 text-purple-300' },
              { id: 'calidad', title: 'COPA (CP)', val: `${d.calidad?.copa_pct ?? 0}%`, sub: `F3 ${d.calidad?.fases?.[2]?.promedio ?? 0}%`, icon: '✅', cls: 'border-emerald-500/30 text-emerald-300' },
              { id: 'riesgo', title: 'Riesgo Global', val: `${d.riesgo?.riesgo_pct ?? 0}%`, sub: `Ley ${d.riesgo?.incumplimiento ?? 0} · SERNAC ${d.riesgo?.reclamo ?? 0}`, icon: '🚨', cls: 'border-rose-500/35 text-rose-300' },
              { id: 'pago', title: 'Motivos CD+CP', val: `${d.motivos?.motivos_pct ?? 0}%`, sub: d.motivos?.top_3?.[0]?.key || '—', icon: '💰', cls: 'border-amber-500/30 text-amber-300' },
              { id: 'emocional', title: 'Contención', val: `${d.emocional?.contencion_pct ?? '—'}%`, sub: `Tensa ${d.emocional?.postura_tensa_pct ?? 0}%`, icon: '🎭', cls: 'border-pink-500/30 text-pink-300' },
              { id: 'ppm', title: 'PPM & Cortes', val: `${d.ppm_corte?.ppm_prom ?? 0}`, sub: `Corte ${d.ppm_corte?.corte_abrupto_pct ?? 0}%`, icon: '⏱️', cls: 'border-cyan-500/30 text-cyan-300' },
              { id: 'operacion', title: 'Cob. Whisper', val: `${d.operacion?.tasa_cobertura_transcripcion ?? '—'}%`, sub: `CRM ${Number(d.operacion?.total_gestiones_crm || 0).toLocaleString('es-CL')}`, icon: '⚙️', cls: 'border-sky-500/30 text-sky-300' },
              { id: 'bot_qa', title: 'Bots & IA', val: `${d.bots_ia?.bot_discrepancia_pct ?? 0}%`, sub: `IA Alertas: ${d.bots_ia?.ia_alertas ?? 0}`, icon: '🤖', cls: 'border-indigo-500/30 text-indigo-300' },
            ].map((card, i) => (
              <button
                key={`${card.id}-${i}`}
                type="button"
                onClick={() => onInvestigate?.({ targetView: card.id })}
                className={`bg-[#141d2f]/85 hover:bg-[#1a253d] border rounded-2xl p-3.5 text-left transition-all cursor-pointer space-y-1 ${card.cls}`}
              >
                <div className="flex justify-between items-center text-[9px] font-black uppercase">
                  <span>{card.title}</span>
                  <AppleEmoji emoji={card.icon} className="w-3.5 h-3.5" />
                </div>
                <p className="text-xl font-black font-mono text-white">{card.val}</p>
                <p className="text-[10px] font-mono text-slate-400 truncate">{card.sub}</p>
              </button>
            ))}
          </div>

          <div ref={incidenciasRef} className="bg-[#141d2f]/85 border border-white/10 rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <AppleEmoji emoji="⚠️" className="w-4 h-4" /> Incidencias Detectadas en el Alcance
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {['TODAS', 'CRITICA', 'ALTA', 'ATENCION'].map((sv) => (
                  <button
                    key={sv}
                    type="button"
                    onClick={() => setSevFilter(sv)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
                      sevFilter === sv ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' : 'bg-[#0B0F19] text-slate-400 border-white/10'
                    }`}
                  >
                    {sv} ({sevCounts[sv]})
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {incidenciasFiltradas.map((inc) => {
                const st = SEV_STYLE[inc.severidad] || SEV_STYLE.ATENCION;
                return (
                  <div key={inc.id} className={`rounded-2xl border p-4 flex flex-col justify-between gap-2.5 ${st.card}`}>
                    <div>
                      <div className="flex justify-between items-center gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border ${st.badge}`}>{st.label} · {inc.dominio}</span>
                        <span className="text-xs font-mono font-black text-white">{inc.metrica}</span>
                      </div>
                      <h4 className="text-xs font-black text-white">{inc.titulo}</h4>
                      <p className="text-[11px] text-slate-300 mt-0.5">{inc.detalle}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                      {inc.evidencia && (
                        <button
                          type="button"
                          onClick={() => setEvidenciaModal({
                            open: true,
                            endpoint: inc.evidencia.endpoint,
                            tipo: inc.evidencia.tipo,
                            title: inc.evidencia.title,
                            subtitle: inc.evidencia.subtitle,
                            accentColor: inc.evidencia.accentColor || '#ef4444',
                            empsOverride: null,
                            ejesOverride: inc.evidencia.ejesOverride || null,
                          })}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase text-white cursor-pointer"
                        >
                          🔍 Ver Verbatims
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInvestigate?.({
                          targetView: inc.targetView,
                          empresa: inc.focusEmpresa || null,
                          ejecutivo: inc.focusEjecutivo || null,
                        })}
                        className="ml-auto px-2.5 py-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-500/35 border border-cyan-400/40 text-[10px] font-black uppercase text-cyan-200 cursor-pointer"
                      >
                        Investigar →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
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
        empsSel={modalEmps}
        ejesSel={modalEjes}
        contSel={contSel}
      />
    </div>
  );
}
