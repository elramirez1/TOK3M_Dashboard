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
function buildEvalFichaPayload(ev) {
    const g = (k) => (ev[k.toLowerCase()] !== undefined ? ev[k.toLowerCase()] : ev[k.toUpperCase()]);
    const parseJson = (raw) => {
        try { return raw ? JSON.parse(raw) : []; } catch { return []; }
    };
    const discs = parseJson(g('discrepancias_json'));
    const c4 = parseJson(g('capa4_dictamen_json'));
    const cod = g('codigo_contacto') || 'CD';

    const items_16 = {};
    for (const m of ITEMS_16_META) {
        const v = g(m.key);
        items_16[m.key] = v === null || v === undefined ? null : (Number(v) === 1 ? 1 : 0);
    }
    const riesgos_5 = {};
    for (const rk of RIESGOS_5_META) {
        riesgos_5[rk.key] = Number(g(rk.key)) === 1 ? 1 : 0;
    }

    const checklist = {
        saludo_y_presentacion: { cumple: items_16.SALUDO === 1 && items_16.PRESENTACION === 1, evaluacion: `SALUDO: ${items_16.SALUDO ? 'Cumple' : 'No cumple'} | PRESENTACION: ${items_16.PRESENTACION ? 'Cumple' : 'No cumple'}`, cita: 'Capa 3 Homóloga' },
        identificacion_interlocutor: { cumple: items_16.TITULAR === 1 || (cod === 'CI' && items_16.FAMILIAR === 1), evaluacion: `TITULAR: ${items_16.TITULAR ? 'Cumple' : 'No cumple'}`, cita: 'Capa 3 Homóloga' },
        aviso_llamada_grabada: { cumple: items_16.GRABADO === 1, evaluacion: items_16.GRABADO === null ? 'N/A' : (items_16.GRABADO ? 'Cumple' : 'No cumple'), cita: 'Capa 3 Homóloga' },
        informacion_deuda_y_empresa: { cumple: items_16.EMPEX === 1 && items_16.ENCARGO === 1 && (cod === 'CI' || items_16.INFORMACION === 1), evaluacion: `EMPEX: ${items_16.EMPEX ? 'Sí' : 'No'} | ENCARGO: ${items_16.ENCARGO ? 'Sí' : 'No'} | INFO: ${items_16.INFORMACION ? 'Sí' : 'No'}`, cita: 'Capa 3 Homóloga' },
        indagacion_motivo_no_pago: { cumple: items_16.MOTIVO === 1, evaluacion: `Motivo IA: ${g('motivo_principal') || 'SIN_MOTIVO'}`, cita: 'Capa 3 Homóloga' },
        oferta_y_canales_pago: { cumple: items_16.OFERTA === 1 && items_16.CANALES === 1, evaluacion: `OFERTA: ${items_16.OFERTA ? 'Sí' : 'No'} | CANALES: ${items_16.CANALES ? 'Sí' : 'No'}`, cita: 'Capa 3 Homóloga' },
        cierre_formal_y_compromiso: { cumple: items_16.CIERRE === 1 && (cod !== 'CP' || items_16.COPA === 1), evaluacion: `CIERRE: ${items_16.CIERRE ? 'Sí' : 'No'}${cod === 'CP' ? ` | COPA: ${items_16.COPA ? 'Sí' : 'No'}` : ''}`, cita: 'Capa 3 Homóloga' },
        items_16,
        riesgos_5
    };

    const riesgosActivos = RIESGOS_5_META.filter(rk => riesgos_5[rk.key] === 1).map(rk => rk.label);
    const tipoRiesgo = riesgosActivos.length > 0 ? riesgosActivos.join(', ') : 'Ninguno';
    const infraccion = (riesgos_5.INCUMPLIMIENTO === 1 || riesgos_5.RECLAMO === 1 || riesgos_5.INSULTO === 1) ? 1 : 0;

    const c4Text = c4.length > 0
        ? c4.map(d => `• ${d.variable} (${d.ganador}): ${d.razon}${d.ajuste_determinista && d.ajuste_determinista !== 'OK' ? ` [Ajuste: ${d.ajuste_determinista}]` : ''}`).join('\n')
        : 'Sin discrepancias arbitradas por Capa 4.';

    return {
        rowid_transcripcion: Number(g('rowid_transcripcion')),
        fecha_gestion: Number(g('ymd')),
        telefono: g('telefono'),
        nombre_ejecutivo: g('nombre_ejecutivo'),
        empresa: g('empresa'),
        codigo_contacto: cod,
        duracion_audio: g('duracion'),
        nota_calidad_ia: Number(g('evaluacion') || 0),
        puntos_obtenidos: Number(g('puntaje') || 0),
        puntos_maximos: Number(g('puntaje_maximo') || 12),
        evaluacion_det: Number(g('evaluacion_det') || 0),
        delta_evaluacion: Number(g('delta_evaluacion') || 0),
        motivo_categoria: g('motivo_principal') || 'SIN_MOTIVO',
        motivo_detalle: `Capa 1 vs Capa 3: ${discs.length} discrepancias`,
        motivo_cita: 'Evaluación homóloga Capa 3',
        estado_acuerdo: g('estado_acuerdo') || 'SIN_ACUERDO',
        infraccion_ley: infraccion,
        tipo_riesgo: tipoRiesgo,
        observacion_compliance: riesgosActivos.length > 0 ? `Alertas detectadas por IA: ${tipoRiesgo}` : 'Sin riesgos legales ni de conducta detectados por Capa 3.',
        resumen_ejecutivo: `Nota Determinista: ${g('evaluacion_det') ?? 0}% vs Nota IA: ${g('evaluacion') ?? 0}% (Δ ${g('delta_evaluacion') ?? 0} pts) · ${discs.length} discrepancias.`,
        justificacion_ia: c4Text,
        tiempo_proceso_seg: Number(g('tiempo_seg') || 0),
        texto_transcripcion: ev.texto_transcripcion || '',
        hora_gestion: ev.hora_gestion || '',
        discrepancias: discs,
        capa4_dictamen: c4,
        checklist
    };
}

router.get('/llamada/:rowid', async (req, res) => {
    const rowid = parseInt(req.params.rowid, 10);
    if (isNaN(rowid)) {
        return res.status(400).json({ error: 'ID de llamada inválido.' });
    }

    if (!fs.existsSync(DB_PATH)) {
        const pgPool = req.app.get('pool');
        if (pgPool && typeof pgPool.query === 'function') {
            try {
                const pgRes = await pgPool.query('SELECT * FROM transcripcion_ia_eval WHERE rowid_transcripcion = $1', [rowid]);
                if (pgRes.rows && pgRes.rows.length > 0) {
                    return res.json(buildEvalFichaPayload(pgRes.rows[0]));
                }
            } catch (e) {}
        }
        return res.status(404).json({ error: 'Auditoría IA no encontrada para esta llamada.' });
    }

    const db = await openDbReadOnly();
    try {
        // 1. Buscar primero en tabla homóloga TRANSCRIPCION_IA_EVAL
        const evalTbl = await dbGet(db, "SELECT name FROM sqlite_master WHERE type='table' AND name='TRANSCRIPCION_IA_EVAL'");
        if (evalTbl) {
            const evRow = await dbGet(db, `
                SELECT ev.*, t.TRANSCRIPCION as texto_transcripcion, t.HORA_GESTION as hora_gestion
                FROM TRANSCRIPCION_IA_EVAL ev
                LEFT JOIN TRANSCRIPCION t ON ev.rowid_transcripcion = t.rowid
                WHERE ev.rowid_transcripcion = ?
            `, [rowid]);
            if (evRow) {
                return res.json(buildEvalFichaPayload(evRow));
            }
        }

        // 2. Fallback a tabla anterior TRANSCRIPCION_IA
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

// -----------------------------------------------------------------------------
// GET /api/ia/contraste - Contraste Determinista (Capa 1) vs IA (Capa 3)
// -----------------------------------------------------------------------------
const ITEMS_16_META = [
    { key: 'SALUDO', label: 'Saludo Protocolar', fase: 'Apertura' },
    { key: 'PRESENTACION', label: 'Presentación Ejecutivo', fase: 'Apertura' },
    { key: 'EMPEX', label: 'Empresa Externa', fase: 'Apertura' },
    { key: 'ENCARGO', label: 'Empresa / Mandante', fase: 'Apertura' },
    { key: 'GRABADO', label: 'Aviso de Grabación', fase: 'Apertura' },
    { key: 'TITULAR', label: 'Validación Titular', fase: 'Contacto' },
    { key: 'FAMILIAR', label: 'Indagación Familiar', fase: 'Contacto' },
    { key: 'CORDIALIDAD', label: 'Trato Cordial', fase: 'Contacto' },
    { key: 'RECADO', label: 'Recado Estructurado', fase: 'Contacto' },
    { key: 'INFORMACION', label: 'Información de Deuda', fase: 'Negociación' },
    { key: 'MOTIVO', label: 'Indagación Motivo', fase: 'Negociación' },
    { key: 'OFERTA', label: 'Oferta de Solución', fase: 'Negociación' },
    { key: 'CANALES', label: 'Canales de Pago', fase: 'Negociación' },
    { key: 'COPA', label: 'Compromiso de Pago', fase: 'Cierre' },
    { key: 'DUDAS', label: 'Resolución de Dudas', fase: 'Cierre' },
    { key: 'CIERRE', label: 'Cierre Formal', fase: 'Cierre' },
];

const RIESGOS_5_META = [
    { key: 'INSULTO', label: 'Insultos / Agresividad' },
    { key: 'RECLAMO', label: 'Amenaza Reclamo / SERNAC' },
    { key: 'INCUMPLIMIENTO', label: 'Incumplimiento Ley 19.628' },
    { key: 'EQUIVOCADO', label: 'Teléfono Equivocado' },
    { key: 'YA_PAGO', label: 'Cliente Ya Pagó' },
];

const MOTIVOS_12_META = [
    { key: 'CESANTE', label: 'Cesantía / Sin Trabajo' },
    { key: 'ILIQUIDEZ', label: 'Iliquidez / Falta Dinero' },
    { key: 'SOBREENDEUDADO', label: 'Sobreendeudado' },
    { key: 'ENFERMEDAD', label: 'Enfermedad / Salud' },
    { key: 'DESCONOCE', label: 'Desconoce Deuda' },
    { key: 'SINIESTRO', label: 'Siniestro / Robo / Choque' },
    { key: 'FUERA_PAIS', label: 'Fuera del País' },
    { key: 'OLVIDO', label: 'Olvido / Desorden' },
    { key: 'FALLECIDO', label: 'Titular Fallecido' },
    { key: 'CATASTROFE', label: 'Catástrofe / Emergencia' },
    { key: 'NO_QUIERE', label: 'Negativa / No Quiere Pagar' },
    { key: 'SIN_MOTIVO', label: 'Sin Motivo Explícito' },
];

const EMOCIONES_6_META = [
    { key: 'TRISTEZA', label: 'Tristeza / Pena' },
    { key: 'MIEDO', label: 'Miedo / Temor' },
    { key: 'ENOJO', label: 'Enojo / Molestia' },
    { key: 'ALIVIO', label: 'Alivio / Gratitud' },
    { key: 'PREOCUPACION', label: 'Preocupación' },
    { key: 'EMPATIA_EJEC', label: 'Empatía Ejecutivo' },
];

function buildEvalWhere(query, isPg = false) {
    const { inicio, fin, empresas, ejecutivos, contactos } = query;
    const parts = [];
    const params = [];
    let pIdx = 1;
    const ph = () => (isPg ? `$${pIdx++}` : '?');
    if (inicio && fin) {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const f = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!isNaN(i) && !isNaN(f)) {
            parts.push(`ymd BETWEEN ${ph()} AND ${ph()}`);
            params.push(i, f);
        }
    }
    if (empresas) {
        const emps = empresas.split(',').map(e => e.trim()).filter(Boolean);
        if (emps.length) {
            parts.push(`empresa IN (${emps.map(() => ph()).join(',')})`);
            params.push(...emps);
        }
    }
    if (ejecutivos) {
        const ejes = ejecutivos.split(',').map(e => e.trim()).filter(Boolean);
        if (ejes.length) {
            parts.push(`nombre_ejecutivo IN (${ejes.map(() => ph()).join(',')})`);
            params.push(...ejes);
        }
    }
    if (contactos) {
        const conts = contactos.split(',').map(c => c.trim()).filter(Boolean);
        if (conts.length) {
            parts.push(`codigo_contacto IN (${conts.map(() => ph()).join(',')})`);
            params.push(...conts);
        }
    }
    return { whereSql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

function aggregateEvalRows(rows) {
    const stats16 = {};
    ITEMS_16_META.forEach(m => { stats16[m.key] = { ...m, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 }; });
    const statsR5 = {};
    RIESGOS_5_META.forEach(r => { statsR5[r.key] = { ...r, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 }; });
    const statsM12 = {};
    MOTIVOS_12_META.forEach(m => { statsM12[m.key] = { ...m, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 }; });
    const statsE6 = {};
    EMOCIONES_6_META.forEach(e => { statsE6[e.key] = { ...e, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 }; });

    const ejecMap = new Map();
    const empMap = new Map();
    const mejorasMap = new Map();
    const varDetalleMap = new Map();
    let totalComparadas = 0, totalEscaladas = 0, sumNotaDet = 0, sumNotaIa = 0, concordGlobal = 0;
    let riesgoFpCalls = 0, riesgoFnCalls = 0, copaN = 0, copaMatch = 0, motivoExactMatch = 0;
    let c4Capa1 = 0, c4Capa3 = 0, c4Ambiguo = 0;
    const divergentes = [];

    const val = (r, key) => {
        const lower = key.toLowerCase();
        if (r[lower] !== undefined) return r[lower];
        const upper = key.toUpperCase();
        if (r[upper] !== undefined) return r[upper];
        return r[key];
    };

    for (const r of rows) {
        totalComparadas++;
        if (Number(val(r, 'escalar_llm')) === 1) totalEscaladas++;
        c4Capa1 += Number(val(r, 'ganador_capa1') || 0);
        c4Capa3 += Number(val(r, 'ganador_capa3') || 0);
        c4Ambiguo += Number(val(r, 'ganador_ambiguo') || 0);

        let discs = [];
        try { discs = val(r, 'discrepancias_json') ? JSON.parse(val(r, 'discrepancias_json')) : []; } catch (e) { discs = []; }
        let c4Dictamen = [];
        try { c4Dictamen = val(r, 'capa4_dictamen_json') ? JSON.parse(val(r, 'capa4_dictamen_json')) : []; } catch (e) { c4Dictamen = []; }
        const discMap = new Map(discs.map(d => [d.variable, d]));
        const c4Map = new Map(c4Dictamen.map(c => [String(c.variable || '').toUpperCase(), c]));
        for (const d of discs) {
            const vName = String(d.variable || '').toUpperCase();
            if (!varDetalleMap.has(vName)) {
                varDetalleMap.set(vName, { capa1_gana: 0, capa3_gana: 0, ambiguo: 0, casos: [] });
            }
            const vd = varDetalleMap.get(vName);
            const c4Item = c4Map.get(vName) || {};
            const ganador = String(c4Item.ganador || '').toUpperCase();
            if (ganador === 'CAPA_1') vd.capa1_gana++;
            else if (ganador === 'CAPA_3') vd.capa3_gana++;
            else if (ganador === 'AMBIGUO') vd.ambiguo++;
            if (vd.casos.length < 30) {
                vd.casos.push({
                    rowid_transcripcion: Number(val(r, 'rowid_transcripcion')),
                    fecha_gestion: Number(val(r, 'ymd')),
                    nombre_ejecutivo: val(r, 'nombre_ejecutivo') || 'SIN ASIGNAR',
                    empresa: val(r, 'empresa') || 'SIN EMPRESA',
                    codigo_contacto: val(r, 'codigo_contacto'),
                    det: Number(d.det),
                    ia: Number(d.ia),
                    ganador: ganador || 'SIN_ARBITRAJE',
                    razon: String(c4Item.razon || '').trim(),
                    ajuste_determinista: String(c4Item.ajuste_determinista || '').trim()
                });
            }
        }
        for (const c of c4Dictamen) {
            if (String(c.ganador || '').toUpperCase() === 'CAPA_3') {
                const vName = String(c.variable || '').toUpperCase();
                if (!vName) continue;
                const dObj = discMap.get(vName);
                const tipo = dObj && Number(dObj.det) === 1 ? 'Acotar / Excluir FP' : 'Agregar / Ampliar FN';
                if (!mejorasMap.has(vName)) {
                    mejorasMap.set(vName, {
                        variable: vName,
                        bloque: dObj?.bloque || 'GENERAL',
                        tipo,
                        casos: 0,
                        fp: 0,
                        fn: 0,
                        sugerencias: [],
                        rowids: []
                    });
                }
                const mj = mejorasMap.get(vName);
                mj.casos++;
                if (dObj && Number(dObj.det) === 1) mj.fp++;
                else mj.fn++;
                const aj = String(c.ajuste_determinista || '').trim();
                const txtSug = (aj && aj.toUpperCase() !== 'OK') ? aj : String(c.razon || '').trim();
                if (txtSug && mj.sugerencias.length < 5 && !mj.sugerencias.includes(txtSug)) {
                    mj.sugerencias.push(txtSug);
                }
                const ridNum = Number(val(r, 'rowid_transcripcion'));
                if (ridNum && mj.rowids.length < 6) mj.rowids.push(ridNum);
            }
        }

        const notaDet = Math.round(Number(val(r, 'evaluacion_det') || 0) * 10) / 10;
        const notaIa = Math.round(Number(val(r, 'evaluacion') || 0) * 10) / 10;
        sumNotaDet += notaDet;
        sumNotaIa += notaIa;
        if (Math.abs(notaDet - notaIa) <= 15) concordGlobal++;

        const itemsDiscrepantes = [];
        const codCont = val(r, 'codigo_contacto');
        for (const m of ITEMS_16_META) {
            const iaRaw = val(r, m.key);
            if (iaRaw === null || iaRaw === undefined) continue;
            const iaNum = Number(iaRaw) === 1 ? 1 : 0;
            const dObj = discMap.get(m.key);
            const detVal = dObj ? Number(dObj.det) : iaNum;
            const s = stats16[m.key];
            s.n++;
            if (detVal === 1) s.det_ok++;
            if (iaNum === 1) s.ia_ok++;
            if (detVal === iaNum) s.match++;
            else {
                itemsDiscrepantes.push(m.key);
                if (detVal === 1 && iaNum === 0) s.fp++;
                else if (detVal === 0 && iaNum === 1) s.fn++;
            }
            if (m.key === 'COPA' && codCont === 'CP') {
                copaN++;
                if (detVal === iaNum) copaMatch++;
            }
        }

        let anyDetRisk = 0, anyIaRisk = 0;
        const detRiesgosList = [], iaRiesgosList = [];
        for (const rk of RIESGOS_5_META) {
            const iaVal = Number(val(r, rk.key)) === 1 ? 1 : 0;
            const dObj = discMap.get(rk.key);
            const detVal = dObj ? Number(dObj.det) : iaVal;
            if (detVal === 1) { anyDetRisk = 1; detRiesgosList.push(rk.key); }
            if (iaVal === 1) { anyIaRisk = 1; iaRiesgosList.push(rk.key); }
            const s = statsR5[rk.key];
            s.n++;
            if (detVal === 1) s.det_ok++;
            if (iaVal === 1) s.ia_ok++;
            if (detVal === iaVal) s.match++;
            else if (detVal === 1 && iaVal === 0) s.fp++;
            else if (detVal === 0 && iaVal === 1) s.fn++;
        }
        if (anyDetRisk === 1 && anyIaRisk === 0) riesgoFpCalls++;
        if (anyDetRisk === 0 && anyIaRisk === 1) riesgoFnCalls++;

        const iaMot = String(val(r, 'motivo_principal') || 'SIN_MOTIVO').trim().toUpperCase();
        const detMotivosActivos = [];
        for (const mk of MOTIVOS_12_META) {
            if (mk.key === 'SIN_MOTIVO') continue;
            const iaVal = Number(val(r, mk.key)) === 1 ? 1 : 0;
            const dObj = discMap.get(mk.key);
            const detVal = dObj ? Number(dObj.det) : iaVal;
            if (detVal === 1) detMotivosActivos.push(mk.key);
        }
        const detSinMotivo = detMotivosActivos.length === 0 ? 1 : 0;
        for (const mk of MOTIVOS_12_META) {
            const iaVal = iaMot === mk.key ? 1 : 0;
            const detVal = mk.key === 'SIN_MOTIVO' ? detSinMotivo : (detMotivosActivos.includes(mk.key) ? 1 : 0);
            const sm = statsM12[mk.key];
            sm.n++;
            if (detVal === 1) sm.det_ok++;
            if (iaVal === 1) sm.ia_ok++;
            if (detVal === iaVal) sm.match++;
            else if (detVal === 1 && iaVal === 0) sm.fp++;
            else if (detVal === 0 && iaVal === 1) sm.fn++;
        }
        if ((detSinMotivo === 1 && iaMot === 'SIN_MOTIVO') || detMotivosActivos.includes(iaMot)) motivoExactMatch++;

        for (const ek of EMOCIONES_6_META) {
            const iaVal = Number(val(r, ek.key)) === 1 ? 1 : 0;
            const dObj = discMap.get(ek.key);
            const detVal = dObj ? Number(dObj.det) : iaVal;
            const se = statsE6[ek.key];
            se.n++;
            if (detVal === 1) se.det_ok++;
            if (iaVal === 1) se.ia_ok++;
            if (detVal === iaVal) se.match++;
            else if (detVal === 1 && iaVal === 0) se.fp++;
            else if (detVal === 0 && iaVal === 1) se.fn++;
        }

        const ejecKey = val(r, 'nombre_ejecutivo') || 'SIN ASIGNAR';
        if (!ejecMap.has(ejecKey)) {
            ejecMap.set(ejecKey, {
                ejecutivo: ejecKey, n: 0, sumDet: 0, sumIa: 0, concord: 0,
                fp: 0, fn: 0, riesgoDetQ: 0, riesgoIaQ: 0,
                motMatch: 0, emoDetQ: 0, emoIaQ: 0,
                copaN: 0, copaDetOk: 0, copaIaOk: 0,
                discTotal: 0, c1Gana: 0, c3Gana: 0,
                varCounts: new Map()
            });
        }
        const ej = ejecMap.get(ejecKey);
        ej.n++; ej.sumDet += notaDet; ej.sumIa += notaIa;
        if (Math.abs(notaDet - notaIa) <= 15) ej.concord++;
        if (anyDetRisk === 1) ej.riesgoDetQ++;
        if (anyIaRisk === 1) ej.riesgoIaQ++;
        if (anyDetRisk === 1 && anyIaRisk === 0) ej.fp++;
        if (anyDetRisk === 0 && anyIaRisk === 1) ej.fn++;
        if ((detSinMotivo === 1 && iaMot === 'SIN_MOTIVO') || detMotivosActivos.includes(iaMot)) ej.motMatch++;
        for (const ek of EMOCIONES_6_META) {
            const iaEv = Number(val(r, ek.key)) === 1 ? 1 : 0;
            const dObjE = discMap.get(ek.key);
            const detEv = dObjE ? Number(dObjE.det) : iaEv;
            if (detEv === 1) ej.emoDetQ++;
            if (iaEv === 1) ej.emoIaQ++;
        }
        if (codCont === 'CP') {
            ej.copaN++;
            const iaCopa = Number(val(r, 'COPA')) === 1 ? 1 : 0;
            const dObjC = discMap.get('COPA');
            const detCopa = dObjC ? Number(dObjC.det) : iaCopa;
            if (detCopa === 1) ej.copaDetOk++;
            if (iaCopa === 1) ej.copaIaOk++;
        }
        ej.discTotal += discs.length;
        ej.c1Gana += Number(val(r, 'ganador_capa1') || 0);
        ej.c3Gana += Number(val(r, 'ganador_capa3') || 0);
        for (const d of discs) {
            ej.varCounts.set(d.variable, (ej.varCounts.get(d.variable) || 0) + 1);
        }

        const empKey = val(r, 'empresa') || 'SIN EMPRESA';
        if (!empMap.has(empKey)) empMap.set(empKey, { empresa: empKey, n: 0, sumDet: 0, sumIa: 0, concord: 0 });
        const em = empMap.get(empKey);
        em.n++; em.sumDet += notaDet; em.sumIa += notaIa;
        if (Math.abs(notaDet - notaIa) <= 15) em.concord++;

        const riskMismatch = anyDetRisk !== anyIaRisk ? 1 : 0;
        const absDelta = Math.abs(notaDet - notaIa);
        if (riskMismatch || absDelta >= 15 || itemsDiscrepantes.length >= 3 || c4Dictamen.length > 0) {
            divergentes.push({
                rowid_transcripcion: Number(val(r, 'rowid_transcripcion')),
                fecha_gestion: Number(val(r, 'ymd')),
                nombre_ejecutivo: ejecKey,
                empresa: empKey,
                codigo_contacto: codCont,
                telefono: val(r, 'telefono'),
                nota_det: notaDet,
                nota_ia: notaIa,
                delta_nota: Math.round((notaDet - notaIa) * 10) / 10,
                escalar_llm: Number(val(r, 'escalar_llm')) === 1,
                risk_mismatch: riskMismatch === 1,
                det_riesgos: detRiesgosList,
                ia_riesgos: iaRiesgosList,
                motivo_det: detMotivosActivos.length ? detMotivosActivos.join(', ') : 'SIN_MOTIVO',
                motivo_ia: iaMot,
                items_discrepantes: itemsDiscrepantes,
                capa4_dictamen: c4Dictamen
            });
        }
    }

    divergentes.sort((a, b) => (Number(b.risk_mismatch) - Number(a.risk_mismatch)) || (Math.abs(b.delta_nota) - Math.abs(a.delta_nota)));
    const notaDetProm = totalComparadas ? Math.round((sumNotaDet / totalComparadas) * 10) / 10 : 0;
    const notaIaProm = totalComparadas ? Math.round((sumNotaIa / totalComparadas) * 10) / 10 : 0;

    const pauta16Arr = ITEMS_16_META.map(m => {
        const s = stats16[m.key];
        const detPct = s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0;
        const iaPct = s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0;
        return { key: s.key, label: s.label, fase: s.fase, n: s.n, det_pct: detPct, ia_pct: iaPct, diff_pts: Math.round((detPct - iaPct) * 10) / 10, concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0, fp: s.fp, fn: s.fn };
    });
    const riesgos5Arr = RIESGOS_5_META.map(r => {
        const s = statsR5[r.key];
        return { key: s.key, label: s.label, n: s.n, det_q: s.det_ok, ia_q: s.ia_ok, det_pct: s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0, ia_pct: s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0, concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0, fp: s.fp, fn: s.fn };
    });
    const motivos12Arr = MOTIVOS_12_META.map(m => {
        const s = statsM12[m.key];
        const detPct = s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0;
        const iaPct = s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0;
        return { key: s.key, label: s.label, n: s.n, det_q: s.det_ok, ia_q: s.ia_ok, det_pct: detPct, ia_pct: iaPct, diff_pts: Math.round((detPct - iaPct) * 10) / 10, concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0, fp: s.fp, fn: s.fn };
    });
    const emociones6Arr = EMOCIONES_6_META.map(e => {
        const s = statsE6[e.key];
        return { key: s.key, label: s.label, n: s.n, det_q: s.det_ok, ia_q: s.ia_ok, det_pct: s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0, ia_pct: s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0, concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0, fp: s.fp, fn: s.fn };
    });

    const porEjecutivo = Array.from(ejecMap.values()).map(e => {
        const nd = Math.round((e.sumDet / e.n) * 10) / 10;
        const ni = Math.round((e.sumIa / e.n) * 10) / 10;
        const topVars = Array.from(e.varCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([v, c]) => `${v} (${c})`);
        return {
            ejecutivo: e.ejecutivo, n: e.n,
            nota_det: nd, nota_ia: ni, delta_nota: Math.round((nd - ni) * 10) / 10,
            concordancia_pct: Math.round((e.concord / e.n) * 1000) / 10,
            copa_n: e.copaN,
            copa_det_pct: e.copaN ? Math.round((e.copaDetOk / e.copaN) * 1000) / 10 : null,
            copa_ia_pct: e.copaN ? Math.round((e.copaIaOk / e.copaN) * 1000) / 10 : null,
            riesgo_det_q: e.riesgoDetQ, riesgo_ia_q: e.riesgoIaQ,
            riesgo_fp: e.fp, riesgo_fn: e.fn,
            motivo_concord_pct: Math.round((e.motMatch / e.n) * 1000) / 10,
            emocion_det_q: e.emoDetQ, emocion_ia_q: e.emoIaQ,
            discrepancias_totales: e.discTotal,
            capa1_gana: e.c1Gana, capa3_gana: e.c3Gana,
            top_vars_discrepantes: topVars
        };
    }).sort((a, b) => Math.abs(b.delta_nota) - Math.abs(a.delta_nota));

    const porEmpresa = Array.from(empMap.values()).map(e => {
        const nd = Math.round((e.sumDet / e.n) * 10) / 10;
        const ni = Math.round((e.sumIa / e.n) * 10) / 10;
        return { empresa: e.empresa, n: e.n, nota_det: nd, nota_ia: ni, delta_nota: Math.round((nd - ni) * 10) / 10, concordancia_pct: Math.round((e.concord / e.n) * 1000) / 10 };
    }).sort((a, b) => b.n - a.n);

    const topFp = [...pauta16Arr].sort((a, b) => b.fp - a.fp).slice(0, 3).map(x => ({ key: x.key, label: x.label, fp: x.fp, diff_pts: x.diff_pts }));
    const topFn = [...pauta16Arr].sort((a, b) => b.fn - a.fn).slice(0, 3).map(x => ({ key: x.key, label: x.label, fn: x.fn, diff_pts: x.diff_pts }));
    const concMedia16 = pauta16Arr.length ? Math.round((pauta16Arr.reduce((acc, x) => acc + x.concordancia_pct, 0) / pauta16Arr.length) * 10) / 10 : 0;
    const concMediaR5 = riesgos5Arr.length ? Math.round((riesgos5Arr.reduce((acc, x) => acc + x.concordancia_pct, 0) / riesgos5Arr.length) * 10) / 10 : 0;
    const concMotivosPct = totalComparadas ? Math.round((motivoExactMatch / totalComparadas) * 1000) / 10 : 0;

    return {
        source: 'TRANSCRIPCION_IA_EVAL',
        kpis: {
            total_joined: rows.length,
            total_comparadas: totalComparadas,
            total_escaladas: totalEscaladas,
            nota_det_prom: notaDetProm,
            nota_ia_prom: notaIaProm,
            delta_nota_prom: Math.round((notaDetProm - notaIaProm) * 10) / 10,
            concordancia_global_pct: totalComparadas ? Math.round((concordGlobal / totalComparadas) * 1000) / 10 : 0,
            riesgo_fp_llamadas: riesgoFpCalls,
            riesgo_fn_llamadas: riesgoFnCalls,
            copa_concordancia_pct: copaN ? Math.round((copaMatch / copaN) * 1000) / 10 : 0,
            copa_n: copaN,
            concordancia_motivos_pct: concMotivosPct
        },
        capa4_resumen: {
            capa1_gana: c4Capa1,
            capa3_gana: c4Capa3,
            ambiguo: c4Ambiguo,
            total_arbitradas: c4Capa1 + c4Capa3 + c4Ambiguo
        },
        pauta_16: pauta16Arr,
        riesgos_5: riesgos5Arr,
        motivos_12: motivos12Arr,
        emociones_6: emociones6Arr,
        por_ejecutivo: porEjecutivo,
        por_empresa: porEmpresa,
        calibracion_insights: {
            top_fp: topFp,
            top_fn: topFn,
            concordancia_media_16: concMedia16,
            concordancia_media_riesgos: concMediaR5,
            concordancia_motivos_pct: concMotivosPct
        },
        mejoras_determinista: Array.from(mejorasMap.values()).sort((a, b) => b.casos - a.casos),
        detalle_por_variable: Object.fromEntries(varDetalleMap.entries()),
        divergentes: divergentes.slice(0, 100)
    };
}

router.get('/contraste', async (req, res) => {
    // 1. Modo Nube / Otro PC (sin TOKEM.db local): consultar transcripcion_ia_eval en Railway PostgreSQL
    if (!fs.existsSync(DB_PATH)) {
        const pgPool = req.app.get('pool');
        if (pgPool && typeof pgPool.query === 'function') {
            try {
                const { whereSql, params } = buildEvalWhere(req.query, true);
                const pgRes = await pgPool.query(`SELECT * FROM transcripcion_ia_eval ${whereSql}`, params);
                return res.json(aggregateEvalRows(pgRes.rows || []));
            } catch (pgErr) {
                // Si aún no existe la tabla en PG, devolver vacío limpio
            }
        }
        return res.json({
            local_only: true,
            kpis: { total_comparadas: 0, total_joined: 0 },
            pauta_16: [],
            riesgos_5: [],
            motivos_12: [],
            emociones_6: [],
            por_ejecutivo: [],
            por_empresa: [],
            capa4_resumen: { capa1_gana: 0, capa3_gana: 0, ambiguo: 0, total_arbitradas: 0 },
            calibracion_insights: { top_fp: [], top_fn: [], concordancia_media_16: 0, concordancia_media_riesgos: 0, concordancia_motivos_pct: 0 },
            divergentes: []
        });
    }
    const db = await openDbReadOnly();
    try {
        // 2. Priorizar tabla homóloga TRANSCRIPCION_IA_EVAL en SQLite local si tiene datos para el filtro
        const evalTbl = await dbGet(db, "SELECT name FROM sqlite_master WHERE type='table' AND name='TRANSCRIPCION_IA_EVAL'");
        if (evalTbl) {
            const { whereSql: evWhere, params: evParams } = buildEvalWhere(req.query, false);
            const evRows = await dbAll(db, `SELECT * FROM TRANSCRIPCION_IA_EVAL ${evWhere}`, evParams);
            if (evRows.length > 0) {
                return res.json(aggregateEvalRows(evRows));
            }
        }

        const { whereSql, params } = buildWhereClause(req.query);
        const sql = `
            WITH TiaFiltrada AS (
                SELECT
                    rowid_transcripcion, fecha_gestion, telefono, nombre_ejecutivo,
                    empresa, codigo_contacto, nota_calidad_ia, checklist_json,
                    resumen_ejecutivo, infraccion_ley, tipo_riesgo, motivo_categoria
                FROM TRANSCRIPCION_IA
                ${whereSql}
            )
            SELECT
                tia.*,
                tp.EVALUACION AS det_evaluacion,
                COALESCE(tp.ESCALAR_LLM, 0) AS escalar_llm,
                tp.SALUDO AS det_SALUDO, tp.PRESENTACION AS det_PRESENTACION,
                tp.EMPEX AS det_EMPEX, tp.ENCARGO AS det_ENCARGO, tp.GRABADO AS det_GRABADO,
                tp.TITULAR AS det_TITULAR, tp.FAMILIAR AS det_FAMILIAR, tp.CORDIALIDAD AS det_CORDIALIDAD,
                tp.RECADO AS det_RECADO, tp.INFORMACION AS det_INFORMACION, tp.MOTIVO AS det_MOTIVO,
                tp.OFERTA AS det_OFERTA, tp.CANALES AS det_CANALES, tp.COPA AS det_COPA,
                tp.DUDAS AS det_DUDAS, tp.CIERRE AS det_CIERRE,
                tp.INSULTO AS det_INSULTO, tp.RECLAMO AS det_RECLAMO,
                tp.INCUMPLIMIENTO AS det_INCUMPLIMIENTO, tp.EQUIVOCADO AS det_EQUIVOCADO,
                tp.YA_PAGO AS det_YA_PAGO,
                tp.CESANTE AS det_CESANTE, tp.ILIQUIDEZ AS det_ILIQUIDEZ,
                tp.SOBREENDEUDADO AS det_SOBREENDEUDADO, tp.ENFERMEDAD AS det_ENFERMEDAD,
                tp.DESCONOCE AS det_DESCONOCE, tp.SINIESTRO AS det_SINIESTRO,
                tp.FUERA_PAIS AS det_FUERA_PAIS, tp.OLVIDO AS det_OLVIDO,
                tp.FALLECIDO AS det_FALLECIDO, tp.CATASTROFE AS det_CATASTROFE,
                tp.NO_QUIERE AS det_NO_QUIERE
            FROM TiaFiltrada tia
            INNER JOIN TRANSCRIPCION_PROCESADA tp
                ON tp.YMD = tia.fecha_gestion
                AND tp.TELEFONO = tia.telefono
                AND tp.[CODIGO CONTACTO] = tia.codigo_contacto
            GROUP BY tia.rowid_transcripcion
        `;

        const rows = await dbAll(db, sql, params);
        const stats16 = {};
        ITEMS_16_META.forEach(m => {
            stats16[m.key] = { ...m, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 };
        });
        const statsR5 = {};
        RIESGOS_5_META.forEach(r => {
            statsR5[r.key] = { ...r, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 };
        });
        const statsM12 = {};
        MOTIVOS_12_META.forEach(m => {
            statsM12[m.key] = { ...m, n: 0, det_ok: 0, ia_ok: 0, match: 0, fp: 0, fn: 0 };
        });
        const ejecMap = new Map();
        const empMap = new Map();

        let totalComparadas = 0;
        let totalEscaladas = 0;
        let sumNotaDet = 0;
        let sumNotaIa = 0;
        let concordGlobal = 0;
        let riesgoFpCalls = 0;
        let riesgoFnCalls = 0;
        let copaN = 0;
        let copaMatch = 0;
        let motivoExactMatch = 0;
        const divergentes = [];

        for (const r of rows) {
            let chk = {};
            try { chk = r.checklist_json ? JSON.parse(r.checklist_json) : {}; } catch (e) { chk = {}; }
            if (!chk || !chk.items_16) continue;

            totalComparadas++;
            if (Number(r.escalar_llm) === 1) totalEscaladas++;

            const notaDet = Math.round(Number(r.det_evaluacion || 0) * 1000) / 10;
            const notaIa = Math.round(Number(r.nota_calidad_ia || 0) * 10) / 10;
            sumNotaDet += notaDet;
            sumNotaIa += notaIa;
            if (Math.abs(notaDet - notaIa) <= 15) concordGlobal++;

            const itemsDiscrepantes = [];
            for (const m of ITEMS_16_META) {
                const iaVal = chk.items_16[m.key];
                if (iaVal === null || iaVal === undefined) continue;
                const detVal = Number(r[`det_${m.key}`]) === 1 ? 1 : 0;
                const iaNum = Number(iaVal) === 1 ? 1 : 0;
                const s = stats16[m.key];
                s.n++;
                if (detVal === 1) s.det_ok++;
                if (iaNum === 1) s.ia_ok++;
                if (detVal === iaNum) {
                    s.match++;
                } else {
                    itemsDiscrepantes.push(m.key);
                    if (detVal === 1 && iaNum === 0) s.fp++;
                    else if (detVal === 0 && iaNum === 1) s.fn++;
                }
                if (m.key === 'COPA' && r.codigo_contacto === 'CP') {
                    copaN++;
                    if (detVal === iaNum) copaMatch++;
                }
            }

            let anyDetRisk = 0;
            let anyIaRisk = 0;
            const detRiesgosList = [];
            const iaRiesgosList = [];
            const r5 = chk.riesgos_5 || {};
            for (const rk of RIESGOS_5_META) {
                const detVal = Number(r[`det_${rk.key}`]) === 1 ? 1 : 0;
                const iaVal = Number(r5[rk.key]) === 1 ? 1 : 0;
                if (detVal === 1) { anyDetRisk = 1; detRiesgosList.push(rk.key); }
                if (iaVal === 1) { anyIaRisk = 1; iaRiesgosList.push(rk.key); }
                const s = statsR5[rk.key];
                s.n++;
                if (detVal === 1) s.det_ok++;
                if (iaVal === 1) s.ia_ok++;
                if (detVal === iaVal) s.match++;
                else if (detVal === 1 && iaVal === 0) s.fp++;
                else if (detVal === 0 && iaVal === 1) s.fn++;
            }

            if (anyDetRisk === 1 && anyIaRisk === 0) riesgoFpCalls++;
            if (anyDetRisk === 0 && anyIaRisk === 1) riesgoFnCalls++;

            // Motivos 12
            let iaMot = String(r.motivo_categoria || 'SIN_MOTIVO').trim().toUpperCase();
            if (iaMot === 'SIN_OBJECION' || iaMot === 'NINGUNO' || iaMot === '') iaMot = 'SIN_MOTIVO';
            const detMotivosActivos = [];
            for (const mk of MOTIVOS_12_META) {
                if (mk.key === 'SIN_MOTIVO') continue;
                if (Number(r[`det_${mk.key}`]) === 1) detMotivosActivos.push(mk.key);
            }
            const detSinMotivo = detMotivosActivos.length === 0 ? 1 : 0;
            for (const mk of MOTIVOS_12_META) {
                const detVal = mk.key === 'SIN_MOTIVO' ? detSinMotivo : (Number(r[`det_${mk.key}`]) === 1 ? 1 : 0);
                const iaVal = iaMot === mk.key ? 1 : 0;
                const sm = statsM12[mk.key];
                sm.n++;
                if (detVal === 1) sm.det_ok++;
                if (iaVal === 1) sm.ia_ok++;
                if (detVal === iaVal) sm.match++;
                else if (detVal === 1 && iaVal === 0) sm.fp++;
                else if (detVal === 0 && iaVal === 1) sm.fn++;
            }
            if ((detSinMotivo === 1 && iaMot === 'SIN_MOTIVO') || detMotivosActivos.includes(iaMot)) {
                motivoExactMatch++;
            }

            // Por Ejecutivo y Por Empresa
            const ejecKey = r.nombre_ejecutivo || 'SIN ASIGNAR';
            if (!ejecMap.has(ejecKey)) {
                ejecMap.set(ejecKey, { ejecutivo: ejecKey, n: 0, sumDet: 0, sumIa: 0, concord: 0, fp: 0, fn: 0 });
            }
            const ej = ejecMap.get(ejecKey);
            ej.n++;
            ej.sumDet += notaDet;
            ej.sumIa += notaIa;
            if (Math.abs(notaDet - notaIa) <= 15) ej.concord++;
            if (anyDetRisk === 1 && anyIaRisk === 0) ej.fp++;
            if (anyDetRisk === 0 && anyIaRisk === 1) ej.fn++;

            const empKey = r.empresa || 'SIN EMPRESA';
            if (!empMap.has(empKey)) {
                empMap.set(empKey, { empresa: empKey, n: 0, sumDet: 0, sumIa: 0, concord: 0 });
            }
            const em = empMap.get(empKey);
            em.n++;
            em.sumDet += notaDet;
            em.sumIa += notaIa;
            if (Math.abs(notaDet - notaIa) <= 15) em.concord++;

            const riskMismatch = anyDetRisk !== anyIaRisk ? 1 : 0;
            const absDelta = Math.abs(notaDet - notaIa);
            if (riskMismatch || absDelta >= 15 || itemsDiscrepantes.length >= 3) {
                divergentes.push({
                    rowid_transcripcion: r.rowid_transcripcion,
                    fecha_gestion: r.fecha_gestion,
                    nombre_ejecutivo: r.nombre_ejecutivo,
                    empresa: r.empresa,
                    codigo_contacto: r.codigo_contacto,
                    telefono: r.telefono,
                    nota_det: notaDet,
                    nota_ia: notaIa,
                    delta_nota: Math.round((notaDet - notaIa) * 10) / 10,
                    escalar_llm: Number(r.escalar_llm) === 1,
                    risk_mismatch: riskMismatch === 1,
                    det_riesgos: detRiesgosList,
                    ia_riesgos: iaRiesgosList,
                    motivo_det: detMotivosActivos.length ? detMotivosActivos.join(', ') : 'SIN_MOTIVO',
                    motivo_ia: iaMot,
                    items_discrepantes: itemsDiscrepantes,
                    resumen_ejecutivo: r.resumen_ejecutivo
                });
            }
        }

        divergentes.sort((a, b) => (Number(b.risk_mismatch) - Number(a.risk_mismatch)) || (Math.abs(b.delta_nota) - Math.abs(a.delta_nota)));

        const notaDetProm = totalComparadas ? Math.round((sumNotaDet / totalComparadas) * 10) / 10 : 0;
        const notaIaProm = totalComparadas ? Math.round((sumNotaIa / totalComparadas) * 10) / 10 : 0;

        const pauta16Arr = ITEMS_16_META.map(m => {
            const s = stats16[m.key];
            const detPct = s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0;
            const iaPct = s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0;
            return {
                key: s.key, label: s.label, fase: s.fase, n: s.n,
                det_pct: detPct, ia_pct: iaPct,
                diff_pts: Math.round((detPct - iaPct) * 10) / 10,
                concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0,
                fp: s.fp, fn: s.fn
            };
        });

        const riesgos5Arr = RIESGOS_5_META.map(r => {
            const s = statsR5[r.key];
            return {
                key: s.key, label: s.label, n: s.n,
                det_q: s.det_ok, ia_q: s.ia_ok,
                det_pct: s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0,
                ia_pct: s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0,
                concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0,
                fp: s.fp, fn: s.fn
            };
        });

        const motivos12Arr = MOTIVOS_12_META.map(m => {
            const s = statsM12[m.key];
            const detPct = s.n ? Math.round((s.det_ok / s.n) * 1000) / 10 : 0;
            const iaPct = s.n ? Math.round((s.ia_ok / s.n) * 1000) / 10 : 0;
            return {
                key: s.key, label: s.label, n: s.n,
                det_q: s.det_ok, ia_q: s.ia_ok,
                det_pct: detPct, ia_pct: iaPct,
                diff_pts: Math.round((detPct - iaPct) * 10) / 10,
                concordancia_pct: s.n ? Math.round((s.match / s.n) * 1000) / 10 : 0,
                fp: s.fp, fn: s.fn
            };
        });

        const porEjecutivo = Array.from(ejecMap.values())
            .filter(e => e.n >= 3)
            .map(e => {
                const nd = Math.round((e.sumDet / e.n) * 10) / 10;
                const ni = Math.round((e.sumIa / e.n) * 10) / 10;
                return {
                    ejecutivo: e.ejecutivo, n: e.n,
                    nota_det: nd, nota_ia: ni,
                    delta_nota: Math.round((nd - ni) * 10) / 10,
                    concordancia_pct: Math.round((e.concord / e.n) * 1000) / 10,
                    riesgo_fp: e.fp, riesgo_fn: e.fn
                };
            })
            .sort((a, b) => Math.abs(b.delta_nota) - Math.abs(a.delta_nota));

        const porEmpresa = Array.from(empMap.values())
            .map(e => {
                const nd = Math.round((e.sumDet / e.n) * 10) / 10;
                const ni = Math.round((e.sumIa / e.n) * 10) / 10;
                return {
                    empresa: e.empresa, n: e.n,
                    nota_det: nd, nota_ia: ni,
                    delta_nota: Math.round((nd - ni) * 10) / 10,
                    concordancia_pct: Math.round((e.concord / e.n) * 1000) / 10
                };
            })
            .sort((a, b) => b.n - a.n);

        const topFp = [...pauta16Arr].sort((a, b) => b.fp - a.fp).slice(0, 3).map(x => ({ key: x.key, label: x.label, fp: x.fp, diff_pts: x.diff_pts }));
        const topFn = [...pauta16Arr].sort((a, b) => b.fn - a.fn).slice(0, 3).map(x => ({ key: x.key, label: x.label, fn: x.fn, diff_pts: x.diff_pts }));
        const concMedia16 = pauta16Arr.length ? Math.round((pauta16Arr.reduce((acc, x) => acc + x.concordancia_pct, 0) / pauta16Arr.length) * 10) / 10 : 0;
        const concMediaR5 = riesgos5Arr.length ? Math.round((riesgos5Arr.reduce((acc, x) => acc + x.concordancia_pct, 0) / riesgos5Arr.length) * 10) / 10 : 0;
        const concMotivosPct = totalComparadas ? Math.round((motivoExactMatch / totalComparadas) * 1000) / 10 : 0;

        res.json({
            kpis: {
                total_joined: rows.length,
                total_comparadas: totalComparadas,
                total_escaladas: totalEscaladas,
                nota_det_prom: notaDetProm,
                nota_ia_prom: notaIaProm,
                delta_nota_prom: Math.round((notaDetProm - notaIaProm) * 10) / 10,
                concordancia_global_pct: totalComparadas ? Math.round((concordGlobal / totalComparadas) * 1000) / 10 : 0,
                riesgo_fp_llamadas: riesgoFpCalls,
                riesgo_fn_llamadas: riesgoFnCalls,
                copa_concordancia_pct: copaN ? Math.round((copaMatch / copaN) * 1000) / 10 : 0,
                copa_n: copaN,
                concordancia_motivos_pct: concMotivosPct
            },
            pauta_16: pauta16Arr,
            riesgos_5: riesgos5Arr,
            motivos_12: motivos12Arr,
            por_ejecutivo: porEjecutivo,
            por_empresa: porEmpresa,
            calibracion_insights: {
                top_fp: topFp,
                top_fn: topFn,
                concordancia_media_16: concMedia16,
                concordancia_media_riesgos: concMediaR5,
                concordancia_motivos_pct: concMotivosPct
            },
            divergentes: divergentes.slice(0, 100)
        });
    } catch (err) {
        console.error('Error en /api/ia/contraste:', err);
        res.status(500).json({ error: err.message });
    } finally {
        db.close();
    }
});

module.exports = router;

