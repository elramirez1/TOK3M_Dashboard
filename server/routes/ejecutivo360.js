const express = require('express');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const router = express.Router();
const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const CAL_COLS = [
    'SALUDO', 'PRESENTACION', 'EMPEX', 'GRABADO',
    'TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO', 'ENCARGO',
    'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES',
    'COPA', 'DUDAS', 'CIERRE',
];

const FASES_DEF = [
    { id: '1', name: 'Fase 1: Apertura & Legal', vars: ['SALUDO', 'PRESENTACION', 'EMPEX', 'GRABADO'] },
    { id: '2', name: 'Fase 2: Contacto & Trato', vars: ['TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO', 'ENCARGO'] },
    { id: '3', name: 'Fase 3: Negociación', vars: ['INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES'] },
    { id: '4', name: 'Fase 4: Cierre & Acuerdos', vars: ['COPA', 'DUDAS', 'CIERRE'] },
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

const MOT_COLS = [
    'CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO', 'ENFERMEDAD', 'DESCONOCE',
    'SINIESTRO', 'FUERA PAIS', 'OLVIDO', 'FALLECIDO', 'CATASTROFE', 'NO QUIERE',
];

const RISK_COLS = ['INSULTO', 'RECLAMO', 'INCUMPLIMIENTO', 'EQUIVOCADO', 'YA PAGO'];

const EMO_COLS = [
    'TRISTEZA', 'MIEDO', 'ENOJO', 'ALIVIO', 'PREOCUPACION',
    'COLABORACION', 'SATURACION', 'EVASION', 'EMPATIA_EJEC',
];

const queryAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

const queryGet = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || {}))));

function buildRmWhere(query, includeEjecutivo = true) {
    const { inicio, fin, empresas, ejecutivos, ejecutivo, contactos } = query;
    const parts = [];
    const params = [];

    if (inicio && fin) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const f = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(f)) {
            parts.push('ymd BETWEEN ? AND ?');
            params.push(i, f);
        }
    }
    if (empresas && empresas !== 'null' && empresas !== '') {
        const arr = String(empresas).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`empresa IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    if (contactos && contactos !== 'null' && contactos !== '') {
        const arr = String(contactos).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`codigo_contacto IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    if (includeEjecutivo) {
        const target = ejecutivo || ejecutivos;
        if (target && target !== 'null' && target !== '') {
            const arr = String(target).split(',').map((s) => s.trim()).filter(Boolean);
            if (arr.length === 1) {
                parts.push('nombre_ejecutivo = ?');
                params.push(arr[0]);
            } else if (arr.length > 1) {
                parts.push(`nombre_ejecutivo IN (${arr.map(() => '?').join(',')})`);
                params.push(...arr);
            }
        }
    }
    return {
        whereSql: parts.length ? `WHERE ${parts.join(' AND ')}` : '',
        params,
    };
}

function buildTpWhere(query, extraParts = []) {
    const { inicio, fin, empresas, ejecutivo, contactos } = query;
    const parts = [...extraParts];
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
    if (contactos && contactos !== 'null' && contactos !== '') {
        const arr = String(contactos).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            parts.push(`[CODIGO CONTACTO] IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }
    if (ejecutivo) {
        parts.push('[NOMBRE EJECUTIVO] = ?');
        params.push(ejecutivo);
    }
    return {
        whereSql: parts.length ? `WHERE ${parts.join(' AND ')}` : '',
        params,
    };
}

function buildAggSelect() {
    const calExprs = CAL_COLS.map((c) => {
        const allowed = CONTACT_RULES[c].map((x) => `'${x}'`).join(',');
        return `COALESCE(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN COALESCE(${c}, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN (${allowed}) THEN total_gestiones ELSE 0 END), 0), 0) as "${c}"`;
    });

    const riskExprs = RISK_COLS.map((c) => {
        const col = c.includes(' ') ? `[${c}]` : c;
        return `COALESCE(SUM(COALESCE(${col}, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 0) as "${c}"`;
    });

    const motExprs = MOT_COLS.map((c) => {
        const col = c.includes(' ') ? `[${c}]` : c;
        return `COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(${col}, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0), 0) as "${c}"`;
    });

    const emoExprs = EMO_COLS.map((c) =>
        `COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(${c}, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0), 0) as "${c}"`
    );

    return `
        COALESCE(SUM(total_gestiones), 0) as total_gestiones,
        COALESCE(SUM(CASE WHEN codigo_contacto = 'CI' THEN total_gestiones ELSE 0 END), 0) as ci_cnt,
        COALESCE(SUM(CASE WHEN codigo_contacto = 'CD' THEN total_gestiones ELSE 0 END), 0) as cd_cnt,
        COALESCE(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0) as cp_cnt,
        COALESCE(SUM(COALESCE(FINAL, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 0) as FINAL,
        COALESCE(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 0) as tiene_riesgo_pct,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(tiene_motivo, 0) ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN total_gestiones ELSE 0 END), 0), 0) as tiene_motivo_pct,
        COALESCE(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN PPM_PROMEDIO * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN total_gestiones ELSE 0 END), 0), 0) as ppm_prom,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(POSTURA_COLAB, 0) ELSE 0 END), 0) as postura_colab,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(POSTURA_TENSA, 0) ELSE 0 END), 0) as postura_tensa,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(POSTURA_EVASIVA, 0) ELSE 0 END), 0) as postura_evasiva,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(POSTURA_NEUTRA, 0) ELSE 0 END), 0) as postura_neutra,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(CASOS_TENSION, 0) ELSE 0 END), 0) as casos_tension,
        COALESCE(SUM(CASE WHEN codigo_contacto IN ('CD','CP') THEN COALESCE(CASOS_CONTENIDOS, 0) ELSE 0 END), 0) as casos_contenidos,
        ${calExprs.join(',\n')},
        ${riskExprs.join(',\n')},
        ${motExprs.join(',\n')},
        ${emoExprs.join(',\n')}
    `;
}

// Lista de ejecutivos disponibles con volumen en el rango filtrado
router.get('/ejecutivos', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) return res.json([]);
    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY);
    try {
        const { whereSql, params } = buildRmWhere(req.query, false);
        const rows = await queryAll(
            db,
            `SELECT nombre_ejecutivo as nombre,
                    SUM(total_gestiones) as gestiones,
                    ROUND(SUM(COALESCE(FINAL, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 1) as calidad,
                    ROUND(SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE(COPA, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0), 1) as copa,
                    ROUND(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 2) as riesgo
             FROM resumen_maestro
             ${whereSql ? `${whereSql} AND` : 'WHERE'} nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''
             GROUP BY nombre_ejecutivo
             ORDER BY calidad ASC, gestiones DESC`,
            params
        );
        res.json(rows);
    } catch (e) {
        console.error('Error en /ejecutivo360/ejecutivos:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

// Ficha 360 completa de un ejecutivo seleccionado
router.get('/', async (req, res) => {
    const ejecutivo = String(req.query.ejecutivo || '').trim();
    if (!ejecutivo) return res.status(400).json({ error: 'Debe seleccionar un ejecutivo' });
    if (!fs.existsSync(DB_PATH)) return res.status(503).json({ error: 'SQLite local no disponible' });

    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY);
    try {
        const selSql = buildAggSelect();
        const execWhere = buildRmWhere({ ...req.query, ejecutivo }, true);
        const teamWhere = buildRmWhere(req.query, false);
        const tpWhere = buildTpWhere({ ...req.query, ejecutivo });

        const iaParts = ['nombre_ejecutivo = ?'];
        const iaParams = [ejecutivo];
        if (req.query.inicio && req.query.fin) {
            const i = parseInt(String(req.query.inicio).replace(/-/g, ''), 10);
            const f = parseInt(String(req.query.fin).replace(/-/g, ''), 10);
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
        const iaWhereSql = `WHERE ${iaParts.join(' AND ')}`;

        const iaValidCond = `
            COALESCE(items_fallados, '') != 'Audio breve / Sin contacto efectivo'
            AND LOWER(COALESCE(justificacion_ia, '')) NOT LIKE '%2 frases%'
            AND LOWER(COALESCE(justificacion_ia, '')) NOT LIKE '%coaching directo%'
            AND (COALESCE(nota_calidad_ia, 0) > 0 OR COALESCE(infraccion_ley, 0) = 1)
        `;

        const [
            execAgg,
            teamAgg,
            teamRanking,
            carteras,
            evolucion,
            tpSummary,
            ppmBandas,
            embudoCorte,
            iaSummary,
            iaCasos,
            iaChecklistRows,
        ] = await Promise.all([
            queryGet(db, `SELECT ${selSql} FROM resumen_maestro ${execWhere.whereSql}`, execWhere.params),
            queryGet(db, `SELECT ${selSql} FROM resumen_maestro ${teamWhere.whereSql}`, teamWhere.params),
            queryAll(
                db,
                `SELECT nombre_ejecutivo as nombre,
                        SUM(total_gestiones) as gestiones,
                        ROUND(SUM(COALESCE(FINAL, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 1) as calidad
                 FROM resumen_maestro
                 ${teamWhere.whereSql ? `${teamWhere.whereSql} AND` : 'WHERE'} nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''
                 GROUP BY nombre_ejecutivo
                 ORDER BY calidad DESC`,
                teamWhere.params
            ),
            queryAll(
                db,
                `SELECT empresa,
                        SUM(total_gestiones) as gestiones,
                        ROUND(SUM(COALESCE(FINAL, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 1) as calidad,
                        ROUND(SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE(COPA, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0), 1) as copa,
                        ROUND(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 2) as riesgo,
                        ROUND(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN PPM_PROMEDIO * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN total_gestiones ELSE 0 END), 0), 0) as ppm
                 FROM resumen_maestro
                 ${execWhere.whereSql}
                 GROUP BY empresa
                 ORDER BY gestiones DESC`,
                execWhere.params
            ),
            queryAll(
                db,
                `SELECT ymd as fecha,
                        SUM(total_gestiones) as gestiones,
                        ROUND(SUM(COALESCE(FINAL, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0), 1) as calidad,
                        ROUND(SUM(CASE WHEN codigo_contacto = 'CP' THEN COALESCE(COPA, 0) * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END), 0), 1) as copa,
                        ROUND(SUM(COALESCE(tiene_riesgo, 0)) * 100.0 / NULLIF(SUM(total_gestiones), 0), 2) as riesgo,
                        ROUND(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN PPM_PROMEDIO * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN PPM_PROMEDIO > 0 THEN total_gestiones ELSE 0 END), 0), 0) as ppm
                 FROM resumen_maestro
                 ${execWhere.whereSql}
                 GROUP BY ymd
                 ORDER BY ymd ASC`,
                execWhere.params
            ),
            queryGet(
                db,
                `SELECT COUNT(*) as total_tp,
                        SUM(CASE WHEN COALESCE(DUR, 0) >= 30 THEN 1 ELSE 0 END) as sustantivas_cnt,
                        ROUND(AVG(COALESCE(DUR, 0)), 1) as dur_prom,
                        ROUND(SUM(COALESCE(DUR, 0)), 0) as dur_total,
                        ROUND(AVG(COALESCE(EVALUACION_HASTA_CORTE, EVALUACION)) * 100.0, 1) as nota_justa,
                        ROUND(SUM(CASE WHEN COALESCE(ES_CORTE_ABRUPTO, 0) = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) as corte_abrupto_pct
                 FROM TRANSCRIPCION_PROCESADA
                 ${tpWhere.whereSql}`,
                tpWhere.params
            ),
            queryAll(
                db,
                `SELECT CASE
                            WHEN PPM < 110 THEN '<110 Muy Lento'
                            WHEN PPM < 130 THEN '110-130 Pausado'
                            WHEN PPM <= 165 THEN '130-165 Óptimo'
                            WHEN PPM <= 190 THEN '165-190 Rápido'
                            ELSE '>190 Acelerado'
                        END as banda,
                        COUNT(*) as casos,
                        ROUND(AVG(EVALUACION) * 100.0, 1) as calidad,
                        ROUND(AVG(CASE WHEN [CODIGO CONTACTO] = 'CP' THEN COPA END) * 100.0, 1) as copa
                 FROM TRANSCRIPCION_PROCESADA
                 ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} PPM > 0
                 GROUP BY banda`,
                tpWhere.params
            ),
            queryAll(
                db,
                `SELECT COALESCE(FASE_CORTE, 'SIN_DATO') as fase,
                        COUNT(*) as total,
                        ROUND(AVG(DUR), 1) as dur_prom,
                        ROUND(AVG(EVALUACION) * 100.0, 1) as nota_tradicional,
                        ROUND(AVG(COALESCE(EVALUACION_HASTA_CORTE, EVALUACION)) * 100.0, 1) as nota_justa
                 FROM TRANSCRIPCION_PROCESADA
                 ${tpWhere.whereSql ? `${tpWhere.whereSql} AND` : 'WHERE'} FASE_CORTE IS NOT NULL
                 GROUP BY FASE_CORTE
                 ORDER BY FASE_CORTE ASC`,
                tpWhere.params
            ),
            queryGet(
                db,
                `SELECT COUNT(*) as auditadas,
                        ROUND(AVG(nota_calidad_ia), 1) as nota_ia_prom,
                        SUM(CASE WHEN UPPER(COALESCE(estado_acuerdo, '')) LIKE '%COMPROMISO%' OR UPPER(COALESCE(estado_acuerdo, '')) LIKE '%ACUERDO%' AND UPPER(COALESCE(estado_acuerdo, '')) NOT LIKE '%NO_ACUERDO%' THEN 1 ELSE 0 END) as acuerdos,
                        SUM(CASE WHEN infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%') THEN 1 ELSE 0 END) as alertas_ia,
                        SUM(CASE WHEN modelo_ia = 'qwen2.5:7b' THEN 1 ELSE 0 END) as count_7b
                 FROM TRANSCRIPCION_IA
                 ${iaWhereSql}
                   AND ${iaValidCond}`,
                iaParams
            ).catch((e) => {
                console.error('Error iaSummary:', e.message);
                return { auditadas: 0, nota_ia_prom: 0, acuerdos: 0, alertas_ia: 0, count_7b: 0 };
            }),
            queryAll(
                db,
                `SELECT rowid_transcripcion as id,
                        fecha_gestion,
                        empresa,
                        codigo_contacto,
                        modelo_ia,
                        nota_calidad_ia,
                        estado_acuerdo as estado_negociacion,
                        tipo_riesgo,
                        infraccion_ley,
                        postura_cliente,
                        resumen_ejecutivo,
                        justificacion_ia as coaching_accionable,
                        observacion_compliance,
                        items_fallados
                 FROM TRANSCRIPCION_IA
                 ${iaWhereSql}
                   AND ${iaValidCond}
                   AND COALESCE(justificacion_ia, '') != COALESCE(resumen_ejecutivo, '')
                   AND LENGTH(COALESCE(justificacion_ia, '')) > 35
                 ORDER BY (modelo_ia = 'qwen2.5:7b') DESC,
                          (infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%')) DESC,
                          (LENGTH(COALESCE(items_fallados, '')) > 0) DESC,
                          fecha_gestion DESC,
                          rowid_transcripcion DESC
                 LIMIT 6`,
                iaParams
            ).catch((e) => {
                console.error('Error iaCasos:', e.message);
                return [];
            }),
            queryAll(
                db,
                `SELECT checklist_json
                 FROM TRANSCRIPCION_IA
                 ${iaWhereSql}
                   AND ${iaValidCond}
                   AND checklist_json IS NOT NULL`,
                iaParams
            ).catch(() => []),
        ]);

        const IA_KEYS = [
            ['p1', 'saludo_y_presentacion'],
            ['p2', 'identificacion_interlocutor'],
            ['p3', 'aviso_llamada_grabada'],
            ['p4', 'informacion_deuda_y_empresa'],
            ['p5', 'indagacion_motivo_no_pago'],
            ['p6', 'oferta_y_canales_pago'],
            ['p7', 'cierre_formal_y_compromiso'],
        ];
        const iaCounts = Object.fromEntries(IA_KEYS.map(([p]) => [p, { ok: 0, tot: 0 }]));
        for (const r of iaChecklistRows || []) {
            try {
                const chk = typeof r.checklist_json === 'string' ? JSON.parse(r.checklist_json) : r.checklist_json;
                if (!chk || typeof chk !== 'object') continue;
                for (const [pKey, jsonKey] of IA_KEYS) {
                    const entry = chk[jsonKey];
                    if (entry && typeof entry.cumple === 'boolean') {
                        iaCounts[pKey].tot += 1;
                        if (entry.cumple) iaCounts[pKey].ok += 1;
                    }
                }
            } catch {
                // ignore malformed row
            }
        }
        const iaSummaryFull = {
            ...iaSummary,
            ...Object.fromEntries(
                IA_KEYS.map(([p]) => [
                    p,
                    iaCounts[p].tot > 0 ? Number(((iaCounts[p].ok * 100) / iaCounts[p].tot).toFixed(1)) : 0,
                ])
            ),
        };

        const rankCalIdx = teamRanking.findIndex((r) => r.nombre === ejecutivo);
        const byVol = [...teamRanking].sort((a, b) => Number(b.gestiones) - Number(a.gestiones));
        const rankVolIdx = byVol.findIndex((r) => r.nombre === ejecutivo);

        const execContencion = execAgg.casos_tension > 0 ? Number(((execAgg.casos_contenidos * 100.0) / execAgg.casos_tension).toFixed(1)) : null;
        const teamContencion = teamAgg.casos_tension > 0 ? Number(((teamAgg.casos_contenidos * 100.0) / teamAgg.casos_tension).toFixed(1)) : null;

        const calidad16 = CAL_COLS.map((k) => {
            const val = Number(Number(execAgg[k] || 0).toFixed(1));
            const team = Number(Number(teamAgg[k] || 0).toFixed(1));
            return { key: k, exec: val, team, diff: Number((val - team).toFixed(1)) };
        });

        const calMap = new Map(calidad16.map((c) => [c.key, c]));
        const fases = FASES_DEF.map((f) => {
            const items = f.vars.map((v) => calMap.get(v)).filter(Boolean);
            const execAvg = items.length ? Number((items.reduce((s, x) => s + x.exec, 0) / items.length).toFixed(1)) : 0;
            const teamAvg = items.length ? Number((items.reduce((s, x) => s + x.team, 0) / items.length).toFixed(1)) : 0;
            return {
                id: f.id,
                name: f.name,
                exec: execAvg,
                team: teamAvg,
                diff: Number((execAvg - teamAvg).toFixed(1)),
            };
        });

        const riesgo = RISK_COLS.map((k) => {
            const exec = Number(Number(execAgg[k] || 0).toFixed(2));
            const team = Number(Number(teamAgg[k] || 0).toFixed(2));
            return { key: k, exec, team, diff: Number((exec - team).toFixed(2)) };
        });

        const motivos = MOT_COLS.map((k) => {
            const exec = Number(Number(execAgg[k] || 0).toFixed(1));
            const team = Number(Number(teamAgg[k] || 0).toFixed(1));
            return { key: k, exec, team, diff: Number((exec - team).toFixed(1)) };
        }).sort((a, b) => b.exec - a.exec);

        const emocional = EMO_COLS.map((k) => {
            const exec = Number(Number(execAgg[k] || 0).toFixed(1));
            const team = Number(Number(teamAgg[k] || 0).toFixed(1));
            return { key: k, exec, team, diff: Number((exec - team).toFixed(1)) };
        });

        const emoMap = new Map(emocional.map((e) => [e.key, e.exec]));
        const balanceNeto = Number(
            ((emoMap.get('ALIVIO') || 0) + (emoMap.get('COLABORACION') || 0) -
            ((emoMap.get('PREOCUPACION') || 0) + (emoMap.get('SATURACION') || 0) + (emoMap.get('ENOJO') || 0) + (emoMap.get('TRISTEZA') || 0) + (emoMap.get('MIEDO') || 0))).toFixed(1)
        );

        const postTotal = Number(execAgg.postura_colab || 0) + Number(execAgg.postura_tensa || 0) + Number(execAgg.postura_evasiva || 0) + Number(execAgg.postura_neutra || 0);
        const posturas = [
            { key: 'COLABORATIVO', count: Number(execAgg.postura_colab || 0), pct: postTotal > 0 ? Number(((execAgg.postura_colab * 100) / postTotal).toFixed(1)) : 0 },
            { key: 'TENSO', count: Number(execAgg.postura_tensa || 0), pct: postTotal > 0 ? Number(((execAgg.postura_tensa * 100) / postTotal).toFixed(1)) : 0 },
            { key: 'EVASIVO', count: Number(execAgg.postura_evasiva || 0), pct: postTotal > 0 ? Number(((execAgg.postura_evasiva * 100) / postTotal).toFixed(1)) : 0 },
            { key: 'NEUTRO', count: Number(execAgg.postura_neutra || 0), pct: postTotal > 0 ? Number(((execAgg.postura_neutra * 100) / postTotal).toFixed(1)) : 0 },
        ];

        const totalTp = Number(tpSummary.total_tp || 0);
        const sustCnt = Number(tpSummary.sustantivas_cnt || 0);

        res.json({
            ejecutivo,
            ranking: {
                calidad_pos: rankCalIdx >= 0 ? rankCalIdx + 1 : null,
                volumen_pos: rankVolIdx >= 0 ? rankVolIdx + 1 : null,
                total_ejecutivos: teamRanking.length,
            },
            kpis: {
                total_gestiones: Number(execAgg.total_gestiones || 0),
                ci: Number(execAgg.ci_cnt || 0),
                cd: Number(execAgg.cd_cnt || 0),
                cp: Number(execAgg.cp_cnt || 0),
                calidad_final: Number(Number(execAgg.FINAL || 0).toFixed(1)),
                calidad_team: Number(Number(teamAgg.FINAL || 0).toFixed(1)),
                copa: Number(Number(execAgg.COPA || 0).toFixed(1)),
                copa_team: Number(Number(teamAgg.COPA || 0).toFixed(1)),
                riesgo_pct: Number(Number(execAgg.tiene_riesgo_pct || 0).toFixed(2)),
                riesgo_team: Number(Number(teamAgg.tiene_riesgo_pct || 0).toFixed(2)),
                motivos_pct: Number(Number(execAgg.tiene_motivo_pct || 0).toFixed(1)),
                motivos_team: Number(Number(teamAgg.tiene_motivo_pct || 0).toFixed(1)),
                ppm_prom: Math.round(Number(execAgg.ppm_prom || 0)),
                ppm_team: Math.round(Number(teamAgg.ppm_prom || 0)),
                dur_prom_seg: Number(tpSummary.dur_prom || 0),
                dur_total_seg: Number(tpSummary.dur_total || 0),
                sustantivas_cnt: sustCnt,
                sustantivas_pct: totalTp > 0 ? Number(((sustCnt * 100) / totalTp).toFixed(1)) : 0,
                nota_justa_pct: Number(tpSummary.nota_justa || 0),
                corte_abrupto_pct: Number(tpSummary.corte_abrupto_pct || 0),
                contencion_pct: execContencion,
                contencion_team: teamContencion,
                casos_tension: Number(execAgg.casos_tension || 0),
                casos_contenidos: Number(execAgg.casos_contenidos || 0),
                empatia_pct: Number(Number(execAgg.EMPATIA_EJEC || 0).toFixed(1)),
                empatia_team: Number(Number(teamAgg.EMPATIA_EJEC || 0).toFixed(1)),
                balance_neto: balanceNeto,
            },
            fases,
            calidad_16: calidad16,
            riesgo,
            motivos,
            emocional,
            posturas,
            ppm_bandas: ppmBandas,
            embudo_corte: embudoCorte,
            carteras,
            evolucion,
            ia_auditoria: {
                summary: iaSummaryFull,
                casos: iaCasos,
            },
        });
    } catch (e) {
        console.error('Error en /ejecutivo360:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

module.exports = router;
