import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import AppleEmoji from './AppleEmoji';

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toAccentInsensitivePattern(term) {
  const map = {
    a: '[aáàäâ]',
    e: '[eéèëê]',
    i: '[iíìïî]',
    o: '[oóòöô]',
    u: '[uúùüû]',
    n: '[nñ]',
  };
  return escapeRegex(String(term).trim().toLowerCase())
    .split('')
    .map((ch) => map[ch] || ch)
    .join('')
    .replace(/\\ /g, '\\s+');
}

function renderHighlightedTranscript(text, terms = []) {
  if (!text) return <span className="italic text-slate-500">Transcripción no disponible en este registro.</span>;
  const cleanTerms = [...new Set((terms || []).map((t) => String(t || '').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!cleanTerms.length) return text;

  const unionPat = cleanTerms.map(toAccentInsensitivePattern).join('|');
  const re = new RegExp(`(^|[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ])(${unionPat})(?=$|[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ])`, 'gi');

  const nodes = [];
  let lastIndex = 0;
  let match;
  let keyIdx = 0;

  while ((match = re.exec(text)) !== null) {
    const prefix = match[1] || '';
    const hit = match[2] || '';
    const hitStart = match.index + prefix.length;

    if (hitStart > lastIndex) {
      nodes.push(text.slice(lastIndex, hitStart));
    }
    nodes.push(
      <mark
        key={`m-${keyIdx++}-${hitStart}`}
        className="bg-amber-400/25 text-amber-200 border border-amber-400/50 px-1 py-0.2 rounded font-bold shadow-[0_0_8px_rgba(251,191,36,0.2)]"
        title="Término que activó la bandera"
      >
        {hit}
      </mark>
    );
    lastIndex = hitStart + hit.length;
    if (re.lastIndex === match.index) re.lastIndex++;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes.length ? nodes : text;
}

export default function EvidenciaCasosModal({
  isOpen,
  onClose,
  endpoint, // e.g. '/riesgo/evidencia' o '/motivos/evidencia'
  tipo,
  title,
  subtitle,
  accentColor = '#ef4444',
  fechaInicio = '',
  fechaFin = '',
  empsSel = [],
  ejesSel = [],
  contSel = [],
  excluirVars = [],
}) {
  const [loading, setLoading] = useState(false);
  const [casos, setCasos] = useState([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(60);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const empsKey = Array.isArray(empsSel) ? empsSel.join(',') : '';
  const ejesKey = Array.isArray(ejesSel) ? ejesSel.join(',') : '';
  const contKey = Array.isArray(contSel) ? contSel.join(',') : '';
  const excluirKey = Array.isArray(excluirVars) ? excluirVars.join(',') : '';

  const buildParams = useCallback((customLimit) => {
    const p = { tipo, limit: customLimit };
    if (fechaInicio) p.inicio = fechaInicio;
    if (fechaFin) p.fin = fechaFin;
    if (empsKey) p.empresas = empsKey;
    if (ejesKey) p.ejecutivos = ejesKey;
    if (contKey) p.contactos = contKey;
    if (excluirKey) p.excluir = excluirKey;
    if (searchQuery.trim()) p.search = searchQuery.trim();
    return p;
  }, [tipo, fechaInicio, fechaFin, empsKey, ejesKey, contKey, excluirKey, searchQuery]);

  const fetchCases = useCallback(async () => {
    if (!isOpen || !endpoint || !tipo) return;
    setLoading(true);
    try {
      const res = await api.get(endpoint, { params: buildParams(limit) });
      setCasos(res.data?.casos || []);
      setTotal(Number(res.data?.total || 0));
    } catch (e) {
      console.error('Error cargando evidencia:', e);
      setCasos([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [isOpen, endpoint, tipo, limit, buildParams]);

  useEffect(() => {
    if (isOpen) {
      fetchCases();
    } else {
      setSearchInput('');
      setSearchQuery('');
      setLimit(60);
    }
  }, [isOpen, fetchCases]);

  const handleExportSabanaCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const res = await api.get(endpoint, { params: buildParams(1000) });
      const rows = res.data?.casos || [];
      if (!rows.length) return;

      const headers = ['Fecha', 'Hora', 'RUT_Cliente', 'Telefono', 'Ejecutivo', 'Cartera', 'Contacto', 'Duracion_seg', 'Nota_QA', 'PPM', 'Banderas_Detectadas', 'Gatillantes_Detectados', 'Transcripcion'];
      const lines = [
        headers.join(','),
        ...rows.map((c) => {
          const banderasStr = (c.banderas || []).map((b) => b.nombre || b.codigo).join(' | ');
          const gatillantesStr = (c.terminos_resaltar || []).join(', ');
          return [
            `"${c.fecha || ''}"`,
            `"${c.hora || ''}"`,
            `"${String(c.rut || '').replace(/"/g, '""')}"`,
            `"${c.telefono || ''}"`,
            `"${String(c.ejecutivo || '').replace(/"/g, '""')}"`,
            `"${String(c.empresa || '').replace(/"/g, '""')}"`,
            `"${c.contacto || ''}"`,
            c.duracion ?? 0,
            c.evaluacion ?? 0,
            c.ppm ?? 0,
            `"${banderasStr.replace(/"/g, '""')}"`,
            `"${gatillantesStr.replace(/"/g, '""')}"`,
            `"${String(c.transcripcion || '').replace(/"/g, '""')}"`,
          ].join(',');
        }),
      ];
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TOK3M_Evidencia_${String(tipo).replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Error exportando sábana CSV:', e);
    } finally {
      setExportingCsv(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md font-['Montserrat']">
      <div className="bg-[#0F172A] border border-white/15 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-white/10 bg-[#141D2F] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border"
                style={{ color: accentColor, borderColor: `${accentColor}55`, backgroundColor: `${accentColor}1a` }}
              >
                Evidencia Real &amp; Verbatims
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-cyan-300 border border-slate-700">
                {total.toLocaleString('es-CL')} casos detectados
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={handleExportSabanaCsv}
              disabled={exportingCsv || total === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all cursor-pointer disabled:opacity-40"
            >
              <AppleEmoji emoji="📥" size={14} />
              <span>{exportingCsv ? 'Exportando...' : 'Sábana CSV (máx 1.000)'}</span>
            </button>
            <button
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              ✕ Cerrar
            </button>
          </div>
        </div>

        {/* Buscador interno */}
        <form
          onSubmit={(e) => { e.preventDefault(); setSearchQuery(searchInput); }}
          className="px-5 py-3 border-b border-white/10 bg-[#0B0F19] flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Filtrar casos por RUT, teléfono, ejecutivo o palabra en transcripción..."
            className="flex-1 min-w-[220px] bg-[#141D2F] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => { setSearchInput(''); setSearchQuery(''); }}
              className="text-xs text-rose-400 font-bold px-2 cursor-pointer"
            >
              Limpiar
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
          >
            Filtrar
          </button>
        </form>

        {/* Lista de Casos */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-16 text-center text-xs text-cyan-300 font-bold uppercase tracking-widest animate-pulse">
              Cargando transcripciones y metadata real...
            </div>
          ) : casos.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">
              No se encontraron casos con transcripción para los filtros activos.
            </div>
          ) : (
            casos.map((c, idx) => (
              <div key={`${c.fecha}_${c.hora}_${c.telefono}_${idx}`} className="rounded-2xl bg-[#141D2F] border border-white/10 p-4 space-y-2.5 hover:border-white/25 transition-all">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded font-black border ${
                      c.contacto === 'CP' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' :
                      c.contacto === 'CD' ? 'bg-sky-500/15 text-sky-300 border-sky-500/35' :
                      'bg-purple-500/15 text-purple-300 border-purple-500/35'
                    }`}>{c.contacto}</span>
                    <span className="font-bold text-white">{c.ejecutivo}</span>
                    <span className="text-slate-500">•</span>
                    <span className="text-cyan-300 font-semibold">{c.empresa}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-slate-400">
                    <span>RUT: <b className="text-slate-200">{c.rut || '—'}</b></span>
                    <span>Fono: <b className="text-slate-200">{c.telefono}</b></span>
                    <span>{c.fecha} {c.hora}</span>
                    <span className="text-amber-300">{c.duracion}s · QA {c.evaluacion}%</span>
                  </div>
                </div>
                {Array.isArray(c.banderas) && c.banderas.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                      <AppleEmoji emoji="🚩" size={12} /> Por qué se levantó:
                    </span>
                    {c.banderas.map((b, bIdx) => (
                      <div key={`${b.codigo}-${bIdx}`} className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase border"
                          style={{ color: accentColor, borderColor: `${accentColor}55`, backgroundColor: `${accentColor}1a` }}
                        >
                          {b.nombre}
                        </span>
                        {b.regla && (
                          <span className="text-[10px] text-slate-300 font-medium">
                            ({b.regla})
                          </span>
                        )}
                        {Array.isArray(b.terminos) && b.terminos.length > 0 && (
                          <span className="flex flex-wrap items-center gap-1">
                            {b.terminos.map((t) => (
                              <span
                                key={t}
                                className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-400/40 text-[10px] font-mono font-bold"
                              >
                                "{t}"
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-200 leading-relaxed bg-[#0B0F19]/80 p-3 rounded-xl border border-white/5">
                  {renderHighlightedTranscript(c.transcripcion, c.terminos_resaltar)}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-[#141D2F] flex items-center justify-between text-xs text-slate-400">
          <span>Mostrando <b className="text-white">{casos.length}</b> de <b className="text-white">{total.toLocaleString('es-CL')}</b> casos reales</span>
          <div className="flex items-center gap-2">
            {casos.length < total && limit < 300 && (
              <button
                onClick={() => setLimit((l) => Math.min(300, l + 100))}
                className="px-3.5 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 text-cyan-200 hover:text-white border border-cyan-500/40 font-bold cursor-pointer"
              >
                Cargar más casos
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

