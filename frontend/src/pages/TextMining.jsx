import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import AppleEmoji from '../components/AppleEmoji';
import { exportTextMiningPdf } from '../utils/textminingPdf';
import * as d3 from 'd3';
import cloud from 'd3-cloud';
import axios from 'axios';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
  ReferenceLine
} from 'recharts';

const SERVER_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8000/api'
  : 'https://considerate-charm-production-d8f6.up.railway.app/api';

const api = axios.create({ baseURL: SERVER_URL });

const CLOUD_COLORS = ['#2dd4bf', '#38bdf8', '#818cf8', '#34d399', '#60a5fa', '#a78bfa'];

const getPolarityColor = (item) => {
  const z = Number(item?.z_log_odds || 0);
  const lift = Number(item?.lift_cp || 1);
  if (z >= 1.5 || lift >= 1.3) return '#10b981'; // Pro Compromiso (CP)
  if (z <= -1.5 || lift <= 0.75) return '#f43f5e'; // Fricción / Sin Acuerdo (CD)
  return '#38bdf8'; // Neutro / Estructural
};

const PhraseTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const r = payload[0].payload || {};
    return (
      <div className="bg-[#0B0F19]/95 border border-teal-500/40 p-3 rounded-xl shadow-2xl backdrop-blur-xl space-y-1">
        <p className="text-xs font-black text-white uppercase">"{r.phrase || r.word}"</p>
        <div className="text-[11px] font-mono text-gray-300 space-y-0.5">
          <div>Menciones: <b className="text-teal-300">{Number(r.count || 0).toLocaleString('es-CL')}</b></div>
          <div>Presencia: <b className="text-sky-300">{Number(r.pct_calls || 0).toFixed(1)}%</b> ({r.docs || 0} llam.)</div>
          <div>Lift CP/CD: <b className={r.lift_cp >= 1.3 ? 'text-emerald-300' : r.lift_cp <= 0.75 ? 'text-rose-300' : 'text-gray-300'}>{Number(r.lift_cp || 1).toFixed(2)}x</b></div>
          {r.z_log_odds !== undefined && (
            <div>Fightin' Words Z: <b className={r.z_log_odds >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{r.z_log_odds > 0 ? `+${r.z_log_odds}` : r.z_log_odds}</b></div>
          )}
        </div>
      </div>
    );
  }
  return null;
};

const TextMining = ({
  data = {},
  isFetching = false,
  excludeScript = false,
  minDur = 0,
  onToggleExcludeScript,
  onToggleMinDur,
  fechaInicio,
  fechaFin,
  empsSel = [],
  ejesSel = [],
  contSel = []
}) => {
  const svgRef = useRef(null);
  const netSvgRef = useRef(null);
  const kpisRef = useRef(null);
  const cloudRef = useRef(null);
  const networkRef = useRef(null);

  const [tab, setTab] = useState('nube'); // 'nube' | 'red' | 'frases' | 'kwic'
  const [cloudColorMode, setCloudColorMode] = useState('polarity'); // 'polarity' | 'palette'
  const [isDrawing, setIsDrawing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [auditResult, setAuditResult] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [expandedSnippets, setExpandedSnippets] = useState({});
  const [hoveredNode, setHoveredNode] = useState(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const payload = useMemo(() => {
    if (Array.isArray(data)) {
      return {
        stats: { total_universe: 0, sample_size: 0, total_tokens: 0, unique_vocab: data.length, avg_words_per_call: 0 },
        words: data.map(d => ({ word: d.word || d.palabra, count: Number(d.count || d.conteo || 0), docs: Number(d.count || 0), pct_calls: 0, lift_cp: 1, z_log_odds: 0 })),
        bigrams: [], trigrams: [], cp_winners: [], cd_friction: [], themes: [], emerging: [],
        cooccurrence: { nodes: [], links: [] }, cartera_signatures: []
      };
    }
    return data && typeof data === 'object' ? data : {};
  }, [data]);

  const stats = payload.stats || {};
  const words = useMemo(() => (Array.isArray(payload.words) ? payload.words : []), [payload.words]);
  const bigrams = useMemo(() => (Array.isArray(payload.bigrams) ? payload.bigrams : []), [payload.bigrams]);
  const trigrams = useMemo(() => (Array.isArray(payload.trigrams) ? payload.trigrams : []), [payload.trigrams]);
  const cpWinners = useMemo(() => (Array.isArray(payload.cp_winners) ? payload.cp_winners : []), [payload.cp_winners]);
  const cdFriction = useMemo(() => (Array.isArray(payload.cd_friction) ? payload.cd_friction : []), [payload.cd_friction]);
  const themes = useMemo(() => (Array.isArray(payload.themes) ? payload.themes : []), [payload.themes]);
  const emerging = useMemo(() => (Array.isArray(payload.emerging) ? payload.emerging : []), [payload.emerging]);
  const cooccurrence = useMemo(() => payload.cooccurrence || { nodes: [], links: [] }, [payload.cooccurrence]);
  const carteraSigs = useMemo(() => (Array.isArray(payload.cartera_signatures) ? payload.cartera_signatures : []), [payload.cartera_signatures]);

  // Datos combinados para el gráfico divergente "Fightin' Words" (Z-Score Log-Odds CP vs CD)
  const fightinData = useMemo(() => {
    const left = [...cdFriction].slice(0, 8).map((c) => ({
      term: c.word,
      z: Number(c.z_log_odds || 0),
      lift_cp: c.lift_cp,
      cp_rate: c.cp_rate,
      cd_rate: c.cd_rate,
      count: c.count,
      docs: c.docs,
      pct_calls: c.pct_calls,
      side: 'CD'
    }));
    const right = [...cpWinners].slice(0, 8).map((c) => ({
      term: c.word,
      z: Number(c.z_log_odds || 0),
      lift_cp: c.lift_cp,
      cp_rate: c.cp_rate,
      cd_rate: c.cd_rate,
      count: c.count,
      docs: c.docs,
      pct_calls: c.pct_calls,
      side: 'CP'
    }));
    return [...right, ...left].sort((a, b) => b.z - a.z);
  }, [cpWinners, cdFriction]);

  const runKwicAudit = useCallback(async (termToSearch) => {
    const clean = String(termToSearch || '').trim();
    if (clean.length < 2) {
      setAuditResult(null);
      return;
    }
    setIsSearching(true);
    setExpandedSnippets({});
    try {
      const params = new URLSearchParams({ word: clean });
      if (fechaInicio) params.append('inicio', fechaInicio);
      if (fechaFin) params.append('fin', fechaFin);
      if (empsSel && empsSel.length > 0) params.append('empresas', empsSel.join(','));
      if (ejesSel && ejesSel.length > 0) params.append('ejecutivos', ejesSel.join(','));
      if (contSel && contSel.length > 0) params.append('contactos', contSel.join(','));
      if (minDur > 0) params.append('min_dur', String(minDur));
      if (excludeScript) params.append('exclude_script', '1');

      const res = await api.get(`/textmining/audit?${params.toString()}`);
      setAuditResult(res.data || { count: 0, snippets: [], co_words: [] });
    } catch (e) {
      console.error('Error buscando KWIC:', e);
      setAuditResult({ count: 0, snippets: [], co_words: [] });
    } finally {
      setIsSearching(false);
    }
  }, [fechaInicio, fechaFin, empsSel, ejesSel, contSel, minDur, excludeScript]);

  const inspectWordInKwic = useCallback((w) => {
    setSearchTerm(w);
    setTab('kwic');
    runKwicAudit(w);
  }, [runKwicAudit]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchTerm.trim().length >= 2) {
        runKwicAudit(searchTerm);
      } else {
        setAuditResult(null);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [searchTerm, runKwicAudit]);

  // ── 1. Nube Conceptual D3 (con modo Polaridad CP vs CD) ──
  useEffect(() => {
    if (tab !== 'nube' || !words.length) {
      setIsDrawing(false);
      return;
    }
    setIsDrawing(true);

    const renderTimeout = setTimeout(() => {
      const svgElement = d3.select(svgRef.current);
      if (!svgElement.node()) {
        setIsDrawing(false);
        return;
      }
      svgElement.selectAll('*').remove();

      const isMobile = window.innerWidth < 768;
      const containerWidth = svgRef.current?.parentNode?.clientWidth || 720;
      const width = Math.max(320, containerWidth);
      const height = isMobile ? 320 : 420;

      const cloudWords = words.slice(0, 95).map(d => ({
        text: String(d.word || ''),
        count: Number(d.count || 1),
        lift_cp: Number(d.lift_cp || 1),
        z_log_odds: Number(d.z_log_odds || 0),
        size: Math.max(12, Math.min(isMobile ? 38 : 60, Math.log2(Math.max(2, Number(d.count || 1))) * (isMobile ? 4 : 5.2)))
      })).filter(w => w.text.length > 0);

      const layout = cloud()
        .size([width, height])
        .words(cloudWords)
        .padding(isMobile ? 3 : 4)
        .rotate(() => (isMobile ? 0 : (~~(Math.random() * 2) * 90)))
        .font('Montserrat, Inter, sans-serif')
        .fontSize(d => d.size)
        .on('end', (computedWords) => {
          const svg = svgElement
            .attr('width', width)
            .attr('height', height)
            .attr('viewBox', `0 0 ${width} ${height}`)
            .append('g')
            .attr('transform', `translate(${width / 2},${height / 2})`);

          svg.selectAll('text')
            .data(computedWords)
            .enter()
            .append('text')
            .style('font-size', d => `${d.size}px`)
            .style('font-family', 'Montserrat, Inter, sans-serif')
            .style('font-weight', '900')
            .style('cursor', 'pointer')
            .style('fill', (d, i) => cloudColorMode === 'polarity' ? getPolarityColor(d) : CLOUD_COLORS[i % CLOUD_COLORS.length])
            .attr('text-anchor', 'middle')
            .attr('transform', d => `translate(${[d.x, d.y]})rotate(${d.rotate})`)
            .text(d => d.text)
            .style('opacity', 0.92)
            .on('click', (_, d) => inspectWordInKwic(d.text))
            .append('title')
            .text(d => `${d.text.toUpperCase()}: ${d.count.toLocaleString('es-CL')} menciones · Lift CP: ${d.lift_cp}x (clic para KWIC)`);

          setIsDrawing(false);
        });

      layout.start();
    }, 120);

    return () => clearTimeout(renderTimeout);
  }, [tab, words, cloudColorMode, inspectWordInKwic]);

  // ── 2. Grafo Interactivo D3 Force-Directed (Red de Co-ocurrencia Semántica PMI) ──
  useEffect(() => {
    if (tab !== 'red' || !cooccurrence.nodes?.length) return;

    const svgEl = d3.select(netSvgRef.current);
    if (!svgEl.node()) return;
    svgEl.selectAll('*').remove();

    const width = Math.max(360, netSvgRef.current?.parentNode?.clientWidth || 780);
    const height = 470;

    // Clonar para evitar que D3 mute el payload memoizado
    const nodes = cooccurrence.nodes.map((n) => ({ ...n }));
    const links = cooccurrence.links.map((l) => ({ ...l }));
    const maxDocs = Math.max(1, ...nodes.map((n) => n.docs || 1));

    const svg = svgEl
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id((d) => d.id).distance((d) => Math.max(55, 130 - (d.pmi || 0) * 28)))
      .force('charge', d3.forceManyBody().strength(-260))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius((d) => 16 + Math.sqrt((d.docs / maxDocs)) * 22));

    const linkSel = svg.append('g')
      .attr('stroke-linecap', 'round')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', '#334155')
      .attr('stroke-opacity', 0.65)
      .attr('stroke-width', (d) => Math.max(1, Math.min(5, (d.pmi || 0.5) * 1.8)));

    const nodeGroup = svg.append('g')
      .selectAll('g')
      .data(nodes)
      .enter()
      .append('g')
      .style('cursor', 'pointer')
      .call(
        d3.drag()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    nodeGroup.append('circle')
      .attr('r', (d) => 9 + Math.sqrt((d.docs || 1) / maxDocs) * 18)
      .attr('fill', (d) => getPolarityColor(d))
      .attr('fill-opacity', 0.85)
      .attr('stroke', '#0B0F19')
      .attr('stroke-width', 2);

    nodeGroup.append('text')
      .text((d) => d.id.toUpperCase())
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => -(13 + Math.sqrt((d.docs || 1) / maxDocs) * 18))
      .style('fill', '#e2e8f0')
      .style('font-size', '10px')
      .style('font-weight', '800')
      .style('font-family', 'Montserrat, sans-serif')
      .style('pointer-events', 'none');

    nodeGroup
      .on('mouseenter', (_, d) => {
        setHoveredNode(d);
        const connectedIds = new Set([d.id]);
        links.forEach((l) => {
          const sId = typeof l.source === 'object' ? l.source.id : l.source;
          const tId = typeof l.target === 'object' ? l.target.id : l.target;
          if (sId === d.id) connectedIds.add(tId);
          if (tId === d.id) connectedIds.add(sId);
        });
        linkSel
          .attr('stroke', (l) => {
            const sId = typeof l.source === 'object' ? l.source.id : l.source;
            const tId = typeof l.target === 'object' ? l.target.id : l.target;
            return (sId === d.id || tId === d.id) ? '#2dd4bf' : '#1e293b';
          })
          .attr('stroke-opacity', (l) => {
            const sId = typeof l.source === 'object' ? l.source.id : l.source;
            const tId = typeof l.target === 'object' ? l.target.id : l.target;
            return (sId === d.id || tId === d.id) ? 0.95 : 0.15;
          });
        nodeGroup.style('opacity', (n) => (connectedIds.has(n.id) ? 1 : 0.25));
      })
      .on('mouseleave', () => {
        setHoveredNode(null);
        linkSel.attr('stroke', '#334155').attr('stroke-opacity', 0.65);
        nodeGroup.style('opacity', 1);
      })
      .on('click', (_, d) => inspectWordInKwic(d.id));

    simulation.on('tick', () => {
      linkSel
        .attr('x1', (d) => Math.max(20, Math.min(width - 20, d.source.x)))
        .attr('y1', (d) => Math.max(20, Math.min(height - 20, d.source.y)))
        .attr('x2', (d) => Math.max(20, Math.min(width - 20, d.target.x)))
        .attr('y2', (d) => Math.max(20, Math.min(height - 20, d.target.y)));

      nodeGroup.attr('transform', (d) => {
        const x = Math.max(30, Math.min(width - 30, d.x));
        const y = Math.max(30, Math.min(height - 30, d.y));
        return `translate(${x},${y})`;
      });
    });

    return () => simulation.stop();
  }, [tab, cooccurrence, inspectWordInKwic]);

  const exportarCSV = useCallback(() => {
    if (!words.length) return;
    const headers = ['Tipo', 'Termino / Frase', 'Menciones', 'Llamadas', '% Llamadas', 'Lift CP/CD', 'Z Log-Odds'];
    const rowsW = words.map(w => ['Unigrama', `"${w.word}"`, w.count, w.docs, `${w.pct_calls}%`, `${w.lift_cp}x`, w.z_log_odds ?? 0].join(','));
    const rowsB = bigrams.map(b => ['Bigrama', `"${b.phrase}"`, b.count, b.docs, `${b.pct_calls}%`, `${b.lift_cp}x`, b.z_log_odds ?? 0].join(','));
    const rowsT = trigrams.map(t => ['Trigrama', `"${t.phrase}"`, t.count, t.docs, `${t.pct_calls}%`, `${t.lift_cp}x`, t.z_log_odds ?? 0].join(','));

    const csv = '\uFEFF' + [headers.join(','), ...rowsW, ...rowsB, ...rowsT].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TOKEM_TextMining_v3_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [words, bigrams, trigrams]);

  const handleExportarPDF = useCallback(async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    const prevTab = tab;
    try {
      if (prevTab !== 'nube') {
        setTab('nube');
        await new Promise(r => setTimeout(r, 420));
      }
      const fmtFecha = (s) => {
        if (!s) return 'Histórico';
        const str = String(s);
        return str.length === 8 ? `${str.slice(6, 8)}/${str.slice(4, 6)}/${str.slice(0, 4)}` : str;
      };
      const topWord = words[0] ? `${words[0].word.toUpperCase()} (${words[0].pct_calls}%)` : '—';
      const topPhrase = bigrams[0] ? `"${bigrams[0].phrase}" (${bigrams[0].pct_calls}%)` : '—';
      const topWin = cpWinners[0] ? `${cpWinners[0].word.toUpperCase()} (+${cpWinners[0].z_log_odds}z)` : '—';
      const topFri = cdFriction[0] ? `${cdFriction[0].word.toUpperCase()} (${cdFriction[0].z_log_odds}z)` : '—';
      const meta = [
        ['Período Analizado', `${fmtFecha(fechaInicio)} — ${fmtFecha(fechaFin)}`],
        ['Carteras / Empresas', empsSel?.length ? empsSel.join(', ') : 'Todas las carteras'],
        ['Modo Análisis', `${excludeScript ? 'Sin guion repetitivo' : 'Vocabulario completo'} · ${minDur >= 30 ? 'Conversaciones ≥30s' : 'Todas las duraciones'}`],
        ['Muestra Procesada', `${Number(stats.sample_size || 0).toLocaleString('es-CL')} de ${Number(stats.total_universe || 0).toLocaleString('es-CL')} llam. · ${stats.stratified ? 'Muestreo Estratificado' : 'Universo Completo'}`],
        ['Dominantes (1-gram / 2-gram)', `Palabra #1: ${topWord} · Frase #1: ${topPhrase}`],
        ["Fightin' Words (CP vs CD)", `Impulsor CP: ${topWin} · Fricción CD: ${topFri}`]
      ];
      await exportTextMiningPdf({
        refs: { kpisRef, cloudRef, networkRef },
        meta,
        words,
        bigrams,
        trigrams,
        cpWinners,
        cdFriction,
        emerging,
        carteraSigs,
      });
    } catch (err) {
      console.error('Error generando PDF Text Mining:', err);
      alert('No se pudo generar el informe PDF de Text Mining.');
    } finally {
      if (prevTab !== 'nube') setTab(prevTab);
      setExportingPdf(false);
    }
  }, [exportingPdf, tab, words, bigrams, trigrams, cpWinners, cdFriction, emerging, carteraSigs, stats, excludeScript, minDur, fechaInicio, fechaFin, empsSel]);

  const hasData = words.length > 0;

  if (isFetching && !hasData) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 font-['Montserrat']">
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-teal-500/30 p-8 md:p-12 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-teal-500/15 border border-teal-400/40 flex items-center justify-center mb-4">
            <div className="w-7 h-7 rounded-full border-3 border-teal-400 border-t-transparent animate-spin" />
          </div>
          <p className="text-base md:text-lg font-black uppercase tracking-widest text-white">
            Procesando Speech Analytics &amp; Red Semántica NLP...
          </p>
          <p className="text-xs text-gray-400 mt-1.5 max-w-md">
            Calculando unigramas, bigramas, trigramas, modelo Fightin' Words (Log-Odds CP vs CD), co-ocurrencias PMI y tendencias emergentes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative space-y-6 md:space-y-8 pb-16 animate-in fade-in duration-500 font-['Montserrat']">

      {isFetching && (
        <div className="sticky top-3 z-40 flex justify-center pointer-events-none">
          <div className="bg-[#0B0F19]/95 border border-teal-400/50 text-teal-200 px-4 py-2 rounded-full shadow-[0_0_25px_rgba(20,184,166,0.25)] backdrop-blur-xl flex items-center gap-2.5 text-xs font-black uppercase tracking-wider">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-teal-400 border-t-transparent animate-spin" />
            <span>Recalculando minería léxica v3...</span>
          </div>
        </div>
      )}

      {/* HEADER PRINCIPAL CON 4 TABS Y ACCIONES */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500/20 to-cyan-500/20 border border-teal-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(20,184,166,0.2)]">
            <AppleEmoji emoji="🔍" className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-teal-400">Speech Analytics &amp; NLP Lab v3</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-teal-500/10 text-teal-300 border border-teal-500/30">
                RED PMI · TRIGRAMAS · FIGHTIN' WORDS · KWIC
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              Text Mining &amp; Inteligencia Conversacional
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          <div className="bg-[#0B0F19] p-1 rounded-2xl border border-white/10 flex flex-wrap items-center gap-1 w-full sm:w-auto">
            {[
              { id: 'nube', label: 'Nube & Tendencias', emoji: '☁️', cls: 'from-teal-600 to-cyan-600 shadow-teal-500/20' },
              { id: 'red', label: 'Red Semántica', emoji: '🕸️', cls: 'from-cyan-600 to-indigo-600 shadow-cyan-500/20' },
              { id: 'frases', label: "N-Gramas & Fightin'", emoji: '⚡', cls: 'from-emerald-600 to-teal-600 shadow-emerald-500/20' },
              { id: 'kwic', label: 'Forense KWIC', emoji: '🔎', cls: 'from-blue-600 to-indigo-600 shadow-blue-500/20' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === t.id
                    ? `bg-gradient-to-r ${t.cls} text-white shadow-lg`
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`}
              >
                <AppleEmoji emoji={t.emoji} className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={exportarCSV}
            title="Descargar unigramas, bigramas y trigramas en CSV"
            className="hidden sm:flex items-center gap-1.5 bg-[#0B0F19] text-gray-300 hover:text-white border border-white/10 hover:border-teal-500/50 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
          >
            <AppleEmoji emoji="📥" className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            onClick={handleExportarPDF}
            disabled={exportingPdf}
            className="flex items-center gap-2 bg-gradient-to-r from-teal-500/15 to-cyan-500/15 text-teal-200 hover:text-white border border-teal-400/40 hover:border-teal-300 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
          >
            <AppleEmoji emoji={exportingPdf ? '⏳' : '📄'} className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generando...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* BARRA DE CONTROLES LÉXICOS (GUION + DURACIÓN SUSTANTIVA) */}
      <div className="bg-[#141d2f]/75 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <AppleEmoji emoji="🎛️" className="w-4 h-4 shrink-0" />
          <span className="text-[11px] font-bold text-gray-300">
            {excludeScript
              ? 'Modo Negociación activo: oculta palabras institucionales del guion y variantes Whisper.'
              : 'Vocabulario completo activo.'}
            {minDur >= 30 ? ' · Filtrando solo conversaciones sustantivas (≥ 30s).' : ''}
          </span>
          {stats.from_snapshot && (
            <span
              title={stats.snapshot_scope || 'Snapshot precalculado'}
              className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
            >
              ⚡ {stats.snapshot_note ? stats.snapshot_note : 'Snapshot Precalculado (0 CPU)'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleMinDur && (
            <div className="bg-[#0B0F19] p-1 rounded-xl border border-white/10 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleMinDur(0)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                  minDur === 0 ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-gray-400 hover:text-white'
                }`}
              >
                Todas las Durac.
              </button>
              <button
                type="button"
                onClick={() => onToggleMinDur(30)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                  minDur >= 30 ? 'bg-cyan-600 text-white shadow' : 'text-cyan-300 hover:bg-cyan-500/10'
                }`}
              >
                Conversaciones ≥30s
              </button>
            </div>
          )}

          {onToggleExcludeScript && (
            <div className="bg-[#0B0F19] p-1 rounded-xl border border-white/10 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleExcludeScript(false)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                  !excludeScript ? 'bg-white text-black shadow' : 'text-gray-400 hover:text-white'
                }`}
              >
                Todo el vocabulario
              </button>
              <button
                type="button"
                onClick={() => onToggleExcludeScript(true)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                  excludeScript ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow' : 'text-teal-300 hover:bg-teal-500/10'
                }`}
              >
                Sin Guion Repetitivo
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4 MACRO KPI CARDS */}
      <div ref={kpisRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-teal-400">
              {stats.stratified ? 'Muestra Estratificada' : 'Universo Completo'}
            </span>
            <span className="text-[10px] font-mono text-gray-400 font-bold">{stats.duration_ms || 0} ms</span>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-3xl sm:text-4xl font-black text-white font-mono leading-none">
              {Number(stats.sample_size || 0).toLocaleString('es-CL')}
            </span>
            <span className="text-[10px] text-gray-400 font-bold">de {Number(stats.total_universe || 0).toLocaleString('es-CL')}</span>
          </div>
          <div className="flex justify-between items-center text-[10px] text-gray-400 font-mono font-bold">
            <span><b className="text-teal-300">{Number(stats.unique_vocab || 0).toLocaleString('es-CL')}</b> términos</span>
            <span>{stats.avg_dur_seg || 0}s audio prom.</span>
          </div>
        </div>

        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">Palabra Dominante</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
              {words[0] ? `${words[0].pct_calls}% llam.` : '—'}
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white uppercase truncate mb-2">
            {words[0]?.word || '—'}
          </div>
          <div className="flex justify-between items-center text-[10px] text-gray-400 font-mono font-bold">
            <span>{words[0] ? `${Number(words[0].count).toLocaleString('es-CL')} menc.` : '—'}</span>
            <span>{stats.avg_words_per_call || 0} útiles/llam</span>
          </div>
        </div>

        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">Frase Clave (2g / 3g)</span>
            <span className="px-2 py-0.5 rounded-md text-[9px] font-black bg-purple-500/15 text-purple-300 border border-purple-500/30 font-mono">
              {bigrams[0] ? `${bigrams[0].pct_calls}% llam.` : '—'}
            </span>
          </div>
          <div className="text-lg sm:text-xl font-black text-purple-200 truncate mb-1">
            {bigrams[0] ? `"${bigrams[0].phrase}"` : '—'}
          </div>
          <div className="flex justify-between items-center text-[10px] text-gray-400 font-mono font-bold">
            <span className="truncate pr-2">{trigrams[0] ? `3g: "${trigrams[0].phrase}"` : '—'}</span>
            <span className="shrink-0">{trigrams.length} trigramas</span>
          </div>
        </div>

        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Fightin' Words (CP/CD)</span>
            <span className="text-[10px] font-mono text-gray-400 font-bold">Z-Score</span>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            <div className="flex justify-between items-center">
              <span className="text-emerald-300 font-black uppercase truncate pr-2">
                +{cpWinners[0]?.word || '—'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-black shrink-0">
                {cpWinners[0] ? `+${cpWinners[0].z_log_odds}z` : '—'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-rose-300 font-black uppercase truncate pr-2">
                −{cdFriction[0]?.word || '—'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-black shrink-0">
                {cdFriction[0] ? `${cdFriction[0].z_log_odds}z` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: NUBE POLARIZADA, EJES TEMÁTICOS & SEÑALES EMERGENTES               */}
      {/* ========================================================================= */}
      {tab === 'nube' && (
        <div className="space-y-6">
          <div ref={cloudRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-8 bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-7 rounded-3xl shadow-2xl flex flex-col relative">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                <div>
                  <h3 className="text-base md:text-lg font-black uppercase text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-400 animate-pulse" />
                    Nube Conceptual Interactiva
                  </h3>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Verde = Impulsa Compromiso (CP) · Rojo = Asociado a Fricción (CD) · Azul = Neutro
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="bg-[#0B0F19] p-1 rounded-xl border border-white/10 inline-flex text-[10px] font-black uppercase">
                    <button
                      onClick={() => setCloudColorMode('polarity')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${cloudColorMode === 'polarity' ? 'bg-teal-600 text-white' : 'text-gray-400'}`}
                    >
                      Polaridad CP/CD
                    </button>
                    <button
                      onClick={() => setCloudColorMode('palette')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${cloudColorMode === 'palette' ? 'bg-cyan-600 text-white' : 'text-gray-400'}`}
                    >
                      Temático
                    </button>
                  </div>
                  {isDrawing && <span className="text-[10px] font-black uppercase text-teal-300 animate-pulse">...</span>}
                </div>
              </div>

              <div className="bg-[#0B0F19]/65 rounded-2xl border border-white/10 min-h-[320px] md:min-h-[420px] flex-1 flex items-center justify-center overflow-hidden">
                {hasData ? (
                  <svg ref={svgRef} className="w-full h-full max-w-full block" />
                ) : (
                  <div className="flex flex-col items-center opacity-40 py-12">
                    <AppleEmoji emoji="☁️" className="w-10 h-10 mb-2" />
                    <p className="text-gray-400 text-xs font-black uppercase">Sin transcripciones para los filtros seleccionados</p>
                  </div>
                )}
              </div>
            </div>

            <div className="xl:col-span-4 bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-black text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                  <AppleEmoji emoji="🧠" className="w-4 h-4" /> Ejes Temáticos Detectados
                </h3>
                <p className="text-[11px] text-gray-400 mb-4">Agrupación léxica por dominio de cobranza</p>
              </div>

              <div className="space-y-3 flex-1 flex flex-col justify-center">
                {themes.map(th => {
                  const maxHits = Math.max(1, themes[0]?.total_hits || 1);
                  const pct = Math.min(100, Math.round((th.total_hits * 100) / maxHits));
                  return (
                    <div key={th.id} className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-3.5">
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-black text-white uppercase">{th.label}</span>
                        <span className="text-xs font-mono font-black" style={{ color: th.color }}>
                          {Number(th.total_hits || 0).toLocaleString('es-CL')}
                        </span>
                      </div>
                      <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden mb-2">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: th.color }} />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(th.top_words || []).map(tw => (
                          <button
                            key={tw.word}
                            type="button"
                            onClick={() => inspectWordInKwic(tw.word)}
                            className="px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[10px] font-mono text-gray-300 cursor-pointer transition-all"
                          >
                            {tw.word} <b className="text-white">{tw.count}</b>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SEÑALES EMERGENTES (MITAD 2 vs MITAD 1 CRONOLÓGICA) */}
          {emerging.length > 0 && (
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-amber-500/25 rounded-3xl p-5 shadow-2xl">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
                <div>
                  <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <AppleEmoji emoji="📈" className="w-4 h-4" /> Señales Léxicas Emergentes del Período
                  </h4>
                  <p className="text-xs text-gray-400">
                    Comparativa cronológica entre la segunda mitad vs primera mitad de la muestra (detecta cambios recientes en el discurso)
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {emerging.slice(0, 14).map((em) => {
                  const isUp = em.delta_pct >= 0;
                  return (
                    <button
                      key={em.word}
                      onClick={() => inspectWordInKwic(em.word)}
                      className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                        isUp
                          ? 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-400'
                          : 'bg-amber-500/10 border-amber-500/30 hover:border-amber-400'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono font-black">
                        <span className={isUp ? 'text-emerald-300' : 'text-amber-300'}>
                          {isUp ? `▲ +${em.delta_pct}%` : `▼ ${em.delta_pct}%`}
                        </span>
                        <span className="text-gray-400">{em.docs} ll.</span>
                      </div>
                      <div className="text-xs font-black text-white uppercase truncate mt-1">{em.word}</div>
                      <div className="text-[10px] font-mono text-gray-400 mt-0.5">
                        {em.rate_h1}% → <b className="text-white">{em.rate_h2}%</b>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TOP 15 UNIGRAMAS CLICABLES */}
          <div>
            <h4 className="text-xs font-black text-gray-300 uppercase tracking-widest mb-3 flex items-center gap-2">
              <AppleEmoji emoji="🏆" className="w-4 h-4" /> Top 15 Términos Dominantes (clic para abrir KWIC)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {words.slice(0, 15).map((item, i) => (
                <button
                  key={item.word}
                  type="button"
                  onClick={() => inspectWordInKwic(item.word)}
                  className="text-left bg-[#141d2f]/85 backdrop-blur-md border border-white/10 hover:border-teal-400/60 p-4 rounded-2xl transition-all cursor-pointer group"
                >
                  <div className="flex justify-between items-center text-[10px] font-mono text-gray-400 mb-1">
                    <span>#{i + 1}</span>
                    <span className={item.lift_cp >= 1.3 ? 'text-emerald-300 font-bold' : item.lift_cp <= 0.75 ? 'text-rose-300 font-bold' : 'text-gray-400'}>
                      {item.lift_cp}x CP
                    </span>
                  </div>
                  <div className="text-sm font-black text-white uppercase truncate group-hover:text-teal-300">
                    {item.word}
                  </div>
                  <div className="flex justify-between items-baseline mt-1.5 text-[11px] font-mono">
                    <span className="text-teal-300 font-black">{Number(item.count).toLocaleString('es-CL')}</span>
                    <span className="text-gray-400">{item.pct_calls}% llam.</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: RED SEMÁNTICA DE CO-OCURRENCIA (D3 FORCE) + HUELLA POR CARTERA      */}
      {/* ========================================================================= */}
      {tab === 'red' && (
        <div className="space-y-6">
          <div ref={networkRef} className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-6 rounded-3xl shadow-2xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-4">
              <div>
                <h3 className="text-base md:text-lg font-black uppercase text-white flex items-center gap-2">
                  <AppleEmoji emoji="🕸️" className="w-5 h-5" /> Grafo de Co-ocurrencia Semántica (PMI)
                </h3>
                <p className="text-xs text-gray-400">
                  Muestra qué palabras co-aparecen juntas en una misma llamada. Arrastra nodos, pasa el cursor para aislar conexiones o haz clic para ver verbatims.
                </p>
              </div>
              {hoveredNode ? (
                <div className="px-3.5 py-2 rounded-xl bg-[#0B0F19] border border-teal-500/40 text-xs font-mono">
                  <b className="text-teal-300 uppercase">{hoveredNode.id}</b> · {hoveredNode.docs} llam. ({hoveredNode.pct_calls}%) · Lift CP: <b>{hoveredNode.lift_cp}x</b>
                </div>
              ) : (
                <div className="text-[11px] font-mono text-gray-400 bg-[#0B0F19] px-3 py-1.5 rounded-xl border border-white/10">
                  {cooccurrence.nodes?.length || 0} nodos · {cooccurrence.links?.length || 0} enlaces PMI
                </div>
              )}
            </div>

            <div className="bg-[#0B0F19]/80 rounded-2xl border border-white/10 h-[470px] w-full overflow-hidden">
              {cooccurrence.nodes?.length > 0 ? (
                <svg ref={netSvgRef} className="w-full h-full block" />
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-gray-500">
                  Se requieren más llamadas en la muestra para construir la red de co-ocurrencias PMI.
                </div>
              )}
            </div>
          </div>

          {carteraSigs.length > 0 && (
            <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-6 rounded-3xl shadow-2xl">
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                <AppleEmoji emoji="🏢" className="w-4 h-4" /> Huella Léxica Distintiva por Cartera (Lift vs Resto)
              </h3>
              <p className="text-xs text-gray-400 mb-4">
                Términos estadísticamente sobrerrepresentados en cada empresa en comparación con el promedio de las demás carteras.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {carteraSigs.map((c) => (
                  <div key={c.empresa} className="bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-4 space-y-2.5">
                    <div className="flex justify-between items-center border-b border-white/10 pb-2">
                      <span className="text-xs font-black text-white truncate pr-2">{c.empresa}</span>
                      <span className="text-[10px] font-mono text-cyan-300 shrink-0">{c.llamadas} ll.</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {c.terms.map((t) => (
                        <button
                          key={t.word}
                          onClick={() => inspectWordInKwic(t.word)}
                          className="px-2 py-1 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-[10px] font-mono text-teal-200 cursor-pointer"
                        >
                          {t.word} <b className="text-white">{t.lift}x</b>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: N-GRAMAS (BIGRAMAS + TRIGRAMAS) & FIGHTIN' WORDS CP vs CD          */}
      {/* ========================================================================= */}
      {tab === 'frases' && (
        <div className="space-y-6">
          {/* Gráfico Divergente Fightin' Words */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-white/10 shadow-2xl">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
              <div>
                <h3 className="text-base md:text-lg font-black text-white uppercase">
                  Modelo "Fightin' Words" (Z-Score Log-Odds: CP vs CD)
                </h3>
                <p className="text-xs text-gray-400">
                  Hacia la derecha (+): palabras y bigramas estadísticamente asociados a Compromiso (CP). Hacia la izquierda (−): asociados a Sin Acuerdo (CD).
                </p>
              </div>
            </div>
            {fightinData.length > 0 ? (
              <div className="h-[360px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fightinData} layout="vertical" margin={{ left: 20, right: 35, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" horizontal={false} />
                    <XAxis type="number" stroke="#64748b" fontSize={10} />
                    <YAxis dataKey="term" type="category" width={155} stroke="#e2e8f0" fontSize={11} fontWeight="800" axisLine={false} tickLine={false} />
                    <Tooltip content={<PhraseTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1.5} />
                    <Bar dataKey="z" barSize={16} radius={[4, 4, 4, 4]} onClick={(d) => d?.term && inspectWordInKwic(d.term)} style={{ cursor: 'pointer' }}>
                      {fightinData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.z >= 0 ? '#10b981' : '#f43f5e'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-gray-500">Muestra insuficiente de CP/CD para calcular Z-Score significativo.</div>
            )}
          </div>

          {/* Bigramas vs Trigramas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-white/10 shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-base font-black text-white uppercase">Top 15 Bigramas (2 Palabras)</h3>
                  <p className="text-[11px] text-gray-400">Clic para auditar ejemplos en KWIC</p>
                </div>
                <span className="text-[11px] font-mono text-teal-300 bg-teal-500/10 border border-teal-500/30 px-2.5 py-1 rounded-xl">
                  {bigrams.length}
                </span>
              </div>
              <div className="h-[370px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bigrams.slice(0, 15)} layout="vertical" margin={{ left: 10, right: 38, top: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" horizontal={false} />
                    <XAxis type="number" stroke="#64748b" fontSize={10} />
                    <YAxis dataKey="phrase" type="category" width={150} stroke="#e2e8f0" fontSize={11} fontWeight="800" axisLine={false} tickLine={false} />
                    <Tooltip content={<PhraseTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={false} onClick={(d) => d?.phrase && inspectWordInKwic(d.phrase)} style={{ cursor: 'pointer' }}>
                      <LabelList dataKey="pct_calls" position="right" formatter={(v) => `${v}%`} style={{ fill: '#cbd5e1', fontSize: 10, fontWeight: 800, fontFamily: 'monospace' }} />
                      {bigrams.slice(0, 15).map((entry) => (
                        <Cell key={entry.phrase} fill={entry.lift_cp >= 1.3 ? '#10b981' : entry.lift_cp <= 0.75 ? '#f43f5e' : '#06b6d4'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-white/10 shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-base font-black text-white uppercase">Top 15 Trigramas (3 Palabras)</h3>
                  <p className="text-[11px] text-gray-400">Expresiones completas frecuentes del diálogo</p>
                </div>
                <span className="text-[11px] font-mono text-purple-300 bg-purple-500/10 border border-purple-500/30 px-2.5 py-1 rounded-xl">
                  {trigrams.length}
                </span>
              </div>
              <div className="h-[370px] w-full">
                {trigrams.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trigrams.slice(0, 15)} layout="vertical" margin={{ left: 10, right: 38, top: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" horizontal={false} />
                      <XAxis type="number" stroke="#64748b" fontSize={10} />
                      <YAxis dataKey="phrase" type="category" width={175} stroke="#e2e8f0" fontSize={10} fontWeight="800" axisLine={false} tickLine={false} />
                      <Tooltip content={<PhraseTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={false} onClick={(d) => d?.phrase && inspectWordInKwic(d.phrase)} style={{ cursor: 'pointer' }}>
                        <LabelList dataKey="pct_calls" position="right" formatter={(v) => `${v}%`} style={{ fill: '#cbd5e1', fontSize: 10, fontWeight: 800, fontFamily: 'monospace' }} />
                        {trigrams.slice(0, 15).map((entry) => (
                          <Cell key={entry.phrase} fill={entry.lift_cp >= 1.3 ? '#10b981' : entry.lift_cp <= 0.75 ? '#f43f5e' : '#a855f7'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-gray-500">
                    Sin trigramas repetidos ≥3 veces en la muestra actual.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-emerald-500/30 shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Vocabulario Ganador</span>
                  <h3 className="text-base md:text-lg font-black text-white uppercase">Impulsores de Compromiso (CP)</h3>
                </div>
                <AppleEmoji emoji="🎯" className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                {cpWinners.map(item => (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => inspectWordInKwic(item.word)}
                    className="w-full text-left bg-[#0B0F19]/80 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-400/40 rounded-xl px-4 py-2.5 flex items-center justify-between transition-all cursor-pointer"
                  >
                    <div>
                      <span className="text-sm font-black text-white uppercase">{item.word}</span>
                      <span className="text-[10px] font-mono text-gray-400 ml-2">
                        {item.cp_rate}% en CP vs {item.cd_rate}% en CD
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-xs font-black font-mono">
                      +{item.z_log_odds}z ({item.lift_cp}x)
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 rounded-3xl border border-rose-500/30 shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">Fricción &amp; Rechazo</span>
                  <h3 className="text-base md:text-lg font-black text-white uppercase">Asociadas a Sin Acuerdo (CD)</h3>
                </div>
                <AppleEmoji emoji="🚨" className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                {cdFriction.map(item => (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => inspectWordInKwic(item.word)}
                    className="w-full text-left bg-[#0B0F19]/80 hover:bg-rose-500/10 border border-white/10 hover:border-rose-400/40 rounded-xl px-4 py-2.5 flex items-center justify-between transition-all cursor-pointer"
                  >
                    <div>
                      <span className="text-sm font-black text-white uppercase">{item.word}</span>
                      <span className="text-[10px] font-mono text-gray-400 ml-2">
                        {item.cd_rate}% en CD vs {item.cp_rate}% en CP
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/35 text-xs font-black font-mono">
                      {item.z_log_odds}z ({item.lift_cd}x)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: BUSCADOR FORENSE KWIC + CO-OCURRENCIAS + TEXTO COMPLETO            */}
      {/* ========================================================================= */}
      {tab === 'kwic' && (
        <div className="space-y-6">
          <div className="bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 md:p-6 rounded-3xl shadow-2xl space-y-4">
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4">
              <div className="flex-1">
                <label className="text-[10px] font-black text-blue-400 uppercase tracking-[0.25em] block mb-2">
                  Auditoría Forense KWIC (Soporta Palabras y Frases Multi-término)
                </label>
                <div className="relative">
                  <span className="inline-flex items-center justify-center absolute left-3.5 top-1/2 -translate-y-1/2">
                    <AppleEmoji emoji="🔎" className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder='Ej: "compromiso", "sin trabajo", "no tengo plata", "reclamo", "ya pague"...'
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-[#0B0F19] border border-white/15 rounded-xl pl-10 pr-8 py-3 text-white font-bold outline-none focus:border-teal-400 transition-all text-sm"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => { setSearchTerm(''); setAuditResult(null); }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 md:w-[340px] bg-[#0B0F19]/80 border border-white/10 rounded-2xl p-3.5 text-center font-mono">
                <div>
                  <div className="text-[9px] text-gray-400 uppercase font-bold">Menciones</div>
                  <div className="text-xl font-black text-teal-300">
                    {isSearching ? '...' : Number(auditResult?.count || 0).toLocaleString('es-CL')}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-400 uppercase font-bold">% Llamadas</div>
                  <div className="text-xl font-black text-white">
                    {isSearching ? '...' : `${Number(auditResult?.pct_calls || 0).toFixed(1)}%`}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-400 uppercase font-bold">CP / CD</div>
                  <div className="text-sm font-black text-emerald-300 mt-1">
                    {isSearching ? '...' : `${auditResult?.cp_count || 0} / ${auditResult?.cd_count || 0}`}
                  </div>
                </div>
              </div>
            </div>

            {/* Co-ocurrencias del término buscado */}
            {auditResult?.co_words?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                <span className="text-[10px] font-black uppercase text-cyan-400 mr-1">Co-ocurrencias frecuentes:</span>
                {auditResult.co_words.map((cw) => (
                  <button
                    key={cw.word}
                    onClick={() => inspectWordInKwic(cw.word)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-[10px] font-mono text-cyan-200 cursor-pointer"
                  >
                    {cw.word} <b className="text-white">{cw.pct_match}%</b>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
              <span className="text-[10px] font-black uppercase text-gray-400 mr-1">Sugerencias:</span>
              {['compromiso', 'olvido', 'sin trabajo', 'no tengo', 'descuento', 'reclamo', 'estafa', 'ya pague']
                .concat(cpWinners.slice(0, 2).map(w => w.word))
                .filter((v, i, a) => v && a.indexOf(v) === i)
                .map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => inspectWordInKwic(s)}
                    className="px-2.5 py-1 rounded-lg bg-[#0B0F19] hover:bg-teal-500/15 border border-white/10 hover:border-teal-400/40 text-[10px] font-bold text-gray-300 hover:text-teal-200 cursor-pointer transition-all"
                  >
                    {s}
                  </button>
                ))}
            </div>
          </div>

          <div className="space-y-3">
            {isSearching ? (
              <div className="bg-[#141d2f]/80 border border-white/10 rounded-2xl p-8 text-center text-xs text-teal-300 font-black uppercase tracking-widest animate-pulse">
                Buscando verbatims reales en transcripciones...
              </div>
            ) : !searchTerm.trim() ? (
              <div className="bg-[#141d2f]/60 border border-dashed border-white/15 rounded-2xl p-10 text-center text-xs text-gray-400">
                Escribe una palabra o frase arriba (o haz clic en cualquier nodo de la Nube o Red Semántica) para inspeccionar transcripciones reales.
              </div>
            ) : !auditResult?.snippets?.length ? (
              <div className="bg-[#141d2f]/60 border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-400">
                No se encontraron transcripciones con "{searchTerm}" dentro de la muestra actual.
              </div>
            ) : (
              auditResult.snippets.map((sn, idx) => {
                const isExp = Boolean(expandedSnippets[idx]);
                return (
                  <div key={idx} className="bg-[#141d2f]/85 border border-white/10 rounded-2xl p-4 hover:border-teal-500/40 transition-all">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-gray-400 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded font-black border ${
                          sn.codigo_contacto === 'CP' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' :
                          sn.codigo_contacto === 'CD' ? 'bg-sky-500/15 text-sky-300 border-sky-500/35' :
                          'bg-purple-500/15 text-purple-300 border-purple-500/35'
                        }`}>{sn.codigo_contacto}</span>
                        <span className="text-white font-bold">{sn.empresa}</span>
                        <span>•</span>
                        <span>{sn.ejecutivo}</span>
                        {sn.duracion > 0 && <span className="text-cyan-300">({sn.duracion}s)</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span>{sn.fecha}</span>
                        {sn.full_text && (
                          <button
                            onClick={() => setExpandedSnippets((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-teal-300 font-bold cursor-pointer"
                          >
                            {isExp ? 'Ver extracto' : 'Ver completa'}
                          </button>
                        )}
                      </div>
                    </div>
                    {isExp ? (
                      <p className="text-xs text-gray-300 leading-relaxed bg-[#0B0F19]/80 p-3 rounded-xl border border-white/5">
                        {sn.full_text}
                      </p>
                    ) : (
                      <p className="text-xs md:text-sm text-gray-300 leading-relaxed">
                        {sn.before}
                        <mark className="bg-teal-500/30 text-teal-200 font-black px-1.5 py-0.5 rounded mx-0.5">{sn.match}</mark>
                        {sn.after}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TextMining;
