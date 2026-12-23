/**
 * Sincroniza incrementalmente `resumen_maestro` desde SQLite local (TOKEM.db)
 * hacia PostgreSQL en Railway, detectando días faltantes o con distinto
 * número de filas/gestiones y calculando `PROMEDIO_SEGUNDOS` desde
 * `TRANSCRIPCION_PROCESADA`.
 *
 * Uso:
 *   node pipeline/sync_railway.js            # Sincroniza días faltantes o descalzados
 *   node pipeline/sync_railway.js --full     # Reemplaza todos los días (2024..2026)
 */
const path = require('path');
const { Pool } = require(path.join(__dirname, '..', 'server', 'node_modules', 'pg'));
const sqlite3 = require(path.join(__dirname, '..', 'server', 'node_modules', 'sqlite3'));
const { syncTextMiningSnapshots } = require(path.join(__dirname, '..', 'server', 'utils', 'textminingSnapshots'));

const SQLITE_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
const PG_URL = process.env.RAILWAY_DATABASE_URL ||
    'postgresql://postgres:nSZObCCpVqAnEDphEuZDORPeMyrFziwF@shortline.proxy.rlwy.net:50330/railway';

const PG_COLS = [
    'ymd', 'yyyy', 'mm', 'empresa', 'nombre_ejecutivo', 'codigo_contacto', 'total_gestiones',
    'SALUDO', 'TITULAR', 'FAMILIAR', 'PRESENTACION', 'CORDIALIDAD', 'RECADO', 'EMPEX',
    'ENCARGO', 'GRABADO', 'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES', 'COPA', 'DUDAS',
    'CIERRE', 'FINAL', 'INSULTO', 'RECLAMO', 'INCUMPLIMIENTO', 'EQUIVOCADO', 'YA PAGO',
    'tiene_riesgo', 'CESANTE', 'ILIQUIDEZ', 'SOBREENDEUDADO', 'ENFERMEDAD', 'DESCONOCE', 'SINIESTRO',
    'FUERA PAIS', 'OLVIDO', 'FALLECIDO', 'CATASTROFE', 'NO QUIERE', 'tiene_motivo',
    'TRISTEZA', 'MIEDO', 'ENOJO', 'ALIVIO', 'PREOCUPACION', 'TOTAL_EMOCION',
    'COLABORACION', 'SATURACION', 'EVASION', 'EMPATIA_EJEC',
    'POSTURA_COLAB', 'POSTURA_TENSA', 'POSTURA_EVASIVA', 'POSTURA_NEUTRA',
    'CASOS_TENSION', 'CASOS_CONTENIDOS',
    'PPM_PROMEDIO', 'PROMEDIO_SEGUNDOS'
];

const sqliteAll = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
});

const sqliteGet = (db, sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
});

async function main() {
    const fullSync = process.argv.includes('--full');
    const syncTmOnly = process.argv.includes('--textmining');
    const ymdsArg = process.argv.find((a) => a.startsWith('--ymds='));
    const forcedYmds = new Set(
        ymdsArg ? ymdsArg.replace('--ymds=', '').split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !Number.isNaN(n)) : []
    );
    const t0 = Date.now();
    const pool = new Pool({
        connectionString: PG_URL,
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 15000
    });
    const db = new sqlite3.Database(SQLITE_PATH, sqlite3.OPEN_READONLY);

    try {
        console.log('Conectando a Railway PostgreSQL y SQLite local...');
        const rwDays = await pool.query(
            "SELECT ymd::int AS ymd, COUNT(*)::int AS rows, SUM(total_gestiones)::bigint AS calls, COALESCE(SUM(total_gestiones * LENGTH(COALESCE(empresa, ''))), 0)::bigint AS sig FROM resumen_maestro GROUP BY ymd"
        );
        const sqDays = await sqliteAll(
            db,
            "SELECT ymd, COUNT(*) AS rows, SUM(total_gestiones) AS calls, COALESCE(SUM(total_gestiones * LENGTH(COALESCE(empresa, ''))), 0) AS sig FROM resumen_maestro WHERE ymd IS NOT NULL GROUP BY ymd ORDER BY ymd"
        );

        const rwMap = new Map(rwDays.rows.map(r => [r.ymd, { rows: r.rows, calls: Number(r.calls), sig: Number(r.sig) }]));
        const targetYmds = [];
        for (const d of sqDays) {
            const rw = rwMap.get(d.ymd);
            if (fullSync || forcedYmds.has(d.ymd) || !rw || rw.rows !== d.rows || rw.calls !== Number(d.calls) || rw.sig !== Number(d.sig)) {
                targetYmds.push(d.ymd);
            }
        }

        await syncHomologacionTablesToPg(db, pool);

        if (targetYmds.length === 0) {
            console.log('Railway resumen_maestro ya esta 100% sincronizado con SQLite.');
            await syncTextMiningSnapshots({ db, pool, force: fullSync || syncTmOnly });
            return;
        }

        console.log(`Dias a sincronizar: ${targetYmds.length} (${targetYmds[0]} .. ${targetYmds[targetYmds.length - 1]})`);

        // Cargar filas de resumen_maestro y promedio de segundos por bloques de dias
        const ymdListSql = targetYmds.join(',');
        console.log('Leyendo resumen_maestro desde SQLite...');
        const rows = await sqliteAll(db, `SELECT * FROM resumen_maestro WHERE ymd IN (${ymdListSql}) ORDER BY ymd`);

        console.log('Calculando PROMEDIO_SEGUNDOS desde TRANSCRIPCION_PROCESADA...');
        const durRows = await sqliteAll(db, `
            SELECT
                YMD AS ymd,
                COALESCE(EMPRESA, '') AS emp,
                COALESCE([NOMBRE EJECUTIVO], '') AS eje,
                COALESCE([CODIGO CONTACTO], '') AS con,
                ROUND(AVG(DUR), 2) AS avg_dur
            FROM TRANSCRIPCION_PROCESADA
            WHERE YMD IN (${ymdListSql})
            GROUP BY YMD, COALESCE(EMPRESA, ''), COALESCE([NOMBRE EJECUTIVO], ''), COALESCE([CODIGO CONTACTO], '')
        `);
        const durMap = new Map();
        for (const d of durRows) {
            durMap.set(`${d.ymd}||${d.emp}||${d.eje}||${d.con}`, d.avg_dur);
        }

        console.log(`Filas preparadas para subir: ${rows.length}`);

        const client = await pool.connect();
        try {
            await client.query('ALTER TABLE resumen_maestro ADD COLUMN IF NOT EXISTS "ILIQUIDEZ" REAL DEFAULT 0');
            for (const colName of [
                'COLABORACION', 'SATURACION', 'EVASION', 'EMPATIA_EJEC',
                'POSTURA_COLAB', 'POSTURA_TENSA', 'POSTURA_EVASIVA', 'POSTURA_NEUTRA',
                'CASOS_TENSION', 'CASOS_CONTENIDOS'
            ]) {
                await client.query(`ALTER TABLE resumen_maestro ADD COLUMN IF NOT EXISTS "${colName}" REAL DEFAULT 0`);
            }
            await client.query('BEGIN');
            await client.query('DELETE FROM resumen_maestro WHERE ymd = ANY($1::bigint[])', [targetYmds]);

            const colNames = PG_COLS.map(c => `"${c}"`).join(', ');
            const BATCH_SIZE = 400;
            let inserted = 0;

            for (let i = 0; i < rows.length; i += BATCH_SIZE) {
                const chunk = rows.slice(i, i + BATCH_SIZE);
                const values = [];
                const placeholders = [];
                let pIdx = 1;

                for (const r of chunk) {
                    const ymd = Number(r.ymd);
                    const yyyy = Math.floor(ymd / 10000);
                    const mm = Math.floor((ymd % 10000) / 100);
                    const durKey = `${ymd}||${r.empresa || ''}||${r.nombre_ejecutivo || ''}||${r.codigo_contacto || ''}`;
                    const avgDur = durMap.has(durKey) ? durMap.get(durKey) : null;

                    const rowVals = [
                        ymd, yyyy, mm, r.empresa, r.nombre_ejecutivo, r.codigo_contacto, r.total_gestiones,
                        r.SALUDO, r.TITULAR, r.FAMILIAR, r.PRESENTACION, r.CORDIALIDAD, r.RECADO, r.EMPEX,
                        r.ENCARGO, r.GRABADO, r.INFORMACION, r.MOTIVO, r.OFERTA, r.CANALES, r.COPA, r.DUDAS,
                        r.CIERRE, r.FINAL, r.INSULTO, r.RECLAMO, r.INCUMPLIMIENTO, r.EQUIVOCADO, r['YA PAGO'],
                        r.tiene_riesgo, r.CESANTE, (r.ILIQUIDEZ ?? 0), r.SOBREENDEUDADO, r.ENFERMEDAD, r.DESCONOCE, r.SINIESTRO,
                        r['FUERA PAIS'], r.OLVIDO, r.FALLECIDO, r.CATASTROFE, r['NO QUIERE'], r.tiene_motivo,
                        r.TRISTEZA, r.MIEDO, r.ENOJO, r.ALIVIO, r.PREOCUPACION, r.TOTAL_EMOCION,
                        (r.COLABORACION ?? 0), (r.SATURACION ?? 0), (r.EVASION ?? 0), (r.EMPATIA_EJEC ?? 0),
                        (r.POSTURA_COLAB ?? 0), (r.POSTURA_TENSA ?? 0), (r.POSTURA_EVASIVA ?? 0), (r.POSTURA_NEUTRA ?? 0),
                        (r.CASOS_TENSION ?? 0), (r.CASOS_CONTENIDOS ?? 0),
                        r.PPM_PROMEDIO, avgDur
                    ];

                    const rowPh = [];
                    for (const v of rowVals) {
                        values.push(v === undefined || Number.isNaN(v) ? null : v);
                        rowPh.push(`$${pIdx++}`);
                    }
                    placeholders.push(`(${rowPh.join(',')})`);
                }

                await client.query(
                    `INSERT INTO resumen_maestro (${colNames}) VALUES ${placeholders.join(',')}`,
                    values
                );
                inserted += chunk.length;
                if (inserted % 4000 === 0 || inserted === rows.length) {
                    console.log(`  Progreso INSERT: ${inserted}/${rows.length}`);
                }
            }

            await client.query('COMMIT');
            console.log(`COMMIT completado en ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }

        const rwVerify = await pool.query(
            'SELECT MIN(ymd) AS mn, MAX(ymd) AS mx, COUNT(*)::int AS rows, SUM(total_gestiones)::bigint AS calls FROM resumen_maestro'
        );
        const sqVerify = await sqliteGet(
            db,
            'SELECT MIN(ymd) AS mn, MAX(ymd) AS mx, COUNT(*) AS rows, SUM(total_gestiones) AS calls FROM resumen_maestro'
        );
        console.log('Verificacion final Railway:', rwVerify.rows[0]);
        console.log('Verificacion final SQLite :', sqVerify);
        await syncTextMiningSnapshots({ db, pool, force: true });
    } finally {
        await pool.end();
        db.close();
    }
}

async function syncHomologacionTablesToPg(db, pool) {
    const cedRows = await sqliteAll(
        db,
        `SELECT sistema_origen, bd_origen, empresa_origen, cedente_origen, cedente_homologado, estado, total_gestiones, ultima_vez_visto
         FROM HOMOLOGACION_CEDENTE`
    ).catch(() => []);
    const ejeRows = await sqliteAll(
        db,
        `SELECT nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto
         FROM HOMOLOGACION_EJECUTIVO`
    ).catch(() => []);

    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS homologacion_cedente (
                id SERIAL PRIMARY KEY,
                sistema_origen TEXT NOT NULL DEFAULT 'AKROS',
                bd_origen TEXT NOT NULL,
                empresa_origen TEXT NOT NULL DEFAULT '',
                cedente_origen TEXT NOT NULL DEFAULT '',
                cedente_homologado TEXT,
                estado TEXT NOT NULL DEFAULT 'PENDIENTE',
                total_gestiones INTEGER DEFAULT 0,
                ultima_vez_visto INTEGER DEFAULT 0,
                actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(sistema_origen, bd_origen, empresa_origen, cedente_origen)
            )
        `);
        await client.query(`
            CREATE TABLE IF NOT EXISTS homologacion_ejecutivo (
                id SERIAL PRIMARY KEY,
                nombre_origen TEXT NOT NULL UNIQUE,
                nombre_canonico TEXT,
                huella_tokens TEXT NOT NULL DEFAULT '',
                metodo TEXT NOT NULL DEFAULT 'AUTO_BAG',
                estado TEXT NOT NULL DEFAULT 'PENDIENTE',
                total_registros INTEGER DEFAULT 0,
                ultima_vez_visto INTEGER DEFAULT 0,
                actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await client.query('BEGIN');
        await client.query('TRUNCATE TABLE homologacion_cedente RESTART IDENTITY');
        for (const c of cedRows) {
            await client.query(
                `INSERT INTO homologacion_cedente (sistema_origen, bd_origen, empresa_origen, cedente_origen, cedente_homologado, estado, total_gestiones, ultima_vez_visto)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
                 ON CONFLICT (sistema_origen, bd_origen, empresa_origen, cedente_origen) DO UPDATE SET
                    cedente_homologado = EXCLUDED.cedente_homologado,
                    estado = EXCLUDED.estado,
                    total_gestiones = EXCLUDED.total_gestiones,
                    ultima_vez_visto = EXCLUDED.ultima_vez_visto,
                    actualizado_en = CURRENT_TIMESTAMP`,
                [c.sistema_origen || 'AKROS', c.bd_origen || '', c.empresa_origen || '', c.cedente_origen || '', c.cedente_homologado || null, c.estado || 'PENDIENTE', Number(c.total_gestiones || 0), Number(c.ultima_vez_visto || 0)]
            );
        }

        await client.query('TRUNCATE TABLE homologacion_ejecutivo RESTART IDENTITY');
        for (const e of ejeRows) {
            await client.query(
                `INSERT INTO homologacion_ejecutivo (nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto)
                 VALUES ($1,$2,$3,$4,$5,$6,$7)
                 ON CONFLICT (nombre_origen) DO UPDATE SET
                    nombre_canonico = EXCLUDED.nombre_canonico,
                    huella_tokens = EXCLUDED.huella_tokens,
                    metodo = EXCLUDED.metodo,
                    estado = EXCLUDED.estado,
                    total_registros = EXCLUDED.total_registros,
                    ultima_vez_visto = EXCLUDED.ultima_vez_visto,
                    actualizado_en = CURRENT_TIMESTAMP`,
                [e.nombre_origen || '', e.nombre_canonico || null, e.huella_tokens || '', e.metodo || 'AUTO_BAG', e.estado || 'PENDIENTE', Number(e.total_registros || 0), Number(e.ultima_vez_visto || 0)]
            );
        }
        await client.query('COMMIT');
        console.log(`Tablas de homologacion sincronizadas en Railway (Cedentes: ${cedRows.length}, Ejecutivos: ${ejeRows.length}).`);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

main().catch(err => {
    console.error('ERROR EN SYNC:', err);
    process.exit(1);
});

