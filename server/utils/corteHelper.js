const CORTE_COLS = [
    'CORTE_0_RUIDO',
    'CORTE_1_APERTURA',
    'CORTE_2_EMPRESA',
    'CORTE_3_DEUDA',
    'CORTE_4_NEGOC',
    'CORTE_5_CIERRE',
    'NOTA_JUSTA',
];

const CORTE_FASES_DEF = [
    { key: 'CORTE_0_RUIDO', fase: '0_SIN_CONTACTO_RUIDO', label: '0. Ruido / <10s', short: 'Ruido/<10s' },
    { key: 'CORTE_1_APERTURA', fase: '1_CORTE_APERTURA', label: '1. Apertura', short: 'Apertura' },
    { key: 'CORTE_2_EMPRESA', fase: '2_CORTE_EMPRESA_MOTIVO', label: '2. Empresa', short: 'Empresa' },
    { key: 'CORTE_3_DEUDA', fase: '3_CORTE_EN_DEUDA', label: '3. En Deuda', short: 'En Deuda' },
    { key: 'CORTE_4_NEGOC', fase: '4_CORTE_NEGOCIACION', label: '4. Negociación', short: 'Negociación' },
    { key: 'CORTE_5_CIERRE', fase: '5_CIERRE_LIMPIO', label: '5. Cierre Limpio', short: 'Cierre Limpio' },
];

let corteColsChecked = false;
async function ensureCorteCols(pool) {
    if (corteColsChecked) return;
    for (const c of CORTE_COLS) {
        try {
            await pool.query(`ALTER TABLE resumen_maestro ADD COLUMN "${c}" REAL DEFAULT 0`);
        } catch {
            // La columna ya existe en PostgreSQL
        }
    }
    corteColsChecked = true;
}

async function queryEmbudoCorteFromMaster(pool, whereSql = '') {
    await ensureCorteCols(pool);
    const res = await pool.query(`
        SELECT
            COALESCE(SUM(COALESCE("CORTE_0_RUIDO", 0)), 0) as c0,
            COALESCE(SUM(COALESCE("CORTE_1_APERTURA", 0)), 0) as c1,
            COALESCE(SUM(COALESCE("CORTE_2_EMPRESA", 0)), 0) as c2,
            COALESCE(SUM(COALESCE("CORTE_3_DEUDA", 0)), 0) as c3,
            COALESCE(SUM(COALESCE("CORTE_4_NEGOC", 0)), 0) as c4,
            COALESCE(SUM(COALESCE("CORTE_5_CIERRE", 0)), 0) as c5,
            COALESCE(SUM(COALESCE("NOTA_JUSTA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(CASE WHEN COALESCE("NOTA_JUSTA", 0) > 0 THEN total_gestiones ELSE 0 END), 0), 0) as nota_justa_pct
        FROM resumen_maestro
        ${whereSql}
    `);
    const r = res.rows?.[0] || {};
    const counts = [
        Number(r.c0 || 0),
        Number(r.c1 || 0),
        Number(r.c2 || 0),
        Number(r.c3 || 0),
        Number(r.c4 || 0),
        Number(r.c5 || 0),
    ];
    const total = counts.reduce((a, b) => a + b, 0);
    if (total <= 0) {
        return { total: 0, nota_justa_pct: 0, fases: [] };
    }
    const notaJusta = Math.round(Number(r.nota_justa_pct || 0) * 10) / 10;
    const fases = CORTE_FASES_DEF.map((def, idx) => {
        const cnt = Math.round(counts[idx]);
        return {
            fase: def.fase,
            fase_corte: def.fase,
            label: def.label,
            short: def.short,
            total: cnt,
            porcentaje: total > 0 ? Number(((cnt * 100) / total).toFixed(1)) : 0,
            dur_prom: null,
            duracion_prom_seg: null,
            nota_tradicional: null,
            nota_tradicional_pct: null,
            nota_justa: notaJusta,
            nota_justa_pct: notaJusta,
            escaladas_llm: 0,
        };
    });
    return { total, nota_justa_pct: notaJusta, fases };
}

module.exports = {
    CORTE_COLS,
    CORTE_FASES_DEF,
    ensureCorteCols,
    queryEmbudoCorteFromMaster,
};

