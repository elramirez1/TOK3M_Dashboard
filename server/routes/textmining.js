const express = require('express');
const fs = require('fs');
const router = express.Router();

const {
    parseDuracionSeg,
    normalizeText,
    analyzeRows,
    buildKwicAuditForTerm,
    resolveSnapshotCandidates,
    makeSnapshotKey
} = require('../utils/textminingEngine');
const { sampleTranscriptRows } = require('../utils/textminingSnapshots');

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 45;
const dataCache = new Map();
const kwicCache = new Map();

function getCached(cache, key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
        cache.delete(key);
        return null;
    }
    cache.delete(key);
    cache.set(key, entry);
    return entry.val;
}

function setCached(cache, key, val) {
    if (cache.has(key)) cache.delete(key);
    while (cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
    }
    cache.set(key, { ts: Date.now(), val });
}

function buildTransFilter(query) {
    const { inicio, fin, empresas, ejecutivos, contactos, min_dur } = query;
    const parts = ['TRANSCRIPCION IS NOT NULL'];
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
    return {
        whereSql: `WHERE ${parts.join(' AND ')}`,
        params,
        minDur: !Number.isNaN(minDurNum) && minDurNum > 0 ? minDurNum : 0
    };
}

function querySqliteAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function querySqliteGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

async function fetchPgSnapshot(pool, candidates) {
    const keys = [...new Set(candidates.map(c => c.key))];
    if (!keys.length) return null;
    try {
        const res = await pool.query(
            'SELECT scope_key, payload_json, kwic_json FROM textmining_snapshots WHERE scope_key = ANY($1::text[])',
            [keys]
        );
        const byKey = new Map((res.rows || []).map(r => [r.scope_key, r]));
        for (const cand of candidates) {
            const row = byKey.get(cand.key);
            if (row) {
                return {
                    key: cand.key,
                    exact: cand.exact,
                    note: cand.note,
                    payload: JSON.parse(row.payload_json),
                    kwic: row.kwic_json ? JSON.parse(row.kwic_json) : {}
                };
            }
        }
    } catch (e) {
        console.warn('Snapshots textmining_snapshots no disponibles en Postgres:', e.message);
    }
    return null;
}

async function fetchSqliteSnapshot(db, key) {
    try {
        const row = await querySqliteGet(
            db,
            'SELECT scope_key, payload_json, kwic_json FROM textmining_snapshots WHERE scope_key = ? LIMIT 1',
            [key]
        );
        if (!row) return null;
        return {
            key: row.scope_key,
            exact: true,
            note: '',
            payload: JSON.parse(row.payload_json),
            kwic: row.kwic_json ? JSON.parse(row.kwic_json) : {}
        };
    } catch {
        return null;
    }
}

function emptyPayload(excludeScript = false, minDur = 0, durationMs = 0, note = '') {
    return {
        stats: {
            total_universe: 0,
            sample_size: 0,
            total_tokens: 0,
            unique_vocab: 0,
            avg_words_per_call: 0,
            avg_dur_seg: 0,
            casos_cp: 0,
            casos_cd: 0,
            casos_ci: 0,
            exclude_script: excludeScript,
            min_dur: minDur,
            from_snapshot: Boolean(note),
            snapshot_note: note,
            duration_ms: durationMs
        },
        words: [],
        bigrams: [],
        trigrams: [],
        cp_winners: [],
        cd_friction: [],
        themes: [],
        emerging: [],
        cooccurrence: { nodes: [], links: [] },
        cartera_signatures: []
    };
}

router.get('/data', async (req, res) => {
    const t0 = Date.now();
    const excludeScript = req.query.exclude_script === '1' || req.query.exclude_script === 'true';
    const minDur = Number.parseInt(req.query.min_dur || '0', 10) >= 30 ? 30 : 0;
    const summaryOnly = req.query.summary_only === '1' || req.query.summary_only === 'true';
    const hasLocalDb = fs.existsSync(DB_PATH);

    // Camino ultra-rápido para el badge del menú Hub (<2 ms, cero escaneo de BD)
    if (summaryOnly) {
        const sumCacheKey = `summary|es:${excludeScript ? 1 : 0}`;
        const cachedSum = getCached(dataCache, sumCacheKey);
        if (cachedSum) return res.json(cachedSum);

        const globalKey = makeSnapshotKey({ scope: 'global', excludeScript, minDur: 0 });
        if (!hasLocalDb) {
            const snap = await fetchPgSnapshot(req.app.get('pool'), [{ key: globalKey, exact: true, note: '' }]);
            const out = snap
                ? { stats: snap.payload.stats, words: (snap.payload.words || []).slice(0, 3) }
                : { stats: {}, words: [] };
            setCached(dataCache, sumCacheKey, out);
            return res.json(out);
        }
        const sqlite3 = require('sqlite3').verbose();
        const db = await new Promise((resolve, reject) => {
            const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
        });
        try {
            const snap = await fetchSqliteSnapshot(db, globalKey);
            if (snap) {
                const out = { stats: snap.payload.stats, words: (snap.payload.words || []).slice(0, 3) };
                setCached(dataCache, sumCacheKey, out);
                return res.json(out);
            }
            const { totalUniverse, rows } = await sampleTranscriptRows(db, { maxSample: 400 });
            const mini = analyzeRows(rows, totalUniverse, { excludeScript, minDur: 0, maxSample: 400, durationMs: Date.now() - t0 });
            const out = { stats: mini.stats, words: (mini.words || []).slice(0, 3) };
            setCached(dataCache, sumCacheKey, out);
            return res.json(out);
        } finally {
            db.close();
        }
    }

    const cacheKey = JSON.stringify({
        i: req.query.inicio || '',
        f: req.query.fin || '',
        e: req.query.empresas || '',
        j: req.query.ejecutivos || '',
        c: req.query.contactos || '',
        es: excludeScript,
        md: minDur,
        mode: hasLocalDb ? 'local' : 'pg'
    });
    const cached = getCached(dataCache, cacheKey);
    if (cached) {
        return res.json({
            ...cached,
            stats: { ...(cached.stats || {}), cached: true, duration_ms: Date.now() - t0 }
        });
    }

    const { exactAllowed, candidates } = resolveSnapshotCandidates(req.query);

    // MODO PRODUCCIÓN (RAILWAY): Cero procesamiento pesado ni GROUP BY sobre tablas masivas; solo lookup O(1) por PK
    if (!hasLocalDb) {
        const snap = await fetchPgSnapshot(req.app.get('pool'), candidates);
        if (!snap) {
            return res.json(emptyPayload(excludeScript, minDur, Date.now() - t0, 'Sin snapshots precalculados en Railway (ejecutar sync_railway.js --textmining)'));
        }
        const out = {
            ...snap.payload,
            stats: {
                ...(snap.payload.stats || {}),
                from_snapshot: true,
                snapshot_scope: snap.key,
                snapshot_note: snap.note || '',
                duration_ms: Date.now() - t0
            }
        };
        setCached(dataCache, cacheKey, out);
        return res.json(out);
    }

    // MODO LOCAL: Si existe snapshot exacto, responder al instante (<5 ms)
    const sqlite3 = require('sqlite3').verbose();
    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    try {
        if (exactAllowed && candidates[0]) {
            const snap = await fetchSqliteSnapshot(db, candidates[0].key);
            if (snap) {
                const out = {
                    ...snap.payload,
                    stats: {
                        ...(snap.payload.stats || {}),
                        from_snapshot: true,
                        snapshot_scope: snap.key,
                        snapshot_note: '',
                        duration_ms: Date.now() - t0
                    }
                };
                setCached(dataCache, cacheKey, out);
                return res.json(out);
            }
        }

        // Consultas locales ad-hoc (ejecutivo, contacto, multi-cartera o fechas personalizadas)
        const MAX_SAMPLE = 4800;
        const { whereSql, params } = buildTransFilter(req.query);
        const hasDims = Boolean(
            (req.query.empresas && req.query.empresas !== 'null') ||
            (req.query.ejecutivos && req.query.ejecutivos !== 'null') ||
            (req.query.contactos && req.query.contactos !== 'null')
        );

        let totalUniverse = 0;
        let rawRows = [];

        if (!hasDims) {
            const inicioYmd = req.query.inicio ? parseInt(String(req.query.inicio).replace(/-/g, ''), 10) : null;
            const finYmd = req.query.fin ? parseInt(String(req.query.fin).replace(/-/g, ''), 10) : null;
            const sampled = await sampleTranscriptRows(db, {
                inicioYmd: Number.isFinite(inicioYmd) ? inicioYmd : null,
                finYmd: Number.isFinite(finYmd) ? finYmd : null,
                maxSample: MAX_SAMPLE
            });
            totalUniverse = sampled.totalUniverse;
            rawRows = sampled.rows;
        } else {
            const countRow = await querySqliteGet(db, `SELECT COUNT(*) as total, MIN(rowid) as mn, MAX(rowid) as mx FROM TRANSCRIPCION ${whereSql}`, params);
            totalUniverse = Number(countRow?.total || 0);
            if (totalUniverse === 0) {
                rawRows = [];
            } else if (totalUniverse <= MAX_SAMPLE) {
                rawRows = await querySqliteAll(db, `
                    SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                    FROM TRANSCRIPCION
                    ${whereSql}
                    ORDER BY FECHA_GESTION ASC, rowid ASC
                `, params);
            } else {
                const step = Math.max(2, Math.floor(totalUniverse / MAX_SAMPLE));
                rawRows = await querySqliteAll(db, `
                    SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                    FROM TRANSCRIPCION
                    ${whereSql} AND (rowid % ${step}) = 0
                    ORDER BY FECHA_GESTION ASC, rowid ASC
                    LIMIT ${MAX_SAMPLE}
                `, params);
            }
        }

        const filteredRows = rawRows.filter(r => {
            if (String(r.TRANSCRIPCION || '').trim().length < 20) return false;
            if (minDur > 0 && parseDuracionSeg(r.DURACION) < minDur) return false;
            return true;
        });

        const effectiveUniv = minDur > 0 && rawRows.length > 0
            ? Math.round(totalUniverse * (filteredRows.length / rawRows.length))
            : totalUniverse;

        const out = analyzeRows(filteredRows, effectiveUniv, {
            excludeScript,
            minDur,
            maxSample: MAX_SAMPLE,
            durationMs: Date.now() - t0
        });
        setCached(dataCache, cacheKey, out);
        res.json(out);
    } catch (e) {
        console.error('Error en textmining /data:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

// Auditoría KWIC Forense v3 (0 CPU en Railway vía snapshots; cacheada en local)
router.get('/audit', async (req, res) => {
    const rawTerm = String(req.query.word || '').trim();
    const excludeScript = req.query.exclude_script === '1' || req.query.exclude_script === 'true';
    const minDur = Number.parseInt(req.query.min_dur || '0', 10) >= 30 ? 30 : 0;
    if (!rawTerm) return res.json({ count: 0, rank: 'N/A', snippets: [], co_words: [] });

    const hasLocalDb = fs.existsSync(DB_PATH);
    const cacheKey = JSON.stringify({
        w: normalizeText(rawTerm),
        i: req.query.inicio || '',
        f: req.query.fin || '',
        e: req.query.empresas || '',
        j: req.query.ejecutivos || '',
        c: req.query.contactos || '',
        es: excludeScript,
        md: minDur,
        mode: hasLocalDb ? 'local' : 'pg'
    });
    const cached = getCached(kwicCache, cacheKey);
    if (cached) return res.json(cached);

    // MODO PRODUCCIÓN (RAILWAY): lookup directo en snapshot precalculado (sin GROUP BY en RESUMEN_TEXTMINING)
    if (!hasLocalDb) {
        const { candidates } = resolveSnapshotCandidates(req.query);
        const snap = await fetchPgSnapshot(req.app.get('pool'), candidates);
        if (!snap) {
            return res.json({ word: rawTerm.toUpperCase(), count: 0, rank: 'N/A', snippets: [], co_words: [] });
        }
        const termNorm = normalizeText(rawTerm);
        if (snap.kwic && snap.kwic[termNorm]) {
            const out = { ...snap.kwic[termNorm], from_snapshot: true, snapshot_scope: snap.key };
            setCached(kwicCache, cacheKey, out);
            return res.json(out);
        }
        const wordsList = snap.payload?.words || [];
        const wordIdx = wordsList.findIndex(w => normalizeText(w.word) === termNorm);
        if (wordIdx >= 0) {
            const wObj = wordsList[wordIdx];
            const ss = Number(snap.payload?.stats?.sample_size || 0);
            const out = {
                word: rawTerm.toUpperCase(),
                count: wObj.count,
                matching_calls: wObj.docs,
                sample_size: ss,
                pct_calls: wObj.pct_calls || (ss > 0 ? Math.round((wObj.docs * 1000) / ss) / 10 : 0),
                cp_count: wObj.cp_docs || 0,
                cd_count: wObj.cd_docs || 0,
                ci_count: 0,
                rank: `#${wordIdx + 1} en muestra`,
                co_words: [],
                snippets: [],
                from_snapshot: true,
                snapshot_scope: snap.key
            };
            setCached(kwicCache, cacheKey, out);
            return res.json(out);
        }
        return res.json({ word: rawTerm.toUpperCase(), count: 0, rank: 'N/A', snippets: [], co_words: [], from_snapshot: true });
    }

    const sqlite3 = require('sqlite3').verbose();
    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    try {
        const { whereSql, params } = buildTransFilter(req.query);
        const rows = await querySqliteAll(db, `
            SELECT TRANSCRIPCION, EMPRESA, NOMBRE_EJECUTIVO, CODIGO_CONTACTO, FECHA_GESTION, COALESCE(DURACION, 0) as DURACION
            FROM TRANSCRIPCION
            ${whereSql}
            ORDER BY FECHA_GESTION DESC, rowid DESC
            LIMIT 6000
        `, params);

        const cleanRows = rows.filter(r => {
            if (String(r.TRANSCRIPCION || '').trim().length < 20) return false;
            if (minDur > 0 && parseDuracionSeg(r.DURACION) < minDur) return false;
            return true;
        });

        const out = buildKwicAuditForTerm(cleanRows, rawTerm, { excludeScript });
        setCached(kwicCache, cacheKey, out);
        res.json(out);
    } catch (e) {
        console.error('Error en textmining /audit:', e);
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

module.exports = router;
