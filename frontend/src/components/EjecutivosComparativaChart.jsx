import React, { useState, useMemo, useCallback } from 'react';
import AppleEmoji from './AppleEmoji';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';

export const EXEC_COMPARE_COLORS = [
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

export function useEjecutivosCompare({ rankingFiltrado = [], getScore, entityKey = 'nombre_ejecutivo' }) {
  const [comparePreset, setComparePreset] = useState('auto'); // 'auto' | 'top' | 'bottom' | 'custom'
  const [compareExecNames, setCompareExecNames] = useState([]);
  const [showTeamAvgLine, setShowTeamAvgLine] = useState(true);
  const [compareChartType, setCompareChartType] = useState('bars'); // 'bars' | 'radar'

  const scoreFn = useCallback(
    (exec) => (typeof getScore === 'function' ? Number(getScore(exec) || 0) : Number(exec?.FINAL || 0)),
    [getScore]
  );

  const comparedExecs = useMemo(() => {
    if (!rankingFiltrado.length) return [];
    if (comparePreset === 'top') {
      return [...rankingFiltrado]
        .sort((a, b) => scoreFn(b) - scoreFn(a))
        .slice(0, 5);
    }
    if (comparePreset === 'bottom') {
      return [...rankingFiltrado]
        .sort((a, b) => scoreFn(a) - scoreFn(b))
        .slice(0, 5);
    }
    if (comparePreset === 'custom') {
      const picked = rankingFiltrado.filter(e => compareExecNames.includes(e?.[entityKey]));
      if (picked.length > 0) return picked.slice(0, 8);
    }
    const maxAuto = rankingFiltrado.length <= 6 ? rankingFiltrado.length : 5;
    return rankingFiltrado.slice(0, maxAuto);
  }, [rankingFiltrado, comparePreset, compareExecNames, scoreFn, entityKey]);

  const compareColorMap = useMemo(() => {
    const map = new Map();
    comparedExecs.forEach((exec, idx) => {
      map.set(exec?.[entityKey], EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length]);
    });
    return map;
  }, [comparedExecs, entityKey]);

  const toggleCompareExec = useCallback((nombre) => {
    setCompareExecNames(prev => {
      const base = comparePreset === 'custom'
        ? prev
        : comparedExecs.map(e => e?.[entityKey]);
      if (base.includes(nombre)) {
        return base.filter(n => n !== nombre);
      }
      const next = [...base, nombre];
      return next.length > 8 ? next.slice(next.length - 8) : next;
    });
    setComparePreset('custom');
  }, [comparePreset, comparedExecs, entityKey]);

  return {
    comparePreset,
    setComparePreset,
    compareExecNames,
    showTeamAvgLine,
    setShowTeamAvgLine,
    compareChartType,
    setCompareChartType,
    comparedExecs,
    compareColorMap,
    toggleCompareExec
  };
}

const RankingCompareTooltip = ({ active, payload, comparedExecs = [], decimals = 1, entityKey = 'nombre_ejecutivo' }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  const execEntries = payload
    .filter(p => p.dataKey && p.dataKey.startsWith('__E_') && p.value !== null && p.value !== undefined)
    .map(p => {
      const idx = Number(p.dataKey.replace('__E_', '').replace('__', ''));
      const fullName = comparedExecs[idx]?.[entityKey] || p.name;
      return { ...p, fullName };
    })
    .sort((a, b) => Number(b.value) - Number(a.value));
  const avgEntry = payload.find(p => p.dataKey === '__TEAM_AVG__' && p.value !== null && p.value !== undefined);

  return (
    <div className="bg-[#0B0F19]/95 border border-white/15 p-3 rounded-2xl shadow-2xl backdrop-blur-md min-w-[250px] z-50">
      <div className="border-b border-white/10 pb-1.5 mb-2">
        <p className="text-[9px] font-black uppercase tracking-widest text-cyan-400">
          {row.groupShort || 'Indicador'}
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
            <span className="font-mono font-black text-white shrink-0 pt-0.5">
              {Number(item.value).toFixed(decimals)}%
            </span>
          </div>
        ))}
        {avgEntry && (
          <div className="pt-1.5 mt-1 border-t border-white/10 flex items-center justify-between gap-3 text-[11px]">
            <span className="text-gray-400 font-bold">Prom. Grupo</span>
            <span className="font-mono font-black text-slate-200">
              {Number(avgEntry.value).toFixed(decimals)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default function EjecutivosComparativaChart({
  title,
  subtitleNoun = 'variables',
  entityKey = 'nombre_ejecutivo',
  entityPlural = 'ejecutivos',
  autoPresetLabel = 'Según Tabla',
  hintLocationText = 'en la tabla',
  rankingFiltrado = [],
  rankingColumns = [],
  comparedExecs = [],
  comparePreset,
  setComparePreset,
  showTeamAvgLine,
  setShowTeamAvgLine,
  compareChartType,
  setCompareChartType,
  toggleCompareExec,
  topPresetLabel = 'Top 5',
  bottomPresetLabel = 'Menor 5',
  formatScore = (exec) => `${Number(exec?.FINAL || 0).toFixed(1)}%`,
  decimals = 1,
  fixedDomain = null
}) {
  const rankingCompareChartData = useMemo(() => {
    if (!rankingColumns.length || !comparedExecs.length) return [];
    return rankingColumns.map(col => {
      const valsAll = rankingFiltrado
        .map(e => col.getVal(e))
        .filter(v => v !== null && v !== undefined && !Number.isNaN(v));
      const teamAvg = valsAll.length
        ? Number((valsAll.reduce((s, v) => s + v, 0) / valsAll.length).toFixed(decimals))
        : null;
      const point = {
        key: col.key,
        label: col.label,
        fullLabel: col.fullLabel || col.label,
        groupShort: col.phaseShort || col.clusterShort || col.catShort || 'Indicador',
        __TEAM_AVG__: teamAvg
      };
      comparedExecs.forEach((exec, idx) => {
        const val = col.getVal(exec);
        point[`__E_${idx}__`] = (val !== null && val !== undefined && !Number.isNaN(val))
          ? Number(Number(val).toFixed(decimals))
          : null;
      });
      return point;
    });
  }, [rankingColumns, comparedExecs, rankingFiltrado, decimals]);

  if (!rankingFiltrado.length || !rankingColumns.length) return null;

  const yDomain = fixedDomain || [0, (dataMax) => Math.max(5, Math.ceil(Number(dataMax || 0) * 1.15))];

  return (
    <div className="bg-[#141d2f]/85 backdrop-blur-md p-5 md:p-6 rounded-3xl border border-white/10 shadow-2xl space-y-4">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3">
        <div>
          <h3 className="text-base md:text-lg font-black text-white uppercase tracking-tight flex items-center gap-2">
            <AppleEmoji emoji="📊" className="w-5 h-5" />
            {title}
          </h3>
          <p className="text-[11px] text-gray-400 font-medium mt-0.5">
            Comparando <span className="text-cyan-400 font-bold">{comparedExecs.length}</span> de {rankingFiltrado.length} {entityPlural} · {rankingColumns.length} {subtitleNoun}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* PRESETS DE SELECCIÓN */}
          <div className="inline-flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10">
            {[
              { id: 'auto', label: autoPresetLabel },
              { id: 'top', label: topPresetLabel },
              { id: 'bottom', label: bottomPresetLabel }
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
              title={rankingColumns.length < 3 ? 'Se requieren al menos 3 columnas para vista Radar' : 'Vista Radar comparativa'}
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

      {/* CHIPS DE EJECUTIVOS / CARTERAS EN COMPARACIÓN */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {comparedExecs.map((exec, idx) => {
          const color = EXEC_COMPARE_COLORS[idx % EXEC_COMPARE_COLORS.length];
          const itemName = exec?.[entityKey] || '—';
          return (
            <button
              key={`chip-${itemName}`}
              type="button"
              onClick={() => toggleCompareExec(itemName)}
              title={`Clic para quitar a ${itemName} de la comparativa`}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0B0F19] border border-white/15 hover:border-rose-400/50 text-[11px] font-bold text-gray-200 transition-all cursor-pointer group text-left"
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span className="whitespace-normal break-words leading-tight max-w-[180px]">
                {splitNameTwoLines(itemName).map((ln, li) => (
                  <span key={li} className="block">{ln}</span>
                ))}
              </span>
              <span className="font-mono text-[10px] font-black text-gray-400 shrink-0">
                {formatScore(exec)}
              </span>
              <span className="text-gray-500 group-hover:text-rose-400 text-[10px] shrink-0">✕</span>
            </button>
          );
        })}
        <span className="text-[10px] text-gray-500 font-semibold ml-1">
          Usa el botón <span className="text-cyan-400 font-bold">+ Comp</span> {hintLocationText} para agregar o quitar {entityPlural} (máx. 8).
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
                domain={fixedDomain || [0, 'auto']}
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<RankingCompareTooltip comparedExecs={comparedExecs} decimals={decimals} entityKey={entityKey} />} />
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
                const itemName = exec?.[entityKey] || `Item ${idx + 1}`;
                return (
                  <Radar
                    key={`radar-${itemName}`}
                    name={itemName}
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
                domain={yDomain}
                tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }}
                tickFormatter={(v) => `${v}%`}
                stroke="rgba(255,255,255,0.15)"
              />
              <Tooltip content={<RankingCompareTooltip comparedExecs={comparedExecs} decimals={decimals} entityKey={entityKey} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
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
                const itemName = exec?.[entityKey] || `Item ${idx + 1}`;
                return (
                  <Bar
                    key={`bar-${itemName}`}
                    dataKey={`__E_${idx}__`}
                    name={itemName}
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
  );
}

