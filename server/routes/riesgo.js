const express = require('express');
const router = express.Router();
const { fetchEvidenciaCasos } = require('../utils/evidenciaHelper');

const getFilters = (req) => {
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    let f = [];
    // Ajuste a bigint (numérico)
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

const RISK_COLS = ["INSULTO", "RECLAMO", "INCUMPLIMIENTO", "EQUIVOCADO", "YA PAGO"];

const round2 = (v) => Number(parseFloat(v || 0).toFixed(2));

const buildRiskSelect = () =>
    RISK_COLS.map(c => `(SUM(COALESCE("${c}", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "${c}"`).join(',');

const mapRiskAggRow = (row) => ({
    ...row,
    total_gestiones: Number(row.total_gestiones || 0),
    tiene_riesgo: Number(row.tiene_riesgo || 0),
    tasa_riesgo: round2(row.FINAL),
    insulto: round2(row.INSULTO),
    reclamo: round2(row.RECLAMO),
    incumplimiento: round2(row.INCUMPLIMIENTO),
    equivocado: round2(row.EQUIVOCADO),
    ya_pago: round2(row['YA PAGO'])
});

router.get('/cumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        
        // Atacamos a resumen_maestro
        const sel = buildRiskSelect();
        const q = `SELECT ${sel}, (SUM(tiene_riesgo)::float / NULLIF(SUM(total_gestiones), 0)) * 100 as "FINAL" FROM resumen_maestro ${w}`;
        
        const r = await pool.query(q);
        const data = r.rows[0] || {};
        
        const resu = RISK_COLS.map(k => ({ 
            item: k, 
            promedio: round2(data[k]) 
        }));
        resu.push({ item: "FINAL", promedio: round2(data.FINAL) });
        
        res.json(resu);
    } catch (e) { 
        console.error("Error en riesgo cumplimiento:", e);
        res.status(500).send(e.message); 
    }
});

router.get('/evolucion', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        
        const sel = buildRiskSelect();
        
        // Cambio de tabla a resumen_maestro
        const q = `SELECT ymd::text as fecha, ${sel}, (SUM(tiene_riesgo)::float / NULLIF(SUM(total_gestiones), 0)) * 100 as "FINAL" 
                  FROM resumen_maestro ${w} 
                  GROUP BY ymd ORDER BY ymd ASC`;
                  
        const r = await pool.query(q);
        res.json((r.rows || []).map(row => ({
            ...row,
            FINAL: round2(row.FINAL),
            INSULTO: round2(row.INSULTO),
            RECLAMO: round2(row.RECLAMO),
            INCUMPLIMIENTO: round2(row.INCUMPLIMIENTO),
            EQUIVOCADO: round2(row.EQUIVOCADO),
            'YA PAGO': round2(row['YA PAGO'])
        })));
    } catch (e) { 
        res.status(500).send(e.message); 
    }
});

// Ranking de Riesgo por Ejecutivo
router.get('/ranking', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildRiskSelect();
        const q = `
            SELECT
                nombre_ejecutivo,
                SUM(total_gestiones) as total_gestiones,
                SUM(COALESCE(tiene_riesgo, 0)) as tiene_riesgo,
                (SUM(tiene_riesgo)::float / NULLIF(SUM(total_gestiones), 0)) * 100 as "FINAL",
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY nombre_ejecutivo
            HAVING SUM(total_gestiones) >= 1
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapRiskAggRow)
            .sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
        res.json(rows);
    } catch (e) {
        console.error('Error en riesgo ranking:', e);
        res.status(500).send(e.message);
    }
});

// Exposición por Cartera / Mandante
router.get('/carteras', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildRiskSelect();
        const q = `
            SELECT
                empresa,
                SUM(total_gestiones) as total_gestiones,
                SUM(COALESCE(tiene_riesgo, 0)) as tiene_riesgo,
                (SUM(tiene_riesgo)::float / NULLIF(SUM(total_gestiones), 0)) * 100 as "FINAL",
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY empresa
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapRiskAggRow)
            .sort((a, b) => b.tasa_riesgo - a.tasa_riesgo);
        res.json(rows);
    } catch (e) {
        console.error('Error en riesgo carteras:', e);
        res.status(500).send(e.message);
    }
});

const RISK_EV_MAP = {
    INSULTO: 'COALESCE(tp.INSULTO, 0) > 0',
    RECLAMO: 'COALESCE(tp.RECLAMO, 0) > 0',
    INCUMPLIMIENTO: 'COALESCE(tp.INCUMPLIMIENTO, 0) > 0',
    EQUIVOCADO: 'COALESCE(tp.EQUIVOCADO, 0) > 0',
    'YA PAGO': 'COALESCE(tp.YA_PAGO, 0) > 0',
    YA_PAGO: 'COALESCE(tp.YA_PAGO, 0) > 0',
};
const RISK_ANY_SQL = Object.values(RISK_EV_MAP).slice(0, 5).join(' OR ');

const RISK_FLAG_DEFS = [
    {
        col: 'INSULTO',
        code: 'INSULTO',
        label: 'Hostilidad y Groserías',
        rule: 'Lenguaje ofensivo o agresivo detectado en la llamada',
        keywords: [
            'hueon', 'hueona', 'hueones', 'huea', 'hueas', 'hueando', 'hueado', 'mamahueo',
            'weon', 'weona', 'weones', 'wea', 'weas', 'wear', 'weando',
            'concha tu madre', 'concha de tu madre', 'concha su madre', 'concha de su madre', 'la concha', 'concha la lora',
            'conchetumadre', 'conchesumadre', 'ctm', 'chucha', 'chuchado', 'culiao', 'culiado', 'culiados',
            'puta', 'putas', 'mierda', 'carajo', 'estupido', 'estupida', 'idiota', 'imbecil',
            'tonta', 'tonto', 'callate', 'andate a la', 'andate a la mierda', 'andate a la cresta',
            'ladrones', 'estafadores', 'sinverguenza', 'miserable'
        ],
    },
    {
        col: 'RECLAMO',
        code: 'RECLAMO',
        label: 'Amenaza SERNAC / Reclamo',
        rule: 'Escalamiento regulatorio, denuncia o exigencia de cese de llamados',
        keywords: [
            'sernac', 'superintendencia', 'cmf',
            'reclamo', 'reclamos', 'reclamar', 'reclamando', 'reclame', 'reclamacion', 'voy a reclamar',
            'denuncia', 'denunciar', 'demanda', 'demandar', 'abogado', 'juicio', 'constancia',
            'acoso', 'acosando', 'hostigamiento', 'hostigando',
            'me llaman todos los dias', 'llaman todos los dias', 'dejen de llamar', 'no me llamen mas',
            'no quiero que me llamen', 'hasta cuando llaman', 'aburrido de que llamen', 'aburrida de que llamen',
            'aburro', 'aburrido', 'aburrida', 'aburre', 'me tiene aburrido', 'me tienen aburrido'
        ],
    },
    {
        col: 'INCUMPLIMIENTO',
        code: 'INCUMPLIMIENTO',
        label: 'Vulneración Ley de Cobranza',
        rule: 'Contacto Indirecto (CI) con revelación explícita de deuda o monto a tercero',
        keywords: [
            'deuda', 'mora', 'morosidad', 'cuota vencida', 'cuotas vencidas',
            'pesos', 'monto', 'saldo pendiente', 'credito cae', 'mantencion'
        ],
    },
    {
        col: 'EQUIVOCADO',
        code: 'EQUIVOCADO',
        label: 'Número Equivocado',
        rule: 'Descarte de titularidad o número reasignado/erróneo',
        keywords: [
            'equivocado', 'equivocada', 'equivocacion', 'equivocados', 'numero equivocado',
            'se equivoco de numero', 'no es el numero', 'no es el titular',
            'no conozco a esa persona', 'no conozco a nadie con ese nombre',
            'no vive aca', 'no vive aqui', 'este numero es nuevo', 'compre este chip',
            'marcaste mal', 'se equivoco', 'se equivocaron', 'telefono equivocado', 'no corresponde'
        ],
    },
    {
        col: 'YA_PAGO',
        code: 'YA PAGO',
        aliases: ['YA_PAGO', 'YA PAGO'],
        label: 'Cliente Ya Pagó',
        rule: 'Acreditación de pago o transferencia previa por parte del cliente',
        keywords: [
            'ya pague', 'ya cancele', 'pague ayer', 'pague hoy', 'esta pagado', 'esta pagada',
            'quedo pagado', 'quedo pagada', 'listo el pago', 'ya transferi', 'hice la transferencia',
            'ya deposite', 'comprobante de pago', 'descuento por planilla', 'me descontaron por planilla'
        ],
    },
];

router.get('/evidencia', async (req, res) => {
    try {
        const tipo = String(req.query.tipo || 'FINAL').trim().toUpperCase();
        const conditionSql = RISK_EV_MAP[tipo] || RISK_ANY_SQL;
        const data = await fetchEvidenciaCasos({
            reqQuery: req.query,
            conditionSql,
            excludeCi: false,
            flagDefs: RISK_FLAG_DEFS,
            selectedTipo: tipo,
        });
        res.json({ tipo, ...data });
    } catch (e) {
        console.error('Error en riesgo evidencia:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;