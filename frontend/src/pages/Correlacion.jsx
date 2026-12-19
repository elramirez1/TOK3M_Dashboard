import React, { useState, useMemo, useRef } from 'react';
import AppleEmoji from '../components/AppleEmoji';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell
} from 'recharts';

// Catálogo completo de variables analíticas de TOK3M
const CATALOGO_VARIABLES = [
  // 1. CONDUCTA Y PROTOCOLO
  { id: 'cal_nota_final', label: 'Nota Final Calidad', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_cordialidad', label: 'Cordialidad y Tono', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_presentacion', label: 'Presentación Gestor', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_saludo', label: 'Saludo Inicial', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_titular', label: 'Validación Titular', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_oferta', label: 'Propuesta / Oferta', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_canales', label: 'Canales de Pago', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_motivo', label: 'Indagación Motivo', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_copa', label: 'Compromiso Pago (COPA)', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_dudas', label: 'Aclaración de Dudas', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_cierre', label: 'Cierre Formal', cat: 'Protocolo', unit: '%', color: '#10b981' },
  { id: 'cal_empex', label: 'Empatía (EMPEX)', cat: 'Protocolo', unit: '%', color: '#10b981' },

  // 2. RIESGO Y COMPLIANCE
  { id: 'tiene_riesgo', label: 'Índice Global Riesgo', cat: 'Riesgo', unit: '%', color: '#ef4444' },
  { id: 'risk_insulto', label: 'Insultos / Agresividad', cat: 'Riesgo', unit: '%', color: '#ef4444' },
  { id: 'risk_reclamo', label: 'Reclamos Sernac/CMF', cat: 'Riesgo', unit: '%', color: '#ef4444' },
  { id: 'risk_incumplimiento', label: 'Incumplimiento Normativo', cat: 'Riesgo', unit: '%', color: '#ef4444' },
  { id: 'risk_ya_pago', label: 'Ya Pagó', cat: 'Riesgo', unit: '%', color: '#ef4444' },
  { id: 'risk_equivocado', label: 'Número Equivocado', cat: 'Riesgo', unit: '%', color: '#ef4444' },

  // 3. EMOCIONAL Y SENTIMIENTO
  { id: 'nivel_emocion', label: 'Carga Emocional Total', cat: 'Emoción', unit: '%', color: '#f59e0b' },
  { id: 'emo_enojo', label: 'Enojo / Fricción', cat: 'Emoción', unit: '%', color: '#f59e0b' },
  { id: 'emo_preocupacion', label: 'Preocupación', cat: 'Emoción', unit: '%', color: '#f59e0b' },
  { id: 'emo_tristeza', label: 'Tristeza / Agobio', cat: 'Emoción', unit: '%', color: '#f59e0b' },
  { id: 'emo_miedo', label: 'Miedo / Tensión', cat: 'Emoción', unit: '%', color: '#f59e0b' },
  { id: 'emo_alivio', label: 'Alivio / Acuerdo', cat: 'Emoción', unit: '%', color: '#f59e0b' },

  // 4. MOTIVOS DE NO PAGO
  { id: 'tiene_motivo', label: 'Presencia Motivo No Pago', cat: 'Motivos', unit: '%', color: '#8b5cf6' },
  { id: 'mot_cesante', label: 'Cesantía / Desempleo', cat: 'Motivos', unit: '%', color: '#8b5cf6' },
  { id: 'mot_sobreendeudado', label: 'Sobreendeudamiento', cat: 'Motivos', unit: '%', color: '#8b5cf6' },
  { id: 'mot_enfermedad', label: 'Salud / Enfermedad', cat: 'Motivos', unit: '%', color: '#8b5cf6' },
  { id: 'mot_no_quiere', label: 'Negativa Rotunda', cat: 'Motivos', unit: '%', color: '#8b5cf6' },
  { id: 'mot_olvido', label: 'Olvido de Pago', cat: 'Motivos', unit: '%', color: '#8b5cf6' },

  // 5. OPERATIVAS Y RITMO
  { id: 'ppm', label: 'Velocidad de Habla (PPM)', cat: 'Operación', unit: ' PPM', color: '#06b6d4' },
  { id: 'total_gestiones', label: 'Volumen Gestiones', cat: 'Operación', unit: '', color: '#38bdf8' }
];

const VAR_MAP = new Map(CATALOGO_VARIABLES.map(v => [v.id, v]));

// Cálculo del Coeficiente de Pearson y Regresión Lineal
function calcularEstadisticas(puntos, xKey, yKey) {
  const validos = puntos.filter(p => 
    p[xKey] !== undefined && p[xKey] !== null && !isNaN(p[xKey]) &&
    p[yKey] !== undefined && p[yKey] !== null && !isNaN(p[yKey])
  );

  const n = validos.length;
  if (n < 2) {
    return { r: 0, r2: 0, m: 0, b: 0, n, meanX: 0, meanY: 0, validos: [] };
  }

  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  for (let i = 0; i < n; i++) {
    const x = Number(validos[i][xKey]);
    const y = Number(validos[i][yKey]);
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }

  const numerador = (n * sumXY) - (sumX * sumY);
  const denominador = Math.sqrt(((n * sumX2) - (sumX * sumX)) * ((n * sumY2) - (sumY * sumY)));
  const r = denominador === 0 ? 0 : numerador / denominador;

  const denomM = (n * sumX2) - (sumX * sumX);
  const m = denomM === 0 ? 0 : numerador / denomM;
  const meanX = sumX / n;
  const meanY = sumY / n;
  const b = meanY - (m * meanX);

  return {
    r: isNaN(r) ? 0 : Math.max(-1, Math.min(1, r)),
    r2: isNaN(r) ? 0 : Math.max(0, Math.min(1, r * r)),
    m: isNaN(m) ? 0 : m,
    b: isNaN(b) ? 0 : b,
    meanX,
    meanY,
    n,
    validos
  };
}

const Correlacion = ({ data = [] }) => {
  const [nivelAgregacion, setNivelAgregacion] = useState('ejecutivo'); // 'ejecutivo', 'fecha', 'registro'
  const [filtroCategoria, setFiltroCategoria] = useState('todas'); // 'todas', 'Protocolo', 'Riesgo', 'Emoción', 'Motivos'
  const [varX, setVarX] = useState('ppm');
  const [varY, setVarY] = useState('risk_reclamo');
  const varZ = 'total_gestiones';
  const [filtroTexto, setFiltroTexto] = useState('');
  const scatterRef = useRef(null);

  // 1. Agregación de datos según el nivel seleccionado
  const datosProcesados = useMemo(() => {
    if (!data || data.length === 0) return [];

    if (nivelAgregacion === 'registro') {
      return data.map((d, idx) => ({
        ...d,
        label: `${d.ejecutivo || 'Gestor'} (${d.fecha_id || idx})`,
        gestiones: Number(d.total_gestiones || 1)
      }));
    }

    const claveAgrupacion = nivelAgregacion === 'ejecutivo' ? 'ejecutivo' : 'fecha_id';
    const mapa = new Map();

    data.forEach(curr => {
      const clave = curr[claveAgrupacion] || 'Sin Dato';
      const gestionesRow = Number(curr.total_gestiones || 1);

      if (!mapa.has(clave)) {
        const item = {
          label: clave,
          gestiones: 0,
          cuenta: 0
        };
        CATALOGO_VARIABLES.forEach(v => {
          item[v.id + '_pond'] = 0;
          item[v.id] = 0;
        });
        mapa.set(clave, item);
      }

      const item = mapa.get(clave);
      item.gestiones += gestionesRow;
      item.cuenta += 1;

      CATALOGO_VARIABLES.forEach(v => {
        const val = Number(curr[v.id] || 0);
        item[v.id + '_pond'] += (val * gestionesRow);
      });
    });

    return Array.from(mapa.values()).map(item => {
      const res = { label: item.label, gestiones: item.gestiones, cuenta: item.cuenta };
      CATALOGO_VARIABLES.forEach(v => {
        if (v.id === 'total_gestiones') {
          res[v.id] = item.gestiones;
        } else {
          res[v.id] = item.gestiones > 0 ? (item[v.id + '_pond'] / item.gestiones) : 0;
        }
      });
      return res;
    });
  }, [data, nivelAgregacion]);

  // 2. Variables activas para la matriz de correlación
  const variablesMatriz = useMemo(() => {
    if (filtroCategoria === 'todas') {
      // Tomar las variables más representativas para no saturar la tabla
      return CATALOGO_VARIABLES.filter(v => [
        'cal_nota_final', 'cal_cordialidad', 'cal_oferta', 'cal_canales', 'cal_copa',
        'tiene_riesgo', 'risk_insulto', 'risk_reclamo', 'risk_incumplimiento',
        'nivel_emocion', 'emo_enojo', 'emo_preocupacion', 'emo_alivio',
        'tiene_motivo', 'mot_cesante', 'mot_sobreendeudado', 'ppm'
      ].includes(v.id));
    }
    return CATALOGO_VARIABLES.filter(v => v.cat === filtroCategoria || v.id === 'cal_nota_final' || v.id === 'ppm');
  }, [filtroCategoria]);

  // 3. Matriz de Correlación NxN
  const matrizCorrelacion = useMemo(() => {
    const matrix = [];
    const keys = variablesMatriz.map(v => v.id);

    for (let i = 0; i < keys.length; i++) {
      const row = { key: keys[i], varInfo: variablesMatriz[i], valores: [] };
      for (let j = 0; j < keys.length; j++) {
        if (i === j) {
          row.valores.push(1.0);
        } else {
          const stats = calcularEstadisticas(datosProcesados, keys[i], keys[j]);
          row.valores.push(stats.r);
        }
      }
      matrix.push(row);
    }
    return matrix;
  }, [datosProcesados, variablesMatriz]);

  // 4. Estadísticas del par seleccionado (X vs Y)
  const estadisticasPar = useMemo(() => {
    return calcularEstadisticas(datosProcesados, varX, varY);
  }, [datosProcesados, varX, varY]);

  // Puntos para el Scatter Chart con regresión
  const puntosScatter = useMemo(() => {
    if (!estadisticasPar.validos || estadisticasPar.validos.length === 0) return [];
    
    return estadisticasPar.validos
      .filter(p => !filtroTexto || p.label.toLowerCase().includes(filtroTexto.toLowerCase()))
      .map(p => ({
        x: Number(p[varX].toFixed(2)),
        y: Number(p[varY].toFixed(2)),
        z: Number(p[varZ] || 1),
        label: p.label,
        gestiones: p.gestiones || p.total_gestiones || 0
      }));
  }, [estadisticasPar.validos, varX, varY, varZ, filtroTexto]);

  // Línea de regresión lineal (2 puntos extremos para trazar la recta)
  const lineaRegresion = useMemo(() => {
    if (puntosScatter.length < 2) return [];
    const minX = Math.min(...puntosScatter.map(p => p.x));
    const maxX = Math.max(...puntosScatter.map(p => p.x));
    const { m, b } = estadisticasPar;
    return [
      { x: minX, y: Number((m * minX + b).toFixed(2)) },
      { x: maxX, y: Number((m * maxX + b).toFixed(2)) }
    ];
  }, [puntosScatter, estadisticasPar]);

  // 5. Análisis de los 4 Cuadrantes de Desempeño
  const analisisCuadrantes = useMemo(() => {
    const { meanX, meanY } = estadisticasPar;
    const q1 = [], q2 = [], q3 = [], q4 = [];

    puntosScatter.forEach(p => {
      if (p.x >= meanX && p.y >= meanY) q1.push(p);
      else if (p.x < meanX && p.y >= meanY) q2.push(p);
      else if (p.x < meanX && p.y < meanY) q3.push(p);
      else q4.push(p);
    });

    return {
      q1: { nombre: 'Alto X / Alto Y', puntos: q1, pct: Math.round((q1.length / (puntosScatter.length || 1)) * 100) },
      q2: { nombre: 'Bajo X / Alto Y', puntos: q2, pct: Math.round((q2.length / (puntosScatter.length || 1)) * 100) },
      q3: { nombre: 'Bajo X / Bajo Y', puntos: q3, pct: Math.round((q3.length / (puntosScatter.length || 1)) * 100) },
      q4: { nombre: 'Alto X / Bajo Y', puntos: q4, pct: Math.round((q4.length / (puntosScatter.length || 1)) * 100) }
    };
  }, [puntosScatter, estadisticasPar]);

  // 6. Top Insights Estadísticos Automáticos
  const topInsights = useMemo(() => {
    if (!datosProcesados || datosProcesados.length < 3) return [];

    const cruces = [];
    const varsInteres = CATALOGO_VARIABLES.filter(v => v.id !== 'total_gestiones');

    for (let i = 0; i < varsInteres.length; i++) {
      for (let j = i + 1; j < varsInteres.length; j++) {
        const v1 = varsInteres[i];
        const v2 = varsInteres[j];
        const stats = calcularEstadisticas(datosProcesados, v1.id, v2.id);
        const absR = Math.abs(stats.r);

        if (absR >= 0.35 && !isNaN(absR)) {
          cruces.push({
            v1,
            v2,
            r: stats.r,
            absR,
            r2: stats.r2,
            m: stats.m
          });
        }
      }
    }

    cruces.sort((a, b) => b.absR - a.absR);
    return cruces.slice(0, 6);
  }, [datosProcesados]);

  // Helper de color según coeficiente r de Pearson (-1 a 1)
  const getColorCorrelacion = (r) => {
    if (r >= 0.6) return 'bg-emerald-600/80 text-white font-black';
    if (r >= 0.35) return 'bg-emerald-800/60 text-emerald-200 font-bold';
    if (r >= 0.15) return 'bg-emerald-950/40 text-emerald-400';
    if (r <= -0.6) return 'bg-rose-600/80 text-white font-black';
    if (r <= -0.35) return 'bg-rose-800/60 text-rose-200 font-bold';
    if (r <= -0.15) return 'bg-rose-950/40 text-rose-400';
    return 'bg-gray-900/40 text-gray-400';
  };

  const getInterpretacionR = (r) => {
    const abs = Math.abs(r);
    const signo = r > 0 ? 'positiva' : 'negativa / inversa';
    if (abs >= 0.7) return `Fuerte ${signo} (Alto impacto)`;
    if (abs >= 0.4) return `Moderada ${signo}`;
    if (abs >= 0.2) return `Débil ${signo}`;
    return 'Sin relación lineal aparente';
  };

  const handleSeleccionarCruce = (x, y) => {
    setVarX(x);
    setVarY(y);
    if (scatterRef.current) {
      scatterRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const infoX = VAR_MAP.get(varX) || { label: varX, unit: '', cat: '' };
  const infoY = VAR_MAP.get(varY) || { label: varY, unit: '', cat: '' };

  return (
    <div className="space-y-6 pb-12 font-['Montserrat']">
      
      {/* 1. HEADER DE CONTROL Y NIVEL DE AGREGACIÓN */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md p-5 rounded-2xl border border-white/10 shadow-2xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center justify-center "><AppleEmoji emoji="📐" className="w-5 h-5" /></span>
            <h1 className="text-lg font-black text-white uppercase tracking-wider">
              Análisis de Correlación & Dispersión Multivariable
            </h1>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-pink-500/20 text-pink-400 border border-pink-500/30">
              Pearson R²
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Identifica relaciones causa-efecto entre velocidad (PPM), protocolo de calidad, emociones y riesgos de cobranza.
          </p>
        </div>

        {/* SELECTOR DE NIVEL DE ANÁLISIS */}
        <div className="flex flex-wrap items-center gap-2 bg-[#0B0F19] p-1.5 rounded-xl border border-white/10">
          <span className="text-[10px] font-bold text-gray-400 uppercase px-2">Agrupación:</span>
          {[
            { id: 'ejecutivo', label: '👤 Por Ejecutivo', desc: 'Promedio ponderado por agente' },
            { id: 'fecha', label: '📅 Por Día', desc: 'Tendencia temporal diaria' },
            { id: 'registro', label: '📑 Detalle', desc: 'Filas desagregadas' }
          ].map(opt => (
            <button
              key={opt.id}
              onClick={() => setNivelAgregacion(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                nivelAgregacion === opt.id
                  ? 'bg-pink-600 text-white shadow-[0_0_12px_rgba(236,72,153,0.4)]'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
              }`}
              title={opt.desc}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. TOP INSIGHTS AUTOMÁTICOS */}
      {topInsights.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center text-yellow-400 "><AppleEmoji emoji="💡" className="w-4 h-4" /></span>
              <h2 className="text-xs font-black uppercase tracking-wider text-gray-300">
                Correlaciones más Fuertes Detectadas ({datosProcesados.length} entidades)
              </h2>
            </div>
            <span className="text-[10px] text-gray-500">Haz clic en cualquier tarjeta para graficarla</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {topInsights.map((ins, idx) => {
              const esPositivo = ins.r > 0;
              return (
                <div
                  key={idx}
                  onClick={() => handleSeleccionarCruce(ins.v1.id, ins.v2.id)}
                  className="bg-[#141d2f]/80 backdrop-blur-md p-4 rounded-xl border border-white/5 hover:border-pink-500/50 cursor-pointer transition-all duration-300 group hover:shadow-[0_0_20px_rgba(236,72,153,0.15)] flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] font-bold text-gray-300 group-hover:text-white transition-colors">
                        {ins.v1.label}
                      </span>
                      <span className="text-[10px] text-gray-500">vs</span>
                      <span className="text-[11px] font-bold text-gray-300 group-hover:text-white transition-colors">
                        {ins.v2.label}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-black font-mono ${esPositivo ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {ins.r > 0 ? '+' : ''}{ins.r.toFixed(2)}
                      </div>
                      <div className="text-[9px] text-gray-500 font-mono">
                        R²: {(ins.r2 * 100).toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] pt-2 border-t border-white/5">
                    <span className="text-gray-400 text-[10px]">
                      {getInterpretacionR(ins.r)}
                    </span>
                    <span className="text-pink-400 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                      Graficar →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. MATRIZ DE CORRELACIÓN INTERACTIVA (HEATMAP) */}
      <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md p-5 rounded-2xl border border-white/10 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-2 border-b border-white/10">
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <AppleEmoji emoji="🔥" className="w-4 h-4" /> Matriz de Coeficientes de Pearson (NxN)
            </h2>
            <p className="text-[11px] text-gray-400">
              Haz clic en cualquier celda para generar su gráfico de dispersión y análisis de cuadrantes.
            </p>
          </div>

          {/* FILTRO DE CATEGORÍAS DE LA MATRIZ */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'todas', label: 'Resumen Clave' },
              { id: 'Protocolo', label: 'Protocolo' },
              { id: 'Riesgo', label: 'Riesgo' },
              { id: 'Emoción', label: 'Emociones' },
              { id: 'Motivos', label: 'Motivos No Pago' }
            ].map(cat => (
              <button
                key={cat.id}
                onClick={() => setFiltroCategoria(cat.id)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                  filtroCategoria === cat.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800/80 text-gray-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* TABLA HEATMAP CON SCROLL FLUIDO */}
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-[10px] border-collapse min-w-[700px]">
            <thead>
              <tr>
                <th className="p-2 text-left text-gray-400 font-bold bg-[#0B0F19] sticky left-0 z-20 border-b border-white/10 w-44">
                  Variable
                </th>
                {variablesMatriz.map(v => (
                  <th
                    key={v.id}
                    className="p-2 text-center text-gray-300 font-bold border-b border-white/10 whitespace-nowrap min-w-[70px]"
                    title={v.label}
                  >
                    <div className="truncate max-w-[85px] mx-auto">{v.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrizCorrelacion.map(fila => (
                <tr key={fila.key} className="hover:bg-white/[0.02]">
                  <td className="p-2 font-bold text-gray-200 bg-[#0B0F19] sticky left-0 z-10 border-r border-gray-800 whitespace-nowrap">
                    <span className="truncate block max-w-[170px]" title={fila.varInfo.label}>
                      {fila.varInfo.label}
                    </span>
                  </td>
                  {fila.valores.map((val, j) => {
                    const colKey = variablesMatriz[j].id;
                    const esSeleccionado = (varX === fila.key && varY === colKey) || (varX === colKey && varY === fila.key);

                    return (
                      <td
                        key={j}
                        onClick={() => handleSeleccionarCruce(fila.key, colKey)}
                        className={`p-2 text-center font-mono cursor-pointer transition-all duration-150 border border-black/20 ${getColorCorrelacion(val)} ${
                          esSeleccionado ? 'ring-2 ring-pink-400 scale-105 z-20 shadow-lg' : 'hover:opacity-80'
                        }`}
                        title={`${fila.varInfo.label} vs ${variablesMatriz[j].label}: r = ${val.toFixed(3)}`}
                      >
                        {val === 1.0 ? '1.0' : val.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* LEYENDA DEL GRADIENTE */}
        <div className="flex flex-wrap items-center justify-between text-[10px] text-gray-400 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2">
            <span>Escala Pearson (r):</span>
            <span className="px-2 py-0.5 rounded bg-rose-600/80 text-white font-bold">-1.0 (Negativa)</span>
            <span className="px-2 py-0.5 rounded bg-rose-950/40 text-rose-300">-0.3</span>
            <span className="px-2 py-0.5 rounded bg-gray-900/40 text-gray-400">0.0 (Neutra)</span>
            <span className="px-2 py-0.5 rounded bg-emerald-950/40 text-emerald-300">+0.3</span>
            <span className="px-2 py-0.5 rounded bg-emerald-600/80 text-white font-bold">+1.0 (Positiva)</span>
          </div>
          <span className="italic text-gray-500">Selección activa: {infoX.label} vs {infoY.label}</span>
        </div>
      </div>

      {/* 4. SECCIÓN PRINCIPAL: GRÁFICO DE DISPERSIÓN & REGRESIÓN */}
      <div ref={scatterRef} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* GRÁFICO DE DISPERSIÓN (2 COLUMNAS) */}
        <div className="lg:col-span-2 bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md p-5 rounded-2xl border border-white/10 shadow-2xl space-y-4">
          
          {/* SELECTORES DE EJES */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-white/10">
            {/* EJE X */}
            <div>
              <label className="block text-[9px] font-black uppercase text-pink-400 mb-1">
                Eje Horizontal (X)
              </label>
              <select
                value={varX}
                onChange={e => setVarX(e.target.value)}
                className="w-full bg-[#0B0F19] text-white text-xs font-bold px-3 py-2 rounded-xl border border-gray-700 [color-scheme:dark]"
              >
                {CATALOGO_VARIABLES.map(v => (
                  <option key={v.id} value={v.id}>
                    [{v.cat}] {v.label}
                  </option>
                ))}
              </select>
            </div>

            {/* EJE Y */}
            <div>
              <label className="block text-[9px] font-black uppercase text-cyan-400 mb-1">
                Eje Vertical (Y)
              </label>
              <select
                value={varY}
                onChange={e => setVarY(e.target.value)}
                className="w-full bg-[#0B0F19] text-white text-xs font-bold px-3 py-2 rounded-xl border border-gray-700 [color-scheme:dark]"
              >
                {CATALOGO_VARIABLES.map(v => (
                  <option key={v.id} value={v.id}>
                    [{v.cat}] {v.label}
                  </option>
                ))}
              </select>
            </div>

            {/* FILTRO BUSCADOR / EJE Z */}
            <div>
              <label className="block text-[9px] font-black uppercase text-gray-400 mb-1">
                Filtrar Nombre / Entidad
              </label>
              <input
                type="text"
                value={filtroTexto}
                onChange={e => setFiltroTexto(e.target.value)}
                placeholder="Buscar gestor..."
                className="w-full bg-[#0B0F19] text-white text-xs font-bold px-3 py-2 rounded-xl border border-gray-700 placeholder-gray-600"
              />
            </div>
          </div>

          {/* STATS DEL CRUCE SELECCIONADO */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B0F19] p-3 rounded-xl border border-white/10 text-center">
            <div>
              <div className="text-[9px] font-black text-gray-500 uppercase">Pearson (r)</div>
              <div className={`text-base font-black font-mono ${estadisticasPar.r > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {estadisticasPar.r > 0 ? '+' : ''}{estadisticasPar.r.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-black text-gray-500 uppercase">Determinación (R²)</div>
              <div className="text-base font-black font-mono text-cyan-400">
                {(estadisticasPar.r2 * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] font-black text-gray-500 uppercase">Ecuación Recta</div>
              <div className="text-xs font-black font-mono text-gray-300 mt-1 truncate" title={`y = ${estadisticasPar.m.toFixed(2)}x + ${estadisticasPar.b.toFixed(2)}`}>
                y = {estadisticasPar.m.toFixed(2)}x + {estadisticasPar.b.toFixed(1)}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-black text-gray-500 uppercase">Muestras Analizadas</div>
              <div className="text-base font-black font-mono text-white">
                {puntosScatter.length}
              </div>
            </div>
          </div>

          {/* GRÁFICO RECHARTS SCATTER */}
          <div className="h-[400px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 20, right: 20, bottom: 30, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis 
                  type="number" 
                  dataKey="x" 
                  name={infoX.label} 
                  unit={infoX.unit}
                  stroke="#9ca3af" 
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                />
                <YAxis 
                  type="number" 
                  dataKey="y" 
                  name={infoY.label} 
                  unit={infoY.unit}
                  stroke="#9ca3af" 
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                />
                <ZAxis type="number" dataKey="z" range={[40, 260]} />
                
                {/* LÍNEAS DE REFERENCIA PARA LOS 4 CUADRANTES */}
                <ReferenceLine x={estadisticasPar.meanX} stroke="#ec4899" strokeDasharray="4 4" />
                <ReferenceLine y={estadisticasPar.meanY} stroke="#06b6d4" strokeDasharray="4 4" />

                <Tooltip 
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ payload }) => {
                    if (!payload || payload.length === 0) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-[#0B0F19]/95 backdrop-blur-md p-3 rounded-xl border border-pink-500/40 shadow-2xl text-xs space-y-1">
                        <div className="font-bold text-white text-sm border-b border-white/10 pb-1 mb-1">
                          {d.label}
                        </div>
                        <div className="flex justify-between gap-4 text-gray-300">
                          <span className="text-pink-400 font-bold">{infoX.label}:</span>
                          <span className="font-mono">{d.x}{infoX.unit}</span>
                        </div>
                        <div className="flex justify-between gap-4 text-gray-300">
                          <span className="text-cyan-400 font-bold">{infoY.label}:</span>
                          <span className="font-mono">{d.y}{infoY.unit}</span>
                        </div>
                        {d.gestiones > 0 && (
                          <div className="flex justify-between gap-4 text-gray-400 text-[10px] pt-1 border-t border-white/10">
                            <span>Gestiones:</span>
                            <span className="font-mono text-white">{d.gestiones.toLocaleString()}</span>
                          </div>
                        )}
                      </div>
                    );
                  }}
                />

                <Scatter data={puntosScatter}>
                  {puntosScatter.map((entry, index) => {
                    const color = entry.y >= estadisticasPar.meanY
                      ? (entry.x >= estadisticasPar.meanX ? '#10b981' : '#f59e0b')
                      : (entry.x >= estadisticasPar.meanX ? '#06b6d4' : '#ef4444');
                    return <Cell key={`cell-${index}`} fill={color} opacity={0.85} />;
                  })}
                </Scatter>

                {lineaRegresion.length > 0 && (
                  <Scatter
                    data={lineaRegresion}
                    line={{ stroke: '#ec4899', strokeWidth: 2, strokeDasharray: '4 4' }}
                    shape={() => null}
                    legendType="none"
                    isAnimationActive={false}
                  />
                )}
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <div className="text-[10px] text-gray-500 flex justify-between items-center px-2">
            <span>Línea vertical rosa: Media de X ({estadisticasPar.meanX.toFixed(1)}{infoX.unit})</span>
            <span>Línea horizontal celeste: Media de Y ({estadisticasPar.meanY.toFixed(1)}{infoY.unit})</span>
          </div>
        </div>

        {/* 5. MATRIZ DE CUADRANTES 2x2 DE DESEMPEÑO (1 COLUMNA) */}
        <div className="bg-[#141d2f]/85 backdrop-blur-md backdrop-blur-md p-5 rounded-2xl border border-white/10 shadow-2xl flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <AppleEmoji emoji="🎯" className="w-4 h-4" /> Matriz 2x2 de Desempeño
            </h3>
            <p className="text-[10px] text-gray-400 mb-4">
              Distribución de agentes según las medias de corte ({infoX.label} vs {infoY.label}).
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Q2: Alto Y / Bajo X */}
              <div className="bg-[#141d2f] p-3 rounded-xl border border-amber-500/30">
                <div className="flex justify-between items-center text-[10px] font-bold text-amber-400 mb-1">
                  <span>Q2: Alerta</span>
                  <span>{analisisCuadrantes.q2.pct}%</span>
                </div>
                <div className="text-lg font-black text-white font-mono mb-1">
                  {analisisCuadrantes.q2.puntos.length}
                </div>
                <div className="text-[9px] text-gray-400 truncate">
                  Alto {infoY.label.split(' ')[0]} / Bajo {infoX.label.split(' ')[0]}
                </div>
              </div>

              {/* Q1: Alto Y / Alto X */}
              <div className="bg-[#141d2f] p-3 rounded-xl border border-emerald-500/30">
                <div className="flex justify-between items-center text-[10px] font-bold text-emerald-400 mb-1">
                  <span>Q1: Destacados</span>
                  <span>{analisisCuadrantes.q1.pct}%</span>
                </div>
                <div className="text-lg font-black text-white font-mono mb-1">
                  {analisisCuadrantes.q1.puntos.length}
                </div>
                <div className="text-[9px] text-gray-400 truncate">
                  Alto {infoY.label.split(' ')[0]} / Alto {infoX.label.split(' ')[0]}
                </div>
              </div>

              {/* Q3: Bajo Y / Bajo X */}
              <div className="bg-[#141d2f] p-3 rounded-xl border border-rose-500/30">
                <div className="flex justify-between items-center text-[10px] font-bold text-rose-400 mb-1">
                  <span>Q3: Críticos</span>
                  <span>{analisisCuadrantes.q3.pct}%</span>
                </div>
                <div className="text-lg font-black text-white font-mono mb-1">
                  {analisisCuadrantes.q3.puntos.length}
                </div>
                <div className="text-[9px] text-gray-400 truncate">
                  Bajo {infoY.label.split(' ')[0]} / Bajo {infoX.label.split(' ')[0]}
                </div>
              </div>

              {/* Q4: Bajo Y / Alto X */}
              <div className="bg-[#141d2f] p-3 rounded-xl border border-cyan-500/30">
                <div className="flex justify-between items-center text-[10px] font-bold text-cyan-400 mb-1">
                  <span>Q4: Oportunidad</span>
                  <span>{analisisCuadrantes.q4.pct}%</span>
                </div>
                <div className="text-lg font-black text-white font-mono mb-1">
                  {analisisCuadrantes.q4.puntos.length}
                </div>
                <div className="text-[9px] text-gray-400 truncate">
                  Bajo {infoY.label.split(' ')[0]} / Alto {infoX.label.split(' ')[0]}
                </div>
              </div>
            </div>
          </div>

          {/* EJECUTIVOS MÁS DESTACADOS DE LA MUESTRA */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">
              Representantes en Cuadrantes Extremos:
            </span>
            <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
              {puntosScatter.slice(0, 5).map((p, i) => (
                <div key={i} className="flex justify-between items-center bg-[#0B0F19] p-2 rounded-lg text-[10px]">
                  <span className="font-bold text-gray-300 truncate max-w-[140px]" title={p.label}>
                    {p.label}
                  </span>
                  <div className="font-mono text-right text-gray-400">
                    <span className="text-pink-400">{p.x}</span> / <span className="text-cyan-400">{p.y}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Correlacion;
