import React, { useState, useMemo } from 'react';
import AppleEmoji from '../components/AppleEmoji';
import { 
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, 
  CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';

// Paleta moderna de alta fidelidad estilo BI SaaS
const DONUT_COLORS = {
  CD: '#06B6D4', // Cian Eléctrico - Contacto Directo
  CP: '#10B981', // Esmeralda Neón - Compromiso de Pago
  CI: '#F59E0B', // Ámbar Cálido - Contacto Indirecto
  NC: '#EF4444', // Coral / Sin Contacto
  DEFAULT: '#8B5CF6' // Violeta
};

const PALETTE = ['#06B6D4', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899', '#3B82F6', '#6366F1'];

// Tooltip con efecto Glassmorphism y tipografía moderna
const ModernTooltip = ({ active, payload, label, totalRef }) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    const val = Number(data.value || 0);
    const pct = totalRef > 0 ? ((val / totalRef) * 100).toFixed(1) : null;
    const title = label || data.payload?.nombre || data.payload?.NOMBRE_EJECUTIVO || data.name || '';

    return (
      <div className="bg-[#0B0F19]/95 border border-cyan-500/30 p-3.5 md:p-4 rounded-2xl shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: data.fill || '#06B6D4' }}></span>
          <p className="text-gray-400 text-[10px] font-black uppercase tracking-wider truncate max-w-[200px]">
            {title}
          </p>
        </div>
        <div className="flex items-baseline gap-2">
          <p className="text-white text-xl md:text-2xl font-mono font-black tracking-tight">
            {val.toLocaleString()}
          </p>
          <span className="text-[10px] text-gray-500 font-bold uppercase">gestiones</span>
        </div>
        {pct && (
          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono">
            <span className="text-gray-400">Participación:</span>
            <span className="text-cyan-400 font-bold">{pct}%</span>
          </div>
        )}
      </div>
    );
  }
  return null;
};

// Tick formateado para el eje Y de ejecutivos
const CustomYAxisTick = ({ x, y, payload }) => {
  const name = payload.value || '';
  const displayName = name.length > 15 ? name.substring(0, 13) + '..' : name;
  return (
    <g transform={`translate(${x},${y})`}>
      <text 
        x={-8} 
        y={4} 
        textAnchor="end" 
        fill="#94A3B8" 
        className="text-[9px] md:text-[10px] font-bold"
      >
        {displayName}
      </text>
    </g>
  );
};

const Resumen = ({ graficos = {} }) => {
  const [topEjecutivosLimit, setTopEjecutivosLimit] = useState(15);

  // --- NORMALIZACIÓN Y PRE-CÁLCULO LIGERO ---
  const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  const por_dia = useMemo(() => {
    return (graficos.por_dia || []).map(d => {
      const raw = String(d.FECHA || '');
      let fecha_corta = d.fecha_corta;
      if (!fecha_corta && raw.length === 8) {
        const m = parseInt(raw.substring(4, 6), 10);
        const dia = raw.substring(6, 8);
        fecha_corta = `${dia} ${mesesCortos[m - 1] || ''}`;
      }
      return {
        ...d,
        cantidad: Number(d.cantidad || d.total_gestiones || 0),
        fecha_display: fecha_corta || raw
      };
    });
  }, [graficos.por_dia]);

  const totalFiltrado = useMemo(() => {
    return por_dia.reduce((acc, curr) => acc + curr.cantidad, 0);
  }, [por_dia]);

  const por_ejecutivo_todos = useMemo(() => {
    return (graficos.por_ejecutivo || [])
      .map(e => ({
        ...e,
        cantidad: Number(e.cantidad || e.total_gestiones || 0),
        nombre: e.NOMBRE_EJECUTIVO || e.nombre_ejecutivo || 'DESCONOCIDO'
      }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_ejecutivo]);

  const por_ejecutivo = useMemo(() => {
    if (topEjecutivosLimit === 0) return por_ejecutivo_todos;
    return por_ejecutivo_todos.slice(0, topEjecutivosLimit);
  }, [por_ejecutivo_todos, topEjecutivosLimit]);

  const por_contacto = useMemo(() => {
    return (graficos.por_contacto || [])
      .map(c => {
        const cod = (c.CODIGO_CONTACTO || c.codigo_contacto || 'OTRO').toUpperCase();
        let etiqueta = cod;
        if (cod === 'CD') etiqueta = 'Contacto Directo';
        else if (cod === 'CP') etiqueta = 'Compromiso Pago';
        else if (cod === 'CI') etiqueta = 'Contacto Indirecto';
        else if (cod === 'NC') etiqueta = 'No Contesta';

        return {
          codigo: cod,
          nombre: etiqueta,
          cantidad: Number(c.cantidad || c.total_gestiones || 0)
        };
      })
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_contacto]);

  const por_empresa = useMemo(() => {
    return (graficos.por_empresa || [])
      .map(em => ({
        ...em,
        cantidad: Number(em.cantidad || em.total_gestiones || 0),
        nombre: em.EMPRESA || em.empresa || 'OTRO'
      }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [graficos.por_empresa]);

  // KPIs precalculados o derivados ligeros
  const kpis = useMemo(() => {
    if (graficos.kpis) return graficos.kpis;
    
    const countDias = por_dia.length;
    const prom = countDias > 0 ? Math.round(totalFiltrado / countDias) : 0;
    let max = { fecha: '--', cantidad: 0 };
    por_dia.forEach(d => {
      if (d.cantidad > max.cantidad) {
        max = { fecha: d.fecha_display, cantidad: d.cantidad };
      }
    });

    const contactados = por_contacto
      .filter(c => c.codigo === 'CD' || c.codigo === 'CI' || c.codigo === 'CP')
      .reduce((acc, c) => acc + c.cantidad, 0);

    const pctCont = totalFiltrado > 0 ? ((contactados / totalFiltrado) * 100).toFixed(1) : '0.0';

    return {
      total_gestiones: totalFiltrado,
      promedio_diario: prom,
      dia_pico: max,
      tasa_contactabilidad: `${pctCont}%`,
      total_ejecutivos: por_ejecutivo_todos.length,
      total_empresas: por_empresa.length
    };
  }, [graficos.kpis, por_dia, totalFiltrado, por_contacto, por_ejecutivo_todos, por_empresa]);

  // Top 3 líderes de producción
  const top3 = por_ejecutivo_todos.slice(0, 3);

  return (
    <div className="space-y-6 md:space-y-8 pb-12 animate-in fade-in duration-300">
      
      {/* 1. RIBBON SUPERIOR: KPIs MACRO EJECUTIVOS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        
        {/* KPI 1: TOTAL GESTIONES */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-cyan-500/20 hover:border-cyan-400/50 transition-all rounded-3xl p-6 shadow-xl relative overflow-hidden group flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <AppleEmoji emoji="📊" className="w-4 h-4" /> Total Gestiones
              </span>
              <div className="text-3xl sm:text-4xl font-mono font-black text-white mt-2 tracking-tight">
                {totalFiltrado.toLocaleString()}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-cyan-500/10 rounded-2xl shrink-0 group-hover:scale-110 transition-transform"><AppleEmoji emoji="📈" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
            <span>{por_dia.length} días en el período analizado</span>
          </div>
        </div>

        {/* KPI 2: PROMEDIO DIARIO */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-emerald-500/20 hover:border-emerald-400/50 transition-all rounded-3xl p-6 shadow-xl relative overflow-hidden group flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <AppleEmoji emoji="⚡" className="w-4 h-4" /> Ritmo Diario Promedio
              </span>
              <div className="text-3xl sm:text-4xl font-mono font-black text-emerald-400 mt-2 tracking-tight">
                {kpis.promedio_diario.toLocaleString()}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-emerald-500/10 rounded-2xl shrink-0 group-hover:scale-110 transition-transform"><AppleEmoji emoji="🚀" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-emerald-400/80 mt-3 font-bold">
            Gestiones operadas por jornada activa
          </div>
        </div>

        {/* KPI 3: DÍA PICO */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-amber-500/20 hover:border-amber-400/50 transition-all rounded-3xl p-6 shadow-xl relative overflow-hidden group flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <AppleEmoji emoji="🏆" className="w-4 h-4" /> Jornada Récord (Pico)
              </span>
              <div className="text-2xl sm:text-3xl font-mono font-black text-amber-300 mt-2 tracking-tight">
                {kpis.dia_pico.cantidad.toLocaleString()}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-amber-500/10 rounded-2xl shrink-0 group-hover:scale-110 transition-transform"><AppleEmoji emoji="🔥" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold truncate">
            Alcanzado el <strong className="text-white">{kpis.dia_pico.fecha}</strong>
          </div>
        </div>

        {/* KPI 4: CONTACTABILIDAD EFECTIVA */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md border border-purple-500/20 hover:border-purple-400/50 transition-all rounded-3xl p-6 shadow-xl relative overflow-hidden group flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                <AppleEmoji emoji="🎯" className="w-4 h-4" /> Contactabilidad Efectiva
              </span>
              <div className="text-3xl sm:text-4xl font-mono font-black text-purple-300 mt-2 tracking-tight">
                {kpis.tasa_contactabilidad}
              </div>
            </div>
            <span className="inline-flex items-center justify-center  p-2.5 bg-purple-500/10 rounded-2xl shrink-0 group-hover:scale-110 transition-transform"><AppleEmoji emoji="📞" className="w-6 h-6" /></span>
          </div>
          <div className="text-[10px] text-gray-400 mt-3 font-bold">
            Contactos Directos (CD) e Indirectos (CI)
          </div>
        </div>

      </div>

      {/* 2. GRÁFICO PRINCIPAL: EVOLUCIÓN TEMPORAL Y CARGA DIARIA */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden">
        
        {/* Glow de fondo */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 md:mb-8 gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-widest text-cyan-400">Tendencia Temporal</span>
              <span className="text-[9px] bg-cyan-500/15 text-cyan-300 px-2 py-0.5 rounded-full font-bold">HISTÓRICO OLAP</span>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight mt-1">
              Carga y Productividad Diaria
            </h3>
          </div>

          <div className="bg-[#0B0F19] px-4 py-2.5 rounded-2xl border border-white/10 flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)]"></span>
            <div className="text-right">
              <span className="text-[9px] font-bold text-gray-500 uppercase block">Gestiones Totales</span>
              <span className="text-lg font-mono font-black text-cyan-300 leading-none">
                {totalFiltrado.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="h-[280px] md:h-[360px] w-full relative z-10">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={por_dia} margin={{ top: 15, right: 15, left: -15, bottom: 0 }}>
              <defs>
                {/* Gradiente de relleno aurora */}
                <linearGradient id="gradientAurora" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.45}/>
                  <stop offset="60%" stopColor="#8B5CF6" stopOpacity={0.15}/>
                  <stop offset="100%" stopColor="#0B0F19" stopOpacity={0}/>
                </linearGradient>
                {/* Gradiente de la línea */}
                <linearGradient id="strokeGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#06B6D4"/>
                  <stop offset="50%" stopColor="#3B82F6"/>
                  <stop offset="100%" stopColor="#8B5CF6"/>
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} opacity={0.5} />
              
              <XAxis 
                dataKey="fecha_display" 
                stroke="#64748B" 
                fontSize={10} 
                tickLine={false} 
                axisLine={false} 
                dy={8}
              />
              
              <YAxis 
                stroke="#64748B" 
                fontSize={10} 
                tickLine={false} 
                axisLine={false} 
                tickFormatter={(v) => Number(v).toLocaleString()}
                dx={-4}
              />

              <Tooltip content={<ModernTooltip totalRef={totalFiltrado} />} />

              <Area 
                type="monotone" 
                dataKey="cantidad" 
                stroke="url(#strokeGradient)" 
                strokeWidth={3.5} 
                fill="url(#gradientAurora)" 
                activeDot={{ 
                  r: 6, 
                  fill: '#FFFFFF', 
                  stroke: '#06B6D4', 
                  strokeWidth: 3, 
                  className: 'drop-shadow-[0_0_8px_rgba(6,182,212,1)]' 
                }}
                animationDuration={1200}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. GRID INFERIOR: LEADERBOARD + DISTRIBUCIONES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
        
        {/* RANKING DE EJECUTIVOS CON PODIO */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-white/10 shadow-xl flex flex-col h-[650px] md:h-[750px] relative overflow-hidden">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Rendimiento Humano</span>
              <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                Ranking de Ejecutivos Top
              </h3>
            </div>

            {/* Controles de Vista */}
            <div className="flex gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/10 text-[10px] font-bold">
              {[10, 20, 0].map((lim) => (
                <button
                  key={lim}
                  onClick={() => setTopEjecutivosLimit(lim)}
                  className={`px-3 py-1 rounded-lg transition-all ${
                    topEjecutivosLimit === lim 
                      ? 'bg-emerald-500 text-black font-black shadow-md' 
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {lim === 0 ? 'Todos' : `Top ${lim}`}
                </button>
              ))}
            </div>
          </div>

          {/* Mini-Podio de los Top 3 */}
          {top3.length >= 3 && (
            <div className="grid grid-cols-3 gap-2 mb-4 p-3 bg-[#0B0F19]/80 rounded-2xl border border-white/10">
              {top3.map((eje, idx) => {
                const medallas = ['🥇', '🥈', '🥉'];
                const colores = ['text-amber-400 border-amber-500/30', 'text-slate-300 border-slate-400/30', 'text-amber-600 border-amber-700/30'];
                return (
                  <div key={idx} className={`p-2 rounded-xl border ${colores[idx]} bg-black/30 flex flex-col items-center text-center`}>
                    <span className="text-base">{medallas[idx]}</span>
                    <span className="text-[9px] font-black text-white truncate max-w-full mt-0.5" title={eje.nombre}>
                      {eje.nombre.split(' ')[0]} {eje.nombre.split(' ')[1] || ''}
                    </span>
                    <span className="text-xs font-mono font-black text-emerald-400">
                      {eje.cantidad.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Gráfico de barras horizontales scrollable */}
          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
            <ResponsiveContainer width="100%" height={Math.max(por_ejecutivo.length * 36, 320)}>
              <BarChart data={por_ejecutivo} layout="vertical" margin={{ left: 5, right: 25, top: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="barGradientEmerald" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.8}/>
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={1}/>
                  </linearGradient>
                </defs>
                <XAxis type="number" hide />
                <YAxis 
                  dataKey="nombre" 
                  type="category" 
                  width={110} 
                  axisLine={false} 
                  tickLine={false} 
                  tick={<CustomYAxisTick />} 
                />
                <Tooltip cursor={{ fill: '#1E293B', opacity: 0.3 }} content={<ModernTooltip totalRef={totalFiltrado} />} />
                <Bar 
                  dataKey="cantidad" 
                  fill="url(#barGradientEmerald)" 
                  radius={[0, 8, 8, 0]} 
                  barSize={16}
                  animationDuration={1000}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* COLUMNA DERECHA: CONTACTABILIDAD + EMPRESAS */}
        <div className="flex flex-col gap-6 md:gap-8">
          
          {/* DISTRIBUCIÓN DE CONTACTABILIDAD (MODERN DONUT) */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-white/10 shadow-xl flex flex-col relative overflow-hidden flex-1 min-h-[350px]">
            <div className="flex justify-between items-center mb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Embudo de Contacto</span>
                <h3 className="text-lg font-black text-white uppercase tracking-tight">
                  Distribución de Contactabilidad
                </h3>
              </div>
              <span className="text-xs bg-cyan-500/10 text-cyan-400 px-2.5 py-1 rounded-xl font-mono font-bold border border-cyan-500/20">
                {por_contacto.length} Tipologías
              </span>
            </div>

            <div className="flex-1 flex flex-col md:flex-row items-center justify-between gap-4">
              {/* Gráfico Donut */}
              <div className="h-[210px] w-full md:w-1/2 relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie 
                      data={por_contacto} 
                      dataKey="cantidad" 
                      nameKey="nombre" 
                      cx="50%" 
                      cy="50%" 
                      innerRadius="58%" 
                      outerRadius="82%" 
                      paddingAngle={4}
                      stroke="none"
                      cornerRadius={6}
                    >
                      {por_contacto.map((entry, index) => {
                        const color = DONUT_COLORS[entry.codigo] || PALETTE[index % PALETTE.length];
                        return <Cell key={`cell-${index}`} fill={color} />;
                      })}
                    </Pie>
                    <Tooltip content={<ModernTooltip totalRef={totalFiltrado} />} />
                  </PieChart>
                </ResponsiveContainer>

                {/* Insignia central del Donut */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[8px] font-black text-gray-500 uppercase tracking-widest">Total</span>
                  <span className="text-base font-mono font-black text-white">
                    {totalFiltrado.toLocaleString()}
                  </span>
                  <span className="text-[9px] font-bold text-cyan-400">100%</span>
                </div>
              </div>

              {/* Leyenda y desglose a un costado */}
              <div className="w-full md:w-1/2 flex flex-col gap-2">
                {por_contacto.map((c, i) => {
                  const color = DONUT_COLORS[c.codigo] || PALETTE[i % PALETTE.length];
                  const pct = totalFiltrado > 0 ? ((c.cantidad / totalFiltrado) * 100).toFixed(1) : '0';
                  return (
                    <div key={i} className="p-2.5 bg-[#0B0F19] rounded-xl border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                        <div>
                          <div className="text-xs font-black text-white tracking-tight">{c.nombre}</div>
                          <div className="text-[9px] text-gray-500 font-mono">Código: {c.codigo}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-mono font-black text-gray-200">{c.cantidad.toLocaleString()}</div>
                        <div className="text-[10px] font-mono font-bold" style={{ color }}>{pct}%</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* DISTRIBUCIÓN POR EMPRESA / CARTERA */}
          <div className="bg-[#141d2f]/85 backdrop-blur-md p-6 md:p-8 rounded-3xl border border-white/10 shadow-xl flex flex-col flex-1 min-h-[320px]">
            <div className="flex justify-between items-center mb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">Participación de Cartera</span>
                <h3 className="text-lg font-black text-white uppercase tracking-tight">
                  Gestiones por Empresa
                </h3>
              </div>
              <span className="text-xs bg-purple-500/10 text-purple-300 px-2.5 py-1 rounded-xl font-mono font-bold border border-purple-500/20">
                {por_empresa.length} Clientes
              </span>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
              <ResponsiveContainer width="100%" height={Math.max(por_empresa.length * 36, 220)}>
                <BarChart data={por_empresa} layout="vertical" margin={{ left: 5, right: 25, top: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="barGradientPurple" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.8}/>
                      <stop offset="100%" stopColor="#EC4899" stopOpacity={1}/>
                    </linearGradient>
                  </defs>
                  <XAxis type="number" hide />
                  <YAxis 
                    dataKey="nombre" 
                    type="category" 
                    width={100} 
                    axisLine={false} 
                    tickLine={false} 
                    tick={<CustomYAxisTick />} 
                  />
                  <Tooltip cursor={{ fill: '#1E293B', opacity: 0.3 }} content={<ModernTooltip totalRef={totalFiltrado} />} />
                  <Bar 
                    dataKey="cantidad" 
                    fill="url(#barGradientPurple)" 
                    radius={[0, 8, 8, 0]} 
                    barSize={16} 
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};

export default Resumen;