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
        rule: 'Lenguaje ofensivo o agresión verbal dirigida detectada en la llamada (excluye error fonético cuota→puta y don→tonto)',
        keywords: [
            'hueon', 'hueona', 'hueones', 'huevon', 'huevona', 'huevones', 'huea', 'hueas', 'hueando', 'hueado', 'mamahueo',
            'weon', 'weona', 'weones', 'wevon', 'wevona', 'wevones', 'wea', 'weas', 'wear', 'weando',
            'concha tu madre', 'concha de tu madre', 'concha su madre', 'concha de su madre', 'la concha', 'concha la lora',
            'conchetumadre', 'conchesumadre', 'conchetumare', 'conchesumare', 'ctm', 'csm',
            'chucha', 'chuchado', 'culiao', 'culiado', 'culiados', 'culiada',
            'puta', 'putas', 'hijo de puta', 'hija de puta', 'hdp',
            'mierda', 'carajo', 'estupido', 'estupida', 'idiota', 'imbecil',
            'eres tonto', 'eres tonta', 'es un tonto', 'es una tonta', 'callate hueon', 'callate weon', 'callese',
            'andate a la', 'andate a la mierda', 'andate a la cresta', 'vayanse a la mierda', 'se vaya a la mierda',
            'ladrones', 'estafadores', 'estafador', 'estafadora', 'sinverguenza', 'sinverguenzas', 'delincuentes', 'miserable', 'miserables',
            'maricon', 'maricones', 'maraca', 'maracas',
            'maldito', 'maldita', 'malditos', 'malditas'
        ],
    },
    {
        col: 'RECLAMO',
        code: 'RECLAMO',
        label: 'Amenaza SERNAC / Reclamo',
        rule: 'Escalamiento regulatorio (SERNAC/CMF/Subtel), denuncia, hostigamiento o exigencia de cese de llamados',
        keywords: [
            'sernac', 'cernac', 'cermac', 'sernak', 'superintendencia', 'cmf', 'subtel',
            'fiscalia', 'carabineros', 'constancia en carabineros', 'dejar constancia en',
            'reclamo', 'reclamos', 'reclamar', 'reclamando', 'reclame', 'reclamacion', 'voy a reclamar',
            'denuncia', 'denunciar', 'demanda', 'demandar', 'abogado', 'juicio',
            'acoso', 'acosando', 'acosar', 'acosador', 'acosadora', 'acosada', 'acosado',
            'hostigamiento', 'hostigando', 'hostigan', 'hostigar', 'hostigarme', 'hostigandome',
            'me llaman todos los dias', 'todos los dias me llaman', 'llaman todos los dias',
            'llaman a cada rato', 'me llaman a cada rato', 'me llaman demasiado', 'me llaman todo el dia',
            'dejen de llamar', 'no me llamen mas', 'no me llame mas', 'no llamen mas',
            'para que no llamen', 'no me llamen', 'no llamen',
            'no quiero que me llamen', 'hasta cuando llaman',
            'dejen de molestar', 'no me molesten', 'no me moleste mas',
            'aburrido de que llamen', 'aburrida de que llamen', 'aburrida de contestar',
            'me tiene aburrido', 'me tienen aburrido', 'me tiene aburrida', 'me tienen aburrida',
            'estoy aburrido de', 'estoy aburrida de', 'me he aburrido de decir',
            'me tienen chato', 'me tienen chata', 'me tiene chato', 'me tiene chata'
        ],
    },
    {
        col: 'INCUMPLIMIENTO',
        code: 'INCUMPLIMIENTO',
        label: 'Vulneración Ley de Cobranza',
        rule: 'Contacto Indirecto (CI) donde el ejecutivo revela deuda, cuota, mora o cobranza a un tercero (excluye negativa legal y apellido Mora)',
        keywords: [
            'motivo del llamado es por la cuota', 'cuota de credito cae', 'cuota del cae',
            'con referencia a la cuota', 'con respecto a la cuota', 'credito universitario',
            'pago pendiente', 'cuota pendiente', 'cuota vencida', 'cuotas vencidas',
            'mantiene en atraso', 'en mora', 'dias de mora', 'morosidad',
            'es una empresa de cobranza', 'deuda total', 'saldo pendiente', 'monto adeudado'
        ],
    },
    {
        col: 'EQUIVOCADO',
        code: 'EQUIVOCADO',
        label: 'Número Equivocado',
        rule: 'Descarte explícito de número erróneo, desconocido o cambio de domicilio (excluye "¿equivocado o familiar?" y disputas "no corresponde el cobro")',
        keywords: [
            'numero equivocado', 'telefono equivocado', 'equivocado de numero', 'equivocada de numero',
            'se equivoco de numero', 'esta equivocado de numero', 'se equivocaron de numero',
            'no corresponde el numero', 'este numero no corresponde', 'no corresponde ese numero',
            'no es el numero de telefono', 'este no es el numero', 'no es su numero',
            'no conozco a esa persona', 'no conozco a nadie con ese nombre', 'no conozco a nadie',
            'ya no vive aca', 'ya no vive aqui', 'no vive aca', 'no vive aqui',
            'este numero es nuevo', 'compre este chip', 'marcaste mal', 'marco mal', 'marcaron mal',
            'no, estoy equivocado', 'no, se equivoco', 'no, equivocado'
        ],
    },
    {
        col: 'YA_PAGO',
        code: 'YA PAGO',
        aliases: ['YA_PAGO', 'YA PAGO'],
        label: 'Cliente Ya Pagó',
        rule: 'Acreditación de pago previo, cancelación o estado al día confirmado (excluye condicionales de oferta y negaciones)',
        keywords: [
            'ya pague', 'ya la pague', 'ya lo pague', 'ya las pague', 'ya los pague',
            'ya cancele', 'ya la cancele', 'ya lo cancele', 'ya las cancele', 'ya los cancele',
            'ya lo pagamos', 'ya la cancelamos', 'ya cancelamos',
            'pague ayer', 'pague hoy', 'cancele ayer', 'cancele hoy', 'pague hace', 'cancele hace',
            'esta pagado', 'esta pagada', 'ya esta pagado', 'ya esta pagada',
            'quedo pagado', 'quedo pagada', 'ya quedo pagado', 'ya quedo pagada',
            'esta cancelado', 'esta cancelada', 'ya esta cancelado', 'ya esta cancelada',
            'ya fue pagado', 'ya fue pagada', 'ya fue cancelado', 'ya fue cancelada',
            'listo el pago', 'ya hice el pago', 'ya realice el pago', 'yo realice el pago',
            'ya transferi', 'hice la transferencia', 'ya deposite',
            'comprobante de pago', 'descuento por planilla', 'me descontaron por planilla',
            'estoy al dia', 'veo que esta al dia', 'aparece al dia', 'figura al dia',
            'cliente al dia', 'el cae esta al dia', 'que esta al dia', 'que usted esta al dia',
            'no tengo ninguna deuda', 'no debo nada'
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