const express = require('express');
const router = express.Router();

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

module.exports = router;