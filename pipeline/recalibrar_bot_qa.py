#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RECALIBRACIÓN RÁPIDA DE BOT_QA.db EN BASE A CALIBRACIÓN OPERATIVA & ASTERISK REAL
Aplica auditar_llamada() actualizada sobre las 22.460 llamadas ya transcritas.
Tarda ~1 segundo en pura memoria SQLite.
"""

import sqlite3
import time
from bot_qa_engine import auditar_llamada, DB_PATH

def recalibrar():
    t0 = time.perf_counter()
    conn = sqlite3.connect(DB_PATH, timeout=60.0)
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    cur.execute("SELECT * FROM BOT_AUDITORIA")
    rows = cur.fetchall()
    print(f"Leídas {len(rows)} filas desde BOT_AUDITORIA...")

    updates = []
    conteo_tipos = {}

    for r in rows:
        rec = {
            "DETALLE (BOT)": r["detalle_bot"],
            "NOMBRE_COMPLETO": r["nombre_cliente"],
            "FLUJO": r["flujo"],
            "RR_GENERAL": r["rr_general_bot"]
        }
        res = auditar_llamada(rec, r["transcripcion"] or "", float(r["duracion_audio"] or 0.0))
        t_disc = res["tipo_discrepancia"]
        conteo_tipos[t_disc] = conteo_tipos.get(t_disc, 0) + 1

        updates.append((
            res["detalle_auditado"],
            res["es_discrepancia"],
            res["tipo_discrepancia"],
            res["observacion"],
            res["evidencia"],
            res["q_aud"],
            res["qcon_aud"],
            res["qnc_aud"],
            res["qrp_aud"],
            res["qct_aud"],
            res["qex_aud"],
            res["qcp_aud"],
            res["qsm_aud"],
            res["qsh_aud"],
            res["qcut_aud"],
            res["qamb_aud"],
            res["qeq_aud"],
            r["id"]
        ))

    cur.executemany("""
        UPDATE BOT_AUDITORIA SET
            detalle_auditado = ?,
            es_discrepancia = ?,
            tipo_discrepancia = ?,
            observacion_cualitativa = ?,
            evidencia_cita = ?,
            q_aud = ?,
            qcon_aud = ?,
            qnc_aud = ?,
            qrp_aud = ?,
            qct_aud = ?,
            qex_aud = ?,
            qcp_aud = ?,
            qsm_aud = ?,
            qsh_aud = ?,
            qcut_aud = ?,
            qamb_aud = ?,
            qeq_aud = ?
        WHERE id = ?
    """, updates)

    conn.commit()
    conn.close()
    
    elapsed = time.perf_counter() - t0
    print(f"Recalibración completada en {elapsed:.2f}s!")
    print("Distribución de tipos:")
    for k, v in conteo_tipos.items():
        print(f"  {k}: {v}")

if __name__ == "__main__":
    recalibrar()

