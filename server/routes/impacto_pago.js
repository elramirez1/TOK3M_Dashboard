const express = require('express');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');

const router = express.Router();

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
const DATA_DIR = path.join(__dirname, '..', 'data');
const PAGOS_FILE = path.join(DATA_DIR, 'pagos_ruts.json');
const resumenCache = new Map();

const INTERNAL_PG_URL = 'postgresql://postgres:nSZObCCpVqAnEDphEuZDORPeMyrFziwF@postgres.railway.internal:5432/railway';
const PUBLIC_PG_URL = process.env.RAILWAY_DATABASE_URL ||
    'postgresql://postgres:nSZObCCpVqAnEDphEuZDORPeMyrFziwF@shortline.proxy.rlwy.net:50330/railway';
const useInternalPg = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.DATABASE_URL);
const pgPool = new Pool({
    connectionString: process.env.DATABASE_URL || (useInternalPg ? INTERNAL_PG_URL : PUBLIC_PG_URL),
    ssl: useInternalPg ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
});

let pagosMemCache = null;
let pagosMemTs = 0;

async function ensurePagosTable() {
    await pgPool.query(`
        CREATE TABLE IF NOT EXISTS pagos_ruts_archivo (
            id INTEGER PRIMARY KEY DEFAULT 1,
            simulado BOOLEAN DEFAULT FALSE,
            nombre_archivo TEXT,
            nota TEXT,
            ruts_json TEXT NOT NULL,
            total_ruts INTEGER DEFAULT 0,
            updated_at TEXT
        )
    `);
    await pgPool.query(`
        CREATE TABLE IF NOT EXISTS impacto_pago_ruts (
            ymd INTEGER NOT NULL,
            rut TEXT NOT NULL,
            empresa TEXT,
            ejecutivo TEXT,
            cod TEXT,
            ya_pago INTEGER DEFAULT 0,
            evaluacion REAL,
            ppm REAL,
            dur REAL,
            fase_corte TEXT,
            es_corte INTEGER DEFAULT 0,
            flags_json TEXT NOT NULL
        )
    `);
    await pgPool.query('CREATE INDEX IF NOT EXISTS idx_ipr_ymd ON impacto_pago_ruts(ymd)');
    await pgPool.query(`
        CREATE TABLE IF NOT EXISTS impacto_pago_snapshots (
            scope_key TEXT PRIMARY KEY,
            payload_json TEXT NOT NULL,
            updated_at TEXT
        )
    `);
}

const QA_16_META = [
    { key: 'SALUDO', label: 'Saludo Protocolar', fase: 'Apertura' },
    { key: 'PRESENTACION', label: 'Presentación Ejecutivo', fase: 'Apertura' },
    { key: 'EMPEX', label: 'Empresa Externa', fase: 'Apertura' },
    { key: 'ENCARGO', label: 'Empresa / Mandante', fase: 'Apertura' },
    { key: 'GRABADO', label: 'Aviso Grabación', fase: 'Apertura' },
    { key: 'TITULAR', label: 'Validación Titular', fase: 'Contacto' },
    { key: 'FAMILIAR', label: 'Indagación Familiar', fase: 'Contacto' },
    { key: 'CORDIALIDAD', label: 'Trato Cordial', fase: 'Contacto' },
    { key: 'RECADO', label: 'Recado Estructurado', fase: 'Contacto' },
    { key: 'INFORMACION', label: 'Información Deuda', fase: 'Negociación' },
    { key: 'MOTIVO', label: 'Indagación Motivo', fase: 'Negociación' },
    { key: 'OFERTA', label: 'Oferta Solución', fase: 'Negociación' },
    { key: 'CANALES', label: 'Canales de Pago', fase: 'Negociación' },
    { key: 'COPA', label: 'Compromiso Pago (COPA)', fase: 'Cierre' },
    { key: 'DUDAS', label: 'Consultas / Dudas', fase: 'Cierre' },
    { key: 'CIERRE', label: 'Cierre Formal', fase: 'Cierre' },
];

const EMO_META = [
    { key: 'EMPATIA_EJEC', label: 'Empatía del Ejecutivo' },
    { key: 'COLABORACION', label: 'Postura Colaborativa' },
    { key: 'ALIVIO', label: 'Alivio Cliente' },
    { key: 'PREOCUPACION', label: 'Preocupación Cliente' },
    { key: 'MIEDO', label: 'Miedo / Temor' },
    { key: 'TRISTEZA', label: 'Tristeza / Angustia' },
    { key: 'ENOJO', label: 'Enojo / Molestia' },
    { key: 'SATURACION', label: 'Saturación Cobranza' },
    { key: 'EVASION', label: 'Evasión Cliente' },
];

const MOTIVOS_META = [
    { key: 'CESANTE', label: 'Cesante / Sin Trabajo' },
    { key: 'ILIQUIDEZ', label: 'Iliquidez Temporal' },
    { key: 'SOBREENDEUDADO', label: 'Sobreendeudado' },
    { key: 'ENFERMEDAD', label: 'Enfermedad / Salud' },
    { key: 'DESCONOCE', label: 'Desconoce Deuda' },
    { key: 'SINIESTRO', label: 'Siniestro / Robo' },
    { key: 'FUERA_PAIS', label: 'Fuera del País' },
    { key: 'OLVIDO', label: 'Olvido' },
    { key: 'FALLECIDO', label: 'Fallecido' },
    { key: 'CATASTROFE', label: 'Catástrofe' },
    { key: 'NO_QUIERE', label: 'No Quiere Pagar' },
];

const RIESGOS_META = [
    { key: 'YA_PAGO', label: 'Cliente Dice Ya Pagó' },
    { key: 'RECLAMO', label: 'Amenaza Reclamo / SERNAC' },
    { key: 'INSULTO', label: 'Insultos / Agresividad' },
    { key: 'INCUMPLIMIENTO', label: 'Incumplimiento Ley 19.628' },
    { key: 'EQUIVOCADO', label: 'Teléfono Equivocado' },
];

const STOPWORDS_ES = new Set([
    'para', 'como', 'pero', 'porque', 'cuando', 'donde', 'quien', 'cual', 'cuales', 'esto', 'esta', 'este',
    'estos', 'estas', 'esos', 'esas', 'aqui', 'alla', 'entonces', 'luego', 'ahora', 'antes', 'despues',
    'siempre', 'nunca', 'también', 'tambien', 'solo', 'solamente', 'mucho', 'mucha', 'muchos', 'muchas',
    'poco', 'poca', 'todo', 'toda', 'todos', 'todas', 'nada', 'algo', 'alguien', 'ningun', 'ninguna',
    'usted', 'ustedes', 'nosotros', 'ellos', 'ellas', 'conmigo', 'contigo', 'sobre', 'entre', 'hacia',
    'desde', 'hasta', 'contra', 'segun', 'durante', 'mediante', 'hola', 'buenos', 'buenas', 'dias',
    'tardes', 'noches', 'gracias', 'favor', 'senor', 'senora', 'estimado', 'estimada', 'don', 'dona',
    'banco', 'invercard', 'invercar', 'sinvercar', 'itau', 'itabu', 'conde', 'condes', 'condel',
    'sendero', 'hites', 'privilege', 'financoop', 'llamando', 'llamo', 'llamada', 'numero', 'habla',
    'hablo', 'comunico', 'encargo', 'parte', 'tiene', 'tengo', 'tienen', 'puede', 'puedo', 'pueden',
    'estar', 'estoy', 'esta', 'estan', 'estaba', 'hacer', 'hago', 'hizo', 'seria', 'sido', 'siendo',
    'haber', 'habia', 'claro', 'bueno', 'mire', 'digame', 'perfecto', 'entiendo', 'correcto', 'vale',
    'listo', 'igual', 'mismo', 'misma', 'otra', 'otro', 'otros', 'otras', 'cada', 'bien', 'mas', 'menos',
    'aprox', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
    'octubre', 'noviembre', 'diciembre', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado',
    'domingo', 'pesos', 'cuota', 'fecha', 'pago', 'pagar', 'dias', 'aqui', 'alla', 'algo', 'eso', 'esa',
]);

function extractWordsAndBigrams(text) {
    const norm = String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const matches = norm.match(/\b[a-z]{4,18}\b/g);
    if (!matches) return { words: [], bigrams: [], totalWords: 0 };
    const filtered = [];
    const uniqueW = new Set();
    for (const w of matches) {
        if (!STOPWORDS_ES.has(w)) {
            filtered.push(w);
            uniqueW.add(w);
        }
    }
    const uniqueB = new Set();
    for (let i = 0; i < filtered.length - 1; i++) {
        const b = `${filtered[i]} ${filtered[i + 1]}`;
        if (filtered[i] !== filtered[i + 1]) uniqueB.add(b);
    }
    return { words: Array.from(uniqueW), bigrams: Array.from(uniqueB), totalWords: matches.length };
}

function normRut(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s) return '';
    // Si tiene guion (ej. 10.310.759-8 o 10310759-K), tomar el cuerpo numérico antes del guion
    if (s.includes('-')) {
        return s.split('-')[0].replace(/[^0-9]/g, '').replace(/^0+/, '');
    }
    const clean = s.replace(/[^0-9K]/g, '').replace(/^0+/, '');
    if (!clean) return '';
    // Si termina en K (DV sin guion), quitar la K
    if (clean.endsWith('K')) {
        return clean.slice(0, -1);
    }
    // Si tiene 9 dígitos sin guion (cuerpo 8 dígitos + DV numérico), quitar el DV final
    if (clean.length === 9 && /^\d{9}$/.test(clean)) {
        return clean.slice(0, -1);
    }
    return clean;
}

function extractRutsFromText(text) {
    const set = new Set();
    const lines = String(text || '').split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const parts = trimmed.split(/[,;\t]/);
        const colRut = (parts[0] || '').trim();
        if (!colRut || /^rut$/i.test(colRut)) continue;
        if (parts.length > 1) {
            const pVal = String(parts[1] || '').trim().toLowerCase();
            if (pVal === '0' || pVal === '0.0' || pVal === 'no' || pVal === 'false') continue;
        }
        const cleaned = normRut(colRut);
        if (cleaned.length >= 6 && cleaned.length <= 8 && /^\d+$/.test(cleaned)) {
            set.add(cleaned);
        }
    }
    return Array.from(set);
}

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

const dbAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });

const dbEach = (db, sql, params, onRow) =>
    new Promise((resolve, reject) => {
        db.each(
            sql,
            params,
            (err, row) => {
                if (!err && row) onRow(row);
            },
            (err, count) => (err ? reject(err) : resolve(count || 0))
        );
    });

async function readPagosStore() {
    if (pagosMemCache && Date.now() - pagosMemTs < 60000) {
        return pagosMemCache;
    }
    try {
        await ensurePagosTable();
        const res = await pgPool.query('SELECT * FROM pagos_ruts_archivo WHERE id = 1');
        if (res.rows && res.rows[0]) {
            const row = res.rows[0];
            const parsed = {
                simulado: Boolean(row.simulado),
                nombre_archivo: row.nombre_archivo || 'pagos_ruts.json',
                nota: row.nota || '',
                updated_at: row.updated_at || null,
                ruts: JSON.parse(row.ruts_json || '[]'),
            };
            pagosMemCache = parsed;
            pagosMemTs = Date.now();
            return parsed;
        }
        return null;
    } catch (err) {
        console.warn('Fallback a archivo local pagos_ruts.json:', err.message);
        if (!fs.existsSync(PAGOS_FILE)) return null;
        try {
            return JSON.parse(fs.readFileSync(PAGOS_FILE, 'utf8'));
        } catch {
            return null;
        }
    }
}

async function writePagosStore(payload) {
    resumenCache.clear();
    pagosMemCache = payload;
    pagosMemTs = Date.now();
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PAGOS_FILE, JSON.stringify(payload), 'utf8');
    await ensurePagosTable();
    await pgPool.query(
        `INSERT INTO pagos_ruts_archivo (id, simulado, nombre_archivo, nota, ruts_json, total_ruts, updated_at)
         VALUES (1, $1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           simulado = EXCLUDED.simulado,
           nombre_archivo = EXCLUDED.nombre_archivo,
           nota = EXCLUDED.nota,
           ruts_json = EXCLUDED.ruts_json,
           total_ruts = EXCLUDED.total_ruts,
           updated_at = EXCLUDED.updated_at`,
        [
            Boolean(payload.simulado),
            payload.nombre_archivo || 'pagos_ruts.json',
            payload.nota || '',
            JSON.stringify(payload.ruts || []),
            (payload.ruts || []).length,
            payload.updated_at || new Date().toISOString(),
        ]
    );
}

async function deletePagosStore() {
    resumenCache.clear();
    pagosMemCache = null;
    pagosMemTs = 0;
    if (fs.existsSync(PAGOS_FILE)) fs.unlinkSync(PAGOS_FILE);
    try {
        await ensurePagosTable();
        await pgPool.query('DELETE FROM pagos_ruts_archivo WHERE id = 1');
    } catch (err) {
        console.warn('Error borrando pagos_ruts_archivo en Railway:', err.message);
    }
}

const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

// Función de error complementaria (Abramowitz & Stegun) para p-value de Chi-cuadrado (gl=1)
function erfcApprox(x) {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.5 * z);
    const ans =
        t *
        Math.exp(
            -z * z -
                1.26551223 +
                t *
                    (1.00002368 +
                        t *
                            (0.37409196 +
                                t *
                                    (0.09678418 +
                                        t *
                                            (-0.18628806 +
                                                t *
                                                    (0.27886807 +
                                                        t *
                                                            (-1.13520398 +
                                                                t *
                                                                    (1.48851587 +
                                                                        t * (-0.82215223 + t * 0.17087277))))))))
        );
    return x >= 0 ? ans : 2 - ans;
}

function calcChi2Pval(a, b, c, d) {
    const n = a + b + c + d;
    const den = (a + b) * (c + d) * (a + c) * (b + d);
    if (!den) return { chi2: 0, pval: 1 };
    const chi2 = (n * (a * d - b * c) ** 2) / den;
    const pval = erfcApprox(Math.sqrt(chi2 / 2));
    return { chi2: round1(chi2), pval: Math.round(pval * 10000) / 10000 };
}

function buildBinaryImpact(itemsMeta, rutsList, accessor) {
    return itemsMeta.map((m) => {
        let nSi = 0, pSi = 0, nNo = 0, pNo = 0;
        for (const r of rutsList) {
            const val = accessor(r, m.key);
            if (val === null || val === undefined) continue;
            if (val === 1) {
                nSi += 1;
                if (r.pago) pSi += 1;
            } else {
                nNo += 1;
                if (r.pago) pNo += 1;
            }
        }
        const tasaSi = nSi > 0 ? round1((pSi * 100) / nSi) : 0;
        const tasaNo = nNo > 0 ? round1((pNo * 100) / nNo) : 0;
        const liftPts = nSi > 0 && nNo > 0 ? round1(tasaSi - tasaNo) : 0;
        const liftRel = tasaNo > 0 ? round1(((tasaSi - tasaNo) * 100) / tasaNo) : 0;
        const { chi2, pval } = calcChi2Pval(pSi, nSi - pSi, pNo, nNo - pNo);
        const significativo = nSi >= 15 && nNo >= 15 && pval < 0.05;
        return {
            key: m.key,
            label: m.label,
            fase: m.fase || null,
            n_si: nSi,
            pagos_si: pSi,
            tasa_si: tasaSi,
            n_no: nNo,
            pagos_no: pNo,
            tasa_no: tasaNo,
            lift_pts: liftPts,
            lift_rel_pct: liftRel,
            chi2,
            p_value: pval,
            significativo,
        };
    });
}

// GET /api/impacto-pago/archivo
router.get('/archivo', async (req, res) => {
    const data = await readPagosStore();
    if (!data) {
        return res.json({ cargado: false, total_ruts: 0, simulado: false });
    }
    res.json({
        cargado: true,
        total_ruts: (data.ruts || []).length,
        simulado: Boolean(data.simulado),
        nombre_archivo: data.nombre_archivo || 'pagos_ruts.json',
        updated_at: data.updated_at || null,
        nota: data.nota || '',
    });
});

// POST /api/impacto-pago/archivo (subir CSV/TXT/lista de RUTs reales -> Railway + local)
router.post('/archivo', async (req, res) => {
    try {
        const { contenido, ruts, nombre_archivo } = req.body || {};
        const parsed = Array.isArray(ruts)
            ? Array.from(new Set(ruts.map(normRut).filter((x) => x.length >= 6)))
            : extractRutsFromText(contenido);

        if (parsed.length === 0) {
            return res.status(400).json({ error: 'No se detectaron RUTs válidos en el archivo.' });
        }
        const payload = {
            simulado: false,
            nombre_archivo: nombre_archivo || 'ruts_pagos_reales.csv',
            updated_at: new Date().toISOString(),
            nota: 'Cargado en Railway PostgreSQL',
            ruts: parsed,
        };
        await writePagosStore(payload);
        res.json({
            ok: true,
            cargado: true,
            simulado: false,
            total_ruts: parsed.length,
            nombre_archivo: payload.nombre_archivo,
            updated_at: payload.updated_at,
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// POST /api/impacto-pago/simular (muestra aleatoria del 10% de RUTs)
router.post('/simular', async (req, res) => {
    let db;
    try {
        const { inicio, fin } = req.body || {};
        const ymdIni = parseInt(String(inicio || '2026-12-01').replace(/-/g, ''), 10) || 20261201;
        const ymdFin = parseInt(String(fin || '2026-12-31').replace(/-/g, ''), 10) || 20261231;
        db = await openDbReadOnly();
        const rows = await dbAll(
            db,
            `SELECT DISTINCT [RUT CLIENTE] as rut FROM TRANSCRIPCION_PROCESADA
             WHERE YMD BETWEEN ? AND ? AND [RUT CLIENTE] IS NOT NULL AND TRIM([RUT CLIENTE]) != ''`,
            [ymdIni, ymdFin]
        );
        const allNorm = Array.from(new Set(rows.map((r) => normRut(r.rut)).filter((x) => x.length >= 7)));
        // Selección determinista/aleatoria ~10%
        const shuffled = allNorm.slice().sort(() => Math.random() - 0.5);
        const targetCount = Math.max(1, Math.round(shuffled.length * 0.1));
        const sample = shuffled.slice(0, targetCount);

        const payload = {
            simulado: true,
            nombre_archivo: 'simulacion_10pct_pagos.json',
            updated_at: new Date().toISOString(),
            nota: `Simulación temporal (~10%: ${sample.length} de ${allNorm.length} RUTs del período ${ymdIni}-${ymdFin})`,
            ruts: sample,
        };
        await writePagosStore(payload);
        res.json({
            ok: true,
            cargado: true,
            simulado: true,
            total_ruts: sample.length,
            universo_ruts: allNorm.length,
            nombre_archivo: payload.nombre_archivo,
            updated_at: payload.updated_at,
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

// DELETE /api/impacto-pago/archivo
router.delete('/archivo', async (req, res) => {
    await deletePagosStore();
    res.json({ ok: true, cargado: false });
});

// GET /api/impacto-pago/resumen
router.get('/resumen', async (req, res) => {
    let db;
    try {
        const pagosData = await readPagosStore();
        if (!pagosData || !Array.isArray(pagosData.ruts) || pagosData.ruts.length === 0) {
            return res.json({ sin_archivo: true });
        }
        const pagosSet = new Set(pagosData.ruts.map(normRut));

        const { inicio, fin, empresas, ejecutivos, contactos, excluirYaPago } = req.query;
        const excludeYaPagoCalls = String(excluirYaPago || 'true') === 'true';

        const cacheKey = JSON.stringify([
            pagosData.updated_at || '',
            inicio || '',
            fin || '',
            empresas || '',
            ejecutivos || '',
            contactos || '',
            excludeYaPagoCalls,
        ]);
        if (resumenCache.has(cacheKey)) {
            return res.json(resumenCache.get(cacheKey));
        }

        const hasLocalSqlite = fs.existsSync(DB_PATH);
        let ymdIni = inicio ? parseInt(String(inicio).replace(/-/g, ''), 10) : NaN;
        let ymdFin = fin ? parseInt(String(fin).replace(/-/g, ''), 10) : NaN;
        let autoMes = false;

        const yaPagoRuts = new Set();
        let groupedRows = [];

        if (hasLocalSqlite) {
            db = await openDbReadOnly();
            if (Number.isNaN(ymdIni) || Number.isNaN(ymdFin)) {
                const ult = await dbAll(
                    db,
                    'SELECT MIN(YMD) as mn, MAX(YMD) as mx FROM TRANSCRIPCION_PROCESADA WHERE YM = (SELECT MAX(YM) FROM TRANSCRIPCION_PROCESADA)'
                );
                ymdIni = Number(ult[0]?.mn || 20261201);
                ymdFin = Number(ult[0]?.mx || 20261231);
                autoMes = true;
            }

            const conds = [`[RUT CLIENTE] IS NOT NULL AND TRIM([RUT CLIENTE]) != ''`, 'YMD BETWEEN ? AND ?'];
            const params = [ymdIni, ymdFin];
            const addInFilter = (col, val) => {
                if (val && val !== 'null' && val !== '') {
                    const arr = String(val).split(',').map((s) => s.trim()).filter(Boolean);
                    if (arr.length > 0) {
                        conds.push(`${col} IN (${arr.map(() => '?').join(',')})`);
                        params.push(...arr);
                    }
                }
            };
            addInFilter('EMPRESA', empresas);
            addInFilter('[NOMBRE EJECUTIVO]', ejecutivos);
            addInFilter('[CODIGO CONTACTO]', contactos);

            const baseWhere = conds.join(' AND ');
            const yaPagoRows = await dbAll(
                db,
                `SELECT DISTINCT [RUT CLIENTE] as rut_raw FROM TRANSCRIPCION_PROCESADA WHERE ${baseWhere} AND YA_PAGO = 1`,
                params
            );
            for (const r of yaPagoRows) {
                const nr = normRut(r.rut_raw);
                if (nr) yaPagoRuts.add(nr);
            }

            const mainWhere = excludeYaPagoCalls ? `${baseWhere} AND COALESCE(YA_PAGO, 0) = 0` : baseWhere;
            const aggSelect = [
                '[RUT CLIENTE] as rut_raw',
                'COUNT(*) as llamadas',
                "SUM(CASE WHEN [CODIGO CONTACTO] = 'CP' THEN 1 ELSE 0 END) as cpCount",
                "SUM(CASE WHEN [CODIGO CONTACTO] = 'CD' THEN 1 ELSE 0 END) as cdCount",
                'SUM(CASE WHEN EVALUACION IS NOT NULL THEN EVALUACION * 100 ELSE 0 END) as evalSum',
                'SUM(CASE WHEN EVALUACION IS NOT NULL THEN 1 ELSE 0 END) as evalN',
                'SUM(CASE WHEN PPM > 0 AND PPM < 400 THEN PPM ELSE 0 END) as ppmSum',
                'SUM(CASE WHEN PPM > 0 AND PPM < 400 THEN 1 ELSE 0 END) as ppmN',
                'SUM(CASE WHEN DUR > 0 THEN DUR ELSE 0 END) as durSum',
                'SUM(CASE WHEN DUR > 0 THEN 1 ELSE 0 END) as durN',
                "SUBSTR(MAX(printf('%08d', COALESCE(YMD, 0)) || '|' || COALESCE([NOMBRE EJECUTIVO], 'Sin Ejecutivo')), 10) as lastEjecutivo",
                "SUBSTR(MAX(printf('%08d', COALESCE(YMD, 0)) || '|' || COALESCE(EMPRESA, 'Sin Empresa')), 10) as lastEmpresa",
                "SUBSTR(MAX(printf('%08d', COALESCE(YMD, 0)) || '|' || COALESCE(FASE_CORTE, '')), 10) as lastFaseCorte",
                'MAX(COALESCE(ES_CORTE_ABRUPTO, 0)) as corteAbrupto',
                ...QA_16_META.map((m) => `MAX(${m.key}) as ${m.key}`),
                ...EMO_META.map((m) => `MAX(COALESCE(${m.key}, 0)) as ${m.key}`),
                ...MOTIVOS_META.map((m) => `MAX(COALESCE(${m.key}, 0)) as ${m.key}`),
                ...RIESGOS_META.map((m) => `MAX(COALESCE(${m.key}, 0)) as ${m.key}`),
            ];
            groupedRows = await dbAll(
                db,
                `SELECT ${aggSelect.join(', ')} FROM TRANSCRIPCION_PROCESADA WHERE ${mainWhere} GROUP BY [RUT CLIENTE]`,
                params
            );
        } else {
            await ensurePagosTable();
            if (Number.isNaN(ymdIni) || Number.isNaN(ymdFin)) {
                const ultPg = await pgPool.query('SELECT MIN(ymd) as mn, MAX(ymd) as mx FROM impacto_pago_ruts');
                ymdIni = Number(ultPg.rows[0]?.mn || 20261201);
                ymdFin = Number(ultPg.rows[0]?.mx || 20261231);
                autoMes = true;
            }
            const pgConds = ['ymd BETWEEN $1 AND $2'];
            const pgParams = [ymdIni, ymdFin];
            const addPgFilter = (col, val) => {
                if (val && val !== 'null' && val !== '') {
                    const arr = String(val).split(',').map((s) => s.trim()).filter(Boolean);
                    if (arr.length > 0) {
                        pgParams.push(arr);
                        pgConds.push(`${col} = ANY($${pgParams.length}::text[])`);
                    }
                }
            };
            addPgFilter('empresa', empresas);
            addPgFilter('ejecutivo', ejecutivos);
            addPgFilter('cod', contactos);

            const pgRes = await pgPool.query(
                `SELECT ymd, rut, empresa, ejecutivo, cod, ya_pago, evaluacion, ppm, dur, fase_corte, es_corte, flags_json
                 FROM impacto_pago_ruts WHERE ${pgConds.join(' AND ')}`,
                pgParams
            );
            const pgMap = new Map();
            for (const row of pgRes.rows) {
                const rut = normRut(row.rut);
                if (!rut) continue;
                if (row.ya_pago === 1) {
                    yaPagoRuts.add(rut);
                    if (excludeYaPagoCalls) continue;
                }
                let g = pgMap.get(rut);
                if (!g) {
                    g = {
                        rut_raw: rut,
                        llamadas: 0,
                        cpCount: 0,
                        cdCount: 0,
                        evalSum: 0,
                        evalN: 0,
                        ppmSum: 0,
                        ppmN: 0,
                        durSum: 0,
                        durN: 0,
                        lastYmd: 0,
                        lastEjecutivo: row.ejecutivo || 'Sin Ejecutivo',
                        lastEmpresa: row.empresa || 'Sin Empresa',
                        lastFaseCorte: row.fase_corte || null,
                        corteAbrupto: 0,
                    };
                    for (const m of QA_16_META) g[m.key] = null;
                    for (const m of EMO_META) g[m.key] = 0;
                    for (const m of MOTIVOS_META) g[m.key] = 0;
                    for (const m of RIESGOS_META) g[m.key] = 0;
                    pgMap.set(rut, g);
                }
                g.llamadas += 1;
                if (row.cod === 'CP') g.cpCount += 1;
                if (row.cod === 'CD') g.cdCount += 1;
                if (row.evaluacion !== null && row.evaluacion !== undefined) {
                    g.evalSum += Number(row.evaluacion) * 100;
                    g.evalN += 1;
                }
                if (row.ppm > 0 && row.ppm < 400) {
                    g.ppmSum += Number(row.ppm);
                    g.ppmN += 1;
                }
                if (row.dur > 0) {
                    g.durSum += Number(row.dur);
                    g.durN += 1;
                }
                if (row.es_corte === 1) g.corteAbrupto = 1;
                if ((row.ymd || 0) >= g.lastYmd) {
                    g.lastYmd = row.ymd || 0;
                    if (row.ejecutivo) g.lastEjecutivo = row.ejecutivo;
                    if (row.empresa) g.lastEmpresa = row.empresa;
                    if (row.fase_corte) g.lastFaseCorte = row.fase_corte;
                }
                const fl = JSON.parse(row.flags_json || '{}');
                for (const m of QA_16_META) {
                    const v = fl[m.key];
                    if (v === 1) g[m.key] = 1;
                    else if (v === 0 && g[m.key] === null) g[m.key] = 0;
                }
                for (const m of EMO_META) if (fl[m.key] === 1) g[m.key] = 1;
                for (const m of MOTIVOS_META) if (fl[m.key] === 1) g[m.key] = 1;
                for (const m of RIESGOS_META) if (fl[m.key] === 1) g[m.key] = 1;
            }
            groupedRows = Array.from(pgMap.values());
        }

        const rutMap = new Map();
        let llamadasConsideradas = 0;

        for (const row of groupedRows) {
            const rut = normRut(row.rut_raw);
            if (!rut) continue;
            llamadasConsideradas += Number(row.llamadas || 0);

            let agg = rutMap.get(rut);
            if (!agg) {
                agg = {
                    rut,
                    pago: pagosSet.has(rut),
                    llamadas: 0,
                    cpCount: 0,
                    cdCount: 0,
                    evalSum: 0,
                    evalN: 0,
                    ppmSum: 0,
                    ppmN: 0,
                    durSum: 0,
                    durN: 0,
                    lastEjecutivo: row.lastEjecutivo || 'Sin Ejecutivo',
                    lastEmpresa: row.lastEmpresa || 'Sin Empresa',
                    lastFaseCorte: row.lastFaseCorte || null,
                    corteAbrupto: 0,
                    qa: {},
                    emo: {},
                    mot: {},
                    rie: {},
                };
                for (const m of QA_16_META) agg.qa[m.key] = null;
                for (const m of EMO_META) agg.emo[m.key] = 0;
                for (const m of MOTIVOS_META) agg.mot[m.key] = 0;
                for (const m of RIESGOS_META) agg.rie[m.key] = 0;
                rutMap.set(rut, agg);
            }
            agg.llamadas += Number(row.llamadas || 0);
            agg.cpCount += Number(row.cpCount || 0);
            agg.cdCount += Number(row.cdCount || 0);
            agg.evalSum += Number(row.evalSum || 0);
            agg.evalN += Number(row.evalN || 0);
            agg.ppmSum += Number(row.ppmSum || 0);
            agg.ppmN += Number(row.ppmN || 0);
            agg.durSum += Number(row.durSum || 0);
            agg.durN += Number(row.durN || 0);
            if (row.corteAbrupto === 1) agg.corteAbrupto = 1;
            if (row.lastEjecutivo) agg.lastEjecutivo = row.lastEjecutivo;
            if (row.lastEmpresa) agg.lastEmpresa = row.lastEmpresa;
            if (row.lastFaseCorte) agg.lastFaseCorte = row.lastFaseCorte;

            for (const m of QA_16_META) {
                const v = row[m.key];
                if (v === 1) agg.qa[m.key] = 1;
                else if (v === 0 && agg.qa[m.key] === null) agg.qa[m.key] = 0;
            }
            for (const m of EMO_META) if (row[m.key] === 1) agg.emo[m.key] = 1;
            for (const m of MOTIVOS_META) if (row[m.key] === 1) agg.mot[m.key] = 1;
            for (const m of RIESGOS_META) if (row[m.key] === 1) agg.rie[m.key] = 1;
        }

        let yaPagoVerificados = 0;
        for (const nr of yaPagoRuts) {
            if (pagosSet.has(nr)) yaPagoVerificados += 1;
        }

        const rutsList = Array.from(rutMap.values()).map((r) => ({
            ...r,
            nota_prom: r.evalN > 0 ? round1(r.evalSum / r.evalN) : 0,
            ppm_prom: r.ppmN > 0 ? round1(r.ppmSum / r.ppmN) : 0,
            dur_prom: r.durN > 0 ? round1(r.durSum / r.durN) : 0,
        }));

        const totalRuts = rutsList.length;
        const rutsPagaron = rutsList.filter((r) => r.pago).length;
        const tasaPagoPct = totalRuts > 0 ? round1((rutsPagaron * 100) / totalRuts) : 0;

        // Nota promedio pagadores vs no pagadores
        const pagList = rutsList.filter((r) => r.pago && r.evalN > 0);
        const noPagList = rutsList.filter((r) => !r.pago && r.evalN > 0);
        const notaPag = pagList.length > 0 ? round1(pagList.reduce((a, b) => a + b.nota_prom, 0) / pagList.length) : 0;
        const notaNoPag = noPagList.length > 0 ? round1(noPagList.reduce((a, b) => a + b.nota_prom, 0) / noPagList.length) : 0;

        // Cumplimiento COPA
        const conCopa = rutsList.filter((r) => r.qa.COPA === 1);
        const sinCopaCp = rutsList.filter((r) => r.cpCount > 0 && r.qa.COPA === 0);
        const conCopaPag = conCopa.filter((r) => r.pago).length;
        const sinCopaPag = sinCopaCp.filter((r) => r.pago).length;
        const pagosSinCopa = rutsList.filter((r) => r.pago && r.qa.COPA !== 1).length;

        // 1. Impacto 16 QA
        const impactoQa = buildBinaryImpact(QA_16_META, rutsList, (r, k) => r.qa[k])
            .sort((a, b) => b.lift_pts - a.lift_pts);

        // 2. Impacto Emociones y Posturas
        const impactoEmociones = buildBinaryImpact(EMO_META, rutsList, (r, k) => r.emo[k])
            .sort((a, b) => b.lift_pts - a.lift_pts);

        // 2b. Impacto Riesgos & Ley 19.628
        const impactoRiesgos = buildBinaryImpact(RIESGOS_META, rutsList, (r, k) => r.rie[k])
            .sort((a, b) => b.lift_pts - a.lift_pts);

        // 2c. Impacto Motivos de No Pago (misma estructura Sí vs No + Lift)
        const impactoMotivos = buildBinaryImpact(MOTIVOS_META, rutsList, (r, k) => r.mot[k])
            .sort((a, b) => b.lift_pts - a.lift_pts);

        // 3. Todas las variables del proyecto (16 QA + 9 Emociones + 11 Motivos + 5 Riesgos = 41)
        const todasVariables = [
            ...impactoQa.map((x) => ({ ...x, grupo: 'Calidad QA' })),
            ...impactoEmociones.map((x) => ({ ...x, grupo: 'Emoción / Postura' })),
            ...impactoMotivos.map((x) => ({ ...x, grupo: 'Motivo No Pago' })),
            ...impactoRiesgos.map((x) => ({ ...x, grupo: 'Riesgo / Ley' })),
        ].sort((a, b) => b.chi2 - a.chi2);

        const significativas = todasVariables.filter((x) => x.significativo);

        const drivers = [
            ...impactoQa.filter((x) => x.n_si >= 10 && x.n_no >= 10).map((x) => ({ ...x, grupo: 'Calidad QA' })),
            ...impactoEmociones.filter((x) => x.n_si >= 10 && x.n_no >= 10).map((x) => ({ ...x, grupo: 'Emoción / Postura' })),
        ].sort((a, b) => Math.abs(b.lift_pts) - Math.abs(a.lift_pts));

        // 4. Tramos de Nota QA (cada 5% desde 50% en adelante)
        const tramosDef = [
            { id: '<50', label: '< 50%', min: 0, max: 49.99 },
            { id: '50-54', label: '50–54%', min: 50, max: 54.99 },
            { id: '55-59', label: '55–59%', min: 55, max: 59.99 },
            { id: '60-64', label: '60–64%', min: 60, max: 64.99 },
            { id: '65-69', label: '65–69%', min: 65, max: 69.99 },
            { id: '70-74', label: '70–74%', min: 70, max: 74.99 },
            { id: '75-79', label: '75–79%', min: 75, max: 79.99 },
            { id: '80-84', label: '80–84%', min: 80, max: 84.99 },
            { id: '85-89', label: '85–89%', min: 85, max: 89.99 },
            { id: '90-94', label: '90–94%', min: 90, max: 94.99 },
            { id: '95-100', label: '95–100%', min: 95, max: 100.1 },
        ];
        const notasValidas = rutsList.filter((r) => r.evalN > 0).map((r) => r.nota_prom).sort((a, b) => a - b);
        const totalEvalRuts = notasValidas.length;
        const notaPromedioFiltro = totalEvalRuts > 0 ? round1(notasValidas.reduce((a, b) => a + b, 0) / totalEvalRuts) : 0;
        const notaMedianaFiltro = totalEvalRuts > 0 ? round1(notasValidas[Math.floor(totalEvalRuts / 2)]) : 0;
        const notaP25Filtro = totalEvalRuts > 0 ? round1(notasValidas[Math.floor(totalEvalRuts * 0.25)]) : 0;
        const notaP75Filtro = totalEvalRuts > 0 ? round1(notasValidas[Math.floor(totalEvalRuts * 0.75)]) : 0;
        const findTramo = (val) => (tramosDef.find((t) => val >= t.min && val <= t.max) || tramosDef[0]).label;

        const tramosNota = tramosDef.map((t) => {
            const sub = rutsList.filter((r) => r.evalN > 0 && r.nota_prom >= t.min && r.nota_prom <= t.max);
            const pag = sub.filter((r) => r.pago).length;
            return {
                tramo: t.label,
                ruts: sub.length,
                pct_volumen: totalEvalRuts > 0 ? round1((sub.length * 100) / totalEvalRuts) : 0,
                pagaron: pag,
                tasa_pago_pct: sub.length > 0 ? round1((pag * 100) / sub.length) : 0,
                es_promedio: notaPromedioFiltro >= t.min && notaPromedioFiltro <= t.max,
                es_mediana: notaMedianaFiltro >= t.min && notaMedianaFiltro <= t.max,
            };
        });
        const notaStats = {
            promedio: notaPromedioFiltro,
            mediana: notaMedianaFiltro,
            p25: notaP25Filtro,
            p75: notaP75Filtro,
            tramo_promedio: findTramo(notaPromedioFiltro),
            tramo_mediana: findTramo(notaMedianaFiltro),
        };

        // Helper compartido para distribución + estadísticas de posicionamiento (Promedio, Mediana, P25-P75)
        const buildBandStats = (defs, valueGetter) => {
            const vals = rutsList.map(valueGetter).filter((v) => v > 0).sort((a, b) => a - b);
            const nTot = vals.length;
            const promedio = nTot > 0 ? round1(vals.reduce((a, b) => a + b, 0) / nTot) : 0;
            const mediana = nTot > 0 ? round1(vals[Math.floor(nTot / 2)]) : 0;
            const p25 = nTot > 0 ? round1(vals[Math.floor(nTot * 0.25)]) : 0;
            const p75 = nTot > 0 ? round1(vals[Math.floor(nTot * 0.75)]) : 0;
            const findBand = (v) => (defs.find((b) => b.check(v)) || defs[0]).label;
            const rows = defs.map((b) => {
                const sub = rutsList.filter((r) => b.check(valueGetter(r)));
                const pag = sub.filter((r) => r.pago).length;
                const subVals = sub.map(valueGetter).filter((v) => v > 0);
                const subEval = sub.filter((r) => r.evalN > 0);
                const subCopa = sub.filter((r) => r.qa.COPA === 1).length;
                const totalMin = sub.reduce((acc, r) => acc + (r.durSum || 0), 0) / 60;
                return {
                    banda: b.label,
                    ruts: sub.length,
                    pct_volumen: nTot > 0 ? round1((sub.length * 100) / nTot) : 0,
                    pagaron: pag,
                    pct_pagos: rutsPagaron > 0 ? round1((pag * 100) / rutsPagaron) : 0,
                    tasa_pago_pct: sub.length > 0 ? round1((pag * 100) / sub.length) : 0,
                    val_prom: subVals.length > 0 ? round1(subVals.reduce((a, c) => a + c, 0) / subVals.length) : 0,
                    nota_qa_pct: subEval.length > 0 ? round1(subEval.reduce((a, r) => a + r.nota_prom, 0) / subEval.length) : 0,
                    copa_pct: sub.length > 0 ? round1((subCopa * 100) / sub.length) : 0,
                    min_por_pago: pag > 0 ? round1(totalMin / pag) : 0,
                    es_promedio: b.check(promedio),
                    es_mediana: b.check(mediana),
                };
            });
            return {
                rows,
                stats: {
                    promedio,
                    mediana,
                    p25,
                    p75,
                    tramo_promedio: findBand(promedio),
                    tramo_mediana: findBand(mediana),
                },
            };
        };

        // 5b. Tramos de Duración del Audio (segundos)
        const durDef = [
            { label: '< 20s (Corte)', check: (d) => d > 0 && d < 20 },
            { label: '20–44s (Breve)', check: (d) => d >= 20 && d < 45 },
            { label: '45–89s (Media)', check: (d) => d >= 45 && d < 90 },
            { label: '90–149s (Larga)', check: (d) => d >= 90 && d < 150 },
            { label: '≥ 150s (Extensa)', check: (d) => d >= 150 },
        ];
        const { rows: tramosDuracion, stats: durStats } = buildBandStats(durDef, (r) => r.dur_prom);

        let palabrasProPago = [];
        let palabrasNoPago = [];
        let bigramasProPago = [];
        let bigramasNoPago = [];
        let tramosPalabras = [];
        const tmScopeKey = JSON.stringify([empresas || '', contactos || '', excludeYaPagoCalls]);

        if (hasLocalSqlite && db) {
            // 5c. Text Mining vs Pago (palabras, bigramas y extensión del diálogo en TRANSCRIPCION)
            const tmConds = [
                'FECHA_GESTION BETWEEN ? AND ?',
                "RUT_CLIENTE IS NOT NULL AND TRIM(RUT_CLIENTE) != ''",
                'TRANSCRIPCION IS NOT NULL AND LENGTH(TRANSCRIPCION) >= 30',
            ];
            const tmParams = [ymdIni, ymdFin];
            const addTmInFilter = (col, val) => {
                if (val && val !== 'null' && val !== '') {
                    const arr = String(val).split(',').map((s) => s.trim()).filter(Boolean);
                    if (arr.length > 0) {
                        tmConds.push(`${col} IN (${arr.map(() => '?').join(',')})`);
                        tmParams.push(...arr);
                    }
                }
            };
            addTmInFilter('EMPRESA', empresas);
            addTmInFilter('NOMBRE_EJECUTIVO', ejecutivos);
            addTmInFilter('CODIGO_CONTACTO', contactos);

            const wordStats = new Map();
            const bigramStats = new Map();
            const rutWordLen = new Map(); // rut -> { sum, n, pago }
            const validRutSet = new Set(rutsList.map((r) => r.rut));
            await dbEach(
                db,
                `SELECT RUT_CLIENTE as rut_raw, TRANSCRIPCION as txt FROM TRANSCRIPCION WHERE ${tmConds.join(' AND ')} ORDER BY FECHA_GESTION DESC LIMIT 20000`,
                tmParams,
                (trow) => {
                    const rut = normRut(trow.rut_raw);
                    if (!rut || !validRutSet.has(rut)) return;
                    const isPag = pagosSet.has(rut);
                    const { words, bigrams, totalWords } = extractWordsAndBigrams(trow.txt);
                    const wl = rutWordLen.get(rut) || { sum: 0, n: 0, pago: isPag };
                    wl.sum += totalWords;
                    wl.n += 1;
                    rutWordLen.set(rut, wl);
                    for (const w of words) {
                        let st = wordStats.get(w);
                        if (!st) {
                            st = { n: new Set(), p: new Set() };
                            wordStats.set(w, st);
                        }
                        st.n.add(rut);
                        if (isPag) st.p.add(rut);
                    }
                    for (const b of bigrams) {
                        let st = bigramStats.get(b);
                        if (!st) {
                            st = { n: new Set(), p: new Set() };
                            bigramStats.set(b, st);
                        }
                        st.n.add(rut);
                        if (isPag) st.p.add(rut);
                    }
                }
            );

            const minWordRuts = Math.max(40, Math.round(totalRuts * 0.01));
            const rankTerms = (statsMap, limitCount) => {
                const arr = [];
                for (const [termino, st] of statsMap.entries()) {
                    const n = st.n.size;
                    if (n < minWordRuts) continue;
                    const p = st.p.size;
                    const tasa = round1((p * 100) / n);
                    const lift = round1(tasa - tasaPagoPct);
                    const { chi2, pval } = calcChi2Pval(p, n - p, rutsPagaron - p, totalRuts - n - (rutsPagaron - p));
                    arr.push({
                        palabra: termino,
                        ruts: n,
                        pagaron: p,
                        tasa_pago_pct: tasa,
                        lift_pts: lift,
                        chi2,
                        p_value: pval,
                        significativo: pval < 0.05,
                    });
                }
                return {
                    pro: [...arr].filter((x) => x.lift_pts > 0).sort((a, b) => b.chi2 - a.chi2).slice(0, limitCount),
                    no: [...arr].filter((x) => x.lift_pts < 0).sort((a, b) => b.chi2 - a.chi2).slice(0, limitCount),
                };
            };

            const wRanked = rankTerms(wordStats, 10);
            palabrasProPago = wRanked.pro;
            palabrasNoPago = wRanked.no;
            const bRanked = rankTerms(bigramStats, 8);
            bigramasProPago = bRanked.pro;
            bigramasNoPago = bRanked.no;

            const palVals = Array.from(rutWordLen.values()).map((x) => ({
                avg: x.sum / Math.max(1, x.n),
                pago: x.pago,
            }));
            const palDefs = [
                { label: '< 40 palabras', check: (v) => v > 0 && v < 40 },
                { label: '40–89 palabras', check: (v) => v >= 40 && v < 90 },
                { label: '90–159 palabras', check: (v) => v >= 90 && v < 160 },
                { label: '≥ 160 palabras', check: (v) => v >= 160 },
            ];
            tramosPalabras = palDefs.map((d) => {
                const sub = palVals.filter((x) => d.check(x.avg));
                const pag = sub.filter((x) => x.pago).length;
                return {
                    banda: d.label,
                    ruts: sub.length,
                    pct_volumen: palVals.length > 0 ? round1((sub.length * 100) / palVals.length) : 0,
                    pagaron: pag,
                    tasa_pago_pct: sub.length > 0 ? round1((pag * 100) / sub.length) : 0,
                };
            });

            if (!ejecutivos) {
                pgPool.query(
                    `INSERT INTO impacto_pago_snapshots (scope_key, payload_json, updated_at)
                     VALUES ($1, $2, $3)
                     ON CONFLICT (scope_key) DO UPDATE SET payload_json = EXCLUDED.payload_json, updated_at = EXCLUDED.updated_at`,
                    [
                        tmScopeKey,
                        JSON.stringify({ palabrasProPago, palabrasNoPago, bigramasProPago, bigramasNoPago, tramosPalabras }),
                        new Date().toISOString(),
                    ]
                ).catch(() => {});
            }
        } else {
            try {
                const tmSnap = await pgPool.query(
                    'SELECT payload_json FROM impacto_pago_snapshots WHERE scope_key = $1',
                    [tmScopeKey]
                );
                const fallbackSnap = tmSnap.rows[0]
                    ? tmSnap
                    : await pgPool.query('SELECT payload_json FROM impacto_pago_snapshots WHERE scope_key = $1', [
                        JSON.stringify(['', '', excludeYaPagoCalls]),
                    ]);
                if (fallbackSnap.rows[0]) {
                    const parsedTm = JSON.parse(fallbackSnap.rows[0].payload_json || '{}');
                    palabrasProPago = parsedTm.palabrasProPago || [];
                    palabrasNoPago = parsedTm.palabrasNoPago || [];
                    bigramasProPago = parsedTm.bigramasProPago || [];
                    bigramasNoPago = parsedTm.bigramasNoPago || [];
                    tramosPalabras = parsedTm.tramosPalabras || [];
                }
            } catch {}
        }
        // 5. Bandas PPM
        const ppmDef = [
            { label: '< 100 Lento', check: (p) => p > 0 && p < 100 },
            { label: '100–129 Pausado', check: (p) => p >= 100 && p < 130 },
            { label: '130–165 Óptimo', check: (p) => p >= 130 && p <= 165 },
            { label: '166–200 Rápido', check: (p) => p > 165 && p <= 200 },
            { label: '> 200 Acelerado', check: (p) => p > 200 },
        ];
        const { rows: bandasPpm, stats: ppmStats } = buildBandStats(ppmDef, (r) => r.ppm_prom);

        // 6. Fase de Corte
        const fasesMap = new Map();
        for (const r of rutsList) {
            const f = r.lastFaseCorte || 'SIN_DATO';
            if (!fasesMap.has(f)) fasesMap.set(f, { fase: f, ruts: 0, pagaron: 0 });
            const obj = fasesMap.get(f);
            obj.ruts += 1;
            if (r.pago) obj.pagaron += 1;
        }
        const fasesCorte = Array.from(fasesMap.values())
            .map((f) => ({ ...f, tasa_pago_pct: f.ruts > 0 ? round1((f.pagaron * 100) / f.ruts) : 0 }))
            .sort((a, b) => a.fase.localeCompare(b.fase));

        // 7. Motivos de No Pago
        const motivos = MOTIVOS_META.map((m) => {
            const sub = rutsList.filter((r) => r.mot[m.key] === 1);
            const pag = sub.filter((r) => r.pago).length;
            return {
                key: m.key,
                label: m.label,
                ruts: sub.length,
                pagaron: pag,
                tasa_pago_pct: sub.length > 0 ? round1((pag * 100) / sub.length) : 0,
            };
        }).sort((a, b) => b.ruts - a.ruts);

        // 8. Ranking Ejecutivos & Carteras (columnas dinámicas priorizando impulsores POSITIVOS con mayor peso real Chi2)
        const qaRankedByChi = [...impactoQa]
            .filter((x) => x.key !== 'COPA' && x.n_si >= 10 && x.n_no >= 10)
            .sort((a, b) => ((b.lift_pts > 0 ? 1 : 0) - (a.lift_pts > 0 ? 1 : 0)) || (b.significativo - a.significativo) || (b.chi2 - a.chi2));
        const qaFallback = (k) => impactoQa.find((x) => x.key === k) || { key: k, label: k, lift_pts: 0, chi2: 0 };
        const topQa1 = qaRankedByChi[0] || qaFallback('INFORMACION');
        const topQa2 = qaRankedByChi[1] || qaFallback('CORDIALIDAD');

        const emoRankedByChi = [...impactoEmociones]
            .filter((x) => x.n_si >= 10 && x.n_no >= 10)
            .sort((a, b) => ((b.lift_pts > 0 ? 1 : 0) - (a.lift_pts > 0 ? 1 : 0)) || (b.significativo - a.significativo) || (b.chi2 - a.chi2));
        const topEmo1 = emoRankedByChi[0] || impactoEmociones[0] || { key: 'EMPATIA_EJEC', label: 'Empatía del Ejecutivo', lift_pts: 0, chi2: 0 };

        const groupRank = (keyGetter) => {
            const mp = new Map();
            for (const r of rutsList) {
                const k = keyGetter(r);
                if (!mp.has(k)) {
                    mp.set(k, {
                        nombre: k,
                        ruts: 0,
                        pagaron: 0,
                        evalSum: 0,
                        evalN: 0,
                        copaRuts: 0,
                        copaPag: 0,
                        qa1Si: 0,
                        qa1N: 0,
                        qa2Si: 0,
                        qa2N: 0,
                        emo1Si: 0,
                        palSum: 0,
                        palN: 0,
                        ppmSum: 0,
                        ppmN: 0,
                        llamadas: 0,
                    });
                }
                const g = mp.get(k);
                g.ruts += 1;
                g.llamadas += r.llamadas;
                if (r.pago) g.pagaron += 1;
                if (r.evalN > 0) {
                    g.evalSum += r.nota_prom;
                    g.evalN += 1;
                }
                if (r.qa.COPA === 1) {
                    g.copaRuts += 1;
                    if (r.pago) g.copaPag += 1;
                }
                const v1 = r.qa[topQa1.key];
                if (v1 !== null && v1 !== undefined) {
                    g.qa1N += 1;
                    if (v1 === 1) g.qa1Si += 1;
                }
                const v2 = r.qa[topQa2.key];
                if (v2 !== null && v2 !== undefined) {
                    g.qa2N += 1;
                    if (v2 === 1) g.qa2Si += 1;
                }
                if (r.emo[topEmo1.key] === 1) g.emo1Si += 1;
                if (r.ppm_prom > 0) {
                    g.ppmSum += r.ppm_prom;
                    g.ppmN += 1;
                }
                if (r.ppm_prom > 0 && r.dur_prom > 0) {
                    g.palSum += (r.ppm_prom * r.dur_prom) / 60;
                    g.palN += 1;
                }
            }
            return Array.from(mp.values())
                .map((g) => ({
                    nombre: g.nombre,
                    ruts: g.ruts,
                    llamadas: g.llamadas,
                    pagaron: g.pagaron,
                    tasa_pago_pct: g.ruts > 0 ? round1((g.pagaron * 100) / g.ruts) : 0,
                    nota_qa_pct: g.evalN > 0 ? round1(g.evalSum / g.evalN) : 0,
                    qa1_pct: g.qa1N > 0 ? round1((g.qa1Si * 100) / g.qa1N) : 0,
                    qa2_pct: g.qa2N > 0 ? round1((g.qa2Si * 100) / g.qa2N) : 0,
                    emo1_pct: g.ruts > 0 ? round1((g.emo1Si * 100) / g.ruts) : 0,
                    palabras_prom: g.palN > 0 ? Math.round(g.palSum / g.palN) : 0,
                    ppm_prom: g.ppmN > 0 ? round1(g.ppmSum / g.ppmN) : 0,
                    copa_ruts: g.copaRuts,
                    copa_cumplida_pct: g.copaRuts > 0 ? round1((g.copaPag * 100) / g.copaRuts) : 0,
                }))
                .sort((a, b) => b.tasa_pago_pct - a.tasa_pago_pct);
        };

        const responsePayload = {
            sin_archivo: false,
            periodo: { inicio: ymdIni, fin: ymdFin, auto_mes: autoMes },
            archivo: {
                simulado: Boolean(pagosData.simulado),
                nombre_archivo: pagosData.nombre_archivo || 'pagos_ruts.json',
                total_ruts_archivo: pagosSet.size,
                updated_at: pagosData.updated_at || null,
                nota: pagosData.nota || '',
            },
            kpis: {
                total_ruts: totalRuts,
                llamadas_consideradas: llamadasConsideradas,
                ruts_pagaron: rutsPagaron,
                tasa_pago_pct: tasaPagoPct,
                nota_pagadores: notaPag,
                nota_no_pagadores: notaNoPag,
                delta_nota_pag: round1(notaPag - notaNoPag),
                copa_ruts: conCopa.length,
                copa_pagaron: conCopaPag,
                copa_cumplida_pct: conCopa.length > 0 ? round1((conCopaPag * 100) / conCopa.length) : 0,
                sin_copa_cp_ruts: sinCopaCp.length,
                sin_copa_cp_tasa_pct: sinCopaCp.length > 0 ? round1((sinCopaPag * 100) / sinCopaCp.length) : 0,
                pagos_sin_copa: pagosSinCopa,
                ya_pago_ruts: yaPagoRuts.size,
                ya_pago_verificados: yaPagoVerificados,
                ya_pago_veracidad_pct: yaPagoRuts.size > 0 ? round1((yaPagoVerificados * 100) / yaPagoRuts.size) : 0,
                excluir_ya_pago: excludeYaPagoCalls,
            },
            drivers,
            todas_variables: todasVariables,
            significativas,
            impacto_qa: impactoQa,
            impacto_emociones: impactoEmociones,
            impacto_motivos: impactoMotivos,
            impacto_riesgos: impactoRiesgos,
            tramos_nota: tramosNota,
            nota_stats: notaStats,
            tramos_duracion: tramosDuracion,
            dur_stats: durStats,
            text_mining_pago: {
                baseline_pct: tasaPagoPct,
                palabras_pro_pago: palabrasProPago,
                palabras_no_pago: palabrasNoPago,
                bigramas_pro_pago: bigramasProPago,
                bigramas_no_pago: bigramasNoPago,
                tramos_palabras: tramosPalabras,
            },
            bandas_ppm: bandasPpm,
            ppm_stats: ppmStats,
            fases_corte: fasesCorte,
            motivos,
            ejecutivo_cols: {
                qa1: { key: topQa1.key, label: topQa1.label, lift_pts: topQa1.lift_pts, chi2: topQa1.chi2 },
                qa2: { key: topQa2.key, label: topQa2.label, lift_pts: topQa2.lift_pts, chi2: topQa2.chi2 },
                emo1: { key: topEmo1.key, label: topEmo1.label, lift_pts: topEmo1.lift_pts, chi2: topEmo1.chi2 },
            },
            por_ejecutivo: groupRank((r) => r.lastEjecutivo),
            por_empresa: groupRank((r) => r.lastEmpresa),
        };
        if (resumenCache.size >= 25) {
            const firstKey = resumenCache.keys().next().value;
            resumenCache.delete(firstKey);
        }
        resumenCache.set(cacheKey, responsePayload);
        res.json(responsePayload);
    } catch (e) {
        console.error('Error en /api/impacto-pago/resumen:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

module.exports = router;

