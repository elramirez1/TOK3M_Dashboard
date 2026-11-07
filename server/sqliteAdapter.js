const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const DEFAULT_DB_PATH = 'C:/Users/akros/Documents/Tok3m/database/TOKEM.db';
const DB_PATH = process.env.SQLITE_DB_PATH || DEFAULT_DB_PATH;

class SqliteAdapter {
    constructor() {
        this.db = null;
        this.ready = false;
        if (this.isAvailable()) {
            this.init();
        }
    }

    isAvailable() {
        try {
            return fs.existsSync(DB_PATH);
        } catch {
            return false;
        }
    }

    init() {
        try {
            this.db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READWRITE, (err) => {
                if (err) {
                    console.error('❌ Error conectando a SQLite local:', err.message);
                    this.ready = false;
                } else {
                    console.log(`✅ CONECTADO EXITOSAMENTE A BBDD LOCAL SQLITE: ${DB_PATH}`);
                    this.ready = true;
                    this.ensureTables();
                }
            });
        } catch (e) {
            console.error('❌ Excepción al inicializar SQLite:', e.message);
            this.ready = false;
        }
    }

    ensureTables() {
        if (!this.db) return;
        this.db.run('CREATE TABLE IF NOT EXISTS RESUMEN_TEXTMINING (palabra TEXT, conteo INTEGER)', () => {});
    }

    translateSqlAndParams(sql, originalParams) {
        let s = sql;
        // 1. Heatmap date formatting
        s = s.replace(/TO_CHAR\s*\(\s*TO_DATE\s*\(\s*NULLIF\s*\(\s*ymd\s*,\s*0\s*\)::text\s*,\s*'YYYYMMDD'\s*\)\s*,\s*'YYYY-MM-DD'\s*\)/gi,
            "substr(cast(ymd as text), 1, 4) || '-' || substr(cast(ymd as text), 5, 2) || '-' || substr(cast(ymd as text), 7, 2)");
        
        // 2. Remove public schema prefix
        s = s.replace(/public\./gi, '');
        
        // 3. Float division cast
        s = s.replace(/::float/gi, ' * 1.0').replace(/::(text|bigint|int|double precision|numeric)/gi, '');
        
        // 4. PostgreSQL array comparisons: ANY(string_to_array('a,b', ','))
        s = s.replace(/=\s*ANY\s*\(\s*string_to_array\s*\(\s*'([^']*)'\s*,\s*','\s*\)\s*\)/gi, (m, val) => {
            const items = val.split(',').filter(Boolean).map(x => "'" + x.replace(/'/g, "''") + "'").join(',');
            return items ? 'IN (' + items + ')' : '= ""';
        });
        
        // 5. Handle parameterized arrays: ANY($N)
        let paramsToUse = [];
        if (originalParams && originalParams.length > 0) {
            s = s.replace(/=\s*ANY\s*\(\s*\$(\d+)\s*\)/gi, (m, idx) => {
                const arr = originalParams[parseInt(idx) - 1];
                if (Array.isArray(arr)) {
                    return 'IN (' + arr.map(x => "'" + String(x).replace(/'/g, "''") + "'").join(',') + ')';
                }
                return '= ' + arr;
            });

            // Replace remaining $1, $2 with ?
            s = s.replace(/\$(\d+)/g, (m, idx) => {
                paramsToUse.push(originalParams[parseInt(idx) - 1]);
                return '?';
            });
        }

        return { sql: s, params: paramsToUse };
    }

    async query(sql, params) {
        if (!this.ready || !this.db) {
            throw new Error('SQLite local no está disponible.');
        }

        const { sql: translatedSql, params: translatedParams } = this.translateSqlAndParams(sql, params);

        return new Promise((resolve, reject) => {
            this.db.all(translatedSql, translatedParams, (err, rows) => {
                if (err) {
                    console.error('❌ Error ejecutando consulta SQLite:', err.message);
                    console.error('SQL traducido:', translatedSql);
                    console.error('Parámetros:', translatedParams);
                    return reject(err);
                }
                resolve({ rows: rows || [] });
            });
        });
    }
}

module.exports = new SqliteAdapter();
