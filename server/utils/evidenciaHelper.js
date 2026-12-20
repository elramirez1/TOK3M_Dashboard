const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = process.env.SQLITE_DB_PATH || 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';

const queryAll = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))));

const queryGet = (db, sql, params = []) =>
    new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || {}))));

function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toAccentInsensitivePattern(term) {
    const map = {
        a: '[aáàäâ]',
        e: '[eéèëê]',
        i: '[iíìïî]',
        o: '[oóòöô]',
        u: '[uúùüû]',
        n: '[nñ]',
    };
    return escapeRegex(String(term).trim().toLowerCase())
        .split('')
        .map((ch) => map[ch] || ch)
        .join('')
        .replace(/\\ /g, '\\s+');
}

function findMatchedTerms(text, keywords = []) {
    if (!text || !keywords.length) return [];
    const found = [];
    const seen = new Set();
    for (const kw of keywords) {
        const clean = String(kw || '').trim();
        if (!clean || seen.has(clean)) continue;
        const pat = toAccentInsensitivePattern(clean);
        const re = new RegExp(`(?:^|[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ])(${pat})(?=$|[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ])`, 'i');
        if (re.test(text)) {
            seen.add(clean);
            found.push(clean);
        }
    }
    return found;
}

/**
 * Consulta casos reales en TRANSCRIPCION_PROCESADA + TRANSCRIPCION que dispararon una alerta o motivo.
 */
async function fetchEvidenciaCasos({
    reqQuery = {},
    conditionSql,
    excludeCi = false,
    defaultLimit = 60,
    flagDefs = [],
    selectedTipo = 'FINAL',
    matchZero = false,
}) {
    if (!fs.existsSync(DB_PATH)) {
        return { total: 0, limit: defaultLimit, casos: [], note: 'Solo disponible con SQLite local.' };
    }

    const { inicio, fin, empresas, ejecutivos, contactos, search } = reqQuery;
    const limit = Math.min(1000, Math.max(10, parseInt(reqQuery.limit || defaultLimit, 10) || defaultLimit));

    const whereParts = [`(${conditionSql})`];
    const params = [];

    if (inicio && fin && inicio !== '' && fin !== '') {
        const i = parseInt(String(inicio).replace(/-/g, ''), 10);
        const fFin = parseInt(String(fin).replace(/-/g, ''), 10);
        if (!Number.isNaN(i) && !Number.isNaN(fFin)) {
            whereParts.push('tp.YMD BETWEEN ? AND ?');
            params.push(i, fFin);
        }
    }

    if (empresas && empresas !== 'null' && empresas !== '') {
        const arr = String(empresas).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            whereParts.push(`tp.EMPRESA IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }

    if (ejecutivos && ejecutivos !== 'null' && ejecutivos !== '') {
        const arr = String(ejecutivos).split(',').map((s) => s.trim()).filter(Boolean);
        if (arr.length) {
            whereParts.push(`tp.[NOMBRE EJECUTIVO] IN (${arr.map(() => '?').join(',')})`);
            params.push(...arr);
        }
    }

    const rawCont = contactos && contactos !== 'null' && contactos !== ''
        ? String(contactos).split(',').map((s) => s.trim().toUpperCase()).filter((c) => c && (!excludeCi || c !== 'CI'))
        : [];
    if (rawCont.length > 0) {
        whereParts.push(`tp.[CODIGO CONTACTO] IN (${rawCont.map(() => '?').join(',')})`);
        params.push(...rawCont);
    } else if (excludeCi) {
        whereParts.push(`tp.[CODIGO CONTACTO] IN ('CD', 'CP')`);
    }

    if (search && String(search).trim()) {
        const term = `%${String(search).trim()}%`;
        whereParts.push(`(CAST(tp.TELEFONO AS TEXT) LIKE ? OR tp.[RUT CLIENTE] LIKE ? OR tp.[NOMBRE EJECUTIVO] LIKE ? OR COALESCE(t.TRANSCRIPCION, '') LIKE ?)`);
        params.push(term, term, term, term);
    }

    const whereSql = `WHERE ${whereParts.join(' AND ')}`;

    const db = await new Promise((resolve, reject) => {
        const conn = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => (err ? reject(err) : resolve(conn)));
    });

    try {
        const joinClause = `
            FROM TRANSCRIPCION_PROCESADA tp
            LEFT JOIN TRANSCRIPCION t
                ON t.FECHA_GESTION = tp.YMD
               AND t.TELEFONO = tp.TELEFONO
               AND t.CODIGO_CONTACTO = tp.[CODIGO CONTACTO]
               AND t.HORA_GESTION = tp.[HORA GESTION]
        `;

        const countSql = `SELECT COUNT(*) as total ${joinClause} ${whereSql}`;
        const extraFlagCols = flagDefs.map((d, idx) => `, COALESCE(tp.[${d.col}], 0) as __flag_${idx}`).join('\n');

        const rowsSql = `
            SELECT
                tp.YMD as fecha,
                tp.[HORA GESTION] as hora,
                tp.[RUT CLIENTE] as rut,
                tp.TELEFONO as telefono,
                tp.[NOMBRE EJECUTIVO] as ejecutivo,
                tp.EMPRESA as empresa,
                tp.[CODIGO CONTACTO] as contacto,
                COALESCE(tp.DUR, 0) as duracion,
                ROUND(COALESCE(tp.EVALUACION, 0) * 100.0, 1) as evaluacion,
                COALESCE(tp.PPM, 0) as ppm,
                COALESCE(t.TRANSCRIPCION, '') as transcripcion
                ${extraFlagCols}
            ${joinClause}
            ${whereSql}
            ORDER BY tp.YMD DESC, tp.rowid DESC
            LIMIT ?
        `;

        const [countRow, rawCasos] = await Promise.all([
            queryGet(db, countSql, params),
            queryAll(db, rowsSql, [...params, limit]),
        ]);

        const normSel = String(selectedTipo || 'FINAL').trim().toUpperCase();
        const casos = rawCasos.map((r) => {
            const banderas = [];
            const termSet = new Set();

            flagDefs.forEach((def, idx) => {
                const rawVal = r[`__flag_${idx}`];
                delete r[`__flag_${idx}`];

                if (matchZero) {
                    const isZero = Number(rawVal ?? 0) === 0;
                    const contactoOk = !def.appliesTo || def.appliesTo.includes(String(r.contacto || '').toUpperCase());
                    const empresaOk = !def.excludedEmpresas || !def.excludedEmpresas.has(String(r.empresa || ''));
                    if (!isZero || !contactoOk || !empresaOk) return;

                    const isSelected = normSel === 'FINAL'
                        || def.code === normSel
                        || def.col === normSel
                        || def.phase === normSel
                        || def.aliases?.includes(normSel);
                    if (!isSelected) return;

                    banderas.push({
                        codigo: def.code,
                        nombre: def.label,
                        regla: def.rule || '',
                        terminos: [],
                    });
                    return;
                }

                const active = Number(rawVal || 0) > 0;
                if (!active) return;

                const isSelected = normSel === 'FINAL' || def.code === normSel || def.col === normSel || def.aliases?.includes(normSel);
                if (!isSelected) return;

                const terminos = findMatchedTerms(r.transcripcion, def.keywords || []);
                terminos.forEach((t) => termSet.add(t));
                banderas.push({
                    codigo: def.code,
                    nombre: def.label,
                    regla: def.rule || '',
                    terminos,
                });
            });

            return {
                ...r,
                banderas,
                terminos_resaltar: Array.from(termSet),
            };
        });

        return {
            total: Number(countRow.total || 0),
            limit,
            casos,
        };
    } finally {
        db.close();
    }
}

module.exports = { fetchEvidenciaCasos };
