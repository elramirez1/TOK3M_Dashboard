const express = require('express');
const fs = require('fs');
const router = express.Router();

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const SPANISH_STOPWORDS = new Set([
    'de', 'la', 'que', 'el', 'en', 'y', 'a', 'los', 'del', 'se', 'las', 'por', 'un', 'para', 'con', 'no', 'una', 'su', 'al', 'lo',
    'como', 'mas', 'pero', 'sus', 'le', 'ya', 'o', 'este', 'si', 'porque', 'esta', 'entre', 'cuando', 'muy', 'sin', 'sobre',
    'tambien', 'me', 'hasta', 'hay', 'donde', 'quien', 'desde', 'todo', 'nos', 'durante', 'todos', 'uno', 'les', 'ni', 'contra',
    'otros', 'ese', 'eso', 'ante', 'ellos', 'e', 'esto', 'mi', 'antes', 'algunos', 'unos', 'yo', 'otro', 'otras', 'otra',
    'ella', 'es', 'son', 'fue', 'era', 'ser', 'tiene', 'tengo', 'tienen', 'hacer', 'hace', 'estan', 'estoy', 'estaba',
    'hola', 'buenos', 'buenas', 'dias', 'tardes', 'noches', 'buen', 'dia', 'tarde', 'senor', 'senora', 'senorita', 'don', 'dona',
    'hablo', 'habla', 'comunico', 'comunica', 'te', 'tu', 'usted', 'ustedes', 'mis', 'aqui', 'aca', 'alla', 'ahi',
    'entonces', 'pues', 'bueno', 'bien', 'claro', 'exacto', 'perfecto', 'vale', 'listo', 'ok', 'ah', 'eh', 'mmm', 'jaa',
    'favor', 'gracias', 'muchas', 'luego', 'chao', 'adios', 'alo', 'diga', 'digame', 'asi', 'algo', 'nada', 'solo', 'solamente',
    'va', 'vamos', 'voy', 'ver', 'puede', 'puedo', 'pueden', 'podria', 'seria', 'sido', 'estar', 'tener', 'dar', 'dice', 'dijo',
    'digo', 'creo', 'sabe', 'tema', 'caso', 'mes', 'ano', 'vez', 'veces', 'momento', 'menos', 'tan', 'tanto', 'cual', 'cuanto',
    'cuanta', 'mismo', 'misma', 'cada', 'cualquier', 'toda', 'todas', 'esa', 'esos', 'esas', 'estos', 'estas', 'aquel', 'aquella',
    'ti', 'conmigo', 'hacia', 'segun', 'tras', 'mediante', 'bajo', 'versus', 'via', 'llamando', 'llamado', 'llamo', 'llame',
    'llama', 'llamada', 'hoy', 'ayer', 'manana', 'ahora', 'despues', 'pasa', 'paso', 'cosa', 'cosas',
    'mire', 'oiga', 'disculpe', 'perdone', 'super', 'igual', 'tipo', 'cierto', 'cual', 'quien', 'tampoco', 'buen', 'nada'
]);

// Incluye variantes fonéticas frecuentes de Whisper en guiones institucionales
const SCRIPT_BOILERPLATE = new Set([
    'invercard', 'invercar', 'invertar', 'encargo', 'banco', 'itau', 'triviles', 'ejecutiva', 'ejecutivo', 'nombre',
    'estimada', 'estimado', 'gusto', 'mucho', 'estamos', 'autoriza', 'grabada', 'desgrabada', 'conversacion', 'empresa',
    'saludo', 'despedida', 'excelente', 'card', 'los', 'andes', 'sendero', 'chile', 'santander', 'falabella', 'ripley',
    'cae', 'vigente', 'sistema', 'dejar', 'registro', 'atencion', 'numero', 'telefono'
]);

const THEME_RULES = [
    {
        id: 'negociacion',
        label: 'Negociación & Pago',
        color: '#10b981',
        kws: ['pago', 'pagar', 'cuota', 'fecha', 'compromiso', 'abono', 'transferencia', 'monto', 'saldo', 'deuda', 'pesos', 'descuento', 'convenio', 'regularizar']
    },
    {
        id: 'canales',
        label: 'Canales & Medios',
        color: '#06b6d4',
        kws: ['sucursal', 'servipag', 'servipay', 'caja', 'vecina', 'sencillito', 'pagina', 'web', 'link', 'correo', 'mail', 'comprobante', 'medios', 'tarjeta', 'cuenta']
    },
    {
        id: 'objeciones',
        label: 'Objeciones & Liquidez',
        color: '#f59e0b',
        kws: ['trabajo', 'cesante', 'plata', 'dinero', 'sueldo', 'quincena', 'licencia', 'medico', 'salud', 'hospital', 'olvido', 'olvidado', 'atrasada', 'atrasado', 'complicado']
    },
    {
        id: 'friccion',
        label: 'Fricción & Compliance',
        color: '#ef4444',
        kws: ['reclamo', 'sernac', 'acoso', 'embargo', 'demanda', 'juicio', 'abogado', 'dicom', 'suspension', 'carta', 'molestia', 'equivocado', 'equivocada', 'cobranza', 'cobranzas']
    },
    {
        id: 'validacion',
        label: 'Identidad & Gestión',
        color: '#8b5cf6',
        kws: ['rut', 'titular', 'familiar', 'recado', 'telefono', 'numero', 'confirmar', 'verificar', 'sistema', 'credito', 'pendiente', 'vencida', 'vencimiento', 'vigente']
    }
];

function normalizeText(str) {
    if (!str) return '';
    return String(str)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function parseDuracionSeg(val) {
    if (val === null || val === undefined) return 0;
    const s = String(val).trim();
    if (!s) return 0;
    if (s.includes(':')) {
        const parts = s.split(':').map(n => parseInt(n, 10) || 0);
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        if (parts.length === 2) return parts[0] * 60 + parts[1];
    }
    const n = Number.parseFloat(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

function buildTransFilter(query) {
    const { inicio, fin, empresas, ejecutivos, contactos, min_dur } = query;
    const parts = ['TRANSCRIPCION IS NOT NULL', 'length(trim(TRANSCRIPCION)) >= 20'];
    const params = [];

    if (inicio && fin && inicio !== '' && fin !== '') {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const fFin = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(fFin)) {
            parts.push('FECHA_GESTION BETWEEN ? AND ?');
            params.push(i, fFin);
        }
    }
    if (empresas && empresas !== 'null') {
        const arr = String(empresas).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { parts.push(`EMPRESA IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (ejecutivos && ejecutivos !== 'null') {
        const arr = String(ejecutivos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { parts.push(`NOMBRE_EJECUTIVO IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    if (contactos && contactos !== 'null') {
        const arr = String(contactos).split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) { parts.push(`CODIGO_CONTACTO IN (${arr.map(() => '?').join(',')})`); params.push(...arr); }
    }
    const minDurNum = parseInt(min_dur || '0', 10);
    if (!Number.isNaN(minDurNum) && minDurNum > 0) {
        parts.push(`(CASE WHEN length(trim(DURACION)) = 8 AND substr(trim(DURACION), 3, 1) = ':' THEN (CAST(substr(DURACION, 1, 2) AS INTEGER) * 3600 + CAST(substr(DURACION, 4, 2) AS INTEGER) * 60 + CAST(substr(DURACION, 7, 2) AS INTEGER)) ELSE CAST(COALESCE(DURACION, 0) AS INTEGER) END) >= ?`);
        params.push(minDurNum);
    }

    return {
        whereSql: `WHERE ${parts.join(' AND ')}`,
        params,
        minDur: !Number.isNaN(minDurNum) ? minDurNum : 0
    };
}

function querySqliteAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function querySqliteGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || {})));
    });
}

// "Fightin' Words" (Monroe et al.): Log-Odds Ratio z-score con prior de Laplace suavizado
function calcFightinWordsZ(cpD, cdD, cpTotal, cdTotal) {
    if (cpTotal < 5 || cdTotal < 5) return 0;
    const alpha = 1.5;
    const p1 = (cpD + alpha) / (cpTotal + alpha * 2);
    const p2 = (cdD + alpha) / (cdTotal + alpha * 2);
    const logOdds = Math.log(p1 / (1 - p1)) - Math.log(p2 / (1 - p2));
    const se = Math.sqrt(1 / (cpD + alpha) + 1 / (cdD + alpha));
    return Math.round((logOdds / Math.max(0.01, se)) * 100) / 100;
}

const TOKEN_RE = /[a-z]{3,}/g;

router.get('/data', async (req, res) => {
    const t0 = Date.now();
    const excludeScript = req.query.exclude_script === '1' || req.query.exclude_script === 'true';

    if (!fs.existsSync(DB_PATH)) {
        try {
            const pool = req.app.get('pool');
            const result = await pool.query(`
                SELECT palabra as word, SUM(conteo) as count
                FROM RESUMEN_TEXTMINING
                GROUP BY palabra
                ORDER BY count DESC
                LIMIT 200
            `);
            const words = (result.rows || []).map(r => ({
                word: String(r.word || ''),
                count: Number(r.count || 0),
                docs: Number(r.count || 0),
                pct_calls: 0,
                lift_cp: 1,
                z_log_odds: 0
            }));
            return res.json({
                stats: {
                    total_universe: 0, sample_size: 0, total_tokens: words.reduce((a, b) => a + b.count, 0),
                    unique_vocab: words.length, avg_words_per_call: 0, casos_cp: 0, casos_cd: 0, casos_ci: 0,
                    exclude_script: excludeScript, min_dur: 0, duration_ms: Date.now() - t0
                },
                words, bigrams: [], trigrams: [], cp_winners: [], cd_friction: [], themes: [],
                emerging: [], cooccurrence: { nodes: [], links: [] }, cartera_signatures: []
            });
        } catch (e) {
            return res.status(500).json({ error: e.message });
        }
    }

    const sqlite3 = require('sqlite3').verbose();
    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    try {
        const { whereSql, params, minDur } = buildTransFilter(req.query);
        const MAX_SAMPLE = 4800;

        const countRow = await querySqliteGet(db, `SELECT COUNT(*) as total FROM TRANSCRIPCION ${whereSql}`, params);
        const totalUniverse = Number(countRow.total || 0);

        // Muestreo estratificado uniforme si el universo supera MAX_SAMPLE (evita sesgar al último día)
        let rows = [];
        if (totalUniverse === 0) {
            rows = [];
        } else if (totalUniverse <= MAX_SAMPLE) {
            rows = await querySqliteAll(db, `
                SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                FROM TRANSCRIPCION
                ${whereSql}
                ORDER BY FECHA_GESTION ASC, rowid ASC
            `, params);
        } else {
            const step = Math.max(2, Math.floor(totalUniverse / MAX_SAMPLE));
            rows = await querySqliteAll(db, `
                SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                FROM TRANSCRIPCION
                ${whereSql} AND (rowid % ${step}) = 0
                ORDER BY FECHA_GESTION ASC, rowid ASC
                LIMIT ${MAX_SAMPLE}
            `, params);
            // Fallback por si el módulo dejara pocas filas por huecos en rowid
            if (rows.length < Math.min(1200, totalUniverse)) {
                rows = await querySqliteAll(db, `
                    SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                    FROM TRANSCRIPCION
                    ${whereSql}
                    ORDER BY rowid DESC
                    LIMIT ${MAX_SAMPLE}
                `, params);
                rows.reverse();
            }
        }

        const sampleSize = rows.length;
        const uniTotal = new Map();
        const uniDocs = new Map();
        const cpDocs = new Map();
        const cdDocs = new Map();

        const biTotal = new Map();
        const biDocs = new Map();
        const biCpDocs = new Map();
        const biCdDocs = new Map();

        const triTotal = new Map();
        const triDocs = new Map();
        const triCpDocs = new Map();
        const triCdDocs = new Map();

        // Mitades cronológicas para Tendencias Emergentes (primera mitad vs segunda mitad)
        const midIdx = Math.floor(sampleSize / 2);
        const h1Docs = new Map();
        const h2Docs = new Map();
        let h1Count = 0;
        let h2Count = 0;

        // Huella por cartera (EMPRESA)
        const empCalls = new Map();
        const empDocs = new Map(); // empresa -> Map(word -> count)

        // Registro de tokens únicos por documento para red de co-ocurrencia
        const docWordSets = [];

        let totalTokens = 0;
        let totalDurSeg = 0;
        let cpCalls = 0;
        let cdCalls = 0;
        let ciCalls = 0;

        for (let docIdx = 0; docIdx < rows.length; docIdx++) {
            const r = rows[docIdx];
            const cc = String(r.CODIGO_CONTACTO || '').toUpperCase();
            if (cc === 'CP') cpCalls += 1;
            else if (cc === 'CD') cdCalls += 1;
            else if (cc === 'CI') ciCalls += 1;

            const durNum = parseDuracionSeg(r.DURACION);
            if (durNum > 0) totalDurSeg += durNum;
            const emp = String(r.EMPRESA || '').trim();
            if (emp) empCalls.set(emp, (empCalls.get(emp) || 0) + 1);

            const isSecondHalf = docIdx >= midIdx;
            if (isSecondHalf) h2Count += 1; else h1Count += 1;

            const norm = normalizeText(r.TRANSCRIPCION);
            const matches = norm.match(TOKEN_RE);
            if (!matches) continue;

            const filtered = [];
            const seenUni = new Set();
            for (let i = 0; i < matches.length; i++) {
                const w = matches[i];
                if (SPANISH_STOPWORDS.has(w)) continue;
                if (excludeScript && SCRIPT_BOILERPLATE.has(w)) continue;
                filtered.push(w);
                totalTokens += 1;
                uniTotal.set(w, (uniTotal.get(w) || 0) + 1);
                if (!seenUni.has(w)) {
                    seenUni.add(w);
                    uniDocs.set(w, (uniDocs.get(w) || 0) + 1);
                    if (cc === 'CP') cpDocs.set(w, (cpDocs.get(w) || 0) + 1);
                    else if (cc === 'CD') cdDocs.set(w, (cdDocs.get(w) || 0) + 1);

                    if (isSecondHalf) h2Docs.set(w, (h2Docs.get(w) || 0) + 1);
                    else h1Docs.set(w, (h1Docs.get(w) || 0) + 1);

                    if (emp) {
                        if (!empDocs.has(emp)) empDocs.set(emp, new Map());
                        const mEmp = empDocs.get(emp);
                        mEmp.set(w, (mEmp.get(w) || 0) + 1);
                    }
                }
            }
            docWordSets.push(seenUni);

            const seenBi = new Set();
            for (let i = 0; i < filtered.length - 1; i++) {
                const w1 = filtered[i];
                const w2 = filtered[i + 1];
                if (w1 === w2) continue;
                const bg = `${w1} ${w2}`;
                biTotal.set(bg, (biTotal.get(bg) || 0) + 1);
                if (!seenBi.has(bg)) {
                    seenBi.add(bg);
                    biDocs.set(bg, (biDocs.get(bg) || 0) + 1);
                    if (cc === 'CP') biCpDocs.set(bg, (biCpDocs.get(bg) || 0) + 1);
                    else if (cc === 'CD') biCdDocs.set(bg, (biCdDocs.get(bg) || 0) + 1);
                }
            }

            const seenTri = new Set();
            for (let i = 0; i < filtered.length - 2; i++) {
                const w1 = filtered[i];
                const w2 = filtered[i + 1];
                const w3 = filtered[i + 2];
                if (w1 === w2 || w2 === w3) continue;
                const tg = `${w1} ${w2} ${w3}`;
                triTotal.set(tg, (triTotal.get(tg) || 0) + 1);
                if (!seenTri.has(tg)) {
                    seenTri.add(tg);
                    triDocs.set(tg, (triDocs.get(tg) || 0) + 1);
                    if (cc === 'CP') triCpDocs.set(tg, (triCpDocs.get(tg) || 0) + 1);
                    else if (cc === 'CD') triCdDocs.set(tg, (triCdDocs.get(tg) || 0) + 1);
                }
            }
        }

        const calcLift = (cpD, cdD) => {
            if (cpCalls < 5 || cdCalls < 5) return 1.0;
            const rCp = (cpD + 1.5) / (cpCalls + 3);
            const rCd = (cdD + 1.5) / (cdCalls + 3);
            return Math.round((rCp / rCd) * 100) / 100;
        };

        const words = Array.from(uniTotal.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 150)
            .map(([word, count]) => {
                const docs = uniDocs.get(word) || 0;
                const cpD = cpDocs.get(word) || 0;
                const cdD = cdDocs.get(word) || 0;
                const idf = sampleSize > 0 ? Math.log((sampleSize + 1) / (docs + 1)) + 1 : 1;
                return {
                    word,
                    count,
                    docs,
                    pct_calls: sampleSize > 0 ? Math.round((docs * 1000) / sampleSize) / 10 : 0,
                    tfidf: Math.round((count / Math.max(1, totalTokens)) * idf * 10000) / 10,
                    cp_docs: cpD,
                    cd_docs: cdD,
                    lift_cp: calcLift(cpD, cdD),
                    z_log_odds: calcFightinWordsZ(cpD, cdD, cpCalls, cdCalls)
                };
            });

        const bigrams = Array.from(biTotal.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 45)
            .map(([phrase, count]) => {
                const docs = biDocs.get(phrase) || 0;
                const cpD = biCpDocs.get(phrase) || 0;
                const cdD = biCdDocs.get(phrase) || 0;
                return {
                    phrase,
                    count,
                    docs,
                    pct_calls: sampleSize > 0 ? Math.round((docs * 1000) / sampleSize) / 10 : 0,
                    cp_docs: cpD,
                    cd_docs: cdD,
                    lift_cp: calcLift(cpD, cdD),
                    z_log_odds: calcFightinWordsZ(cpD, cdD, cpCalls, cdCalls)
                };
            });

        const trigrams = Array.from(triTotal.entries())
            .filter(([, cnt]) => cnt >= 3)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 30)
            .map(([phrase, count]) => {
                const docs = triDocs.get(phrase) || 0;
                const cpD = triCpDocs.get(phrase) || 0;
                const cdD = triCdDocs.get(phrase) || 0;
                return {
                    phrase,
                    count,
                    docs,
                    pct_calls: sampleSize > 0 ? Math.round((docs * 1000) / sampleSize) / 10 : 0,
                    cp_docs: cpD,
                    cd_docs: cdD,
                    lift_cp: calcLift(cpD, cdD),
                    z_log_odds: calcFightinWordsZ(cpD, cdD, cpCalls, cdCalls)
                };
            });

        // Fightin' Words: Impulsores CP vs Fricción CD (combina unigramas + bigramas de alta señal!)
        const minDocsLift = Math.max(8, Math.round(sampleSize * 0.005));
        const uniCandidates = Array.from(uniDocs.entries())
            .filter(([, docs]) => docs >= minDocsLift)
            .map(([word, docs]) => {
                const cpD = cpDocs.get(word) || 0;
                const cdD = cdDocs.get(word) || 0;
                const lift = calcLift(cpD, cdD);
                return {
                    kind: 'word',
                    word,
                    count: uniTotal.get(word) || docs,
                    docs,
                    pct_calls: sampleSize > 0 ? Math.round((docs * 1000) / sampleSize) / 10 : 0,
                    cp_docs: cpD,
                    cd_docs: cdD,
                    cp_rate: cpCalls > 0 ? Math.round((cpD * 1000) / cpCalls) / 10 : 0,
                    cd_rate: cdCalls > 0 ? Math.round((cdD * 1000) / cdCalls) / 10 : 0,
                    lift_cp: lift,
                    lift_cd: lift > 0 ? Math.round((1 / lift) * 100) / 100 : 1,
                    z_log_odds: calcFightinWordsZ(cpD, cdD, cpCalls, cdCalls)
                };
            });

        const biCandidates = Array.from(biDocs.entries())
            .filter(([, docs]) => docs >= Math.max(6, Math.round(sampleSize * 0.004)))
            .map(([phrase, docs]) => {
                const cpD = biCpDocs.get(phrase) || 0;
                const cdD = biCdDocs.get(phrase) || 0;
                const lift = calcLift(cpD, cdD);
                return {
                    kind: 'bigram',
                    word: phrase,
                    count: biTotal.get(phrase) || docs,
                    docs,
                    pct_calls: sampleSize > 0 ? Math.round((docs * 1000) / sampleSize) / 10 : 0,
                    cp_docs: cpD,
                    cd_docs: cdD,
                    cp_rate: cpCalls > 0 ? Math.round((cpD * 1000) / cpCalls) / 10 : 0,
                    cd_rate: cdCalls > 0 ? Math.round((cdD * 1000) / cdCalls) / 10 : 0,
                    lift_cp: lift,
                    lift_cd: lift > 0 ? Math.round((1 / lift) * 100) / 100 : 1,
                    z_log_odds: calcFightinWordsZ(cpD, cdD, cpCalls, cdCalls)
                };
            });

        const allPolar = [...uniCandidates, ...biCandidates];
        const cp_winners = allPolar
            .filter(c => c.z_log_odds >= 1.5 && c.lift_cp >= 1.25)
            .sort((a, b) => b.z_log_odds - a.z_log_odds)
            .slice(0, 15);

        const cd_friction = allPolar
            .filter(c => c.z_log_odds <= -1.5 && c.lift_cp <= 0.8)
            .sort((a, b) => a.z_log_odds - b.z_log_odds)
            .slice(0, 15);

        // Ejes temáticos con ratio CP vs CD
        const themes = THEME_RULES.map(t => {
            const matched = t.kws
                .map(k => ({ word: k, count: uniTotal.get(k) || 0, docs: uniDocs.get(k) || 0 }))
                .filter(x => x.count > 0)
                .sort((a, b) => b.count - a.count);
            const totalHits = matched.reduce((acc, m) => acc + m.count, 0);
            return {
                id: t.id,
                label: t.label,
                color: t.color,
                total_hits: totalHits,
                top_words: matched.slice(0, 5)
            };
        }).sort((a, b) => b.total_hits - a.total_hits);

        // Tendencias Emergentes (Mitad 2 vs Mitad 1 cronológica)
        const emerging = [];
        if (h1Count >= 20 && h2Count >= 20) {
            for (const [word, docs] of uniDocs.entries()) {
                if (docs < Math.max(12, Math.round(sampleSize * 0.008))) continue;
                const d1 = h1Docs.get(word) || 0;
                const d2 = h2Docs.get(word) || 0;
                const r1 = ((d1 + 1) * 100) / (h1Count + 2);
                const r2 = ((d2 + 1) * 100) / (h2Count + 2);
                const growth = ((r2 - r1) / r1) * 100;
                if (Math.abs(growth) >= 18) {
                    emerging.push({
                        word,
                        docs,
                        rate_h1: Math.round(r1 * 10) / 10,
                        rate_h2: Math.round(r2 * 10) / 10,
                        delta_pct: Math.round(growth * 10) / 10,
                        direction: growth >= 0 ? 'up' : 'down'
                    });
                }
            }
            emerging.sort((a, b) => Math.abs(b.delta_pct) - Math.abs(a.delta_pct));
        }

        // Red de Co-ocurrencia Semántica (Top 28 palabras + enlaces PMI)
        const topNetworkWords = words.slice(0, 28);
        const netWordSet = new Set(topNetworkWords.map(w => w.word));
        const pairDocs = new Map();

        for (const wSet of docWordSets) {
            const activeInDoc = [];
            for (const w of wSet) {
                if (netWordSet.has(w)) activeInDoc.push(w);
            }
            if (activeInDoc.length < 2) continue;
            activeInDoc.sort();
            for (let i = 0; i < activeInDoc.length; i++) {
                for (let j = i + 1; j < activeInDoc.length; j++) {
                    const key = `${activeInDoc[i]}||${activeInDoc[j]}`;
                    pairDocs.set(key, (pairDocs.get(key) || 0) + 1);
                }
            }
        }

        const links = [];
        for (const [key, coCount] of pairDocs.entries()) {
            if (coCount < Math.max(8, Math.round(sampleSize * 0.005))) continue;
            const [s, t] = key.split('||');
            const pS = (uniDocs.get(s) || 1) / Math.max(1, sampleSize);
            const pT = (uniDocs.get(t) || 1) / Math.max(1, sampleSize);
            const pST = coCount / Math.max(1, sampleSize);
            const pmi = Math.log2(pST / Math.max(1e-9, pS * pT));
            if (pmi > 0.25) {
                links.push({
                    source: s,
                    target: t,
                    weight: coCount,
                    pmi: Math.round(pmi * 100) / 100
                });
            }
        }
        links.sort((a, b) => (b.pmi * Math.log2(b.weight + 1)) - (a.pmi * Math.log2(a.weight + 1)));
        const topLinks = links.slice(0, 55);
        const linkedSet = new Set();
        topLinks.forEach(l => { linkedSet.add(l.source); linkedSet.add(l.target); });
        const nodes = topNetworkWords
            .filter(w => linkedSet.has(w.word))
            .map(w => ({
                id: w.word,
                count: w.count,
                docs: w.docs,
                pct_calls: w.pct_calls,
                lift_cp: w.lift_cp,
                z_log_odds: w.z_log_odds
            }));

        // Huella léxica distintiva por Cartera (si hay >= 2 carteras con >= 15 llamadas)
        const cartera_signatures = [];
        if (empCalls.size >= 2) {
            const topEmpresas = Array.from(empCalls.entries())
                .filter(([, cnt]) => cnt >= 15)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8);

            for (const [emp, eTotal] of topEmpresas) {
                const mEmp = empDocs.get(emp) || new Map();
                const otherTotal = Math.max(1, sampleSize - eTotal);
                const sigs = [];
                for (const [w, dEmp] of mEmp.entries()) {
                    if (dEmp < 5) continue;
                    const dGlobal = uniDocs.get(w) || dEmp;
                    const dOther = Math.max(0, dGlobal - dEmp);
                    const rEmp = (dEmp + 1) / (eTotal + 2);
                    const rOther = (dOther + 1) / (otherTotal + 2);
                    const liftEmp = rEmp / rOther;
                    if (liftEmp >= 1.35) {
                        sigs.push({
                            word: w,
                            pct_emp: Math.round((dEmp * 1000) / eTotal) / 10,
                            lift: Math.round(liftEmp * 100) / 100
                        });
                    }
                }
                sigs.sort((a, b) => b.lift - a.lift);
                if (sigs.length > 0) {
                    cartera_signatures.push({
                        empresa: emp,
                        llamadas: eTotal,
                        terms: sigs.slice(0, 5)
                    });
                }
            }
        }

        res.json({
            stats: {
                total_universe: totalUniverse,
                sample_size: sampleSize,
                total_tokens: totalTokens,
                unique_vocab: uniTotal.size,
                avg_words_per_call: sampleSize > 0 ? Math.round(totalTokens / sampleSize) : 0,
                avg_dur_seg: sampleSize > 0 ? Math.round(totalDurSeg / sampleSize) : 0,
                casos_cp: cpCalls,
                casos_cd: cdCalls,
                casos_ci: ciCalls,
                exclude_script: excludeScript,
                min_dur: minDur,
                stratified: totalUniverse > MAX_SAMPLE,
                duration_ms: Date.now() - t0
            },
            words,
            bigrams,
            trigrams,
            cp_winners,
            cd_friction,
            themes,
            emerging: emerging.slice(0, 14),
            cooccurrence: { nodes, links: topLinks },
            cartera_signatures
        });
    } catch (e) {
        console.error('Error en textmining /data:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

// Auditoría KWIC Forense v3 (soporta palabras/frases multi-término, co-ocurrencias y texto completo)
router.get('/audit', async (req, res) => {
    const rawTerm = String(req.query.word || '').trim();
    const excludeScript = req.query.exclude_script === '1' || req.query.exclude_script === 'true';
    if (!rawTerm) return res.json({ count: 0, rank: 'N/A', snippets: [], co_words: [] });

    if (!fs.existsSync(DB_PATH)) {
        try {
            const pool = req.app.get('pool');
            const result = await pool.query(`
                WITH RankedWords AS (
                    SELECT palabra, SUM(conteo) as total_count, ROW_NUMBER() OVER (ORDER BY SUM(conteo) DESC) as ranking
                    FROM RESUMEN_TEXTMINING GROUP BY palabra
                )
                SELECT total_count, ranking FROM RankedWords WHERE LOWER(palabra) = LOWER($1)
            `, [rawTerm]);
            if (result.rows.length > 0) {
                return res.json({
                    word: rawTerm.toUpperCase(),
                    count: parseInt(result.rows[0].total_count, 10),
                    rank: parseInt(result.rows[0].ranking, 10),
                    snippets: [],
                    co_words: []
                });
            }
            return res.json({ count: 0, rank: 'N/A', snippets: [], co_words: [] });
        } catch (e) {
            return res.status(500).json({ error: e.message });
        }
    }

    const sqlite3 = require('sqlite3').verbose();
    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    try {
        const termNorm = normalizeText(rawTerm);
        const { whereSql, params } = buildTransFilter(req.query);
        const rows = await querySqliteAll(db, `
            SELECT TRANSCRIPCION, EMPRESA, NOMBRE_EJECUTIVO, CODIGO_CONTACTO, FECHA_GESTION, COALESCE(DURACION, 0) as DURACION
            FROM TRANSCRIPCION
            ${whereSql}
            ORDER BY rowid DESC
            LIMIT 6000
        `, params);

        const escaped = termNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        const termRe = new RegExp(`\\b${escaped}\\b`, 'gi');
        const termTokensSet = new Set(termNorm.match(TOKEN_RE) || []);

        let totalMentions = 0;
        let matchingCalls = 0;
        let cpCount = 0;
        let cdCount = 0;
        let ciCount = 0;
        const coMap = new Map();
        const snippets = [];

        for (const r of rows) {
            const rawClean = String(r.TRANSCRIPCION || '').replace(/\s+/g, ' ').trim();
            const norm = normalizeText(rawClean);
            termRe.lastIndex = 0;
            const matches = norm.match(termRe);
            if (!matches || matches.length === 0) continue;

            matchingCalls += 1;
            totalMentions += matches.length;
            const cc = String(r.CODIGO_CONTACTO || '').toUpperCase();
            if (cc === 'CP') cpCount += 1;
            else if (cc === 'CD') cdCount += 1;
            else if (cc === 'CI') ciCount += 1;

            // Calcula co-ocurrencias reales dentro de las llamadas coincidentes
            const tokens = norm.match(TOKEN_RE) || [];
            const seenInMatch = new Set();
            for (const tk of tokens) {
                if (SPANISH_STOPWORDS.has(tk) || termTokensSet.has(tk) || seenInMatch.has(tk)) continue;
                if (excludeScript && SCRIPT_BOILERPLATE.has(tk)) continue;
                seenInMatch.add(tk);
                coMap.set(tk, (coMap.get(tk) || 0) + 1);
            }

            if (snippets.length < 18) {
                termRe.lastIndex = 0;
                const m = termRe.exec(norm);
                if (m) {
                    const start = Math.max(0, m.index - 75);
                    const end = Math.min(rawClean.length, m.index + m[0].length + 75);
                    const before = rawClean.slice(start, m.index);
                    const matched = rawClean.slice(m.index, m.index + m[0].length);
                    const after = rawClean.slice(m.index + m[0].length, end);
                    snippets.push({
                        empresa: r.EMPRESA || 'CARTERA',
                        ejecutivo: r.NOMBRE_EJECUTIVO || 'EJECUTIVO',
                        codigo_contacto: cc || 'OTRO',
                        fecha: String(r.FECHA_GESTION || ''),
                        duracion: Math.round(parseDuracionSeg(r.DURACION)),
                        before: (start > 0 ? '...' : '') + before,
                        match: matched || rawTerm,
                        after: after + (end < rawClean.length ? '...' : ''),
                        full_text: rawClean
                    });
                }
            }
        }

        const co_words = Array.from(coMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(([word, docs]) => ({
                word,
                docs,
                pct_match: matchingCalls > 0 ? Math.round((docs * 1000) / matchingCalls) / 10 : 0
            }));

        res.json({
            word: rawTerm.toUpperCase(),
            count: totalMentions,
            matching_calls: matchingCalls,
            sample_size: rows.length,
            pct_calls: rows.length > 0 ? Math.round((matchingCalls * 1000) / rows.length) / 10 : 0,
            cp_count: cpCount,
            cd_count: cdCount,
            ci_count: ciCount,
            rank: matchingCalls > 0 ? `${matchingCalls.toLocaleString('es-CL')} llam.` : 'N/A',
            co_words,
            snippets
        });
    } catch (e) {
        console.error('Error en textmining /audit:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

module.exports = router;
