#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Recálculo Masivo 2026 — Motor Híbrido v2.4 (Capas 1 + 2 CPU + Embudo de Corte + Dashboard)
Procesa todos los meses de 2026 (Enero a Diciembre) mes a mes sin usar GPU.
"""

import os
import sys
import time
import json
import sqlite3
from datetime import datetime

sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from runner import (
    get_db_connection,
    etapa_analisis_variables,
    etapa_actualizar_resumen,
)
from calcular_operacion import calcular_resumen_operativo

STATE_FILE = os.path.join(os.path.dirname(SCRIPT_DIR), 'server', 'pipeline_state.json')


def update_state(is_running, stage, progress, log_msg=None, stats=None):
    try:
        data = {}
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
        data['isRunning'] = is_running
        data['version'] = '2.4.0-HYBRID-3LAYER-CPU-IA'
        data['currentStage'] = stage
        data['progress'] = progress
        if stats:
            data['stats'] = {**data.get('stats', {}), **stats}
        if 'logs' not in data:
            data['logs'] = []
        if log_msg:
            ts = datetime.now().strftime("%H:%M:%S")
            data['logs'].append(f"[{ts}] {log_msg}")
            if len(data['logs']) > 500:
                data['logs'] = data['logs'][-500:]
        with open(STATE_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
    except Exception:
        pass


def main():
    t0_all = time.perf_counter()
    conn = get_db_connection()
    meses = conn.execute("""
        SELECT FECHA_GESTION / 100 as mes, MIN(FECHA_GESTION), MAX(FECHA_GESTION), COUNT(*)
        FROM TRANSCRIPCION
        WHERE FECHA_GESTION BETWEEN 20260101 AND 20261231
        GROUP BY mes
        ORDER BY mes ASC
    """).fetchall()
    conn.close()

    total_llamadas = sum(m[3] for m in meses)
    print(f"=== RECALCULO 2026 v2.4 (CAPAS 1+2 CPU + EMBUDO CORTE) ===")
    print(f"Meses a procesar: {len(meses)} | Total llamadas: {total_llamadas:,}")
    update_state(True, 'analisis', 5, f"🚀 Iniciando recálculo masivo 2026 v2.4 ({total_llamadas:,} llamadas en {len(meses)} meses, 100% CPU)...")

    acum = 0
    stats = {"analizadas": 0, "calidad_promedio": "0%"}

    for idx, (mes, d_ini, d_fin, cnt) in enumerate(meses, 1):
        t0_m = time.perf_counter()
        pct = int(5 + ((idx - 1) / len(meses)) * 88)
        msg_ini = f"[{idx}/{len(meses)}] Mes {mes} ({d_ini}-{d_fin}): {cnt:,} llamadas..."
        print(msg_ini)
        update_state(True, 'analisis', pct, msg_ini, stats)

        n_an, cal = etapa_analisis_variables(d_ini, d_fin, stats)
        etapa_actualizar_resumen(d_ini, d_fin, stats)

        dt_m = time.perf_counter() - t0_m
        acum += n_an
        dt_tot = time.perf_counter() - t0_all
        rate = acum / max(0.001, dt_tot)
        eta_s = (total_llamadas - acum) / max(0.001, rate)
        eta_str = f"{int(eta_s//60)}m {int(eta_s%60)}s"
        msg_fin = f"  ✓ Mes {mes} OK en {dt_m:.1f}s ({n_an:,} llam | Calidad: {cal}% | Ritmo global: {rate:.0f} llam/s | ETA: {eta_str})"
        print(msg_fin)
        update_state(True, 'resumen', int(5 + (idx / len(meses)) * 88), msg_fin, {"analizadas": acum, "calidad_promedio": f"{cal}%"})

    print("\nActualizando operacion_data.json...")
    update_state(True, 'operacion', 96, "Actualizando operacion_data.json consolidado...")
    calcular_resumen_operativo()

    dt_final = time.perf_counter() - t0_all
    msg_done = f"🎉 Recálculo 2026 v2.4 COMPLETADO en {dt_final/60:.1f} min ({acum:,} llamadas a {acum/max(0.001, dt_final):.0f} llam/s, 0% GPU)."
    print("\n" + msg_done)
    update_state(False, 'completado', 100, msg_done, {"analizadas": acum})


if __name__ == "__main__":
    main()

