import React, { useState, useMemo } from 'react';
import AppleEmoji from './AppleEmoji';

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

const Heatmap = ({ data = {}, selectedDate = '', onSelectDate }) => {
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedTheme, setSelectedTheme] = useState('cyan');
  const years = [2026, 2025, 2024];

  const currentTheme = THEMES[selectedTheme] || THEMES.cyan;

  const { days, dayLabels, emptyOffset, monthPositions } = useMemo(() => {
    const arr = [];
    const startDate = new Date(selectedYear, 0, 1);
    const endDate = new Date(selectedYear, 11, 31);
    const labels = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'];

    const current = new Date(startDate);
    while (current <= endDate) {
      arr.push(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
    const offset = (new Date(selectedYear, 0, 1).getDay() + 6) % 7;

    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const positions = [];
    for (let m = 0; m < 12; m++) {
      const d = new Date(selectedYear, m, 1);
      const diffTime = d - startDate;
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const weekCol = Math.floor((diffDays + offset) / 7);
      positions.push({ month: months[m], col: weekCol });
    }

    return { days: arr, dayLabels: labels, emptyOffset: offset, monthPositions: positions };
  }, [selectedYear]);

  const maxVal = useMemo(() => {
    const values = Object.values(data || {});
    return values.length > 0 ? Math.max(...values) : 1;
  }, [data]);

  const yearTotal = useMemo(() => {
    const prefix = `${selectedYear}-`;
    let sum = 0;
    let activeDays = 0;
    Object.entries(data || {}).forEach(([k, v]) => {
      if (k.startsWith(prefix) && Number(v) > 0) {
        sum += Number(v);
        activeDays += 1;
      }
    });
    return { sum, activeDays };
  }, [data, selectedYear]);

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
    <div className="relative bg-[#141d2f]/85 backdrop-blur-md border border-white/10 p-5 sm:p-7 rounded-3xl shadow-[0_15px_35px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-5">
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center border transition-all shrink-0"
            style={{
              backgroundColor: `${currentTheme.accent}15`,
              borderColor: `${currentTheme.accent}40`,
              boxShadow: `0 0 18px ${currentTheme.accent}25`
            }}
          >
            <AppleEmoji emoji="📅" className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                Calendario de Actividad Anual
              </h3>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-widest"
                style={{
                  backgroundColor: `${currentTheme.accent}18`,
                  borderColor: `${currentTheme.accent}44`,
                  color: currentTheme.accent
                }}
              >
                {selectedYear} · {yearTotal.activeDays}d · {yearTotal.sum.toLocaleString('es-CL')} gest.
              </span>
            </div>
            <span className="text-[11px] text-gray-400 block mt-0.5">
              Densidad histórica de gestiones auditadas por día{onSelectDate ? ' · clic en un día activo para filtrar esa jornada' : ''}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-[#0B0F19]/80 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mr-1">Tema</span>
            {Object.values(THEMES).map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTheme(t.id)}
                title={t.name}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-300 cursor-pointer ${
                  selectedTheme === t.id ? 'scale-125 ring-2 ring-white shadow-lg' : 'opacity-45 hover:opacity-100 hover:scale-110'
                }`}
                style={{ backgroundColor: t.accent }}
              />
            ))}
          </div>

          <div className="flex gap-1.5 items-center bg-[#0B0F19]/80 px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Menos</span>
            {currentTheme.legend.map((cls, i) => (
              <div key={i} className={`w-3 h-3 rounded-sm ${cls}`} />
            ))}
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Más</span>
          </div>
        </div>
      </div>

      <div className="relative z-10 overflow-x-auto custom-scrollbar">
        <div className="min-w-[860px] flex gap-6 items-start pb-1">
          <div className="flex-1 flex flex-col">
            <div className="relative h-5 ml-9 mb-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider select-none">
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
              <div className="grid grid-rows-7 h-[132px] text-[9px] font-bold text-gray-400 uppercase py-0.5 select-none w-6 shrink-0">
                {dayLabels.map(label => (
                  <span key={label} className="flex items-center leading-none">{label}</span>
                ))}
              </div>

              <div className="grid grid-flow-col grid-rows-7 gap-1.5 flex-1 h-[132px]">
                {Array.from({ length: emptyOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="w-full h-full bg-transparent" />
                ))}

                {days.map(date => {
                  const count = data[date] || 0;
                  const d = new Date(date + 'T12:00:00');
                  const isSelected = selectedDate === date;
                  const infoText = `${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}: ${count.toLocaleString()} llamadas`;
                  return (
                    <div
                      key={date}
                      title={infoText}
                      onClick={() => {
                        if (onSelectDate && count > 0) onSelectDate(date);
                      }}
                      className={`w-full h-full rounded-sm transition-all duration-200 hover:scale-[1.75] hover:z-50 hover:brightness-125 ${
                        count > 0 && onSelectDate ? 'cursor-pointer' : 'cursor-default'
                      } ${getIntensity(date)} ${isSelected ? 'ring-2 ring-white scale-125 z-30' : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-l border-white/10 pl-5">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest text-center">Año</span>
            {years.map(y => (
              <button
                key={y}
                type="button"
                onClick={() => setSelectedYear(y)}
                className={`text-xs font-black px-4 py-2 rounded-xl transition-all cursor-pointer ${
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

export default Heatmap;

