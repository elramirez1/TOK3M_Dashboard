const express = require('express');
const router = express.Router();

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

module.exports = router;