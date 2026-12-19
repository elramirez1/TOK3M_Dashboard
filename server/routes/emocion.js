const express = require('express');
const router = express.Router();

const getFilters = (req) => {
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    let f = [];
    // Ajuste: ymd como bigint (sin comillas)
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

// Estas columnas coinciden con los alias en resumen_maestro
const EMO_COLS = ["TRISTEZA", "MIEDO", "ENOJO", "ALIVIO", "PREOCUPACION"];

const round2 = (v) => Math.round(parseFloat(v || 0) * 100) / 100;

const buildEmoSelect = () =>
    EMO_COLS.map(c => `(SUM(COALESCE("${c}", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "${c}"`).join(',');

const buildEmoFinalExpr = () =>
    `(SUM(COALESCE("TOTAL_EMOCION", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "FINAL"`;

const mapEmoAggRow = (row) => {
    const out = {
        ...row,
        total_gestiones: Number(row.total_gestiones || 0),
        FINAL: round2(row.FINAL)
    };
    EMO_COLS.forEach(c => { out[c] = round2(row[c]); });
    return out;
};

router.get('/cumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildEmoSelect();
        const q = `SELECT ${sel}, ${buildEmoFinalExpr()} FROM resumen_maestro ${w}`;
        
        const r = await pool.query(q);
        const data = r.rows[0] || {};
        
        const resu = EMO_COLS.map(k => ({ 
            item: k, 
            promedio: round2(data[k]) 
        }));
        resu.push({ item: "FINAL", promedio: round2(data.FINAL) });
        res.json(resu);
    } catch (e) { 
        console.error("Error en emocion cumplimiento:", e);
        res.status(500).send(e.message); 
    }
});

router.get('/evolucion', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildEmoSelect();
        
        const q = `SELECT ymd as fecha, ${sel}, ${buildEmoFinalExpr()} 
                  FROM resumen_maestro ${w} 
                  GROUP BY ymd ORDER BY ymd`;
                  
        const r = await pool.query(q);
        res.json((r.rows || []).map(mapEmoAggRow));
    } catch (e) { 
        res.status(500).send(e.message); 
    }
});

// Ranking Emocional por Ejecutivo
router.get('/ranking', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildEmoSelect();
        const q = `
            SELECT
                nombre_ejecutivo,
                SUM(total_gestiones) as total_gestiones,
                ${buildEmoFinalExpr()},
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY nombre_ejecutivo
            HAVING SUM(total_gestiones) >= 1
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapEmoAggRow)
            .sort((a, b) => b.FINAL - a.FINAL);
        res.json(rows);
    } catch (e) {
        console.error('Error en emocion ranking:', e);
        res.status(500).send(e.message);
    }
});

// Clima Emocional por Cartera / Mandante
router.get('/carteras', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        const w = getFilters(req);
        const sel = buildEmoSelect();
        const q = `
            SELECT
                empresa,
                SUM(total_gestiones) as total_gestiones,
                ${buildEmoFinalExpr()},
                ${sel}
            FROM resumen_maestro
            ${w}
            GROUP BY empresa
        `;
        const r = await pool.query(q);
        const rows = (r.rows || [])
            .map(mapEmoAggRow)
            .sort((a, b) => b.FINAL - a.FINAL);
        res.json(rows);
    } catch (e) {
        console.error('Error en emocion carteras:', e);
        res.status(500).send(e.message);
    }
});

module.exports = router;