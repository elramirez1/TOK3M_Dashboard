#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ejecutor masivo de scoring QA y actualización de Dashboard
Procesa todos los días que tienen transcripciones brutas pero carecen de scoring.
"""

import os
import sys
import time
import sqlite3

# Configurar stdout con autoflush
sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)

from runner import (
    get_db_connection,
    etapa_analisis_variables,
    etapa_actualizar_resumen,
    auto_sanar_y_sincronizar_dashboard
)
from calcular_operacion import calcular_resumen_operativo

def main():
    print("="*70)
    print("🚀 INICIANDO AUDITORÍA Y SCORING MASIVO PARA LLAMADAS PENDIENTES")
    print("="*70)

    conn = get_db_connection()
    cur = conn.cursor()

    # 1. Obtener días y conteos
    cur.execute("SELECT cast(FECHA_GESTION as int), count(*) FROM TRANSCRIPCION GROUP BY 1")
    trans_por_dia = {r[0]: r[1] for r in cur.fetchall() if r[0] and r[0] > 20000000}

    cur.execute("SELECT cast(YMD as int), count(*) FROM TRANSCRIPCION_PROCESADA GROUP BY 1")
    proc_por_dia = {r[0]: r[1] for r in cur.fetchall() if r[0] and r[0] > 20000000}
    conn.close()

    # Días pendientes ordenados cronológicamente
    pendientes = []
    for dia, c_trans in sorted(trans_por_dia.items()):
        c_proc = proc_por_dia.get(dia, 0)
        if c_proc < c_trans:
            pendientes.append((dia, c_trans, c_proc, c_trans - c_proc))

    total_dias = len(pendientes)
    total_llamadas = sum(x[3] for x in pendientes)

    print(f"📊 Días pendientes detectados: {total_dias}")
    print(f"📞 Total llamadas por auditar y evaluar: {total_llamadas:,}\n")

    if total_dias == 0:
        print("✅ ¡Todas las llamadas ya tienen su scoring al día!")
        calcular_resumen_operativo()
        return

    t0_global = time.perf_counter()
    procesadas_acum = 0

    stats = {
        "gestiones": 0,
        "grabaciones": 0,
        "matches": 0,
        "transcripciones": 0,
        "analizadas": 0,
        "calidad_promedio": "0%"
    }

    # Procesar día a día
    for idx, (dia, c_trans, c_proc, diff) in enumerate(pendientes, 1):
        t0_dia = time.perf_counter()
        print(f"[{idx}/{total_dias}] Procesando día {dia} (Transcritas: {c_trans:,} | Actual en QA: {c_proc:,} | Faltan: {diff:,})...")
        
        try:
            # Etapa 5: Scoring
            etapa_analisis_variables(dia, dia, stats)
            # Etapa 6: Dashboard
            etapa_actualizar_resumen(dia, dia, stats)

            t_dia = time.perf_counter() - t0_dia
            procesadas_acum += diff
            t_transcurrido = time.perf_counter() - t0_global
            tasa_global = procesadas_acum / max(0.001, t_transcurrido)
            restantes = total_llamadas - procesadas_acum
            eta_seg = restantes / max(0.001, tasa_global)
            
            eta_str = f"{int(eta_seg//60)}m {int(eta_seg%60)}s" if eta_seg < 3600 else f"{int(eta_seg//3600)}h {int((eta_seg%3600)//60)}m"

            print(f"  ✓ Día {dia} finalizado en {t_dia:.1f}s | Tasa: {diff/max(0.001, t_dia):.1f} llam/s | ETA restante: {eta_str}")
        except Exception as e:
            print(f"  ❌ Error en día {dia}: {e}")

    t_total = time.perf_counter() - t0_global
    print("\n" + "="*70)
    print(f"🎉 SCORING MASIVO COMPLETADO EN {t_total/60:.1f} MINUTOS ({t_total:.1f}s)")
    print(f"📈 Total llamadas procesadas: {procesadas_acum:,} a {procesadas_acum/max(0.001, t_total):.1f} llamadas/segundo")
    print("="*70)

    # Actualizar módulo de operación consolidado
    print("\nActualizando métricas consolidadas en módulo de Operación...")
    try:
        calcular_resumen_operativo()
        print("✅ Módulo de Operación y Dashboards 100% actualizados.")
    except Exception as e:
        print(f"Aviso actualizando operacion: {e}")

if __name__ == '__main__':
    main()
