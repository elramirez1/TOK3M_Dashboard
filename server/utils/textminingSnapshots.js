'use strict';

const sqlite3 = require('sqlite3');
const {
    parseDuracionSeg,
    analyzeRows,
    buildKwicIndex,
    makeSnapshotKey
} = require('./textminingEngine');

const DEFAULT_SQLITE_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const sqliteAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

const sqliteGet = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))));

const sqliteRun = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.run(sql, params, (err) => (err ? reject(err) : resolve())));

/**
 * Muestreo rápido estratificado en SQLite usando idx_transcripcion_fecha y rowid B-tree,
 * evitando escaneos completos sobre los 4.7 GB de TRANSCRIPCION.
 */
async function sampleTranscriptRows(db, { inicioYmd = null, finYmd = null, empresa = null, maxSample = 3600 } = {}) {
    const baseParts = ['TRANSCRIPCION IS NOT NULL'];
    const baseParams = [];
    if (inicioYmd && finYmd) {
        baseParts.push('FECHA_GESTION BETWEEN ? AND ?');
        baseParams.push(inicioYmd, finYmd);
    }
    if (empresa) {
        baseParts.push('EMPRESA = ?');
        baseParams.push(empresa);
    }
    const baseWhere = `WHERE ${baseParts.join(' AND ')}`;

    // Si hay rango acotado sin filtro de empresa (o rango de 1 mes), el índice FECHA_GESTION es inmediato
    let totalUniverse = 0;
    let rows = [];

    if (inicioYmd && finYmd && !empresa) {
        const cntRow = await sqliteGet(db, `SELECT COUNT(*) as total FROM TRANSCRIPCION ${baseWhere}`, baseParams);
        totalUniverse = Number(cntRow?.total || 0);
        if (totalUniverse === 0) return { totalUniverse: 0, rows: [] };

        if (totalUniverse <= maxSample) {
            rows = await sqliteAll(db, `
                SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                FROM TRANSCRIPCION
                ${baseWhere}
                ORDER BY FECHA_GESTION ASC, rowid ASC
            `, baseParams);
        } else {
            // Muestreo por días uniformes usando idx_transcripcion_fecha
            const dayRows = await sqliteAll(db, `
                SELECT DISTINCT FECHA_GESTION as d
                FROM TRANSCRIPCION
                WHERE FECHA_GESTION BETWEEN ? AND ?
                ORDER BY FECHA_GESTION ASC
            `, [inicioYmd, finYmd]);
            const days = dayRows.map(r => r.d).filter(Boolean);
            const targetDays = days.length <= 45
                ? days
                : Array.from({ length: 45 }, (_, i) => days[Math.min(days.length - 1, Math.floor((i * days.length) / 45))]);
            const perDay = Math.max(15, Math.ceil((maxSample * 1.15) / Math.max(1, targetDays.length)));
            for (const d of targetDays) {
                const chunk = await sqliteAll(db, `
                    SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                    FROM TRANSCRIPCION
                    WHERE FECHA_GESTION = ? AND TRANSCRIPCION IS NOT NULL
                    LIMIT ?
                `, [d, perDay]);
                rows.push(...chunk);
                if (rows.length >= maxSample) break;
            }
            rows = rows.slice(0, maxSample);
        }
    } else if (!inicioYmd && !finYmd && !empresa) {
        // Global histórico: muestreo uniforme por días cubriendo todo el rango con idx_transcripcion_fecha
        const dayRows = await sqliteAll(db, `
            SELECT DISTINCT FECHA_GESTION as d
            FROM TRANSCRIPCION
            WHERE FECHA_GESTION IS NOT NULL
            ORDER BY FECHA_GESTION ASC
        `);
        const cntRow = await sqliteGet(db, 'SELECT MAX(rowid) as mx FROM TRANSCRIPCION');
        totalUniverse = Number(cntRow?.mx || 0);
        const days = dayRows.map(r => r.d).filter(Boolean);
        const numDays = Math.min(days.length, 72);
        const targetDays = Array.from({ length: numDays }, (_, i) => days[Math.min(days.length - 1, Math.floor((i * days.length) / Math.max(1, numDays)))]);
        const perDay = Math.max(20, Math.ceil((maxSample * 1.15) / Math.max(1, targetDays.length)));
        for (const d of targetDays) {
            const chunk = await sqliteAll(db, `
                SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                FROM TRANSCRIPCION
                WHERE FECHA_GESTION = ? AND TRANSCRIPCION IS NOT NULL
                LIMIT ?
            `, [d, perDay]);
            rows.push(...chunk);
            if (rows.length >= maxSample) break;
        }
        rows = rows.slice(0, maxSample);
    } else {
        // Filtro por cartera: usar ventanas por rowid distribuidas en el rango para evitar full scan de 4.7 GB
        const bounds = await sqliteGet(db, 'SELECT MIN(rowid) as mn, MAX(rowid) as mx FROM TRANSCRIPCION');
        const mn = Number(bounds?.mn || 1);
        const mx = Number(bounds?.mx || 1);
        if (inicioYmd && finYmd) {
            const cntRow = await sqliteGet(db, `SELECT COUNT(*) as total FROM TRANSCRIPCION ${baseWhere}`, baseParams);
            totalUniverse = Number(cntRow?.total || 0);
            rows = await sqliteAll(db, `
                SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                FROM TRANSCRIPCION
                ${baseWhere}
                ORDER BY FECHA_GESTION ASC, rowid ASC
                LIMIT ?
            `, [...baseParams, maxSample]);
        } else {
            const numBuckets = 48;
            const span = Math.max(1, mx - mn + 1);
            const bucketStep = Math.floor(span / numBuckets);
            const winSize = Math.min(bucketStep, 2200);
            const perBucket = Math.max(20, Math.ceil((maxSample * 1.2) / numBuckets));
            for (let b = 0; b < numBuckets; b++) {
                const startId = mn + b * bucketStep;
                const endId = Math.min(mx, startId + winSize);
                const chunk = await sqliteAll(db, `
                    SELECT TRANSCRIPCION, CODIGO_CONTACTO, FECHA_GESTION, EMPRESA, COALESCE(DURACION, 0) as DURACION
                    FROM TRANSCRIPCION
                    WHERE rowid BETWEEN ? AND ? AND EMPRESA = ? AND TRANSCRIPCION IS NOT NULL
                    LIMIT ?
                `, [startId, endId, empresa, perBucket]);
                rows.push(...chunk);
                if (rows.length >= maxSample) break;
            }
            rows = rows.slice(0, maxSample);
            totalUniverse = rows.length;
        }
    }

    const cleanRows = rows.filter(r => String(r.TRANSCRIPCION || '').trim().length >= 20);
    return { totalUniverse: Math.max(totalUniverse, cleanRows.length), rows: cleanRows };
}

async function ensureSnapshotTables(db, pool) {
    if (pool) {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS textmining_snapshots (
                scope_key TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                kwic_json TEXT,
                updated_at TEXT
            )
        `);
    }
}

async function saveSnapshotsToLocalSqlite(snapshots) {
    let rwDb = null;
    try {
        rwDb = await new Promise((resolve, reject) => {
            const c = new sqlite3.Database(DEFAULT_SQLITE_PATH, sqlite3.OPEN_READWRITE, (err) => (err ? reject(err) : resolve(c)));
        });
        await sqliteRun(rwDb, 'PRAGMA busy_timeout = 5000');
        await sqliteRun(rwDb, `
            CREATE TABLE IF NOT EXISTS textmining_snapshots (
                scope_key TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                kwic_json TEXT,
                updated_at TEXT
            )
        `);
        await sqliteRun(rwDb, 'BEGIN TRANSACTION');
        try {
            for (const sn of snapshots) {
                await sqliteRun(
                    rwDb,
                    'INSERT OR REPLACE INTO textmining_snapshots (scope_key, payload_json, kwic_json, updated_at) VALUES (?, ?, ?, ?)',
                    [sn.scope_key, sn.payload_json, sn.kwic_json, sn.updated_at]
                );
            }
            await sqliteRun(rwDb, 'COMMIT');
        } catch (e) {
            await sqliteRun(rwDb, 'ROLLBACK').catch(() => {});
            throw e;
        }
    } catch (e) {
        console.warn('Aviso: no se pudo guardar copia local de snapshots en SQLite:', e.message);
    } finally {
        if (rwDb) rwDb.close();
    }
}

async function syncTextMiningSnapshots({ db, pool, force = false } = {}) {
    await ensureSnapshotTables(db, pool);

    if (!force && pool) {
        try {
            const chk = await pool.query(
                "SELECT COUNT(*)::int as cnt FROM textmining_snapshots WHERE scope_key LIKE 'global|%'"
            );
            if ((chk.rows?.[0]?.cnt || 0) >= 4) {
                console.log('TextMining snapshots ya presentes en Railway (usa --full o --textmining para regenerar).');
                return 0;
            }
        } catch {
            // continuar con generación
        }
    }

    const tStart = Date.now();
    console.log('Precalculando snapshots optimos de Text Mining v3 (Global, Anual, Mensual, Carteras)...');

    const monthsRows = await sqliteAll(db, `
        SELECT CAST(ymd / 100 AS INTEGER) as ym, SUM(total_gestiones) as q
        FROM resumen_maestro
        GROUP BY ym
        ORDER BY ym DESC
        LIMIT 12
    `);
    const yearsRows = await sqliteAll(db, `
        SELECT DISTINCT CAST(ymd / 10000 AS INTEGER) as yr
        FROM resumen_maestro
        ORDER BY yr DESC
    `);
    const empRows = await sqliteAll(db, `
        SELECT empresa, SUM(total_gestiones) as q
        FROM resumen_maestro
        WHERE empresa IS NOT NULL AND empresa != ''
        GROUP BY empresa
        ORDER BY q DESC
        LIMIT 12
    `);

    const scopes = [{ scope: 'global', inicioYmd: null, finYmd: null, empresa: null, includeMin30: true, maxSample: 4800 }];
    for (const y of yearsRows) {
        if (!y.yr) continue;
        scopes.push({ scope: `yr:${y.yr}`, inicioYmd: y.yr * 10000 + 101, finYmd: y.yr * 10000 + 1231, empresa: null, includeMin30: true, maxSample: 4000 });
    }
    for (const m of monthsRows) {
        if (!m.ym) continue;
        scopes.push({ scope: `ym:${m.ym}`, inicioYmd: m.ym * 100 + 1, finYmd: m.ym * 100 + 31, empresa: null, includeMin30: true, maxSample: 3600 });
    }
    for (const e of empRows) {
        scopes.push({ scope: `emp:${e.empresa}`, inicioYmd: null, finYmd: null, empresa: e.empresa, includeMin30: false, maxSample: 3200 });
    }
    const latestYm = monthsRows[0]?.ym;
    if (latestYm) {
        for (const e of empRows.slice(0, 6)) {
            scopes.push({
                scope: `ym:${latestYm}|emp:${e.empresa}`,
                inicioYmd: latestYm * 100 + 1,
                finYmd: latestYm * 100 + 31,
                empresa: e.empresa,
                includeMin30: false,
                maxSample: 2800
            });
        }
    }

    const snapshots = [];
    const nowIso = new Date().toISOString();

    for (const sc of scopes) {
        const { totalUniverse, rows } = await sampleTranscriptRows(db, sc);
        if (!rows.length) continue;

        const durVariants = sc.includeMin30 ? [0, 30] : [0];
        for (const md of durVariants) {
            const subRows = md >= 30
                ? rows.filter(r => parseDuracionSeg(r.DURACION) >= 30)
                : rows;
            const subUniv = md >= 30 && rows.length > 0
                ? Math.round(totalUniverse * (subRows.length / rows.length))
                : totalUniverse;
            if (!subRows.length) continue;

            for (const es of [false, true]) {
                const t0 = Date.now();
                const payload = analyzeRows(subRows, subUniv, {
                    excludeScript: es,
                    minDur: md,
                    maxSample: sc.maxSample,
                    durationMs: Date.now() - t0
                });
                const kwic = buildKwicIndex(subRows, payload, { excludeScript: es, maxTerms: 45 });
                snapshots.push({
                    scope_key: makeSnapshotKey({ scope: sc.scope, excludeScript: es, minDur: md }),
                    payload_json: JSON.stringify(payload),
                    kwic_json: JSON.stringify(kwic),
                    updated_at: nowIso
                });
            }
        }
    }

    // Guardar en SQLite local (conexión RW dedicada)
    await saveSnapshotsToLocalSqlite(snapshots);

    // Subir en lotes a Railway Postgres si hay pool
    if (pool) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const chunkSize = 20;
            for (let i = 0; i < snapshots.length; i += chunkSize) {
                const chunk = snapshots.slice(i, i + chunkSize);
                const vals = [];
                const ph = [];
                let p = 1;
                for (const sn of chunk) {
                    vals.push(sn.scope_key, sn.payload_json, sn.kwic_json, sn.updated_at);
                    ph.push(`($${p++}, $${p++}, $${p++}, $${p++})`);
                }
                await client.query(`
                    INSERT INTO textmining_snapshots (scope_key, payload_json, kwic_json, updated_at)
                    VALUES ${ph.join(',')}
                    ON CONFLICT (scope_key) DO UPDATE SET
                        payload_json = EXCLUDED.payload_json,
                        kwic_json = EXCLUDED.kwic_json,
                        updated_at = EXCLUDED.updated_at
                `, vals);
            }
            await client.query('COMMIT');
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }
    }

    console.log(`TextMining snapshots sincronizados: ${snapshots.length} scopes en ${((Date.now() - tStart) / 1000).toFixed(1)}s.`);
    return snapshots.length;
}

module.exports = {
    sampleTranscriptRows,
    ensureSnapshotTables,
    syncTextMiningSnapshots
};
