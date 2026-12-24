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
        rule: 'Pérdida de empleo, suspensión por cesantía, finiquito o ausencia laboral vigente (excluye preguntas respondidas "no" y "desocupado")',
        keywords: [
            'cesante', 'cesantes', 'cesantia', 'sesantia', 'sesante', 'asesante',
            'sin trabajo', 'sin pega', 'sin empleo', 'no tengo pega', 'no tengo trabajo',
            'no estoy trabajando', 'no estoy con trabajo', 'sin fuente laboral',
            'desempleado', 'desempleada', 'despedido', 'despedida', 'despidieron',
            'me echaron', 'mi despido', 'por despido', 'finiquito', 'sin ingresos',
            'perdi el trabajo', 'perdi mi trabajo', 'perdi la pega', 'perdi mi empleo',
            'quede sin pega', 'quede sin trabajo', 'me quede sin pega', 'me quede sin trabajo',
            'trabajos esporadicos'
        ],
    },
    {
        col: 'ILIQUIDEZ', code: 'ILIQUIDEZ', label: 'Falta de Liquidez / Espera Sueldo',
        rule: 'Falta temporal de caja, espera de fecha de pago/sueldo/depósito o dificultad económica declarada',
        keywords: [
            'no tengo plata', 'no tengo la plata', 'no tengo dinero', 'no tengo el dinero',
            'no tengo los fondos', 'no tengo los recursos', 'no tengo lucas', 'no tengo como pagar',
            'no cuento con el dinero', 'no cuento con la plata', 'no cuento con los recursos',
            'sin plata', 'sin dinero', 'sin lucas', 'sin liquidez', 'sin recursos', 'falta de liquidez',
            'no hay plata', 'no hay dinero', 'no hay lucas',
            'no me han pagado', 'no me ha llegado el pago', 'no me han depositado',
            'todavia no me pagan', 'aun no me pagan', 'no me pagan todavia', 'no me pagan hasta',
            'esperando el sueldo', 'espero el sueldo', 'esperando que me paguen', 'espero que me paguen',
            'esperando el pago', 'espero el pago', 'espero la quincena', 'esperando la quincena', 'esperando la pension',
            'espero fin de mes', 'me pagan a fin de mes', 'cuando me paguen', 'esperar que me paguen',
            'cuando me depositen', 'cuando cobre', 'cuando reciba el sueldo', 'recibo mi sueldo', 'recibo el sueldo',
            'me pagan la quincena', 'me pagan el sueldo', 'me pagan la pension', 'me pagan la jubilacion',
            'me pagan el', 'me pagan los', 'me depositan el', 'me depositan los',
            'a fin de mes pago', 'no llego a fin de mes', 'no me alcanza la plata',
            'corto de plata', 'corto de lucas', 'complicado de lucas', 'ando corto', 'estoy corto',
            'apretado de plata', 'apretada de plata', 'no tengo para pagar hoy',
            'problema economico', 'problemas economicos', 'dificultad economica', 'dificultades economicas',
            'situacion economica', 'complicado economicamente', 'inconveniente economico', 'bajos ingresos'
        ],
    },
    {
        col: 'SOBREENDEUDADO', code: 'SOBREENDEUDADO', label: 'Sobreendeudamiento',
        rule: 'Acumulación de múltiples deudas, exceso de gastos, insolvencia o insuficiencia de ingreso (excluye menciones simples de tarjeta/préstamo/hipoteca)',
        keywords: [
            'sobreendeudado', 'sobreendeudada', 'sobreendeudamiento', 'endeudado', 'endeudada',
            'muchas deudas', 'otras deudas', 'hartas deudas', 'demasiadas deudas',
            'otras cuentas', 'muchas cuentas', 'muchos gastos', 'exceso de gastos', 'hartos gastos',
            'demasiados gastos', 'gastos inesperados', 'gastos imprevistos',
            'no me alcanza', 'no alcanzo a pagar', 'no alcanzo a cubrir',
            'quiebra', 'ley de quiebra', 'insolvencia', 'liquidacion voluntaria',
            'haciendo bicicleta', 'estoy apretado', 'estoy apretada'
        ],
    },
    {
        col: 'ENFERMEDAD', code: 'ENFERMEDAD', label: 'Enfermedad / Licencia Médica',
        rule: 'Motivo médico, hospitalización, licencia médica o tratamiento real (excluye saludos "salud", "doctor"→don y Whisper "cancelar"→cáncer)',
        keywords: [
            'enfermedad', 'enfermo', 'enferma', 'me enferme', 'se enfermo',
            'hospitalizado', 'hospitalizada', 'hospitalizacion', 'internado', 'internada',
            'en el hospital', 'al hospital', 'del hospital', 'pagos del hospital',
            'en la clinica', 'fui a la clinica', 'la clinica', 'urgencia medica', 'urgencias',
            'tratamiento medico', 'estoy con tratamiento', 'en tratamiento',
            'diagnostico', 'cirugia', 'operaron', 'rehabilitacion', 'quimioterapia', 'quimio', 'dialisis',
            'licencia medica', 'con licencia', 'tengo licencia', 'mi licencia', 'la licencia', 'pago de licencia',
            'licencia maternal', 'licencia postnatal', 'reposo medico', 'en reposo',
            'problema de salud', 'problemas de salud', 'motivo de salud', 'motivos de salud',
            'tema de salud', 'temas de salud', 'delicado de salud', 'delicada de salud',
            'mal de salud', 'estado de salud', 'situacion de salud', 'condicion de salud', 'por salud',
            'gastos medicos', 'medicamentos', 'remedios', 'psiquiatrica', 'psiquiatrico', 'depresion',
            'fui al medico', 'ir al medico', 'al medico', 'del medico',
            'estoy en el doctor', 'fui al doctor', 'ir al doctor', 'me dijo el doctor',
            'tengo cancer', 'cancer de', 'enfermo de cancer', 'enferma de cancer', 'operaron de cancer'
        ],
    },
    {
        col: 'DESCONOCE', code: 'DESCONOCE', label: 'Desconoce Deuda',
        rule: 'Desconocimiento de obligación, fraude o negación de producto/crédito (excluye "lo desconozco" del ejecutivo y "la culpa no es mía")',
        keywords: [
            'no reconozco', 'no es mia', 'no es mio', 'no saque', 'nunca saque',
            'suplantacion', 'falsificaron', 'error del banco',
            'equivocacion del banco', 'equivocacion de cobro', 'equivocacion de ustedes', 'hubo una equivocacion',
            'desconozco cualquier deuda', 'desconozco esa deuda', 'desconozco la deuda', 'desconozco el contrato',
            'desconoce haber', 'intento de fraude', 'denuncia por fraude', 'fraude del banco',
            'no tengo nada con el banco', 'yo no tengo credito', 'yo no tengo cuenta', 'no tengo credito con el banco'
        ],
    },
    {
        col: 'SINIESTRO', code: 'SINIESTRO', label: 'Siniestro / Robo',
        rule: 'Accidente, robo, asalto o pérdida material severa (excluye homófonos como "incendio" de vencimiento, "desastre" de sistema, apellido "Choque" y siniestro de cesantía)',
        keywords: [
            'accidente', 'tuve un accidente', 'sufri un accidente', 'accidente laboral',
            'tuve un choque', 'un choque', 'me chocaron', 'chocaron',
            'me robaron', 'me lo robaron', 'me la robaron', 'se me robaron', 'le robaron',
            'sufri un robo', 'por robo', 'asaltaron', 'asalto', 'portonazo', 'encerrona',
            'me hackearon', 'me sacaron plata', 'me sacaron el dinero',
            'terremoto', 'inundacion', 'se quemo', 'se me quemo', 'un incendio', 'en el incendio'
        ],
    },
    {
        col: 'FUERA_PAIS', code: 'FUERA PAIS', aliases: ['FUERA_PAIS', 'FUERA PAIS'], label: 'Fuera del País',
        rule: 'Titular en el extranjero o de viaje (excluye homófonos de "historial/anterior" como "exterior" suelto)',
        keywords: [
            'extranjero', 'en el extranjero', 'desde el extranjero',
            'en el exterior', 'desde el exterior',
            'fuera del pais', 'fuera de chile', 'de viaje', 'estoy viajando',
            'otro pais', 'no estoy en chile', 'no estoy en el pais',
            'no me encuentro en chile', 'no me encuentro en el pais',
            'me fui del pais', 'me fui de chile', 'viviendo fuera'
        ],
    },
    {
        col: 'OLVIDO', code: 'OLVIDO', label: 'Olvido / Boleta',
        rule: 'Olvido de vencimiento, falta de notificación o creencia de haber pagado (excluye preguntas negadas y "se me olvidó" del ejecutivo)',
        keywords: [
            'olvido', 'se me olvido', 'me olvide', 'se me olvida', 'me olvido',
            'se me habia olvidado', 'me habia olvidado', 'se me ha olvidado', 'me he olvidado',
            'se le habia olvidado', 'lo habia olvidado', 'habia olvidado',
            'se me paso', 'se me fue', 'despiste', 'descuido', 'paso por alto', 'no me acorde', 'no recordaba',
            'no me llego la boleta', 'no me llego el estado de cuenta', 'no me ha llegado notificacion',
            'pense que estaba pagado', 'pense que estaba al dia', 'pense que habia pagado', 'crei que lo habia pagado',
            'no sabia cuando vencia'
        ],
    },
    {
        col: 'FALLECIDO', code: 'FALLECIDO', label: 'Fallecimiento',
        rule: 'Titular fallecido reportado en la gestión (excluye homófonos de "mora/molestia" y duelos de familiares en CD/CP)',
        keywords: [
            'fallecimiento', 'fallecio', 'fallecido', 'fallecida', 'fallecieron',
            'defuncion', 'difunto', 'difunta',
            'se murio', 'ya murio', 'el murio', 'ella murio', 'murio ayer', 'murio hace',
            'caballero murio', 'senor murio', 'senora murio', 'titular murio',
            'papa murio', 'padre murio', 'hermano murio', 'hermana murio'
        ],
    },
    {
        col: 'CATASTROFE', code: 'CATASTROFE', label: 'Catástrofe / Emergencia',
        rule: 'Emergencia climática o catástrofe natural (excluye "trabajo/suspensión temporal", apellidos y falsos positivos de audio)',
        keywords: [
            'catastrofe', 'aluvion', 'tormenta electrica', 'fuerte tormenta', 'por la tormenta',
            'temporal de lluvia', 'temporal de viento', 'fuerte temporal', 'se armo un temporal',
            'sistema frontal', 'zona de catastrofe', 'estado de catastrofe', 'emergencia climatica',
            'orden de evacuacion', 'evacuacion por', 'hubo un tornado'
        ],
    },
    {
        col: 'NO_QUIERE', code: 'NO QUIERE', aliases: ['NO_QUIERE', 'NO QUIERE'], label: 'Renuencia / No Quiere Pagar',
        rule: 'Negativa expresa de pago (excluye "lo voy a pagar" mal transcrito en CP y aplazamientos a fin de mes)',
        keywords: [
            'no quiero pagar', 'no voy a pagar', 'no le voy a pagar', 'no les voy a pagar',
            'no lo voy a pagar', 'no la voy a pagar', 'no voy a seguir pagando',
            'no pagare', 'no pienso pagar', 'no pienso pagarlo', 'no me interesa pagar',
            'no tengo intencion de pagar', 'me niego a pagar', 'decidi no pagar',
            'no voy a pagar nada', 'no voy a pagar ni un peso', 'no voy a pagar ni una huea',
            'no le voy a cancelar', 'no les voy a cancelar', 'no voy a cancelar'
        ],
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