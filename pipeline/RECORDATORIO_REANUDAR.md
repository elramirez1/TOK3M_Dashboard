# 📌 RECORDATORIO DE REANUDACIÓN - PIPELINE TOK3M

Este archivo guarda el estado exacto donde quedó el sistema tras el apagado térmico, para reanudarlo cuando digas:
> *"Quiero continuar con el pipeline"*

---

## 1. Dónde quedamos exactamente
- **Audios pendientes de transcripción:** 24.374 archivos en `C:\Users\akros\Documents\Audios` (período Julio - Agosto 2026 y remanentes de Junio).
- **Llamadas transcritas pendientes de Scoring QA:** 71.596 llamadas ya en `TRANSCRIPCION` listas para ser evaluadas en `TRANSCRIPCION_PROCESADA`.
- **Servidores web:** Operando en `http://localhost:5173/` (Frontend) y `http://localhost:8000/` (Backend).

---

## 2. Instrucciones para reanudar

### Si queremos terminar la transcripción (Whisper Turbo):
1. Ir al Dashboard Web: http://localhost:5173/ -> Menú **Pipeline**.
2. **DESMARCAR:** Cargar Gestiones, Descarga y Match (ya están listas en SQLite y evitamos el timeout a SQL Server Invercard).
3. **MARCAR:** Transcripción, Análisis (Scoring QA) y Resumen.
4. **Recomendación térmica:** Ejecutar por bloques de 15 días (ej. 2026-07-01 a 2026-07-15) en vez de los dos meses juntos para proteger el PC de temperaturas altas.

### Si queremos scoring inmediato de lo ya transcrito (sin usar GPU):
Ejecutar en terminal:
```bash
python TOK3M_Dashboard/pipeline/ejecutar_scoring_completo.py
```

