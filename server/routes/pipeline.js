const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const STATE_FILE = path.resolve(__dirname, '..', 'pipeline_state.json');

function loadState() {
    try {
        if (fs.existsSync(STATE_FILE)) {
            const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
            return {
                ...data,
                isRunning: false // Al iniciar node, no hay proceso python activo inicialmente
            };
        }
    } catch (e) {
        console.warn('No se pudo cargar estado previo del pipeline:', e.message);
    }
    return {
        isRunning: false,
        version: '2.0.0-ULTRA',
        currentStage: 'inactivo',
        progress: 0,
        logs: [],
        stats: {},
        error: null,
        startedAt: null
    };
}

function saveState(state) {
    try {
        fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (e) {
        // Silencioso para no saturar consola
    }
}

let pipelineState = loadState();
let activeProcess = null;

const sqlite3 = require('sqlite3').verbose();
const DB_PATH = 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const CONFIG_FILE = path.resolve(__dirname, '..', '..', 'pipeline', 'pipeline_config.json');

const DEFAULT_CONFIG = {
    contextPrompt: "Llamada telefónica de cobranza en Chile. Gestor y cliente conversando sobre RUT, InverCard, Caja Los Andes, pagos, cuotas, transferencias, bancos y acuerdos.",
    minSilenceMs: 500,
    akrosEnabled: true,
    akrosDatabases: ['invercard_banco_itau'],
    akrosHost: '',
    akrosPort: 5433
};

router.get('/config', (req, res) => {
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
            return res.json({ ...DEFAULT_CONFIG, ...data });
        }
    } catch (e) {
        console.warn('Error leyendo pipeline_config.json:', e.message);
    }
    res.json(DEFAULT_CONFIG);
});

router.post('/config', (req, res) => {
    try {
        let current = { ...DEFAULT_CONFIG };
        if (fs.existsSync(CONFIG_FILE)) {
            try {
                current = { ...current, ...JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8')) };
            } catch (_) {}
        }
        const { contextPrompt, minSilenceMs, akrosEnabled, akrosDatabases, akrosHost, akrosPort } = req.body || {};
        const cleanDbs = Array.isArray(akrosDatabases)
            ? [...new Set(akrosDatabases.map((d) => String(d || '').trim()).filter(Boolean))]
            : current.akrosDatabases;
        const newConfig = {
            ...current,
            contextPrompt: typeof contextPrompt === 'string' ? contextPrompt.trim() : current.contextPrompt,
            minSilenceMs: Number(minSilenceMs) || current.minSilenceMs,
            akrosEnabled: typeof akrosEnabled === 'boolean' ? akrosEnabled : current.akrosEnabled,
            akrosDatabases: cleanDbs.length > 0 ? cleanDbs : DEFAULT_CONFIG.akrosDatabases,
            akrosHost: typeof akrosHost === 'string' ? akrosHost.trim() : current.akrosHost,
            akrosPort: Number(akrosPort) || current.akrosPort,
            updatedAt: new Date().toISOString()
        };
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(newConfig, null, 2), 'utf-8');
        res.json({ message: 'Configuración actualizada exitosamente', config: newConfig });
    } catch (e) {
        res.status(500).json({ error: 'Error guardando configuración: ' + e.message });
    }
});

router.get('/status', (req, res) => {
    if (!activeProcess) {
        pipelineState = loadState();
    }
    res.json(pipelineState);
});

router.get('/eficiencia', (req, res) => {
    // Si el pipeline está corriendo y ya tiene estadísticas en vivo
    if (pipelineState.isRunning && pipelineState.stats && pipelineState.stats.eficiencia_audio) {
        return res.json({
            origen: 'vivo',
            disponible: true,
            ...pipelineState.stats.eficiencia_audio
        });
    }

    const { fechaInicio, fechaFin } = req.query;

    if (!fs.existsSync(DB_PATH)) {
        return res.json({
            origen: 'railway',
            disponible: false,
            total_llamadas: 0,
            ratio: 0,
            ratio_porcentaje: '0.00%',
            factor_aceleracion: '--'
        });
    }

    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
        if (err) {
            return res.status(500).json({ error: 'Error abriendo SQLite: ' + err.message });
        }

        let query = `
            SELECT 
                COUNT(*) as total_llamadas,
                SUM(DUR) as total_segundos_audio,
                SUM(
                    CAST(SUBSTR([TIEMPO TRANSCRIPCION], 1, 2) AS INTEGER) * 3600 +
                    CAST(SUBSTR([TIEMPO TRANSCRIPCION], 4, 2) AS INTEGER) * 60 +
                    CAST(SUBSTR([TIEMPO TRANSCRIPCION], 7, 2) AS INTEGER)
                ) as total_segundos_transcripcion,
                MAX(YMD) as ultima_fecha
            FROM TRANSCRIPCION_PROCESADA
            WHERE [TIEMPO TRANSCRIPCION] IS NOT NULL AND DUR > 0
        `;
        const params = [];
        if (fechaInicio && fechaFin) {
            const f1 = parseInt(fechaInicio.replace(/-/g, ''), 10);
            const f2 = parseInt(fechaFin.replace(/-/g, ''), 10);
            query += ' AND YMD BETWEEN ? AND ?';
            params.push(f1, f2);
        } else if (fechaInicio) {
            const f1 = parseInt(fechaInicio.replace(/-/g, ''), 10);
            query += ' AND YMD = ?';
            params.push(f1);
        }

        db.get(query, params, (err, row) => {
            db.close();
            if (err) {
                return res.status(500).json({ error: err.message });
            }

            if (!row || !row.total_llamadas || !row.total_segundos_audio) {
                return res.json({
                    origen: 'bd',
                    disponible: false,
                    total_llamadas: 0,
                    ratio: 0,
                    ratio_porcentaje: '0.00%',
                    factor_aceleracion: '--'
                });
            }

            const segAudio = row.total_segundos_audio || 0;
            const segTrans = row.total_segundos_transcripcion || 0;
            const ratio = segAudio > 0 ? (segTrans / segAudio) : 0;
            const speedup = segTrans > 0 ? (segAudio / segTrans) : 0;

            const formatSeg = (totalSeg) => {
                const h = Math.floor(totalSeg / 3600);
                const m = Math.floor((totalSeg % 3600) / 60);
                const s = Math.floor(totalSeg % 60);
                if (h > 0) return `${h}h ${m}m ${s}s`;
                if (m > 0) return `${m}m ${s}s`;
                return `${s}s`;
            };

            res.json({
                origen: 'bd',
                disponible: true,
                ultima_fecha: row.ultima_fecha,
                total_llamadas: row.total_llamadas,
                total_segundos_audio: segAudio,
                total_segundos_transcripcion: segTrans,
                duracion_audio_formato: formatSeg(segAudio),
                tiempo_transcripcion_formato: formatSeg(segTrans),
                ratio: parseFloat(ratio.toFixed(4)),
                ratio_porcentaje: `${(ratio * 100).toFixed(2)}%`,
                factor_aceleracion: `${speedup.toFixed(2)}x`
            });
        });
    });
});

router.post('/start', (req, res) => {
    if (pipelineState.isRunning) {
        return res.status(400).json({ error: 'Ya hay un proceso del pipeline en ejecución.' });
    }

    const { fechaInicio, fechaFin, etapas } = req.body;
    if (!fechaInicio || !fechaFin) {
        return res.status(400).json({ error: 'Debes especificar fecha de inicio y término.' });
    }

    const fInicio = fechaInicio.replace(/-/g, '');
    const fFin = fechaFin.replace(/-/g, '');
    const etapasArg = Array.isArray(etapas) && etapas.length > 0 ? etapas.join(',') : 'all';

    const scriptPath = path.resolve(__dirname, '..', '..', 'pipeline', 'runner.py');
    const pythonExe = 'C:\\Python\\python.exe'; // o 'python'

    pipelineState = {
        isRunning: true,
        version: '2.0.0-ULTRA',
        currentStage: 'iniciando',
        progress: 0,
        logs: [`[${new Date().toLocaleTimeString()}] Inicializando TOK3M Pipeline v2.0 Ultra (Motor Acelerado) para rango ${fInicio} - ${fFin}...`],
        stats: {},
        error: null,
        startedAt: new Date().toISOString()
    };

    const args = [scriptPath, '--inicio', fInicio, '--fin', fFin, '--etapas', etapasArg];
    
    try {
        activeProcess = spawn(pythonExe, args, {
            cwd: path.dirname(scriptPath),
            env: { ...process.env, PYTHONUNBUFFERED: '1' },
            windowsHide: true
        });
    } catch (err) {
        pipelineState.isRunning = false;
        pipelineState.error = err.message;
        return res.status(500).json({ error: 'Error al iniciar Python: ' + err.message });
    }

    activeProcess.stdout.on('data', (data) => {
        const lines = data.toString('utf-8').split('\n');
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
                const event = JSON.parse(trimmed);
                if (event.version) {
                    pipelineState.version = event.version;
                }
                if (event.porcentaje !== undefined && event.porcentaje !== null) {
                    pipelineState.progress = event.porcentaje;
                }
                if (event.etapa) {
                    pipelineState.currentStage = event.etapa;
                }
                if (event.stats && Object.keys(event.stats).length > 0) {
                    pipelineState.stats = { ...pipelineState.stats, ...event.stats };
                }
                if (event.mensaje) {
                    pipelineState.logs.push(`[${event.timestamp || new Date().toLocaleTimeString()}] ${event.mensaje}`);
                    if (pipelineState.logs.length > 500) {
                        pipelineState.logs.shift(); // Evitar desborde de memoria
                    }
                }
            } catch (e) {
                // Si no es JSON puro, agregar como log de texto
                pipelineState.logs.push(`[${new Date().toLocaleTimeString()}] ${trimmed}`);
            }
        }
    });

    activeProcess.stderr.on('data', (data) => {
        const text = data.toString('utf-8').trim();
        if (text) {
            pipelineState.logs.push(`[STDERR] ${text}`);
        }
    });

    activeProcess.on('close', (code) => {
        pipelineState.isRunning = false;
        activeProcess = null;
        if (code === 0) {
            pipelineState.currentStage = 'completado';
            pipelineState.progress = 100;
            pipelineState.logs.push(`[${new Date().toLocaleTimeString()}] Pipeline finalizado exitosamente.`);
        } else {
            pipelineState.currentStage = 'error';
            pipelineState.error = `Proceso terminado con código de salida ${code}`;
            pipelineState.logs.push(`[ERROR] El proceso terminó con error (código ${code}).`);
        }
        saveState(pipelineState);
    });

    res.json({ message: 'Pipeline iniciado con éxito', params: { fInicio, fFin, etapasArg } });
});

router.post('/stop', (req, res) => {
    if (activeProcess && pipelineState.isRunning) {
        try {
            activeProcess.kill('SIGTERM');
        } catch (e) {
            // ignore
        }
        pipelineState.isRunning = false;
        pipelineState.currentStage = 'cancelado';
        pipelineState.logs.push(`[${new Date().toLocaleTimeString()}] Proceso cancelado por el usuario.`);
        activeProcess = null;
        saveState(pipelineState);
        return res.json({ message: 'Pipeline detenido' });
    }
    res.json({ message: 'No había ningún pipeline en ejecución' });
});

router.post('/sync', (req, res) => {
    if (pipelineState.isRunning) {
        return res.status(400).json({ error: 'Ya hay un proceso del pipeline en ejecución.' });
    }

    const { fechaInicio, fechaFin } = req.body || {};
    const scriptPath = path.resolve(__dirname, '..', '..', 'pipeline', 'runner.py');
    const pythonExe = 'C:\\Python\\python.exe';

    const args = [scriptPath, '--auto-sync'];
    if (fechaInicio && fechaFin) {
        args.push('--inicio', fechaInicio.replace(/-/g, ''), '--fin', fechaFin.replace(/-/g, ''));
    }

    pipelineState = {
        isRunning: true,
        version: '2.0.0-ULTRA',
        currentStage: 'sincronizando',
        progress: 10,
        logs: [`[${new Date().toLocaleTimeString()}] 🛡️ Iniciando Auto-Sincronización de integridad en Dashboard...`],
        stats: {},
        error: null,
        startedAt: new Date().toISOString()
    };

    try {
        activeProcess = spawn(pythonExe, args, {
            cwd: path.dirname(scriptPath),
            env: { ...process.env, PYTHONUNBUFFERED: '1' },
            windowsHide: true
        });
    } catch (err) {
        pipelineState.isRunning = false;
        pipelineState.error = err.message;
        return res.status(500).json({ error: 'Error al iniciar sincronización: ' + err.message });
    }

    activeProcess.stdout.on('data', (data) => {
        const lines = data.toString('utf-8').split('\n');
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
                const event = JSON.parse(trimmed);
                if (event.mensaje) {
                    pipelineState.logs.push(`[${event.timestamp || new Date().toLocaleTimeString()}] ${event.mensaje}`);
                }
            } catch (e) {
                pipelineState.logs.push(`[${new Date().toLocaleTimeString()}] ${trimmed}`);
            }
        }
    });

    activeProcess.on('close', (code) => {
        pipelineState.isRunning = false;
        activeProcess = null;
        pipelineState.currentStage = code === 0 ? 'completado' : 'error';
        pipelineState.progress = 100;
        pipelineState.logs.push(`[${new Date().toLocaleTimeString()}] Sincronización finalizada (código ${code}).`);
        saveState(pipelineState);
    });

    res.json({ message: 'Auto-sincronización iniciada', args });
});

// --- HOMOLOGACIÓN MANUAL DE CEDENTES AKROS (SOLO SQLITE LOCAL) ---
function openLocalSqliteRW() {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(DB_PATH)) {
            return reject(new Error('SQLite local no disponible'));
        }
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READWRITE, (err) => {
            if (err) return reject(err);
            resolve(db);
        });
        db.on('error', () => {});
    });
}

const sqlRun = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));

const sqlAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

const sqlGet = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || {}))));

async function ensureHomologacionTable(db) {
    await sqlRun(db, `
        CREATE TABLE IF NOT EXISTS HOMOLOGACION_CEDENTE (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sistema_origen TEXT NOT NULL DEFAULT 'AKROS',
            bd_origen TEXT NOT NULL,
            empresa_origen TEXT NOT NULL DEFAULT '',
            cedente_origen TEXT NOT NULL DEFAULT '',
            cedente_homologado TEXT,
            estado TEXT NOT NULL DEFAULT 'PENDIENTE',
            total_gestiones INTEGER DEFAULT 0,
            ultima_vez_visto INTEGER DEFAULT 0,
            actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(sistema_origen, bd_origen, empresa_origen, cedente_origen)
        )
    `);
    await sqlRun(db, `
        CREATE TABLE IF NOT EXISTS HOMOLOGACION_EJECUTIVO (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre_origen TEXT NOT NULL UNIQUE,
            nombre_canonico TEXT,
            huella_tokens TEXT NOT NULL DEFAULT '',
            metodo TEXT NOT NULL DEFAULT 'AUTO_BAG',
            estado TEXT NOT NULL DEFAULT 'PENDIENTE',
            total_registros INTEGER DEFAULT 0,
            ultima_vez_visto INTEGER DEFAULT 0,
            actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await sqlRun(db, `CREATE INDEX IF NOT EXISTS idx_homolog_ejec_estado ON HOMOLOGACION_EJECUTIVO(estado, huella_tokens)`).catch(() => {});
}

const STOPWORDS_EJECUTIVO_JS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y']);
function limpiarNombreEjecutivo(str) {
    if (!str) return '';
    return String(str)
        .trim()
        .toUpperCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function huellaEjecutivo(str) {
    const limpio = limpiarNombreEjecutivo(str);
    if (!limpio) return '';
    const toks = limpio.split(' ').filter((t) => t && !STOPWORDS_EJECUTIVO_JS.has(t));
    return (toks.length ? toks : limpio.split(' ')).sort().join(' ');
}

router.get('/homologacion', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) {
        return res.json({
            local_only: true,
            items: [],
            cedentes_oficiales: [],
            pendientes_en_gestion: 0
        });
    }
    let db;
    try {
        db = await openLocalSqliteRW();
        await ensureHomologacionTable(db);

        const items = await sqlAll(db, `
            SELECT id, sistema_origen, bd_origen, empresa_origen, cedente_origen,
                   cedente_homologado, estado, total_gestiones, ultima_vez_visto, actualizado_en
            FROM HOMOLOGACION_CEDENTE
            ORDER BY CASE estado WHEN 'PENDIENTE' THEN 0 WHEN 'HOMOLOGADO' THEN 1 ELSE 2 END,
                     total_gestiones DESC, id ASC
        `);

        const empRows = await sqlAll(db, `
            SELECT DISTINCT empresa
            FROM resumen_maestro
            WHERE empresa IS NOT NULL
              AND TRIM(empresa) != ''
              AND UPPER(TRIM(empresa)) NOT IN ('PENDIENTE_HOMOLOGACION', 'IGNORAR_HOMOLOGACION', 'DESCONOCIDO')
            ORDER BY empresa ASC
        `).catch(() => []);

        const pendRow = await sqlGet(db, `
            SELECT COUNT(*) AS cnt
            FROM GESTION
            WHERE NOMBRE_CEDENTE = 'PENDIENTE_HOMOLOGACION'
        `).catch(() => ({ cnt: 0 }));

        const distStats = await sqlGet(db, `
            SELECT
                SUM(CASE WHEN SISTEMA_ORIGEN = 'AKROS' THEN 1 ELSE 0 END) AS akros_total,
                SUM(CASE WHEN COALESCE(SISTEMA_ORIGEN, 'PYME') = 'PYME' THEN 1 ELSE 0 END) AS pyme_total
            FROM GESTION
        `).catch(() => ({ akros_total: 0, pyme_total: 0 }));

        res.json({
            local_only: false,
            items,
            cedentes_oficiales: empRows.map((r) => r.empresa),
            pendientes_en_gestion: Number(pendRow?.cnt || 0),
            akros_total: Number(distStats?.akros_total || 0),
            pyme_total: Number(distStats?.pyme_total || 0)
        });
    } catch (e) {
        console.error('Error listando homologación AKROS:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

router.post('/homologacion', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) {
        return res.status(400).json({ error: 'Solo disponible en entorno local con TOKEM.db.' });
    }
    const body = req.body || {};
    const updates = Array.isArray(body.items) ? body.items : [body];
    if (!updates.length) {
        return res.status(400).json({ error: 'No se recibieron registros para actualizar.' });
    }

    let db;
    try {
        db = await openLocalSqliteRW();
        await ensureHomologacionTable(db);

        let gestionesActualizadas = 0;
        let transcripcionesActualizadas = 0;
        const ymdsAfectados = new Set();
        for (const u of updates) {
            const id = Number(u.id);
            const rawEstado = String(u.estado || '').trim().toUpperCase();
            const cedHom = String(u.cedente_homologado || '').trim().toUpperCase();

            let estado = rawEstado;
            if (!['HOMOLOGADO', 'PENDIENTE', 'IGNORAR'].includes(estado)) {
                estado = cedHom ? 'HOMOLOGADO' : 'PENDIENTE';
            }
            if (estado === 'HOMOLOGADO' && !cedHom) {
                estado = 'PENDIENTE';
            }

            let rowMeta = null;
            if (id > 0) {
                rowMeta = await sqlGet(db, `SELECT * FROM HOMOLOGACION_CEDENTE WHERE id = ?`, [id]);
                if (!rowMeta || !rowMeta.id) continue;
                await sqlRun(
                    db,
                    `UPDATE HOMOLOGACION_CEDENTE
                     SET cedente_homologado = ?, estado = ?, actualizado_en = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [cedHom || null, estado, id]
                );
            } else if (u.bd_origen !== undefined) {
                const bd = String(u.bd_origen || '').trim();
                const empO = String(u.empresa_origen || '').trim().toUpperCase();
                const cedO = String(u.cedente_origen || '').trim().toUpperCase();
                await sqlRun(
                    db,
                    `INSERT INTO HOMOLOGACION_CEDENTE (sistema_origen, bd_origen, empresa_origen, cedente_origen, cedente_homologado, estado, actualizado_en)
                     VALUES ('AKROS', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                     ON CONFLICT(sistema_origen, bd_origen, empresa_origen, cedente_origen) DO UPDATE SET
                        cedente_homologado = excluded.cedente_homologado,
                        estado = excluded.estado,
                        actualizado_en = CURRENT_TIMESTAMP`,
                    [bd, empO, cedO, cedHom || null, estado]
                );
                rowMeta = { bd_origen: bd, empresa_origen: empO, cedente_origen: cedO };
            }

            if (rowMeta) {
                const nuevoNombre =
                    estado === 'HOMOLOGADO'
                        ? cedHom
                        : estado === 'IGNORAR'
                            ? 'IGNORAR_HOMOLOGACION'
                            : 'PENDIENTE_HOMOLOGACION';

                const upd = await sqlRun(
                    db,
                    `UPDATE GESTION
                     SET NOMBRE_CEDENTE = ?, EMPRESA = ?
                     WHERE SISTEMA_ORIGEN = 'AKROS'
                       AND COALESCE(BD_ORIGEN, '') = ?
                       AND COALESCE(EMPRESA_RAW, '') = ?
                       AND COALESCE(CEDENTE_RAW, '') = ?`,
                    [nuevoNombre, nuevoNombre, rowMeta.bd_origen, rowMeta.empresa_origen || '', rowMeta.cedente_origen || '']
                ).catch(() => ({ changes: 0 }));

                gestionesActualizadas += Number(upd?.changes || 0);

                if (estado === 'HOMOLOGADO' && cedHom) {
                    const ymdRows = await sqlAll(
                        db,
                        `SELECT DISTINCT tp.YMD AS ymd
                         FROM TRANSCRIPCION_PROCESADA tp
                         WHERE EXISTS (
                             SELECT 1 FROM GESTION g
                             WHERE g.SISTEMA_ORIGEN = 'AKROS'
                               AND COALESCE(g.BD_ORIGEN, '') = ?
                               AND COALESCE(g.EMPRESA_RAW, '') = ?
                               AND COALESCE(g.CEDENTE_RAW, '') = ?
                               AND g.FECHA_GESTION = tp.YMD
                               AND g.TELEFONO = tp.TELEFONO
                               AND g.COD_TIPO_CONTACTO = tp.[CODIGO CONTACTO]
                               AND g.HORA_GESTION = tp.HORA
                               AND COALESCE(tp.EMPRESA, '') != ?
                         )`,
                        [rowMeta.bd_origen, rowMeta.empresa_origen || '', rowMeta.cedente_origen || '', cedHom]
                    ).catch(() => []);
                    for (const yr of ymdRows) {
                        if (yr?.ymd) ymdsAfectados.add(Number(yr.ymd));
                    }

                    const updT = await sqlRun(
                        db,
                        `UPDATE TRANSCRIPCION
                         SET EMPRESA = ?
                         WHERE EXISTS (
                             SELECT 1 FROM GESTION g
                             WHERE g.SISTEMA_ORIGEN = 'AKROS'
                               AND COALESCE(g.BD_ORIGEN, '') = ?
                               AND COALESCE(g.EMPRESA_RAW, '') = ?
                               AND COALESCE(g.CEDENTE_RAW, '') = ?
                               AND g.FECHA_GESTION = TRANSCRIPCION.FECHA_GESTION
                               AND g.TELEFONO = TRANSCRIPCION.TELEFONO
                               AND g.COD_TIPO_CONTACTO = TRANSCRIPCION.CODIGO_CONTACTO
                               AND g.HORA_GESTION = TRANSCRIPCION.HORA_GESTION
                               AND COALESCE(TRANSCRIPCION.EMPRESA, '') != ?
                         )`,
                        [cedHom, rowMeta.bd_origen, rowMeta.empresa_origen || '', rowMeta.cedente_origen || '', cedHom]
                    ).catch(() => ({ changes: 0 }));

                    const updTP = await sqlRun(
                        db,
                        `UPDATE TRANSCRIPCION_PROCESADA
                         SET EMPRESA = ?
                         WHERE EXISTS (
                             SELECT 1 FROM GESTION g
                             WHERE g.SISTEMA_ORIGEN = 'AKROS'
                               AND COALESCE(g.BD_ORIGEN, '') = ?
                               AND COALESCE(g.EMPRESA_RAW, '') = ?
                               AND COALESCE(g.CEDENTE_RAW, '') = ?
                               AND g.FECHA_GESTION = TRANSCRIPCION_PROCESADA.YMD
                               AND g.TELEFONO = TRANSCRIPCION_PROCESADA.TELEFONO
                               AND g.COD_TIPO_CONTACTO = TRANSCRIPCION_PROCESADA.[CODIGO CONTACTO]
                               AND g.HORA_GESTION = TRANSCRIPCION_PROCESADA.HORA
                               AND COALESCE(TRANSCRIPCION_PROCESADA.EMPRESA, '') != ?
                         )`,
                        [cedHom, rowMeta.bd_origen, rowMeta.empresa_origen || '', rowMeta.cedente_origen || '', cedHom]
                    ).catch(() => ({ changes: 0 }));

                    await sqlRun(
                        db,
                        `UPDATE TRANSCRIPCION_IA
                         SET empresa = (SELECT t.EMPRESA FROM TRANSCRIPCION t WHERE t.rowid = TRANSCRIPCION_IA.rowid_transcripcion)
                         WHERE EXISTS (
                             SELECT 1 FROM TRANSCRIPCION t
                             WHERE t.rowid = TRANSCRIPCION_IA.rowid_transcripcion
                               AND COALESCE(t.EMPRESA, '') != COALESCE(TRANSCRIPCION_IA.empresa, '')
                         )`
                    ).catch(() => ({ changes: 0 }));

                    transcripcionesActualizadas += Math.max(Number(updT?.changes || 0), Number(updTP?.changes || 0));
                }
            }
        }

        let resyncStarted = false;
        if (ymdsAfectados.size > 0 && !pipelineState.isRunning) {
            const sortedYmds = [...ymdsAfectados].sort((a, b) => a - b);
            const minYmd = String(sortedYmds[0]);
            const maxYmd = String(sortedYmds[sortedYmds.length - 1]);
            const scriptPath = path.resolve(__dirname, '..', '..', 'pipeline', 'runner.py');
            const pythonExe = 'C:\\Python\\python.exe';
            try {
                const syncProc = spawn(
                    pythonExe,
                    [scriptPath, '--auto-sync', '--inicio', minYmd, '--fin', maxYmd],
                    { cwd: path.dirname(scriptPath), env: { ...process.env, PYTHONUNBUFFERED: '1' }, windowsHide: true, detached: true, stdio: 'ignore' }
                );
                syncProc.unref();
                resyncStarted = true;
            } catch (_) {}
        }

        res.json({
            ok: true,
            gestiones_actualizadas: gestionesActualizadas,
            transcripciones_actualizadas: transcripcionesActualizadas,
            resync_started: resyncStarted,
            message: `Homologación guardada (${gestionesActualizadas.toLocaleString('es-CL')} gestiones y ${transcripcionesActualizadas.toLocaleString('es-CL')} análisis actualizados${resyncStarted ? '; reconstruyendo Dashboard y Railway en segundo plano' : ''}).`
        });
    } catch (e) {
        console.error('Error guardando homologación AKROS:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

// =========================================================================
// HOMOLOGACIÓN GENERAL DE EJECUTIVOS (Toda la BD: Bag-of-Words + Subconjuntos)
// =========================================================================
router.get('/ejecutivos-homologacion', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) {
        return res.json({
            local_only: true,
            items: [],
            canonicos_oficiales: [],
            resumen: { total: 0, pendientes: 0, homologados: 0, independientes: 0, ejecutivos_unicos: 0 },
        });
    }
    let db;
    try {
        db = await openLocalSqliteRW();
        await ensureHomologacionTable(db);

        const items = await sqlAll(db, `
            SELECT id, nombre_origen, nombre_canonico, huella_tokens, metodo, estado,
                   total_registros, ultima_vez_visto, actualizado_en
            FROM HOMOLOGACION_EJECUTIVO
            ORDER BY CASE estado WHEN 'PENDIENTE' THEN 0 WHEN 'HOMOLOGADO' THEN 1 ELSE 2 END,
                     total_registros DESC, id ASC
        `);

        const canonRows = await sqlAll(db, `
            SELECT DISTINCT nombre_ejecutivo AS nom
            FROM resumen_maestro
            WHERE nombre_ejecutivo IS NOT NULL AND TRIM(nombre_ejecutivo) != ''
            ORDER BY nombre_ejecutivo ASC
        `).catch(() => []);

        const pend = items.filter((r) => r.estado === 'PENDIENTE').length;
        const hom = items.filter((r) => r.estado === 'HOMOLOGADO').length;
        const ind = items.filter((r) => r.estado === 'INDEPENDIENTE').length;

        res.json({
            local_only: false,
            items,
            canonicos_oficiales: canonRows.map((r) => r.nom),
            resumen: {
                total: items.length,
                pendientes: pend,
                homologados: hom,
                independientes: ind,
                ejecutivos_unicos: canonRows.length,
            },
        });
    } catch (e) {
        console.error('Error listando homologación de ejecutivos:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

router.post('/ejecutivos-homologacion', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) {
        return res.status(400).json({ error: 'Solo disponible en entorno local con TOKEM.db.' });
    }
    const body = req.body || {};
    const updates = Array.isArray(body.items) ? body.items : [body];
    if (!updates.length) {
        return res.status(400).json({ error: 'No se recibieron registros para actualizar.' });
    }

    let db;
    try {
        db = await openLocalSqliteRW();
        await ensureHomologacionTable(db);

        let registrosActualizados = 0;
        const ymdsAfectados = new Set();

        for (const u of updates) {
            const id = Number(u.id);
            const rawEstado = String(u.estado || '').trim().toUpperCase();
            const canonLimpio = limpiarNombreEjecutivo(u.nombre_canonico || '');
            let estado = ['HOMOLOGADO', 'PENDIENTE', 'INDEPENDIENTE'].includes(rawEstado)
                ? rawEstado
                : (canonLimpio ? 'HOMOLOGADO' : 'PENDIENTE');
            if (estado === 'HOMOLOGADO' && !canonLimpio) {
                estado = 'PENDIENTE';
            }

            let nombreOrigen = '';
            if (id > 0) {
                const rowMeta = await sqlGet(db, `SELECT * FROM HOMOLOGACION_EJECUTIVO WHERE id = ?`, [id]);
                if (!rowMeta || !rowMeta.id) continue;
                nombreOrigen = String(rowMeta.nombre_origen || '').trim().toUpperCase();
                await sqlRun(
                    db,
                    `UPDATE HOMOLOGACION_EJECUTIVO
                     SET nombre_canonico = ?, estado = ?,
                         metodo = CASE WHEN ? IN ('HOMOLOGADO', 'INDEPENDIENTE') THEN 'MANUAL' ELSE metodo END,
                         actualizado_en = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [canonLimpio || rowMeta.nombre_canonico || null, estado, estado, id]
                );
            } else if (u.nombre_origen) {
                nombreOrigen = String(u.nombre_origen || '').trim().toUpperCase();
                if (!nombreOrigen) continue;
                const huella = huellaEjecutivo(nombreOrigen);
                await sqlRun(
                    db,
                    `INSERT INTO HOMOLOGACION_EJECUTIVO
                        (nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto, actualizado_en)
                     VALUES (?, ?, ?, 'MANUAL', ?, 0, 0, CURRENT_TIMESTAMP)
                     ON CONFLICT(nombre_origen) DO UPDATE SET
                        nombre_canonico = excluded.nombre_canonico,
                        huella_tokens = excluded.huella_tokens,
                        metodo = 'MANUAL',
                        estado = excluded.estado,
                        actualizado_en = CURRENT_TIMESTAMP`,
                    [nombreOrigen, canonLimpio || null, huella, estado]
                );
            }

            if (nombreOrigen && estado === 'HOMOLOGADO' && canonLimpio) {
                const ymdRows = await sqlAll(
                    db,
                    `SELECT DISTINCT YMD AS ymd FROM TRANSCRIPCION_PROCESADA
                     WHERE UPPER(TRIM([NOMBRE EJECUTIVO])) = ?
                     UNION
                     SELECT DISTINCT ymd FROM resumen_maestro
                     WHERE UPPER(TRIM(nombre_ejecutivo)) = ?`,
                    [nombreOrigen, nombreOrigen]
                ).catch(() => []);
                for (const yr of ymdRows) {
                    if (yr?.ymd) ymdsAfectados.add(Number(yr.ymd));
                }

                const rTP = await sqlRun(
                    db,
                    `UPDATE TRANSCRIPCION_PROCESADA SET [NOMBRE EJECUTIVO] = ? WHERE UPPER(TRIM([NOMBRE EJECUTIVO])) = ?`,
                    [canonLimpio, nombreOrigen]
                ).catch(() => ({ changes: 0 }));
                const rT = await sqlRun(
                    db,
                    `UPDATE TRANSCRIPCION SET NOMBRE_EJECUTIVO = ? WHERE UPPER(TRIM(NOMBRE_EJECUTIVO)) = ?`,
                    [canonLimpio, nombreOrigen]
                ).catch(() => ({ changes: 0 }));
                const rIA = await sqlRun(
                    db,
                    `UPDATE TRANSCRIPCION_IA SET nombre_ejecutivo = ? WHERE UPPER(TRIM(nombre_ejecutivo)) = ?`,
                    [canonLimpio, nombreOrigen]
                ).catch(() => ({ changes: 0 }));
                const rG = await sqlRun(
                    db,
                    `UPDATE GESTION SET NOMBRE_GESTOR = ? WHERE UPPER(TRIM(NOMBRE_GESTOR)) = ?`,
                    [canonLimpio, nombreOrigen]
                ).catch(() => ({ changes: 0 }));

                registrosActualizados +=
                    Number(rTP?.changes || 0) +
                    Number(rT?.changes || 0) +
                    Number(rIA?.changes || 0) +
                    Number(rG?.changes || 0);
            }
        }

        let resyncStarted = false;
        if (ymdsAfectados.size > 0 && !pipelineState.isRunning) {
            const sortedYmds = [...ymdsAfectados].sort((a, b) => a - b);
            const minYmd = String(sortedYmds[0]);
            const maxYmd = String(sortedYmds[sortedYmds.length - 1]);
            const scriptPath = path.resolve(__dirname, '..', '..', 'pipeline', 'runner.py');
            const pythonExe = process.platform === 'win32' && fs.existsSync('C:\\Python\\python.exe')
                ? 'C:\\Python\\python.exe'
                : 'python3';
            try {
                const syncProc = spawn(
                    pythonExe,
                    [scriptPath, '--sync-ejecutivos', '--inicio', minYmd, '--fin', maxYmd],
                    { cwd: path.dirname(scriptPath), env: { ...process.env, PYTHONUNBUFFERED: '1' }, windowsHide: true, detached: true, stdio: 'ignore' }
                );
                syncProc.unref();
                resyncStarted = true;
            } catch (_) {}
        }

        res.json({
            ok: true,
            registros_actualizados: registrosActualizados,
            dias_afectados: ymdsAfectados.size,
            resync_started: resyncStarted,
            message: `Regla de ejecutivo guardada (${registrosActualizados.toLocaleString('es-CL')} registros actualizados${resyncStarted ? '; recalculando Dashboard y Railway en segundo plano' : ''}).`,
        });
    } catch (e) {
        console.error('Error guardando homologación de ejecutivos:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (db) db.close();
    }
});

router.post('/ejecutivos-escanear', async (req, res) => {
    if (!fs.existsSync(DB_PATH)) {
        return res.status(400).json({ error: 'Solo disponible en entorno local con TOKEM.db.' });
    }
    if (pipelineState.isRunning) {
        return res.status(409).json({ error: 'Hay un pipeline ejecutándose. Espera a que finalice para escanear.' });
    }
    const scriptPath = path.resolve(__dirname, '..', '..', 'pipeline', 'runner.py');
    const pythonExe = process.platform === 'win32' && fs.existsSync('C:\\Python\\python.exe')
        ? 'C:\\Python\\python.exe'
        : 'python3';

    try {
        await new Promise((resolve, reject) => {
            const proc = spawn(
                pythonExe,
                [scriptPath, '--sync-ejecutivos'],
                { cwd: path.dirname(scriptPath), env: { ...process.env, PYTHONUNBUFFERED: '1' }, windowsHide: true }
            );
            let errOut = '';
            proc.stderr.on('data', (d) => { errOut += d.toString(); });
            proc.on('error', reject);
            proc.on('close', (code) => {
                if (code === 0) resolve();
                else reject(new Error(errOut || `runner.py finalizó con código ${code}`));
            });
        });
        res.json({ ok: true, message: 'Escaneo general de ejecutivos, limpieza y sincronización completados.' });
    } catch (e) {
        console.error('Error escaneando ejecutivos:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
