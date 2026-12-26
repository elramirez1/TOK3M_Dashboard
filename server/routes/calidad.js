const express = require('express');
const fs = require('fs');
const { queryEmbudoCorteFromMaster } = require('../utils/corteHelper');
const router = express.Router();
const { fetchEvidenciaCasos } = require('../utils/evidenciaHelper');

const getFilters = (req) => {
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    let f = [];
    // Ajuste: ymd es bigint, quitamos comillas simples para optimizar la consulta
    if (inicio && fin) f.push(`ymd BETWEEN ${inicio.replace(/-/g, '')} AND ${fin.replace(/-/g, '')}`);
    const proc = (col, val) => {
        if (!val || val === 'null' || val === '') return;
        f.push(`${col} = ANY(string_to_array('${val}', ','))`);
    };
    proc('empresa', empresas);
    proc('nombre_ejecutivo', ejecutivos);
    proc('codigo_contacto', contactos);
    return f.length > 0 ? ' WHERE ' + f.join(' AND ') : '';
};

// Orden lógico secuencial por las 4 Fases del protocolo QA
const CAL_COLS = [
    "SALUDO", "PRESENTACION", "EMPEX", "ENCARGO", "GRABADO",
    "TITULAR", "FAMILIAR", "CORDIALIDAD", "RECADO",
    "INFORMACION", "MOTIVO", "OFERTA", "CANALES",
    "COPA", "DUDAS", "CIERRE"
];
const CAL_COL_SET = new Set(CAL_COLS);

// Reglas exactas del pipeline (runner.py): qué variables aplica medir por tipo de contacto
const CONTACT_RULES = {
    SALUDO: ['CI', 'CD', 'CP'],
    TITULAR: ['CI', 'CD', 'CP'],
    PRESENTACION: ['CI', 'CD', 'CP'],
    CORDIALIDAD: ['CI', 'CD', 'CP'],
    EMPEX: ['CI', 'CD', 'CP'],
    ENCARGO: ['CI', 'CD', 'CP'],
    CIERRE: ['CI', 'CD', 'CP'],
    FAMILIAR: ['CI'],
    RECADO: ['CI'],
    GRABADO: ['CD', 'CP'],
    INFORMACION: ['CD', 'CP'],
    MOTIVO: ['CD', 'CP'],
    OFERTA: ['CD', 'CP'],
    CANALES: ['CD', 'CP'],
    COPA: ['CP'],
    DUDAS: ['CP']
};

const escSql = (val) => String(val || '').replace(/'/g, "''");

let rulesTableInitialized = false;
async function ensureRulesTable(pool) {
    if (rulesTableInitialized) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS qa_reglas_cartera (
            empresa TEXT PRIMARY KEY,
            variables_excluidas TEXT NOT NULL,
            updated_at TEXT
        )
    `);
    rulesTableInitialized = true;
}

async function loadRulesMap(pool) {
    await ensureRulesTable(pool);
    const r = await pool.query('SELECT empresa, variables_excluidas FROM qa_reglas_cartera ORDER BY empresa');
    const rulesObj = {};
    const rulesMap = new Map();
    for (const row of r.rows || []) {
        if (!row.empresa) continue;
        let parsed = [];
        try {
            const raw = typeof row.variables_excluidas === 'string'
                ? JSON.parse(row.variables_excluidas)
                : row.variables_excluidas;
            if (Array.isArray(raw)) {
                parsed = [...new Set(raw.filter(v => CAL_COL_SET.has(v)))];
            }
        } catch {
            parsed = [];
        }
        if (parsed.length > 0) {
            rulesObj[row.empresa] = parsed;
            rulesMap.set(row.empresa, new Set(parsed));
        }
    }
    return { rulesObj, rulesMap };
}

function parseAdHocExclusions(req) {
    const raw = req.query.excluir;
    if (!raw || raw === 'null' || raw === '') return new Set();
    return new Set(
        String(raw)
            .split(',')
            .map(s => s.trim().toUpperCase())
            .filter(v => CAL_COL_SET.has(v))
    );
}

function parseEmpresasParam(req) {
    const raw = req.query.empresas;
    if (!raw || raw === 'null' || raw === '') return [];
    return String(raw).split(',').map(s => s.trim()).filter(Boolean);
}

function buildSqlExpressions(adHocSet, rulesMap, selectedEmpresas = []) {
    const condByCol = {};
    for (const col of CAL_COLS) {
        if (adHocSet.has(col)) {
            condByCol[col] = null;
            continue;
        }
        const allowed = (CONTACT_RULES[col] || ['CI', 'CD', 'CP']).map(c => `'${c}'`).join(',');
        const excludedEmps = [...rulesMap.entries()]
            .filter(([, vars]) => vars.has(col))
            .map(([emp]) => `'${escSql(emp)}'`);
        condByCol[col] = excludedEmps.length > 0
            ? `codigo_contacto IN (${allowed}) AND COALESCE(empresa, '') NOT IN (${excludedEmps.join(',')})`
            : `codigo_contacto IN (${allowed})`;
    }

    const varSelects = CAL_COLS.map((col) => {
        const cond = condByCol[col];
        if (!cond) return `NULL as "${col}"`;
        return `(SUM(CASE WHEN ${cond} THEN COALESCE("${col}", 0) * total_gestiones ELSE NULL END) * 1.0 / NULLIF(SUM(CASE WHEN ${cond} THEN total_gestiones ELSE 0 END), 0)) as "${col}"`;
    }).join(',');

    const relevantRulesExist = selectedEmpresas.length > 0
        ? selectedEmpresas.some(emp => rulesMap.has(emp))
        : rulesMap.size > 0;

    const hasExclusions = adHocSet.size > 0 || relevantRulesExist;

    let finalSelect;
    if (!hasExclusions) {
        finalSelect = `(SUM(CASE WHEN "FINAL" IS NOT NULL THEN "FINAL" * total_gestiones ELSE NULL END) * 1.0 / NULLIF(SUM(CASE WHEN "FINAL" IS NOT NULL THEN total_gestiones ELSE 0 END), 0)) as "FINAL"`;
    } else {
        const activeCols = CAL_COLS.filter(c => condByCol[c] !== null);
        if (activeCols.length === 0) {
            finalSelect = `0 as "FINAL"`;
        } else {
            const activeSumExpr = activeCols
                .map(c => `(CASE WHEN ${condByCol[c]} THEN COALESCE("${c}", 0) ELSE 0 END)`)
                .join(' + ');
            const activeCntExpr = activeCols
                .map(c => `(CASE WHEN ${condByCol[c]} THEN 1 ELSE 0 END)`)
                .join(' + ');

            if (adHocSet.size === 0 && rulesMap.size > 0) {
                const ruledEmpsSql = [...rulesMap.keys()].map(e => `'${escSql(e)}'`).join(',');
                const rowScoreExpr = `CASE WHEN COALESCE(empresa, '') IN (${ruledEmpsSql}) THEN (CASE WHEN (${activeCntExpr}) > 0 THEN ((${activeSumExpr}) * 1.0 / (${activeCntExpr})) ELSE NULL END) ELSE "FINAL" END`;
                finalSelect = `(SUM(CASE WHEN (${rowScoreExpr}) IS NOT NULL THEN (${rowScoreExpr}) * total_gestiones ELSE NULL END) * 1.0 / NULLIF(SUM(CASE WHEN (${rowScoreExpr}) IS NOT NULL THEN total_gestiones ELSE 0 END), 0)) as "FINAL"`;
            } else {
                finalSelect = `(SUM(CASE WHEN (${activeCntExpr}) > 0 THEN ((${activeSumExpr}) * 1.0 / (${activeCntExpr})) * total_gestiones ELSE NULL END) * 1.0 / NULLIF(SUM(CASE WHEN (${activeCntExpr}) > 0 THEN total_gestiones ELSE 0 END), 0)) as "FINAL"`;
            }
        }
    }

    return { varSelects, finalSelect, hasExclusions };
}

const roundOrNull = (val) => {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
    return Math.round(parseFloat(val) * 10) / 10;
};

const roundCalRow = (row) => {
    const out = { ...row };
    out.FINAL = roundOrNull(out.FINAL) ?? 0;
    if (out.total_gestiones !== undefined) out.total_gestiones = Number(out.total_gestiones || 0);
    CAL_COLS.forEach(c => { out[c] = roundOrNull(out[c]); });
    return out;
};

// Obtener reglas de exclusión por cartera + listado de carteras disponibles
router.get('/reglas', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const { rulesObj } = await loadRulesMap(pool);
        const empRes = await pool.query(
            `SELECT DISTINCT empresa FROM resumen_maestro WHERE empresa IS NOT NULL AND empresa <> '' ORDER BY empresa`
        );
        const empresasSet = new Set((empRes.rows || []).map(r => r.empresa));
        Object.keys(rulesObj).forEach(e => empresasSet.add(e));
        res.json({
            rules: rulesObj,
            empresas: [...empresasSet].sort(),
            cols: CAL_COLS
        });
    } catch (e) {
        console.error('Error al obtener reglas de calidad:', e);
        res.status(500).json({ error: e.message });
    }
});

// Guardar / actualizar reglas de exclusión por cartera
router.put('/reglas', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureRulesTable(pool);
        const nowIso = new Date().toISOString();

        const updates = [];
        if (req.body && typeof req.body.rules === 'object' && req.body.rules !== null) {
            for (const [empresa, vars] of Object.entries(req.body.rules)) {
                if (empresa && Array.isArray(vars)) {
                    updates.push([empresa, [...new Set(vars.filter(v => CAL_COL_SET.has(v)))]]);
                }
            }
        } else if (req.body && req.body.empresa) {
            const clean = Array.isArray(req.body.excluded)
                ? [...new Set(req.body.excluded.filter(v => CAL_COL_SET.has(v)))]
                : [];
            updates.push([String(req.body.empresa), clean]);
        } else {
            return res.status(400).json({ error: 'Formato inválido: envía { rules } o { empresa, excluded }' });
        }

        for (const [empresa, cleanVars] of updates) {
            await pool.query('DELETE FROM qa_reglas_cartera WHERE empresa = $1', [empresa]);
            if (cleanVars.length > 0) {
                await pool.query(
                    'INSERT INTO qa_reglas_cartera (empresa, variables_excluidas, updated_at) VALUES ($1, $2, $3)',
                    [empresa, JSON.stringify(cleanVars), nowIso]
                );
            }
        }

        const { rulesObj } = await loadRulesMap(pool);
        res.json({ ok: true, rules: rulesObj });
    } catch (e) {
        console.error('Error al guardar reglas de calidad:', e);
        res.status(500).json({ error: e.message });
    }
});

router.get('/cumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const adHocSet = parseAdHocExclusions(req);
        const selectedEmpresas = parseEmpresasParam(req);
        const { rulesObj, rulesMap } = await loadRulesMap(pool);
        const { varSelects, finalSelect } = buildSqlExpressions(adHocSet, rulesMap, selectedEmpresas);

        const q = `SELECT ${varSelects}, ${finalSelect} FROM resumen_maestro ${w}`;
        const r = await pool.query(q);
        const data = r.rows[0] || {};
        const resu = CAL_COLS.map(k => ({
            item: k,
            promedio: adHocSet.has(k) ? null : roundOrNull(data[k]),
            appliesTo: CONTACT_RULES[k] || ['CI', 'CD', 'CP'],
            excludedByRule: adHocSet.has(k) || (selectedEmpresas.length > 0 && selectedEmpresas.every(emp => rulesMap.get(emp)?.has(k))),
            excludedCarteras: Object.keys(rulesObj).filter(emp => (rulesObj[emp] || []).includes(k))
        }));
        resu.push({ item: "FINAL", promedio: roundOrNull(data.FINAL) ?? 0 });
        res.json(resu);
    } catch (e) { 
        console.error("Error en calidad cumplimiento:", e);
        res.status(500).send(e.message); 
    }
});

router.get('/evolucion', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const adHocSet = parseAdHocExclusions(req);
        const selectedEmpresas = parseEmpresasParam(req);
        const { rulesMap } = await loadRulesMap(pool);
        const { varSelects, finalSelect } = buildSqlExpressions(adHocSet, rulesMap, selectedEmpresas);

        const q = `SELECT ymd as fecha, SUM(total_gestiones) as total_gestiones, ${varSelects}, ${finalSelect} 
                  FROM resumen_maestro ${w} 
                  GROUP BY ymd ORDER BY ymd`;
        
        const r = await pool.query(q);
        res.json((r.rows || []).map(roundCalRow));
    } catch (e) { 
        res.status(500).send(e.message); 
    }
});

// Ranking de Ejecutivos con Métricas Detalladas por Dimensión
router.get('/ranking', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const adHocSet = parseAdHocExclusions(req);
        const selectedEmpresas = parseEmpresasParam(req);
        const { rulesMap } = await loadRulesMap(pool);
        const { varSelects, finalSelect } = buildSqlExpressions(adHocSet, rulesMap, selectedEmpresas);

        const q = `
            SELECT 
                nombre_ejecutivo,
                SUM(total_gestiones) as total_gestiones,
                ${finalSelect},
                ${varSelects}
            FROM resumen_maestro 
            ${w}
            GROUP BY nombre_ejecutivo
            HAVING SUM(total_gestiones) >= 1
        `;
        const r = await pool.query(q);
        const out = (r.rows || [])
            .map(roundCalRow)
            .sort((a, b) => Number(b.FINAL || 0) - Number(a.FINAL || 0));
        res.json(out);
    } catch (e) {
        console.error("Error en calidad ranking:", e);
        res.status(500).send(e.message);
    }
});

// Cumplimiento por Empresa / Cartera
router.get('/carteras', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const adHocSet = parseAdHocExclusions(req);
        const selectedEmpresas = parseEmpresasParam(req);
        const { rulesMap } = await loadRulesMap(pool);
        const { varSelects, finalSelect } = buildSqlExpressions(adHocSet, rulesMap, selectedEmpresas);

        const q = `
            SELECT 
                empresa,
                SUM(total_gestiones) as total_gestiones,
                ${finalSelect},
                ${varSelects}
            FROM resumen_maestro 
            ${w}
            GROUP BY empresa
        `;
        const r = await pool.query(q);
        const out = (r.rows || [])
            .map(row => {
                const rounded = roundCalRow(row);
                rounded.excludedVars = [...(rulesMap.get(row.empresa) || [])];
                return rounded;
            })
            .sort((a, b) => Number(b.FINAL || 0) - Number(a.FINAL || 0));
        res.json(out);
    } catch (e) {
        console.error("Error en calidad carteras:", e);
        res.status(500).send(e.message);
    }
});

function buildTransProcFilter(query, extraWhere = []) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query || {};
    const whereParts = [...extraWhere];
    const params = [];
    if (inicio && fin) {
        whereParts.push('YMD BETWEEN ? AND ?');
        params.push(parseInt(inicio.replace(/-/g, ''), 10), parseInt(fin.replace(/-/g, ''), 10));
    }
    if (empresas) {
        const arr = String(empresas).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`EMPRESA IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (ejecutivos) {
        const arr = String(ejecutivos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`[NOMBRE EJECUTIVO] IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (contactos) {
        const arr = String(contactos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`[CODIGO CONTACTO] IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    return {
        whereSql: whereParts.length ? 'WHERE ' + whereParts.join(' AND ') : '',
        params
    };
}

// Resumen operativo no redundante (volumen, mix contacto, cobertura y duración de audio)
router.get('/resumen-kpi', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const masterPromise = pool.query(`
            SELECT
                SUM(total_gestiones) as total_casos,
                COUNT(DISTINCT ymd) as dias_count,
                COUNT(DISTINCT nombre_ejecutivo) as ejecutivos_count,
                COUNT(DISTINCT empresa) as carteras_count,
                SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END) as casos_cp,
                SUM(CASE WHEN codigo_contacto = 'CD' THEN total_gestiones ELSE 0 END) as casos_cd,
                SUM(CASE WHEN codigo_contacto = 'CI' THEN total_gestiones ELSE 0 END) as casos_ci,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as ppm_promedio
            FROM resumen_maestro
            ${w}
        `);

        const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
        const audioPromise = new Promise((resolve) => {
            if (!fs.existsSync(DB_PATH)) return resolve(null);
            const sqlite3 = require('sqlite3').verbose();
            const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (openErr) => {
                if (openErr) return resolve(null);
                const { whereSql, params } = buildTransProcFilter(req.query);
                db.get(`
                    SELECT
                        COUNT(*) as con_audio_total,
                        SUM(COALESCE(DUR, 0)) as duracion_total_seg,
                        ROUND(AVG(CASE WHEN DUR > 0 THEN DUR ELSE NULL END), 1) as duracion_promedio_seg,
                        ROUND(AVG(CASE WHEN [CONTEO PALABRAS] > 0 THEN [CONTEO PALABRAS] ELSE NULL END), 0) as palabras_promedio,
                        SUM(COALESCE(ES_CORTE_ABRUPTO, 0)) as cortes_abruptos,
                        ROUND(AVG(EVALUACION_HASTA_CORTE) * 100.0, 1) as nota_justa_pct
                    FROM TRANSCRIPCION_PROCESADA
                    ${whereSql}
                `, params, (err, row) => {
                    db.close();
                    if (err || !row) return resolve(null);
                    resolve(row);
                });
            });
        });

        const [masterRes, audioRow] = await Promise.all([masterPromise, audioPromise]);
        const m = masterRes.rows?.[0] || {};
        res.json({
            total_casos: Number(m.total_casos || 0),
            dias_count: Number(m.dias_count || 0),
            ejecutivos_count: Number(m.ejecutivos_count || 0),
            carteras_count: Number(m.carteras_count || 0),
            casos_cp: Number(m.casos_cp || 0),
            casos_cd: Number(m.casos_cd || 0),
            casos_ci: Number(m.casos_ci || 0),
            ppm_promedio: m.ppm_promedio ? Math.round(Number(m.ppm_promedio)) : 0,
            con_audio_total: audioRow ? Number(audioRow.con_audio_total || 0) : null,
            duracion_total_seg: audioRow ? Number(audioRow.duracion_total_seg || 0) : null,
            duracion_promedio_seg: audioRow && audioRow.duracion_promedio_seg !== null ? Number(audioRow.duracion_promedio_seg) : null,
            palabras_promedio: audioRow && audioRow.palabras_promedio !== null ? Math.round(Number(audioRow.palabras_promedio)) : null,
            cortes_abruptos: audioRow ? Number(audioRow.cortes_abruptos || 0) : null,
            nota_justa_pct: audioRow && audioRow.nota_justa_pct !== null ? Number(audioRow.nota_justa_pct) : null
        });
    } catch (e) {
        console.error('Error en calidad resumen-kpi:', e);
        res.status(500).json({ error: e.message });
    }
});

// NUEVO: Embudo de Corte de Llamadas (¿En qué fase cortan los clientes?)
router.get('/embudo-corte', async (req, res) => {
    const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
    if (!fs.existsSync(DB_PATH)) {
        try {
            const pool = req.app.get('pool');
            const w = getFilters(req);
            const master = await queryEmbudoCorteFromMaster(pool, w);
            return res.json({ total: master.total, fases: master.fases });
        } catch {
            return res.json({ total: 0, fases: [] });
        }
    }
    const sqlite3 = require('sqlite3').verbose();
    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (openErr) => {
        if (openErr) return res.json({ total: 0, fases: [], local_only: true });
        try {
            const { whereSql, params } = buildTransProcFilter(req.query, ['FASE_CORTE IS NOT NULL']);

            db.all(`
                SELECT 
                    FASE_CORTE as fase_corte,
                    COUNT(*) as total,
                    ROUND(AVG(DUR), 1) as duracion_prom_seg,
                    ROUND(AVG(EVALUACION) * 100.0, 1) as nota_tradicional_pct,
                    ROUND(AVG(EVALUACION_HASTA_CORTE) * 100.0, 1) as nota_justa_pct,
                    SUM(COALESCE(ESCALAR_LLM, 0)) as escaladas_llm
                FROM TRANSCRIPCION_PROCESADA
                ${whereSql}
                GROUP BY FASE_CORTE
                ORDER BY FASE_CORTE ASC
            `, params, (err, rows) => {
                db.close();
                if (err) return res.status(500).json({ error: err.message });
                const totalGlobal = (rows || []).reduce((acc, r) => acc + (r.total || 0), 0);
                res.json({
                    total: totalGlobal,
                    fases: (rows || []).map(r => ({
                        ...r,
                        porcentaje: totalGlobal > 0 ? parseFloat(((r.total * 100.0) / totalGlobal).toFixed(1)) : 0
                    }))
                });
            });
        } catch (e) {
            db.close();
            res.status(500).json({ error: e.message });
        }
    });
});

// Cobertura y flujo entre Capa 1 (Determinista), Capa 2 (ML CPU) y Capa 3 (IA Qwen)
router.get('/cobertura-capas', async (req, res) => {
    const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
    if (!fs.existsSync(DB_PATH)) {
        return res.json({ available: false });
    }
    const sqlite3 = require('sqlite3').verbose();
    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (openErr) => {
        if (openErr) return res.json({ available: false });

        const { whereSql, params } = buildTransProcFilter(req.query);

        // Construir filtro equivalente para TRANSCRIPCION_IA
        const { inicio, fin, empresas, ejecutivos, contactos } = req.query || {};
        const iaWhere = [];
        const iaParams = [];
        if (inicio && fin) {
            iaWhere.push('fecha_gestion BETWEEN ? AND ?');
            iaParams.push(parseInt(inicio.replace(/-/g, ''), 10), parseInt(fin.replace(/-/g, ''), 10));
        }
        if (empresas) {
            const arr = String(empresas).split(',').map(s => s.trim()).filter(Boolean);
            if (arr.length) { iaWhere.push(`empresa IN (${arr.map(() => '?').join(',')})`); iaParams.push(...arr); }
        }
        if (ejecutivos) {
            const arr = String(ejecutivos).split(',').map(s => s.trim()).filter(Boolean);
            if (arr.length) { iaWhere.push(`nombre_ejecutivo IN (${arr.map(() => '?').join(',')})`); iaParams.push(...arr); }
        }
        if (contactos) {
            const arr = String(contactos).split(',').map(s => s.trim()).filter(Boolean);
            if (arr.length) { iaWhere.push(`codigo_contacto IN (${arr.map(() => '?').join(',')})`); iaParams.push(...arr); }
        }
        const iaWhereSql = iaWhere.length ? 'WHERE ' + iaWhere.join(' AND ') : '';

        db.get(`
            SELECT
                COUNT(*) as total_capa1,
                ROUND(AVG(CASE WHEN ML_CONFIANZA IS NOT NULL THEN ML_CONFIANZA * 100.0 END), 1) as ml_confianza_prom,
                SUM(CASE WHEN COALESCE(ESCALAR_LLM, 0) = 0 THEN 1 ELSE 0 END) as concluyentes_total,
                SUM(COALESCE(ESCALAR_LLM, 0)) as escalados_total,
                SUM(CASE WHEN COALESCE(ESCALAR_LLM, 0) = 1 AND (
                    COALESCE(INSULTO, 0) = 1 OR COALESCE(RECLAMO, 0) = 1 OR
                    COALESCE(INCUMPLIMIENTO, 0) = 1 OR COALESCE(YA_PAGO, 0) = 1 OR
                    COALESCE(ML_RIESGO, 'NORMAL') != 'NORMAL'
                ) THEN 1 ELSE 0 END) as esc_riesgo,
                SUM(CASE WHEN COALESCE(ESCALAR_LLM, 0) = 1 AND
                    [CODIGO CONTACTO] = 'CP' AND COALESCE(DUR, 0) >= 25 AND
                    COALESCE(COPA, 0) = 0 AND COALESCE(ML_ACUERDO, '') = 'SIN_ACUERDO'
                THEN 1 ELSE 0 END) as esc_falso_cp,
                SUM(CASE WHEN COALESCE(ESCALAR_LLM, 0) = 1 AND
                    COALESCE(DUR, 0) >= 45 AND COALESCE(ML_CONFIANZA, 1.0) < 0.58
                THEN 1 ELSE 0 END) as esc_baja_conf
            FROM TRANSCRIPCION_PROCESADA
            ${whereSql}
        `, params, (err1, tpRow) => {
            if (err1 || !tpRow) {
                db.close();
                return res.json({ available: false });
            }
            db.get(`
                SELECT
                    COUNT(*) as ia_auditadas_total,
                    ROUND(AVG(CASE WHEN COALESCE(items_fallados, '') != 'Audio breve / Sin contacto efectivo' THEN nota_calidad_ia END), 1) as ia_nota_prom,
                    SUM(CASE WHEN COALESCE(infraccion_ley, 0) = 1 THEN 1 ELSE 0 END) as ia_infracciones
                FROM TRANSCRIPCION_IA
                ${iaWhereSql}
            `, iaParams, (err2, iaRow) => {
                db.close();
                const total = Number(tpRow.total_capa1 || 0);
                const concl = Number(tpRow.concluyentes_total || 0);
                const esc = Number(tpRow.escalados_total || 0);
                const iaTot = err2 || !iaRow ? 0 : Number(iaRow.ia_auditadas_total || 0);
                res.json({
                    available: total > 0,
                    total_capa1: total,
                    ml_confianza_prom: tpRow.ml_confianza_prom !== null ? Number(tpRow.ml_confianza_prom) : null,
                    concluyentes_total: concl,
                    concluyentes_pct: total > 0 ? Number(((concl * 100.0) / total).toFixed(1)) : 0,
                    escalados_total: esc,
                    escalados_pct: total > 0 ? Number(((esc * 100.0) / total).toFixed(1)) : 0,
                    motivos_escalado: {
                        riesgo: Number(tpRow.esc_riesgo || 0),
                        falso_cp: Number(tpRow.esc_falso_cp || 0),
                        baja_confianza: Number(tpRow.esc_baja_conf || 0)
                    },
                    ia_auditadas_total: iaTot,
                    ia_nota_prom: !err2 && iaRow && iaRow.ia_nota_prom !== null ? Number(iaRow.ia_nota_prom) : null,
                    ia_infracciones: !err2 && iaRow ? Number(iaRow.ia_infracciones || 0) : 0
                });
            });
        });
    });
});

const CAL_FLAG_META = {
    SALUDO: { phase: 'FASE_1', label: 'Sin Saludo Protocolar', rule: 'No se detectó saludo formal en el tramo inicial (0–35%)' },
    PRESENTACION: { phase: 'FASE_1', label: 'Sin Presentación Ejecutivo', rule: 'El ejecutivo no indicó su nombre o presentación inicial' },
    EMPEX: { phase: 'FASE_1', label: 'Sin Mención Empresa / Mandante', rule: 'No se identificó institución mandante o acreedor' },
    ENCARGO: { phase: 'FASE_1', label: 'Sin Mención Empresa Externa', rule: 'No se identificó a InverCard ni la gestión por encargo o mandato' },
    GRABADO: { phase: 'FASE_1', label: 'Sin Aviso de Grabación', rule: 'No se informó que la conversación es grabada (CD/CP)' },
    TITULAR: { phase: 'FASE_2', label: 'Sin Validación de Titular', rule: 'No se confirmó identidad ni vínculo del interlocutor' },
    FAMILIAR: { phase: 'FASE_2', label: 'Sin Indagación Familiar (CI)', rule: 'No se consultó parentesco o relación con el titular en CI' },
    CORDIALIDAD: { phase: 'FASE_2', label: 'Sin Trato Cordial', rule: 'Ausencia de marcadores de cortesía y respeto en el diálogo' },
    RECADO: { phase: 'FASE_2', label: 'Sin Recado Estructurado (CI)', rule: 'No se dejó solicitud formal de contacto en llamada a tercero' },
    INFORMACION: { phase: 'FASE_3', label: 'Sin Información de Deuda', rule: 'No se comunicó deuda, mora o detalle de la obligación (CD/CP)' },
    MOTIVO: { phase: 'FASE_3', label: 'Sin Indagación de Motivo', rule: 'No se exploró la razón de atraso o no pago (CD/CP)' },
    OFERTA: { phase: 'FASE_3', label: 'Sin Oferta de Solución', rule: 'No se ofreció alternativa de pago, cuota o regularización (CD/CP)' },
    CANALES: { phase: 'FASE_3', label: 'Sin Canales de Pago', rule: 'No se informaron medios o canales habilitados para pagar (CD/CP)' },
    COPA: { phase: 'FASE_4', label: 'Sin Compromiso de Pago (CP)', rule: 'No se concretó fecha, monto o compromiso de pago en CP' },
    DUDAS: { phase: 'FASE_4', label: 'Sin Cierre de Dudas (CP)', rule: 'No se consultó si el titular tenía dudas antes de finalizar en CP' },
    CIERRE: { phase: 'FASE_4', label: 'Sin Despedida Formal', rule: 'Cierre abrupto o ausencia de despedida protocolar' },
};

function buildCalFailSql(col, rulesMap) {
    const allowed = (CONTACT_RULES[col] || ['CI', 'CD', 'CP']).map((c) => `'${c}'`).join(',');
    const excludedEmps = [...rulesMap.entries()]
        .filter(([, vars]) => vars.has(col))
        .map(([emp]) => `'${escSql(emp)}'`);
    const empCond = excludedEmps.length > 0 ? ` AND COALESCE(tp.EMPRESA, '') NOT IN (${excludedEmps.join(',')})` : '';
    return `(COALESCE(tp.[${col}], 0) = 0 AND tp.[CODIGO CONTACTO] IN (${allowed})${empCond})`;
}

router.get('/evidencia', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const { rulesMap } = await loadRulesMap(pool);
        const adHocSet = parseAdHocExclusions(req);
        const tipo = String(req.query.tipo || 'FINAL').trim().toUpperCase();

        if (tipo === 'ESCALAR_LLM') {
            const data = await fetchEvidenciaCasos({
                reqQuery: req.query,
                conditionSql: 'COALESCE(tp.ESCALAR_LLM, 0) = 1',
                excludeCi: false,
                flagDefs: [{
                    col: 'ESCALAR_LLM',
                    code: 'ESCALAR_LLM',
                    label: 'Escalada a Capa 3 IA',
                    rule: 'Caso derivado a Qwen por riesgo/alerta, posible falso CP o baja confianza ML (<58%)',
                }],
                selectedTipo: 'ESCALAR_LLM',
                matchZero: false,
            });
            return res.json({ tipo, ...data });
        }

        const activeCols = CAL_COLS.filter((c) => !adHocSet.has(c));
        const flagDefs = activeCols.map((col) => {
            const excludedEmpresas = new Set();
            for (const [emp, vars] of rulesMap.entries()) {
                if (vars.has(col)) excludedEmpresas.add(emp);
            }
            return {
                col,
                code: col,
                phase: CAL_FLAG_META[col]?.phase || 'FINAL',
                label: CAL_FLAG_META[col]?.label || `Incumplimiento ${col}`,
                rule: CAL_FLAG_META[col]?.rule || '',
                appliesTo: CONTACT_RULES[col] || ['CI', 'CD', 'CP'],
                excludedEmpresas,
            };
        });

        let targetCols = activeCols;
        if (CAL_COL_SET.has(tipo)) {
            targetCols = activeCols.includes(tipo) ? [tipo] : [];
        } else if (['FASE_1', 'FASE_2', 'FASE_3', 'FASE_4'].includes(tipo)) {
            targetCols = activeCols.filter((c) => CAL_FLAG_META[c]?.phase === tipo);
        }

        if (targetCols.length === 0) {
            return res.json({ tipo, total: 0, limit: 60, casos: [] });
        }

        const conditionSql = targetCols.map((c) => buildCalFailSql(c, rulesMap)).join(' OR ');
        const data = await fetchEvidenciaCasos({
            reqQuery: req.query,
            conditionSql,
            excludeCi: false,
            flagDefs,
            selectedTipo: tipo,
            matchZero: true,
        });
        res.json({ tipo, ...data });
    } catch (e) {
        console.error('Error en calidad evidencia:', e);
        res.status(500).json({ error: e.message });
    }
});

const PHASE_VARS_MAP = {
    1: ['SALUDO', 'PRESENTACION', 'EMPEX', 'ENCARGO', 'GRABADO'],
    2: ['TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO'],
    3: ['INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES'],
    4: ['COPA', 'DUDAS', 'CIERRE'],
};

router.get('/aporte-incumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const adHocSet = parseAdHocExclusions(req);
        const { rulesMap } = await loadRulesMap(pool);
        const groupBy = String(req.query.groupBy || 'ejecutivo').toLowerCase() === 'empresa' ? 'empresa' : 'nombre_ejecutivo';

        const appExprs = [];
        const failExprs = [];
        for (const col of CAL_COLS) {
            if (adHocSet.has(col)) continue;
            const allowed = (CONTACT_RULES[col] || ['CI', 'CD', 'CP']).map((c) => `'${c}'`).join(',');
            const excludedEmps = [...rulesMap.entries()]
                .filter(([, vars]) => vars.has(col))
                .map(([emp]) => `'${escSql(emp)}'`);
            const cond = excludedEmps.length > 0
                ? `codigo_contacto IN (${allowed}) AND COALESCE(empresa, '') NOT IN (${excludedEmps.join(',')})`
                : `codigo_contacto IN (${allowed})`;
            appExprs.push(`SUM(CASE WHEN ${cond} THEN total_gestiones ELSE 0 END) as "app_${col}"`);
            failExprs.push(`SUM(CASE WHEN ${cond} THEN total_gestiones * (1.0 - COALESCE("${col}", 0) / 100.0) ELSE 0 END) as "fail_${col}"`);
        }

        if (appExprs.length === 0) {
            return res.json({ groupBy, totales_fase: {}, rows: [] });
        }

        const q = `
            SELECT
                ${groupBy} as entidad,
                SUM(total_gestiones) as gestiones,
                ${appExprs.join(',\n')},
                ${failExprs.join(',\n')}
            FROM resumen_maestro
            ${w}
            GROUP BY ${groupBy}
            HAVING ${groupBy} IS NOT NULL AND TRIM(${groupBy}) != '' AND SUM(total_gestiones) >= 1
        `;

        const r = await pool.query(q);
        const rawRows = r.rows || [];

        const globalTotals = {
            todas: { app: 0, fail: 0 },
            1: { app: 0, fail: 0 },
            2: { app: 0, fail: 0 },
            3: { app: 0, fail: 0 },
            4: { app: 0, fail: 0 },
        };

        const computed = rawRows.map((row) => {
            const fases = {
                todas: { app: 0, fail: 0, worst_var: null, worst_fail: -1 },
            };

            for (const pNum of [1, 2, 3, 4]) {
                let pApp = 0;
                let pFail = 0;
                let pWorst = null;
                let pWorstFail = -1;
                for (const col of PHASE_VARS_MAP[pNum]) {
                    if (adHocSet.has(col)) continue;
                    const cApp = Number(row[`app_${col}`] || 0);
                    const cFail = Math.max(0, Number(row[`fail_${col}`] || 0));
                    pApp += cApp;
                    pFail += cFail;
                    if (cApp > 0 && cFail > pWorstFail) {
                        pWorstFail = cFail;
                        pWorst = col;
                    }
                    if (cApp > 0 && cFail > fases.todas.worst_fail) {
                        fases.todas.worst_fail = cFail;
                        fases.todas.worst_var = col;
                    }
                }
                fases[pNum] = {
                    app: Math.round(pApp),
                    fail: Number(pFail.toFixed(1)),
                    tasa: pApp > 0 ? Number(((pFail * 100.0) / pApp).toFixed(1)) : 0,
                    worst_var: pWorst,
                };
                fases.todas.app += pApp;
                fases.todas.fail += pFail;
                globalTotals[pNum].app += pApp;
                globalTotals[pNum].fail += pFail;
            }

            fases.todas = {
                app: Math.round(fases.todas.app),
                fail: Number(fases.todas.fail.toFixed(1)),
                tasa: fases.todas.app > 0 ? Number(((fases.todas.fail * 100.0) / fases.todas.app).toFixed(1)) : 0,
                worst_var: fases.todas.worst_var,
            };
            globalTotals.todas.app += fases.todas.app;
            globalTotals.todas.fail += fases.todas.fail;

            return {
                entidad: row.entidad,
                gestiones: Number(row.gestiones || 0),
                fases,
            };
        });

        for (const row of computed) {
            for (const key of ['todas', 1, 2, 3, 4]) {
                const gFail = globalTotals[key].fail;
                row.fases[key].aporte_pct = gFail > 0 ? Number(((row.fases[key].fail * 100.0) / gFail).toFixed(2)) : 0;
            }
        }

        const totales_fase = {};
        for (const key of ['todas', 1, 2, 3, 4]) {
            const t = globalTotals[key];
            totales_fase[key] = {
                app: Math.round(t.app),
                fail: Number(t.fail.toFixed(1)),
                tasa: t.app > 0 ? Number(((t.fail * 100.0) / t.app).toFixed(1)) : 0,
            };
        }

        res.json({ groupBy, totales_fase, rows: computed });
    } catch (e) {
        console.error('Error en calidad aporte-incumplimiento:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;