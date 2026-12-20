const express = require('express');
const router = express.Router();
const { fetchEvidenciaCasos } = require('../utils/evidenciaHelper');

const getFilters = (req) => {
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    let f = [];
    // Nota: Eliminamos las comillas simples en ymd si es tipo BIGINT/INTEGER en la DB
    if (inicio && fin) f.push(`ymd BETWEEN ${inicio.replace(/-/g, '')} AND ${fin.replace(/-/g, '')}`);
    
    const proc = (col, val) => {
        if (!val || val === 'null' || val === '') return;
        f.push(`${col} = ANY(string_to_array('${val}', ','))`);
    };
    proc('empresa', empresas);
    proc('nombre_ejecutivo', ejecutivos);

    // Excluir CI por diseño del módulo: en terceros/recados no existe objeción real de pago del deudor
    const rawCont = contactos && contactos !== 'null'
        ? String(contactos).split(',').map(s => s.trim().toUpperCase()).filter(c => c && c !== 'CI')
        : [];
    if (rawCont.length > 0) {
        f.push(`codigo_contacto IN (${rawCont.map(c => `'${c}'`).join(',')})`);
    } else {
        f.push(`codigo_contacto IN ('CD', 'CP')`);
    }

    return f.length > 0 ? ' WHERE ' + f.join(' AND ') : '';
};

// Estas columnas coinciden exactamente con los alias de la tabla resumen_maestro
const MOT_COLS = ["CESANTE", "ILIQUIDEZ", "SOBREENDEUDADO", "ENFERMEDAD", "DESCONOCE", "SINIESTRO", "FUERA PAIS", "OLVIDO", "FALLECIDO", "CATASTROFE", "NO QUIERE"];

let iliquidezChecked = false;
async function ensureIliquidezColumn(pool) {
    if (iliquidezChecked) return;
    try {
        await pool.query('ALTER TABLE resumen_maestro ADD COLUMN "ILIQUIDEZ" REAL DEFAULT 0');
    } catch {
        // Columna ya existe
    }
    iliquidezChecked = true;
}

const round1 = (v) => Math.round(parseFloat(v || 0) * 10) / 10;

const buildMotSelect = () =>
    MOT_COLS.map(c => `(SUM(COALESCE("${c}", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "${c}"`).join(',');

const buildMotFinalExpr = () =>
    `(SUM(COALESCE(tiene_motivo, 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "FINAL"`;

const mapMotAggRow = (row) => {
    const out = {
        ...row,
        total_gestiones: Number(row.total_gestiones || 0),
        FINAL: round1(row.FINAL)
    };
    MOT_COLS.forEach(c => { out[c] = round1(row[c]); });
    return out;
};

router.get('/cumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureIliquidezColumn(pool);
        const w = getFilters(req);
        const sel = buildMotSelect();
        const q = `SELECT ${sel}, ${buildMotFinalExpr()} FROM resumen_maestro ${w}`;
        
        const r = await pool.query(q);
        const data = r.rows[0] || {};
        
        const resu = MOT_COLS.map(k => ({ 
            item: k, 
            promedio: round1(data[k]) 
        }));
        resu.push({ item: "FINAL", promedio: round1(data.FINAL) });
        res.json(resu);
    } catch (e) { 
        console.error("Error en motivos cumplimiento:", e);
        res.status(500).send(e.message); 
    }
});

router.get('/evolucion', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureIliquidezColumn(pool);
        const w = getFilters(req);
        const sel = buildMotSelect();
        
        const q = `SELECT ymd as fecha, ${sel}, ${buildMotFinalExpr()} 
                  FROM resumen_maestro ${w} 
                  GROUP BY ymd ORDER BY ymd`;
                  
        const r = await pool.query(q);
        res.json((r.rows || []).map(mapMotAggRow));
    } catch (e) { 
        res.status(500).send(e.message); 
    }
});

// Ranking de Captura de Motivos por Ejecutivo
router.get('/ranking', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureIliquidezColumn(pool);
        const w = getFilters(req);
        const sel = buildMotSelect();
        const q = `
            SELECT
                nombre_ejecutivo,
                SUM(total_gestiones) as total_gestiones,
                ${buildMotFinalExpr()},
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY nombre_ejecutivo
            HAVING SUM(total_gestiones) >= 1
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapMotAggRow)
            .sort((a, b) => b.FINAL - a.FINAL);
        res.json(rows);
    } catch (e) {
        console.error('Error en motivos ranking:', e);
        res.status(500).send(e.message);
    }
});

// Objeciones por Cartera / Mandante
router.get('/carteras', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureIliquidezColumn(pool);
        const w = getFilters(req);
        const sel = buildMotSelect();
        const q = `
            SELECT
                empresa,
                SUM(total_gestiones) as total_gestiones,
                ${buildMotFinalExpr()},
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY empresa
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapMotAggRow)
            .sort((a, b) => b.FINAL - a.FINAL);
        res.json(rows);
    } catch (e) {
        console.error('Error en motivos carteras:', e);
        res.status(500).send(e.message);
    }
});

const MOT_EV_MAP = {
    CESANTE: 'COALESCE(tp.CESANTE, 0) > 0',
    ILIQUIDEZ: 'COALESCE(tp.ILIQUIDEZ, 0) > 0',
    SOBREENDEUDADO: 'COALESCE(tp.SOBREENDEUDADO, 0) > 0',
    ENFERMEDAD: 'COALESCE(tp.ENFERMEDAD, 0) > 0',
    DESCONOCE: 'COALESCE(tp.DESCONOCE, 0) > 0',
    SINIESTRO: 'COALESCE(tp.SINIESTRO, 0) > 0',
    'FUERA PAIS': 'COALESCE(tp.FUERA_PAIS, 0) > 0',
    FUERA_PAIS: 'COALESCE(tp.FUERA_PAIS, 0) > 0',
    OLVIDO: 'COALESCE(tp.OLVIDO, 0) > 0',
    FALLECIDO: 'COALESCE(tp.FALLECIDO, 0) > 0',
    CATASTROFE: 'COALESCE(tp.CATASTROFE, 0) > 0',
    'NO QUIERE': 'COALESCE(tp.NO_QUIERE, 0) > 0',
    NO_QUIERE: 'COALESCE(tp.NO_QUIERE, 0) > 0',
};
const MOT_ANY_SQL = [
    'CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO', 'ENFERMEDAD', 'DESCONOCE',
    'SINIESTRO', 'FUERA_PAIS', 'OLVIDO', 'FALLECIDO', 'CATASTROFE', 'NO_QUIERE'
].map((c) => `COALESCE(tp.${c}, 0) > 0`).join(' OR ');

const MOT_FLAG_DEFS = [
    {
        col: 'CESANTE', code: 'CESANTE', label: 'Cesantía / Sin Empleo',
        rule: 'Pérdida de empleo, finiquito o ausencia de fuente laboral',
        keywords: ['cesante', 'sin trabajo', 'sin pega', 'no tengo pega', 'no tengo trabajo', 'desempleado', 'desempleada', 'desocupado', 'despedido', 'despidieron', 'me echaron', 'finiquito', 'sin ingresos', 'perdi el trabajo', 'perdi la pega', 'quede sin pega', 'no estoy trabajando', 'sin fuente laboral', 'trabajos esporadicos'],
    },
    {
        col: 'ILIQUIDEZ', code: 'ILIQUIDEZ', label: 'Falta de Liquidez / Espera Sueldo',
        rule: 'Restricción temporal de caja o espera de fecha de pago',
        keywords: ['no tengo plata', 'no tengo dinero', 'sin plata', 'sin lucas', 'no me han pagado', 'no me ha llegado el pago', 'esperando el sueldo', 'espero el sueldo', 'espero fin de mes', 'me pagan a fin de mes', 'cuando me paguen', 'esperar que me paguen', 'no llego a fin de mes', 'sin liquidez', 'corto de plata', 'corto de lucas', 'complicado de lucas', 'no tengo para pagar hoy', 'me pagan la quincena', 'a fin de mes pago'],
    },
    {
        col: 'SOBREENDEUDADO', code: 'SOBREENDEUDADO', label: 'Sobreendeudamiento',
        rule: 'Acumulación de múltiples obligaciones o insolvencia',
        keywords: ['sobreendeudado', 'endeudado', 'endeudada', 'muchas deudas', 'otras deudas', 'otras cuentas', 'no me alcanza', 'no alcanzo', 'tarjetas', 'prestamo', 'hipoteca', 'quiebra', 'insolvencia', 'bicicleta', 'apretado', 'apretada', 'colapsado'],
    },
    {
        col: 'ENFERMEDAD', code: 'ENFERMEDAD', label: 'Enfermedad / Salud',
        rule: 'Motivo médico, hospitalización o licencia médica',
        keywords: ['enfermedad', 'enfermo', 'enferma', 'hospital', 'hospitalizado', 'hospitalizada', 'clinica', 'tratamiento', 'diagnostico', 'cirugia', 'operacion', 'operaron', 'rehabilitacion', 'licencia medica', 'con licencia', 'medico', 'doctor', 'cancer', 'salud'],
    },
    {
        col: 'DESCONOCE', code: 'DESCONOCE', label: 'Desconoce Deuda',
        rule: 'Desconocimiento de obligación, fraude o error de cobro',
        keywords: ['desconoce', 'desconozco', 'no reconozco', 'no es mia', 'no saque', 'nunca saque', 'fraude', 'suplantacion', 'estafa', 'error del banco', 'equivocacion del banco', 'equivocacion de cobro', 'equivocacion de ustedes', 'hubo una equivocacion'],
    },
    {
        col: 'SINIESTRO', code: 'SINIESTRO', label: 'Siniestro / Robo',
        rule: 'Accidente, robo o pérdida material severa',
        keywords: ['siniestro', 'accidente', 'choque', 'robo', 'me robaron', 'asaltaron', 'desastre', 'terremoto', 'inundacion', 'incendio', 'se quemo'],
    },
    {
        col: 'FUERA_PAIS', code: 'FUERA PAIS', aliases: ['FUERA_PAIS', 'FUERA PAIS'], label: 'Fuera del País',
        rule: 'Titular en el extranjero o de viaje',
        keywords: ['extranjero', 'exterior', 'fuera del pais', 'fuera de chile', 'de viaje', 'otro pais', 'no estoy en chile', 'en el extranjero'],
    },
    {
        col: 'OLVIDO', code: 'OLVIDO', label: 'Olvido / Boleta',
        rule: 'Olvido de vencimiento o falta de recepción de boleta',
        keywords: ['olvido', 'se me olvido', 'me olvide', 'se me paso', 'se me fue', 'despiste', 'descuido', 'paso por alto', 'no me acorde', 'no recordaba', 'no me llego la boleta', 'no me llego el estado de cuenta', 'pense que estaba pagado', 'no sabia cuando vencia'],
    },
    {
        col: 'FALLECIDO', code: 'FALLECIDO', label: 'Fallecimiento',
        rule: 'Titular fallecido reportado en la gestión',
        keywords: ['fallecimiento', 'fallecio', 'fallecido', 'fallecida', 'murio', 'muerte', 'deceso', 'defuncion', 'finado', 'finada', 'difunto'],
    },
    {
        col: 'CATASTROFE', code: 'CATASTROFE', label: 'Catástrofe / Emergencia',
        rule: 'Emergencia climática o catástrofe natural',
        keywords: ['catastrofe', 'tormenta', 'huracan', 'tornado', 'evacuacion', 'aluvion', 'temporal'],
    },
    {
        col: 'NO_QUIERE', code: 'NO QUIERE', aliases: ['NO_QUIERE', 'NO QUIERE'], label: 'Renuencia / No Quiere Pagar',
        rule: 'Negativa expresa de pago',
        keywords: ['no quiero pagar', 'no voy a pagar', 'no pagare', 'no pienso pagar', 'me niego a pagar', 'decidi no pagar', 'no les voy a pagar', 'no pago nada'],
    },
];

router.get('/evidencia', async (req, res) => {
    try {
        const tipo = String(req.query.tipo || 'FINAL').trim().toUpperCase();
        const conditionSql = MOT_EV_MAP[tipo] || MOT_ANY_SQL;
        const data = await fetchEvidenciaCasos({
            reqQuery: req.query,
            conditionSql,
            excludeCi: true,
            flagDefs: MOT_FLAG_DEFS,
            selectedTipo: tipo,
        });
        res.json({ tipo, ...data });
    } catch (e) {
        console.error('Error en motivos evidencia:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;