const express = require('express');
const router = express.Router();

router.get('/graficos', async (req, res) => {
    const pool = req.app.get('pool');
    const { inicio, fin, empresas, ejecutivos, contactos } = req.query;
    let filters = [];

    // Usamos comillas dobles en los nombres de las columnas para evitar errores de case-sensitivity en Railway
    if (inicio && fin) filters.push(`"ymd" BETWEEN ${inicio.replace(/-/g, '')} AND ${fin.replace(/-/g, '')}`);
    if (empresas) filters.push(`"empresa" = ANY(string_to_array('${empresas}', ','))`);
    if (ejecutivos) filters.push(`"nombre_ejecutivo" = ANY(string_to_array('${ejecutivos}', ','))`);
    if (contactos) filters.push(`"codigo_contacto" = ANY(string_to_array('${contactos}', ','))`);

    const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';

    try {
        const [dia, eje, emp, con] = await Promise.all([
            pool.query(`SELECT "ymd" as "FECHA", SUM("total_gestiones") as "cantidad" FROM "resumen_maestro" ${where} GROUP BY "ymd" ORDER BY "ymd" ASC`),
            pool.query(`SELECT "nombre_ejecutivo" as "NOMBRE_EJECUTIVO", SUM("total_gestiones") as "cantidad" FROM "resumen_maestro" ${where} GROUP BY "nombre_ejecutivo" ORDER BY "cantidad" DESC`),
            pool.query(`SELECT "empresa" as "EMPRESA", SUM("total_gestiones") as "cantidad" FROM "resumen_maestro" ${where} GROUP BY "empresa" ORDER BY "cantidad" DESC`),
            pool.query(`SELECT "codigo_contacto" as "CODIGO_CONTACTO", SUM("total_gestiones") as "cantidad" FROM "resumen_maestro" ${where} GROUP BY "codigo_contacto" ORDER BY "cantidad" DESC`)
        ]);

        const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

        // Enriquecer y formatear fechas ligeras
        const por_dia = (dia.rows || []).map(r => {
            const rawYmd = String(r.FECHA || '');
            let fecha_fmt = rawYmd;
            let fecha_corta = rawYmd;
            if (rawYmd.length === 8) {
                const y = rawYmd.substring(0, 4);
                const m = parseInt(rawYmd.substring(4, 6), 10);
                const d = rawYmd.substring(6, 8);
                fecha_fmt = `${y}-${String(m).padStart(2, '0')}-${d}`;
                fecha_corta = `${d} ${mesesCortos[m - 1] || ''}`;
            }
            return {
                ...r,
                FECHA: rawYmd,
                fecha_fmt,
                fecha_corta,
                cantidad: Number(r.cantidad || 0)
            };
        });

        const total_gestiones = por_dia.reduce((acc, c) => acc + c.cantidad, 0);
        const dias_count = por_dia.length;
        const promedio_diario = dias_count > 0 ? Math.round(total_gestiones / dias_count) : 0;
        
        let dia_pico = { fecha: '--', cantidad: 0 };
        por_dia.forEach(d => {
            if (d.cantidad > dia_pico.cantidad) {
                dia_pico = { fecha: d.fecha_corta || d.fecha_fmt, cantidad: d.cantidad };
            }
        });

        // Contactabilidad
        let total_contactados = 0;
        (con.rows || []).forEach(c => {
            const cod = String(c.CODIGO_CONTACTO || '').toUpperCase();
            if (cod === 'CD' || cod === 'CI' || cod === 'CP') {
                total_contactados += Number(c.cantidad || 0);
            }
        });
        const tasa_contactabilidad = total_gestiones > 0 ? ((total_contactados / total_gestiones) * 100).toFixed(1) : '0.0';

        res.json({ 
            por_dia, 
            por_ejecutivo: eje.rows || [], 
            por_empresa: emp.rows || [], 
            por_contacto: con.rows || [],
            kpis: {
                total_gestiones,
                promedio_diario,
                dia_pico,
                tasa_contactabilidad: `${tasa_contactabilidad}%`,
                total_ejecutivos: (eje.rows || []).length,
                total_empresas: (emp.rows || []).length
            }
        });
    } catch (e) { 
        console.error("Error detallado en router resumen:", e.message);
        res.status(500).json({ error: e.message }); 
    }
});

module.exports = router;