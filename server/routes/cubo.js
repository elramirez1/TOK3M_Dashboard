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
    mes: 'CAST(ymd / 100 AS INTEGER)',
    semana: `CASE WHEN ymd >= 19000101 THEN TO_CHAR(TO_DATE(CAST(ymd AS TEXT), 'YYYYMMDD'), 'IYYY-"S"IW') ELSE 'SIN DATO' END`,
    dia_semana: `CASE WHEN ymd >= 19000101 THEN EXTRACT(ISODOW FROM TO_DATE(CAST(ymd AS TEXT), 'YYYYMMDD'))::INTEGER ELSE 0 END`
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

// ENDPOINT ULTRA-RÁPIDO OLAP (Agregación SQL ponderada + Jerarquía 2D/3D opcional)
router.get('/aggregate', async (req, res) => {
    const t0 = Date.now();
    const pool = req.app.get('pool');
    await ensureCuboCols(pool);

    const groupBy = DIM_COL_MAP[req.query.group_by] ? req.query.group_by : 'ejecutivo';
    const subGroup = req.query.sub_group && DIM_COL_MAP[req.query.sub_group] && req.query.sub_group !== groupBy
        ? req.query.sub_group
        : null;
    const colGroup = req.query.col_group && DIM_COL_MAP[req.query.col_group] && req.query.col_group !== groupBy && req.query.col_group !== subGroup
        ? req.query.col_group
        : null;

    const { whereClause, params } = buildWhere(req.query);
    const dimSql = DIM_COL_MAP[groupBy];
    const subSql = subGroup ? DIM_COL_MAP[subGroup] : null;
    const colSql = colGroup ? DIM_COL_MAP[colGroup] : null;

    const aggSelect = buildAggSelect();
    const selectParts = [`${dimSql} as dim_primary`];
    const groupParts = [dimSql];
    if (subSql) {
        selectParts.push(`${subSql} as dim_secondary`);
        groupParts.push(subSql);
    }
    if (colSql) {
        selectParts.push(`${colSql} as dim_col`);
        groupParts.push(colSql);
    }
    const groupSelect = selectParts.join(', ');
    const groupClause = `GROUP BY ${groupParts.join(', ')}`;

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
            col_group: colGroup,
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

// =========================================================================
// INSPECTOR PROFUNDO DE VARIABLE (Cualquier módulo: Calidad, Riesgo, Motivos, Emoción, PPM)
// =========================================================================
const VAR_DETAIL_CATALOG = {
    // Calidad (Protocolo 16 ítems + FINAL)
    SALUDO:       { modulo: 'calidad', label: 'Saludo', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("SALUDO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    PRESENTACION: { modulo: 'calidad', label: 'Presentación', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("PRESENTACION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    EMPEX:        { modulo: 'calidad', label: 'Empresa / Mandante', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("EMPEX", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    ENCARGO:      { modulo: 'calidad', label: 'Empresa Externa', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("ENCARGO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    GRABADO:      { modulo: 'calidad', label: 'Aviso Grabado', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("GRABADO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    TITULAR:      { modulo: 'calidad', label: 'Titular', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("TITULAR", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    FAMILIAR:     { modulo: 'calidad', label: 'Familiar', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI'], expr: (w) => `(SUM(COALESCE("FAMILIAR", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    CORDIALIDAD:  { modulo: 'calidad', label: 'Cordialidad', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("CORDIALIDAD", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    RECADO:       { modulo: 'calidad', label: 'Recado', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI'], expr: (w) => `(SUM(COALESCE("RECADO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    INFORMACION:  { modulo: 'calidad', label: 'Información Deuda', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("INFORMACION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    MOTIVO:       { modulo: 'calidad', label: 'Sondeo Motivo', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("MOTIVO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    OFERTA:       { modulo: 'calidad', label: 'Oferta / Alternativa', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("OFERTA", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    CANALES:      { modulo: 'calidad', label: 'Canales de Pago', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("CANALES", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    COPA:         { modulo: 'calidad', label: 'Compromiso (COPA)', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CP'], expr: (w) => `(SUM(COALESCE("COPA", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    DUDAS:        { modulo: 'calidad', label: 'Manejo de Dudas', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CP'], expr: (w) => `(SUM(COALESCE("DUDAS", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    CIERRE:       { modulo: 'calidad', label: 'Cierre', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("CIERRE", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    FINAL:        { modulo: 'calidad', label: 'Nota Final QA', polarity: 'higher_better', unit: '%', eventMode: 'fail', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("FINAL", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },

    // Riesgo
    INSULTO:        { modulo: 'riesgo', label: 'Hostilidad y Groserías', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("INSULTO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    RECLAMO:        { modulo: 'riesgo', label: 'Amenaza SERNAC / Reclamo', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("RECLAMO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    INCUMPLIMIENTO: { modulo: 'riesgo', label: 'Vulneración Ley Cobranza', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("INCUMPLIMIENTO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    EQUIVOCADO:     { modulo: 'riesgo', label: 'Número Equivocado', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("EQUIVOCADO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    'YA PAGO':      { modulo: 'riesgo', label: 'Cliente Ya Pagó', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE("YA PAGO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    TIENE_RIESGO:   { modulo: 'riesgo', label: 'Tasa Global de Riesgo', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CI', 'CD', 'CP'], expr: (w) => `(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(${w}), 0))` },

    // Motivos de No Pago (excluye CI por diseño)
    CESANTE:        { modulo: 'motivos', label: 'Cesantía / Sin Empleo', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("CESANTE", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    ILIQUIDEZ:      { modulo: 'motivos', label: 'Falta de Liquidez / Sueldo', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("ILIQUIDEZ", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    SOBREENDEUDADO: { modulo: 'motivos', label: 'Sobreendeudamiento', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("SOBREENDEUDADO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    ENFERMEDAD:     { modulo: 'motivos', label: 'Licencia / Enfermedad', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("ENFERMEDAD", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    DESCONOCE:      { modulo: 'motivos', label: 'Desconoce Deuda', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("DESCONOCE", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    SINIESTRO:      { modulo: 'motivos', label: 'Siniestro / Robo', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("SINIESTRO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    'FUERA PAIS':   { modulo: 'motivos', label: 'Fuera del País', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("FUERA PAIS", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    OLVIDO:         { modulo: 'motivos', label: 'Olvido / No Llegó Boleta', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("OLVIDO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    FALLECIDO:      { modulo: 'motivos', label: 'Titular Fallecido', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("FALLECIDO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    CATASTROFE:     { modulo: 'motivos', label: 'Catástrofe / Emergencia', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("CATASTROFE", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    'NO QUIERE':    { modulo: 'motivos', label: 'Renuencia / No Quiere Pagar', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("NO QUIERE", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    TIENE_MOTIVO:   { modulo: 'motivos', label: 'Tasa Global con Motivo', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE(tiene_motivo, 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },

    // Emocional & Conductual (excluye CI por diseño)
    ALIVIO:          { modulo: 'emocion', label: 'Alivio / Conformidad', polarity: 'higher_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("ALIVIO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    COLABORACION:    { modulo: 'emocion', label: 'Colaboración / Apertura', polarity: 'higher_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("COLABORACION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    EMPATIA_EJEC:    { modulo: 'emocion', label: 'Contención del Ejecutivo', polarity: 'higher_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("EMPATIA_EJEC", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    PREOCUPACION:    { modulo: 'emocion', label: 'Preocupación / Agobio', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("PREOCUPACION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    TRISTEZA:        { modulo: 'emocion', label: 'Tristeza / Aflicción', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("TRISTEZA", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    ENOJO:           { modulo: 'emocion', label: 'Enojo / Irritación', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("ENOJO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    MIEDO:           { modulo: 'emocion', label: 'Temor / Incertidumbre', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("MIEDO", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    SATURACION:      { modulo: 'emocion', label: 'Saturación / Fatiga', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("SATURACION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    EVASION:         { modulo: 'emocion', label: 'Evasión / Cierre', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("EVASION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    POSTURA_COLAB:   { modulo: 'emocion', label: 'Postura Colaboradora', polarity: 'higher_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("POSTURA_COLAB", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    POSTURA_TENSA:   { modulo: 'emocion', label: 'Postura Tensa', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("POSTURA_TENSA", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    POSTURA_EVASIVA: { modulo: 'emocion', label: 'Postura Evasiva', polarity: 'lower_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("POSTURA_EVASIVA", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },
    TASA_CONTENCION: { modulo: 'emocion', label: 'Tasa de Contención', polarity: 'higher_better', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: () => `(SUM(COALESCE("CASOS_CONTENIDOS", 0)) * 100.0 / NULLIF(SUM(COALESCE("CASOS_TENSION", 0)), 0))`, weightExpr: 'COALESCE("CASOS_TENSION", 0)' },
    TOTAL_EMOCION:   { modulo: 'emocion', label: 'Señal Emocional Global', polarity: 'neutral', unit: '%', eventMode: 'hit', contacts: ['CD', 'CP'], expr: (w) => `(SUM(COALESCE("TOTAL_EMOCION", 0) * ${w}) * 1.0 / NULLIF(SUM(${w}), 0))` },

    // PPM
    PPM_PROMEDIO:    { modulo: 'ppm', label: 'Ritmo de Habla (PPM)', polarity: 'neutral', unit: 'ppm', eventMode: 'none', contacts: ['CI', 'CD', 'CP'], expr: () => `(SUM(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN total_gestiones ELSE 0 END), 0))`, weightExpr: '(CASE WHEN COALESCE("PPM_PROMEDIO", 0) > 0 THEN total_gestiones ELSE 0 END)' },
};

router.get('/variable-detalle', async (req, res) => {
    const t0 = Date.now();
    const pool = req.app.get('pool');
    await ensureCuboCols(pool);

    const varKey = String(req.query.variable || '').trim().toUpperCase();
    const spec = VAR_DETAIL_CATALOG[varKey];
    if (!spec) {
        return res.status(400).json({ error: `Variable no soportada: ${varKey}` });
    }

    try {
        const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
        const conditions = [];
        const params = [];

        if (inicio && fin) {
            conditions.push(`ymd BETWEEN $${params.length + 1} AND $${params.length + 2}`);
            params.push(parseInt(String(inicio).replace(/-/g, ''), 10), parseInt(String(fin).replace(/-/g, ''), 10));
        }
        if (empresas && empresas !== 'null' && empresas !== '') {
            conditions.push(`empresa = ANY($${params.length + 1})`);
            params.push(String(empresas).split(',').map((s) => s.trim()).filter(Boolean));
        }
        if (ejecutivos && ejecutivos !== 'null' && ejecutivos !== '') {
            conditions.push(`nombre_ejecutivo = ANY($${params.length + 1})`);
            params.push(String(ejecutivos).split(',').map((s) => s.trim()).filter(Boolean));
        }

        // Respetar contactos aplicables de la variable
        const reqContacts = contactos && contactos !== 'null' && contactos !== ''
            ? String(contactos).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
            : spec.contacts;
        const effectiveContacts = reqContacts.filter((c) => spec.contacts.includes(c));
        if (effectiveContacts.length === 0) {
            return res.json({
                variable: varKey,
                label: spec.label,
                modulo: spec.modulo,
                polarity: spec.polarity,
                unit: spec.unit,
                eventMode: spec.eventMode,
                resumen: { promedio_actual: 0, total_gestiones: 0, casos_evento: 0, tendencia: { veredicto: 'estable', delta_mitades: 0, primera_mitad: 0, segunda_mitad: 0 } },
                serie_diaria: [],
                serie_mensual: [],
                ejecutivos: [],
                ejecutivo_series: { diaria: {}, mensual: {} },
                empresas: [],
                contactos: [],
                durationMs: Date.now() - t0
            });
        }
        conditions.push(`codigo_contacto = ANY($${params.length + 1})`);
        params.push(effectiveContacts);

        // En Calidad, respetar exclusiones por cartera definidas en qa_reglas_cartera
        if (spec.modulo === 'calidad') {
            try {
                const rr = await pool.query('SELECT empresa, variables_excluidas FROM qa_reglas_cartera');
                const excludedEmps = [];
                for (const row of rr.rows || []) {
                    if (!row.empresa) continue;
                    try {
                        const parsed = typeof row.variables_excluidas === 'string'
                            ? JSON.parse(row.variables_excluidas)
                            : row.variables_excluidas;
                        if (Array.isArray(parsed) && parsed.includes(varKey)) {
                            excludedEmps.push(row.empresa);
                        }
                    } catch {}
                }
                if (excludedEmps.length > 0) {
                    const escExcluded = excludedEmps.map((e) => `'${String(e).replace(/'/g, "''")}'`).join(',');
                    conditions.push(`COALESCE(empresa, '') NOT IN (${escExcluded})`);
                }
            } catch {}
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const wCol = spec.weightExpr || 'total_gestiones';
        const valExpr = spec.expr('total_gestiones');

        const [qGlobal, qDiaria, qMensual, qEjec, qEmp, qCont, qExecDiaria, qExecMensual] = await Promise.all([
            pool.query(`SELECT SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause}`, params),
            pool.query(`SELECT ymd as fecha_id, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY ymd ORDER BY ymd ASC`, params),
            pool.query(`SELECT CAST(ymd / 100 AS INTEGER) as mes_id, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY CAST(ymd / 100 AS INTEGER) ORDER BY 1 ASC`, params),
            pool.query(`SELECT COALESCE(nombre_ejecutivo, 'SIN NOMBRE') as entidad, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY nombre_ejecutivo HAVING SUM(${wCol}) > 0 ORDER BY 2 DESC`, params),
            pool.query(`SELECT COALESCE(empresa, 'SIN EMPRESA') as entidad, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY empresa HAVING SUM(${wCol}) > 0 ORDER BY 2 DESC`, params),
            pool.query(`SELECT COALESCE(codigo_contacto, 'N/A') as entidad, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY codigo_contacto HAVING SUM(${wCol}) > 0 ORDER BY 2 DESC`, params),
            pool.query(`SELECT COALESCE(nombre_ejecutivo, 'SIN NOMBRE') as entidad, ymd as fecha_id, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY nombre_ejecutivo, ymd HAVING SUM(${wCol}) > 0 ORDER BY 1 ASC, 2 ASC`, params),
            pool.query(`SELECT COALESCE(nombre_ejecutivo, 'SIN NOMBRE') as entidad, CAST(ymd / 100 AS INTEGER) as mes_id, SUM(${wCol}) as total_gestiones, ${valExpr} as valor FROM resumen_maestro ${whereClause} GROUP BY nombre_ejecutivo, CAST(ymd / 100 AS INTEGER) HAVING SUM(${wCol}) > 0 ORDER BY 1 ASC, 2 ASC`, params),
        ]);

        const gRow = qGlobal.rows[0] || {};
        const promedioActual = round2(gRow.valor || 0);
        const totalGestiones = Number(gRow.total_gestiones || 0);

        const calcEventos = (val, gest) => {
            if (spec.eventMode === 'none') return 0;
            const rate = spec.eventMode === 'fail' ? Math.max(0, 100 - Number(val || 0)) : Math.max(0, Number(val || 0));
            return Math.round((rate * Number(gest || 0)) / 100);
        };

        const serieDiaria = (qDiaria.rows || [])
            .filter((r) => r.fecha_id && Number(r.total_gestiones || 0) > 0)
            .map((r) => {
                const s = String(r.fecha_id);
                return {
                    fecha_id: Number(r.fecha_id),
                    fecha: s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s,
                    total_gestiones: Number(r.total_gestiones || 0),
                    valor: round2(r.valor || 0),
                    casos_evento: calcEventos(r.valor, r.total_gestiones)
                };
            });

        const serieMensual = (qMensual.rows || [])
            .filter((r) => r.mes_id && Number(r.total_gestiones || 0) > 0)
            .map((r) => {
                const s = String(r.mes_id);
                return {
                    mes_id: Number(r.mes_id),
                    fecha: s.length === 6 ? `${s.slice(0, 4)}-${s.slice(4, 6)}` : s,
                    total_gestiones: Number(r.total_gestiones || 0),
                    valor: round2(r.valor || 0),
                    casos_evento: calcEventos(r.valor, r.total_gestiones)
                };
            });

        // Tendencia ponderada: primera mitad vs segunda mitad de días
        let primeraMitad = promedioActual;
        let segundaMitad = promedioActual;
        let mejorDia = null;
        let peorDia = null;
        if (serieDiaria.length >= 2) {
            const mid = Math.floor(serieDiaria.length / 2);
            const h1 = serieDiaria.slice(0, mid);
            const h2 = serieDiaria.slice(mid);
            const wAvg = (arr) => {
                const wSum = arr.reduce((a, b) => a + b.total_gestiones, 0);
                if (!wSum) return 0;
                return round2(arr.reduce((a, b) => a + b.valor * b.total_gestiones, 0) / wSum);
            };
            primeraMitad = wAvg(h1);
            segundaMitad = wAvg(h2);
        }
        if (serieDiaria.length > 0) {
            const sortedDays = [...serieDiaria].sort((a, b) => b.valor - a.valor);
            const maxDay = sortedDays[0];
            const minDay = sortedDays[sortedDays.length - 1];
            if (spec.polarity === 'lower_better') {
                mejorDia = minDay;
                peorDia = maxDay;
            } else {
                mejorDia = maxDay;
                peorDia = minDay;
            }
        }

        const deltaMitades = round2(segundaMitad - primeraMitad);
        let veredicto = 'estable';
        const umb = spec.unit === 'ppm' ? 2.5 : 0.35;
        if (Math.abs(deltaMitades) >= umb) {
            if (spec.polarity === 'higher_better') veredicto = deltaMitades > 0 ? 'mejorando' : 'empeorando';
            else if (spec.polarity === 'lower_better') veredicto = deltaMitades < 0 ? 'mejorando' : 'empeorando';
            else veredicto = deltaMitades > 0 ? 'subiendo' : 'bajando';
        }

        const enrichGroup = (rows) => {
            const list = (rows || []).map((r) => {
                const gest = Number(r.total_gestiones || 0);
                const val = round2(r.valor || 0);
                return {
                    entidad: r.entidad,
                    total_gestiones: gest,
                    valor: val,
                    delta_vs_promedio: round2(val - promedioActual),
                    casos_evento: calcEventos(val, gest)
                };
            });
            const sumEventos = list.reduce((acc, x) => acc + x.casos_evento, 0);
            const sumGest = list.reduce((acc, x) => acc + x.total_gestiones, 0);
            return list.map((x) => ({
                ...x,
                aporte_pct: sumEventos > 0 ? round2((x.casos_evento * 100) / sumEventos) : 0,
                peso_pct: sumGest > 0 ? round2((x.total_gestiones * 100) / sumGest) : 0,
            }));
        };

        const ejecutivosList = enrichGroup(qEjec.rows);
        const empresasList = enrichGroup(qEmp.rows);
        const contactosList = enrichGroup(qCont.rows);
        const totalEventos = empresasList.reduce((acc, x) => acc + x.casos_evento, 0);

        const execDiariaMap = {};
        for (const r of qExecDiaria.rows || []) {
            if (!r.fecha_id || Number(r.total_gestiones || 0) <= 0) continue;
            const ent = r.entidad || 'SIN NOMBRE';
            const s = String(r.fecha_id);
            const val = round2(r.valor || 0);
            const gest = Number(r.total_gestiones || 0);
            if (!execDiariaMap[ent]) execDiariaMap[ent] = [];
            execDiariaMap[ent].push({
                fecha_id: Number(r.fecha_id),
                fecha: s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s,
                total_gestiones: gest,
                valor: val,
                casos_evento: calcEventos(val, gest)
            });
        }

        const execMensualMap = {};
        for (const r of qExecMensual.rows || []) {
            if (!r.mes_id || Number(r.total_gestiones || 0) <= 0) continue;
            const ent = r.entidad || 'SIN NOMBRE';
            const s = String(r.mes_id);
            const val = round2(r.valor || 0);
            const gest = Number(r.total_gestiones || 0);
            if (!execMensualMap[ent]) execMensualMap[ent] = [];
            execMensualMap[ent].push({
                mes_id: Number(r.mes_id),
                fecha: s.length === 6 ? `${s.slice(0, 4)}-${s.slice(4, 6)}` : s,
                total_gestiones: gest,
                valor: val,
                casos_evento: calcEventos(val, gest)
            });
        }

        res.json({
            variable: varKey,
            label: spec.label,
            modulo: spec.modulo,
            polarity: spec.polarity,
            unit: spec.unit,
            eventMode: spec.eventMode,
            effectiveContacts,
            resumen: {
                promedio_actual: promedioActual,
                total_gestiones: totalGestiones,
                casos_evento: totalEventos,
                tendencia: {
                    veredicto,
                    delta_mitades: deltaMitades,
                    primera_mitad: primeraMitad,
                    segunda_mitad: segundaMitad,
                    dias_analizados: serieDiaria.length,
                    mejor_dia: mejorDia,
                    peor_dia: peorDia
                }
            },
            serie_diaria: serieDiaria,
            serie_mensual: serieMensual,
            ejecutivos: ejecutivosList,
            ejecutivo_series: { diaria: execDiariaMap, mensual: execMensualMap },
            empresas: empresasList,
            contactos: contactosList,
            durationMs: Date.now() - t0
        });
    } catch (e) {
        console.error('ERROR VARIABLE DETALLE:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;