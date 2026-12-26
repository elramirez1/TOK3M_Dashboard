const express = require('express');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const router = express.Router();
const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
const BOT_DB_PATH = process.env.BOT_QA_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/BOT_QA.db';
const OP_DATA_PATH = path.join(__dirname, '..', 'operacion_data.json');

const CAL_COLS = [
    'SALUDO', 'PRESENTACION', 'EMPEX', 'ENCARGO', 'GRABADO',
    'TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO',
    'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES',
    'COPA', 'DUDAS', 'CIERRE',
];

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
    DUDAS: ['CP'],
};

const FASES_DEF = [
    { id: '1', name: 'Fase 1: Apertura & Legal', vars: ['SALUDO', 'PRESENTACION', 'EMPEX', 'ENCARGO', 'GRABADO'] },
    { id: '2', name: 'Fase 2: Contacto & Trato', vars: ['TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO'] },
    { id: '3', name: 'Fase 3: Negociación', vars: ['INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES'] },
    { id: '4', name: 'Fase 4: Cierre & Acuerdos', vars: ['COPA', 'DUDAS', 'CIERRE'] },
];

const MOT_COLS = [
    'CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO', 'ENFERMEDAD', 'DESCONOCE',
    'SINIESTRO', 'FUERA PAIS', 'OLVIDO', 'FALLECIDO', 'CATASTROFE', 'NO QUIERE',
];

const EMO_COLS = [
    'TRISTEZA', 'MIEDO', 'ENOJO', 'ALIVIO', 'PREOCUPACION',
    'COLABORACION', 'SATURACION', 'EVASION', 'EMPATIA_EJEC',
];

const esc = (v) => String(v || '').replace(/'/g, "''");

const queryAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

const queryGet = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || {}))));

function buildRmPoolWhere(query) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query;
    const parts = [];

    if (inicio && fin) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const f = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(f)) {
            parts.push(`ymd BETWEEN ${i} AND ${f}`);
        }
    }
    if (empresas && empresas !== 'null' && empresas !== '') {
        parts.push(`empresa = ANY(string_to_array('${esc(empresas)}', ','))`);
    }
    if (ejecutivos && ejecutivos !== 'null' && ejecutivos !== '') {
        parts.push(`nombre_ejecutivo = ANY(string_to_array('${esc(ejecutivos)}', ','))`);
    }
    if (contactos && contactos !== 'null' && contactos !== '') {
        parts.push(`codigo_contacto = ANY(string_to_array('${esc(contactos)}', ','))`);
    }
    return parts.length ? `WHERE ${parts.join(' AND ')}` : '';
}

function buildTpWhere(query) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query;
    const parts = [];
    const params = [];

    if (inicio && fin) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const f = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(f)) {
            parts.push('YMD BETWEEN ? AND ?');
            params.push(i, f);
        }
    }
    if (empresas && empresas !== 'null' && empresas !== '') {
        const arr = String(empresas).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`EMPRESA IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    if (ejecutivos && ejecutivos !== 'null' && ejecutivos !== '') {
        const arr = String(ejecutivos).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`[NOMBRE EJECUTIVO] IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    if (contactos && contactos !== 'null' && contactos !== '') {
        const arr = String(contactos).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`[CODIGO CONTACTO] IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    return {
        whereSql: parts.length ? `WHERE ${parts.join(' AND ')}` : '',
        params,
    };
}

function readOperacionSummary(inicio, fin) {
    try {
        if (!fs.existsSync(OP_DATA_PATH)) return null;
        const raw = JSON.parse(fs.readFileSync(OP_DATA_PATH, 'utf-8'));
        if (inicio && fin && Array.isArray(raw.meses)) {
            const ymStart = parseInt(String(inicio).replace(/-/g, '').slice(0, 6), 10);
            const ymEnd = parseInt(String(fin).replace(/-/g, '').slice(0, 6), 10);
            const meses = raw.meses.filter((m) => m.ym >= ymStart && m.ym <= ymEnd);
            if (meses.length > 0) {
                const sum = (k) => meses.reduce((acc, m) => acc + Number(m[k] || 0), 0);
                const gest = sum('total_gestiones');
                const efec = sum('contacto_efectivo');
                const trans = sum('total_transcripciones');
                const grab = sum('total_grabaciones');
                return {
                    total_gestiones_crm: gest,
                    contacto_efectivo: efec,
                    total_grabaciones: grab,
                    total_transcripciones: trans,
                    tasa_cobertura_transcripcion: efec > 0 ? Number(((trans * 100) / efec).toFixed(1)) : 0,
                    tasa_contactabilidad: gest > 0 ? Number(((efec * 100) / gest).toFixed(1)) : 0,
                };
            }
        }
        const g = raw.resumen_global || {};
        return {
            total_gestiones_crm: Number(g.total_gestiones || 0),
            contacto_efectivo: Number(g.contacto_efectivo || 0),
            total_grabaciones: Number(g.total_grabaciones || 0),
            total_transcripciones: Number(g.total_transcripciones || 0),
            tasa_cobertura_transcripcion: Number(g.tasa_cobertura_transcripcion || 0),
            tasa_contactabilidad: Number(g.tasa_contactabilidad || 0),
        };
    } catch {
        return null;
    }
}

function readBotSummary(inicio, fin) {
    return new Promise((resolve) => {
        if (!fs.existsSync(BOT_DB_PATH)) {
            return resolve({ auditadas: 0, discrepancias: 0, discrepancia_pct: 0, top_tipo: null });
        }
        const bdb = new sqlite3.Database(BOT_DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return resolve({ auditadas: 0, discrepancias: 0, discrepancia_pct: 0, top_tipo: null });
            const parts = [];
            const params = [];
            if (inicio && fin) {
                parts.push("REPLACE(substr(fecha_gestion, 1, 10), '-', '') BETWEEN ? AND ?");
                params.push(String(inicio).replace(/-/g, ''), String(fin).replace(/-/g, ''));
            }
            const w = parts.length ? `WHERE ${parts.join(' AND ')}` : '';
            bdb.get(
                `SELECT COUNT(*) as auditadas,
                        SUM(CASE WHEN COALESCE(es_discrepancia, 0) = 1 THEN 1 ELSE 0 END) as discrepancias
                 FROM BOT_AUDITORIA ${w}`,
                params,
                (e1, row) => {
                    if (e1 || !row) {
                        bdb.close();
                        return resolve({ auditadas: 0, discrepancias: 0, discrepancia_pct: 0, top_tipo: null });
                    }
                    bdb.get(
                        `SELECT tipo_discrepancia, COUNT(*) as c
                         FROM BOT_AUDITORIA ${w ? `${w} AND` : 'WHERE'} COALESCE(es_discrepancia, 0) = 1 AND tipo_discrepancia IS NOT NULL
                         GROUP BY tipo_discrepancia
                         ORDER BY c DESC LIMIT 1`,
                        params,
                        (e2, topRow) => {
                            bdb.close();
                            const aud = Number(row.auditadas || 0);
                            const disc = Number(row.discrepancias || 0);
                            resolve({
                                auditadas: aud,
                                discrepancias: disc,
                                discrepancia_pct: aud > 0 ? Number(((disc * 100) / aud).toFixed(1)) : 0,
                                top_tipo: topRow?.tipo_discrepancia || null,
                            });
                        }
                    );
                }
            );
        });
    });
}

router.get('/', async (req, res) => {
    const pool = req.app.get('pool');
    const hasLocalSqlite = fs.existsSync(DB_PATH);
    const db = hasLocalSqlite ? new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY) : null;

    try {
        const rmWhereSql = buildRmPoolWhere(req.query);
        const { inicio, fin } = req.query;

        const calExprs = CAL_COLS.map((c) => {
            const allowed = CONTACT_RULES[c].map((x) => `'${x}'`).join(',');
            return `(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN total_gestiones ELSE 0 END), 0)) as "${c}"`;
        });
        const motExprs = MOT_COLS.map((c) =>
            `(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0)) as "${c}"`
        );
        const emoExprs = EMO_COLS.map((c) =>
            `(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0)) as "${c}"`
        );

        const rmSelect = `
            COALESCE(SUM(total_gestiones), 0) as total_gestiones,
            COALESCE(SUM(CASE WHEN codigo_contacto = 'CI' THEN total_gestiones ELSE 0 END), 0) as ci_cnt,
            COALESCE(SUM(CASE WHEN codigo_contacto = 'CD' THEN total_gestiones ELSE 0 END), 0) as cd_cnt,
            COALESCE(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0) as cp_cnt,
            COUNT(DISTINCT nombre_ejecutivo) as ejecutivos_activos,
            COUNT(DISTINCT empresa) as carteras_activas,
            COALESCE(SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 0) as final_pct,
            COALESCE(SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE("COPA", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0), 0) as copa_pct,
            COALESCE(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 0) as riesgo_pct,
            COALESCE(SUM(COALESCE(tiene_riesgo, 0)), 0) as casos_riesgo,
            ROUND(COALESCE(SUM(COALESCE("INCUMPLIMIENTO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_incumplimiento,
            ROUND(COALESCE(SUM(COALESCE("RECLAMO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_reclamo,
            ROUND(COALESCE(SUM(COALESCE("INSULTO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_insulto,
            ROUND(COALESCE(SUM(COALESCE("EQUIVOCADO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_equivocado,
            ROUND(COALESCE(SUM(COALESCE("YA PAGO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_yapago,
            COALESCE(SUM(CASE WHEN COALESCE("PROMEDIO_SEGUNDOS", 0) > 0 THEN COALESCE("PROMEDIO_SEGUNDOS", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN COALESCE("PROMEDIO_SEGUNDOS", 0) > 0 THEN total_gestiones ELSE 0 END), 0), 0) as prom_seg,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(tiene_motivo, 0) ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0), 0) as motivos_pct,
            COALESCE(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0), 0) as ppm_prom,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("CASOS_TENSION", 0) ELSE 0 END), 0) as casos_tension,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("CASOS_CONTENIDOS", 0) ELSE 0 END), 0) as casos_contenidos,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_TENSA", 0) ELSE 0 END), 0) as postura_tensa,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_COLAB", 0) ELSE 0 END), 0) as postura_colab,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_EVASIVA", 0) ELSE 0 END), 0) as postura_evasiva,
            COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_NEUTRA", 0) ELSE 0 END), 0) as postura_neutra,
            ${calExprs.join(',\n')},
            ${motExprs.join(',\n')},
            ${emoExprs.join(',\n')}
        `;

        const [rmAggRes, carterasRes, ejecutivosRes, botStats] = await Promise.all([
            pool.query(`SELECT ${rmSelect} FROM resumen_maestro ${rmWhereSql}`),
            pool.query(`
                SELECT empresa,
                       SUM(total_gestiones) as gestiones,
                       ROUND((SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0))::numeric, 1) as calidad,
                       ROUND((SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE("COPA", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0))::numeric, 1) as copa,
                       ROUND((SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0))::numeric, 2) as riesgo,
                       SUM(COALESCE(tiene_riesgo, 0)) as casos_riesgo
                FROM resumen_maestro ${rmWhereSql}
                GROUP BY empresa
                HAVING empresa IS NOT NULL AND TRIM(empresa) != ''
                ORDER BY riesgo DESC NULLS LAST, calidad ASC NULLS LAST
            `),
            pool.query(`
                SELECT nombre_ejecutivo as ejecutivo,
                       SUM(total_gestiones) as gestiones,
                       ROUND((SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0))::numeric, 1) as calidad,
                       ROUND((SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE("COPA", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0))::numeric, 1) as copa,
                       ROUND((SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0))::numeric, 2) as riesgo,
                       SUM(COALESCE(tiene_riesgo, 0)) as casos_riesgo
                FROM resumen_maestro ${rmWhereSql}
                GROUP BY nombre_ejecutivo
                HAVING nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''
                ORDER BY calidad ASC NULLS LAST, gestiones DESC
            `),
            readBotSummary(inicio, fin),
        ]);

        let tpCounts = {};
        let topIncumpFocus = {};
        let topReclamoFocus = {};
        let topInsultoFocus = {};
        let iaStats = { auditadas: 0, nota_ia_prom: 0, alertas_ia: 0, count_7b: 0 };

        if (db) {
            const tpWhere = buildTpWhere(req.query);
            const iaParts = [];
            const iaParams = [];
            if (inicio && fin) {
                const i = parseInt(String(inicio).replace(/-/g, ''), 10);
                const f = parseInt(String(fin).replace(/-/g, ''), 10);
                if (!Number.isNaN(i) && !Number.isNaN(f)) {
                    iaParts.push('fecha_gestion BETWEEN ? AND ?');
                    iaParams.push(i, f);
                }
            }
            if (req.query.empresas && req.query.empresas !== 'null' && req.query.empresas !== '') {
                const arr = String(req.query.empresas).split(',').map((s) => s.trim()).filter(Boolean);
                if (arr.length) {
                    iaParts.push(`empresa IN (${arr.map(() => '?').join(',')})`);
                    iaParams.push(...arr);
                }
            }
            if (req.query.ejecutivos && req.query.ejecutivos !== 'null' && req.query.ejecutivos !== '') {
                const arr = String(req.query.ejecutivos).split(',').map((s) => s.trim()).filter(Boolean);
                if (arr.length) {
                    iaParts.push(`nombre_ejecutivo IN (${arr.map(() => '?').join(',')})`);
                    iaParams.push(...arr);
                }
            }
            const iaWhere = iaParts.length ? `WHERE ${iaParts.join(' AND ')}` : '';

            [tpCounts, topIncumpFocus, topReclamoFocus, topInsultoFocus, iaStats] = await Promise.all([
                queryGet(
                    db,
                    `SELECT COUNT(*) as total_tp,
                            SUM(CASE WHEN COALESCE(INCUMPLIMIENTO, 0) > 0 THEN 1 ELSE 0 END) as cnt_incumplimiento,
                            SUM(CASE WHEN COALESCE(RECLAMO, 0) > 0 THEN 1 ELSE 0 END) as cnt_reclamo,
                            SUM(CASE WHEN COALESCE(INSULTO, 0) > 0 THEN 1 ELSE 0 END) as cnt_insulto,
                            SUM(CASE WHEN COALESCE(EQUIVOCADO, 0) > 0 THEN 1 ELSE 0 END) as cnt_equivocado,
                            SUM(CASE WHEN COALESCE(YA_PAGO, 0) > 0 THEN 1 ELSE 0 END) as cnt_yapago,
                            ROUND(AVG(COALESCE(DUR, 0)), 1) as dur_prom,
                            SUM(CASE WHEN COALESCE(DUR, 0) >= 30 THEN 1 ELSE 0 END) as sustantivas_cnt,
                            ROUND(AVG(COALESCE(EVALUACION_HASTA_CORTE, EVALUACION)) * 100.0, 1) as nota_justa_pct,
                            SUM(CASE WHEN COALESCE(ES_CORTE_ABRUPTO, 0) = 1 THEN 1 ELSE 0 END) as cortes_abruptos,
                            SUM(CASE WHEN PPM > 0 AND (PPM < 110 OR PPM > 190) THEN 1 ELSE 0 END) as ppm_fuera_banda,
                            SUM(CASE WHEN PPM > 0 THEN 1 ELSE 0 END) as ppm_con_dato
                     FROM TRANSCRIPCION_PROCESADA ${tpWhere.whereSql}`,
                    tpWhere.params
                ),
                queryGet(
                    db,
                    `SELECT EMPRESA as empresa, [NOMBRE EJECUTIVO] as ejecutivo, COUNT(*) as c
                     FROM TRANSCRIPCION_PROCESADA ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} COALESCE(INCUMPLIMIENTO, 0) > 0
                     GROUP BY EMPRESA, [NOMBRE EJECUTIVO] ORDER BY c DESC LIMIT 1`,
                    tpWhere.params
                ),
                queryGet(
                    db,
                    `SELECT EMPRESA as empresa, [NOMBRE EJECUTIVO] as ejecutivo, COUNT(*) as c
                     FROM TRANSCRIPCION_PROCESADA ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} COALESCE(RECLAMO, 0) > 0
                     GROUP BY EMPRESA, [NOMBRE EJECUTIVO] ORDER BY c DESC LIMIT 1`,
                    tpWhere.params
                ),
                queryGet(
                    db,
                    `SELECT EMPRESA as empresa, [NOMBRE EJECUTIVO] as ejecutivo, COUNT(*) as c
                     FROM TRANSCRIPCION_PROCESADA ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} COALESCE(INSULTO, 0) > 0
                     GROUP BY EMPRESA, [NOMBRE EJECUTIVO] ORDER BY c DESC LIMIT 1`,
                    tpWhere.params
                ),
                queryGet(
                    db,
                    `SELECT COUNT(*) as auditadas,
                            ROUND(AVG(CASE WHEN COALESCE(nota_calidad_ia, 0) > 0 THEN nota_calidad_ia END), 1) as nota_ia_prom,
                            SUM(CASE WHEN infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%') THEN 1 ELSE 0 END) as alertas_ia,
                            SUM(CASE WHEN modelo_ia = 'qwen2.5:7b' THEN 1 ELSE 0 END) as count_7b
                     FROM TRANSCRIPCION_IA ${iaWhere}
                       ${iaWhere ? 'AND' : 'WHERE'} COALESCE(items_fallados, '') != 'Audio breve / Sin contacto efectivo'`,
                    iaParams
                ).catch(() => ({ auditadas: 0, nota_ia_prom: 0, alertas_ia: 0, count_7b: 0 })),
            ]);
        }

        const rmAgg = rmAggRes.rows?.[0] || {};
        const carterasAll = (carterasRes.rows || []).map((c) => ({
            empresa: c.empresa,
            gestiones: Number(c.gestiones || 0),
            calidad: Number(c.calidad || 0),
            copa: Number(c.copa || 0),
            riesgo: Number(c.riesgo || 0),
            casos_riesgo: Number(c.casos_riesgo || 0),
        }));
        const ejecutivosAll = (ejecutivosRes.rows || []).map((e) => ({
            ejecutivo: e.ejecutivo,
            gestiones: Number(e.gestiones || 0),
            calidad: Number(e.calidad || 0),
            copa: Number(e.copa || 0),
            riesgo: Number(e.riesgo || 0),
            casos_riesgo: Number(e.casos_riesgo || 0),
        }));

        const opStats = readOperacionSummary(inicio, fin);

        const protocolos = CAL_COLS.map((k) => ({
            key: k,
            promedio: Number(Number(rmAgg[k] || 0).toFixed(1)),
        })).sort((a, b) => a.promedio - b.promedio);

        const protMap = new Map(protocolos.map((p) => [p.key, p.promedio]));
        const fases = FASES_DEF.map((f) => {
            const vals = f.vars.map((v) => protMap.get(v) ?? 0);
            const avg = vals.length ? Number((vals.reduce((s, x) => s + x, 0) / vals.length).toFixed(1)) : 0;
            return { id: f.id, name: f.name, promedio: avg };
        });
        const worstFase = [...fases].sort((a, b) => a.promedio - b.promedio)[0] || fases[0];
        const worstProtocolo = protocolos[0] || null;
        const criticalProtocolsCount = protocolos.filter((p) => p.promedio < 65).length;

        const motivosSorted = MOT_COLS.map((k) => ({
            key: k,
            promedio: Number(Number(rmAgg[k] || 0).toFixed(1)),
        })).sort((a, b) => b.promedio - a.promedio);

        const cTension = Number(rmAgg.casos_tension || 0);
        const cContenidos = Number(rmAgg.casos_contenidos || 0);
        const contencionPct = cTension > 0 ? Number(((cContenidos * 100.0) / cTension).toFixed(1)) : null;
        const postTotal = Number(rmAgg.postura_tensa || 0) + Number(rmAgg.postura_colab || 0) + Number(rmAgg.postura_evasiva || 0) + Number(rmAgg.postura_neutra || 0);
        const posturaTensaPct = postTotal > 0 ? Number(((Number(rmAgg.postura_tensa || 0) * 100.0) / postTotal).toFixed(1)) : 0;
        const balanceNeto = Number((
            Number(rmAgg.ALIVIO || 0) + Number(rmAgg.COLABORACION || 0) -
            (Number(rmAgg.PREOCUPACION || 0) + Number(rmAgg.SATURACION || 0) + Number(rmAgg.ENOJO || 0) + Number(rmAgg.TRISTEZA || 0) + Number(rmAgg.MIEDO || 0))
        ).toFixed(1));

        const totalTp = Number(tpCounts.total_tp || 0);
        const corteAbruptoPct = totalTp > 0 ? Number(((Number(tpCounts.cortes_abruptos || 0) * 100.0) / totalTp).toFixed(1)) : null;
        const sustantivasPct = totalTp > 0 ? Number(((Number(tpCounts.sustantivas_cnt || 0) * 100.0) / totalTp).toFixed(1)) : null;
        const fueraBandaPct = Number(tpCounts.ppm_con_dato || 0) > 0
            ? Number(((Number(tpCounts.ppm_fuera_banda || 0) * 100.0) / Number(tpCounts.ppm_con_dato)).toFixed(1))
            : null;

        const cntIncumplimiento = db ? Number(tpCounts.cnt_incumplimiento || 0) : Number(rmAgg.est_incumplimiento || 0);
        const cntReclamo = db ? Number(tpCounts.cnt_reclamo || 0) : Number(rmAgg.est_reclamo || 0);
        const cntInsulto = db ? Number(tpCounts.cnt_insulto || 0) : Number(rmAgg.est_insulto || 0);
        const cntEquivocado = db ? Number(tpCounts.cnt_equivocado || 0) : Number(rmAgg.est_equivocado || 0);
        const cntYapago = db ? Number(tpCounts.cnt_yapago || 0) : Number(rmAgg.est_yapago || 0);
        const durPromSeg = db ? Number(tpCounts.dur_prom || 0) : Number(Number(rmAgg.prom_seg || 0).toFixed(1));

        const critExecs = ejecutivosAll.filter((e) => Number(e.calidad || 0) < 65);
        const riskExecs = ejecutivosAll.filter((e) => Number(e.riesgo || 0) >= 5.0);

        const incidencias = [];

        if (cntIncumplimiento > 0) {
            incidencias.push({
                id: 'ley_cobranza',
                severidad: 'CRITICA',
                dominio: 'Riesgo & Ley 19.628',
                titulo: `${cntIncumplimiento.toLocaleString('es-CL')} vulneraciones Ley de Cobranza (CI con deuda)`,
                detalle: topIncumpFocus?.empresa
                    ? `Mayor foco en ${topIncumpFocus.empresa} · Ejecutivo: ${topIncumpFocus.ejecutivo}`
                    : 'Revelación de deuda o monto en contactos indirectos (terceros).',
                metrica: `${cntIncumplimiento} casos`,
                targetView: 'riesgo',
                focusEmpresa: topIncumpFocus?.empresa || null,
                focusEjecutivo: topIncumpFocus?.ejecutivo || null,
                evidencia: db ? {
                    endpoint: '/riesgo/evidencia',
                    tipo: 'INCUMPLIMIENTO',
                    title: 'Evidencia: Vulneración Ley de Cobranza',
                    subtitle: 'Contactos indirectos (CI) con revelación explícita de deuda o monto',
                    accentColor: '#ef4444',
                } : null,
            });
        }

        if (cntReclamo > 0) {
            incidencias.push({
                id: 'sernac_reclamo',
                severidad: 'CRITICA',
                dominio: 'Riesgo Regulatorio',
                titulo: `${cntReclamo.toLocaleString('es-CL')} amenazas SERNAC / Reclamos / Cese`,
                detalle: topReclamoFocus?.empresa
                    ? `Mayor foco en ${topReclamoFocus.empresa} · Ejecutivo: ${topReclamoFocus.ejecutivo}`
                    : 'Menciones explícitas de SERNAC, CMF, demandas o acoso telefónico.',
                metrica: `${cntReclamo} casos`,
                targetView: 'riesgo',
                focusEmpresa: topReclamoFocus?.empresa || null,
                focusEjecutivo: topReclamoFocus?.ejecutivo || null,
                evidencia: db ? {
                    endpoint: '/riesgo/evidencia',
                    tipo: 'RECLAMO',
                    title: 'Evidencia: Amenaza SERNAC / Reclamo',
                    subtitle: 'Llamadas con amenaza regulatoria o exigencia de cese de llamados',
                    accentColor: '#ef4444',
                } : null,
            });
        }

        if (cntInsulto > 0) {
            incidencias.push({
                id: 'hostilidad',
                severidad: 'ALTA',
                dominio: 'Hostilidad Verbal',
                titulo: `${cntInsulto.toLocaleString('es-CL')} casos con groserías u hostilidad`,
                detalle: topInsultoFocus?.empresa
                    ? `Mayor foco en ${topInsultoFocus.empresa} · Ejecutivo: ${topInsultoFocus.ejecutivo}`
                    : 'Interacciones con agresividad verbal detectada.',
                metrica: `${cntInsulto} casos`,
                targetView: 'riesgo',
                focusEmpresa: topInsultoFocus?.empresa || null,
                focusEjecutivo: topInsultoFocus?.ejecutivo || null,
                evidencia: db ? {
                    endpoint: '/riesgo/evidencia',
                    tipo: 'INSULTO',
                    title: 'Evidencia: Hostilidad y Groserías',
                    subtitle: 'Llamadas con lenguaje ofensivo o agresivo detectado',
                    accentColor: '#f43f5e',
                } : null,
            });
        }

        if (critExecs.length > 0 || riskExecs.length > 0) {
            const worstExec = critExecs[0] || riskExecs[0];
            incidencias.push({
                id: 'coaching_critico',
                severidad: critExecs.length >= 3 ? 'CRITICA' : 'ALTA',
                dominio: 'Desempeño Ejecutivo',
                titulo: `${critExecs.length} ejecutivos en zona crítica QA (<65%) y ${riskExecs.length} con riesgo >=5%`,
                detalle: worstExec
                    ? `Menor nota QA: ${worstExec.ejecutivo} (${worstExec.calidad}% QA · ${worstExec.riesgo}% riesgo)`
                    : 'Requiere revisión individual y pauta de coaching.',
                metrica: `${critExecs.length} críticos`,
                targetView: 'ejecutivo360',
                focusEjecutivo: worstExec?.ejecutivo || null,
                evidencia: db ? {
                    endpoint: '/calidad/evidencia',
                    tipo: 'FINAL',
                    title: `Incumplimientos — ${worstExec?.ejecutivo || 'Equipo'}`,
                    subtitle: 'Casos reales con incumplimiento de pauta QA del ejecutivo prioritario',
                    accentColor: '#f43f5e',
                    ejesOverride: worstExec?.ejecutivo ? [worstExec.ejecutivo] : null,
                } : null,
            });
        }

        if (worstProtocolo && worstProtocolo.promedio < 75) {
            incidencias.push({
                id: 'quiebre_protocolo',
                severidad: worstProtocolo.promedio < 50 ? 'ALTA' : 'ATENCION',
                dominio: 'Calidad & Protocolo',
                titulo: `Quiebre en "${worstProtocolo.key}" (${worstProtocolo.promedio}%) y ${worstFase.name} (${worstFase.promedio}%)`,
                detalle: `${criticalProtocolsCount} de 16 protocolos se encuentran bajo el umbral crítico (65%).`,
                metrica: `${worstProtocolo.promedio}% cump.`,
                targetView: 'calidad',
                evidencia: db ? {
                    endpoint: '/calidad/evidencia',
                    tipo: worstProtocolo.key,
                    title: `Casos que No Cumplen: ${worstProtocolo.key}`,
                    subtitle: 'Llamadas aplicables donde se omitió este protocolo obligatorio',
                    accentColor: '#a855f7',
                } : null,
            });
        }

        if ((contencionPct !== null && contencionPct < 25) || posturaTensaPct >= 15) {
            incidencias.push({
                id: 'clima_contencion',
                severidad: 'ATENCION',
                dominio: 'Clima Emocional',
                titulo: `Contención empática en ${contencionPct ?? 0}% ante ${cTension.toLocaleString('es-CL')} casos tensos`,
                detalle: `Postura tensa del deudor en ${posturaTensaPct}% (CD+CP) · Balance neto emocional: ${balanceNeto}.`,
                metrica: `${contencionPct ?? 0}% cont.`,
                targetView: 'emocional',
            });
        }

        if ((corteAbruptoPct !== null && corteAbruptoPct >= 30) || (fueraBandaPct !== null && fueraBandaPct >= 25)) {
            incidencias.push({
                id: 'cortes_ritmo',
                severidad: 'ATENCION',
                dominio: 'Ritmo PPM & Cortes',
                titulo: `${corteAbruptoPct ?? 0}% de llamadas con corte abrupto y ${fueraBandaPct ?? 0}% fuera de banda PPM`,
                detalle: `Ritmo promedio ${Math.round(Number(rmAgg.ppm_prom || 0))} PPM · Duración promedio ${durPromSeg}s.`,
                metrica: `${corteAbruptoPct ?? 0}% corte`,
                targetView: 'ppm',
            });
        }

        if (botStats.discrepancias > 0) {
            incidencias.push({
                id: 'bot_discrepancias',
                severidad: botStats.discrepancia_pct >= 15 ? 'ALTA' : 'ATENCION',
                dominio: 'QA Bot Guardian',
                titulo: `${botStats.discrepancias.toLocaleString('es-CL')} discrepancias detectadas en Bots (${botStats.discrepancia_pct}%)`,
                detalle: `Principal hallazgo en bots: ${botStats.top_tipo || 'Desincronización / Silencio'} sobre ${botStats.auditadas.toLocaleString('es-CL')} auditorías.`,
                metrica: `${botStats.discrepancias} bots`,
                targetView: 'bot_qa',
            });
        }

        if (Number(iaStats.alertas_ia || 0) > 0) {
            incidencias.push({
                id: 'ia_alertas',
                severidad: 'ALTA',
                dominio: 'Auditoría Semántica IA',
                titulo: `${Number(iaStats.alertas_ia).toLocaleString('es-CL')} expedientes con alerta semántica detectada por Qwen`,
                detalle: `Sobre ${Number(iaStats.auditadas || 0).toLocaleString('es-CL')} llamadas auditadas por IA (Nota IA prom: ${iaStats.nota_ia_prom ?? 0}%).`,
                metrica: `${iaStats.alertas_ia} alertas`,
                targetView: 'auditoria_ia',
            });
        }

        res.json({
            resumen: {
                total_gestiones: Number(rmAgg.total_gestiones || 0),
                ci: Number(rmAgg.ci_cnt || 0),
                cd: Number(rmAgg.cd_cnt || 0),
                cp: Number(rmAgg.cp_cnt || 0),
                ejecutivos_activos: Number(rmAgg.ejecutivos_activos || 0),
                carteras_activas: Number(rmAgg.carteras_activas || 0),
                sustantivas_pct: sustantivasPct ?? '—',
                dur_prom_seg: durPromSeg,
            },
            dominios: {
                calidad: {
                    final_pct: Number(Number(rmAgg.final_pct || 0).toFixed(1)),
                    copa_pct: Number(Number(rmAgg.copa_pct || 0).toFixed(1)),
                    nota_justa_pct: tpCounts.nota_justa_pct !== undefined ? Number(tpCounts.nota_justa_pct || 0) : '—',
                    worst_fase: worstFase,
                    worst_protocolo: worstProtocolo,
                    criticos_count: criticalProtocolsCount,
                    fases,
                },
                riesgo: {
                    riesgo_pct: Number(Number(rmAgg.riesgo_pct || 0).toFixed(2)),
                    casos_riesgo: Number(rmAgg.casos_riesgo || 0),
                    incumplimiento: cntIncumplimiento,
                    reclamo: cntReclamo,
                    insulto: cntInsulto,
                    equivocado: cntEquivocado,
                    yapago: cntYapago,
                },
                motivos: {
                    motivos_pct: Number(Number(rmAgg.motivos_pct || 0).toFixed(1)),
                    top_3: motivosSorted.slice(0, 3),
                },
                emocional: {
                    contencion_pct: contencionPct,
                    casos_tension: cTension,
                    casos_contenidos: cContenidos,
                    postura_tensa_pct: posturaTensaPct,
                    balance_neto: balanceNeto,
                    empatia_ejec_pct: Number(Number(rmAgg.EMPATIA_EJEC || 0).toFixed(1)),
                },
                ppm_corte: {
                    ppm_prom: Math.round(Number(rmAgg.ppm_prom || 0)),
                    fuera_banda_pct: fueraBandaPct ?? '—',
                    corte_abrupto_pct: corteAbruptoPct ?? '—',
                },
                operacion: opStats,
                bots_ia: {
                    bot_auditadas: botStats.auditadas,
                    bot_discrepancias: botStats.discrepancias,
                    bot_discrepancia_pct: botStats.discrepancia_pct,
                    bot_top_tipo: botStats.top_tipo,
                    ia_auditadas: Number(iaStats.auditadas || 0),
                    ia_alertas: Number(iaStats.alertas_ia || 0),
                    ia_nota_prom: Number(iaStats.nota_ia_prom || 0),
                    ia_count_7b: Number(iaStats.count_7b || 0),
                },
            },
            incidencias,
            focos: {
                carteras: carterasAll.slice(0, 6),
                ejecutivos: ejecutivosAll.slice(0, 8),
                protocolos_criticos: protocolos.slice(0, 6),
            },
        });
    } catch (e) {
        console.error('Error en /api/torre-control:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

// Matriz Maestra Gigante Cross-Módulo por Ejecutivo o Empresa con Alertas (compatible PostgreSQL + SQLite)
router.get('/matriz', async (req, res) => {
    const rawGroup = String(req.query.groupBy || 'ejecutivo').toLowerCase();
    const groupBy = rawGroup === 'jerarquia' ? 'jerarquia' : (rawGroup === 'empresa' ? 'empresa' : 'ejecutivo');
    const isHier = groupBy === 'jerarquia';
    const rmCol = groupBy === 'empresa' ? 'empresa' : 'nombre_ejecutivo';
    const tpCol = groupBy === 'empresa' ? 'EMPRESA' : '[NOMBRE EJECUTIVO]';
    const iaCol = groupBy === 'empresa' ? 'empresa' : 'nombre_ejecutivo';

    const pool = req.app.get('pool');
    const hasLocalSqlite = fs.existsSync(DB_PATH);
    const db = hasLocalSqlite ? new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY) : null;

    try {
        const rmWhereSql = buildRmPoolWhere(req.query);

        const calExprs = CAL_COLS.map((c) => {
            const allowed = CONTACT_RULES[c].map((x) => `'${x}'`).join(',');
            return `(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN total_gestiones ELSE 0 END), 0)) as "${c}"`;
        });
        const motExprs = MOT_COLS.map((c) =>
            `(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0)) as "${c}"`
        );
        const emoExprs = EMO_COLS.map((c) =>
            `(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("${c}", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0)) as "${c}"`
        );

        const rmSelectEnt = isHier
            ? `empresa as emp_key, nombre_ejecutivo as eje_key, COALESCE(NULLIF(TRIM(codigo_contacto), ''), 'OTRO') as cont_key`
            : `${rmCol} as entidad`;
        const rmWhereExtra = isHier
            ? `empresa IS NOT NULL AND TRIM(empresa) != '' AND nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''`
            : `${rmCol} IS NOT NULL AND TRIM(${rmCol}) != ''`;
        const rmGroupClause = isHier
            ? `GROUP BY empresa, nombre_ejecutivo, COALESCE(NULLIF(TRIM(codigo_contacto), ''), 'OTRO')`
            : `GROUP BY ${rmCol}`;

        const rmSql = `
            SELECT ${rmSelectEnt},
                   COALESCE(SUM(total_gestiones), 0) as gestiones,
                   COALESCE(SUM(CASE WHEN codigo_contacto = 'CI' THEN total_gestiones ELSE 0 END), 0) as ci,
                   COALESCE(SUM(CASE WHEN codigo_contacto = 'CD' THEN total_gestiones ELSE 0 END), 0) as cd,
                   COALESCE(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0) as cp,
                   COALESCE(SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 0) as calidad,
                   (SUM(CASE WHEN codigo_contacto IN ('CP') THEN COALESCE("COPA", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CP') THEN total_gestiones ELSE 0 END), 0)) as copa,
                   COALESCE(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 0) as riesgo_pct,
                   COALESCE(SUM(COALESCE(tiene_riesgo, 0)), 0) as casos_riesgo,
                   ROUND(COALESCE(SUM(COALESCE("INCUMPLIMIENTO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_incumplimiento,
                   ROUND(COALESCE(SUM(COALESCE("RECLAMO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_reclamo,
                   ROUND(COALESCE(SUM(COALESCE("INSULTO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_insulto,
                   ROUND(COALESCE(SUM(COALESCE("EQUIVOCADO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_equivocado,
                   ROUND(COALESCE(SUM(COALESCE("YA PAGO", 0) * total_gestiones) / 100.0, 0)::numeric, 0) as est_yapago,
                   COALESCE(SUM(CASE WHEN COALESCE("PROMEDIO_SEGUNDOS", 0) > 0 THEN COALESCE("PROMEDIO_SEGUNDOS", 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN COALESCE("PROMEDIO_SEGUNDOS", 0) > 0 THEN total_gestiones ELSE 0 END), 0), 0) as prom_seg,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(tiene_motivo, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0), 0) as motivos_pct,
                   COALESCE(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0), 0) as ppm_prom,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("CASOS_TENSION", 0) ELSE 0 END), 0) as casos_tension,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("CASOS_CONTENIDOS", 0) ELSE 0 END), 0) as casos_contenidos,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_TENSA", 0) ELSE 0 END), 0) as postura_tensa,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_COLAB", 0) ELSE 0 END), 0) as postura_colab,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_EVASIVA", 0) ELSE 0 END), 0) as postura_evasiva,
                   COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE("POSTURA_NEUTRA", 0) ELSE 0 END), 0) as postura_neutra,
                   ${calExprs.join(',\n')},
                   ${motExprs.join(',\n')},
                   ${emoExprs.join(',\n')}
            FROM resumen_maestro
            ${rmWhereSql ? `${rmWhereSql} AND` : 'WHERE'} ${rmWhereExtra}
            ${rmGroupClause}
            HAVING SUM(total_gestiones) >= 1
        `;

        const rmRes = await pool.query(rmSql);
        const rmRows = rmRes.rows || [];

        let tpRows = [];
        let iaRows = [];
        if (db) {
            const tpWhere = buildTpWhere(req.query);
            const { inicio, fin } = req.query;
            const iaParts = [];
            const iaParams = [];
            if (inicio && fin) {
                const i = parseInt(String(inicio).replace(/-/g, ''), 10);
                const f = parseInt(String(fin).replace(/-/g, ''), 10);
                if (!Number.isNaN(i) && !Number.isNaN(f)) {
                    iaParts.push('fecha_gestion BETWEEN ? AND ?');
                    iaParams.push(i, f);
                }
            }
            if (req.query.empresas && req.query.empresas !== 'null' && req.query.empresas !== '') {
                const arr = String(req.query.empresas).split(',').map((s) => s.trim()).filter(Boolean);
                if (arr.length) {
                    iaParts.push(`empresa IN (${arr.map(() => '?').join(',')})`);
                    iaParams.push(...arr);
                }
            }
            if (req.query.ejecutivos && req.query.ejecutivos !== 'null' && req.query.ejecutivos !== '') {
                const arr = String(req.query.ejecutivos).split(',').map((s) => s.trim()).filter(Boolean);
                if (arr.length) {
                    iaParts.push(`nombre_ejecutivo IN (${arr.map(() => '?').join(',')})`);
                    iaParams.push(...arr);
                }
            }
            const iaWhere = iaParts.length ? `WHERE ${iaParts.join(' AND ')}` : '';

            const tpSelectEnt = isHier
                ? `EMPRESA as emp_key, [NOMBRE EJECUTIVO] as eje_key, COALESCE(NULLIF(TRIM([CODIGO CONTACTO]), ''), 'OTRO') as cont_key`
                : `${tpCol} as entidad`;
            const tpWhereExtra = isHier
                ? `EMPRESA IS NOT NULL AND TRIM(EMPRESA) != '' AND [NOMBRE EJECUTIVO] IS NOT NULL AND TRIM([NOMBRE EJECUTIVO]) != ''`
                : `${tpCol} IS NOT NULL AND TRIM(${tpCol}) != ''`;
            const tpGroupClause = isHier
                ? `GROUP BY EMPRESA, [NOMBRE EJECUTIVO], COALESCE(NULLIF(TRIM([CODIGO CONTACTO]), ''), 'OTRO')`
                : `GROUP BY ${tpCol}`;

            const iaSelectEnt = isHier
                ? `empresa as emp_key, nombre_ejecutivo as eje_key, COALESCE(NULLIF(TRIM(codigo_contacto), ''), 'OTRO') as cont_key`
                : `${iaCol} as entidad`;
            const iaWhereExtra = isHier
                ? `empresa IS NOT NULL AND TRIM(empresa) != '' AND nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''`
                : `${iaCol} IS NOT NULL AND TRIM(${iaCol}) != ''`;
            const iaGroupClause = isHier
                ? `GROUP BY empresa, nombre_ejecutivo, COALESCE(NULLIF(TRIM(codigo_contacto), ''), 'OTRO')`
                : `GROUP BY ${iaCol}`;

            [tpRows, iaRows] = await Promise.all([
                queryAll(
                    db,
                    `SELECT ${tpSelectEnt}, COUNT(*) as total_tp,
                            SUM(CASE WHEN COALESCE(INCUMPLIMIENTO, 0) > 0 THEN 1 ELSE 0 END) as incumplimiento,
                            SUM(CASE WHEN COALESCE(RECLAMO, 0) > 0 THEN 1 ELSE 0 END) as reclamo,
                            SUM(CASE WHEN COALESCE(INSULTO, 0) > 0 THEN 1 ELSE 0 END) as insulto,
                            SUM(CASE WHEN COALESCE(EQUIVOCADO, 0) > 0 THEN 1 ELSE 0 END) as equivocado,
                            SUM(CASE WHEN COALESCE(YA_PAGO, 0) > 0 THEN 1 ELSE 0 END) as yapago,
                            ROUND(AVG(COALESCE(DUR, 0)), 1) as dur_prom,
                            SUM(CASE WHEN COALESCE(DUR, 0) >= 30 THEN 1 ELSE 0 END) as sustantivas_cnt,
                            ROUND(AVG(COALESCE(EVALUACION_HASTA_CORTE, EVALUACION)) * 100.0, 1) as nota_justa,
                            SUM(CASE WHEN COALESCE(ES_CORTE_ABRUPTO, 0) = 1 THEN 1 ELSE 0 END) as cortes_abruptos,
                            SUM(CASE WHEN PPM > 0 AND (PPM < 110 OR PPM > 190) THEN 1 ELSE 0 END) as ppm_fuera_banda,
                            SUM(CASE WHEN PPM > 0 THEN 1 ELSE 0 END) as ppm_con_dato
                     FROM TRANSCRIPCION_PROCESADA
                     ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} ${tpWhereExtra}
                     ${tpGroupClause}`,
                    tpWhere.params
                ),
                queryAll(
                    db,
                    `SELECT ${iaSelectEnt}, COUNT(*) as ia_auditadas,
                            ROUND(AVG(CASE WHEN COALESCE(nota_calidad_ia, 0) > 0 THEN nota_calidad_ia END), 1) as ia_nota_prom,
                            SUM(CASE WHEN infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%') THEN 1 ELSE 0 END) as ia_alertas
                     FROM TRANSCRIPCION_IA
                     ${iaWhere ? `${iaWhere} AND` : 'WHERE'} ${iaWhereExtra}
                       AND COALESCE(items_fallados, '') != 'Audio breve / Sin contacto efectivo'
                     ${iaGroupClause}`,
                    iaParams
                ).catch(() => []),
            ]);
        }

        const keyOf = (r) => (isHier ? `${r.emp_key}|||${r.eje_key}|||${r.cont_key}` : r.entidad);
        const tpMap = new Map(tpRows.map((r) => [keyOf(r), r]));
        const iaMap = new Map(iaRows.map((r) => [keyOf(r), r]));

        const rows = rmRows.map((r) => {
            const rowKey = keyOf(r);
            const tp = tpMap.get(rowKey);
            const ia = iaMap.get(rowKey) || {};

            const gest = Number(r.gestiones || 0);
            const cp = Number(r.cp || 0);
            const cpPct = gest > 0 ? Number(((cp * 100) / gest).toFixed(1)) : 0;
            const calidad = Number(Number(r.calidad || 0).toFixed(1));
            const copa = Number(Number(r.copa || 0).toFixed(1));
            const riesgoPct = Number(Number(r.riesgo_pct || 0).toFixed(2));
            const motivosPct = Number(Number(r.motivos_pct || 0).toFixed(1));
            const ppm = Math.round(Number(r.ppm_prom || 0));

            const fAvg = (vars) => {
                const vals = vars.map((v) => Number(r[v] || 0));
                return vals.length ? Number((vals.reduce((s, x) => s + x, 0) / vals.length).toFixed(1)) : 0;
            };
            const f1 = fAvg(FASES_DEF[0].vars);
            const f2 = fAvg(FASES_DEF[1].vars);
            const f3 = fAvg(FASES_DEF[2].vars);
            const f4 = fAvg(FASES_DEF[3].vars);

            let topMot = null;
            let topMotVal = -1;
            for (const m of MOT_COLS) {
                const val = Number(r[m] || 0);
                if (val > topMotVal) {
                    topMotVal = val;
                    topMot = m;
                }
            }

            const cTen = Number(r.casos_tension || 0);
            const cCon = Number(r.casos_contenidos || 0);
            const contencionPct = cTen > 0 ? Number(((cCon * 100) / cTen).toFixed(1)) : null;
            const postTot = Number(r.postura_tensa || 0) + Number(r.postura_colab || 0) + Number(r.postura_evasiva || 0) + Number(r.postura_neutra || 0);
            const posturaTensaPct = postTot > 0 ? Number(((Number(r.postura_tensa || 0) * 100) / postTot).toFixed(1)) : 0;
            const posturaColabPct = postTot > 0 ? Number(((Number(r.postura_colab || 0) * 100) / postTot).toFixed(1)) : 0;
            const posturaEvasivaPct = postTot > 0 ? Number(((Number(r.postura_evasiva || 0) * 100) / postTot).toFixed(1)) : 0;
            const posturaNeutraPct = postTot > 0 ? Number(((Number(r.postura_neutra || 0) * 100) / postTot).toFixed(1)) : 0;
            const empatiaPct = Number(Number(r.EMPATIA_EJEC || 0).toFixed(1));
            const balanceNeto = Number((
                Number(r.ALIVIO || 0) + Number(r.COLABORACION || 0) -
                (Number(r.PREOCUPACION || 0) + Number(r.SATURACION || 0) + Number(r.ENOJO || 0) + Number(r.TRISTEZA || 0) + Number(r.MIEDO || 0))
            ).toFixed(1));

            const totTp = Number(tp?.total_tp || 0);
            const corteAbruptoPct = tp ? (totTp > 0 ? Number(((Number(tp.cortes_abruptos || 0) * 100) / totTp).toFixed(1)) : 0) : 0;
            const sustantivasPct = tp ? (totTp > 0 ? Number(((Number(tp.sustantivas_cnt || 0) * 100) / totTp).toFixed(1)) : 0) : 0;
            const fueraBandaPct = tp && Number(tp.ppm_con_dato || 0) > 0
                ? Number(((Number(tp.ppm_fuera_banda || 0) * 100) / Number(tp.ppm_con_dato)).toFixed(1))
                : 0;

            const incumplimiento = tp ? Number(tp.incumplimiento || 0) : Number(r.est_incumplimiento || 0);
            const reclamo = tp ? Number(tp.reclamo || 0) : Number(r.est_reclamo || 0);
            const insulto = tp ? Number(tp.insulto || 0) : Number(r.est_insulto || 0);
            const equivocado = tp ? Number(tp.equivocado || 0) : Number(r.est_equivocado || 0);
            const yapago = tp ? Number(tp.yapago || 0) : Number(r.est_yapago || 0);
            const durProm = tp ? Number(tp.dur_prom || 0) : Number(Number(r.prom_seg || 0).toFixed(1));
            const notaJusta = tp ? Number(tp.nota_justa || 0) : 0;
            const iaAlertas = Number(ia.ia_alertas || 0);

            const alertas = [];
            if (incumplimiento > 0) alertas.push({ code: 'LEY', label: `Ley (${incumplimiento})`, sev: 'crit' });
            if (reclamo > 0) alertas.push({ code: 'SERNAC', label: `SERNAC (${reclamo})`, sev: 'crit' });
            if (insulto > 0) alertas.push({ code: 'INSULTO', label: `Insulto (${insulto})`, sev: 'warn' });
            if (calidad < 65) alertas.push({ code: 'QA', label: `QA ${calidad}%`, sev: 'crit' });
            if (riesgoPct >= 5) alertas.push({ code: 'RIESGO', label: `Riesgo ${riesgoPct}%`, sev: 'crit' });
            if (tp && corteAbruptoPct >= 45) alertas.push({ code: 'CORTES', label: `Corte ${corteAbruptoPct}%`, sev: 'warn' });
            if (contencionPct !== null && contencionPct < 15) alertas.push({ code: 'CONT', label: `Cont. ${contencionPct}%`, sev: 'warn' });
            if (iaAlertas > 0) alertas.push({ code: 'IA', label: `IA (${iaAlertas})`, sev: 'crit' });

            const alertasCriticas = alertas.filter((a) => a.sev === 'crit').length;

            const extraVars = {};
            for (const c of CAL_COLS) extraVars[c] = (r[c] !== null && r[c] !== undefined) ? Number(Number(r[c]).toFixed(1)) : null;
            for (const m of MOT_COLS) extraVars[m] = (r[m] !== null && r[m] !== undefined) ? Number(Number(r[m]).toFixed(1)) : null;
            for (const em of EMO_COLS) extraVars[em] = (r[em] !== null && r[em] !== undefined) ? Number(Number(r[em]).toFixed(1)) : null;

            return {
                entidad: rowKey,
                ...(isHier ? { empresa: r.emp_key, ejecutivo: r.eje_key, contacto: r.cont_key } : {}),
                gestiones: gest,
                ci: Number(r.ci || 0),
                cd: Number(r.cd || 0),
                cp,
                cp_pct: cpPct,
                dur_prom: durProm,
                sustantivas_pct: sustantivasPct,
                calidad,
                nota_justa: notaJusta,
                f1,
                f2,
                f3,
                f4,
                copa,
                riesgo_pct: riesgoPct,
                incumplimiento,
                reclamo,
                insulto,
                equivocado,
                yapago,
                incumplimiento_pct: gest > 0 ? Number(((incumplimiento * 100) / gest).toFixed(2)) : 0,
                reclamo_pct: gest > 0 ? Number(((reclamo * 100) / gest).toFixed(2)) : 0,
                insulto_pct: gest > 0 ? Number(((insulto * 100) / gest).toFixed(2)) : 0,
                equivocado_pct: gest > 0 ? Number(((equivocado * 100) / gest).toFixed(2)) : 0,
                yapago_pct: gest > 0 ? Number(((yapago * 100) / gest).toFixed(2)) : 0,
                motivos_pct: motivosPct,
                top_motivo: topMotVal > 0 ? `${topMot} (${topMotVal.toFixed(1)}%)` : '—',
                contencion_pct: contencionPct,
                postura_colab_pct: posturaColabPct,
                postura_neutra_pct: posturaNeutraPct,
                postura_evasiva_pct: posturaEvasivaPct,
                postura_tensa_pct: posturaTensaPct,
                empatia_pct: empatiaPct,
                balance_neto: balanceNeto,
                ppm_prom: ppm,
                fuera_banda_pct: fueraBandaPct,
                corte_abrupto_pct: corteAbruptoPct,
                ia_auditadas: Number(ia.ia_auditadas || 0),
                ia_nota_prom: Number(ia.ia_nota_prom || 0),
                ia_alertas: iaAlertas,
                ...extraVars,
                alertas,
                alertas_criticas: alertasCriticas,
                alertas_total: alertas.length,
            };
        }).sort((a, b) => (b.alertas_criticas - a.alertas_criticas) || (b.alertas_total - a.alertas_total) || (b.riesgo_pct - a.riesgo_pct) || (a.calidad - b.calidad));

        res.json({ groupBy, total: rows.length, rows });
    } catch (e) {
        console.error('Error en /api/torre-control/matriz:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

module.exports = router;
