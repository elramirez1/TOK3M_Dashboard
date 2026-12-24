const express = require('express');
const fs = require('fs');
const router = express.Router();

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const BANDS_META = [
    { id: 'lento', segmento: 'Lento', rango: '< 100 PPM', orden: 1 },
    { id: 'pausado', segmento: 'Pausado', rango: '100 – 129 PPM', orden: 2 },
    { id: 'optimo', segmento: 'Óptimo', rango: '130 – 165 PPM', orden: 3 },
    { id: 'rapido', segmento: 'Rápido', rango: '166 – 200 PPM', orden: 4 },
    { id: 'acelerado', segmento: 'Acelerado', rango: '> 200 PPM', orden: 5 }
];

const round1 = (v) => Math.round(parseFloat(v || 0) * 10) / 10;
const VALID_PPM = 'PPM > 0 AND PPM < 400';

const BAND_ID_SQL = `
    CASE
        WHEN PPM <= 0 OR PPM >= 400 OR PPM IS NULL THEN 'invalido'
        WHEN PPM < 100 THEN 'lento'
        WHEN PPM < 130 THEN 'pausado'
        WHEN PPM <= 165 THEN 'optimo'
        WHEN PPM <= 200 THEN 'rapido'
        ELSE 'acelerado'
    END
`;

const RAW_AGG_COLS_SQL = `
    COUNT(*) as n,
    SUM(CASE WHEN ${VALID_PPM} THEN PPM ELSE 0 END) as sum_ppm,
    SUM(CASE WHEN ${VALID_PPM} THEN 1 ELSE 0 END) as n_valid,
    SUM(COALESCE(DUR, 0)) as sum_dur,
    SUM(CASE WHEN DUR > 0 THEN 1 ELSE 0 END) as n_dur,
    SUM(COALESCE([CONTEO PALABRAS], 0)) as sum_pal,
    SUM(CASE WHEN [CONTEO PALABRAS] > 0 THEN 1 ELSE 0 END) as n_pal,
    SUM(COALESCE(EVALUACION, 0)) as sum_eval,
    SUM(CASE WHEN EVALUACION IS NOT NULL THEN 1 ELSE 0 END) as n_eval,
    SUM(COALESCE(COPA, 0)) as sum_copa,
    SUM(COALESCE(ES_CORTE_ABRUPTO, 0)) as sum_corte
`;

const PRE_AGG_COLS_SQL = `
    SUM(n) as n,
    SUM(sum_ppm) as sum_ppm,
    SUM(n_valid) as n_valid,
    SUM(sum_dur) as sum_dur,
    SUM(n_dur) as n_dur,
    SUM(sum_pal) as sum_pal,
    SUM(n_pal) as n_pal,
    SUM(sum_eval) as sum_eval,
    SUM(n_eval) as n_eval,
    SUM(sum_copa) as sum_copa,
    SUM(sum_corte) as sum_corte
`;

function buildMasterFilters(query) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query;
    const f = [];
    if (inicio && fin && inicio !== '' && fin !== '') {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const fFin = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(fFin)) f.push(`ymd BETWEEN ${i} AND ${fFin}`);
    }
    if (empresas && empresas !== 'null') f.push(`empresa = ANY(string_to_array('${empresas}', ','))`);
    if (ejecutivos && ejecutivos !== 'null') f.push(`nombre_ejecutivo = ANY(string_to_array('${ejecutivos}', ','))`);
    if (contactos && contactos !== 'null') f.push(`codigo_contacto = ANY(string_to_array('${contactos}', ','))`);
    return f.length > 0 ? `WHERE ${f.join(' AND ')}` : '';
}

function buildSqlFilter(query, cols, minDur = 0, useSubstFlag = false) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query;
    const whereParts = [];
    const params = [];
    if (inicio && fin && inicio !== '' && fin !== '') {
        whereParts.push(`${cols.ymd} BETWEEN ? AND ?`);
        params.push(parseInt(String(inicio).replace(/-/g, ''), 10), parseInt(String(fin).replace(/-/g, ''), 10));
    }
    if (empresas && empresas !== 'null') {
        const arr = String(empresas).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`${cols.emp} IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (ejecutivos && ejecutivos !== 'null') {
        const arr = String(ejecutivos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`${cols.eje} IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (contactos && contactos !== 'null') {
        const arr = String(contactos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { whereParts.push(`${cols.con} IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (minDur > 0) {
        if (useSubstFlag) {
            whereParts.push('es_sustantiva = 1');
        } else {
            whereParts.push('COALESCE(DUR, 0) >= ?');
            params.push(minDur);
        }
    }
    return {
        whereSql: whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '',
        params
    };
}

function querySqliteAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function querySqliteGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

function makeEmptyBucket(extra = {}) {
    return {
        ...extra,
        n: 0, n_valid: 0, sum_ppm: 0,
        sum_dur: 0, n_dur: 0, sum_pal: 0, n_pal: 0,
        sum_eval: 0, n_eval: 0, sum_copa: 0, sum_corte: 0,
        lento: 0, pausado: 0, optimo: 0, rapido: 0, acelerado: 0
    };
}

function addRowToBucket(b, r) {
    const n = Number(r.n || 0);
    const nValid = Number(r.n_valid || 0);
    b.n += n;
    b.n_valid += nValid;
    b.sum_ppm += Number(r.sum_ppm || 0);
    b.sum_dur += Number(r.sum_dur || 0);
    b.n_dur += Number(r.n_dur || 0);
    b.sum_pal += Number(r.sum_pal || 0);
    b.n_pal += Number(r.n_pal || 0);
    b.sum_eval += Number(r.sum_eval || 0);
    b.n_eval += Number(r.n_eval || 0);
    b.sum_copa += Number(r.sum_copa || 0);
    b.sum_corte += Number(r.sum_corte || 0);
    if (r.banda && r.banda !== 'invalido' && b[r.banda] !== undefined) {
        b[r.banda] += nValid;
    }
}

function finalizeGroupRow(b, nameKey, nameVal) {
    const n = b.n || 0;
    const nv = b.n_valid || 0;
    return {
        [nameKey]: nameVal,
        total_gestiones: n,
        validas: nv,
        PPM: nv > 0 ? round1(b.sum_ppm / nv) : 0,
        dur_avg: b.n_dur > 0 ? round1(b.sum_dur / b.n_dur) : 0,
        palabras_avg: b.n_pal > 0 ? Math.round(b.sum_pal / b.n_pal) : 0,
        pct_lento: nv > 0 ? round1((b.lento * 100) / nv) : 0,
        pct_pausado: nv > 0 ? round1((b.pausado * 100) / nv) : 0,
        pct_optimo: nv > 0 ? round1((b.optimo * 100) / nv) : 0,
        pct_rapido: nv > 0 ? round1((b.rapido * 100) / nv) : 0,
        pct_acelerado: nv > 0 ? round1((b.acelerado * 100) / nv) : 0,
        calidad_pct: b.n_eval > 0 ? round1((b.sum_eval * 100) / b.n_eval) : 0,
        copa_pct: n > 0 ? round1((b.sum_copa * 100) / n) : 0,
        corte_pct: n > 0 ? round1((b.sum_corte * 100) / n) : 0
    };
}

async function queryFromSqlite(query) {
    const sqlite3 = require('sqlite3').verbose();
    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    const minDur = Math.max(0, parseInt(query.min_dur || '0', 10) || 0);

    try {
        const hasRpmRow = await querySqliteGet(db, "SELECT 1 as ok FROM sqlite_master WHERE type='table' AND name='resumen_ppm'");
        const canUsePreAgg = Boolean(hasRpmRow && (minDur === 0 || minDur === 30));

        const globalBucket = makeEmptyBucket();
        const bandBuckets = new Map(BANDS_META.map(b => [b.id, makeEmptyBucket()]));
        const dayBuckets = new Map();
        const execBuckets = new Map();
        const empBuckets = new Map();
        const contBuckets = new Map();
        const crossByBand = new Map();

        const rawFilter = buildSqlFilter(
            query,
            { ymd: 'YMD', emp: 'EMPRESA', eje: '[NOMBRE EJECUTIVO]', con: '[CODIGO CONTACTO]' },
            minDur,
            false
        );
        const crossWhere = rawFilter.whereSql
            ? `${rawFilter.whereSql} AND ${VALID_PPM}`
            : `WHERE ${VALID_PPM}`;
        const crossPromise = querySqliteAll(db, `
            SELECT
                ${BAND_ID_SQL} as banda,
                COUNT(*) as n_cross,
                SUM(CASE WHEN COALESCE(INSULTO,0) + COALESCE(RECLAMO,0) + COALESCE(INCUMPLIMIENTO,0) + COALESCE(EQUIVOCADO,0) + COALESCE(YA_PAGO,0) > 0 THEN 1 ELSE 0 END) as sum_riesgo,
                SUM(CASE WHEN COALESCE(ENOJO,0) + COALESCE(SATURACION,0) + COALESCE(EVASION,0) + COALESCE(PREOCUPACION,0) + COALESCE(TRISTEZA,0) + COALESCE(MIEDO,0) > 0 THEN 1 ELSE 0 END) as sum_tension,
                SUM(CASE WHEN COALESCE(COLABORACION,0) + COALESCE(ALIVIO,0) > 0 THEN 1 ELSE 0 END) as sum_positiva,
                SUM(CASE WHEN COALESCE(MOTIVO,0) = 1 THEN 1 ELSE 0 END) as sum_motivo
            FROM TRANSCRIPCION_PROCESADA
            ${crossWhere}
            GROUP BY 1
        `, rawFilter.params).catch(() => []);

        if (canUsePreAgg) {
            const { whereSql, params } = buildSqlFilter(
                query,
                { ymd: 'ymd', emp: 'empresa', eje: 'nombre_ejecutivo', con: 'codigo_contacto' },
                minDur,
                true
            );

            const [dayRows, execRows, empRows, contRows, crossRows] = await Promise.all([
                querySqliteAll(db, `SELECT ymd as k, banda, ${PRE_AGG_COLS_SQL} FROM resumen_ppm ${whereSql} GROUP BY 1, 2`, params),
                querySqliteAll(db, `SELECT nombre_ejecutivo as k, banda, ${PRE_AGG_COLS_SQL} FROM resumen_ppm ${whereSql} GROUP BY 1, 2`, params),
                querySqliteAll(db, `SELECT empresa as k, banda, ${PRE_AGG_COLS_SQL} FROM resumen_ppm ${whereSql} GROUP BY 1, 2`, params),
                querySqliteAll(db, `SELECT codigo_contacto as k, banda, ${PRE_AGG_COLS_SQL} FROM resumen_ppm ${whereSql} GROUP BY 1, 2`, params),
                crossPromise
            ]);
            for (const cr of crossRows) {
                if (cr.banda) crossByBand.set(cr.banda, cr);
            }

            for (const r of dayRows) {
                addRowToBucket(globalBucket, r);
                if (bandBuckets.has(r.banda)) addRowToBucket(bandBuckets.get(r.banda), r);
                const dk = String(r.k);
                if (!dayBuckets.has(dk)) dayBuckets.set(dk, makeEmptyBucket());
                addRowToBucket(dayBuckets.get(dk), r);
            }
            for (const r of execRows) {
                const ek = r.k || 'DESCONOCIDO';
                if (!execBuckets.has(ek)) execBuckets.set(ek, makeEmptyBucket());
                addRowToBucket(execBuckets.get(ek), r);
            }
            for (const r of empRows) {
                const mk = r.k || 'SIN CARTERA';
                if (!empBuckets.has(mk)) empBuckets.set(mk, makeEmptyBucket());
                addRowToBucket(empBuckets.get(mk), r);
            }
            for (const r of contRows) {
                const ck = r.k || 'OTRO';
                if (!contBuckets.has(ck)) contBuckets.set(ck, makeEmptyBucket());
                addRowToBucket(contBuckets.get(ck), r);
            }
        } else {
            const { whereSql, params } = buildSqlFilter(
                query,
                { ymd: 'YMD', emp: 'EMPRESA', eje: '[NOMBRE EJECUTIVO]', con: '[CODIGO CONTACTO]' },
                minDur,
                false
            );

            if (whereSql) {
                const rows = await querySqliteAll(db, `
                    SELECT
                        YMD as ymd, EMPRESA as emp, [NOMBRE EJECUTIVO] as ejec, [CODIGO CONTACTO] as cc,
                        ${BAND_ID_SQL} as banda, ${RAW_AGG_COLS_SQL}
                    FROM TRANSCRIPCION_PROCESADA
                    ${whereSql}
                    GROUP BY 1, 2, 3, 4, 5
                `, params);

                for (const r of rows) {
                    addRowToBucket(globalBucket, r);
                    if (bandBuckets.has(r.banda)) addRowToBucket(bandBuckets.get(r.banda), r);
                    const dk = String(r.ymd);
                    if (!dayBuckets.has(dk)) dayBuckets.set(dk, makeEmptyBucket());
                    addRowToBucket(dayBuckets.get(dk), r);
                    const ek = r.ejec || 'DESCONOCIDO';
                    if (!execBuckets.has(ek)) execBuckets.set(ek, makeEmptyBucket());
                    addRowToBucket(execBuckets.get(ek), r);
                    const mk = r.emp || 'SIN CARTERA';
                    if (!empBuckets.has(mk)) empBuckets.set(mk, makeEmptyBucket());
                    addRowToBucket(empBuckets.get(mk), r);
                    const ck = r.cc || 'OTRO';
                    if (!contBuckets.has(ck)) contBuckets.set(ck, makeEmptyBucket());
                    addRowToBucket(contBuckets.get(ck), r);
                }
            } else {
                const [dayRows, execRows, empRows, contRows] = await Promise.all([
                    querySqliteAll(db, `SELECT YMD as k, ${BAND_ID_SQL} as banda, ${RAW_AGG_COLS_SQL} FROM TRANSCRIPCION_PROCESADA GROUP BY 1, 2`),
                    querySqliteAll(db, `SELECT [NOMBRE EJECUTIVO] as k, ${BAND_ID_SQL} as banda, ${RAW_AGG_COLS_SQL} FROM TRANSCRIPCION_PROCESADA GROUP BY 1, 2`),
                    querySqliteAll(db, `SELECT EMPRESA as k, ${BAND_ID_SQL} as banda, ${RAW_AGG_COLS_SQL} FROM TRANSCRIPCION_PROCESADA GROUP BY 1, 2`),
                    querySqliteAll(db, `SELECT [CODIGO CONTACTO] as k, ${BAND_ID_SQL} as banda, ${RAW_AGG_COLS_SQL} FROM TRANSCRIPCION_PROCESADA GROUP BY 1, 2`)
                ]);

                for (const r of dayRows) {
                    addRowToBucket(globalBucket, r);
                    if (bandBuckets.has(r.banda)) addRowToBucket(bandBuckets.get(r.banda), r);
                    const dk = String(r.k);
                    if (!dayBuckets.has(dk)) dayBuckets.set(dk, makeEmptyBucket());
                    addRowToBucket(dayBuckets.get(dk), r);
                }
                for (const r of execRows) {
                    const ek = r.k || 'DESCONOCIDO';
                    if (!execBuckets.has(ek)) execBuckets.set(ek, makeEmptyBucket());
                    addRowToBucket(execBuckets.get(ek), r);
                }
                for (const r of empRows) {
                    const mk = r.k || 'SIN CARTERA';
                    if (!empBuckets.has(mk)) empBuckets.set(mk, makeEmptyBucket());
                    addRowToBucket(empBuckets.get(mk), r);
                }
                for (const r of contRows) {
                    const ck = r.k || 'OTRO';
                    if (!contBuckets.has(ck)) contBuckets.set(ck, makeEmptyBucket());
                    addRowToBucket(contBuckets.get(ck), r);
                }
            }
            const crossRows = await crossPromise;
            for (const cr of crossRows) {
                if (cr.banda) crossByBand.set(cr.banda, cr);
            }
        }

        const totalValidas = globalBucket.n_valid;
        const totalCasos = globalBucket.n;

        const segmentos = BANDS_META.map(b => {
            const bk = bandBuckets.get(b.id);
            const cr = crossByBand.get(b.id);
            const nc = Number(cr?.n_cross || 0);
            return {
                id: b.id,
                segmento: b.segmento,
                rango: b.rango,
                orden: b.orden,
                cantidad: bk.n_valid,
                pct: totalValidas > 0 ? round1((bk.n_valid * 100) / totalValidas) : 0,
                ppm_avg: bk.n_valid > 0 ? round1(bk.sum_ppm / bk.n_valid) : 0,
                dur_avg: bk.n_dur > 0 ? round1(bk.sum_dur / bk.n_dur) : 0,
                calidad_pct: bk.n_eval > 0 ? round1((bk.sum_eval * 100) / bk.n_eval) : 0,
                copa_pct: bk.n > 0 ? round1((bk.sum_copa * 100) / bk.n) : 0,
                corte_pct: bk.n > 0 ? round1((bk.sum_corte * 100) / bk.n) : 0,
                riesgo_pct: nc > 0 ? round1((Number(cr.sum_riesgo || 0) * 100) / nc) : null,
                tension_pct: nc > 0 ? round1((Number(cr.sum_tension || 0) * 100) / nc) : null,
                positiva_pct: nc > 0 ? round1((Number(cr.sum_positiva || 0) * 100) / nc) : null,
                motivo_pct: nc > 0 ? round1((Number(cr.sum_motivo || 0) * 100) / nc) : null
            };
        });

        const optBand = segmentos.find(s => s.id === 'optimo') || {};
        const lentoCnt = globalBucket.lento + globalBucket.pausado;
        const rapidoCnt = globalBucket.rapido + globalBucket.acelerado;

        const evolucion = Array.from(dayBuckets.entries())
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([fecha, bk]) => ({
                FECHA: fecha,
                total_gestiones: bk.n,
                PPM: bk.n_valid > 0 ? round1(bk.sum_ppm / bk.n_valid) : 0,
                PCT_OPTIMO: bk.n_valid > 0 ? round1((bk.optimo * 100) / bk.n_valid) : 0,
                PCT_LENTO: bk.n_valid > 0 ? round1(((bk.lento + bk.pausado) * 100) / bk.n_valid) : 0,
                PCT_RAPIDO: bk.n_valid > 0 ? round1(((bk.rapido + bk.acelerado) * 100) / bk.n_valid) : 0,
                CALIDAD: bk.n_eval > 0 ? round1((bk.sum_eval * 100) / bk.n_eval) : 0,
                COPA: bk.n > 0 ? round1((bk.sum_copa * 100) / bk.n) : 0,
                CORTE: bk.n > 0 ? round1((bk.sum_corte * 100) / bk.n) : 0
            }));

        const por_ejecutivo = Array.from(execBuckets.entries())
            .map(([name, bk]) => finalizeGroupRow(bk, 'NOMBRE_EJECUTIVO', name))
            .sort((a, b) => (b.pct_optimo - a.pct_optimo) || (b.total_gestiones - a.total_gestiones));

        const por_empresa = Array.from(empBuckets.entries())
            .map(([name, bk]) => finalizeGroupRow(bk, 'EMPRESA', name))
            .sort((a, b) => (b.pct_optimo - a.pct_optimo) || (b.total_gestiones - a.total_gestiones));

        const por_contacto = Array.from(contBuckets.entries())
            .map(([cc, bk]) => ({
                codigo_contacto: cc,
                total_gestiones: bk.n,
                pct_total: totalCasos > 0 ? round1((bk.n * 100) / totalCasos) : 0,
                ppm_avg: bk.n_valid > 0 ? round1(bk.sum_ppm / bk.n_valid) : 0,
                dur_avg: bk.n_dur > 0 ? round1(bk.sum_dur / bk.n_dur) : 0,
                palabras_avg: bk.n_pal > 0 ? Math.round(bk.sum_pal / bk.n_pal) : 0,
                pct_optimo: bk.n_valid > 0 ? round1((bk.optimo * 100) / bk.n_valid) : 0,
                calidad_pct: bk.n_eval > 0 ? round1((bk.sum_eval * 100) / bk.n_eval) : 0,
                copa_pct: bk.n > 0 ? round1((bk.sum_copa * 100) / bk.n) : 0,
                corte_pct: bk.n > 0 ? round1((bk.sum_corte * 100) / bk.n) : 0
            }))
            .sort((a, b) => b.total_gestiones - a.total_gestiones);

        return {
            stats: {
                fuente: canUsePreAgg ? 'resumen_ppm' : 'llamada',
                min_dur: minDur,
                ppm_avg: totalValidas > 0 ? round1(globalBucket.sum_ppm / totalValidas) : 0,
                pct_optimo: totalValidas > 0 ? round1((globalBucket.optimo * 100) / totalValidas) : 0,
                pct_lento: totalValidas > 0 ? round1((lentoCnt * 100) / totalValidas) : 0,
                pct_rapido: totalValidas > 0 ? round1((rapidoCnt * 100) / totalValidas) : 0,
                pct_optimo_range: '130–165',
                total_casos: totalCasos,
                total_validas: totalValidas,
                sin_lectura: Math.max(0, totalCasos - totalValidas),
                dias_count: dayBuckets.size,
                ejecutivos_count: execBuckets.size,
                carteras_count: empBuckets.size,
                casos_cp: contBuckets.get('CP')?.n || 0,
                casos_cd: contBuckets.get('CD')?.n || 0,
                casos_ci: contBuckets.get('CI')?.n || 0,
                duracion_total_seg: Math.round(globalBucket.sum_dur),
                duracion_promedio_seg: globalBucket.n_dur > 0 ? round1(globalBucket.sum_dur / globalBucket.n_dur) : 0,
                palabras_promedio: globalBucket.n_pal > 0 ? Math.round(globalBucket.sum_pal / globalBucket.n_pal) : 0,
                corte_pct: totalCasos > 0 ? round1((globalBucket.sum_corte * 100) / totalCasos) : 0,
                calidad_avg: globalBucket.n_eval > 0 ? round1((globalBucket.sum_eval * 100) / globalBucket.n_eval) : 0,
                copa_avg: totalCasos > 0 ? round1((globalBucket.sum_copa * 100) / totalCasos) : 0,
                optimo_calidad_pct: round1(optBand.calidad_pct),
                optimo_copa_pct: round1(optBand.copa_pct),
                optimo_corte_pct: round1(optBand.corte_pct)
            },
            evolucion,
            segmentos,
            por_ejecutivo,
            por_empresa,
            por_contacto
        };
    } finally {
        db.close();
    }
}

async function queryFromMaster(pool, query) {
    const where = buildMasterFilters(query);
    const validWhere = where ? `${where} AND "PPM_PROMEDIO" > 0` : 'WHERE "PPM_PROMEDIO" > 0';
    const minDur = Math.max(0, parseInt(query.min_dur || '0', 10) || 0);

    const [resStats, resEvolucion, resEjecutivos, resEmpresas, resSegmentos, resContactos] = await Promise.all([
        pool.query(`
            SELECT
                SUM(total_gestiones) as total_casos,
                COUNT(DISTINCT ymd) as dias_count,
                COUNT(DISTINCT nombre_ejecutivo) as ejecutivos_count,
                COUNT(DISTINCT empresa) as carteras_count,
                SUM(CASE WHEN codigo_contacto = 'CP' THEN total_gestiones ELSE 0 END) as casos_cp,
                SUM(CASE WHEN codigo_contacto = 'CD' THEN total_gestiones ELSE 0 END) as casos_cd,
                SUM(CASE WHEN codigo_contacto = 'CI' THEN total_gestiones ELSE 0 END) as casos_ci,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as ppm_avg,
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as calidad_avg,
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as copa_avg
            FROM resumen_maestro
            ${where}
        `),
        pool.query(`
            SELECT
                ymd::text as "FECHA",
                SUM(total_gestiones) as total_gestiones,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as "PPM",
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "CALIDAD",
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "COPA"
            FROM resumen_maestro
            ${where}
            GROUP BY ymd
            ORDER BY ymd
        `),
        pool.query(`
            SELECT
                nombre_ejecutivo as "NOMBRE_EJECUTIVO",
                SUM(total_gestiones) as total_gestiones,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as "PPM",
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as calidad_pct,
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as copa_pct
            FROM resumen_maestro
            ${where}
            GROUP BY nombre_ejecutivo
        `),
        pool.query(`
            SELECT
                empresa as "EMPRESA",
                SUM(total_gestiones) as total_gestiones,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as "PPM",
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as calidad_pct,
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as copa_pct
            FROM resumen_maestro
            ${where}
            GROUP BY empresa
        `),
        pool.query(`
            SELECT
                CASE
                    WHEN "PPM_PROMEDIO" < 100 THEN 'Lento'
                    WHEN "PPM_PROMEDIO" < 130 THEN 'Pausado'
                    WHEN "PPM_PROMEDIO" <= 165 THEN 'Óptimo'
                    WHEN "PPM_PROMEDIO" <= 200 THEN 'Rápido'
                    ELSE 'Acelerado'
                END as "segmento",
                SUM(total_gestiones)::int as "cantidad",
                (SUM("PPM_PROMEDIO" * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as ppm_avg,
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as calidad_pct,
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as copa_pct
            FROM resumen_maestro
            ${validWhere}
            GROUP BY 1
        `),
        pool.query(`
            SELECT
                codigo_contacto,
                SUM(total_gestiones)::int as total_gestiones,
                (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * total_gestiones ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN total_gestiones ELSE 0 END), 0)) as ppm_avg,
                (SUM(COALESCE("FINAL", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as calidad_pct,
                (SUM(COALESCE("COPA", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as copa_pct
            FROM resumen_maestro
            ${where}
            GROUP BY codigo_contacto
        `)
    ]);

    const st = resStats.rows?.[0] || {};
    const totalCasos = Number(st.total_casos || 0);
    const segMap = new Map((resSegmentos.rows || []).map(r => [r.segmento, r]));
    const totalSeg = (resSegmentos.rows || []).reduce((acc, r) => acc + Number(r.cantidad || 0), 0);

    const segmentos = BANDS_META.map(b => {
        const s = segMap.get(b.segmento) || {};
        const cant = Number(s.cantidad || 0);
        return {
            id: b.id,
            segmento: b.segmento,
            rango: b.rango,
            orden: b.orden,
            cantidad: cant,
            pct: totalSeg > 0 ? round1((cant * 100) / totalSeg) : 0,
            ppm_avg: round1(s.ppm_avg),
            dur_avg: null,
            calidad_pct: round1(s.calidad_pct),
            copa_pct: round1(s.copa_pct),
            corte_pct: null,
            riesgo_pct: null,
            tension_pct: null,
            positiva_pct: null,
            motivo_pct: null
        };
    });

    const optSeg = segmentos.find(s => s.id === 'optimo') || {};
    const lentoSeg = segmentos.filter(s => s.id === 'lento' || s.id === 'pausado').reduce((a, s) => a + s.pct, 0);
    const rapidoSeg = segmentos.filter(s => s.id === 'rapido' || s.id === 'acelerado').reduce((a, s) => a + s.pct, 0);

    return {
        stats: {
            fuente: 'maestro',
            min_dur: minDur,
            ppm_avg: round1(st.ppm_avg),
            pct_optimo: round1(optSeg.pct),
            pct_lento: round1(lentoSeg),
            pct_rapido: round1(rapidoSeg),
            pct_optimo_range: '130–165',
            total_casos: totalCasos,
            total_validas: totalSeg,
            sin_lectura: Math.max(0, totalCasos - totalSeg),
            dias_count: Number(st.dias_count || 0),
            ejecutivos_count: Number(st.ejecutivos_count || 0),
            carteras_count: Number(st.carteras_count || 0),
            casos_cp: Number(st.casos_cp || 0),
            casos_cd: Number(st.casos_cd || 0),
            casos_ci: Number(st.casos_ci || 0),
            duracion_total_seg: null,
            duracion_promedio_seg: null,
            palabras_promedio: null,
            corte_pct: null,
            calidad_avg: round1(st.calidad_avg),
            copa_avg: round1(st.copa_avg),
            optimo_calidad_pct: round1(optSeg.calidad_pct),
            optimo_copa_pct: round1(optSeg.copa_pct),
            optimo_corte_pct: null
        },
        evolucion: (resEvolucion.rows || []).map(r => ({
            FECHA: r.FECHA,
            total_gestiones: Number(r.total_gestiones || 0),
            PPM: round1(r.PPM),
            CALIDAD: round1(r.CALIDAD),
            COPA: round1(r.COPA)
        })),
        segmentos,
        por_ejecutivo: (resEjecutivos.rows || []).map(e => ({
            NOMBRE_EJECUTIVO: e.NOMBRE_EJECUTIVO,
            total_gestiones: Number(e.total_gestiones || 0),
            PPM: round1(e.PPM),
            calidad_pct: round1(e.calidad_pct),
            copa_pct: round1(e.copa_pct),
            pct_optimo: (Number(e.PPM) >= 130 && Number(e.PPM) <= 165) ? 100 : 0
        })).sort((a, b) => (b.PPM - a.PPM)),
        por_empresa: (resEmpresas.rows || []).map(em => ({
            EMPRESA: em.EMPRESA,
            total_gestiones: Number(em.total_gestiones || 0),
            PPM: round1(em.PPM),
            calidad_pct: round1(em.calidad_pct),
            copa_pct: round1(em.copa_pct)
        })).sort((a, b) => (b.PPM - a.PPM)),
        por_contacto: (resContactos.rows || []).map(c => ({
            codigo_contacto: c.codigo_contacto,
            total_gestiones: Number(c.total_gestiones || 0),
            pct_total: totalCasos > 0 ? round1((Number(c.total_gestiones || 0) * 100) / totalCasos) : 0,
            ppm_avg: round1(c.ppm_avg),
            dur_avg: null,
            palabras_avg: null,
            pct_optimo: (Number(c.ppm_avg) >= 130 && Number(c.ppm_avg) <= 165) ? 100 : 0,
            calidad_pct: round1(c.calidad_pct),
            copa_pct: round1(c.copa_pct),
            corte_pct: null
        })).sort((a, b) => b.total_gestiones - a.total_gestiones)
    };
}

router.get('/data', async (req, res) => {
    try {
        if (fs.existsSync(DB_PATH)) {
            const payload = await queryFromSqlite(req.query);
            return res.json(payload);
        }
        const pool = req.app.get('pool');
        const payload = await queryFromMaster(pool, req.query);
        return res.json(payload);
    } catch (e) {
        console.error('Error en router PPM:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
