const express = require('express');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { queryEmbudoCorteFromMaster } = require('../utils/corteHelper');
const router = express.Router();

const round1 = (v) => Math.round(parseFloat(v || 0) * 10) / 10;
const round2 = (v) => Math.round(parseFloat(v || 0) * 100) / 100;

const AGG_METRICS_SQL = `
    SUM("total_gestiones") as "cantidad",
    SUM(CASE WHEN "codigo_contacto" = 'CP' THEN "total_gestiones" ELSE 0 END) as "casos_cp",
    SUM(CASE WHEN "codigo_contacto" = 'CD' THEN "total_gestiones" ELSE 0 END) as "casos_cd",
    SUM(CASE WHEN "codigo_contacto" = 'CI' THEN "total_gestiones" ELSE 0 END) as "casos_ci",
    (SUM(COALESCE("FINAL", 0) * "total_gestiones") * 1.0 / NULLIF(SUM("total_gestiones"), 0)) as "calidad_pct",
    (SUM(COALESCE("COPA", 0) * "total_gestiones") * 1.0 / NULLIF(SUM("total_gestiones"), 0)) as "copa_pct",
    (SUM(COALESCE("tiene_riesgo", 0)) * 100.0 / NULLIF(SUM("total_gestiones"), 0)) as "riesgo_pct",
    (SUM(COALESCE("tiene_motivo", 0) * "total_gestiones") * 1.0 / NULLIF(SUM("total_gestiones"), 0)) as "motivo_pct",
    (SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "PPM_PROMEDIO" * "total_gestiones" ELSE 0 END) * 1.0 / NULLIF(SUM(CASE WHEN "PPM_PROMEDIO" > 0 THEN "total_gestiones" ELSE 0 END), 0)) as "ppm_avg"
`;

function mapMetricRow(r) {
    const cantidad = Number(r.cantidad || 0);
    const cp = Number(r.casos_cp || 0);
    return {
        ...r,
        cantidad,
        casos_cp: cp,
        casos_cd: Number(r.casos_cd || 0),
        casos_ci: Number(r.casos_ci || 0),
        cp_pct: cantidad > 0 ? round1((cp * 100) / cantidad) : 0,
        calidad_pct: round1(r.calidad_pct),
        copa_pct: round1(r.copa_pct),
        riesgo_pct: round2(r.riesgo_pct),
        motivo_pct: round1(r.motivo_pct),
        ppm_avg: round1(r.ppm_avg)
    };
}

router.get('/graficos', async (req, res) => {
    const pool = req.app.get('pool');
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    const filters = [];

    if (inicio && fin) filters.push(`"ymd" BETWEEN ${inicio.replace(/-/g, '')} AND ${fin.replace(/-/g, '')}`);
    if (empresas && empresas !== 'null') filters.push(`"empresa" = ANY(string_to_array('${empresas}', ','))`);
    if (ejecutivos && ejecutivos !== 'null') filters.push(`"nombre_ejecutivo" = ANY(string_to_array('${ejecutivos}', ','))`);
    if (contactos && contactos !== 'null') filters.push(`"codigo_contacto" = ANY(string_to_array('${contactos}', ','))`);

    const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';

    try {
        const [dia, eje, emp, con, corteMaster] = await Promise.all([
            pool.query(`SELECT "ymd" as "FECHA", ${AGG_METRICS_SQL} FROM "resumen_maestro" ${where} GROUP BY "ymd" ORDER BY "ymd" ASC`),
            pool.query(`SELECT "nombre_ejecutivo" as "NOMBRE_EJECUTIVO", ${AGG_METRICS_SQL} FROM "resumen_maestro" ${where} GROUP BY "nombre_ejecutivo" ORDER BY "cantidad" DESC`),
            pool.query(`SELECT "empresa" as "EMPRESA", ${AGG_METRICS_SQL} FROM "resumen_maestro" ${where} GROUP BY "empresa" ORDER BY "cantidad" DESC`),
            pool.query(`SELECT "codigo_contacto" as "CODIGO_CONTACTO", ${AGG_METRICS_SQL} FROM "resumen_maestro" ${where} GROUP BY "codigo_contacto" ORDER BY "cantidad" DESC`),
            queryEmbudoCorteFromMaster(pool, where).catch(() => ({ total: 0, fases: [] }))
        ]);

        const dbPath = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
        let embudo_corte = corteMaster;
        if ((!embudo_corte || embudo_corte.total === 0) && fs.existsSync(dbPath)) {
            embudo_corte = await new Promise((resolve) => {
                const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (openErr) => {
                    if (openErr) return resolve({ total: 0, fases: [] });
                    const tpParts = ['FASE_CORTE IS NOT NULL'];
                    const tpParams = [];
                    if (inicio && fin) {
                        tpParts.push('YMD BETWEEN ? AND ?');
                        tpParams.push(parseInt(String(inicio).replace(/-/g, ''), 10), parseInt(String(fin).replace(/-/g, ''), 10));
                    }
                    if (empresas && empresas !== 'null') {
                        const arr = String(empresas).split(',').map((s) => s.trim()).filter(Boolean);
                        if (arr.length) { tpParts.push(`EMPRESA IN (${arr.map(() => '?').join(',')})`); tpParams.push(...arr); }
                    }
                    if (ejecutivos && ejecutivos !== 'null') {
                        const arr = String(ejecutivos).split(',').map((s) => s.trim()).filter(Boolean);
                        if (arr.length) { tpParts.push(`[NOMBRE EJECUTIVO] IN (${arr.map(() => '?').join(',')})`); tpParams.push(...arr); }
                    }
                    if (contactos && contactos !== 'null') {
                        const arr = String(contactos).split(',').map((s) => s.trim()).filter(Boolean);
                        if (arr.length) { tpParts.push(`[CODIGO CONTACTO] IN (${arr.map(() => '?').join(',')})`); tpParams.push(...arr); }
                    }
                    db.all(
                        `SELECT FASE_CORTE as fase_corte, COUNT(*) as total, ROUND(AVG(DUR), 1) as duracion_prom_seg
                         FROM TRANSCRIPCION_PROCESADA WHERE ${tpParts.join(' AND ')} GROUP BY FASE_CORTE ORDER BY FASE_CORTE ASC`,
                        tpParams,
                        (err, rows) => {
                            db.close();
                            if (err || !rows?.length) return resolve({ total: 0, fases: [] });
                            const tot = rows.reduce((a, r) => a + Number(r.total || 0), 0);
                            resolve({
                                total: tot,
                                fases: rows.map((r) => ({
                                    fase_corte: r.fase_corte,
                                    total: Number(r.total || 0),
                                    duracion_prom_seg: Number(r.duracion_prom_seg || 0),
                                    porcentaje: tot > 0 ? Number(((Number(r.total || 0) * 100) / tot).toFixed(1)) : 0,
                                })),
                            });
                        }
                    );
                });
            });
        }

        const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

        const por_dia = (dia.rows || []).map(r => {
            const rawYmd = String(r.FECHA || '');
            let fecha_fmt = rawYmd;
            let fecha_corta = rawYmd;
            if (rawYmd.length === 8) {
                const y = rawYmd.substring(0, 4);
                const m = parseInt(rawYmd.substring(4, 6), 10);
                const d = rawYmd.substring(6, 8);
                fecha_fmt = `${y}-${String(m).padStart(2, '0')}-${d}`;
                fecha_corta = `${d} ${mesesCortos[m - 1] || ''}`;
            }
            return {
                ...mapMetricRow(r),
                FECHA: rawYmd,
                fecha_fmt,
                fecha_corta
            };
        });

        const por_ejecutivo = (eje.rows || []).map(mapMetricRow);
        const por_empresa = (emp.rows || []).map(mapMetricRow);
        const por_contacto = (con.rows || []).map(mapMetricRow);

        const total_gestiones = por_dia.reduce((acc, c) => acc + c.cantidad, 0);
        const dias_count = por_dia.length;
        const promedio_diario = dias_count > 0 ? Math.round(total_gestiones / dias_count) : 0;

        let dia_pico = { fecha: '--', fecha_iso: '', cantidad: 0 };
        por_dia.forEach(d => {
            if (d.cantidad > dia_pico.cantidad) {
                dia_pico = { fecha: d.fecha_corta || d.fecha_fmt, fecha_iso: d.fecha_fmt, cantidad: d.cantidad };
            }
        });

        const total_cp = por_dia.reduce((acc, d) => acc + d.casos_cp, 0);
        const total_cd = por_dia.reduce((acc, d) => acc + d.casos_cd, 0);
        const total_ci = por_dia.reduce((acc, d) => acc + d.casos_ci, 0);
        const total_directo = total_cp + total_cd;

        const sumWeighted = (key) => total_gestiones > 0
            ? por_dia.reduce((acc, d) => acc + (d[key] * d.cantidad), 0) / total_gestiones
            : 0;

        const calidad_avg = round1(sumWeighted('calidad_pct'));
        const copa_avg = round1(sumWeighted('copa_pct'));
        const riesgo_pct = round2(sumWeighted('riesgo_pct'));
        const motivo_pct = round1(sumWeighted('motivo_pct'));
        const validPpmCalls = por_dia.reduce((acc, d) => acc + (d.ppm_avg > 0 ? d.cantidad : 0), 0);
        const ppm_avg = validPpmCalls > 0
            ? round1(por_dia.reduce((acc, d) => acc + (d.ppm_avg > 0 ? d.ppm_avg * d.cantidad : 0), 0) / validPpmCalls)
            : 0;

        const tasa_cp = total_gestiones > 0 ? round1((total_cp * 100) / total_gestiones) : 0;
        const conversion_directa = total_directo > 0 ? round1((total_cp * 100) / total_directo) : 0;

        res.json({
            por_dia,
            por_ejecutivo,
            por_empresa,
            por_contacto,
            embudo_corte,
            kpis: {
                total_gestiones,
                dias_count,
                promedio_diario,
                dia_pico,
                casos_cp: total_cp,
                casos_cd: total_cd,
                casos_ci: total_ci,
                tasa_cp: `${tasa_cp.toFixed(1)}%`,
                tasa_contactabilidad: `${tasa_cp.toFixed(1)}%`,
                conversion_directa: `${conversion_directa.toFixed(1)}%`,
                calidad_avg,
                copa_avg,
                riesgo_pct,
                motivo_pct,
                ppm_avg,
                total_ejecutivos: por_ejecutivo.length,
                total_empresas: por_empresa.length
            }
        });
    } catch (e) {
        console.error('Error detallado en router resumen:', e.message);
        res.status(500).json({ error: e.message });
    }
});

router.get('/filtros', async (req, res) => {
    const pool = req.app.get('pool');
    const { inicio, fin, empresas, contactos } = req.query;
    const esc = (v) => String(v || '').replace(/'/g, "''");

    const baseTime = [];
    if (inicio && fin) baseTime.push(`"ymd" BETWEEN ${inicio.replace(/-/g, '')} AND ${fin.replace(/-/g, '')}`);

    const empFilters = [...baseTime];
    const ejeFilters = [...baseTime];
    const conFilters = [...baseTime];

    if (empresas && empresas !== 'null' && empresas !== '') {
        const clause = `"empresa" = ANY(string_to_array('${esc(empresas)}', ','))`;
        ejeFilters.push(clause);
        conFilters.push(clause);
    }
    if (contactos && contactos !== 'null' && contactos !== '') {
        const clause = `"codigo_contacto" = ANY(string_to_array('${esc(contactos)}', ','))`;
        ejeFilters.push(clause);
        empFilters.push(clause);
    }

    const toWhere = (arr) => (arr.length > 0 ? `WHERE ${arr.join(' AND ')}` : '');

    try {
        const [empRes, ejeRes, conRes] = await Promise.all([
            pool.query(`SELECT DISTINCT "empresa" as val FROM "resumen_maestro" ${toWhere(empFilters)} ORDER BY "empresa" ASC`),
            pool.query(`SELECT DISTINCT "nombre_ejecutivo" as val FROM "resumen_maestro" ${toWhere(ejeFilters)} ORDER BY "nombre_ejecutivo" ASC`),
            pool.query(`SELECT DISTINCT "codigo_contacto" as val FROM "resumen_maestro" ${toWhere(conFilters)} ORDER BY "codigo_contacto" ASC`),
        ]);

        res.json({
            empresas: (empRes.rows || []).map((r) => r.val).filter(Boolean),
            ejecutivos: (ejeRes.rows || []).map((r) => r.val).filter(Boolean),
            contactos: (conRes.rows || []).map((r) => r.val).filter(Boolean),
        });
    } catch (e) {
        console.error('Error en /resumen/filtros:', e.message);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
