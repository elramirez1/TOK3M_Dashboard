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

    // Excluir CI por diseño del módulo: en terceros/recados no existe conversación emocional del titular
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

// 9 señales (5 afectivas + 4 conductuales) y 4 posturas mutuamente excluyentes
const SIGNAL_COLS = [
    'ALIVIO', 'COLABORACION',
    'PREOCUPACION', 'TRISTEZA', 'ENOJO', 'MIEDO',
    'SATURACION', 'EVASION', 'EMPATIA_EJEC'
];
const POSTURA_COLS = ['POSTURA_COLAB', 'POSTURA_TENSA', 'POSTURA_EVASIVA', 'POSTURA_NEUTRA'];
const ALL_PCT_COLS = [...SIGNAL_COLS, ...POSTURA_COLS];

let emocionColsChecked = false;
async function ensureEmocionCols(pool) {
    if (emocionColsChecked) return;
    const cols = [...ALL_PCT_COLS.filter(c => !['ALIVIO', 'PREOCUPACION', 'TRISTEZA', 'ENOJO', 'MIEDO'].includes(c)), 'CASOS_TENSION', 'CASOS_CONTENIDOS'];
    for (const c of cols) {
        try {
            await pool.query(`ALTER TABLE resumen_maestro ADD COLUMN "${c}" REAL DEFAULT 0`);
        } catch {
            // La columna ya existe en SQLite/Postgres
        }
    }
    emocionColsChecked = true;
}

const round2 = (v) => Math.round(parseFloat(v || 0) * 100) / 100;

const buildEmoSelect = () => {
    const pctSel = ALL_PCT_COLS.map(
        c => `(SUM(COALESCE("${c}", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "${c}"`
    ).join(',');
    const countSel = `SUM(COALESCE("CASOS_TENSION", 0)) as "CASOS_TENSION", SUM(COALESCE("CASOS_CONTENIDOS", 0)) as "CASOS_CONTENIDOS"`;
    return `${pctSel}, ${countSel}`;
};

const buildEmoFinalExpr = () =>
    `(SUM(COALESCE("TOTAL_EMOCION", 0) * total_gestiones) * 1.0 / NULLIF(SUM(total_gestiones), 0)) as "FINAL"`;

const mapEmoAggRow = (row) => {
    const out = {
        ...row,
        total_gestiones: Number(row.total_gestiones || 0),
        FINAL: round2(row.FINAL)
    };
    ALL_PCT_COLS.forEach(c => { out[c] = round2(row[c]); });
    out.CASOS_TENSION = Math.round(Number(row.CASOS_TENSION || 0));
    out.CASOS_CONTENIDOS = Math.round(Number(row.CASOS_CONTENIDOS || 0));
    out.TASA_CONTENCION = out.CASOS_TENSION > 0 ? round2((out.CASOS_CONTENIDOS * 100.0) / out.CASOS_TENSION) : 0;
    out.POSITIVO_NETO = round2(out.ALIVIO + out.COLABORACION);
    out.TENSION = round2(out.PREOCUPACION + out.TRISTEZA + out.ENOJO + out.MIEDO + out.SATURACION);
    out.BALANCE = round2(out.POSITIVO_NETO - out.TENSION);
    return out;
};

router.get('/cumplimiento', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureEmocionCols(pool);
        const w = getFilters(req);
        const sel = buildEmoSelect();
        const q = `SELECT ${sel}, ${buildEmoFinalExpr()} FROM resumen_maestro ${w}`;

        const r = await pool.query(q);
        const raw = r.rows[0] || {};
        const agg = mapEmoAggRow(raw);

        const resu = ALL_PCT_COLS.map(k => ({
            item: k,
            promedio: agg[k]
        }));
        resu.push({ item: 'TASA_CONTENCION', promedio: agg.TASA_CONTENCION });
        resu.push({ item: 'CASOS_TENSION', promedio: agg.CASOS_TENSION });
        resu.push({ item: 'CASOS_CONTENIDOS', promedio: agg.CASOS_CONTENIDOS });
        resu.push({ item: 'FINAL', promedio: agg.FINAL });
        res.json(resu);
    } catch (e) {
        console.error('Error en emocion cumplimiento:', e);
        res.status(500).send(e.message);
    }
});

router.get('/evolucion', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureEmocionCols(pool);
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

// Ranking Clima & Empatía por Ejecutivo
router.get('/ranking', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureEmocionCols(pool);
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
            .sort((a, b) => (b.BALANCE - a.BALANCE) || (b.TASA_CONTENCION - a.TASA_CONTENCION) || (b.total_gestiones - a.total_gestiones));
        res.json(rows);
    } catch (e) {
        console.error('Error en emocion ranking:', e);
        res.status(500).send(e.message);
    }
});

// Clima Conversacional por Cartera / Mandante
router.get('/carteras', async (req, res) => {
    try {
        const pool = req.app.get('pool');
        await ensureEmocionCols(pool);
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
            .sort((a, b) => (b.BALANCE - a.BALANCE) || (b.TASA_CONTENCION - a.TASA_CONTENCION) || (b.total_gestiones - a.total_gestiones));
        res.json(rows);
    } catch (e) {
        console.error('Error en emocion carteras:', e);
        res.status(500).send(e.message);
    }
});

module.exports = router;
