const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const DATA_FILE = path.join(__dirname, '..', 'operacion_data.json');
const SCRIPT_PATH = path.join(__dirname, '..', '..', 'pipeline', 'calcular_operacion.py');

// GET /api/operacion/resumen - Retorna el resumen consolidado mensual y global
router.get('/resumen', (req, res) => {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            return res.status(404).json({ error: 'Datos operativos no calculados aún.' });
        }
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const data = JSON.parse(raw);
        return res.json(data);
    } catch (err) {
        console.error('Error leyendo operacion_data.json:', err);
        return res.status(500).json({ error: 'Error interno leyendo métricas operativas.' });
    }
});

// POST /api/operacion/refresh - Recalcula en segundo plano las métricas operativas
router.post('/refresh', (req, res) => {
    try {
        const pythonExe = process.platform === 'win32' ? 'C:\\Python\\python.exe' : 'python3';
        const pyProc = spawn(pythonExe, [SCRIPT_PATH], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true
        });
        pyProc.unref();

        return res.json({ 
            success: true, 
            message: 'Recálculo operativo lanzado en segundo plano con acceso Read-Only.' 
        });
    } catch (err) {
        console.error('Error lanzando recálculo operativo:', err);
        return res.status(500).json({ error: 'Error al lanzar el recálculo.' });
    }
});

module.exports = router;
