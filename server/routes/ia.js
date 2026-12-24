const express = require('express');
const fs = require('fs');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

function openDbReadOnly() {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(DB_PATH)) {
            return reject(new Error('SQLite local no disponible'));
        }
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
            resolve(db);
        });
        db.on('error', () => {});
    });
}

const dbAll = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
});

const dbGet = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});

const PAUTA_7_ITEMS = [
    { key: 'saludo_y_presentacion', label: '1. Saludo y Presentación', short: 'Saludo' },
    { key: 'identificacion_interlocutor', label: '2. Identificación Interlocutor', short: 'Identificación' },
    { key: 'aviso_llamada_grabada', label: '3. Aviso Ley Grabación', short: 'Aviso Grabación' },
    { key: 'informacion_deuda_y_empresa', label: '4. Info Deuda y Empresa', short: 'Deuda/Empresa' },
    { key: 'indagacion_motivo_no_pago', label: '5. Indagación Motivo No Pago', short: 'Motivo No Pago' },
    { key: 'oferta_y_canales_pago', label: '6. Oferta Solución y Canales', short: 'Oferta/Canales' },
    { key: 'cierre_formal_y_compromiso', label: '7. Cierre Formal y Compromiso', short: 'Cierre Formal' },
];

const RISK_ALERT_COND = "(infraccion_ley = 1 OR (tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%'))";
const EVAL_REAL_COND = "COALESCE(items_fallados, '') != 'Audio breve / Sin contacto efectivo'";

// Helper para construir cláusulas WHERE a partir de filtros
function buildWhereClause(query) {
    const { inicio, fin, empresas, ejecutivos, contactos, acuerdo, motivo, riesgo, notaMax, search, soloAlertas, soloEscaladas, falloItem, tipoRiesgo } = query;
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
        whereParts.push(RISK_ALERT_COND);
    }

    if (tipoRiesgo && tipoRiesgo.trim()) {
        whereParts.push('tipo_riesgo = ?');
        params.push(tipoRiesgo.trim());
    }

    if (soloAlertas === '1' || soloAlertas === 'true') {
        whereParts.push(`(${RISK_ALERT_COND} OR (nota_calidad_ia < 70 AND ${EVAL_REAL_COND}))`);
    }

    if (soloEscaladas === '1' || soloEscaladas === 'true') {
        whereParts.push(`EXISTS (
            SELECT 1 FROM TRANSCRIPCION_PROCESADA tp
            WHERE tp.YMD = TRANSCRIPCION_IA.fecha_gestion
              AND tp.TELEFONO = TRANSCRIPCION_IA.telefono
              AND tp.[CODIGO CONTACTO] = TRANSCRIPCION_IA.codigo_contacto
              AND COALESCE(tp.ESCALAR_LLM, 0) = 1
        )`);
    }

    if (falloItem && falloItem.trim()) {
        whereParts.push(`${EVAL_REAL_COND} AND items_fallados LIKE ?`);
        params.push(`%${falloItem.trim()}%`);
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
    if (!fs.existsSync(DB_PATH)) {
        return res.json({
            local_only: true,
            kpis: {
                total_auditadas: 0, llamadas_evaluadas: 0, llamadas_breves: 0,
                calidad_promedio_ia: 0, compromisos_firmes: 0, tasa_compromisos_firmes: 0,
                compromisos_condicionales: 0, negociacion_abierta: 0, sin_acuerdo: 0,
                alertas_compliance: 0, llamadas_con_alerta: 0, tasa_alertas: 0, tasa_hallazgos: 0,
                tiempo_promedio_inferencia: 0
            },
            pauta_7_items: PAUTA_7_ITEMS.map(it => ({ ...it, cumplimiento: 0, fallos: 0 })),
            top_riesgos: [],
            distribucion_acuerdos: [],
            distribucion_motivos: [],
            distribucion_posturas: [],
            ranking_ejecutivos: []
        });
    }
    const db = await openDbReadOnly();
    try {
        const { whereSql, params } = buildWhereClause(req.query);

        const sqlKpis = `
            SELECT 
                COUNT(*) as total_auditadas,
                SUM(CASE WHEN ${EVAL_REAL_COND} THEN 1 ELSE 0 END) as llamadas_evaluadas,
                SUM(CASE WHEN NOT (${EVAL_REAL_COND}) THEN 1 ELSE 0 END) as llamadas_breves,
                ROUND(AVG(CASE WHEN ${EVAL_REAL_COND} THEN nota_calidad_ia ELSE NULL END), 1) as calidad_promedio_ia,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) as compromisos_firmes,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_CONDICIONAL' THEN 1 ELSE 0 END) as compromisos_condicionales,
                SUM(CASE WHEN estado_acuerdo = 'NEGOCIACION_ABIERTA' THEN 1 ELSE 0 END) as negociacion_abierta,
                SUM(CASE WHEN estado_acuerdo = 'SIN_ACUERDO' THEN 1 ELSE 0 END) as sin_acuerdo,
                SUM(CASE WHEN ${RISK_ALERT_COND} THEN 1 ELSE 0 END) as alertas_compliance,
                SUM(CASE WHEN (${RISK_ALERT_COND} OR (nota_calidad_ia < 70 AND ${EVAL_REAL_COND})) THEN 1 ELSE 0 END) as llamadas_con_alerta,
                ROUND(AVG(tiempo_proceso_seg), 2) as tiempo_promedio_inferencia
            FROM TRANSCRIPCION_IA
            ${whereSql}
        `;

        const pautaSumSql = PAUTA_7_ITEMS.map(
            (it) => `SUM(CASE WHEN ${EVAL_REAL_COND} AND COALESCE(items_fallados, '') LIKE '%${it.key}%' THEN 1 ELSE 0 END) as fallo_${it.key}`
        ).join(',\n                ');

        const sqlPauta7 = `
            SELECT
                SUM(CASE WHEN ${EVAL_REAL_COND} THEN 1 ELSE 0 END) as eval_n,
                ${pautaSumSql}
            FROM TRANSCRIPCION_IA
            ${whereSql}
        `;

        const sqlTopRiesgos = `
            SELECT tipo_riesgo as nombre, COUNT(*) as cantidad
            FROM TRANSCRIPCION_IA
            ${whereSql ? `${whereSql} AND` : 'WHERE'} tipo_riesgo IS NOT NULL AND LOWER(TRIM(tipo_riesgo)) NOT IN ('', 'ninguno', 'no aplica', 'sin riesgo', 'n/a') AND tipo_riesgo NOT LIKE '%|%'
            GROUP BY tipo_riesgo
            ORDER BY cantidad DESC
            LIMIT 8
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
                SUM(CASE WHEN ${EVAL_REAL_COND} THEN 1 ELSE 0 END) as evaluadas,
                ROUND(AVG(CASE WHEN ${EVAL_REAL_COND} THEN nota_calidad_ia ELSE NULL END), 1) as nota_ia,
                SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) as acuerdos_firmes,
                ROUND(SUM(CASE WHEN estado_acuerdo = 'COMPROMISO_FIRME' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as tasa_acuerdos,
                SUM(CASE WHEN ${RISK_ALERT_COND} THEN 1 ELSE 0 END) as alertas_riesgo,
                SUM(CASE WHEN (${RISK_ALERT_COND} OR (nota_calidad_ia < 70 AND ${EVAL_REAL_COND})) THEN 1 ELSE 0 END) as total_hallazgos
            FROM TRANSCRIPCION_IA
            ${whereSql ? `${whereSql} AND` : 'WHERE'} nombre_ejecutivo IS NOT NULL AND nombre_ejecutivo != ''
            GROUP BY nombre_ejecutivo
            ORDER BY total_hallazgos DESC, nota_ia ASC
            LIMIT 15
        `;

        const [kpis, pautaRow, topRiesgos, acuerdos, motivos, posturas, ejecutivos] = await Promise.all([
            dbGet(db, sqlKpis, params),
            dbGet(db, sqlPauta7, params),
            dbAll(db, sqlTopRiesgos, params),
            dbAll(db, sqlAcuerdos, params),
            dbAll(db, sqlMotivos, params),
            dbAll(db, sqlPosturas, params),
            dbAll(db, sqlEjecutivos, params)
        ]);

        const totalAudit = kpis?.total_auditadas || 0;
        const evalN = pautaRow?.eval_n || 0;
        const pauta_7_items = PAUTA_7_ITEMS.map((it) => {
            const fallos = Number(pautaRow?.[`fallo_${it.key}`] || 0);
            const cumplidos = Math.max(0, evalN - fallos);
            const falloPct = evalN > 0 ? parseFloat(((fallos * 100.0) / evalN).toFixed(1)) : 0;
            const cumpPct = evalN > 0 ? parseFloat((100 - falloPct).toFixed(1)) : 0;
            return {
                key: it.key,
                label: it.label,
                short: it.short,
                evaluadas: evalN,
                fallos,
                cumplidos,
                fallo_pct: falloPct,
                cumplimiento_pct: cumpPct
            };
        });

        const compFirmes = kpis?.compromisos_firmes || 0;
        const tasaFirmes = totalAudit > 0 ? parseFloat(((compFirmes * 100.0) / totalAudit).toFixed(1)) : 0;
        const alertas = kpis?.alertas_compliance || 0;
        const conAlerta = kpis?.llamadas_con_alerta || 0;
        const tasaAlertas = evalN > 0 ? parseFloat(((alertas * 100.0) / evalN).toFixed(1)) : 0;
        const tasaHallazgos = evalN > 0 ? parseFloat(((conAlerta * 100.0) / evalN).toFixed(1)) : 0;

        res.json({
            kpis: {
                total_auditadas: totalAudit,
                llamadas_evaluadas: kpis?.llamadas_evaluadas || 0,
                llamadas_breves: kpis?.llamadas_breves || 0,
                calidad_promedio_ia: kpis?.calidad_promedio_ia !== null ? kpis.calidad_promedio_ia : 0,
                compromisos_firmes: compFirmes,
                tasa_compromisos_firmes: tasaFirmes,
                compromisos_condicionales: kpis?.compromisos_condicionales || 0,
                negociacion_abierta: kpis?.negociacion_abierta || 0,
                sin_acuerdo: kpis?.sin_acuerdo || 0,
                alertas_compliance: alertas,
                llamadas_con_alerta: conAlerta,
                tasa_alertas: tasaAlertas,
                tasa_hallazgos: tasaHallazgos,
                tiempo_promedio_inferencia: kpis?.tiempo_promedio_inferencia || 0
            },
            pauta_7_items,
            top_riesgos: topRiesgos,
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
    if (!fs.existsSync(DB_PATH)) {
        return res.json({
            local_only: true,
            llamadas: [],
            pagination: { total: 0, page: 1, limit: 20, totalPages: 0 }
        });
    }
    const db = await openDbReadOnly();
    try {
        const { whereSql, params } = buildWhereClause(req.query);
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));
        const offset = (page - 1) * limit;

        const countSql = `SELECT COUNT(*) as total FROM TRANSCRIPCION_IA ${whereSql}`;
        const totalRow = await dbGet(db, countSql, params);
        const total = totalRow?.total || 0;

        const orderSql = (req.query.soloAlertas === '1' || req.query.soloAlertas === 'true')
            ? 'ORDER BY infraccion_ley DESC, nota_calidad_ia ASC, rowid_transcripcion DESC'
            : 'ORDER BY rowid_transcripcion DESC';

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
            ${orderSql}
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
    if (!fs.existsSync(DB_PATH)) {
        return res.status(404).json({ error: 'Detalle IA disponible solo en servidor local con TOKEM.db.' });
    }
    const db = await openDbReadOnly();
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

