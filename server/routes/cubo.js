const express = require('express');
const router = express.Router();

let cuboColsChecked = false;
async function ensureCuboCols(pool) {
    if (cuboColsChecked) return;
    const cols = [
        'ILIQUIDEZ', 'COLABORACION', 'SATURACION', 'EVASION', 'EMPATIA_EJEC',
        'POSTURA_COLAB', 'POSTURA_TENSA', 'POSTURA_EVASIVA', 'POSTURA_NEUTRA',
        'CASOS_TENSION', 'CASOS_CONTENIDOS'
    ];
    for (const c of cols) {
        try {
            await pool.query(`ALTER TABLE resumen_maestro ADD COLUMN "${c}" REAL DEFAULT 0`);
        } catch {
            // La columna ya existe en SQLite/Postgres
        }
    }
    // Índices para acelerar agregaciones OLAP multi-año sobre resumen_maestro
    const idxs = [
        `CREATE INDEX IF NOT EXISTS idx_rm_ymd ON resumen_maestro(ymd)`,
        `CREATE INDEX IF NOT EXISTS idx_rm_emp ON resumen_maestro(empresa)`,
        `CREATE INDEX IF NOT EXISTS idx_rm_eje ON resumen_maestro(nombre_ejecutivo)`,
        `CREATE INDEX IF NOT EXISTS idx_rm_cont ON resumen_maestro(codigo_contacto)`
    ];
    for (const sql of idxs) {
        try {
            await pool.query(sql);
        } catch {
            // Silencioso si el motor no requiere índice o ya existe
        }
    }
    cuboColsChecked = true;
}

const buildWhere = (queryObj) => {
    const { inicio, fin, empresas, ejecutivos, contactos } = queryObj;
    let params = [];
    let conditions = [];

    if (inicio && fin) {
        conditions.push(`ymd BETWEEN $${params.length + 1} AND $${params.length + 2}`);
        params.push(parseInt(inicio.replace(/-/g, '')), parseInt(fin.replace(/-/g, '')));
    }
    if (empresas) {
        conditions.push(`empresa = ANY($${params.length + 1})`);
        params.push(empresas.split(','));
    }
    if (ejecutivos) {
        conditions.push(`nombre_ejecutivo = ANY($${params.length + 1})`);
        params.push(ejecutivos.split(','));
    }
    if (contactos) {
        conditions.push(`codigo_contacto = ANY($${params.length + 1})`);
        params.push(contactos.split(','));
    }

    return {
        whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
        params
    };
};

// Mapeo seguro dimensión frontend -> columna real SQL (anti-inyección SQL)
const DIM_COL_MAP = {
    ejecutivo: 'nombre_ejecutivo',
    empresa: 'empresa',
    fecha_id: 'ymd',
    contacto: 'codigo_contacto',
    mes: 'CAST(ymd / 100 AS INTEGER)'
};

// Columnas ponderadas directamente por total_gestiones
const WEIGHTED_COLS = [
    ['cal_saludo', '"SALUDO"'],
    ['cal_titular', '"TITULAR"'],
    ['cal_familiar', '"FAMILIAR"'],
    ['cal_presentacion', '"PRESENTACION"'],
    ['cal_cordialidad', '"CORDIALIDAD"'],
    ['cal_recado', '"RECADO"'],
    ['cal_empex', '"EMPEX"'],
    ['cal_encargo', '"ENCARGO"'],
    ['cal_grabado', '"GRABADO"'],
    ['cal_informacion', '"INFORMACION"'],
    ['cal_motivo', '"MOTIVO"'],
    ['cal_oferta', '"OFERTA"'],
    ['cal_canales', '"CANALES"'],
    ['cal_copa', '"COPA"'],
    ['cal_dudas', '"DUDAS"'],
    ['cal_cierre', '"CIERRE"'],
    ['cal_nota_final', '"FINAL"'],
    ['risk_insulto', '"INSULTO"'],
    ['risk_reclamo', '"RECLAMO"'],
    ['risk_incumplimiento', '"INCUMPLIMIENTO"'],
    ['risk_equivocado', '"EQUIVOCADO"'],
    ['risk_ya_pago', '"YA PAGO"'],
    ['mot_cesante', '"CESANTE"'],
    ['mot_iliquidez', 'COALESCE("ILIQUIDEZ", 0)'],
    ['mot_sobreendeudado', '"SOBREENDEUDADO"'],
    ['mot_enfermedad', '"ENFERMEDAD"'],
    ['mot_desconoce', '"DESCONOCE"'],
    ['mot_siniestro', '"SINIESTRO"'],
    ['mot_fuera_pais', '"FUERA PAIS"'],
    ['mot_olvido', '"OLVIDO"'],
    ['mot_fallecido', '"FALLECIDO"'],
    ['mot_catastrofe', '"CATASTROFE"'],
    ['mot_no_quiere', '"NO QUIERE"'],
    ['tiene_motivo', 'tiene_motivo'],
    ['emo_tristeza', '"TRISTEZA"'],
    ['emo_miedo', '"MIEDO"'],
    ['emo_enojo', '"ENOJO"'],
    ['emo_alivio', '"ALIVIO"'],
    ['emo_preocupacion', '"PREOCUPACION"'],
    ['emo_colaboracion', 'COALESCE("COLABORACION", 0)'],
    ['emo_saturacion', 'COALESCE("SATURACION", 0)'],
    ['emo_evasion', 'COALESCE("EVASION", 0)'],
    ['emo_empatia', 'COALESCE("EMPATIA_EJEC", 0)'],
    ['postura_colab', 'COALESCE("POSTURA_COLAB", 0)'],
    ['postura_tensa', 'COALESCE("POSTURA_TENSA", 0)'],
    ['postura_evasiva', 'COALESCE("POSTURA_EVASIVA", 0)'],
    ['postura_neutra', 'COALESCE("POSTURA_NEUTRA", 0)'],
    ['nivel_emocion', '"TOTAL_EMOCION"'],
];

const round2 = (v) => (v === null || v === undefined ? null : Math.round(Number(v) * 100) / 100);

const buildAggSelect = () => {
    const wExprs = WEIGHTED_COLS.map(
        ([alias, sqlCol]) => `(SUM(COALESCE(${sqlCol}, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as ${alias}`
    ).join(',\n            ');

    return `
            SUM(total_gestiones) as total_gestiones,
            COUNT(*) as filas_origen,
            SUM(COALESCE(tiene_riesgo, 0)) as tiene_riesgo,
            (SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0)) as tiene_riesgo_pct,
            SUM(COALESCE("CASOS_TENSION", 0)) as casos_tension,
            SUM(COALESCE("CASOS_CONTENIDOS", 0)) as casos_contenidos,
            CASE WHEN SUM(COALESCE("CASOS_TENSION", 0)) > 0
                 THEN (SUM(COALESCE("CASOS_CONTENIDOS", 0)) * 100.0 / SUM(COALESCE("CASOS_TENSION", 0)))
                 ELSE NULL END as tasa_contencion,
            CASE WHEN SUM(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN total_gestiones ELSE 0 END) > 0
                 THEN (SUM(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / SUM(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN total_gestiones ELSE 0 END))
                 ELSE 0 END as ppm,
            ${wExprs}
    `;
};

const formatAggRow = (row) => {
    const out = { ...row };
    out.total_gestiones = Number(row.total_gestiones || 0);
    out.filas_origen = Number(row.filas_origen || 0);
    out.tiene_riesgo = Number(row.tiene_riesgo || 0);
    out.tiene_riesgo_pct = round2(row.tiene_riesgo_pct || 0);
    out.casos_tension = Number(row.casos_tension || 0);
    out.casos_contenidos = Number(row.casos_contenidos || 0);
    out.tasa_contencion = row.tasa_contencion !== null && row.tasa_contencion !== undefined ? round2(row.tasa_contencion) : null;
    out.ppm = round2(row.ppm || 0);
    for (const [alias] of WEIGHTED_COLS) {
        out[alias] = round2(row[alias] || 0);
    }
    return out;
};

// ENDPOINT ULTRA-RÁPIDO OLAP (Agregación SQL ponderada + Pivot 2D opcional)
router.get('/aggregate', async (req, res) => {
    const t0 = Date.now();
    const pool = req.app.get('pool');
    await ensureCuboCols(pool);

    const groupBy = DIM_COL_MAP[req.query.group_by] ? req.query.group_by : 'ejecutivo';
    const subGroup = req.query.sub_group && DIM_COL_MAP[req.query.sub_group] && req.query.sub_group !== groupBy
        ? req.query.sub_group
        : null;

    const { whereClause, params } = buildWhere(req.query);
    const dimSql = DIM_COL_MAP[groupBy];
    const subSql = subGroup ? DIM_COL_MAP[subGroup] : null;

    const aggSelect = buildAggSelect();
    const groupSelect = subSql
        ? `${dimSql} as dim_primary, ${subSql} as dim_secondary`
        : `${dimSql} as dim_primary`;
    const groupClause = subSql ? `GROUP BY ${dimSql}, ${subSql}` : `GROUP BY ${dimSql}`;

    const qRows = `
        SELECT
            ${groupSelect},
            ${aggSelect}
        FROM resumen_maestro
        ${whereClause}
        ${groupClause}
        ORDER BY total_gestiones DESC
    `;

    const qTotals = `
        SELECT
            ${aggSelect}
        FROM resumen_maestro
        ${whereClause}
    `;

    try {
        const [resRows, resTotals] = await Promise.all([
            pool.query(qRows, params),
            pool.query(qTotals, params)
        ]);

        const rows = (resRows.rows || []).map(formatAggRow);
        const globalTotals = resTotals.rows?.[0] ? formatAggRow(resTotals.rows[0]) : null;

        res.json({
            group_by: groupBy,
            sub_group: subGroup,
            query_ms: Date.now() - t0,
            total_groups: rows.length,
            global_totals: globalTotals,
            rows
        });
    } catch (e) {
        console.error('ERROR CUBO AGGREGATE:', e);
        res.status(500).json({ error: e.message });
    }
});

router.get('/data', async (req, res) => {
    const pool = req.app.get('pool');
    await ensureCuboCols(pool);
    const { whereClause, params } = buildWhere(req.query);

    // Mapeo completo de dimensiones Calidad, Riesgo, Motivos, Clima/Posturas v2.5 y Operación
    const query = `
        SELECT 
            ymd as fecha_id, 
            empresa, 
            nombre_ejecutivo as ejecutivo, 
            codigo_contacto as contacto,
            total_gestiones,
            "SALUDO" as cal_saludo,
            "TITULAR" as cal_titular,
            "FAMILIAR" as cal_familiar,
            "PRESENTACION" as cal_presentacion,
            "CORDIALIDAD" as cal_cordialidad,
            "RECADO" as cal_recado,
            "EMPEX" as cal_empex,
            "ENCARGO" as cal_encargo,
            "GRABADO" as cal_grabado,
            "INFORMACION" as cal_informacion,
            "MOTIVO" as cal_motivo,
            "OFERTA" as cal_oferta,
            "CANALES" as cal_canales,
            "COPA" as cal_copa,
            "DUDAS" as cal_dudas,
            "CIERRE" as cal_cierre,
            "FINAL" as cal_nota_final,
            "INSULTO" as risk_insulto,
            "RECLAMO" as risk_reclamo,
            "INCUMPLIMIENTO" as risk_incumplimiento,
            "EQUIVOCADO" as risk_equivocado,
            "YA PAGO" as risk_ya_pago,
            tiene_riesgo,
            (COALESCE(tiene_riesgo, 0) * 100.0 / NULLIF(total_gestiones, 0)) as tiene_riesgo_pct,
            "CESANTE" as mot_cesante,
            COALESCE("ILIQUIDEZ", 0) as mot_iliquidez,
            "SOBREENDEUDADO" as mot_sobreendeudado,
            "ENFERMEDAD" as mot_enfermedad,
            "DESCONOCE" as mot_desconoce,
            "SINIESTRO" as mot_siniestro,
            "FUERA PAIS" as mot_fuera_pais,
            "OLVIDO" as mot_olvido,
            "FALLECIDO" as mot_fallecido,
            "CATASTROFE" as mot_catastrofe,
            "NO QUIERE" as mot_no_quiere,
            tiene_motivo,
            "TRISTEZA" as emo_tristeza,
            "MIEDO" as emo_miedo,
            "ENOJO" as emo_enojo,
            "ALIVIO" as emo_alivio,
            "PREOCUPACION" as emo_preocupacion,
            COALESCE("COLABORACION", 0) as emo_colaboracion,
            COALESCE("SATURACION", 0) as emo_saturacion,
            COALESCE("EVASION", 0) as emo_evasion,
            COALESCE("EMPATIA_EJEC", 0) as emo_empatia,
            COALESCE("POSTURA_COLAB", 0) as postura_colab,
            COALESCE("POSTURA_TENSA", 0) as postura_tensa,
            COALESCE("POSTURA_EVASIVA", 0) as postura_evasiva,
            COALESCE("POSTURA_NEUTRA", 0) as postura_neutra,
            COALESCE("CASOS_TENSION", 0) as casos_tension,
            COALESCE("CASOS_CONTENIDOS", 0) as casos_contenidos,
            CASE WHEN COALESCE("CASOS_TENSION", 0) > 0 THEN (COALESCE("CASOS_CONTENIDOS", 0) * 100.0 / "CASOS_TENSION") ELSE NULL END as tasa_contencion,
            "TOTAL_EMOCION" as nivel_emocion,
            "PPM_PROMEDIO" as ppm
        FROM resumen_maestro
        ${whereClause}
        ORDER BY total_gestiones DESC
    `;

    try {
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (e) {
        console.error("ERROR CUBO DB:", e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;