const express = require('express');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

function getDb() {
    return new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY);
}

const dbAll = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
});

const dbGet = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});

// Helper para construir cláusulas WHERE a partir de filtros
function buildWhereClause(query) {
    const { inicio, fin, empresas, ejecutivos, contactos, acuerdo, motivo, riesgo, notaMax, search } = query;
    const whereParts = [];
    const params = [];

    if (inicio && fin) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const f = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!isNaN(i) && !isNaN(f)) {
            whereParts.push('fecha_gestion BETWEEN ? AND ?');
            params.push(i, f);
        }
    } else if (inicio) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        if (!isNaN(i)) {
            whereParts.push('fecha_gestion >= ?');
            params.push(i);
        }
    }

    if (empresas) {
        const emps = empresas.split(',').map(e => e.trim()).filter(Boolean);
        if (emps.length > 0) {
            whereParts.push(`empresa IN (${emps.map(() => '?').join(',')})`);
            params.push(...emps);
        }
    }

    if (ejecutivos) {
        const ejes = ejecutivos.split(',').map(e => e.trim()).filter(Boolean);
        if (ejes.length > 0) {
            whereParts.push(`nombre_ejecutivo IN (${ejes.map(() => '?').join(',')})`);
            params.push(...ejes);
        }
    }

    if (contactos) {
        const conts = contactos.split(',').map(c => c.trim()).filter(Boolean);
        if (conts.length > 0) {
            whereParts.push(`codigo_contacto IN (${conts.map(() => '?').join(',')})`);
            params.push(...conts);
        }
    }

    if (acuerdo) {
        whereParts.push('estado_acuerdo = ?');
        params.push(acuerdo.trim());
    }

    if (motivo) {
        whereParts.push('motivo_categoria = ?');
        params.push(motivo.trim());
    }

    if (riesgo === '1' || riesgo === 'true') {
        whereParts.push("(infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND tipo_riesgo != 'Ninguno' AND tipo_riesgo != '' AND tipo_riesgo NOT LIKE '%|%'))");
    }

    if (notaMax) {
        const nMax = parseFloat(notaMax);
        if (!isNaN(nMax)) {
            whereParts.push('nota_calidad_ia <= ?');
            params.push(nMax);
        }
    }

    if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        whereParts.push('(CAST(telefono AS TEXT) LIKE ? OR rut_cliente LIKE ? OR nombre_ejecutivo LIKE ? OR resumen_ejecutivo LIKE ?)');
        params.push(term, term, term, term);
    }

    const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
    return { whereSql, params };
}

// -----------------------------------------------------------------------------
// GET /api/ia/resumen - Macropanel de Eficacia, Acuerdos y Compliance
// -----------------------------------------------------------------------------
router.get('/resumen', async (req, res) => {
    const db = getDb();
    try {
        const { whereSql, params } = buildWhereClause(req.query);

        const sqlKpis = `
            SELECT 
                COUNT(*) as total_auditadas,
                ROUND(AVG(nota_calidad_ia), 1) as calidad_promedio_ia,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) as compromisos_firmes,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_CONDICIONAL' THEN 1 ELSE 0 END) as compromisos_condicionales,
                SUM(CASE WHEN estado_acuerdo = 'NEGOCIACION_ABIERTA' THEN 1 ELSE 0 END) as negociacion_abierta,
                SUM(CASE WHEN estado_acuerdo = 'SIN_ACUERDO' THEN 1 ELSE 0 END) as sin_acuerdo,
                SUM(CASE WHEN infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND tipo_riesgo != 'Ninguno' AND tipo_riesgo != '' AND tipo_riesgo NOT LIKE '%|%') THEN 1 ELSE 0 END) as alertas_compliance,
                ROUND(AVG(tiempo_proceso_seg), 2) as tiempo_promedio_inferencia
            FROM TRANSCRIPCION_IA
            ${whereSql}
        `;

        const sqlAcuerdos = `
            SELECT COALESCE(estado_acuerdo, 'SIN_ACUERDO') as nombre, COUNT(*) as cantidad
            FROM TRANSCRIPCION_IA
            ${whereSql}
            GROUP BY COALESCE(estado_acuerdo, 'SIN_ACUERDO')
            ORDER BY cantidad DESC
        `;

        const sqlMotivos = `
            SELECT COALESCE(motivo_categoria, 'SIN_OBJECION') as nombre, COUNT(*) as cantidad
            FROM TRANSCRIPCION_IA
            ${whereSql}
            GROUP BY COALESCE(motivo_categoria, 'SIN_OBJECION')
            ORDER BY cantidad DESC
            LIMIT 10
        `;

        const sqlPosturas = `
            SELECT COALESCE(postura_cliente, 'No informada') as nombre, COUNT(*) as cantidad
            FROM TRANSCRIPCION_IA
            ${whereSql ? `${whereSql} AND` : 'WHERE'} postura_cliente IS NOT NULL AND postura_cliente != ''
            GROUP BY COALESCE(postura_cliente, 'No informada')
            ORDER BY cantidad DESC
        `;

        const sqlEjecutivos = `
            SELECT 
                nombre_ejecutivo,
                COUNT(*) as total_llamadas,
                ROUND(AVG(nota_calidad_ia), 1) as nota_ia,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) as acuerdos_firmes,
                ROUND(SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as tasa_acuerdos,
                SUM(CASE WHEN infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND tipo_riesgo != 'Ninguno' AND tipo_riesgo != '' AND tipo_riesgo NOT LIKE '%|%') THEN 1 ELSE 0 END) as alertas_riesgo
            FROM TRANSCRIPCION_IA
            ${whereSql ? `${whereSql} AND` : 'WHERE'} nombre_ejecutivo IS NOT NULL AND nombre_ejecutivo != ''
            GROUP BY nombre_ejecutivo
            ORDER BY total_llamadas DESC
            LIMIT 12
        `;

        const [kpis, acuerdos, motivos, posturas, ejecutivos] = await Promise.all([
            dbGet(db, sqlKpis, params),
            dbAll(db, sqlAcuerdos, params),
            dbAll(db, sqlMotivos, params),
            dbAll(db, sqlPosturas, params),
            dbAll(db, sqlEjecutivos, params)
        ]);

        const totalAudit = kpis?.total_auditadas || 0;
        const compFirmes = kpis?.compromisos_firmes || 0;
        const tasaFirmes = totalAudit > 0 ? parseFloat(((compFirmes * 100.0) / totalAudit).toFixed(1)) : 0;
        const alertas = kpis?.alertas_compliance || 0;
        const tasaAlertas = totalAudit > 0 ? parseFloat(((alertas * 100.0) / totalAudit).toFixed(1)) : 0;

        res.json({
            kpis: {
                total_auditadas: totalAudit,
                calidad_promedio_ia: kpis?.calidad_promedio_ia !== null ? kpis.calidad_promedio_ia : 0,
                compromisos_firmes: compFirmes,
                tasa_compromisos_firmes: tasaFirmes,
                compromisos_condicionales: kpis?.compromisos_condicionales || 0,
                negociacion_abierta: kpis?.negociacion_abierta || 0,
                sin_acuerdo: kpis?.sin_acuerdo || 0,
                alertas_compliance: alertas,
                tasa_alertas: tasaAlertas,
                tiempo_promedio_inferencia: kpis?.tiempo_promedio_inferencia || 0
            },
            distribucion_acuerdos: acuerdos.map(a => ({
                ...a,
                porcentaje: totalAudit > 0 ? parseFloat(((a.cantidad * 100.0) / totalAudit).toFixed(1)) : 0
            })),
            distribucion_motivos: motivos.map(m => ({
                ...m,
                porcentaje: totalAudit > 0 ? parseFloat(((m.cantidad * 100.0) / totalAudit).toFixed(1)) : 0
            })),
            distribucion_posturas: posturas,
            ranking_ejecutivos: ejecutivos
        });
    } catch (err) {
        console.error('Error en /api/ia/resumen:', err);
        res.status(500).json({ error: err.message });
    } finally {
        db.close();
    }
});

// -----------------------------------------------------------------------------
// GET /api/ia/llamadas - Explorador Paginado con Filtros Avanzados
// -----------------------------------------------------------------------------
router.get('/llamadas', async (req, res) => {
    const db = getDb();
    try {
        const { whereSql, params } = buildWhereClause(req.query);
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));
        const offset = (page - 1) * limit;

        const countSql = `SELECT COUNT(*) as total FROM TRANSCRIPCION_IA ${whereSql}`;
        const totalRow = await dbGet(db, countSql, params);
        const total = totalRow?.total || 0;

        const dataSql = `
            SELECT 
                rowid_transcripcion,
                fecha_gestion,
                telefono,
                rut_cliente,
                nombre_ejecutivo,
                empresa,
                codigo_contacto,
                duracion_audio,
                resumen_ejecutivo,
                motivo_categoria,
                motivo_detalle,
                motivo_cita,
                estado_acuerdo,
                fecha_compromiso,
                monto_comprometido,
                canal_pago,
                postura_cliente,
                nota_calidad_ia,
                puntos_obtenidos,
                puntos_maximos,
                items_fallados,
                infraccion_ley,
                tipo_riesgo,
                observacion_compliance,
                justificacion_ia,
                tiempo_proceso_seg,
                created_at
            FROM TRANSCRIPCION_IA
            ${whereSql}
            ORDER BY rowid_transcripcion DESC
            LIMIT ? OFFSET ?
        `;

        const llamadas = await dbAll(db, dataSql, [...params, limit, offset]);

        res.json({
            llamadas,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        console.error('Error en /api/ia/llamadas:', err);
        res.status(500).json({ error: err.message });
    } finally {
        db.close();
    }
});

// -----------------------------------------------------------------------------
// GET /api/ia/llamada/:rowid - Ficha 360° del Caso (Expediente Completo)
// -----------------------------------------------------------------------------
router.get('/llamada/:rowid', async (req, res) => {
    const db = getDb();
    try {
        const rowid = parseInt(req.params.rowid, 10);
        if (isNaN(rowid)) {
            return res.status(400).json({ error: 'ID de llamada inválido.' });
        }

        const sql = `
            SELECT 
                tia.*,
                t.TRANSCRIPCION as texto_transcripcion,
                t.HORA_GESTION as hora_gestion
            FROM TRANSCRIPCION_IA tia
            LEFT JOIN TRANSCRIPCION t ON tia.rowid_transcripcion = t.rowid
            WHERE tia.rowid_transcripcion = ?
        `;

        const llamada = await dbGet(db, sql, [rowid]);
        if (!llamada) {
            return res.status(404).json({ error: 'Auditoría IA no encontrada para esta llamada.' });
        }

        // Parsear checklist_json de forma segura
        let checklist = {};
        if (llamada.checklist_json) {
            try {
                checklist = JSON.parse(llamada.checklist_json);
            } catch (e) {
                checklist = {};
            }
        }

        res.json({
            ...llamada,
            checklist
        });
    } catch (err) {
        console.error('Error en /api/ia/llamada/:rowid:', err);
        res.status(500).json({ error: err.message });
    } finally {
        db.close();
    }
});

module.exports = router;

