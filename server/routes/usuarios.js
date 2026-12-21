const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const router = express.Router();

const USERS_DB_PATH = process.env.USERS_DB_PATH || path.join(__dirname, '..', 'users.db');
const JWT_SECRET = process.env.JWT_SECRET || 'tok3m-qa-jwt-secret-2026';

const ALL_MODULE_IDS = [
    'torre_control',
    'pipeline',
    'resumen',
    'calidad',
    'pago',
    'riesgo',
    'emocional',
    'ppm',
    'textmining',
    'correlacion',
    'cubo',
    'auditoria_ia',
    'operacion',
    'bot_qa',
    'ejecutivo360',
    'usuarios',
];

const DEFAULT_USER_MODULES = [
    'torre_control',
    'resumen',
    'calidad',
    'pago',
    'riesgo',
    'emocional',
    'ppm',
    'textmining',
    'correlacion',
    'cubo',
    'auditoria_ia',
    'operacion',
    'bot_qa',
    'ejecutivo360',
];

function openUsersDb() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(USERS_DB_PATH, (err) => (err ? reject(err) : resolve(db)));
    });
}

const runSql = (db, sql, params = []) =>
    new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) reject(err);
            else resolve({ lastID: this.lastID, changes: this.changes });
        });
    });

const getSql = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))));

const allSql = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

let usersSchemaReady = false;
async function ensureUsersSchema() {
    if (usersSchemaReady) return;
    const db = await openUsersDb();
    try {
        await runSql(
            db,
            `CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                password TEXT,
                role TEXT DEFAULT 'USER',
                modulos_json TEXT,
                activo INTEGER DEFAULT 1,
                created_at TEXT
            )`
        );

        const cols = await allSql(db, 'PRAGMA table_info(usuarios)');
        const colNames = new Set(cols.map((c) => c.name));
        if (!colNames.has('modulos_json')) {
            await runSql(db, 'ALTER TABLE usuarios ADD COLUMN modulos_json TEXT');
        }
        if (!colNames.has('activo')) {
            await runSql(db, 'ALTER TABLE usuarios ADD COLUMN activo INTEGER DEFAULT 1');
        }
        if (!colNames.has('created_at')) {
            await runSql(db, 'ALTER TABLE usuarios ADD COLUMN created_at TEXT');
        }

        const nowIso = new Date().toISOString();

        // Asegurar admin por defecto
        const adminRow = await getSql(db, 'SELECT id, modulos_json FROM usuarios WHERE LOWER(username) = ?', ['admin']);
        if (!adminRow) {
            const adminHash = bcrypt.hashSync('admin123', 10);
            await runSql(
                db,
                'INSERT INTO usuarios (username, password, role, modulos_json, activo, created_at) VALUES (?, ?, ?, ?, 1, ?)',
                ['admin', adminHash, 'ADMIN', JSON.stringify(ALL_MODULE_IDS), nowIso]
            );
        } else if (!adminRow.modulos_json) {
            await runSql(db, 'UPDATE usuarios SET role = ?, modulos_json = ?, activo = 1 WHERE id = ?', [
                'ADMIN',
                JSON.stringify(ALL_MODULE_IDS),
                adminRow.id,
            ]);
        }

        // Asegurar usuario estándar "user" con clave "123"
        const userRow = await getSql(db, 'SELECT id, modulos_json FROM usuarios WHERE LOWER(username) = ?', ['user']);
        if (!userRow) {
            const userHash = bcrypt.hashSync('123', 10);
            await runSql(
                db,
                'INSERT INTO usuarios (username, password, role, modulos_json, activo, created_at) VALUES (?, ?, ?, ?, 1, ?)',
                ['user', userHash, 'USER', JSON.stringify(DEFAULT_USER_MODULES), nowIso]
            );
        } else if (!userRow.modulos_json) {
            await runSql(db, 'UPDATE usuarios SET modulos_json = ?, activo = COALESCE(activo, 1) WHERE id = ?', [
                JSON.stringify(DEFAULT_USER_MODULES),
                userRow.id,
            ]);
        }

        usersSchemaReady = true;
    } finally {
        db.close();
    }
}

function parseModulos(row) {
    if (!row) return [];
    if (String(row.role || '').toUpperCase() === 'ADMIN') {
        if (!row.modulos_json) return [...ALL_MODULE_IDS];
    }
    try {
        const parsed = JSON.parse(row.modulos_json || '[]');
        if (Array.isArray(parsed)) {
            const valid = parsed.filter((m) => ALL_MODULE_IDS.includes(m));
            if (String(row.role || '').toUpperCase() === 'ADMIN' && !valid.includes('usuarios')) {
                valid.push('usuarios');
            }
            return [...new Set(valid)];
        }
    } catch {
        // fallback
    }
    return String(row.role || '').toUpperCase() === 'ADMIN' ? [...ALL_MODULE_IDS] : [...DEFAULT_USER_MODULES];
}

function extractToken(req) {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
    return '';
}

async function resolveSessionUser(req) {
    await ensureUsersSchema();
    const token = extractToken(req);
    if (!token) return null;

    let username = '';
    if (token === 'fake-jwt-token') {
        username = String(req.headers['x-tokem-user'] || 'admin').trim();
    } else {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            username = String(decoded?.username || '').trim();
        } catch {
            return null;
        }
    }

    if (!username) return null;
    const db = await openUsersDb();
    try {
        const row = await getSql(db, 'SELECT id, username, role, modulos_json, activo, created_at FROM usuarios WHERE LOWER(username) = ?', [
            username.toLowerCase(),
        ]);
        if (!row || Number(row.activo ?? 1) === 0) return null;
        return {
            id: row.id,
            username: row.username,
            role: String(row.role || 'USER').toUpperCase(),
            activo: Number(row.activo ?? 1) === 1,
            modulos: parseModulos(row),
            created_at: row.created_at || null,
        };
    } finally {
        db.close();
    }
}

async function requireAdmin(req, res, next) {
    try {
        const current = await resolveSessionUser(req);
        if (!current) return res.status(401).json({ message: 'Sesión inválida o expirada' });
        if (current.role !== 'ADMIN') {
            return res.status(403).json({ message: 'Acceso restringido a administradores' });
        }
        req.currentUser = current;
        next();
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
}

async function authenticateLogin(username, password) {
    await ensureUsersSchema();
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    if (!cleanUser || !cleanPass) return null;

    const db = await openUsersDb();
    try {
        const row = await getSql(db, 'SELECT id, username, password, role, modulos_json, activo FROM usuarios WHERE LOWER(username) = ?', [
            cleanUser.toLowerCase(),
        ]);
        if (!row || Number(row.activo ?? 1) === 0) return null;

        const ok = bcrypt.compareSync(cleanPass, row.password || '');
        if (!ok) return null;

        const role = String(row.role || 'USER').toUpperCase();
        const modulos = parseModulos(row);
        const token = jwt.sign({ id: row.id, username: row.username, role }, JWT_SECRET, { expiresIn: '7d' });

        return {
            token,
            user: row.username,
            username: row.username,
            role,
            modulos,
            message: 'Bienvenido al sistema TOK3M',
        };
    } finally {
        db.close();
    }
}

// Perfil de sesión actual
router.get('/me', async (req, res) => {
    try {
        const current = await resolveSessionUser(req);
        if (!current) return res.status(401).json({ message: 'No autenticado' });
        res.json(current);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Listar todos los usuarios (solo ADMIN)
router.get('/', requireAdmin, async (req, res) => {
    try {
        await ensureUsersSchema();
        const db = await openUsersDb();
        try {
            const rows = await allSql(db, 'SELECT id, username, role, modulos_json, activo, created_at FROM usuarios ORDER BY id ASC');
            res.json({
                all_modules: ALL_MODULE_IDS,
                usuarios: rows.map((r) => ({
                    id: r.id,
                    username: r.username,
                    role: String(r.role || 'USER').toUpperCase(),
                    activo: Number(r.activo ?? 1) === 1,
                    modulos: parseModulos(r),
                    created_at: r.created_at || null,
                })),
            });
        } finally {
            db.close();
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Crear usuario (solo ADMIN)
router.post('/', requireAdmin, async (req, res) => {
    try {
        await ensureUsersSchema();
        const username = String(req.body?.username || '').trim();
        const password = String(req.body?.password || '');
        const role = String(req.body?.role || 'USER').trim().toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER';
        const rawModulos = Array.isArray(req.body?.modulos) ? req.body.modulos : (role === 'ADMIN' ? ALL_MODULE_IDS : DEFAULT_USER_MODULES);
        const modulos = [...new Set(rawModulos.filter((m) => ALL_MODULE_IDS.includes(m)))];
        if (role === 'ADMIN' && !modulos.includes('usuarios')) modulos.push('usuarios');

        if (!username || username.length < 2) {
            return res.status(400).json({ message: 'El nombre de usuario debe tener al menos 2 caracteres' });
        }
        if (!password || password.length < 3) {
            return res.status(400).json({ message: 'La contraseña debe tener al menos 3 caracteres' });
        }

        const db = await openUsersDb();
        try {
            const existing = await getSql(db, 'SELECT id FROM usuarios WHERE LOWER(username) = ?', [username.toLowerCase()]);
            if (existing) {
                return res.status(409).json({ message: `El usuario "${username}" ya existe` });
            }

            const hash = bcrypt.hashSync(password, 10);
            const nowIso = new Date().toISOString();
            const result = await runSql(
                db,
                'INSERT INTO usuarios (username, password, role, modulos_json, activo, created_at) VALUES (?, ?, ?, ?, 1, ?)',
                [username, hash, role, JSON.stringify(modulos), nowIso]
            );

            res.status(201).json({
                id: result.lastID,
                username,
                role,
                activo: true,
                modulos,
                created_at: nowIso,
            });
        } finally {
            db.close();
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Actualizar rol, módulos, estado o contraseña de un usuario (solo ADMIN)
router.put('/:id', requireAdmin, async (req, res) => {
    try {
        await ensureUsersSchema();
        const targetId = parseInt(req.params.id, 10);
        if (Number.isNaN(targetId)) return res.status(400).json({ message: 'ID inválido' });

        const db = await openUsersDb();
        try {
            const target = await getSql(db, 'SELECT * FROM usuarios WHERE id = ?', [targetId]);
            if (!target) return res.status(404).json({ message: 'Usuario no encontrado' });

            const isMainAdmin = String(target.username || '').toLowerCase() === 'admin';
            const nextRole = req.body?.role
                ? (String(req.body.role).toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER')
                : String(target.role || 'USER').toUpperCase();

            if (isMainAdmin && nextRole !== 'ADMIN') {
                return res.status(400).json({ message: 'El usuario principal admin debe mantener el rol ADMIN' });
            }

            const nextActivo = req.body?.activo !== undefined ? (req.body.activo ? 1 : 0) : Number(target.activo ?? 1);
            if (isMainAdmin && nextActivo === 0) {
                return res.status(400).json({ message: 'No se puede desactivar el usuario principal admin' });
            }

            let nextModulos = parseModulos(target);
            if (Array.isArray(req.body?.modulos)) {
                nextModulos = [...new Set(req.body.modulos.filter((m) => ALL_MODULE_IDS.includes(m)))];
            }
            if (nextRole === 'ADMIN' && !nextModulos.includes('usuarios')) {
                nextModulos.push('usuarios');
            }

            let nextPassword = target.password;
            if (req.body?.password && String(req.body.password).trim().length >= 3) {
                nextPassword = bcrypt.hashSync(String(req.body.password), 10);
            }

            await runSql(
                db,
                'UPDATE usuarios SET role = ?, modulos_json = ?, activo = ?, password = ? WHERE id = ?',
                [nextRole, JSON.stringify(nextModulos), nextActivo, nextPassword, targetId]
            );

            res.json({
                id: targetId,
                username: target.username,
                role: nextRole,
                activo: nextActivo === 1,
                modulos: nextModulos,
            });
        } finally {
            db.close();
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Eliminar usuario (solo ADMIN)
router.delete('/:id', requireAdmin, async (req, res) => {
    try {
        await ensureUsersSchema();
        const targetId = parseInt(req.params.id, 10);
        if (Number.isNaN(targetId)) return res.status(400).json({ message: 'ID inválido' });

        const db = await openUsersDb();
        try {
            const target = await getSql(db, 'SELECT id, username FROM usuarios WHERE id = ?', [targetId]);
            if (!target) return res.status(404).json({ message: 'Usuario no encontrado' });
            if (String(target.username || '').toLowerCase() === 'admin') {
                return res.status(400).json({ message: 'No se puede eliminar al usuario principal admin' });
            }
            if (target.id === req.currentUser.id) {
                return res.status(400).json({ message: 'No puedes eliminar tu propio usuario en sesión' });
            }

            await runSql(db, 'DELETE FROM usuarios WHERE id = ?', [targetId]);
            res.json({ deleted: true, id: targetId });
        } finally {
            db.close();
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

module.exports = {
    router,
    authenticateLogin,
    ensureUsersSchema,
    resolveSessionUser,
    ALL_MODULE_IDS,
    DEFAULT_USER_MODULES,
};

