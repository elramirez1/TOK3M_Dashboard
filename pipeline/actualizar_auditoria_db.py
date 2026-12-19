import sqlite3
from bot_qa_engine import auditar_llamada

bot_db = 'C:/Users/akros/Documents/Tok3m/database/BOT_QA.db'
conn = sqlite3.connect(bot_db)
cur = conn.cursor()

cur.execute("""
SELECT id, detalle_bot, nombre_cliente, transcripcion, duracion_audio 
FROM BOT_AUDITORIA
""")
rows = cur.fetchall()
print(f"Actualizando {len(rows):,} registros en BOT_QA.db...")

actualizados = 0
discrepancias = 0

for r in rows:
    row_id, det_bot, nombre, transcript, dur = r
    rec_dummy = {
        "DETALLE (BOT)": det_bot,
        "NOMBRE_COMPLETO": nombre
    }
    res = auditar_llamada(rec_dummy, transcript or "", float(dur or 0.0))
    if res["es_discrepancia"]:
        discrepancias += 1

    cur.execute("""
    UPDATE BOT_AUDITORIA SET
        detalle_auditado = ?,
        es_discrepancia = ?,
        tipo_discrepancia = ?,
        observacion_cualitativa = ?,
        evidencia_cita = ?
    WHERE id = ?
    """, (
        res["detalle_auditado"],
        res["es_discrepancia"],
        res["tipo_discrepancia"],
        res["observacion"],
        res["evidencia"],
        row_id
    ))
    actualizados += 1

conn.commit()
conn.close()

print(f"✅ {actualizados:,} registros actualizados exitosamente en BOT_QA.db.")
print(f"Total discrepancias reales corregidas: {discrepancias:,}")

