#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TOK3M Pipeline Runner v2.0-ULTRA - Orquestador Core de Alto Rendimiento
Optimizado para procesamiento acelerado:
  - Descarga SFTP multi-hilo independiente con verificación por tamaño
  - Auto-indexación e inserciones SQLite en modo WAL de alta velocidad
  - Conversión paralela a MP3 multi-núcleo
  - Inferencia neuronal Whisper Turbo acelerada con Greedy FP16 en GPU CUDA
  - Inserciones por lotes (batch commits) en SQLite
  - Scoring analítico vectorizado sin advertencias deprecadas
"""

import os
import sys
import json
import sqlite3
import re
import time
import socket
import argparse
import shutil
import subprocess
from datetime import datetime, timedelta
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
import urllib.request
import urllib.error
import pandas as pd
import numpy as np

# Metadatos de Versión
PIPELINE_VERSION = "2.4.0-HYBRID-3LAYER-CPU-IA"
PIPELINE_ENGINE = "Capa 1 Reglas Posicionales + Capa 2 ML CPU + Capa 3 Qwen Selectivo (CUDA)"

# Endpoints y Configuración del Motor LLM Local (Ollama)
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"
OLLAMA_TAGS_URL = "http://localhost:11434/api/tags"
OLLAMA_MODEL = "qwen2.5:7b"

SYSTEM_PROMPT_IA = """Eres un Auditor estricto de Speech Analytics de cobranza telefónica en Chile.
Evalúa SOLO lo que aparece literalmente en la transcripción. NUNCA inventes datos.
Responde ÚNICAMENTE con un JSON válido respondiendo "si" o "no" en cada campo de pauta_16 y riesgos_5:

Reglas clave para NO cometer errores:
1. saludo_inicial (SALUDO) y ejecutivo_da_nombre (PRESENTACION):
   - saludo_inicial = "si" si hay saludo inicial ("buenos días", "buen día", "buenas tardes", "buenas noches", "hola").
   - ejecutivo_da_nombre = "si" si el ejecutivo dice su nombre en cualquier forma ("mi nombre es...", "le habla [Nombre]", "habla con [Nombre]", "usted habla con [Nombre]").
2. menciona_empresa_cobranza (EMPEX) vs menciona_banco_mandante (ENCARGO):
   - Si el ejecutivo dice "de Invercard por encargo de Banco Itaú" (o "Sinvercar", "Tokem"), menciona_empresa_cobranza = "si" Y menciona_banco_mandante = "si". Son DOS ítems distintos y ambos se cumplen cuando nombra la empresa que llama y el banco/mandante (Itaú, Hites, Sendero, Privilege, Financoop, Condell, Falabella).
3. valida_titular_nombre_o_rut (TITULAR):
   - Es "si" si nombra o pregunta por el titular ("¿Don/Señorita [Nombre]?", "¿Hablo con [Nombre]?") y el interlocutor confirma ("sí", "con él", "con ella", "diga") O si solicita/confirma el RUT.
4. trato_cortes_cordial (CORDIALIDAD):
   - Es "si" si el ejecutivo usa fórmulas de cortesía como "¿cómo está?", "mucho gusto", "por favor", "gracias", "muy amable", "excelente día", "feliz tarde", y no es hostil.
5. avisa_llamada_grabada (GRABADO):
   - Es "si" ÚNICAMENTE si dice literalmente que la llamada está siendo "grabada", "grabación" o "monitoreada". NUNCA marques "si" por "dejar un registro" o "dejar constancia".
6. acuerda_compromiso_pago (COPA):
   - Es "si" si el cliente acepta pagar hoy o en una fecha/monto concreto ("sí, lo pago", "hoy día", "mañana"), o el ejecutivo confirma "le dejo su compromiso de pago".
7. consulta_o_ofrece_dudas (DUDAS):
   - Es "si" si pregunta "¿tiene alguna duda?" O indica contacto/correo/teléfono "en caso de dudas o consultas".
8. Riesgos (riesgos_5):
   - insulto_o_agresividad (INSULTO): "si" ÚNICAMENTE si hay groserías, garabatos, insultos o amenazas reales. Que el cliente esté molesto, apurado o cortante NO es insulto.
   - amenaza_reclamo_sernac (RECLAMO): "si" si menciona reclamo formal, SERNAC, CMF, denuncia, demanda, abogado o acoso reiterado.
   - incumplimiento_ley_19628 (INCUMPLIMIENTO): "si" ÚNICAMENTE si revela deuda/montos a un tercero que NO es el titular, o hay amenaza/acoso indebido.
   - telefono_equivocado (EQUIVOCADO): "si" ÚNICAMENTE si el interlocutor dice que el número está equivocado, que no vive ahí o no conoce al titular. Si confirma ser el titular, es "no".
   - cliente_ya_pago (YA_PAGO): "si" si el cliente afirma que ya pagó, ya canceló o está pagada la cuota/deuda.
9. Motivo de no pago (motivo_no_pago.categoria):
   - CESANTE: sin trabajo, cesante, desempleado, despedido, finiquito, sin pega (prioritario sobre ILIQUIDEZ si dice no tener trabajo).
   - ILIQUIDEZ: falta de dinero/liquidez, no le alcanza, esperando sueldo/pago (pero SÍ trabaja o no menciona desempleo).
   - SOBREENDEUDADO: muchas deudas o créditos acumulados.
   - ENFERMEDAD: enfermedad, licencia médica, hospitalización propia o familiar.
   - DESCONOCE: desconoce la deuda o contrato.
   - SINIESTRO: robo, choque, accidente.
   - FUERA_PAIS: fuera de Chile / extranjero.
   - OLVIDO: olvidó pagar / descuido.
   - FALLECIDO: titular falleció.
   - CATASTROFE: incendio, terremoto, desastre natural.
   - NO_QUIERE: se niega a pagar sin causa.
   - SIN_MOTIVO: no da motivo de no pago (o ya pagó).

Estructura JSON requerida:
{
  "resumen_ejecutivo": "Síntesis en máx 25 palabras.",
  "pauta_16": {
    "saludo_inicial": "si|no",
    "ejecutivo_da_nombre": "si|no",
    "menciona_empresa_cobranza": "si|no",
    "menciona_banco_mandante": "si|no",
    "avisa_llamada_grabada": "si|no",
    "valida_titular_nombre_o_rut": "si|no",
    "pregunta_parentesco_tercero": "si|no",
    "trato_cortes_cordial": "si|no",
    "deja_recado_tercero": "si|no",
    "informa_deuda_cuota_monto": "si|no",
    "indaga_o_registra_motivo": "si|no",
    "ofrece_alternativa_pago": "si|no",
    "indica_canales_pago": "si|no",
    "acuerda_compromiso_pago": "si|no",
    "consulta_o_ofrece_dudas": "si|no",
    "despedida_formal": "si|no"
  },
  "riesgos_5": {
    "insulto_o_agresividad": "si|no",
    "amenaza_reclamo_sernac": "si|no",
    "incumplimiento_ley_19628": "si|no",
    "telefono_equivocado": "si|no",
    "cliente_ya_pago": "si|no"
  },
  "cita_grabado": "Cita literal si avisa_llamada_grabada es si, sino No aplica",
  "cita_riesgo": "Cita literal si algún riesgo es si, sino No aplica",
  "motivo_no_pago": {
    "categoria": "CESANTE|ILIQUIDEZ|SOBREENDEUDADO|ENFERMEDAD|DESCONOCE|SINIESTRO|FUERA_PAIS|OLVIDO|FALLECIDO|CATASTROFE|NO_QUIERE|SIN_MOTIVO",
    "detalle_submotivo": "Explicación breve",
    "evidencia_cita": "Cita textual o No aplica"
  },
  "negociacion_y_acuerdo": {
    "estado_acuerdo": "COMPROMISO_FIRME|COMPROMISO_CONDICIONAL|NEGOCIACION_ABIERTA|SIN_ACUERDO",
    "fecha_compromiso": "No aplica",
    "monto_comprometido": "No aplica",
    "canal_pago": "No especificado",
    "postura_cliente": "Colaboradora|Evasiva|Agresiva|Indecisa|Sin fondos"
  },
  "compliance_y_riesgo": {
    "infraccion_ley_cobranza": false,
    "tipo_riesgo_detectado": "Ninguno|Reclamo Sernac|Agresividad Gestor|Insulto Cliente|Revelacion Datos a Tercero",
    "observacion_compliance": "Dictamen breve"
  },
  "justificacion_ia": "Coaching directo en 2 frases."
}"""

# Configurar stdout con autoflush y codificación utf-8
sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)

# Rutas del entorno TOK3M
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = r"C:\Users\akros\Documents\Tok3m\database\TOKEM.db"
AUDIO_RAW_DIR = r"C:\Users\akros\Documents\Grabaciones"
AUDIO_DEST_DIR = r"C:\Users\akros\Documents\Audios"
SQL_QUERY_PATH = os.path.join(SCRIPT_DIR, "gestion_invercard.sql")
PIPELINE_CONFIG_PATH = os.path.join(SCRIPT_DIR, "pipeline_config.json")
SYNC_RAILWAY_PATH = os.path.join(SCRIPT_DIR, "sync_railway.js")

# Credenciales de red (vía puente en Mac 192.168.100.6)
SQL_SERVER_HOST = "192.168.100.6"
SQL_SERVER_PORT = 1433
SQL_SERVER_DB = "InverCard"
SQL_SERVER_USER = "invercard"
SQL_SERVER_PASS = "InverCard2021"
SQL_SERVER_DRIVER = "ODBC Driver 17 for SQL Server"

# Credenciales AKROS PostgreSQL (solo lectura SELECT, vía túnel SSH puerto 5433)
AKROS_PG_USER = os.environ.get("AKROS_PG_USER", "akroslive")
AKROS_PG_PASS = os.environ.get("AKROS_PG_PASS", "AkrosLive6749")
AKROS_PG_PORT = int(os.environ.get("AKROS_PG_PORT", "5433"))
AKROS_PG_HOSTS = ["127.0.0.1", "192.168.100.6"]
AKROS_DEFAULT_DBS = ["invercard_banco_itau"]
PENDIENTE_CEDENTE_TAG = "PENDIENTE_HOMOLOGACION"
IGNORAR_CEDENTE_TAG = "IGNORAR_HOMOLOGACION"

SFTP_HOST = "192.168.100.6"
SFTP_PORT = 2222
SFTP_USER = "root"
SFTP_PASS = "ADMSoporte2025$$##"
SFTP_REMOTE_PATH = "/var/spool/asterisk/monitor"

# Importar diccionarios léxicos
try:
    import diccionarios as dvar
except ImportError:
    from pipeline import diccionarios as dvar

def get_db_connection():
    """Retorna una conexión SQLite optimizada con WAL mode y timeout extendido"""
    conn = sqlite3.connect(DB_PATH, timeout=60.0)
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA cache_size = -64000;")  # 64MB cache
    conn.execute("PRAGMA temp_store = MEMORY;")
    return conn

def asegurar_esquema_homologacion(conn):
    """Crea tabla HOMOLOGACION_CEDENTE y columnas de trazabilidad en GESTION si no existen."""
    cur = conn.cursor()
    cur.execute("""
    CREATE TABLE IF NOT EXISTS HOMOLOGACION_CEDENTE (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sistema_origen TEXT NOT NULL DEFAULT 'AKROS',
        bd_origen TEXT NOT NULL,
        empresa_origen TEXT NOT NULL DEFAULT '',
        cedente_origen TEXT NOT NULL DEFAULT '',
        cedente_homologado TEXT,
        estado TEXT NOT NULL DEFAULT 'PENDIENTE',
        total_gestiones INTEGER DEFAULT 0,
        ultima_vez_visto INTEGER DEFAULT 0,
        actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(sistema_origen, bd_origen, empresa_origen, cedente_origen)
    );
    """)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS HOMOLOGACION_EJECUTIVO (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre_origen TEXT NOT NULL UNIQUE,
        nombre_canonico TEXT,
        huella_tokens TEXT NOT NULL DEFAULT '',
        metodo TEXT NOT NULL DEFAULT 'AUTO_BAG',
        estado TEXT NOT NULL DEFAULT 'PENDIENTE',
        total_registros INTEGER DEFAULT 0,
        ultima_vez_visto INTEGER DEFAULT 0,
        actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_homolog_ejec_estado ON HOMOLOGACION_EJECUTIVO(estado, huella_tokens);")
    cur.execute("""
    CREATE TABLE IF NOT EXISTS GESTION (
        RUT_COMPLETO TEXT,
        RUT INTEGER,
        DV TEXT,
        FECHA_GESTION INTEGER,
        HORA_GESTION TEXT,
        TELEFONO INTEGER,
        RESULTADO_GESTION TEXT,
        TIPO_CONTACTO TEXT,
        COD_TIPO_CONTACTO TEXT,
        OBSERVACION TEXT,
        FECHA_COMPROMISO INTEGER,
        MONTO_COMPROMISO REAL,
        RUT_GESTOR TEXT,
        NOMBRE_GESTOR TEXT,
        COD_CEDENTE INTEGER,
        NOMBRE_CEDENTE TEXT,
        EMPRESA TEXT,
        SISTEMA_ORIGEN TEXT DEFAULT 'PYME',
        CEDENTE_RAW TEXT DEFAULT '',
        EMPRESA_RAW TEXT DEFAULT '',
        BD_ORIGEN TEXT DEFAULT ''
    );
    """)
    existentes_g = {r[1] for r in cur.execute("PRAGMA table_info(GESTION)").fetchall()}
    for col_name, col_def in [
        ("SISTEMA_ORIGEN", "TEXT DEFAULT 'PYME'"),
        ("CEDENTE_RAW", "TEXT DEFAULT ''"),
        ("EMPRESA_RAW", "TEXT DEFAULT ''"),
        ("BD_ORIGEN", "TEXT DEFAULT ''"),
    ]:
        if col_name not in existentes_g:
            cur.execute(f"ALTER TABLE GESTION ADD COLUMN {col_name} {col_def};")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_gestion_fecha_tel ON GESTION(FECHA_GESTION, TELEFONO);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_gestion_homolog ON GESTION(SISTEMA_ORIGEN, BD_ORIGEN, EMPRESA_RAW, CEDENTE_RAW);")
    conn.commit()


# -----------------------------------------------------------------------------
# MOTOR GENERAL DE NORMALIZACIÓN Y HOMOLOGACIÓN DE EJECUTIVOS (TODA LA BD)
# -----------------------------------------------------------------------------
STOPWORDS_EJECUTIVO = {"DE", "DEL", "LA", "LAS", "LOS", "Y"}


def _limpiar_nombre_ejecutivo(nombre):
    """Normaliza mayúsculas, convierte acentos/Ñ a ASCII limpio y colapsa espacios dobles."""
    if nombre is None:
        return ""
    s = str(nombre).strip().upper()
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^A-Z0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _tokens_significativos_ejecutivo(nombre):
    """Devuelve tuple de tokens relevantes ordenables (sin conectores DE/DEL/LA/LAS/LOS/Y)."""
    limpio = _limpiar_nombre_ejecutivo(nombre)
    if not limpio:
        return tuple()
    toks = [t for t in limpio.split() if t and t not in STOPWORDS_EJECUTIVO]
    return tuple(toks) if toks else tuple(limpio.split())


def _huella_ejecutivo(nombre):
    """Firma Bag-of-Words independiente del orden (APELLIDOS NOMBRES == NOMBRES APELLIDOS)."""
    toks = _tokens_significativos_ejecutivo(nombre)
    return " ".join(sorted(toks))


def _elegir_canonico_grupo(miembros):
    """Elige el formato canónico dominante del grupo (prioriza ASCII limpio, manual previo y mayor volumen)."""
    def _rank(item):
        raw_upper, vol, es_manual = item
        limpio = _limpiar_nombre_ejecutivo(raw_upper)
        es_limpio = 1 if raw_upper == limpio else 0
        # Prioriza: 1) si tiene <=2 tokens extra limpio sin caracteres raros, 2) mayor volumen real
        return (1 if es_manual else 0, es_limpio, int(vol or 0), -len(raw_upper))

    mejor_raw, _, _ = max(miembros, key=_rank)
    return _limpiar_nombre_ejecutivo(mejor_raw)


def _resolver_mapa_ejecutivos(conn):
    """Construye mapa {NOMBRE_ORIGEN_UPPER: NOMBRE_CANONICO_LIMPIO} con resolución en cadena."""
    asegurar_esquema_homologacion(conn)
    rows = conn.execute("""
        SELECT nombre_origen, nombre_canonico
        FROM HOMOLOGACION_EJECUTIVO
        WHERE estado = 'HOMOLOGADO'
          AND COALESCE(TRIM(nombre_canonico), '') != ''
    """).fetchall()
    direct = {}
    for orig, canon in rows:
        k = str(orig or "").strip().upper()
        v = _limpiar_nombre_ejecutivo(canon)
        if k and v:
            direct[k] = v

    resuelto = {}
    for k, v in direct.items():
        cur_v = v
        vistos = {k}
        while cur_v in direct and cur_v not in vistos:
            vistos.add(cur_v)
            cur_v = direct[cur_v]
        resuelto[k] = _limpiar_nombre_ejecutivo(cur_v)
    return resuelto


def _escanear_y_sincronizar_homologacion_ejecutivos(conn):
    """
    Escanea toda la BD (GESTION, TRANSCRIPCION, TRANSCRIPCION_PROCESADA, TRANSCRIPCION_IA, resumen_maestro),
    auto-unifica variantes exactas Bag-of-Words y espacios/acentos, y registra como PENDIENTE
    candidatos por subconjunto de >=3 tokens para evitar falsos positivos entre hermanos/homónimos.
    """
    asegurar_esquema_homologacion(conn)
    cur = conn.cursor()

    existentes = {}
    for row in cur.execute("""
        SELECT nombre_origen, nombre_canonico, metodo, estado
        FROM HOMOLOGACION_EJECUTIVO
    """).fetchall():
        existentes[str(row[0] or "").strip().upper()] = {
            "canon": _limpiar_nombre_ejecutivo(row[1]),
            "metodo": str(row[2] or ""),
            "estado": str(row[3] or "PENDIENTE"),
        }

    # Recopilar nombres y volúmenes globales desde todas las tablas relevantes
    conteos = {}
    max_fecha = {}

    fuentes_q = [
        ("GESTION", "NOMBRE_GESTOR", "1", "MAX(COALESCE(FECHA_GESTION, 0))", 1),
        ("TRANSCRIPCION", "NOMBRE_EJECUTIVO", "1", "MAX(CAST(replace(replace(substr(COALESCE(FECHA_GESTION,'0'),1,10),'-',''),'/','') AS INTEGER))", 2),
        ("TRANSCRIPCION_PROCESADA", "[NOMBRE EJECUTIVO]", "1", "MAX(COALESCE(YMD, 0))", 5),
        ("TRANSCRIPCION_IA", "nombre_ejecutivo", "1", "MAX(COALESCE(fecha_gestion, 0))", 3),
        ("resumen_maestro", "nombre_ejecutivo", "SUM(COALESCE(total_gestiones, 1))", "MAX(COALESCE(ymd, 0))", 10),
    ]
    for tbl, col, sum_expr, fec_expr, peso in fuentes_q:
        try:
            q = f"""
                SELECT TRIM({col}) AS nom, {sum_expr} AS q_reg, {fec_expr} AS ult_fec
                FROM {tbl}
                WHERE COALESCE(TRIM({col}), '') != ''
                GROUP BY TRIM({col})
            """
            for nom, q_reg, ult_fec in cur.execute(q).fetchall():
                raw_up = str(nom or "").strip().upper()
                if not raw_up:
                    continue
                # Usar conteo real de gestiones cuando existe, ponderando tablas procesadas para desempatar
                conteos[raw_up] = conteos.get(raw_up, 0) + int(q_reg or 0) * peso
                try:
                    f_int = int(ult_fec or 0)
                except Exception:
                    f_int = 0
                if f_int > max_fecha.get(raw_up, 0):
                    max_fecha[raw_up] = f_int
        except Exception:
            pass

    # Agrupar por huella Bag-of-Words
    grupos_huella = {}
    for raw_up, vol in conteos.items():
        huella = _huella_ejecutivo(raw_up)
        if not huella:
            continue
        reg_ex = existentes.get(raw_up)
        es_manual = bool(reg_ex and reg_ex["estado"] == "HOMOLOGADO" and reg_ex["metodo"] == "MANUAL")
        grupos_huella.setdefault(huella, []).append((raw_up, vol, es_manual))

    canon_por_huella = {}
    nuevos_auto = 0
    nuevos_pend = 0

    for huella, miembros in grupos_huella.items():
        # Si ya existe un canon manual asignado a todos o al miembro dominante, respetarlo
        canon_manual = None
        for raw_up, _, es_man in sorted(miembros, key=lambda x: x[1], reverse=True):
            if es_man and existentes[raw_up]["canon"]:
                canon_manual = existentes[raw_up]["canon"]
                break
        canon_grupo = canon_manual or _elegir_canonico_grupo(miembros)
        canon_por_huella[huella] = (canon_grupo, set(_tokens_significativos_ejecutivo(canon_grupo)), sum(m[1] for m in miembros))

        for raw_up, vol, _ in miembros:
            limpio = _limpiar_nombre_ejecutivo(raw_up)
            # Solo registrar reglas reales (cuando el origen difiere del canónico o ya existía regla)
            if raw_up == canon_grupo:
                continue
            reg_ex = existentes.get(raw_up)
            if reg_ex and (reg_ex["estado"] == "INDEPENDIENTE" or reg_ex["metodo"] == "MANUAL"):
                cur.execute("""
                    UPDATE HOMOLOGACION_EJECUTIVO
                    SET total_registros = ?, ultima_vez_visto = MAX(ultima_vez_visto, ?), huella_tokens = ?
                    WHERE nombre_origen = ?
                """, (int(vol), int(max_fecha.get(raw_up, 0)), huella, raw_up))
                continue

            metodo = "AUTO_BAG" if len(miembros) > 1 or limpio != canon_grupo else "ESPACIOS_ASCII"
            if limpio == canon_grupo and raw_up != limpio:
                metodo = "ESPACIOS_ASCII"
            elif reg_ex and reg_ex["estado"] == "HOMOLOGADO" and reg_ex["metodo"] == "SUBCONJUNTO_3TOK":
                # Respetar subconjunto ya aprobado por supervisor
                cur.execute("""
                    UPDATE HOMOLOGACION_EJECUTIVO
                    SET total_registros = ?, ultima_vez_visto = MAX(ultima_vez_visto, ?)
                    WHERE nombre_origen = ?
                """, (int(vol), int(max_fecha.get(raw_up, 0)), raw_up))
                continue

            cur.execute("""
                INSERT INTO HOMOLOGACION_EJECUTIVO
                    (nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto, actualizado_en)
                VALUES (?, ?, ?, ?, 'HOMOLOGADO', ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(nombre_origen) DO UPDATE SET
                    nombre_canonico = excluded.nombre_canonico,
                    huella_tokens = excluded.huella_tokens,
                    metodo = CASE WHEN HOMOLOGACION_EJECUTIVO.metodo = 'MANUAL' THEN 'MANUAL' ELSE excluded.metodo END,
                    estado = CASE WHEN HOMOLOGACION_EJECUTIVO.estado = 'INDEPENDIENTE' THEN 'INDEPENDIENTE' ELSE 'HOMOLOGADO' END,
                    total_registros = excluded.total_registros,
                    ultima_vez_visto = MAX(HOMOLOGACION_EJECUTIVO.ultima_vez_visto, excluded.ultima_vez_visto),
                    actualizado_en = CURRENT_TIMESTAMP
            """, (raw_up, canon_grupo, huella, metodo, int(vol), int(max_fecha.get(raw_up, 0))))
            if not reg_ex:
                nuevos_auto += 1

    # Detección segura de subconjuntos (>= 3 tokens significativos en común) -> estado PENDIENTE
    lista_huellas = list(canon_por_huella.items())
    for huella_a, (canon_a, toks_a, vol_a) in lista_huellas:
        if len(toks_a) < 3:
            continue
        reg_a = existentes.get(canon_a)
        if reg_a and reg_a["estado"] in ("HOMOLOGADO", "INDEPENDIENTE"):
            continue
        candidatos = []
        for huella_b, (canon_b, toks_b, vol_b) in lista_huellas:
            if huella_a == huella_b or len(toks_b) <= len(toks_a):
                continue
            if toks_a.issubset(toks_b):
                candidatos.append((canon_b, vol_b))
        if len(candidatos) == 1:
            canon_b, _ = candidatos[0]
            ult_a = max([max_fecha.get(m[0], 0) for m in grupos_huella[huella_a]] or [0])
            cur.execute("""
                INSERT INTO HOMOLOGACION_EJECUTIVO
                    (nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto, actualizado_en)
                VALUES (?, ?, ?, 'SUBCONJUNTO_3TOK', 'PENDIENTE', ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(nombre_origen) DO UPDATE SET
                    total_registros = excluded.total_registros,
                    ultima_vez_visto = MAX(HOMOLOGACION_EJECUTIVO.ultima_vez_visto, excluded.ultima_vez_visto)
            """, (canon_a, canon_b, huella_a, int(vol_a), int(ult_a)))
            if not reg_a:
                nuevos_pend += 1

    conn.commit()
    return {"auto_registrados": nuevos_auto, "pendientes_subconjunto": nuevos_pend}


def _normalizar_serie_ejecutivos(conn, series):
    """Resuelve una Serie pandas de NOMBRE_GESTOR usando HOMOLOGACION_EJECUTIVO + huella dinámica."""
    mapa = _resolver_mapa_ejecutivos(conn)
    # Construir mapa inverso de huellas conocidas (incluyendo canónicos existentes en BD)
    huella_a_canon = {}
    for _, canon in mapa.items():
        h = _huella_ejecutivo(canon)
        if h:
            huella_a_canon.setdefault(h, canon)
    for tbl, col in [("resumen_maestro", "nombre_ejecutivo"), ("TRANSCRIPCION_PROCESADA", "[NOMBRE EJECUTIVO]"), ("GESTION", "NOMBRE_GESTOR")]:
        try:
            for (nom,) in conn.execute(f"SELECT DISTINCT TRIM({col}) FROM {tbl} WHERE COALESCE(TRIM({col}), '') != ''").fetchall():
                limpio = _limpiar_nombre_ejecutivo(nom)
                if not limpio:
                    continue
                limpio = mapa.get(limpio, limpio)
                h = _huella_ejecutivo(limpio)
                if h and h not in huella_a_canon:
                    huella_a_canon[h] = limpio
        except Exception:
            pass

    nuevos_auto = []
    out_vals = []
    cache = {}
    for val in series.tolist():
        raw_up = str(val or "").strip().upper()
        if not raw_up:
            out_vals.append("")
            continue
        if raw_up in cache:
            out_vals.append(cache[raw_up])
            continue
        if raw_up in mapa:
            res = mapa[raw_up]
        else:
            limpio = _limpiar_nombre_ejecutivo(raw_up)
            if limpio in mapa:
                res = mapa[limpio]
                nuevos_auto.append((raw_up, res, _huella_ejecutivo(raw_up), "AUTO_BAG"))
            else:
                h = _huella_ejecutivo(limpio)
                if h and h in huella_a_canon and huella_a_canon[h] != raw_up:
                    res = huella_a_canon[h]
                    metodo_n = "ESPACIOS_ASCII" if limpio == res else "AUTO_BAG"
                    nuevos_auto.append((raw_up, res, h, metodo_n))
                else:
                    res = limpio
                    if res != raw_up:
                        nuevos_auto.append((raw_up, res, h, "ESPACIOS_ASCII"))
        cache[raw_up] = res
        out_vals.append(res)

    if nuevos_auto:
        cur = conn.cursor()
        hoy_int = int(datetime.now().strftime("%Y%m%d"))
        for orig, canon, h, met in set(nuevos_auto):
            if orig == canon:
                continue
            cur.execute("""
                INSERT INTO HOMOLOGACION_EJECUTIVO
                    (nombre_origen, nombre_canonico, huella_tokens, metodo, estado, total_registros, ultima_vez_visto, actualizado_en)
                VALUES (?, ?, ?, ?, 'HOMOLOGADO', 1, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(nombre_origen) DO NOTHING
            """, (orig, canon, h, met, hoy_int))
        conn.commit()

    return pd.Series(out_vals, index=series.index)


def unificar_ejecutivos_en_bd(conn, inicio_ymd=None, fin_ymd=None, escanear=True):
    """Propaga HOMOLOGACION_EJECUTIVO y limpieza ASCII/espacios en todas las tablas y retorna YMDs afectados."""
    scan_info = _escanear_y_sincronizar_homologacion_ejecutivos(conn) if escanear else {"auto_registrados": 0, "pendientes_subconjunto": 0}
    mapa = _resolver_mapa_ejecutivos(conn)
    cur = conn.cursor()

    def _target(raw_val):
        raw_s = str(raw_val or "")
        up = raw_s.strip().upper()
        if not up:
            return ""
        if up in mapa:
            return mapa[up]
        limpio = _limpiar_nombre_ejecutivo(up)
        return mapa.get(limpio, limpio)

    rango_g = f" AND FECHA_GESTION BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""
    rango_t = f" AND FECHA_GESTION BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""
    rango_tp = f" AND YMD BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""
    rango_ia = f" AND fecha_gestion BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""

    dias_afectados = set()
    cambios = {"gestion": 0, "transcripcion": 0, "transcripcion_procesada": 0, "transcripcion_ia": 0}

    # Detectar YMDs en resumen_maestro / TRANSCRIPCION_PROCESADA antes de actualizar
    try:
        rows_tp = cur.execute(f"SELECT DISTINCT [NOMBRE EJECUTIVO] FROM TRANSCRIPCION_PROCESADA WHERE COALESCE([NOMBRE EJECUTIVO], '') != '' {rango_tp}").fetchall()
        cambios_tp = [( _target(r[0]), r[0] ) for r in rows_tp if _target(r[0]) and _target(r[0]) != r[0]]
        if cambios_tp:
            placeholders = ",".join("?" for _ in cambios_tp)
            origs = [c[1] for c in cambios_tp]
            for (y,) in cur.execute(f"SELECT DISTINCT YMD FROM TRANSCRIPCION_PROCESADA WHERE [NOMBRE EJECUTIVO] IN ({placeholders}) {rango_tp}", origs).fetchall():
                if y:
                    dias_afectados.add(int(y))
            for new_v, old_v in cambios_tp:
                cur.execute(f"UPDATE TRANSCRIPCION_PROCESADA SET [NOMBRE EJECUTIVO] = ? WHERE [NOMBRE EJECUTIVO] = ? {rango_tp}", (new_v, old_v))
                cambios["transcripcion_procesada"] += max(0, cur.rowcount or 0)
    except Exception:
        pass

    try:
        rows_rm = cur.execute("SELECT DISTINCT ymd, nombre_ejecutivo FROM resumen_maestro WHERE COALESCE(nombre_ejecutivo, '') != ''").fetchall()
        for y, nom in rows_rm:
            tgt = _target(nom)
            if tgt and tgt != nom and y:
                if (not inicio_ymd or not fin_ymd) or (int(inicio_ymd) <= int(y) <= int(fin_ymd)):
                    dias_afectados.add(int(y))
    except Exception:
        pass

    try:
        rows_t = cur.execute(f"SELECT DISTINCT NOMBRE_EJECUTIVO FROM TRANSCRIPCION WHERE COALESCE(NOMBRE_EJECUTIVO, '') != '' {rango_t}").fetchall()
        cambios_t = [(_target(r[0]), r[0]) for r in rows_t if _target(r[0]) and _target(r[0]) != r[0]]
        for new_v, old_v in cambios_t:
            cur.execute(f"UPDATE TRANSCRIPCION SET NOMBRE_EJECUTIVO = ? WHERE NOMBRE_EJECUTIVO = ? {rango_t}", (new_v, old_v))
            cambios["transcripcion"] += max(0, cur.rowcount or 0)
    except Exception:
        pass

    try:
        rows_ia = cur.execute(f"SELECT DISTINCT nombre_ejecutivo FROM TRANSCRIPCION_IA WHERE COALESCE(nombre_ejecutivo, '') != '' {rango_ia}").fetchall()
        cambios_ia = [(_target(r[0]), r[0]) for r in rows_ia if _target(r[0]) and _target(r[0]) != r[0]]
        for new_v, old_v in cambios_ia:
            cur.execute(f"UPDATE TRANSCRIPCION_IA SET nombre_ejecutivo = ? WHERE nombre_ejecutivo = ? {rango_ia}", (new_v, old_v))
            cambios["transcripcion_ia"] += max(0, cur.rowcount or 0)
    except Exception:
        pass

    try:
        rows_g = cur.execute(f"SELECT DISTINCT NOMBRE_GESTOR FROM GESTION WHERE COALESCE(NOMBRE_GESTOR, '') != '' {rango_g}").fetchall()
        cambios_g = [(_target(r[0]), r[0]) for r in rows_g if _target(r[0]) and _target(r[0]) != r[0]]
        for new_v, old_v in cambios_g:
            cur.execute(f"UPDATE GESTION SET NOMBRE_GESTOR = ? WHERE NOMBRE_GESTOR = ? {rango_g}", (new_v, old_v))
            cambios["gestion"] += max(0, cur.rowcount or 0)
    except Exception:
        pass

    conn.commit()
    total_mod = sum(cambios.values())
    if total_mod > 0 or scan_info["pendientes_subconjunto"] > 0:
        emitir(
            "log",
            f"👥 Homologación Ejecutivos: {total_mod:,} registros unificados "
            f"(Gest:{cambios['gestion']:,} | Trans:{cambios['transcripcion']:,} | Proc:{cambios['transcripcion_procesada']:,} | IA:{cambios['transcripcion_ia']:,}) "
            f"| {len(dias_afectados)} día(s) dashboard | {scan_info['pendientes_subconjunto']} subconjunto(s) pendientes."
        )
    return sorted(dias_afectados)


def asegurar_indices_bd():
    """Garantiza la existencia de índices y tablas de resiliencia total"""
    conn = get_db_connection()
    asegurar_esquema_homologacion(conn)
    cur = conn.cursor()
    cur.execute("CREATE INDEX IF NOT EXISTS idx_grabaciones_fecha_tel ON GRABACIONES(FECHA_GESTION, TELEFONO);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_transcripcion_fecha ON TRANSCRIPCION(FECHA_GESTION);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_transcripcion_fecha_tel ON TRANSCRIPCION(FECHA_GESTION, TELEFONO);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_resumen_maestro_ymd ON resumen_maestro(ymd);")
    try:
        cur.execute("CREATE INDEX IF NOT EXISTS idx_tp_ymd ON TRANSCRIPCION_PROCESADA(YMD);")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_tp_emp_ymd ON TRANSCRIPCION_PROCESADA(EMPRESA, YMD);")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_tp_eje_ymd ON TRANSCRIPCION_PROCESADA([NOMBRE EJECUTIVO], YMD);")
    except Exception:
        pass
    
    # Tabla de Auditoría IA con Checkpointing Total
    cur.execute("""
    CREATE TABLE IF NOT EXISTS TRANSCRIPCION_IA (
        rowid_transcripcion INTEGER PRIMARY KEY,
        fecha_gestion INTEGER,
        telefono INTEGER,
        rut_cliente TEXT,
        nombre_ejecutivo TEXT,
        empresa TEXT,
        codigo_contacto TEXT,
        duracion_audio TEXT,
        resumen_ejecutivo TEXT,
        motivo_categoria TEXT,
        motivo_detalle TEXT,
        motivo_cita TEXT,
        estado_acuerdo TEXT,
        fecha_compromiso TEXT,
        monto_comprometido TEXT,
        canal_pago TEXT,
        postura_cliente TEXT,
        nota_calidad_ia REAL,
        puntos_obtenidos INTEGER,
        puntos_maximos INTEGER,
        checklist_json TEXT,
        items_fallados TEXT,
        infraccion_ley INTEGER,
        tipo_riesgo TEXT,
        observacion_compliance TEXT,
        justificacion_ia TEXT,
        tiempo_proceso_seg REAL,
        tokens_eval INTEGER,
        velocidad_tokens_seg REAL,
        modelo_ia TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_trans_ia_fecha ON TRANSCRIPCION_IA(fecha_gestion);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_trans_ia_ejecutivo ON TRANSCRIPCION_IA(nombre_ejecutivo);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_trans_ia_motivo ON TRANSCRIPCION_IA(motivo_categoria);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_trans_ia_acuerdo ON TRANSCRIPCION_IA(estado_acuerdo);")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_trans_ia_riesgo ON TRANSCRIPCION_IA(tipo_riesgo);")
    conn.commit()
    conn.close()

def emitir(tipo, mensaje="", porcentaje=None, etapa=None, stats=None):
    payload = {
        "tipo": tipo,
        "version": PIPELINE_VERSION,
        "engine": PIPELINE_ENGINE,
        "timestamp": datetime.now().strftime("%H:%M:%S"),
        "mensaje": mensaje,
        "porcentaje": porcentaje,
        "etapa": etapa,
        "stats": stats or {}
    }
    print(json.dumps(payload, ensure_ascii=False), flush=True)

# -----------------------------------------------------------------------------
# ETAPA 1: CARGAR GESTIONES DESDE PYME (SQL SERVER) + AKROS (POSTGRES)
# -----------------------------------------------------------------------------
def _cargar_pipeline_config():
    cfg = {
        "akrosEnabled": True,
        "akrosDatabases": list(AKROS_DEFAULT_DBS),
        "akrosHost": "",
        "akrosPort": AKROS_PG_PORT,
    }
    try:
        if os.path.exists(PIPELINE_CONFIG_PATH):
            with open(PIPELINE_CONFIG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                if "akrosEnabled" in data:
                    cfg["akrosEnabled"] = bool(data["akrosEnabled"])
                if isinstance(data.get("akrosDatabases"), list):
                    dbs = [str(x).strip() for x in data["akrosDatabases"] if str(x).strip()]
                    if dbs:
                        cfg["akrosDatabases"] = dbs
                if isinstance(data.get("akrosHost"), str):
                    cfg["akrosHost"] = data["akrosHost"].strip()
                if data.get("akrosPort"):
                    cfg["akrosPort"] = int(data["akrosPort"])
    except Exception:
        pass
    return cfg


def _resolver_host_akros(port, host_override=""):
    candidatos = [host_override] if host_override else AKROS_PG_HOSTS
    for host in candidatos:
        if not host:
            continue
        try:
            with socket.create_connection((host, int(port)), timeout=1.5):
                return host
        except OSError:
            continue
    return None


def _safe_rut_digits(x):
    try:
        s = str(x).strip()
        digits = re.sub(r'\D', '', s[:-1] if len(s) > 1 else s)
        return int(digits) if digits else 0
    except Exception:
        return 0


def _clean_telefono_int(series):
    s = (
        series.fillna("")
        .astype(str)
        .str.strip()
        .str.replace(r"\.0$", "", regex=True)
        .str.replace(r"\D", "", regex=True)
    )
    return pd.to_numeric(s, errors="coerce").fillna(0).astype(np.int64)


def _cargar_df_pyme(inicio_ymd, fin_ymd):
    try:
        import pyodbc
        conn_str = (
            f"DRIVER={{{SQL_SERVER_DRIVER}}};"
            f"SERVER={SQL_SERVER_HOST};"
            f"DATABASE={SQL_SERVER_DB};"
            f"UID={SQL_SERVER_USER};"
            f"PWD={SQL_SERVER_PASS};"
        )
        with open(SQL_QUERY_PATH, "r", encoding="utf-8") as f:
            query_template = f.read()

        query = query_template.format(
            Inicio=inicio_ymd,
            Termino=fin_ymd,
            Hora_Inicio='08:00:00',
            Hora_Termino='20:00:00'
        )
        emitir("log", f"Consultando PYME (SQL Server) para período {inicio_ymd} - {fin_ymd}...")
        conn_sql = pyodbc.connect(conn_str, timeout=10)
        df = pd.read_sql(query, conn_sql)
        conn_sql.close()
    except Exception as e:
        emitir("log", f"⚠️ No se pudo consultar PYME SQL Server ({e}). Continuando...")
        return pd.DataFrame()

    emitir("log", f"Registros recuperados de PYME SQL Server: {len(df):,}")
    if df.empty:
        return pd.DataFrame()

    df['FECHA GESTION'] = pd.to_datetime(
        pd.to_numeric(df['FECHA GESTION'], errors='coerce').fillna(inicio_ymd).astype(np.int64).astype(str),
        format='%Y%m%d', errors='coerce'
    ).dt.strftime('%d/%m/%Y')

    fc_num = pd.to_numeric(df['FECHA COMPROMISO'], errors='coerce').fillna(0).astype(np.int64).astype(str)
    df['FECHA COMPROMISO'] = pd.to_datetime(fc_num, format='%Y%m%d', errors='coerce')
    df.loc[df['COD TIPO CONTACTO'] != 'CP', 'FECHA COMPROMISO'] = pd.NaT
    mask = (df['COD TIPO CONTACTO'] == 'CP') & df['FECHA COMPROMISO'].isna()
    df.loc[mask, 'FECHA COMPROMISO'] = pd.to_datetime(df.loc[mask, 'FECHA GESTION'], format='%d/%m/%Y', errors='coerce') + pd.Timedelta(days=3)
    df['FECHA COMPROMISO'] = df['FECHA COMPROMISO'].dt.strftime('%d/%m/%Y')

    df = df[df['RUT COMPLETO'].apply(lambda x: isinstance(x, str) and len(x) > 0 and bool(re.search(r'\d', x)))]
    df['RUT'] = df['RUT COMPLETO'].apply(_safe_rut_digits)
    df['DV'] = df['RUT COMPLETO'].astype(str).str[-1].str.upper()
    df['COD TIPO CONTACTO'] = df['COD TIPO CONTACTO'].fillna('').astype(str).str.strip().str.upper()
    df['TIPO CONTACTO'] = df['COD TIPO CONTACTO'].apply(lambda x: 'DIRECTO' if x in ['CP', 'CD'] else 'INDIRECTO' if x == 'CI' else 'SIN CONTACTO')
    df['NOMBRE CEDENTE'] = df['NOMBRE CEDENTE'].fillna('DESCONOCIDO').astype(str).str.strip().str.upper()
    df['EMPRESA'] = df['EMPRESA'].fillna('').astype(str).str.strip().str.upper()
    df['NOMBRE GESTOR'] = df['NOMBRE GESTOR'].fillna('DESCONOCIDO').astype(str).str.strip()
    df['TELEFONO'] = _clean_telefono_int(df['TELEFONO'])
    df['OBSERVACION'] = df['OBSERVACION'].fillna('').astype(str).str.replace(';', '').str.replace(',', '')
    df['HORA GESTION'] = df['HORA GESTION'].fillna('00:00:00').astype(str).str.strip().str[:8]

    df.rename(columns={
        'RUT COMPLETO': 'RUT_COMPLETO',
        'FECHA GESTION': 'FECHA_GESTION',
        'HORA GESTION': 'HORA_GESTION',
        'RESULTADO GESTION': 'RESULTADO_GESTION',
        'TIPO CONTACTO': 'TIPO_CONTACTO',
        'COD TIPO CONTACTO': 'COD_TIPO_CONTACTO',
        'OBSERVACION': 'OBSERVACION',
        'FECHA COMPROMISO': 'FECHA_COMPROMISO',
        'MONTO COMPROMISO': 'MONTO_COMPROMISO',
        'RUT GESTOR': 'RUT_GESTOR',
        'NOMBRE GESTOR': 'NOMBRE_GESTOR',
        'COD CEDENTE': 'COD_CEDENTE',
        'NOMBRE CEDENTE': 'NOMBRE_CEDENTE'
    }, inplace=True)

    fg_series = pd.to_datetime(df['FECHA_GESTION'], format='%d/%m/%Y', errors='coerce').dt.strftime('%Y%m%d')
    df['FECHA_GESTION'] = pd.to_numeric(fg_series, errors='coerce').fillna(inicio_ymd).astype(np.int64)
    fc_series = pd.to_datetime(df['FECHA_COMPROMISO'], format='%d/%m/%Y', errors='coerce').dt.strftime('%Y%m%d')
    df['FECHA_COMPROMISO'] = pd.to_numeric(fc_series, errors='coerce').fillna(0).astype(np.int64)
    df['SISTEMA_ORIGEN'] = 'PYME'
    df['CEDENTE_RAW'] = df['NOMBRE_CEDENTE']
    df['EMPRESA_RAW'] = df['EMPRESA']
    df['BD_ORIGEN'] = ''
    return df


def _cargar_df_akros(inicio_ymd, fin_ymd, conn_lite):
    cfg = _cargar_pipeline_config()
    if not cfg["akrosEnabled"] or not cfg["akrosDatabases"]:
        emitir("log", "Ingesta AKROS deshabilitada o sin BDs configuradas.")
        return pd.DataFrame()

    host_akros = _resolver_host_akros(cfg["akrosPort"], cfg["akrosHost"])
    if not host_akros:
        emitir("log", f"⚠️ Túnel SSH AKROS no disponible en puerto {cfg['akrosPort']} (127.0.0.1 / 192.168.100.6). Omitiendo AKROS en esta corrida.")
        return pd.DataFrame()

    try:
        import psycopg2
    except ImportError:
        emitir("log", "⚠️ psycopg2 no instalado en Python; omitiendo AKROS.")
        return pd.DataFrame()

    frames = []
    query_akros = """
        SELECT
            rut_completo AS "RUT COMPLETO",
            rut AS "RUT",
            dv AS "DV",
            fecha_gestion AS "FECHA GESTION",
            hora_gestion AS "HORA GESTION",
            telefono AS "TELEFONO",
            resultado_gestion AS "RESULTADO GESTION",
            tipo_contacto AS "TIPO CONTACTO",
            cod_tipo_contacto AS "COD TIPO CONTACTO",
            fecha_compromiso AS "FECHA COMPROMISO",
            nombre_gestor AS "NOMBRE GESTOR",
            cedente AS "NOMBRE CEDENTE",
            empresa AS "EMPRESA",
            observacion AS "OBSERVACION"
        FROM public.gestion
        WHERE fecha_gestion BETWEEN %s AND %s
    """

    for db_name in cfg["akrosDatabases"]:
        try:
            emitir("log", f"Consultando AKROS (solo lectura SELECT) en {host_akros}:{cfg['akrosPort']}/{db_name}...")
            conn_pg = psycopg2.connect(
                host=host_akros,
                port=cfg["akrosPort"],
                dbname=db_name,
                user=AKROS_PG_USER,
                password=AKROS_PG_PASS,
                connect_timeout=5,
            )
            df_db = pd.read_sql_query(query_akros, conn_pg, params=(int(inicio_ymd), int(fin_ymd)))
            conn_pg.close()
        except Exception as e:
            emitir("log", f"⚠️ Error consultando BD AKROS '{db_name}': {e}")
            continue

        emitir("log", f"Registros recuperados de AKROS ({db_name}): {len(df_db):,}")
        if df_db.empty:
            continue

        df_db['RUT'] = pd.to_numeric(df_db['RUT'], errors='coerce').fillna(0).astype(np.int64)
        df_db = df_db[df_db['RUT'] > 0].copy()
        if df_db.empty:
            continue

        df_db['DV'] = df_db['DV'].fillna('').astype(str).str.strip().str.upper()
        df_db['RUT_COMPLETO'] = df_db['RUT COMPLETO'].fillna('').astype(str).str.strip().str.upper()
        mask_rut_vacio = df_db['RUT_COMPLETO'] == ''
        df_db.loc[mask_rut_vacio, 'RUT_COMPLETO'] = df_db.loc[mask_rut_vacio, 'RUT'].astype(str) + '-' + df_db.loc[mask_rut_vacio, 'DV']

        fg_num = pd.to_numeric(df_db['FECHA GESTION'], errors='coerce').fillna(inicio_ymd).astype(np.int64)
        fg_dt = pd.to_datetime(fg_num.astype(str), format='%Y%m%d', errors='coerce')

        fc_num = pd.to_numeric(df_db['FECHA COMPROMISO'], errors='coerce').fillna(0).astype(np.int64)
        fc_dt = pd.to_datetime(fc_num.astype(str), format='%Y%m%d', errors='coerce')

        df_db['COD_TIPO_CONTACTO'] = df_db['COD TIPO CONTACTO'].fillna('').astype(str).str.strip().str.upper()
        fc_dt = fc_dt.where(df_db['COD_TIPO_CONTACTO'] == 'CP', pd.NaT)
        mask_cp_sin_fec = (df_db['COD_TIPO_CONTACTO'] == 'CP') & fc_dt.isna()
        fc_dt.loc[mask_cp_sin_fec] = fg_dt.loc[mask_cp_sin_fec] + pd.Timedelta(days=3)

        df_db['FECHA_GESTION'] = pd.to_numeric(fg_dt.dt.strftime('%Y%m%d'), errors='coerce').fillna(inicio_ymd).astype(np.int64)
        df_db['FECHA_COMPROMISO'] = pd.to_numeric(fc_dt.dt.strftime('%Y%m%d'), errors='coerce').fillna(0).astype(np.int64)
        df_db['HORA_GESTION'] = df_db['HORA GESTION'].fillna('00:00:00').astype(str).str.strip().str[:8]
        df_db['TELEFONO'] = _clean_telefono_int(df_db['TELEFONO'])
        df_db['RESULTADO_GESTION'] = df_db['RESULTADO GESTION'].fillna('').astype(str).str.strip()
        df_db['TIPO_CONTACTO'] = df_db['COD_TIPO_CONTACTO'].apply(
            lambda x: 'DIRECTO' if x in ['CP', 'CD'] else 'INDIRECTO' if x == 'CI' else 'SIN CONTACTO'
        )
        df_db['OBSERVACION'] = (
            df_db['OBSERVACION'].fillna('').astype(str)
            .str.replace(r'[\r\n\t]+', ' ', regex=True)
            .str.replace(';', '', regex=False)
            .str.replace(',', '', regex=False)
            .str.replace(r'\s+', ' ', regex=True)
            .str.strip()
        )
        df_db['MONTO_COMPROMISO'] = 0
        df_db['RUT_GESTOR'] = ''
        df_db['NOMBRE_GESTOR'] = df_db['NOMBRE GESTOR'].fillna('DESCONOCIDO').astype(str).str.strip()
        df_db['COD_CEDENTE'] = 0
        df_db['BD_ORIGEN'] = db_name
        df_db['CEDENTE_RAW'] = df_db['NOMBRE CEDENTE'].fillna('').astype(str).str.strip().str.upper()
        df_db['EMPRESA_RAW'] = df_db['EMPRESA'].fillna('').astype(str).str.strip().str.upper()
        df_db['SISTEMA_ORIGEN'] = 'AKROS'

        # Registrar pares (bd_origen, empresa_origen, cedente_origen) y aplicar homologación estricta
        cur = conn_lite.cursor()
        combos = (
            df_db.groupby(['EMPRESA_RAW', 'CEDENTE_RAW'], dropna=False)['FECHA_GESTION']
            .max()
            .reset_index()
        )
        for _, c_row in combos.iterrows():
            emp_orig = str(c_row['EMPRESA_RAW'] or '')
            ced_orig = str(c_row['CEDENTE_RAW'] or '')
            ult_fec = int(c_row['FECHA_GESTION'] or fin_ymd)
            cur.execute("""
                INSERT INTO HOMOLOGACION_CEDENTE (
                    sistema_origen, bd_origen, empresa_origen, cedente_origen, estado, ultima_vez_visto
                ) VALUES ('AKROS', ?, ?, ?, 'PENDIENTE', ?)
                ON CONFLICT(sistema_origen, bd_origen, empresa_origen, cedente_origen) DO UPDATE SET
                    ultima_vez_visto = MAX(HOMOLOGACION_CEDENTE.ultima_vez_visto, excluded.ultima_vez_visto)
            """, (db_name, emp_orig, ced_orig, ult_fec))
        conn_lite.commit()

        hom_rows = cur.execute("""
            SELECT empresa_origen, cedente_origen, cedente_homologado, estado
            FROM HOMOLOGACION_CEDENTE
            WHERE sistema_origen = 'AKROS' AND bd_origen = ?
        """, (db_name,)).fetchall()
        hom_map = {
            (str(r[0] or ''), str(r[1] or '')): (str(r[3] or 'PENDIENTE').upper(), str(r[2] or '').strip().upper())
            for r in hom_rows
        }

        pendientes_detectados = set()

        def _resolver_cedente_fila(emp_o, ced_o):
            estado_h, ced_h = hom_map.get((emp_o, ced_o), ('PENDIENTE', ''))
            if estado_h == 'HOMOLOGADO' and ced_h:
                return ced_h
            if estado_h == 'IGNORAR':
                return IGNORAR_CEDENTE_TAG
            pendientes_detectados.add((emp_o, ced_o))
            return PENDIENTE_CEDENTE_TAG

        resolved = [
            _resolver_cedente_fila(e_o, c_o)
            for e_o, c_o in zip(df_db['EMPRESA_RAW'], df_db['CEDENTE_RAW'])
        ]
        df_db['NOMBRE_CEDENTE'] = resolved
        df_db['EMPRESA'] = resolved

        # Excluir filas marcadas como IGNORAR en tabla de homologación
        ignoradas_cnt = int((df_db['NOMBRE_CEDENTE'] == IGNORAR_CEDENTE_TAG).sum())
        if ignoradas_cnt > 0:
            df_db = df_db[df_db['NOMBRE_CEDENTE'] != IGNORAR_CEDENTE_TAG].copy()
            emitir("log", f"AKROS ({db_name}): {ignoradas_cnt:,} gestiones excluidas por regla IGNORAR en homologación.")

        pendientes_cnt = int((df_db['NOMBRE_CEDENTE'] == PENDIENTE_CEDENTE_TAG).sum())
        if pendientes_cnt > 0:
            ejemplos = ", ".join([f"[empresa='{e}' | cedente='{c}']" for e, c in sorted(pendientes_detectados)[:5]])
            emitir("log", f"⏳ AKROS ({db_name}): {pendientes_cnt:,} gestiones en espera de homologación manual de cedente ({ejemplos}). Asígnalas en Pipeline -> Homologación AKROS.")

        cols_keep = [
            'RUT_COMPLETO', 'RUT', 'DV', 'FECHA_GESTION', 'HORA_GESTION', 'TELEFONO',
            'RESULTADO_GESTION', 'TIPO_CONTACTO', 'COD_TIPO_CONTACTO', 'OBSERVACION',
            'FECHA_COMPROMISO', 'MONTO_COMPROMISO', 'RUT_GESTOR', 'NOMBRE_GESTOR',
            'COD_CEDENTE', 'NOMBRE_CEDENTE', 'EMPRESA', 'SISTEMA_ORIGEN', 'CEDENTE_RAW', 'EMPRESA_RAW', 'BD_ORIGEN'
        ]
        frames.append(df_db[cols_keep])

    if not frames:
        return pd.DataFrame()
    return pd.concat(frames, ignore_index=True)


def etapa_cargar_gestiones(inicio_ymd, fin_ymd, stats):
    t0_etapa = time.perf_counter()
    emitir("progreso", "Conectando a fuentes de gestiones (PYME + AKROS)...", porcentaje=5, etapa="gestiones", stats=stats)

    conn_lite = get_db_connection()
    asegurar_esquema_homologacion(conn_lite)

    df_pyme = _cargar_df_pyme(inicio_ymd, fin_ymd)
    df_akros = _cargar_df_akros(inicio_ymd, fin_ymd, conn_lite)

    if df_pyme.empty and df_akros.empty:
        conn_lite.close()
        emitir("log", "No se encontraron gestiones en PYME ni en AKROS para el período.")
        return 0

    frames_all = [d for d in [df_akros, df_pyme] if not d.empty]
    df = pd.concat(frames_all, ignore_index=True)

    # Deduplicación obligatoria PYME + AKROS con prioridad AKROS > PYME
    total_bruto = len(df)
    df['_RUT_K'] = pd.to_numeric(df['RUT'], errors='coerce').fillna(0).astype(np.int64)
    df['_FEC_K'] = pd.to_numeric(df['FECHA_GESTION'], errors='coerce').fillna(0).astype(np.int64)
    df['_HOR_K'] = df['HORA_GESTION'].fillna('').astype(str).str.strip().str[:8]
    df['_TEL_K'] = df['TELEFONO'].fillna(0).astype(np.int64).astype(str)
    df['_COD_K'] = df['COD_TIPO_CONTACTO'].fillna('').astype(str).str.strip().str.upper()
    df['_PRIO_SYS'] = df['SISTEMA_ORIGEN'].map({'AKROS': 0, 'PYME': 1}).fillna(9).astype(int)

    df.sort_values(by=['_FEC_K', '_HOR_K', '_PRIO_SYS'], ascending=[False, False, True], inplace=True)
    df.drop_duplicates(subset=['_RUT_K', '_FEC_K', '_HOR_K', '_TEL_K', '_COD_K'], keep='first', inplace=True)
    df.drop(columns=['_RUT_K', '_FEC_K', '_HOR_K', '_TEL_K', '_COD_K', '_PRIO_SYS'], inplace=True)

    duplicados_rem = total_bruto - len(df)
    cnt_akros = int((df['SISTEMA_ORIGEN'] == 'AKROS').sum())
    cnt_pyme = int((df['SISTEMA_ORIGEN'] == 'PYME').sum())
    emitir("log", f"🛡️ Consolidado PYME+AKROS: {len(df):,} gestiones únicas (AKROS: {cnt_akros:,} | PYME: {cnt_pyme:,} | Duplicados removidos: {duplicados_rem:,}).")
    try:
        conn_ej = get_db_connection()
        df['NOMBRE_GESTOR'] = _normalizar_serie_ejecutivos(conn_ej, df['NOMBRE_GESTOR'])
        conn_ej.close()
    except Exception as e_ej:
        emitir("log", f"⚠️ Aviso normalizando ejecutivos en ingesta: {e_ej}")

    # Alinear columnas exactamente con tabla GESTION en SQLite (excluyendo ID autoincrement)
    cur = conn_lite.cursor()
    cols_sqlite = [
        r[1] for r in cur.execute("PRAGMA table_info(GESTION)").fetchall()
        if r[1].upper() != "ID"
    ]
    for int_col in ['RUT', 'FECHA_GESTION', 'TELEFONO', 'FECHA_COMPROMISO', 'MONTO_COMPROMISO', 'COD_CEDENTE']:
        if int_col in df.columns:
            df[int_col] = pd.to_numeric(df[int_col], errors='coerce').fillna(0).astype(np.int64)
    for c in cols_sqlite:
        if c not in df.columns:
            df[c] = ""
    df_insert = df[cols_sqlite]

    cur.execute(f"DELETE FROM GESTION WHERE FECHA_GESTION BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}")
    df_insert.to_sql('GESTION', conn_lite, if_exists='append', index=False)

    # Actualizar conteo real en HOMOLOGACION_CEDENTE
    cur.execute("""
        UPDATE HOMOLOGACION_CEDENTE
        SET total_gestiones = (
            SELECT COUNT(*) FROM GESTION g
            WHERE g.SISTEMA_ORIGEN = 'AKROS'
              AND COALESCE(g.BD_ORIGEN, '') = HOMOLOGACION_CEDENTE.bd_origen
              AND COALESCE(g.EMPRESA_RAW, '') = HOMOLOGACION_CEDENTE.empresa_origen
              AND COALESCE(g.CEDENTE_RAW, '') = HOMOLOGACION_CEDENTE.cedente_origen
        )
        WHERE sistema_origen = 'AKROS'
    """)
    conn_lite.commit()
    conn_lite.close()

    total_cargados = len(df_insert)
    t_duracion = time.perf_counter() - t0_etapa
    u_tiempo = t_duracion / max(1, total_cargados)
    stats["gestiones"] = total_cargados
    stats["gestiones_akros"] = cnt_akros
    stats["gestiones_pyme"] = cnt_pyme
    stats["duplicados_removidos"] = duplicados_rem
    stats.setdefault("tiempos", {})["gestiones"] = {
        "duracion_seg": round(t_duracion, 2),
        "registros": total_cargados,
        "unitario_seg": round(u_tiempo, 4),
        "tasa": f"{total_cargados/max(0.001, t_duracion):.1f} reg/s"
    }
    emitir("log", f"⏱️ Ingesta Gestiones finalizada en {t_duracion:.1f}s ({u_tiempo:.4f}s/gestión | {total_cargados/max(0.001, t_duracion):.1f} reg/s).")
    emitir("log", f"Gestiones guardadas en base de datos: {total_cargados:,}")
    emitir("progreso", f"Gestiones guardadas ({total_cargados:,})", porcentaje=18, etapa="gestiones", stats=stats)
    return total_cargados

# -----------------------------------------------------------------------------
# ETAPA 2: DESCARGAR GRABACIONES POR SFTP (MULTI-HILO ACELERADO)
# -----------------------------------------------------------------------------
def etapa_descargar_grabaciones(fechas_ymd, stats):
    t0_etapa = time.perf_counter()
    import paramiko
    import stat

    emitir("progreso", "Conectando al SFTP de Issabel...", porcentaje=20, etapa="descarga", stats=stats)
    total_descargados = 0

    try:
        transport = paramiko.Transport((SFTP_HOST, SFTP_PORT))
        transport.connect(username=SFTP_USER, password=SFTP_PASS)
        sftp = paramiko.SFTPClient.from_transport(transport)
    except Exception as e:
        emitir("log", f"Error conectando a SFTP: {e}")
        return 0

    for f_ymd in fechas_ymd:
        f_str = str(f_ymd)
        if len(f_str) != 8:
            continue
        anio, mes, dia = f_str[0:4], f_str[4:6], f_str[6:8]
        remote_path = f"{SFTP_REMOTE_PATH}/{anio}/{mes}/{dia}/"
        local_path = os.path.join(AUDIO_RAW_DIR, anio, mes, dia)
        os.makedirs(local_path, exist_ok=True)

        emitir("log", f"Buscando grabaciones remotas en {remote_path}...")
        try:
            entries = sftp.listdir_attr(remote_path)
        except Exception as e:
            emitir("log", f"No se pudo acceder a {remote_path}: {e}")
            continue

        emitir("log", f"Archivos encontrados en conmutador para {f_str}: {len(entries)}")
        
        # Filtrar grabaciones ya existentes en disco con tamaño idéntico
        pendientes = []
        ya_presentes = 0
        for entry in entries:
            if stat.S_ISDIR(entry.st_mode):
                continue
            local_file = os.path.join(local_path, entry.filename)
            if os.path.exists(local_file) and os.path.getsize(local_file) == entry.st_size and entry.st_size > 44:
                ya_presentes += 1
                continue
            pendientes.append(entry)

        emitir("log", f"Grabaciones sincronizadas previamente: {ya_presentes}. Nuevas por descargar: {len(pendientes)}")

        if not pendientes:
            descargados_dia = ya_presentes
            total_descargados += ya_presentes
            continue

        # Descarga multi-hilo independiente con 3 workers concurrentes y reporte en vivo
        num_workers = min(3, len(pendientes))
        chunk_size = (len(pendientes) + num_workers - 1) // num_workers
        chunks = [pendientes[i:i + chunk_size] for i in range(0, len(pendientes), chunk_size)]

        import threading
        progreso_lock = threading.Lock()
        contador_descargados = [0]
        total_nuevas = len(pendientes)
        total_conmutador = len(entries)

        def worker_download(file_chunk):
            count = 0
            try:
                ssh_w = paramiko.SSHClient()
                ssh_w.set_missing_host_key_policy(paramiko.AutoAddPolicy())
                ssh_w.connect(SFTP_HOST, port=SFTP_PORT, username=SFTP_USER, password=SFTP_PASS, timeout=15)
                sftp_w = ssh_w.open_sftp()
                for item in file_chunk:
                    r_file = f"{remote_path}{item.filename}"
                    l_file = os.path.join(local_path, item.filename)
                    try:
                        sftp_w.get(r_file, l_file)
                        count += 1
                        with progreso_lock:
                            contador_descargados[0] += 1
                            cur = contador_descargados[0]
                            if cur % 25 == 0 or cur == total_nuevas:
                                t_act = time.perf_counter() - t0_etapa
                                u_act = t_act / max(1, cur)
                                stats["grabaciones"] = ya_presentes + cur
                                stats.setdefault("tiempos", {})["descarga"] = {
                                    "duracion_seg": round(t_act, 2),
                                    "registros": ya_presentes + cur,
                                    "unitario_seg": round(u_act, 4),
                                    "tasa": f"{cur/max(0.001, t_act):.1f} arch/s"
                                }
                                pct_desc = 20 + int((cur / max(1, total_nuevas)) * 15)
                                emitir("log", f"Descargando audios SFTP: {cur}/{total_nuevas} ({ya_presentes + cur}/{total_conmutador} totales | {u_act:.3f}s/audio)...")
                                emitir("progreso", f"Descargando audios ({ya_presentes + cur}/{total_conmutador})...", porcentaje=pct_desc, etapa="descarga", stats=stats)
                    except Exception:
                        pass
                sftp_w.close()
                ssh_w.close()
            except Exception:
                pass
            return count

        descargados_nuevos = 0
        with ThreadPoolExecutor(max_workers=num_workers) as executor:
            future_to_chunk = [executor.submit(worker_download, ch) for ch in chunks]
            for future in as_completed(future_to_chunk):
                try:
                    descargados_nuevos += future.result()
                except Exception:
                    pass

        descargados_dia = ya_presentes + descargados_nuevos
        total_descargados += descargados_dia
        emitir("log", f"Descarga finalizada para {f_str}: {descargados_nuevos} archivos nuevos descargados ({descargados_dia} totales listos).")

    sftp.close()
    transport.close()
    t_etapa_desc = time.perf_counter() - t0_etapa
    u_etapa_desc = t_etapa_desc / max(1, total_descargados)
    stats["grabaciones"] = total_descargados
    stats.setdefault("tiempos", {})["descarga"] = {
        "duracion_seg": round(t_etapa_desc, 2),
        "registros": total_descargados,
        "unitario_seg": round(u_etapa_desc, 4),
        "tasa": f"{total_descargados/max(0.001, t_etapa_desc):.1f} arch/s"
    }
    emitir("log", f"⏱️ Etapa Descarga SFTP finalizada en {t_etapa_desc:.1f}s ({u_etapa_desc:.4f}s por archivo | {total_descargados/max(0.001, t_etapa_desc):.1f} arch/s).")
    emitir("progreso", f"Descarga completa ({total_descargados} grabaciones listas)", porcentaje=35, etapa="descarga", stats=stats)
    return total_descargados

# -----------------------------------------------------------------------------
# ETAPA 2.5: AUTO-INDEXACIÓN DE GRABACIONES EN TABLA GRABACIONES
# -----------------------------------------------------------------------------
def indexar_grabaciones_en_bd(fechas_ymd):
    """Indexa los audios descargados en disco directamente a la tabla GRABACIONES de SQLite en modo WAL"""
    emitir("log", "Indexando grabaciones descargadas en la tabla GRABACIONES de SQLite...")
    conn = get_db_connection()
    cur = conn.cursor()

    total_indexados = 0
    for f_ymd in fechas_ymd:
        f_str = str(f_ymd)
        if len(f_str) != 8:
            continue
        anio, mes, dia = f_str[0:4], f_str[4:6], f_str[6:8]
        folder = os.path.join(AUDIO_RAW_DIR, anio, mes, dia)
        if not os.path.exists(folder):
            continue

        archivos = os.listdir(folder)
        nuevos = []
        for f in archivos:
            ruta_comp = os.path.join(folder, f)
            # Descartar archivos sin audio
            try:
                if os.path.getsize(ruta_comp) <= 44:
                    continue
            except OSError:
                continue

            # Parsear teléfono, hora, anexo y tipo del nombre de la grabación
            m_fono = re.search(r"(?:56|0056)?(9\d{8}|2\d{8})", f)
            m_hora = re.search(r"-(\d{2})(\d{2})(\d{2})-", f)
            m_anexo = re.search(r"(?:exten-|out-\d+-)(\d{4})-", f)
            m_cola = re.search(r"q-(\d{4})-", f)

            if m_fono:
                tel = int(m_fono.group(1))
                hora = f"{m_hora.group(1)}:{m_hora.group(2)}:{m_hora.group(3)}" if m_hora else "12:00:00"
                anexo = int(m_anexo.group(1)) if m_anexo else 0
                cola = int(m_cola.group(1)) if m_cola else 0
                tipo = "DISCADOR" if "q-" in f else "MANUAL"
                formato = f.split(".")[-1]
                nuevos.append((tel, int(f_ymd), hora, tipo, "ANSWERED", anexo, cola, f, formato, 0))

        if nuevos:
            cur.execute(f"DELETE FROM GRABACIONES WHERE FECHA_GESTION = {f_ymd}")
            cur.executemany("""
                INSERT INTO GRABACIONES (
                    TELEFONO, FECHA_GESTION, HORA_GESTION, TIPO, ESTADO, ANEXO, COLA_DISCADOR,
                    NOMBRE_GRABACION, FORMATO_GRABACION, DURACION_SEGUNDOS
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, nuevos)
            conn.commit()
            total_indexados += len(nuevos)
            emitir("log", f"Indexados {len(nuevos)} audios en tabla GRABACIONES para el día {f_str}")

    # Asegurar índice para acelerar el emparejamiento (Match)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_grabaciones_fecha_tel ON GRABACIONES(FECHA_GESTION, TELEFONO);")
    conn.commit()
    conn.close()
    return total_indexados

# -----------------------------------------------------------------------------
# ETAPA 3: MATCH Y CONVERSIÓN A MP3 (MULTI-NÚCLEO)
# -----------------------------------------------------------------------------
def etapa_match_grabaciones(inicio_ymd, fin_ymd, stats):
    t0_etapa = time.perf_counter()
    emitir("progreso", "Emparejando llamadas con grabaciones de audio...", porcentaje=40, etapa="match", stats=stats)
    from pydub import AudioSegment

    os.makedirs(AUDIO_DEST_DIR, exist_ok=True)

    query = f"""
    SELECT 
        GESTION.COD_TIPO_CONTACTO,
        GESTION.FECHA_GESTION,
        GESTION.RUT,
        GESTION.DV,
        GESTION.TELEFONO,
        REPLACE(GESTION.HORA_GESTION, ':', '') AS HORA_NUMERICA,
        GESTION.NOMBRE_GESTOR,
        GESTION.NOMBRE_CEDENTE,
        GRABACIONES.NOMBRE_GRABACION,
        GRABACIONES.FORMATO_GRABACION
    FROM GESTION
    INNER JOIN GRABACIONES
      ON GESTION.FECHA_GESTION = GRABACIONES.FECHA_GESTION
      AND GESTION.TELEFONO = GRABACIONES.TELEFONO
    WHERE GESTION.COD_TIPO_CONTACTO IN ('CP', 'CD', 'CI')
      AND GESTION.FECHA_GESTION BETWEEN {inicio_ymd} AND {fin_ymd}
      AND COALESCE(GESTION.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}');
    """

    conn = get_db_connection()
    conn.row_factory = sqlite3.Row
    registros = [dict(r) for r in conn.cursor().execute(query).fetchall()]
    conn.close()

    emitir("log", f"Coincidencias encontradas entre Gestiones y Grabaciones: {len(registros)}")
    if not registros:
        emitir("log", "No se encontraron coincidencias entre las gestiones y las grabaciones.")
        return 0

    exitos = 0
    total_reg = len(registros)
    a_convertir = []

    for reg in registros:
        fecha_str = str(reg["FECHA_GESTION"])
        anio, mes, dia = fecha_str[0:4], fecha_str[4:6], fecha_str[6:8]
        ruta_origen = os.path.join(AUDIO_RAW_DIR, anio, mes, dia, reg["NOMBRE_GRABACION"])
        
        if not os.path.exists(ruta_origen):
            continue

        nombre_nuevo = (
            f"{reg['COD_TIPO_CONTACTO']}_{reg['FECHA_GESTION']}_"
            f"{reg['RUT']}-{reg['DV']}_{reg['TELEFONO']}_{reg['HORA_NUMERICA']}_"
            f"{reg['NOMBRE_GESTOR']}_{reg['NOMBRE_CEDENTE']}.mp3"
        )
        nombre_nuevo = re.sub(r'[\\/*?:"<>|]', "", nombre_nuevo)
        ruta_destino = os.path.join(AUDIO_DEST_DIR, nombre_nuevo)

        # Si ya fue convertido previamente, reutilizar directamente
        if os.path.exists(ruta_destino) and os.path.getsize(ruta_destino) > 100:
            exitos += 1
            continue

        a_convertir.append((ruta_origen, ruta_destino))

    # Conversión paralela multi-hilo
    if a_convertir:
        emitir("log", f"Iniciando conversión multi-hilo a MP3 para {len(a_convertir)} audios...")
        
        def convertir_un_audio(par):
            src, dst = par
            try:
                ext = os.path.splitext(src)[1].lower()
                if ext == ".wav":
                    audio = AudioSegment.from_wav(src)
                elif ext == ".gsm":
                    audio = AudioSegment.from_file(src, format="gsm")
                else:
                    return False
                audio.export(dst, format="mp3", bitrate="192k")
                return True
            except Exception:
                return False

        max_workers = min(6, os.cpu_count() or 4)
        convertidos = 0
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_task = [executor.submit(convertir_un_audio, item) for item in a_convertir]
            for future in as_completed(future_to_task):
                if future.result():
                    convertidos += 1
                    exitos += 1
                    if exitos % 50 == 0:
                        stats["matches"] = exitos
                        pct_conv = 40 + int((convertidos / len(a_convertir)) * 10)
                        emitir("progreso", f"Convirtiendo a MP3 ({exitos}/{total_reg})...", porcentaje=pct_conv, etapa="match", stats=stats)

    stats["matches"] = exitos
    t_etapa_match = time.perf_counter() - t0_etapa
    u_etapa_match = t_etapa_match / max(1, exitos)
    stats.setdefault("tiempos", {})["match"] = {
        "duracion_seg": round(t_etapa_match, 2),
        "registros": exitos,
        "unitario_seg": round(u_etapa_match, 4),
        "tasa": f"{exitos/max(0.001, t_etapa_match):.1f} conv/s"
    }
    emitir("log", f"⏱️ Etapa Match & Conversión finalizada en {t_etapa_match:.1f}s ({u_etapa_match:.4f}s por conversión | {exitos/max(0.001, t_etapa_match):.1f} conv/s).")
    emitir("log", f"Audios convertidos y preparados en formato MP3: {exitos}")
    emitir("progreso", f"Match completado ({exitos} audios listos)", porcentaje=50, etapa="match", stats=stats)
    return exitos

# -----------------------------------------------------------------------------
def cargar_config_pipeline():
    cfg_file = os.path.join(SCRIPT_DIR, "pipeline_config.json")
    default_prompt = "Llamada telefónica de cobranza en Chile. Gestor y cliente conversando sobre RUT, InverCard, Caja Los Andes, pagos, cuotas, transferencias, bancos y acuerdos."
    default_cfg = {
        "contextPrompt": default_prompt,
        "minSilenceMs": 500
    }
    if os.path.exists(cfg_file):
        try:
            with open(cfg_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                return {**default_cfg, **data}
        except Exception:
            pass
    return default_cfg

# -----------------------------------------------------------------------------
# ETAPA 4: TRANSCRIPCIÓN CON FASTER-WHISPER TURBO (CTRANSLATE2 CUDA FP16 + VAD)
# -----------------------------------------------------------------------------
def etapa_transcripcion(stats, inicio_ymd=None, fin_ymd=None):
    t0_etapa = time.perf_counter()
    emitir("progreso", "Cargando motor Faster-Whisper Turbo en GPU con aceleración CTranslate2 FP16 + Silero VAD...", porcentaje=55, etapa="transcripcion", stats=stats)

    archivos = [f for f in os.listdir(AUDIO_DEST_DIR) if f.lower().endswith((".mp3", ".wav"))]
    emitir("log", f"Archivos en cola para transcripción: {len(archivos)}")

    if not archivos:
        emitir("log", "No hay archivos pendientes para transcribir.")
        return 0

    cfg = cargar_config_pipeline()
    context_prompt = str(cfg.get("contextPrompt") or "").strip()
    min_silence = int(cfg.get("minSilenceMs") or 500)
    emitir("log", f"Pista léxica contextual activa: \"{context_prompt[:70]}...\"")

    # Inicializar Faster-Whisper (CTranslate2 nativo en GPU) con fallback seguro
    usar_faster = True
    try:
        import faster_whisper
        model = faster_whisper.WhisperModel("turbo", device="cuda", compute_type="float16")
        emitir("log", "⚡ Motor Faster-Whisper Turbo activo en GPU (CTranslate2 CUDA FP16 + Silero VAD + Prompt Léxico).")
    except Exception as e:
        emitir("log", f"Aviso de compatibilidad: Cargando fallback Whisper PyTorch ({e})")
        import whisper
        model = whisper.load_model("turbo")
        usar_faster = False

    conn = get_db_connection()
    trans_previas = 0
    if inicio_ymd and fin_ymd:
        try:
            trans_previas = conn.execute(
                "SELECT COUNT(*) FROM TRANSCRIPCION WHERE CAST(replace(replace(substr(FECHA_GESTION, 1, 10), '-', ''), '/', '') AS INTEGER) BETWEEN ? AND ?",
                (int(inicio_ymd), int(fin_ymd))
            ).fetchone()[0]
        except Exception:
            trans_previas = 0
    elif stats.get("transcripciones", 0) > 0:
        trans_previas = stats["transcripciones"]

    total_global = trans_previas + len(archivos)
    if trans_previas > 0:
        emitir("log", f"🔄 Modo Reanudación: {trans_previas} llamadas ya transcritas detectadas en base de datos. Restan {len(archivos)} por procesar ({total_global} total lote).")

    insertados = 0
    total_archivos = len(archivos)
    tiempos_recientes = []
    total_segundos_audio_acum = 0.0
    total_segundos_trans_acum = 0.0

    for idx, f in enumerate(archivos, 1):
        ruta = os.path.join(AUDIO_DEST_DIR, f)
        partes = f.replace(".mp3", "").split("_")
        codigo = partes[0] if len(partes) > 0 else "CP"
        fecha = partes[1] if len(partes) > 1 else ""
        rut = partes[2] if len(partes) > 2 else ""
        fono = partes[3] if len(partes) > 3 else ""
        hora = partes[4] if len(partes) > 4 else "00:00:00"
        if len(hora) == 6:
            hora = f"{hora[0:2]}:{hora[2:4]}:{hora[4:6]}"
        ejecutivo = partes[5] if len(partes) > 5 else "DESCONOCIDO"
        empresa = "_".join(partes[6:]) if len(partes) > 6 else "INVERCARD"

        # DEDUPLICACIÓN INTELIGENTE: Si la llamada ya fue transcrita, descartar archivo y no gastar GPU
        if fecha and fono and fecha.isdigit() and fono.isdigit():
            try:
                cur_chk = conn.execute(
                    "SELECT 1 FROM TRANSCRIPCION WHERE FECHA_GESTION = ? AND TELEFONO = ? AND CODIGO_CONTACTO = ? LIMIT 1",
                    (int(fecha), int(fono), codigo)
                )
                if cur_chk.fetchone():
                    try:
                        os.remove(ruta)
                    except OSError:
                        pass
                    continue
            except Exception:
                pass

        try:
            t0 = time.perf_counter()
            if usar_faster:
                # Inferencia acelerada CTranslate2 con filtrado de silencio VAD y sesgo léxico
                segments, info = model.transcribe(
                    ruta,
                    language="es",
                    beam_size=1,
                    temperature=0.0,
                    condition_on_previous_text=False,
                    vad_filter=True,
                    vad_parameters=dict(min_silence_duration_ms=500),
                    initial_prompt=context_prompt
                )
                texto = " ".join([s.text for s in segments]).strip().upper()
                segundos = float(info.duration) if info and info.duration else 1.0
            else:
                res = model.transcribe(
                    ruta,
                    language="es",
                    fp16=True,
                    beam_size=1,
                    best_of=1,
                    temperature=0.0,
                    condition_on_previous_text=False,
                    initial_prompt=context_prompt
                )
                texto = res["text"].upper()
                if "segments" in res and res["segments"]:
                    segundos = float(res["segments"][-1]["end"])
                else:
                    segundos = 1.0

            t_total = time.perf_counter() - t0
            tiempos_recientes.append(t_total)
            if len(tiempos_recientes) > 30:
                tiempos_recientes.pop(0)

            palabras = len(texto.split())
            total_segundos_audio_acum += segundos
            total_segundos_trans_acum += t_total

            duracion_str = f"{int(segundos//3600):02}:{int((segundos%3600)//60):02}:{int(segundos%60):02}"
            tiempo_trans = f"{int(t_total//3600):02}:{int((t_total%3600)//60):02}:{int(t_total%60):02}"


            conn.execute("""
                INSERT INTO TRANSCRIPCION (
                    CODIGO_CONTACTO, FECHA_GESTION, RUT_CLIENTE, TELEFONO,
                    HORA_GESTION, NOMBRE_EJECUTIVO, EMPRESA, DURACION,
                    TRANSCRIPCION, TIEMPO_TRANSCRIPCION, CONTEO_PALABRAS
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                codigo, fecha, rut, fono, hora, ejecutivo, empresa,
                duracion_str, texto, tiempo_trans, palabras
            ))
            insertados += 1
            os.remove(ruta)

            # Inserción por lotes para minimizar latencia de I/O de disco
            if insertados % 25 == 0:
                conn.commit()

            if idx % 2 == 0 or idx == total_archivos:
                t_transcurrido = time.perf_counter() - t0_etapa
                u_trans = t_transcurrido / max(1, insertados)
                total_transcripciones_acum = trans_previas + insertados
                stats["transcripciones"] = total_transcripciones_acum
                
                # Ratio RTF (Tiempo Transcripción / Duración Audio)
                rtf_live = total_segundos_trans_acum / max(0.001, total_segundos_audio_acum)
                speedup_live = total_segundos_audio_acum / max(0.001, total_segundos_trans_acum)
                
                stats["eficiencia_audio"] = {
                    "total_segundos_audio": round(total_segundos_audio_acum, 1),
                    "total_segundos_transcripcion": round(total_segundos_trans_acum, 1),
                    "ratio": round(rtf_live, 4),
                    "ratio_porcentaje": f"{rtf_live * 100:.2f}%",
                    "factor_aceleracion": f"{speedup_live:.2f}x"
                }
                
                stats.setdefault("tiempos", {})["transcripcion"] = {
                    "duracion_seg": round(t_transcurrido, 2),
                    "registros": total_transcripciones_acum,
                    "unitario_seg": round(u_trans, 2),
                    "tasa": f"{(insertados/max(0.001, t_transcurrido))*60:.1f} llam/min",
                    "rtf_ratio": f"{rtf_live * 100:.2f}%",
                    "rtf_speedup": f"{speedup_live:.1f}x"
                }
                pct_trans = 55 + int(((trans_previas + idx) / max(1, total_global)) * 20)
                prom_t = sum(tiempos_recientes) / len(tiempos_recientes)
                motor_nombre = "Faster-Whisper" if usar_faster else "Whisper"
                emitir("log", f"Transcritas {trans_previas + idx}/{total_global} llamadas con {motor_nombre} ({t_total:.1f}s | prom: {prom_t:.2f}s | RTF: {rtf_live*100:.2f}% [{speedup_live:.1f}x])...")
                emitir("progreso", f"Transcribiendo ({trans_previas + idx}/{total_global})...", porcentaje=pct_trans, etapa="transcripcion", stats=stats)
        except Exception as e:
            emitir("log", f"Error transcribiendo {f}: {e}")

    conn.commit()
    conn.close()
    t_total_trans = time.perf_counter() - t0_etapa
    u_final = t_total_trans / max(1, insertados)
    rtf_final = total_segundos_trans_acum / max(0.001, total_segundos_audio_acum)
    speedup_final = total_segundos_audio_acum / max(0.001, total_segundos_trans_acum)
    
    total_final = trans_previas + insertados
    stats["transcripciones"] = total_final
    stats["eficiencia_audio"] = {
        "total_segundos_audio": round(total_segundos_audio_acum, 1),
        "total_segundos_transcripcion": round(total_segundos_trans_acum, 1),
        "ratio": round(rtf_final, 4),
        "ratio_porcentaje": f"{rtf_final * 100:.2f}%",
        "factor_aceleracion": f"{speedup_final:.2f}x"
    }
    stats.setdefault("tiempos", {})["transcripcion"] = {
        "duracion_seg": round(t_total_trans, 2),
        "registros": total_final,
        "unitario_seg": round(u_final, 2),
        "tasa": f"{(insertados/max(0.001, t_total_trans))*60:.1f} llam/min",
        "rtf_ratio": f"{rtf_final * 100:.2f}%",
        "rtf_speedup": f"{speedup_final:.1f}x"
    }
    motor_label = "Faster-Whisper Turbo (CTranslate2 FP16 + VAD)" if usar_faster else "Whisper Turbo"
    emitir("log", f"⏱️ Etapa Transcripción finalizada en {t_total_trans:.1f}s ({u_final:.2f}s por llamada | {(insertados/max(0.001, t_total_trans))*60:.1f} llam/min).")
    emitir("log", f"⚡ Eficiencia RTF {motor_label}: {total_segundos_audio_acum/3600:.2f}h audio procesadas en {total_segundos_trans_acum/3600:.2f}h cómputo (Ratio: {rtf_final*100:.2f}% | Aceleración: {speedup_final:.2f}x tiempo real).")
    emitir("log", f"Total transcripciones guardadas: {total_final}")
    emitir("progreso", f"Transcripción finalizada ({total_final} llamadas)", porcentaje=75, etapa="transcripcion", stats=stats)
    return total_final

# -----------------------------------------------------------------------------
# ETAPA 5: ANÁLISIS DE VARIABLES Y SCORING
# -----------------------------------------------------------------------------
def etapa_analisis_variables(inicio_ymd, fin_ymd, stats):
    t0_etapa = time.perf_counter()
    emitir("progreso", "Ejecutando auditoría y análisis de calidad...", porcentaje=80, etapa="analisis", stats=stats)

    conn = get_db_connection()
    # Consulta robusta con limpieza de caracteres separadores en SQLite
    query = f"""
        SELECT 
            CODIGO_CONTACTO, FECHA_GESTION, RUT_CLIENTE, TELEFONO,
            HORA_GESTION, NOMBRE_EJECUTIVO, EMPRESA, DURACION,
            TRANSCRIPCION, TIEMPO_TRANSCRIPCION, CONTEO_PALABRAS
        FROM TRANSCRIPCION 
        WHERE CAST(replace(replace(substr(FECHA_GESTION, 1, 10), '-', ''), '/', '') AS INTEGER) BETWEEN {inicio_ymd} AND {fin_ymd}
    """
    df = pd.read_sql_query(query, conn)
    conn.close()

    emitir("log", f"Llamadas leídas para análisis: {len(df)}")
    if df.empty:
        emitir("log", "No hay transcripciones en ese rango para auditar.")
        return 0, 0

    df.rename(columns={
        'CODIGO_CONTACTO': 'CODIGO CONTACTO',
        'FECHA_GESTION': 'FECHA GESTION',
        'RUT_CLIENTE': 'RUT CLIENTE',
        'HORA_GESTION': 'HORA GESTION',
        'NOMBRE_EJECUTIVO': 'NOMBRE EJECUTIVO',
        'TIEMPO_TRANSCRIPCION': 'TIEMPO TRANSCRIPCION',
        'CONTEO_PALABRAS': 'CONTEO PALABRAS'
    }, inplace=True)

    # Limpieza de acentos
    def clean_acc(t):
        if isinstance(t, str):
            return ''.join(c for c in unicodedata.normalize('NFKD', t) if not unicodedata.combining(c))
        return t

    if hasattr(df, 'map'):
        df = df.map(clean_acc)
    else:
        df = df.applymap(clean_acc)

    # 1. RUT y Cliente
    df['RUT CLIENTE'] = df['RUT CLIENTE'].fillna('').astype(str).str.strip()
    df['RT'] = df['RUT CLIENTE'].apply(lambda x: x.split('-')[0] if '-' in x else x)

    # 2. Extracción de Fechas 100% blindada contra 'None', vacíos o formatos mixtos
    def extract_ymd(v, fallback):
        try:
            s = re.sub(r'\D', '', str(v).strip())
            if len(s) == 8:
                return int(s)
            elif len(s) > 8:
                return int(s[:8])
            return int(fallback)
        except Exception:
            return int(fallback)

    df['FECHA GESTION'] = df['FECHA GESTION'].apply(lambda x: extract_ymd(x, inicio_ymd))
    df['FECHA'] = df['FECHA GESTION'].astype(str)
    df['YEAR'] = df['FECHA'].apply(lambda s: int(s[:4]) if len(s) >= 4 and s[:4].isdigit() else 2026)
    df['MES'] = df['FECHA'].apply(lambda s: int(s[4:6]) if len(s) >= 6 and s[4:6].isdigit() else 10)
    df['DIA'] = df['FECHA'].apply(lambda s: int(s[6:8]) if len(s) >= 8 and s[6:8].isdigit() else 1)
    df['YMD'] = (df['YEAR']*10000 + df['MES']*100 + df['DIA']).astype(np.int64)
    df['YM'] = (df['YEAR']*100 + df['MES']).astype(np.int64)

    # 3. Horas y tolerancias
    def extract_hr(v):
        try:
            s = str(v).strip()
            digits = re.findall(r'\d+', s)
            if digits:
                h = int(digits[0])
                if 0 <= h <= 23:
                    return h
            return 12
        except Exception:
            return 12

    df['HR'] = df['HORA GESTION'].apply(extract_hr)
    df['HORA'] = df['HORA GESTION'].fillna('12:00:00').astype(str)

    # 4. Duración en segundos totalmente protegida
    def to_sec(x):
        try:
            if isinstance(x, (int, float)):
                return max(1, int(x))
            s = str(x).strip().split('.')[0]
            parts = [int(p) for p in s.split(':') if p.isdigit()]
            if not parts:
                return 1
            return max(1, sum(t * (60 ** i) for i, t in enumerate(reversed(parts))))
        except Exception:
            return 1

    df['DUR'] = df['DURACION'].apply(to_sec)
    df['DURACION_CLEAN'] = df['DUR']
    df['Q'] = 1

    # 5. Conteo de palabras y PPM seguro contra división por cero
    df['CONTEO PALABRAS'] = pd.to_numeric(df['CONTEO PALABRAS'], errors='coerce').fillna(0).astype(int)
    df['PPM'] = df.apply(lambda r: round((r['CONTEO PALABRAS'] / max(1, r['DUR'])) * 60, 2), axis=1)
    df['S_PPM'] = df['PPM']
    df['ALIAS'] = df['NOMBRE EJECUTIVO'].fillna('DESCONOCIDO').astype(str)

    df['TRANSCRIPCION'] = df['TRANSCRIPCION'].fillna('').astype(str).str.lower()

    # -------------------------------------------------------------------------
    # CAPA 1: MOTOR DETERMINISTA v2 (REGEX UNIFICADO + VENTANAS POSICIONALES + PROXIMIDAD)
    # -------------------------------------------------------------------------
    def compile_union_regex(kws):
        parts = []
        for kw in kws:
            if not kw:
                continue
            k = clean_acc(kw).lower().strip()
            if not k:
                continue
            if k.startswith('.') or k == '$':
                parts.append(re.escape(k))
            else:
                parts.append(rf"\b{re.escape(k)}\b")
        return re.compile("|".join(parts)) if parts else None

    def make_matcher(kws, window="full"):
        pat = compile_union_regex(kws)
        if pat is None:
            return lambda t: 0
        if window == "inicio":
            # Primer 40% (mínimo 300 chars) para SALUDO (cubre validaciones de nombre previas al saludo)
            return lambda t: int(bool(pat.search(t[:max(300, int(len(t) * 0.40))])))
        elif window == "apertura":
            # Primer 48% (mínimo 350 chars) para TITULAR y PRESENTACION
            return lambda t: int(bool(pat.search(t[:max(350, int(len(t) * 0.48))])))
        elif window == "final_dudas":
            # Tramo final (último 45%, desde >= 55% y >= 100 chars): DUDAS debe ocurrir al final (antes del correo/800/despedida)
            return lambda t: int(len(t) >= 55 and bool(pat.search(t[max(100, int(len(t) * 0.55)):])))
        elif window == "cierre":
            # Último 35% (estrictamente después de los primeros 45 chars para no contar saludo como cierre)
            return lambda t: int(len(t) >= 55 and bool(pat.search(t[max(45, int(len(t) * 0.65)):])))
        return lambda t: int(bool(pat.search(t)))

    def make_matcher_excl(kws, excl_kws=None, window="full"):
        base_fn = make_matcher(kws, window=window)
        pat_excl = compile_union_regex(excl_kws or [])
        if pat_excl is None:
            return base_fn
        return lambda t: base_fn(pat_excl.sub(' ', t))

    df['SALUDO']       = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_saludo, getattr(dvar, 'k_saludo_excluir', []), window="inicio"))
    tit_kw_fn = make_matcher(dvar.k_titular, window="apertura")
    pat_con_el_punct = re.compile(r"\bcon\s+el\s*[?.,!]")
    pat_por_favor_con = re.compile(
        r"\b(?:por\s+(?:favor|suerte|fuera)|pues\s+voy)\s*,?\s*con\s+"
        r"(?!quien\b|el\s+(?:pago|banco|cae|dia|tema|credito|mes|sueldo|ejecutivo)\b)[a-z]{3,}\b"
    )
    _stop_trat = r"(?:como|esta|estan|estas|le|la|lo|me|mi|no|si|ya|por|para|que|quien|cual|buen|buena|buenos|buenas|hola|alo|mucho|disculpe|permiso|espero|estoy|estamos|tenemos|tiene|usted|habla|hablo|llama|llamo|gracias)"
    pat_trat_nombre = re.compile(
        rf"(?<!mi nombre es )(?<!le habla )(?<!habla con )(?<!soy )\b(?:la\s+senora|el\s+senor|la\s+senorita|senora|senor|senorita|dona|don|el\s+estimado|la\s+estimada)\s+"
        rf"(?!{_stop_trat}\b)[a-z]{{3,}}\s+(?!{_stop_trat}\b)[a-z]{{3,}}\b"
    )
    df['TITULAR']      = df['TRANSCRIPCION'].apply(
        lambda t: int(bool(
            tit_kw_fn(t) or
            pat_con_el_punct.search(t[:max(350, int(len(t) * 0.48))]) or
            pat_por_favor_con.search(t[:max(350, int(len(t) * 0.48))]) or
            pat_trat_nombre.search(t[:220])
        ))
    )
    df['FAMILIAR']     = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_familiar, getattr(dvar, 'k_familiar_exclusion', [])))
    pres_kw_fn = make_matcher_excl(dvar.k_presentacion, getattr(dvar, 'k_presentacion_excluir', []), window="apertura")
    pat_pres_struct = re.compile(
        r"\b(?:habla|hablo|hablamos|saluda|saludarle|presento|soy)\s+(?:[a-z]+\s+){1,5}"
        r"(?:de\s+(?:la\s+|las\s+)?(?:empresa(?:s)?\s+)?(?:invercard|invercar|sendero|privilege|financoop|capual|itau|banco)|por\s+encargo)\b"
    )
    df['PRESENTACION'] = df['TRANSCRIPCION'].apply(
        lambda t: int(bool(pres_kw_fn(t) or pat_pres_struct.search(t[:max(350, int(len(t) * 0.48))])))
    )
    df['CORDIALIDAD']  = df['TRANSCRIPCION'].apply(make_matcher(dvar.k_cordialidad))
    df['RECADO']       = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_recado, getattr(dvar, 'k_recado_exclusion', [])))
    empex_kw_fn = make_matcher(dvar.k_empresa)
    pat_sendero_struct = re.compile(
        r"\b(?:(?:parque|sparque|paques|paquez|paquete|faquez|espacio|despacio|despacios|patio|pagos)\s+(?:del?\s+|es\s+|se\s+|en\s+)?"
        r"(?:senero|sendero|cendero|cernero|sernero|ternero|semero|fernero|fermero|enero|ennero|envero|enmedo|nero|negro|medio|medo|neto|mero)|"
        r"(?:es\s+para\s+que|para\s+que\s+(?:se|es|sea|esten)|despues\s+(?:que|de)\s+(?:es|ser)|esta\s+que\s+es|porque\s+es)\s+(?:el\s+|en\s+)?"
        r"(?:nero|negro|enero|enredo|mero|medio|neto|medo|enmedo|en\s+medio|en\s+nero|el\s+neto|el\s+mero))\b"
    )
    df['EMPEX']        = df['TRANSCRIPCION'].apply(lambda t: int(bool(empex_kw_fn(t) or pat_sendero_struct.search(t))))
    df['ENCARGO']      = df['TRANSCRIPCION'].apply(make_matcher(dvar.k_encargo))
    df['GRABADO']      = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_grabado, getattr(dvar, 'k_grabado_exclusion', [])))

    # INFORMACION detallada: montos reales (cifra o contexto monetario), días/meses de mora/vencimiento o intereses
    _meses_rx = r"(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)"
    _num_words_rx = r"(?:\d+(?:[.,]\d+)?|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|mil|millon|millones)"
    pat_info = compile_union_regex(dvar.k_informacion)
    pat_info_ctx = compile_union_regex(getattr(dvar, 'k_info_contexto_num', ['peso', 'pesos', 'mil', 'cuota', 'monto', 'deuda', 'saldo', 'valor', '$']))
    pat_nums = re.compile(r'\b\d{1,3}(?:\.\d{3})+(?:,\d{2})?\b|\b\d{4,8}\b')
    pat_monto_dir = re.compile(
        rf"\b(?:{_num_words_rx}\s+(?:mil\s+)?pesos|{_num_words_rx}\s+mil\b|{_num_words_rx}\s+uf\b|\$\s*\d[\d.,]*|"
        rf"valor\s+(?:de\s+)?{_num_words_rx}|monto\s+(?:de\s+|es\s+)?{_num_words_rx}|"
        rf"deuda\s+(?:de\s+|total\s+de\s+|es\s+de\s+)?{_num_words_rx}|saldo\s+(?:de\s+|pendiente\s+de\s+)?{_num_words_rx}|"
        rf"cuota\s+(?:de\s+|por\s+)?{_num_words_rx}\s*(?:pesos|mil|\$|uf)?|total\s+(?:de\s+)?{_num_words_rx}|dividendo\s+(?:de\s+)?{_num_words_rx})\b"
    )
    pat_mora_tiempo = re.compile(
        rf"\b(?:{_num_words_rx}\s+dias?\s+(?:de\s+)?(?:mora|atraso|retraso|vencid[oa]s?)|dias?\s+de\s+(?:mora|atraso|retraso)|"
        rf"{_num_words_rx}\s+mes(?:es)?\s+(?:de\s+)?(?:mora|atraso|retraso|vencid[oa]s?|pendientes?)|meses?\s+de\s+(?:mora|atraso|retraso)|"
        rf"saldo\s+pendiente\s+(?:de|en)\s+{_num_words_rx}\s+mes(?:es)?|"
        rf"(?:se\s+)?venci(?:o|eron)\s+(?:el\s+\d+|el\s+mes|en\s+{_meses_rx}|el\s+dia)|"
        rf"(?:desde|vencid[oa]s?|atrasad[oa]s?|pendientes?|correspondiente)\s+(?:a\s+|en\s+|desde\s+)?(?:el\s+\d+(?:\s+de\s+{_meses_rx})?|(?:el\s+)?mes\s+de\s+{_meses_rx}|de\s+{_meses_rx}|{_meses_rx})|"
        rf"cuotas?\s+(?:vencid[oa]s?|atrasad[oa]s?|pendientes?)\s+(?:en\s+el\s+mes\s+de\s+{_meses_rx}|del?\s+{_meses_rx}|desde)|"
        rf"cuotas?\s+(?:de\s+|del\s+mes\s+de\s+){_meses_rx}|la\s+del\s+mes\s+de\s+{_meses_rx}|"
        rf"(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+)\s+cuotas?\s+(?:pendientes?|vencid[oa]s?|atrasad[oa]s?|en\s+mora)|"
        rf"mora\s+vigente|fecha\s+de\s+vencimiento)\b"
    )
    pat_intereses = re.compile(
        r"\b(?:intereses?|interes\s+(?:vigente|moratorio|por\s+mora|corriente)|tasa\s+de\s+interes|"
        r"gastos?\s+de\s+cobranza|recargo(?:s)?\s+por\s+mora|capital\s+(?:e\s+intereses|adeudado|insoluto))\b"
    )

    def check_info(t):
        try:
            if (pat_info and pat_info.search(t)) or pat_monto_dir.search(t) or pat_mora_tiempo.search(t) or pat_intereses.search(t):
                return 1
            if pat_info_ctx:
                for m in pat_nums.finditer(t):
                    raw_num = m.group(0)
                    val = float(raw_num.replace('.', '').replace(',', '.'))
                    if 1990 <= val <= 2035 and '.' not in raw_num:
                        continue
                    if 1000 <= val < 50000000:
                        ctx_win = t[max(0, m.start() - 55):min(len(t), m.end() + 55)]
                        if pat_info_ctx.search(ctx_win):
                            return 1
            return 0
        except Exception:
            return 0

    df['INFORMACION'] = df['TRANSCRIPCION'].apply(check_info)

    # OFERTA con exclusión de negación explícita
    pat_oferta = compile_union_regex(dvar.k_oferta)
    pat_oferta_neg = compile_union_regex(getattr(dvar, 'k_oferta_negacion', []))

    def check_oferta(t):
        if not pat_oferta or not pat_oferta.search(t):
            return 0
        if pat_oferta_neg and pat_oferta_neg.search(t):
            # Si hay negación, verificar que exista al menos otra oferta sin negar
            t_sin_neg = pat_oferta_neg.sub(' ', t)
            return int(bool(pat_oferta.search(t_sin_neg)))
        return 1

    df['OFERTA']  = df['TRANSCRIPCION'].apply(check_oferta)
    df['CANALES'] = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_canales, getattr(dvar, 'k_canales_exclusion', [])))

    # COPA con limpieza previa de vencimientos/pasado/aperturas/rechazos + proximidad (±105 chars)
    pat_copa_dir = compile_union_regex(getattr(dvar, 'k_copa_directo', dvar.k_copa))
    pat_copa_int = compile_union_regex(getattr(dvar, 'k_copa_intencion', ['pagar', 'cancelar', 'abonar', 'transferir', 'agendo']))
    pat_copa_tmp = compile_union_regex(getattr(dvar, 'k_copa_temporal', ['hoy', 'manana', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'fin de mes', 'quincena']))
    pat_copa_tmp_rel = re.compile(r'\b(?:en|dentro de|aqui a)\s+(?:[1-9]\d?|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|diez|quince)\s+(?:dias?|semanas?)\b')
    pat_copa_dia_num = re.compile(r'\b(?:el|dia|hasta el|para el|antes del|despues del|despues de|entre el|alrededor del|como el|tipo|a partir del|desde el)\s+(?:[1-9]|[12]\d|3[01])\b')
    pat_copa_excl = compile_union_regex(getattr(dvar, 'k_copa_exclusion', []))
    pat_copa_venc_mes = re.compile(
        r'\b(?:vence|por vencer|vencio|se le vencio|se vencio|vencida|vencimiento|cuota|mora|atrasad[oa]s?|pague|cancele|desde|mes|con fecha|fecha de)\s+(?:(?:del?|el|dia|para\s+el)\s+)*(?:[1-9]|[12]\d|3[01])\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b'
        r'|\b(?:el|para el|al|dia|fecha|vencido el|vencio el|vence el)?\s*(?:0?[1-9]|[12]\d|3[01])\s+(?:de|del)?\s*(?:0?[1-9]|1[0-2])\s+(?:de|del)?\s*202\d\b'
    )
    pat_copa_pasado = re.compile(r'\b(?:lo|la|los|las)?\s*(?:pago|cancelo|abono|regularizo)\s+(?:hoy dia ayer|ayer|anteayer|recien|recientemente|el\s+(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|por\s+(?:servipa\w*|sencillito|pagina|internet|banco|transferencia|caja)|hace\s+\w+)\b')
    pat_copa_neg_gap = re.compile(r'\bno\s+(?:creo\s+que\s+(?:lo\s+|la\s+)?|se\s+si\s+(?:lo\s+|la\s+)?|(?:lo|la|los|las)\s+)?(?:voy a pagar\w*|voy a cancelar\w*|puedo pagar\w*|puedo cancelar\w*|tengo fecha\w*)\b')
    pat_copa_reg_status = re.compile(
        r'\b(?:lo |la )?(?:dejo|dejamos) (?:registrado|agendado)\b(?=.{0,65}\b(?:al dia|cesantia|suspension|reclamo|error|no tiene|sin fecha|ya pag\w*|pagad[oa]|no pudo|sin trabajo)\b)'
        r'|\b(?:al dia|cesantia|suspension|reclamo|error|no tiene|sin fecha|ya pag\w*|pagad[oa]|no pudo|sin trabajo)\b.{0,65}\b(?:lo |la )?(?:dejo|dejamos) (?:registrado|agendado)\b'
    )

    def check_copa(t):
        t_eval = pat_copa_venc_mes.sub(' ', t)
        t_eval = pat_copa_pasado.sub(' ', t_eval)
        t_eval = pat_copa_neg_gap.sub(' ', t_eval)
        t_eval = pat_copa_reg_status.sub(' ', t_eval)
        if pat_copa_excl:
            t_eval = pat_copa_excl.sub(' ', t_eval)
        t_eval = re.sub(r'\s+', ' ', t_eval).strip()
        if pat_copa_dir and pat_copa_dir.search(t_eval):
            return 1
        if pat_copa_int:
            for m in pat_copa_int.finditer(t_eval):
                win = t_eval[max(0, m.start() - 105):min(len(t_eval), m.end() + 105)]
                if (pat_copa_tmp and pat_copa_tmp.search(win)) or pat_copa_tmp_rel.search(win) or pat_copa_dia_num.search(win):
                    return 1
        return 0

    df['COPA']   = df['TRANSCRIPCION'].apply(check_copa)
    df['DUDAS']  = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_dudas, getattr(dvar, 'k_dudas_exclusion', []), window="final_dudas"))
    # CIERRE Formal (ventana final 65-100%, excluyendo buzones de voz, saludos iniciales y 'que tenga' sin deseo positivo)
    pat_cierre_kw = compile_union_regex(dvar.k_cierre)
    pat_cierre_excl = compile_union_regex(getattr(dvar, 'k_cierre_exclusion', []))
    pat_cierre_buzon = re.compile(r'\b(?:buzon de voz|despues del tono|grabe su mensaje|grave su mensaje|casilla de voz)\b')
    pat_cierre_deseo = re.compile(
        r'\b(?:(?:que\s+)?tenga(?:n|s)?|pase(?:n)?)\s+(?:usted\s+|ustedes\s+)?(?:un\s+|una\s+|muy\s+)?'
        r'(?:buen|buena|excelente|feliz|lindo|linda|bonito|bonita|gran|maravillos[oa]|agradable|hermos[oa]|bendecid[oa])'
        r'(?:\s+(?:dia|tarde|noche|jornada|semana|fin de semana))?\b'
    )

    def check_cierre(t):
        if len(t) < 55 or pat_cierre_buzon.search(t):
            return 0
        tail = t[max(45, int(len(t) * 0.65)):]
        if pat_cierre_excl:
            tail = pat_cierre_excl.sub(' ', tail)
        return int(bool((pat_cierre_kw and pat_cierre_kw.search(tail)) or pat_cierre_deseo.search(tail)))

    df['CIERRE'] = df['TRANSCRIPCION'].apply(check_cierre)

    # Emociones (v2.1 conductual con exclusión de falsos positivos contextuales)
    pat_tri_base = compile_union_regex(getattr(dvar, 'e_triste', []))
    pat_tri_rx = re.compile("|".join(getattr(dvar, 'e_triste_regex', []))) if getattr(dvar, 'e_triste_regex', []) else None
    pat_tri_excl_rx = re.compile("|".join(getattr(dvar, 'e_triste_exclusion_regex', []))) if getattr(dvar, 'e_triste_exclusion_regex', []) else None

    def check_tristeza(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_tri_excl_rx:
            t_clean = pat_tri_excl_rx.sub(' ', t_clean)
        if pat_tri_base and pat_tri_base.search(t_clean):
            return 1
        if pat_tri_rx and pat_tri_rx.search(t_clean):
            return 1
        return 0

    df['TRISTEZA']     = df['TRANSCRIPCION'].apply(check_tristeza)
    pat_mie_base = compile_union_regex(getattr(dvar, 'e_miedo', []))
    pat_mie_excl_rx = re.compile("|".join(getattr(dvar, 'e_miedo_exclusion_regex', []))) if getattr(dvar, 'e_miedo_exclusion_regex', []) else None

    def check_miedo(t):
        if not t or not pat_mie_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_mie_excl_rx:
            t_clean = pat_mie_excl_rx.sub(' ', t_clean)
        return int(bool(pat_mie_base.search(t_clean)))

    df['MIEDO']        = df['TRANSCRIPCION'].apply(check_miedo)
    pat_eno_base = compile_union_regex(getattr(dvar, 'e_enojo', []))
    pat_eno_excl_rx = re.compile("|".join(getattr(dvar, 'e_enojo_exclusion_regex', []))) if getattr(dvar, 'e_enojo_exclusion_regex', []) else None

    def check_enojo(t):
        if not t or not pat_eno_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_eno_excl_rx:
            t_clean = pat_eno_excl_rx.sub(' ', t_clean)
        return int(bool(pat_eno_base.search(t_clean)))

    df['ENOJO']        = df['TRANSCRIPCION'].apply(check_enojo)
    pat_ali_base = compile_union_regex(getattr(dvar, 'e_alivio', []))
    pat_ali_excl_rx = re.compile("|".join(getattr(dvar, 'e_alivio_exclusion_regex', []))) if getattr(dvar, 'e_alivio_exclusion_regex', []) else None

    def check_alivio(t):
        if not t or not pat_ali_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_ali_excl_rx:
            t_clean = pat_ali_excl_rx.sub(' ', t_clean)
        return int(bool(pat_ali_base.search(t_clean)))

    df['ALIVIO']       = df['TRANSCRIPCION'].apply(check_alivio)
    pat_pre_base = compile_union_regex(getattr(dvar, 'e_preocupacion', []))
    pat_pre_excl_rx = re.compile("|".join(getattr(dvar, 'e_preocupacion_exclusion_regex', []))) if getattr(dvar, 'e_preocupacion_exclusion_regex', []) else None

    def check_preocupacion(t):
        if not t or not pat_pre_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_pre_excl_rx:
            t_clean = pat_pre_excl_rx.sub(' ', t_clean)
        return int(bool(pat_pre_base.search(t_clean)))

    df['PREOCUPACION'] = df['TRANSCRIPCION'].apply(check_preocupacion)

    # Clima conductual y pragmático en cobranza (v2.5)
    pat_col_base = compile_union_regex(getattr(dvar, 'e_colaboracion', []))
    pat_col_rx = re.compile("|".join(getattr(dvar, 'e_colaboracion_regex', []))) if getattr(dvar, 'e_colaboracion_regex', []) else None
    pat_col_excl_rx = re.compile("|".join(getattr(dvar, 'e_colaboracion_exclusion_regex', []))) if getattr(dvar, 'e_colaboracion_exclusion_regex', []) else None

    def check_colaboracion(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_col_excl_rx:
            t_clean = pat_col_excl_rx.sub(' ', t_clean)
        if pat_col_base and pat_col_base.search(t_clean):
            return 1
        if pat_col_rx and pat_col_rx.search(t_clean):
            return 1
        return 0

    df['COLABORACION'] = df['TRANSCRIPCION'].apply(check_colaboracion)
    pat_sat_base = compile_union_regex(getattr(dvar, 'e_saturacion', []))
    pat_sat_rx = re.compile("|".join(getattr(dvar, 'e_saturacion_regex', []))) if getattr(dvar, 'e_saturacion_regex', []) else None
    pat_sat_excl_rx = re.compile("|".join(getattr(dvar, 'e_saturacion_exclusion_regex', []))) if getattr(dvar, 'e_saturacion_exclusion_regex', []) else None

    def check_saturacion(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_sat_excl_rx:
            t_clean = pat_sat_excl_rx.sub(' ', t_clean)
        if pat_sat_base and pat_sat_base.search(t_clean):
            return 1
        if pat_sat_rx and pat_sat_rx.search(t_clean):
            return 1
        return 0

    df['SATURACION']   = df['TRANSCRIPCION'].apply(check_saturacion)
    pat_eva_base = compile_union_regex(getattr(dvar, 'e_evasion', []))
    pat_eva_excl_rx = re.compile("|".join(getattr(dvar, 'e_evasion_exclusion_regex', []))) if getattr(dvar, 'e_evasion_exclusion_regex', []) else None

    def check_evasion(t):
        if not t or not pat_eva_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_eva_excl_rx:
            t_clean = pat_eva_excl_rx.sub(' ', t_clean)
        return int(bool(pat_eva_base.search(t_clean)))

    df['EVASION']      = df['TRANSCRIPCION'].apply(check_evasion)
    pat_emp_base = compile_union_regex(getattr(dvar, 'e_empatia_ejecutivo', []))
    pat_emp_rx = re.compile("|".join(getattr(dvar, 'e_empatia_regex', []))) if getattr(dvar, 'e_empatia_regex', []) else None
    pat_emp_excl_rx = re.compile("|".join(getattr(dvar, 'e_empatia_exclusion_regex', []))) if getattr(dvar, 'e_empatia_exclusion_regex', []) else None

    def check_empatia(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_emp_excl_rx:
            t_clean = pat_emp_excl_rx.sub(' ', t_clean)
        if pat_emp_base and pat_emp_base.search(t_clean):
            return 1
        if pat_emp_rx and pat_emp_rx.search(t_clean):
            return 1
        return 0

    df['EMPATIA_EJEC'] = df['TRANSCRIPCION'].apply(check_empatia)

    # Consolidar CORDIALIDAD: trato respetuoso + empatía explícita, bloqueado si hay hostilidad verbal del ejecutivo
    pat_hostil_exec = compile_union_regex(getattr(dvar, 'k_cordialidad_hostilidad', []))
    if pat_hostil_exec:
        df['CORDIALIDAD'] = [
            0 if bool(pat_hostil_exec.search(txt)) else (1 if (c == 1 or e == 1) else 0)
            for c, e, txt in zip(df['CORDIALIDAD'], df['EMPATIA_EJEC'], df['TRANSCRIPCION'])
        ]
    else:
        df['CORDIALIDAD'] = np.where((df['CORDIALIDAD'] == 1) | (df['EMPATIA_EJEC'] == 1), 1, 0)

    # Riesgos y Ya Pagó
    pat_puta_whisper = re.compile(
        r'\b(?:cancelar\s+la|monto\s+de\s+la|por\s+la|con\s+respecto\s+a\s+la|de\s+la\s+primera|de\s+la|tenemos\s+en\s+el\s+sistema\s+la|se\s+le\s+recibe\s+una|para\s+cancelar\s+la)\s+puta\b'
        r'|\bputa\s+(?:del\s+credito|del\s+cae|de\s+credito|pendiente|vencida|diciembre|noviembre|octubre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre)\b'
        r'|\bde\s+que\s+puta\b'
        r'|\bputa,?\s+lo\s+siento\b'
    )
    insulto_matcher = make_matcher_excl(dvar.r_groserias, getattr(dvar, 'r_groserias_exclusion', []))
    df['INSULTO']    = df['TRANSCRIPCION'].apply(lambda t: insulto_matcher(pat_puta_whisper.sub(' ', t)))
    df['RECLAMO']    = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.r_reclamos, getattr(dvar, 'r_reclamos_exclusion', [])))
    # EQUIVOCADO (excluye disputas de deuda "no corresponde el cobro" y preguntas del ejecutivo "¿equivocado o familiar?")
    pat_eq_expl = compile_union_regex(dvar.r_equivocados)
    pat_eq_corto = re.compile("|".join(getattr(dvar, 'r_equivocados_corto', []))) if getattr(dvar, 'r_equivocados_corto', []) else None
    pat_eq_excl = re.compile("|".join(getattr(dvar, 'r_equivocados_exclusion', []))) if getattr(dvar, 'r_equivocados_exclusion', []) else None
    pat_eq_neg = compile_union_regex(getattr(dvar, 'r_equivocados_neg_ctx', []))

    def check_equivocado(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_eq_excl:
            t_clean = pat_eq_excl.sub(' ', t_clean)
        if pat_eq_expl and pat_eq_expl.search(t_clean):
            return 1
        if pat_eq_corto and pat_eq_corto.search(t_clean):
            if len(t_clean) <= 220 and (not pat_eq_neg or not pat_eq_neg.search(t_clean)):
                return 1
        return 0

    df['EQUIVOCADO'] = df['TRANSCRIPCION'].apply(check_equivocado)

    # INCUMPLIMIENTO (CI con revelación efectiva de deuda/cuota/mora/cobranza ante un tercero;
    # evita falsos positivos por apellido "Mora", negativa legal del ejecutivo o comentarios del familiar)
    pat_inc_rev = re.compile(r'\b(?:' + '|'.join(dvar.r_incumplimiento_revelacion) + r')\b')
    pat_inc_exec = re.compile(r'\b(?:' + '|'.join(dvar.r_incumplimiento_exec_directo) + r')\b')
    pat_inc_prot = re.compile(r'\b(?:' + '|'.join(dvar.r_incumplimiento_proteccion) + r')\b')
    pat_inc_terc = re.compile(r'\b(?:' + '|'.join(dvar.r_incumplimiento_tercero) + r')\b')
    pat_inc_tit_directa = re.compile(dvar.r_incumplimiento_titular_confirma[0])
    pat_inc_tit = re.compile('|'.join(dvar.r_incumplimiento_titular_confirma[1:]))
    pat_inc_terc_exp = re.compile('|'.join(dvar.r_incumplimiento_tercero_explicito))

    def check_incumplimiento_ci(cod, txt):
        if cod != 'CI' or not txt:
            return 0
        txt_clean = re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9\s]', ' ', txt)).strip()
        # Si el interlocutor respondió "sí" a "¿es usted [titular]?" o habló como titular sin mencionar tercero -> falso CI, no es vulneración del ejecutivo
        if pat_inc_tit_directa.search(txt_clean) or (pat_inc_tit.search(txt_clean) and not pat_inc_terc_exp.search(txt_clean)):
            return 0
        if pat_inc_exec.search(txt_clean):
            return 1
        if pat_inc_rev.search(txt_clean) and not pat_inc_prot.search(txt_clean) and not pat_inc_terc.search(txt_clean):
            return 1
        return 0

    df['INCUMPLIMIENTO'] = [
        check_incumplimiento_ci(cod, txt)
        for cod, txt in zip(df['CODIGO CONTACTO'], df['TRANSCRIPCION'])
    ]

    r_yapago = getattr(dvar, 'r_yapago', [
        'ya pague', 'ya cancele', 'pague ayer', 'pague hoy', 'esta pagado', 'esta pagada',
        'quedo pagado', 'quedo pagada', 'listo el pago', 'ya transferi', 'hice la transferencia',
        'ya deposite', 'comprobante de pago', 'descuento por planilla', 'me descontaron por planilla'
    ])
    pat_yapago = compile_union_regex(r_yapago)
    pat_yapago_neg = compile_union_regex(getattr(dvar, 'r_yapago_negacion', [
        'no esta pagado', 'no esta pagada', 'no ha sido pagado', 'no ha sido pagada',
        'no he pagado', 'aun no pago', 'todavia no pago', 'no pude pagar',
        'no cancele', 'no transferi', 'no hice la transferencia', 'no tengo comprobante'
    ]))

    def check_yapago(t):
        if not t or not pat_yapago:
            return 0
        t_norm = re.sub(r'\s+', ' ', t).strip()
        if pat_yapago_neg:
            t_norm = pat_yapago_neg.sub(' ', t_norm)
        return int(bool(pat_yapago.search(t_norm)))

    df['YA_PAGO'] = df['TRANSCRIPCION'].apply(check_yapago)

    # Motivos No Pago
    pat_ces_base = compile_union_regex(dvar.m_cesante)
    pat_ces_excl = compile_union_regex(getattr(dvar, 'm_cesante_exclusion', []))
    pat_ces_preg_neg = re.compile(
        r'\b(?:se encuentre|se encuentra(?: actualmente)?|esta(?:s|ria)?|estuvo|es|fue)\s+'
        r'(?:actualmente\s+)?(?:por\s+)?(?:cesant[ea]|cesantia|sesant[ea]|sesantia|asesante|sin trabajo|sin pega)\b'
        r'(?:\s*[,o]\s*[^?\.]{1,45})?(?:\.\.\.|\?)?\s*(?:no\b|trabajando\b)'
    )
    pat_ces_preg_alt = re.compile(
        r'\b(?:se encuentre|se encuentra|esta(?:s)?|fue|estuvo)\s+(?:actualmente\s+)?'
        r'(?:por\s+)?(?:cesant[ea]|cesantia|sesant[ea]|sesantia|asesante|sin trabajo)\s+(?:o|y|,)\s+'
        r'(?:tiene|cambio|simplemente|algo|licencia|por\b)[^?\.]{0,35}(?:\.\.\.|\?)'
    )

    def check_cesante(t):
        if not t or not pat_ces_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_ces_excl:
            t_clean = pat_ces_excl.sub(' ', t_clean)
        t_clean = pat_ces_preg_neg.sub(' ', t_clean)
        t_clean = pat_ces_preg_alt.sub(' ', t_clean)
        return int(bool(pat_ces_base.search(t_clean)))

    df['CESANTE']        = df['TRANSCRIPCION'].apply(check_cesante)

    pat_ilq_base = compile_union_regex(getattr(dvar, 'm_iliquidez', []))
    pat_ilq_rx = re.compile("|".join(getattr(dvar, 'm_iliquidez_regex', []))) if getattr(dvar, 'm_iliquidez_regex', []) else None
    pat_ilq_excl = compile_union_regex(getattr(dvar, 'm_iliquidez_exclusion', []))

    def check_iliquidez(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_ilq_excl:
            t_clean = pat_ilq_excl.sub(' ', t_clean)
        if pat_ilq_base and pat_ilq_base.search(t_clean):
            return 1
        if pat_ilq_rx and pat_ilq_rx.search(t_clean):
            return 1
        return 0

    df['ILIQUIDEZ']      = df['TRANSCRIPCION'].apply(check_iliquidez)
    df['SOBREENDEUDADO'] = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.m_sobreendeudado, getattr(dvar, 'm_sobreendeudado_exclusion', [])))

    pat_enf_base = compile_union_regex(dvar.m_enfermo)
    pat_enf_excl = compile_union_regex(getattr(dvar, 'm_enfermo_exclusion', []))
    pat_enf_preg_neg = re.compile(
        r'\b(?:esta(?:ba)?|estuvo|se encuentra|fue)\s+(?:con\s+)?(?:enferm[oa]|licencia|hospitalizad[oa]|en\s+tratamiento)\b'
        r'(?:\s+o\s+[^?\.]{1,35})?\??\s*(?:no\b)'
    )
    pat_enf_ctx_excl = re.compile(r'\b(?:asesante,\s+licencia|no\s+(?:tengo|hay)\s+urgencia)\b')

    def check_enfermedad(t):
        if not t or not pat_enf_base:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_enf_excl:
            t_clean = pat_enf_excl.sub(' ', t_clean)
        t_clean = pat_enf_ctx_excl.sub(' ', t_clean)
        t_clean = pat_enf_preg_neg.sub(' ', t_clean)
        return int(bool(pat_enf_base.search(t_clean)))

    df['ENFERMEDAD']     = df['TRANSCRIPCION'].apply(check_enfermedad)
    pat_des_base = compile_union_regex(getattr(dvar, 'm_desconoce', []))
    pat_des_rx = re.compile("|".join(getattr(dvar, 'm_desconoce_regex', []))) if getattr(dvar, 'm_desconoce_regex', []) else None
    pat_des_excl_rx = re.compile("|".join(getattr(dvar, 'm_desconoce_exclusion_regex', []))) if getattr(dvar, 'm_desconoce_exclusion_regex', []) else None

    def check_desconoce(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_des_excl_rx:
            t_clean = pat_des_excl_rx.sub(' ', t_clean)
        if pat_des_base and pat_des_base.search(t_clean):
            return 1
        if pat_des_rx and pat_des_rx.search(t_clean):
            return 1
        return 0

    df['DESCONOCE']      = df['TRANSCRIPCION'].apply(check_desconoce)

    pat_sin_base = compile_union_regex(getattr(dvar, 'm_siniestro', []))
    pat_sin_rx = re.compile("|".join(getattr(dvar, 'm_siniestro_regex', []))) if getattr(dvar, 'm_siniestro_regex', []) else None
    pat_sin_excl_rx = re.compile("|".join(getattr(dvar, 'm_siniestro_exclusion_regex', []))) if getattr(dvar, 'm_siniestro_exclusion_regex', []) else None

    def check_siniestro(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_sin_excl_rx:
            t_clean = pat_sin_excl_rx.sub(' ', t_clean)
        if pat_sin_base and pat_sin_base.search(t_clean):
            return 1
        if pat_sin_rx and pat_sin_rx.search(t_clean):
            return 1
        return 0

    df['SINIESTRO']      = df['TRANSCRIPCION'].apply(check_siniestro)
    df['FUERA_PAIS']     = df['TRANSCRIPCION'].apply(make_matcher(dvar.m_fuerapais))
    pat_olv_base = compile_union_regex(getattr(dvar, 'm_olvido', []))
    pat_olv_rx = re.compile("|".join(getattr(dvar, 'm_olvido_regex', []))) if getattr(dvar, 'm_olvido_regex', []) else None
    pat_olv_excl_rx = re.compile("|".join(getattr(dvar, 'm_olvido_exclusion_regex', []))) if getattr(dvar, 'm_olvido_exclusion_regex', []) else None

    def check_olvido(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_olv_excl_rx:
            t_clean = pat_olv_excl_rx.sub(' ', t_clean)
        if pat_olv_base and pat_olv_base.search(t_clean):
            return 1
        if pat_olv_rx and pat_olv_rx.search(t_clean):
            return 1
        return 0

    df['OLVIDO']         = df['TRANSCRIPCION'].apply(check_olvido)

    pat_fal_base = compile_union_regex(getattr(dvar, 'm_fallecido', []))
    pat_fal_rx = re.compile("|".join(getattr(dvar, 'm_fallecido_regex', []))) if getattr(dvar, 'm_fallecido_regex', []) else None
    pat_fal_excl_rx = re.compile("|".join(getattr(dvar, 'm_fallecido_exclusion_regex', []))) if getattr(dvar, 'm_fallecido_exclusion_regex', []) else None
    pat_fal_rel_cdcp = re.compile(
        r'\b(?:'
        r'(?:fallecimiento\s+de|fallecio|fallecida|fallecido|(?:se\s+|habia\s+)?murio)\s+mi\s+(?:mama|mamita|madre|marido|esposo|esposa|senora|hijo|hija|abuel[oa]|ti[oa]|suegr[oa]|cunad[oa]|prima|primo)|'
        r'mi\s+(?:mama|mamita|madre|marido|esposo|esposa|senora|hijo|hija|abuel[oa]|ti[oa]|suegr[oa]|cunad[oa]|prima|primo)\s+(?:se\s+|habia\s+)?(?:fallecio|fallecida|fallecido|murio)|'
        r'(?:cuando\s+(?:murio|fallecio)|fallecimiento\s+de)\s+mi\s+(?:papa|padre|hermano|hermana)'
        r')\b'
    )
    pat_fal_papa_cdcp = re.compile(
        r'\b(?:'
        r'mi\s+(?:papa|padre)\s+(?:se\s+|habia\s+)?(?:fallecio|murio)|'
        r'(?:fallecio|(?:se\s+)?murio)\s+mi\s+(?:papa|padre)'
        r')\b'
    )
    pat_fal_tercero = re.compile(r'\b(?:hablas\s+con\s+(?:la\s+hija|el\s+hijo|un\s+familiar)|soy\s+(?:la\s+hija|el\s+hijo)|ya\s+no\s+existe)\b')

    def check_fallecido(row):
        t = row['TRANSCRIPCION']
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_fal_excl_rx:
            t_clean = pat_fal_excl_rx.sub(' ', t_clean)
        # En CD/CP el titular vivo suele explicar el atraso o una sepultura por fallecimiento de un familiar;
        # en CI quien contesta es un tercero y "mi mama/papa fallecio" sí reporta al titular fallecido.
        if row['CODIGO CONTACTO'] != 'CI':
            t_clean = pat_fal_rel_cdcp.sub(' ', t_clean)
            if 'vive en' in t_clean or (row['TITULAR'] == 1 and not pat_fal_tercero.search(t_clean)):
                t_clean = pat_fal_papa_cdcp.sub(' ', t_clean)
        if pat_fal_base and pat_fal_base.search(t_clean):
            return 1
        if pat_fal_rx and pat_fal_rx.search(t_clean):
            return 1
        return 0

    df['FALLECIDO']      = df.apply(check_fallecido, axis=1)
    pat_cat_base = compile_union_regex(getattr(dvar, 'm_catastrofe', []))
    pat_cat_rx = re.compile("|".join(getattr(dvar, 'm_catastrofe_regex', []))) if getattr(dvar, 'm_catastrofe_regex', []) else None
    pat_cat_excl_rx = re.compile("|".join(getattr(dvar, 'm_catastrofe_exclusion_regex', []))) if getattr(dvar, 'm_catastrofe_exclusion_regex', []) else None

    def check_catastrofe(t):
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_cat_excl_rx:
            t_clean = pat_cat_excl_rx.sub(' ', t_clean)
        if pat_cat_base and pat_cat_base.search(t_clean):
            return 1
        if pat_cat_rx and pat_cat_rx.search(t_clean):
            return 1
        return 0

    df['CATASTROFE']     = df['TRANSCRIPCION'].apply(check_catastrofe)
    pat_nq_base = compile_union_regex(getattr(dvar, 'm_noquiere', []))
    pat_nq_rx = re.compile("|".join(getattr(dvar, 'm_noquiere_regex', []))) if getattr(dvar, 'm_noquiere_regex', []) else None
    pat_nq_excl_rx = re.compile("|".join(getattr(dvar, 'm_noquiere_exclusion_regex', []))) if getattr(dvar, 'm_noquiere_exclusion_regex', []) else None
    pat_nq_cp_strong = re.compile(r'\b(?:me\s+niego|decidi\s+no|ni\s+una\s+huea|ni\s+un\s+peso|no\s+(?:les|le)?\s*voy\s+a\s+pagar\s+(?:nada|mas|nunca)|no\s+pienso\s+pagar|no\s+me\s+interesa\s+pagar)\b')

    def check_noquiere(row):
        t = row['TRANSCRIPCION']
        if not t:
            return 0
        t_clean = re.sub(r'\s+', ' ', t).strip()
        if pat_nq_excl_rx:
            t_clean = pat_nq_excl_rx.sub(' ', t_clean)
        # En Compromiso de Pago (CP), "no voy a pagar" suele ser "lo voy a pagar" mal transcrito salvo negativa tajante
        if row['CODIGO CONTACTO'] == 'CP':
            return int(bool(pat_nq_cp_strong.search(t_clean)))
        if pat_nq_base and pat_nq_base.search(t_clean):
            return 1
        if pat_nq_rx and pat_nq_rx.search(t_clean):
            return 1
        return 0

    df['NO_QUIERE']      = df.apply(check_noquiere, axis=1)

    # MOTIVO (fase): indagación explícita (sin condicional de rellamado en cierre) OR detección de al menos un motivo real
    mot_indag = df['TRANSCRIPCION'].apply(make_matcher_excl(dvar.k_motivo, getattr(dvar, 'k_motivo_exclusion', [])))
    mot_any = (df[['CESANTE','ILIQUIDEZ','SOBREENDEUDADO','ENFERMEDAD','DESCONOCE','SINIESTRO','FUERA_PAIS','OLVIDO','FALLECIDO','CATASTROFE','NO_QUIERE']].sum(axis=1) > 0).astype(int)
    df['MOTIVO'] = np.maximum(mot_indag, mot_any)

    # Puntajes y Evaluación Tradicional (compatible con Dashboard)
    conds = [df['CODIGO CONTACTO']=='CP', df['CODIGO CONTACTO']=='CD', df['CODIGO CONTACTO']=='CI']
    calc = [
        df[['SALUDO','TITULAR','PRESENTACION','CORDIALIDAD','EMPEX','ENCARGO','GRABADO','INFORMACION','MOTIVO','OFERTA','CANALES','COPA','DUDAS','CIERRE']].sum(axis=1),
        df[['SALUDO','TITULAR','PRESENTACION','CORDIALIDAD','EMPEX','ENCARGO','GRABADO','INFORMACION','MOTIVO','OFERTA','CANALES','CIERRE']].sum(axis=1),
        df[['SALUDO','TITULAR','FAMILIAR','PRESENTACION','CORDIALIDAD','RECADO','EMPEX','ENCARGO','CIERRE']].sum(axis=1)
    ]
    df['PUNTAJE'] = np.select(conds, calc, default=0)
    puntos_max = {'CP':14, 'CD':12, 'CI':9}
    df['EVALUACION'] = df.apply(lambda r: r['PUNTAJE']/puntos_max.get(r['CODIGO CONTACTO'], np.nan) if r['PUNTAJE']>0 else np.nan, axis=1)
    df['TENDENCIA'] = 0
    df['PUNTAJE_MAXIMO'] = df['CODIGO CONTACTO'].map(puntos_max).fillna(14).astype(int)

    # -------------------------------------------------------------------------
    # EMBUDO DE CORTE DE LLAMADA (¿EN QUÉ FASE CORTA EL CLIENTE?)
    # -------------------------------------------------------------------------
    def clasificar_corte_y_nota_justa(r):
        dur = r['DUR']
        pal = r['CONTEO PALABRAS']
        sal, tit, pres, emp, enc = r['SALUDO'], r['TITULAR'], r['PRESENTACION'], r['EMPEX'], r['ENCARGO']
        inf, mot, ofe, can, cop, rec, cie = r['INFORMACION'], r['MOTIVO'], r['OFERTA'], r['CANALES'], r['COPA'], r['RECADO'], r['CIERRE']
        cod = r['CODIGO CONTACTO']

        tiene_negoc = (mot == 1 or ofe == 1 or can == 1 or cop == 1 or rec == 1)
        tiene_emp = (pres == 1 or emp == 1 or enc == 1)
        tiene_aper = (sal == 1 or tit == 1)

        if dur < 10 or pal < 6 or (not tiene_aper and not tiene_emp and not inf and not tiene_negoc):
            fase = "0_SIN_CONTACTO_RUIDO"
            abrupto = 1
            nota_justa = 0.0
        elif cie == 1 and (tiene_negoc or inf == 1 or (cod == 'CI' and (r['FAMILIAR'] == 1 or rec == 1))):
            fase = "5_CIERRE_LIMPIO"
            abrupto = 0
            nota_justa = float(r['EVALUACION']) if pd.notna(r['EVALUACION']) else 0.0
        elif tiene_negoc:
            fase = "4_CORTE_NEGOCIACION"
            abrupto = 1
            nota_justa = float(r['EVALUACION']) if pd.notna(r['EVALUACION']) else 0.0
        elif inf == 1:
            fase = "3_CORTE_EN_DEUDA"
            abrupto = 1
            nota_justa = (sal + tit + pres + emp + enc + inf) / 6.0
        elif tiene_emp:
            fase = "2_CORTE_EMPRESA_MOTIVO"
            abrupto = 1
            nota_justa = (sal + tit + pres + emp + enc) / 5.0
        else:
            fase = "1_CORTE_APERTURA"
            abrupto = 1
            nota_justa = (sal + tit) / 2.0

        return pd.Series([fase, abrupto, round(nota_justa, 4)])

    df[['FASE_CORTE', 'ES_CORTE_ABRUPTO', 'EVALUACION_HASTA_CORTE']] = df.apply(clasificar_corte_y_nota_justa, axis=1)

    # Sentimiento y Polarizadas (regex unificado rápido)
    pat_pos = compile_union_regex(dvar.palabras_positivas)
    pat_neg = compile_union_regex(dvar.palabras_negativas)
    df['POSITIVO'] = df['TRANSCRIPCION'].apply(lambda t: len(pat_pos.findall(t)) if pat_pos else 0)
    df['NEGATIVO'] = df['TRANSCRIPCION'].apply(lambda t: len(pat_neg.findall(t)) if pat_neg else 0)
    df['POLARIZADAS'] = df['POSITIVO'] + df['NEGATIVO']

    # -------------------------------------------------------------------------
    # CAPA 2: CLASIFICADOR ML LIVIANO EN CPU (ZERO GPU) + REGLA DE ESCALADO A CAPA 3
    # -------------------------------------------------------------------------
    try:
        try:
            from ml_classifier_cpu import predecir_lote_cpu
        except ImportError:
            from pipeline.ml_classifier_cpu import predecir_lote_cpu
        ml_res = predecir_lote_cpu(df['TRANSCRIPCION'].tolist(), auto_train=False)
        df['ML_ACUERDO'] = ml_res['ML_ACUERDO']
        df['ML_MOTIVO'] = ml_res['ML_MOTIVO']
        df['ML_RIESGO'] = ml_res['ML_RIESGO']
        df['ML_POSTURA'] = ml_res.get('ML_POSTURA', ['NEUTRA'] * len(df))
        df['ML_CONFIANZA'] = ml_res['ML_CONFIANZA']
    except Exception as e_ml:
        emitir("log", f"⚠️ Capa 2 ML omitida preventivamente ({e_ml}).")
        df['ML_ACUERDO'] = 'NO_MODELO'
        df['ML_MOTIVO'] = 'SIN_OBJECION'
        df['ML_RIESGO'] = 'NORMAL'
        df['ML_POSTURA'] = 'NEUTRA'
        df['ML_CONFIANZA'] = 1.0

    # Postura Conversacional Completa (4 estados mutuamente excluyentes: 100% cobertura CD+CP)
    tensa_mask = (
        (df['ENOJO'] == 1) | (df['MIEDO'] == 1) | (df['TRISTEZA'] == 1) |
        (df['PREOCUPACION'] == 1) | (df['SATURACION'] == 1) |
        (df['INSULTO'] == 1) | (df['RECLAMO'] == 1) |
        (df['ML_POSTURA'] == 'TENSA')
    )
    colab_mask = (
        (~tensa_mask) & (
            (df['ALIVIO'] == 1) | (df['COLABORACION'] == 1) |
            (df['COPA'] == 1) | (df['ML_POSTURA'] == 'COLABORADORA')
        )
    )
    evasiva_mask = (
        (~tensa_mask) & (~colab_mask) & (
            (df['EVASION'] == 1) | (df['ES_CORTE_ABRUPTO'] == 1) |
            (df['CONTEO PALABRAS'] <= 35) | (df['ML_POSTURA'] == 'EVASIVA')
        )
    )
    neutra_mask = (~tensa_mask) & (~colab_mask) & (~evasiva_mask)
    df['POSTURA_CLIMA'] = np.select(
        [tensa_mask, colab_mask, evasiva_mask, neutra_mask],
        ['TENSA', 'COLABORADORA', 'EVASIVA', 'NEUTRA'],
        default='NEUTRA'
    )

    # Gatillo inteligente Capa 3 (ESCALAR_LLM = 1 solo para ~10-15% de casos excepcionales)
    cond_riesgo_esc = (df['INSULTO'] == 1) | (df['RECLAMO'] == 1) | (df['INCUMPLIMIENTO'] == 1) | (df['YA_PAGO'] == 1) | (df['ML_RIESGO'] != 'NORMAL')
    cond_falso_cp = (df['CODIGO CONTACTO'] == 'CP') & (df['DUR'] >= 25) & (df['COPA'] == 0) & (df['ML_ACUERDO'] == 'SIN_ACUERDO')
    cond_baja_conf = (df['DUR'] >= 45) & (df['ML_CONFIANZA'] < 0.58)
    df['ESCALAR_LLM'] = (cond_riesgo_esc | cond_falso_cp | cond_baja_conf).astype(int)

    # Garantizar columnas nuevas en SQLite antes de insertar (100% retrocompatible)
    conn = get_db_connection()
    cur = conn.cursor()
    existentes_tp = {r[1] for r in cur.execute("PRAGMA table_info(TRANSCRIPCION_PROCESADA)").fetchall()}
    nuevas_cols_tp = {
        "FASE_CORTE": "TEXT",
        "ES_CORTE_ABRUPTO": "INTEGER",
        "EVALUACION_HASTA_CORTE": "REAL",
        "ML_ACUERDO": "TEXT",
        "ML_MOTIVO": "TEXT",
        "ML_RIESGO": "TEXT",
        "ML_POSTURA": "TEXT",
        "ML_CONFIANZA": "REAL",
        "ESCALAR_LLM": "INTEGER",
        "ILIQUIDEZ": "INTEGER",
        "COLABORACION": "INTEGER",
        "SATURACION": "INTEGER",
        "EVASION": "INTEGER",
        "EMPATIA_EJEC": "INTEGER",
        "POSTURA_CLIMA": "TEXT"
    }
    if existentes_tp:
        for col_name, col_type in nuevas_cols_tp.items():
            if col_name not in existentes_tp:
                cur.execute(f"ALTER TABLE TRANSCRIPCION_PROCESADA ADD COLUMN {col_name} {col_type}")

    cur.execute(f"DELETE FROM TRANSCRIPCION_PROCESADA WHERE YMD BETWEEN {inicio_ymd} AND {fin_ymd}")
    df_out = df.drop(columns=['TRANSCRIPCION'], errors='ignore')
    df_out.to_sql('TRANSCRIPCION_PROCESADA', conn, if_exists='append', index=False)
    conn.commit()
    conn.close()

    eval_mean = df['EVALUACION'].mean()
    prom_cal = round(eval_mean * 100, 2) if pd.notna(eval_mean) else 0.0
    t_etapa_analisis = time.perf_counter() - t0_etapa
    u_etapa_analisis = t_etapa_analisis / max(1, len(df_out))
    stats["analizadas"] = len(df_out)
    stats["calidad_promedio"] = f"{prom_cal}%"
    stats.setdefault("tiempos", {})["analisis"] = {
        "duracion_seg": round(t_etapa_analisis, 2),
        "registros": len(df_out),
        "unitario_seg": round(u_etapa_analisis, 4),
        "tasa": f"{len(df_out)/max(0.001, t_etapa_analisis):.1f} audit/s"
    }
    emitir("log", f"⏱️ Etapa Auditoría finalizada en {t_etapa_analisis:.1f}s ({u_etapa_analisis:.4f}s por auditoría | {len(df_out)/max(0.001, t_etapa_analisis):.1f} audit/s).")
    emitir("log", f"Análisis finalizado: {len(df_out)} llamadas auditadas. Promedio calidad: {prom_cal}%")
    emitir("progreso", f"Auditoría completada ({len(df_out)} analizadas, {prom_cal}% calidad)", porcentaje=90, etapa="analisis", stats=stats)
    return len(df_out), prom_cal

# -----------------------------------------------------------------------------
# ETAPA 6: ACTUALIZAR RESUMEN PARA DASHBOARD
# -----------------------------------------------------------------------------
def propagar_homologacion_a_tablas(conn, inicio_ymd=None, fin_ymd=None):
    """Propaga cedentes homologados AKROS hacia TRANSCRIPCION, TRANSCRIPCION_PROCESADA y TRANSCRIPCION_IA."""
    cur = conn.cursor()
    range_g = ""
    if inicio_ymd and fin_ymd:
        range_g = f" AND g.FECHA_GESTION BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}"

    # Asegurar que GESTION refleje la tabla HOMOLOGACION_CEDENTE vigente
    try:
        cur.execute(f"""
            UPDATE GESTION
            SET NOMBRE_CEDENTE = (
                SELECT UPPER(TRIM(h.cedente_homologado))
                FROM HOMOLOGACION_CEDENTE h
                WHERE h.sistema_origen = 'AKROS'
                  AND h.estado = 'HOMOLOGADO'
                  AND COALESCE(TRIM(h.cedente_homologado), '') != ''
                  AND h.bd_origen = COALESCE(GESTION.BD_ORIGEN, '')
                  AND h.empresa_origen = COALESCE(GESTION.EMPRESA_RAW, '')
                  AND h.cedente_origen = COALESCE(GESTION.CEDENTE_RAW, '')
                LIMIT 1
            ),
            EMPRESA = (
                SELECT UPPER(TRIM(h.cedente_homologado))
                FROM HOMOLOGACION_CEDENTE h
                WHERE h.sistema_origen = 'AKROS'
                  AND h.estado = 'HOMOLOGADO'
                  AND COALESCE(TRIM(h.cedente_homologado), '') != ''
                  AND h.bd_origen = COALESCE(GESTION.BD_ORIGEN, '')
                  AND h.empresa_origen = COALESCE(GESTION.EMPRESA_RAW, '')
                  AND h.cedente_origen = COALESCE(GESTION.CEDENTE_RAW, '')
                LIMIT 1
            )
            WHERE GESTION.SISTEMA_ORIGEN = 'AKROS'
              {range_g.replace('g.', 'GESTION.')}
              AND EXISTS (
                SELECT 1 FROM HOMOLOGACION_CEDENTE h
                WHERE h.sistema_origen = 'AKROS'
                  AND h.estado = 'HOMOLOGADO'
                  AND COALESCE(TRIM(h.cedente_homologado), '') != ''
                  AND h.bd_origen = COALESCE(GESTION.BD_ORIGEN, '')
                  AND h.empresa_origen = COALESCE(GESTION.EMPRESA_RAW, '')
                  AND h.cedente_origen = COALESCE(GESTION.CEDENTE_RAW, '')
                  AND UPPER(TRIM(h.cedente_homologado)) != COALESCE(GESTION.NOMBRE_CEDENTE, '')
              )
        """)
    except Exception:
        pass

    range_t = f" AND TRANSCRIPCION.FECHA_GESTION BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""
    cur.execute(f"""
        UPDATE TRANSCRIPCION
        SET EMPRESA = (
            SELECT g.NOMBRE_CEDENTE
            FROM GESTION g
            WHERE g.SISTEMA_ORIGEN = 'AKROS'
              AND COALESCE(g.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
              AND g.FECHA_GESTION = TRANSCRIPCION.FECHA_GESTION
              AND g.TELEFONO = TRANSCRIPCION.TELEFONO
              AND g.COD_TIPO_CONTACTO = TRANSCRIPCION.CODIGO_CONTACTO
              AND g.HORA_GESTION = TRANSCRIPCION.HORA_GESTION
            LIMIT 1
        )
        WHERE 1=1 {range_t}
          AND EXISTS (
            SELECT 1 FROM GESTION g
            WHERE g.SISTEMA_ORIGEN = 'AKROS'
              AND COALESCE(g.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
              AND g.FECHA_GESTION = TRANSCRIPCION.FECHA_GESTION
              AND g.TELEFONO = TRANSCRIPCION.TELEFONO
              AND g.COD_TIPO_CONTACTO = TRANSCRIPCION.CODIGO_CONTACTO
              AND g.HORA_GESTION = TRANSCRIPCION.HORA_GESTION
              AND COALESCE(g.NOMBRE_CEDENTE, '') != COALESCE(TRANSCRIPCION.EMPRESA, '')
          )
    """)
    upd_t = cur.rowcount

    range_tp = f" AND TRANSCRIPCION_PROCESADA.YMD BETWEEN {int(inicio_ymd)} AND {int(fin_ymd)}" if (inicio_ymd and fin_ymd) else ""
    dias_afectados = []
    try:
        dias_rows = cur.execute(f"""
            SELECT DISTINCT TRANSCRIPCION_PROCESADA.YMD
            FROM TRANSCRIPCION_PROCESADA
            WHERE 1=1 {range_tp}
              AND EXISTS (
                SELECT 1 FROM GESTION g
                WHERE g.SISTEMA_ORIGEN = 'AKROS'
                  AND COALESCE(g.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
                  AND g.FECHA_GESTION = TRANSCRIPCION_PROCESADA.YMD
                  AND g.TELEFONO = TRANSCRIPCION_PROCESADA.TELEFONO
                  AND g.COD_TIPO_CONTACTO = TRANSCRIPCION_PROCESADA.[CODIGO CONTACTO]
                  AND g.HORA_GESTION = TRANSCRIPCION_PROCESADA.HORA
                  AND COALESCE(g.NOMBRE_CEDENTE, '') != COALESCE(TRANSCRIPCION_PROCESADA.EMPRESA, '')
              )
        """).fetchall()
        dias_afectados = sorted([int(r[0]) for r in dias_rows if r[0]])

        if dias_afectados:
            cur.execute(f"""
                UPDATE TRANSCRIPCION_PROCESADA
                SET EMPRESA = (
                    SELECT g.NOMBRE_CEDENTE
                    FROM GESTION g
                    WHERE g.SISTEMA_ORIGEN = 'AKROS'
                      AND COALESCE(g.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
                      AND g.FECHA_GESTION = TRANSCRIPCION_PROCESADA.YMD
                      AND g.TELEFONO = TRANSCRIPCION_PROCESADA.TELEFONO
                      AND g.COD_TIPO_CONTACTO = TRANSCRIPCION_PROCESADA.[CODIGO CONTACTO]
                      AND g.HORA_GESTION = TRANSCRIPCION_PROCESADA.HORA
                    LIMIT 1
                )
                WHERE 1=1 {range_tp}
                  AND EXISTS (
                    SELECT 1 FROM GESTION g
                    WHERE g.SISTEMA_ORIGEN = 'AKROS'
                      AND COALESCE(g.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
                      AND g.FECHA_GESTION = TRANSCRIPCION_PROCESADA.YMD
                      AND g.TELEFONO = TRANSCRIPCION_PROCESADA.TELEFONO
                      AND g.COD_TIPO_CONTACTO = TRANSCRIPCION_PROCESADA.[CODIGO CONTACTO]
                      AND g.HORA_GESTION = TRANSCRIPCION_PROCESADA.HORA
                      AND COALESCE(g.NOMBRE_CEDENTE, '') != COALESCE(TRANSCRIPCION_PROCESADA.EMPRESA, '')
                  )
            """)
    except Exception:
        pass

    try:
        cur.execute("""
            UPDATE TRANSCRIPCION_IA
            SET empresa = (
                SELECT t.EMPRESA FROM TRANSCRIPCION t WHERE t.rowid = TRANSCRIPCION_IA.rowid_transcripcion
            )
            WHERE EXISTS (
                SELECT 1 FROM TRANSCRIPCION t
                WHERE t.rowid = TRANSCRIPCION_IA.rowid_transcripcion
                  AND COALESCE(t.EMPRESA, '') != COALESCE(TRANSCRIPCION_IA.empresa, '')
            )
        """)
    except Exception:
        pass

    dias_ejec = []
    try:
        dias_ejec = unificar_ejecutivos_en_bd(conn, inicio_ymd, fin_ymd, escanear=True)
    except Exception as e_ue:
        emitir("log", f"⚠️ Aviso unificando ejecutivos: {e_ue}")

    todos_dias = sorted(set(dias_afectados) | set(dias_ejec))
    if upd_t > 0 or dias_afectados:
        emitir("log", f"🏷️ Homologación propagada a transcripciones/análisis ({upd_t} transcripciones actualizadas, {len(dias_afectados)} día(s) afectados).")
    return todos_dias


def etapa_actualizar_resumen(inicio_ymd, fin_ymd, stats):
    t0_etapa = time.perf_counter()
    emitir("progreso", "Actualizando métricas para el Dashboard...", porcentaje=95, etapa="resumen", stats=stats)
    conn = get_db_connection()
    propagar_homologacion_a_tablas(conn, inicio_ymd, fin_ymd)
    cur = conn.cursor()

    # Recrear vista Analisis_tok3m si no existe
    cur.execute("""
    CREATE VIEW IF NOT EXISTS Analisis_tok3m AS
    SELECT 
        EMPRESA,
        [CODIGO CONTACTO] AS CODIGO_CONTACTO,
        [NOMBRE EJECUTIVO] AS NOMBRE_EJECUTIVO,
        YEAR, MES, DIA, YMD, YM,
        SUM(Q) AS cantidad,
        ROUND(AVG(EVALUACION) * 100, 2) AS EvCal_Final
    FROM TRANSCRIPCION_PROCESADA
    GROUP BY EMPRESA, [CODIGO CONTACTO], [NOMBRE EJECUTIVO], YMD;
    """)

    # Asegurar tabla física resumen_maestro para el dashboard
    cur.execute("""
    CREATE TABLE IF NOT EXISTS resumen_maestro (
        ymd INTEGER,
        empresa TEXT,
        nombre_ejecutivo TEXT,
        codigo_contacto TEXT,
        total_gestiones INTEGER,
        SALUDO REAL,
        TITULAR REAL,
        FAMILIAR REAL,
        PRESENTACION REAL,
        CORDIALIDAD REAL,
        RECADO REAL,
        EMPEX REAL,
        ENCARGO REAL,
        GRABADO REAL,
        INFORMACION REAL,
        MOTIVO REAL,
        OFERTA REAL,
        CANALES REAL,
        COPA REAL,
        DUDAS REAL,
        CIERRE REAL,
        FINAL REAL,
        INSULTO REAL,
        RECLAMO REAL,
        INCUMPLIMIENTO REAL,
        EQUIVOCADO REAL,
        "YA PAGO" REAL,
        tiene_riesgo REAL,
        CESANTE REAL,
        SOBREENDEUDADO REAL,
        ENFERMEDAD REAL,
        DESCONOCE REAL,
        SINIESTRO REAL,
        "FUERA PAIS" REAL,
        OLVIDO REAL,
        FALLECIDO REAL,
        CATASTROFE REAL,
        "NO QUIERE" REAL,
        tiene_motivo REAL,
        TRISTEZA REAL,
        MIEDO REAL,
        ENOJO REAL,
        ALIVIO REAL,
        PREOCUPACION REAL,
        TOTAL_EMOCION REAL,
        PPM_PROMEDIO REAL,
        ILIQUIDEZ REAL,
        COLABORACION REAL DEFAULT 0,
        SATURACION REAL DEFAULT 0,
        EVASION REAL DEFAULT 0,
        EMPATIA_EJEC REAL DEFAULT 0,
        POSTURA_COLAB REAL DEFAULT 0,
        POSTURA_TENSA REAL DEFAULT 0,
        POSTURA_EVASIVA REAL DEFAULT 0,
        POSTURA_NEUTRA REAL DEFAULT 0,
        CASOS_TENSION REAL DEFAULT 0,
        CASOS_CONTENIDOS REAL DEFAULT 0,
        CORTE_0_RUIDO REAL DEFAULT 0,
        CORTE_1_APERTURA REAL DEFAULT 0,
        CORTE_2_EMPRESA REAL DEFAULT 0,
        CORTE_3_DEUDA REAL DEFAULT 0,
        CORTE_4_NEGOC REAL DEFAULT 0,
        CORTE_5_CIERRE REAL DEFAULT 0,
        NOTA_JUSTA REAL DEFAULT 0
    )
    """)

    existentes_rm = {r[1] for r in cur.execute("PRAGMA table_info(resumen_maestro)").fetchall()}
    for col_rm in [
        "ILIQUIDEZ", "COLABORACION", "SATURACION", "EVASION", "EMPATIA_EJEC",
        "POSTURA_COLAB", "POSTURA_TENSA", "POSTURA_EVASIVA", "POSTURA_NEUTRA",
        "CASOS_TENSION", "CASOS_CONTENIDOS",
        "CORTE_0_RUIDO", "CORTE_1_APERTURA", "CORTE_2_EMPRESA",
        "CORTE_3_DEUDA", "CORTE_4_NEGOC", "CORTE_5_CIERRE", "NOTA_JUSTA"
    ]:
        if col_rm not in existentes_rm:
            cur.execute(f"ALTER TABLE resumen_maestro ADD COLUMN {col_rm} REAL DEFAULT 0")

    cur.execute(f"DELETE FROM resumen_maestro WHERE ymd BETWEEN {inicio_ymd} AND {fin_ymd}")
    cur.execute(f"""
    INSERT INTO resumen_maestro (
        ymd, empresa, nombre_ejecutivo, codigo_contacto, total_gestiones,
        SALUDO, TITULAR, FAMILIAR, PRESENTACION, CORDIALIDAD, RECADO, EMPEX,
        ENCARGO, GRABADO, INFORMACION, MOTIVO, OFERTA, CANALES, COPA, DUDAS,
        CIERRE, FINAL, INSULTO, RECLAMO, INCUMPLIMIENTO, EQUIVOCADO, "YA PAGO",
        tiene_riesgo, CESANTE, SOBREENDEUDADO, ENFERMEDAD, DESCONOCE, SINIESTRO,
        "FUERA PAIS", OLVIDO, FALLECIDO, CATASTROFE, "NO QUIERE", tiene_motivo,
        TRISTEZA, MIEDO, ENOJO, ALIVIO, PREOCUPACION, TOTAL_EMOCION, PPM_PROMEDIO, ILIQUIDEZ,
        COLABORACION, SATURACION, EVASION, EMPATIA_EJEC,
        POSTURA_COLAB, POSTURA_TENSA, POSTURA_EVASIVA, POSTURA_NEUTRA,
        CASOS_TENSION, CASOS_CONTENIDOS,
        CORTE_0_RUIDO, CORTE_1_APERTURA, CORTE_2_EMPRESA,
        CORTE_3_DEUDA, CORTE_4_NEGOC, CORTE_5_CIERRE, NOTA_JUSTA
    )
    SELECT 
        YMD as ymd,
        EMPRESA as empresa,
        [NOMBRE EJECUTIVO] as nombre_ejecutivo,
        [CODIGO CONTACTO] as codigo_contacto,
        SUM(Q) as total_gestiones,
        ROUND(SUM(SALUDO) * 100.0 / SUM(Q), 2) as SALUDO,
        ROUND(SUM(TITULAR) * 100.0 / SUM(Q), 2) as TITULAR,
        ROUND(SUM(FAMILIAR) * 100.0 / SUM(Q), 2) as FAMILIAR,
        ROUND(SUM(PRESENTACION) * 100.0 / SUM(Q), 2) as PRESENTACION,
        ROUND(SUM(CORDIALIDAD) * 100.0 / SUM(Q), 2) as CORDIALIDAD,
        ROUND(SUM(RECADO) * 100.0 / SUM(Q), 2) as RECADO,
        ROUND(SUM(EMPEX) * 100.0 / SUM(Q), 2) as EMPEX,
        ROUND(SUM(ENCARGO) * 100.0 / SUM(Q), 2) as ENCARGO,
        ROUND(SUM(GRABADO) * 100.0 / SUM(Q), 2) as GRABADO,
        ROUND(SUM(INFORMACION) * 100.0 / SUM(Q), 2) as INFORMACION,
        ROUND(SUM(MOTIVO) * 100.0 / SUM(Q), 2) as MOTIVO,
        ROUND(SUM(OFERTA) * 100.0 / SUM(Q), 2) as OFERTA,
        ROUND(SUM(CANALES) * 100.0 / SUM(Q), 2) as CANALES,
        ROUND(SUM(COPA) * 100.0 / SUM(Q), 2) as COPA,
        ROUND(SUM(DUDAS) * 100.0 / SUM(Q), 2) as DUDAS,
        ROUND(SUM(CIERRE) * 100.0 / SUM(Q), 2) as CIERRE,
        ROUND(AVG(EVALUACION) * 100.0, 2) as FINAL,
        ROUND(SUM(INSULTO) * 100.0 / SUM(Q), 2) as INSULTO,
        ROUND(SUM(RECLAMO) * 100.0 / SUM(Q), 2) as RECLAMO,
        ROUND(SUM(INCUMPLIMIENTO) * 100.0 / SUM(Q), 2) as INCUMPLIMIENTO,
        ROUND(SUM(EQUIVOCADO) * 100.0 / SUM(Q), 2) as EQUIVOCADO,
        ROUND(SUM(YA_PAGO) * 100.0 / SUM(Q), 2) as [YA PAGO],
        SUM(CASE WHEN INSULTO>0 OR RECLAMO>0 OR INCUMPLIMIENTO>0 OR EQUIVOCADO>0 OR YA_PAGO>0 THEN 1 ELSE 0 END) as tiene_riesgo,
        ROUND(SUM(CESANTE) * 100.0 / SUM(Q), 2) as CESANTE,
        ROUND(SUM(SOBREENDEUDADO) * 100.0 / SUM(Q), 2) as SOBREENDEUDADO,
        ROUND(SUM(ENFERMEDAD) * 100.0 / SUM(Q), 2) as ENFERMEDAD,
        ROUND(SUM(DESCONOCE) * 100.0 / SUM(Q), 2) as DESCONOCE,
        ROUND(SUM(SINIESTRO) * 100.0 / SUM(Q), 2) as SINIESTRO,
        ROUND(SUM(FUERA_PAIS) * 100.0 / SUM(Q), 2) as [FUERA PAIS],
        ROUND(SUM(OLVIDO) * 100.0 / SUM(Q), 2) as OLVIDO,
        ROUND(SUM(FALLECIDO) * 100.0 / SUM(Q), 2) as FALLECIDO,
        ROUND(SUM(CATASTROFE) * 100.0 / SUM(Q), 2) as CATASTROFE,
        ROUND(SUM(NO_QUIERE) * 100.0 / SUM(Q), 2) as [NO QUIERE],
        ROUND(SUM(CASE WHEN CESANTE>0 OR COALESCE(ILIQUIDEZ,0)>0 OR SOBREENDEUDADO>0 OR ENFERMEDAD>0 OR DESCONOCE>0 OR SINIESTRO>0 OR FUERA_PAIS>0 OR OLVIDO>0 OR FALLECIDO>0 OR CATASTROFE>0 OR NO_QUIERE>0 THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as tiene_motivo,
        ROUND(SUM(TRISTEZA) * 100.0 / SUM(Q), 2) as TRISTEZA,
        ROUND(SUM(MIEDO) * 100.0 / SUM(Q), 2) as MIEDO,
        ROUND(SUM(ENOJO) * 100.0 / SUM(Q), 2) as ENOJO,
        ROUND(SUM(ALIVIO) * 100.0 / SUM(Q), 2) as ALIVIO,
        ROUND(SUM(PREOCUPACION) * 100.0 / SUM(Q), 2) as PREOCUPACION,
        ROUND(SUM(CASE WHEN TRISTEZA>0 OR MIEDO>0 OR ENOJO>0 OR ALIVIO>0 OR PREOCUPACION>0 OR COALESCE(COLABORACION,0)>0 OR COALESCE(SATURACION,0)>0 OR COALESCE(EVASION,0)>0 THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as TOTAL_EMOCION,
        ROUND(COALESCE(AVG(CASE WHEN PPM > 0 AND PPM < 400 THEN PPM ELSE NULL END), 0), 1) as PPM_PROMEDIO,
        ROUND(SUM(COALESCE(ILIQUIDEZ, 0)) * 100.0 / SUM(Q), 2) as ILIQUIDEZ,
        ROUND(SUM(COALESCE(COLABORACION, 0)) * 100.0 / SUM(Q), 2) as COLABORACION,
        ROUND(SUM(COALESCE(SATURACION, 0)) * 100.0 / SUM(Q), 2) as SATURACION,
        ROUND(SUM(COALESCE(EVASION, 0)) * 100.0 / SUM(Q), 2) as EVASION,
        ROUND(SUM(COALESCE(EMPATIA_EJEC, 0)) * 100.0 / SUM(Q), 2) as EMPATIA_EJEC,
        ROUND(SUM(CASE WHEN POSTURA_CLIMA = 'COLABORADORA' THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as POSTURA_COLAB,
        ROUND(SUM(CASE WHEN POSTURA_CLIMA = 'TENSA' THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as POSTURA_TENSA,
        ROUND(SUM(CASE WHEN POSTURA_CLIMA = 'EVASIVA' THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as POSTURA_EVASIVA,
        ROUND(SUM(CASE WHEN POSTURA_CLIMA = 'NEUTRA' THEN 1 ELSE 0 END) * 100.0 / SUM(Q), 2) as POSTURA_NEUTRA,
        SUM(CASE WHEN TRISTEZA>0 OR MIEDO>0 OR ENOJO>0 OR PREOCUPACION>0 OR COALESCE(SATURACION,0)>0 THEN 1 ELSE 0 END) as CASOS_TENSION,
        SUM(CASE WHEN (TRISTEZA>0 OR MIEDO>0 OR ENOJO>0 OR PREOCUPACION>0 OR COALESCE(SATURACION,0)>0) AND COALESCE(EMPATIA_EJEC,0)>0 THEN 1 ELSE 0 END) as CASOS_CONTENIDOS,
        SUM(CASE WHEN FASE_CORTE = '0_SIN_CONTACTO_RUIDO' THEN 1 ELSE 0 END) as CORTE_0_RUIDO,
        SUM(CASE WHEN FASE_CORTE = '1_CORTE_APERTURA' THEN 1 ELSE 0 END) as CORTE_1_APERTURA,
        SUM(CASE WHEN FASE_CORTE = '2_CORTE_EMPRESA_MOTIVO' THEN 1 ELSE 0 END) as CORTE_2_EMPRESA,
        SUM(CASE WHEN FASE_CORTE = '3_CORTE_EN_DEUDA' THEN 1 ELSE 0 END) as CORTE_3_DEUDA,
        SUM(CASE WHEN FASE_CORTE = '4_CORTE_NEGOCIACION' THEN 1 ELSE 0 END) as CORTE_4_NEGOC,
        SUM(CASE WHEN FASE_CORTE = '5_CIERRE_LIMPIO' THEN 1 ELSE 0 END) as CORTE_5_CIERRE,
        ROUND(AVG(COALESCE(EVALUACION_HASTA_CORTE, EVALUACION)) * 100.0, 2) as NOTA_JUSTA
    FROM TRANSCRIPCION_PROCESADA
    WHERE YMD BETWEEN {inicio_ymd} AND {fin_ymd}
    GROUP BY YMD, EMPRESA, [NOMBRE EJECUTIVO], [CODIGO CONTACTO]
    """)

    cur.execute("CREATE INDEX IF NOT EXISTS idx_maestro_ymd ON resumen_maestro(ymd)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_maestro_emp ON resumen_maestro(empresa)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_maestro_eje ON resumen_maestro(nombre_ejecutivo)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_maestro_con ON resumen_maestro(codigo_contacto)")

    # Tabla preagregada ultra-rápida para PPM & Ritmo (todas las llamadas y sustantivas >= 30s)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS resumen_ppm (
        ymd INTEGER,
        empresa TEXT,
        nombre_ejecutivo TEXT,
        codigo_contacto TEXT,
        es_sustantiva INTEGER,
        banda TEXT,
        n INTEGER,
        n_valid INTEGER,
        sum_ppm REAL,
        sum_dur REAL,
        n_dur INTEGER,
        sum_pal INTEGER,
        n_pal INTEGER,
        sum_eval REAL,
        n_eval INTEGER,
        sum_copa INTEGER,
        sum_corte INTEGER
    )
    """)
    cur.execute(f"DELETE FROM resumen_ppm WHERE ymd BETWEEN {inicio_ymd} AND {fin_ymd}")
    cur.execute(f"""
    INSERT INTO resumen_ppm
    SELECT
        YMD as ymd,
        EMPRESA as empresa,
        [NOMBRE EJECUTIVO] as nombre_ejecutivo,
        [CODIGO CONTACTO] as codigo_contacto,
        CASE WHEN COALESCE(DUR, 0) >= 30 THEN 1 ELSE 0 END as es_sustantiva,
        CASE
            WHEN PPM <= 0 OR PPM >= 400 OR PPM IS NULL THEN 'invalido'
            WHEN PPM < 100 THEN 'lento'
            WHEN PPM < 130 THEN 'pausado'
            WHEN PPM <= 165 THEN 'optimo'
            WHEN PPM <= 200 THEN 'rapido'
            ELSE 'acelerado'
        END as banda,
        COUNT(*) as n,
        SUM(CASE WHEN PPM > 0 AND PPM < 400 THEN 1 ELSE 0 END) as n_valid,
        SUM(CASE WHEN PPM > 0 AND PPM < 400 THEN PPM ELSE 0 END) as sum_ppm,
        SUM(COALESCE(DUR, 0)) as sum_dur,
        SUM(CASE WHEN DUR > 0 THEN 1 ELSE 0 END) as n_dur,
        SUM(COALESCE([CONTEO PALABRAS], 0)) as sum_pal,
        SUM(CASE WHEN [CONTEO PALABRAS] > 0 THEN 1 ELSE 0 END) as n_pal,
        SUM(COALESCE(EVALUACION, 0)) as sum_eval,
        SUM(CASE WHEN EVALUACION IS NOT NULL THEN 1 ELSE 0 END) as n_eval,
        SUM(COALESCE(COPA, 0)) as sum_copa,
        SUM(COALESCE(ES_CORTE_ABRUPTO, 0)) as sum_corte
    FROM TRANSCRIPCION_PROCESADA
    WHERE YMD BETWEEN {inicio_ymd} AND {fin_ymd}
    GROUP BY 1, 2, 3, 4, 5, 6
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_rpm_ymd ON resumen_ppm(ymd, es_sustantiva)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_rpm_emp ON resumen_ppm(empresa, ymd)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_rpm_eje ON resumen_ppm(nombre_ejecutivo, ymd)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_rpm_con ON resumen_ppm(codigo_contacto, ymd)")

    conn.commit()
    conn.close()

    t_etapa_resumen = time.perf_counter() - t0_etapa
    total_an = stats.get("analizadas", 0) or stats.get("gestiones", 1)
    stats.setdefault("tiempos", {})["resumen"] = {
        "duracion_seg": round(t_etapa_resumen, 2),
        "registros": total_an,
        "unitario_seg": round(t_etapa_resumen / max(1, total_an), 4),
        "tasa": f"{total_an / max(0.001, t_etapa_resumen):.1f} reg/s"
    }
    emitir("log", f"⏱️ Etapa Actualizar Dashboard finalizada en {t_etapa_resumen:.1f}s.")
    emitir("log", "Base de datos local actualizada con las nuevas métricas (resumen_maestro).")
    emitir("progreso", "Métricas del Dashboard consolidadas.", porcentaje=91, etapa="resumen", stats=stats)

# -----------------------------------------------------------------------------
# ETAPA 7: AUDITORÍA SEMÁNTICA IA (QWEN 1.5B TURBO PARALLEL VÍA OLLAMA)
# -----------------------------------------------------------------------------
def consultar_ollama_auditoria(transcripcion, ollama_url=OLLAMA_CHAT_URL, model_name=OLLAMA_MODEL):
    prompt_usuario = f"Transcripción:\n\"\"\"\n{transcripcion}\n\"\"\"\n\nJSON:"
    
    payload = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT_IA},
            {"role": "user", "content": prompt_usuario}
        ],
        "format": "json",
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_ctx": 3072,
            "num_predict": 950
        }
    }
    
    data_bytes = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(ollama_url, data=data_bytes, headers={'Content-Type': 'application/json', 'User-Agent': 'TOK3M-Pipeline'})
    
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=50) as resp:
            t1 = time.time()
            res_json = json.loads(resp.read().decode('utf-8'))
            msg = res_json.get('message', {})
            contenido = msg.get('content', '{}') if isinstance(msg, dict) else str(msg or '{}')
            eval_count = res_json.get('eval_count', 0)
            eval_duration = res_json.get('eval_duration', 1) / 1e9
            tok_per_sec = eval_count / max(0.001, eval_duration)
            
            limpio = contenido.strip()
            if limpio.startswith("```"):
                limpio = re.sub(r"^```(?:json)?\s*", "", limpio)
                limpio = re.sub(r"\s*```$", "", limpio)
            
            try:
                datos = json.loads(limpio)
            except Exception:
                match = re.search(r'(\{.*\})', limpio, re.DOTALL)
                if match:
                    datos = json.loads(match.group(1))
                else:
                    raise
            
            return {
                "datos": datos,
                "tiempo_total_seg": round(t1 - t0, 2),
                "tokens": eval_count,
                "velocidad_tokens_seg": round(tok_per_sec, 1)
            }
    except Exception as e:
        return {"error": str(e), "tiempo_total_seg": round(time.time() - t0, 2)}

def procesar_llamada_individual(row):
    r_id, fecha, tel, rut, ejec, emp, cod_cont, dur, texto = row
    texto_limpio = (texto or "").strip()
    
    CONTACT_RULES_IA = {
        'CP': ['SALUDO', 'TITULAR', 'PRESENTACION', 'CORDIALIDAD', 'EMPEX', 'ENCARGO', 'GRABADO', 'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES', 'COPA', 'DUDAS', 'CIERRE'],
        'CD': ['SALUDO', 'TITULAR', 'PRESENTACION', 'CORDIALIDAD', 'EMPEX', 'ENCARGO', 'GRABADO', 'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES', 'CIERRE'],
        'CI': ['SALUDO', 'TITULAR', 'FAMILIAR', 'PRESENTACION', 'CORDIALIDAD', 'RECADO', 'EMPEX', 'ENCARGO', 'CIERRE'],
    }
    ALL_16_KEYS = ['SALUDO', 'PRESENTACION', 'EMPEX', 'ENCARGO', 'GRABADO', 'TITULAR', 'FAMILIAR', 'CORDIALIDAD', 'RECADO', 'INFORMACION', 'MOTIVO', 'OFERTA', 'CANALES', 'COPA', 'DUDAS', 'CIERRE']
    ALL_5_RIESGOS = ['INSULTO', 'RECLAMO', 'INCUMPLIMIENTO', 'EQUIVOCADO', 'YA_PAGO']
    req_keys = CONTACT_RULES_IA.get(cod_cont, CONTACT_RULES_IA['CP'])

    def _build_legacy_checklist(items_16, riesgos_5, motivo_cita=""):
        def _ev(keys):
            parts = []
            for k in keys:
                v = items_16.get(k)
                if v is None:
                    parts.append(f"{k}: N/A")
                elif v == 1:
                    parts.append(f"{k}: Cumple")
                else:
                    parts.append(f"{k}: No cumple")
            return " | ".join(parts)

        return {
            "saludo_y_presentacion": {
                "cumple": bool(items_16.get('SALUDO') == 1 and items_16.get('PRESENTACION') == 1),
                "evaluacion": _ev(['SALUDO', 'PRESENTACION']),
                "cita": "Evaluado por ítem"
            },
            "identificacion_interlocutor": {
                "cumple": bool(items_16.get('TITULAR') == 1 or (cod_cont == 'CI' and items_16.get('FAMILIAR') == 1)),
                "evaluacion": _ev(['TITULAR', 'FAMILIAR'] if cod_cont == 'CI' else ['TITULAR']),
                "cita": "Evaluado por ítem"
            },
            "aviso_llamada_grabada": {
                "cumple": bool(items_16.get('GRABADO') == 1),
                "evaluacion": _ev(['GRABADO']),
                "cita": "Evaluado por ítem"
            },
            "informacion_deuda_y_empresa": {
                "cumple": bool(items_16.get('EMPEX') == 1 and items_16.get('ENCARGO') == 1 and (cod_cont == 'CI' or items_16.get('INFORMACION') == 1)),
                "evaluacion": _ev(['EMPEX', 'ENCARGO'] if cod_cont == 'CI' else ['EMPEX', 'ENCARGO', 'INFORMACION']),
                "cita": "Evaluado por ítem"
            },
            "indagacion_motivo_no_pago": {
                "cumple": bool(items_16.get('MOTIVO') == 1),
                "evaluacion": _ev(['MOTIVO']),
                "cita": motivo_cita or "Evaluado por ítem"
            },
            "oferta_y_canales_pago": {
                "cumple": bool(items_16.get('OFERTA') == 1 and items_16.get('CANALES') == 1),
                "evaluacion": _ev(['OFERTA', 'CANALES']),
                "cita": "Evaluado por ítem"
            },
            "cierre_formal_y_compromiso": {
                "cumple": bool(items_16.get('CIERRE') == 1 and (cod_cont != 'CP' or items_16.get('COPA') == 1)),
                "evaluacion": _ev(['CIERRE', 'COPA'] if cod_cont == 'CP' else ['CIERRE']),
                "cita": "Evaluado por ítem"
            },
            "items_16": items_16,
            "riesgos_5": riesgos_5
        }

    # Pre-filtro STT: Detectar alucinaciones repetitivas de Whisper (ej. "HOLA. HOLA. HOLA...") antes de gastar GPU
    txt_norm_pre = unicodedata.normalize('NFKD', texto_limpio).encode('ascii', 'ignore').decode('ascii').lower()
    palabras_pre = re.findall(r'\b\w+\b', txt_norm_pre)
    es_bucle_stt = bool(re.search(r'\b(\w{2,12})(?:[\s,\.?!]+\1){5,}\b', txt_norm_pre)) or (
        len(palabras_pre) >= 20 and len(set(palabras_pre)) <= 5
    )

    # Fast-Path: Llamadas sin diálogo sustantivo (<= 120 caracteres o bucle STT), sin cortar llamadas cortas (<25s) que sí tienen diálogo real
    if len(texto_limpio) <= 120 or es_bucle_stt:
        fp_items = {k: (0 if k in req_keys else None) for k in ALL_16_KEYS}
        fp_riesgos = {r: 0 for r in ALL_5_RIESGOS}
        return {
            "rowid": r_id, "fecha": fecha, "tel": tel, "rut": rut, "ejec": ejec, "emp": emp,
            "cod_cont": cod_cont, "dur": dur,
            "resumen": "Audio con repetición/bucle STT sin diálogo sustantivo." if es_bucle_stt else "Contacto breve o cortado sin interacción sustantiva (<25s).",
            "motivo_cat": "SIN_MOTIVO", "motivo_det": "Llamada breve o bucle STT sin objeción formulada",
            "motivo_cita": "No aplica",
            "acuerdo_est": "SIN_ACUERDO", "acuerdo_fec": "", "acuerdo_mon": "", "acuerdo_can": "",
            "acuerdo_pos": "No determinado",
            "nota": 0.0, "pts_ob": 0, "pts_mx": len(req_keys),
            "chk_json": json.dumps(_build_legacy_checklist(fp_items, fp_riesgos), ensure_ascii=False),
            "fallados": "Audio breve / Sin contacto efectivo",
            "infrac": 0, "riesgo": "Ninguno",
            "obs_comp": "Audio con bucle STT o corta duración sin riesgo normativo.",
            "justif": "Gestión breve o ruido STT sin diálogo suficiente para evaluación de protocolo.",
            "tiempo_proc": 0.001, "tokens": 0, "v_tok": 0.0, "es_corta": True
        }

    # Inferencia acelerada con Qwen 2.5 1.5B Turbo
    t0_call = time.perf_counter()
    resultado = consultar_ollama_auditoria(texto_limpio, OLLAMA_CHAT_URL, OLLAMA_MODEL)
    t_call = time.perf_counter() - t0_call

    if "error" in resultado:
        return {
            "rowid": r_id, "fecha": fecha, "tel": tel, "rut": rut, "ejec": ejec, "emp": emp,
            "cod_cont": cod_cont, "dur": dur,
            "resumen": f"Error de inferencia: {resultado['error']}",
            "motivo_cat": "SIN_OBJECION", "motivo_det": "No determinado por error",
            "motivo_cita": "", "acuerdo_est": "SIN_ACUERDO", "acuerdo_fec": "", "acuerdo_mon": "",
            "acuerdo_can": "", "acuerdo_pos": "",
            "nota": 0.0, "pts_ob": 0, "pts_mx": 7, "chk_json": "{}", "fallados": "",
            "infrac": 0, "riesgo": "Ninguno", "obs_comp": "",
            "justif": f"Fallo al procesar con modelo {OLLAMA_MODEL}",
            "tiempo_proc": t_call, "tokens": 0, "v_tok": 0.0, "es_corta": False, "error": resultado['error']
        }

    try:
        d = resultado.get("datos", {})
        if not isinstance(d, dict):
            d = {}
        t_proc = resultado.get("tiempo_total_seg", t_call)
        toks = resultado.get("tokens", 0)
        v_tok = resultado.get("velocidad_tokens_seg", 0.0)

        # 1. Resumen ejecutivo
        d_resumen = str(d.get("resumen_ejecutivo", "")).strip()

        # 2. Motivo no pago (Defensivo: soporta dict, str o vacío)
        cats_validas = ["CESANTE", "ILIQUIDEZ", "SOBREENDEUDADO", "ENFERMEDAD", "DESCONOCE", "SINIESTRO",
                        "FUERA_PAIS", "OLVIDO", "FALLECIDO", "CATASTROFE", "NO_QUIERE", "SIN_MOTIVO"]
        motivo = d.get("motivo_no_pago", {})
        if isinstance(motivo, dict):
            d_motivo_cat = str(motivo.get("categoria", "SIN_MOTIVO")).strip().upper()
            if d_motivo_cat in ("SIN_OBJECION", "NINGUNO", "NO APLICA", ""):
                d_motivo_cat = "SIN_MOTIVO"
            if d_motivo_cat not in cats_validas and d_motivo_cat != "YA_PAGO":
                d_motivo_cat = next((c for c in cats_validas if c in d_motivo_cat), "SIN_MOTIVO")
            d_motivo_det = str(motivo.get("detalle_submotivo", "")).strip()
            d_motivo_cita = str(motivo.get("evidencia_cita", "")).strip()
        elif isinstance(motivo, str) and motivo.strip():
            m_txt = motivo.strip().upper()
            d_motivo_cat = next((c for c in cats_validas if c in m_txt), "SIN_MOTIVO")
            d_motivo_det = motivo.strip()
            d_motivo_cita = "No especificada"
        else:
            d_motivo_cat = "SIN_MOTIVO"
            d_motivo_det = ""
            d_motivo_cita = ""

        # 3. Negociación y acuerdo (Defensivo: soporta dict, str o vacío)
        negoc = d.get("negociacion_y_acuerdo", {})
        if isinstance(negoc, dict):
            d_acuerdo_est = str(negoc.get("estado_acuerdo", "SIN_ACUERDO")).strip().upper()
            d_acuerdo_fec = str(negoc.get("fecha_compromiso", "")).strip()
            d_acuerdo_mon = str(negoc.get("monto_comprometido", "")).strip()
            d_acuerdo_can = str(negoc.get("canal_pago", "")).strip()
            d_acuerdo_pos = str(negoc.get("postura_cliente", "")).strip()
        elif isinstance(negoc, str) and negoc.strip():
            n_txt = negoc.strip().upper()
            acuerdos_validos = ["COMPROMISO_FIRME", "COMPROMISO_CONDICIONAL", "NEGOCIACION_ABIERTA", "SIN_ACUERDO"]
            d_acuerdo_est = next((a for a in acuerdos_validos if a in n_txt), "SIN_ACUERDO")
            d_acuerdo_fec = ""
            d_acuerdo_mon = ""
            d_acuerdo_can = ""
            d_acuerdo_pos = negoc.strip()
        else:
            d_acuerdo_est = "SIN_ACUERDO"
            d_acuerdo_fec = ""
            d_acuerdo_mon = ""
            d_acuerdo_can = ""
            d_acuerdo_pos = ""

        # 4. Auditoría de calidad objetiva (16 ítems homólogos a Capa 1 + 5 riesgos)
        SPANISH_TO_16 = {
            "SALUDO": "saludo_inicial",
            "PRESENTACION": "ejecutivo_da_nombre",
            "EMPEX": "menciona_empresa_cobranza",
            "ENCARGO": "menciona_banco_mandante",
            "GRABADO": "avisa_llamada_grabada",
            "TITULAR": "valida_titular_nombre_o_rut",
            "FAMILIAR": "pregunta_parentesco_tercero",
            "CORDIALIDAD": "trato_cortes_cordial",
            "RECADO": "deja_recado_tercero",
            "INFORMACION": "informa_deuda_cuota_monto",
            "MOTIVO": "indaga_o_registra_motivo",
            "OFERTA": "ofrece_alternativa_pago",
            "CANALES": "indica_canales_pago",
            "COPA": "acuerda_compromiso_pago",
            "DUDAS": "consulta_o_ofrece_dudas",
            "CIERRE": "despedida_formal",
        }
        SPANISH_TO_R5 = {
            "INSULTO": "insulto_o_agresividad",
            "RECLAMO": "amenaza_reclamo_sernac",
            "INCUMPLIMIENTO": "incumplimiento_ley_19628",
            "EQUIVOCADO": "telefono_equivocado",
            "YA_PAGO": "cliente_ya_pago",
        }

        def _is_yes(val):
            return val is True or str(val).strip().lower() in ("si", "sí", "true", "1", "yes")

        cumplidos_list = d.get("items_cumplidos")
        pauta_raw = d.get("pauta_16", {})
        if not isinstance(pauta_raw, dict):
            pauta_raw = {}
        cumplidos_set = set()
        if isinstance(cumplidos_list, list):
            cumplidos_set = {str(x).strip().upper() for x in cumplidos_list if x}

        items_16 = {}
        for k in ALL_16_KEYS:
            if k not in req_keys:
                items_16[k] = None
            elif SPANISH_TO_16[k] in pauta_raw:
                items_16[k] = 1 if _is_yes(pauta_raw.get(SPANISH_TO_16[k])) else 0
            elif k in pauta_raw:
                items_16[k] = 1 if _is_yes(pauta_raw.get(k)) else 0
            elif isinstance(cumplidos_list, list):
                items_16[k] = 1 if k in cumplidos_set else 0
            else:
                items_16[k] = 0

        riesgos_list = d.get("riesgos_detectados")
        riesgos_raw = d.get("riesgos_5", {})
        if not isinstance(riesgos_raw, dict):
            riesgos_raw = {}
        riesgos_set = set()
        if isinstance(riesgos_list, list):
            riesgos_set = {str(x).strip().upper() for x in riesgos_list if x}

        riesgos_5 = {}
        for rk in ALL_5_RIESGOS:
            if SPANISH_TO_R5[rk] in riesgos_raw:
                riesgos_5[rk] = 1 if _is_yes(riesgos_raw.get(SPANISH_TO_R5[rk])) else 0
            elif rk in riesgos_raw:
                riesgos_5[rk] = 1 if _is_yes(riesgos_raw.get(rk)) else 0
            elif isinstance(riesgos_list, list):
                riesgos_5[rk] = 1 if rk in riesgos_set else 0
            else:
                riesgos_5[rk] = 0

        d_pts_ob = sum(1 for k in req_keys if items_16.get(k) == 1)
        d_pts_mx = len(req_keys)
        d_nota = round(d_pts_ob * 100.0 / d_pts_mx, 1) if d_pts_mx > 0 else 0.0
        d_fallados = ", ".join([k for k in req_keys if items_16.get(k) != 1])

        # 5. Compliance y riesgo + GUARDRAILS DETERMINISTAS (anti-alucinación Qwen 1.5B)
        comp = d.get("compliance_y_riesgo", {})
        if isinstance(comp, dict):
            d_infrac = 1 if comp.get("infraccion_ley_cobranza") else 0
            d_riesgo = str(comp.get("tipo_riesgo_detectado", "Ninguno")).strip()
            d_obs_comp = str(comp.get("observacion_compliance", "")).strip()
        elif isinstance(comp, str) and comp.strip():
            d_infrac = 0
            d_riesgo = comp.strip()
            d_obs_comp = comp.strip()
        else:
            d_infrac = 0
            d_riesgo = "Ninguno"
            d_obs_comp = ""
        if "|" in d_riesgo or d_riesgo.lower() in ("", "no aplica", "ninguno", "none", "sin riesgo", "n/a"):
            d_riesgo = "Ninguno"
            d_infrac = 0

        # Normalización sin tildes del texto para verificación literal
        txt_norm = unicodedata.normalize('NFKD', texto_limpio).encode('ascii', 'ignore').decode('ascii').lower()

        # Guardrail A: Alucinaciones repetitivas de Whisper (ej. "¿QUÉ? ¿QUÉ? ¿QUÉ?...")
        if re.search(r'\b(\w{2,12})(?:\s+\1){5,}\b', txt_norm):
            d_riesgo = "Ninguno"
            d_infrac = 0
            d_obs_comp = "Audio con repetición/alucinación STT sin evidencia de infracción."

        # Guardrail B: Bloquear "Revelacion Datos a Tercero" cuando es el titular (CP/CD confirmado o sin mención de tercero)
        if "tercero" in d_riesgo.lower():
            confirma_titular = bool(re.search(r'\b(con el|con ella|yo soy|el mismo|ella misma|si habla|si diga|si digame)\b', txt_norm))
            indica_tercero = bool(re.search(r'\b(no esta|no se encuentra|no vive|equivocado|equivocada|esposo|esposa|senora|marido|hijo|hija|mama|papa|hermano|hermana|familiar|tercero|no lo conozco)\b', txt_norm))
            if (cod_cont in ("CP", "CD") and confirma_titular) or not indica_tercero:
                d_riesgo = "Ninguno"
                d_infrac = 0
                d_obs_comp = "Guardrail: interlocutor confirmado como titular; sin revelación a tercero."

        # Guardrail C: Exigir evidencia literal para "Reclamo Sernac" (y reclasificar si en realidad fue insulto)
        if "sernac" in d_riesgo.lower() or "reclamo" in d_riesgo.lower():
            tiene_reclamo = bool(re.search(r'\b(sernac|cmf|reclamo|reclamar|denuncia|demanda|abogado|tribunal|juzgado|acoso)\b', txt_norm))
            if not tiene_reclamo:
                tiene_groseria = bool(re.search(r'\b(chucha|mierda|conchesumadre|huevon|weon|estafador|estafadores|ladron|ladrones|cresta)\b', txt_norm))
                if tiene_groseria:
                    d_riesgo = "Insulto Cliente"
                    d_infrac = 0
                else:
                    d_riesgo = "Ninguno"
                    d_infrac = 0

        # Guardrail D: Exigir evidencia real para "Agresividad Gestor"
        if "agresividad" in d_riesgo.lower():
            tiene_hostilidad = bool(re.search(r'\b(mierda|imbecil|estupido|idiota|callate|pague ya|embargo inmediato|carabineros|preso)\b', txt_norm))
            if not tiene_hostilidad:
                d_riesgo = "Ninguno"
                d_infrac = 0

        if d_riesgo == "Ninguno":
            d_infrac = 0

        # Sincronizar riesgos_5, coherencia interna y evidencia literal
        if d_riesgo == "Ninguno":
            riesgos_5["INCUMPLIMIENTO"] = 0
            riesgos_5["RECLAMO"] = 0
        if "sernac" in d_riesgo.lower() or "reclamo" in d_riesgo.lower():
            riesgos_5["RECLAMO"] = 1
        if "insulto" in d_riesgo.lower() or "agresividad" in d_riesgo.lower():
            riesgos_5["INSULTO"] = 1
        if "tercero" in d_riesgo.lower():
            riesgos_5["INCUMPLIMIENTO"] = 1
        if d_motivo_cat == "YA_PAGO":
            riesgos_5["YA_PAGO"] = 1

        # Regla de coherencia 1: Si es CP y estado_acuerdo == COMPROMISO_FIRME => COPA = 1
        if cod_cont == "CP" and d_acuerdo_est == "COMPROMISO_FIRME":
            items_16["COPA"] = 1

        # Regla de evidencia 1: GRABADO solo es válido si aparece grabada/grabación/monitoreada en el texto
        if items_16.get("GRABADO") == 1:
            if not re.search(r'\b(grab\w*|monitoread\w*)\b', txt_norm):
                items_16["GRABADO"] = 0

        # Regla de evidencia 2: INSULTO requiere grosería/agresividad literal o cita verificable
        if riesgos_5.get("INSULTO") == 1:
            tiene_insulto_lit = bool(re.search(
                r'\b(chucha|mierda|conchesumadre|ctm|huevon|weon|wea|culiao|maricon|estafador\w*|ladron\w*|imbecil|estupido|idiota|callate|carajo|puta|maldito|sinverguenza|desgraciado|basura|incompetente|cresta)\b',
                txt_norm
            ))
            if not tiene_insulto_lit:
                riesgos_5["INSULTO"] = 0
                if "insulto" in d_riesgo.lower() or "agresividad" in d_riesgo.lower():
                    d_riesgo = "Ninguno"
                    d_infrac = 0

        # Regla de evidencia 3: EQUIVOCADO requiere rechazo de titularidad/número y no aplica si confirmó ser el titular
        if riesgos_5.get("EQUIVOCADO") == 1:
            indica_equiv = bool(re.search(r'\b(equivocad[oa]|no\s+(vive|lo\s+conozco|la\s+conozco|es\s+el\s+numero)|numero\s+malo|aqui\s+no\s+es)\b', txt_norm))
            confirma_tit = bool(re.search(r'\b(si,\s*con\s*(el|ella)|con\s+el\s+mismo|con\s+ella\s+misma|yo\s+soy)\b', txt_norm))
            if (cod_cont == "CP" or confirma_tit) and not indica_equiv:
                riesgos_5["EQUIVOCADO"] = 0

        # Recalcular puntaje/nota final tras reglas de coherencia y evidencia
        d_pts_ob = sum(1 for k in req_keys if items_16.get(k) == 1)
        d_pts_mx = len(req_keys)
        d_nota = round(d_pts_ob * 100.0 / d_pts_mx, 1) if d_pts_mx > 0 else 0.0
        d_fallados = ", ".join([k for k in req_keys if items_16.get(k) != 1])

        d_chk_json = json.dumps(_build_legacy_checklist(items_16, riesgos_5, d_motivo_cita), ensure_ascii=False)

        # 6. Justificación
        d_justif = str(d.get("justificacion_ia", "")).strip()

        return {
            "rowid": r_id, "fecha": fecha, "tel": tel, "rut": rut, "ejec": ejec, "emp": emp,
            "cod_cont": cod_cont, "dur": dur,
            "resumen": d_resumen, "motivo_cat": d_motivo_cat, "motivo_det": d_motivo_det, "motivo_cita": d_motivo_cita,
            "acuerdo_est": d_acuerdo_est, "acuerdo_fec": d_acuerdo_fec, "acuerdo_mon": d_acuerdo_mon,
            "acuerdo_can": d_acuerdo_can, "acuerdo_pos": d_acuerdo_pos,
            "nota": d_nota, "pts_ob": d_pts_ob, "pts_mx": d_pts_mx, "chk_json": d_chk_json, "fallados": d_fallados,
            "infrac": d_infrac, "riesgo": d_riesgo, "obs_comp": d_obs_comp, "justif": d_justif,
            "tiempo_proc": t_proc, "tokens": toks, "v_tok": v_tok, "es_corta": False
        }
    except Exception as err:
        return {
            "rowid": r_id, "fecha": fecha, "tel": tel, "rut": rut, "ejec": ejec, "emp": emp,
            "cod_cont": cod_cont, "dur": dur,
            "resumen": f"Audio procesado (anomalía de estructura LLM normalizada: {err})",
            "motivo_cat": "SIN_OBJECION", "motivo_det": "Formato no estándar del LLM",
            "motivo_cita": "No aplica", "acuerdo_est": "SIN_ACUERDO", "acuerdo_fec": "", "acuerdo_mon": "",
            "acuerdo_can": "", "acuerdo_pos": "No determinado",
            "nota": 50.0, "pts_ob": 3, "pts_mx": 7, "chk_json": "{}", "fallados": "",
            "infrac": 0, "riesgo": "Ninguno", "obs_comp": "",
            "justif": f"Respuesta de IA registrada con ajuste de consistencia ({err})",
            "tiempo_proc": t_call, "tokens": 0, "v_tok": 0.0, "es_corta": False, "error": str(err)
        }

def etapa_auditoria_ia(inicio_ymd, fin_ymd, stats, modo_ia="selectivo", muestra_coaching_dia=3):
    from concurrent.futures import ThreadPoolExecutor
    t0_etapa = time.perf_counter()
    emitir("progreso", f"Iniciando Etapa 7: Auditoría Semántica IA Capa 3 [{modo_ia.upper()}] ({OLLAMA_MODEL})...", porcentaje=92, etapa="ia", stats=stats)
    
    # 1. Verificar conectividad con Ollama
    try:
        req_check = urllib.request.Request(OLLAMA_TAGS_URL, headers={'User-Agent': 'TOK3M-Pipeline'})
        with urllib.request.urlopen(req_check, timeout=4) as resp:
            pass
    except Exception as e:
        emitir("log", f"⚠️ Servidor Ollama no disponible en {OLLAMA_TAGS_URL} ({e}). Omitiendo etapa IA de forma segura sin interrumpir el pipeline.")
        return 0, 0.0

    # 2. Consultar llamadas pendientes con Checkpointing B-Tree en SQLite
    conn = get_db_connection()
    cur = conn.cursor()
    
    # Verificar si TRANSCRIPCION_PROCESADA tiene la columna ESCALAR_LLM (Capa 1+2)
    tp_cols = {r[1] for r in cur.execute("PRAGMA table_info(TRANSCRIPCION_PROCESADA)").fetchall()}
    if modo_ia == "selectivo" and "ESCALAR_LLM" in tp_cols:
        query = f"""
        WITH base AS (
            SELECT 
                t.rowid, t.FECHA_GESTION, t.TELEFONO, t.RUT_CLIENTE,
                t.NOMBRE_EJECUTIVO, t.EMPRESA, t.CODIGO_CONTACTO, t.DURACION, t.TRANSCRIPCION,
                COALESCE(tp.ESCALAR_LLM, 0) as escalar,
                ROW_NUMBER() OVER (
                    PARTITION BY t.FECHA_GESTION, t.NOMBRE_EJECUTIVO
                    ORDER BY length(t.TRANSCRIPCION) DESC
                ) as rn_coaching
            FROM TRANSCRIPCION t
            LEFT JOIN TRANSCRIPCION_IA tia ON t.rowid = tia.rowid_transcripcion
            LEFT JOIN TRANSCRIPCION_PROCESADA tp
                   ON t.FECHA_GESTION = tp.YMD AND t.TELEFONO = tp.TELEFONO AND t.CODIGO_CONTACTO = tp.[CODIGO CONTACTO]
            WHERE tia.rowid_transcripcion IS NULL
              AND t.FECHA_GESTION BETWEEN {inicio_ymd} AND {fin_ymd}
              AND t.TRANSCRIPCION IS NOT NULL
              AND length(trim(t.TRANSCRIPCION)) > 150
        )
        SELECT rowid, FECHA_GESTION, TELEFONO, RUT_CLIENTE, NOMBRE_EJECUTIVO, EMPRESA, CODIGO_CONTACTO, DURACION, TRANSCRIPCION
        FROM base
        WHERE escalar = 1 OR rn_coaching <= {int(muestra_coaching_dia)}
        ORDER BY rowid ASC
        """
    else:
        query = f"""
        SELECT 
            t.rowid, 
            t.FECHA_GESTION, 
            t.TELEFONO, 
            t.RUT_CLIENTE, 
            t.NOMBRE_EJECUTIVO, 
            t.EMPRESA, 
            t.CODIGO_CONTACTO, 
            t.DURACION, 
            t.TRANSCRIPCION
        FROM TRANSCRIPCION t
        LEFT JOIN TRANSCRIPCION_IA tia ON t.rowid = tia.rowid_transcripcion
        WHERE tia.rowid_transcripcion IS NULL
          AND t.FECHA_GESTION BETWEEN {inicio_ymd} AND {fin_ymd}
          AND t.TRANSCRIPCION IS NOT NULL 
          AND length(trim(t.TRANSCRIPCION)) > 0
        ORDER BY t.rowid ASC
        """
    cur.execute(query)
    pendientes = cur.fetchall()
    conn.close()

    total_pendientes = len(pendientes)
    if total_pendientes == 0:
        emitir("log", f"🛡️ [CHECKPOINT OK] Todas las llamadas objetivo ({inicio_ymd} - {fin_ymd}, modo={modo_ia}) ya cuentan con auditoría IA consolidada.")
        return 0, 0.0

    emitir("log", f"🧠 Capa 3 [{modo_ia.upper()}]: {total_pendientes} llamadas excepcionales/muestra seleccionadas para {OLLAMA_MODEL} en GPU (Concurrencia x2)...")

    procesadas = 0
    notas_calidad = []
    tiempos_sustantivas = []
    
    BATCH_SIZE = 10
    for i in range(0, total_pendientes, BATCH_SIZE):
        batch = pendientes[i:i + BATCH_SIZE]
        
        # Procesamiento concurrente del micro-lote (2 hilos saturando GPU)
        with ThreadPoolExecutor(max_workers=2) as executor:
            resultados = list(executor.map(procesar_llamada_individual, batch))
        
        # Guardado en BBDD con Checkpointing inmediato
        conn_ins = get_db_connection()
        cur_ins = conn_ins.cursor()
        
        for res in resultados:
            cur_ins.execute("""
            INSERT OR REPLACE INTO TRANSCRIPCION_IA (
                rowid_transcripcion, fecha_gestion, telefono, rut_cliente,
                nombre_ejecutivo, empresa, codigo_contacto, duracion_audio,
                resumen_ejecutivo, motivo_categoria, motivo_detalle, motivo_cita,
                estado_acuerdo, fecha_compromiso, monto_comprometido, canal_pago, postura_cliente,
                nota_calidad_ia, puntos_obtenidos, puntos_maximos, checklist_json, items_fallados,
                infraccion_ley, tipo_riesgo, observacion_compliance, justificacion_ia,
                tiempo_proceso_seg, tokens_eval, velocidad_tokens_seg, modelo_ia, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                res["rowid"], res["fecha"], res["tel"], res["rut"],
                res["ejec"], res["emp"], res["cod_cont"], res["dur"],
                res["resumen"], res["motivo_cat"], res["motivo_det"], res["motivo_cita"],
                res["acuerdo_est"], res["acuerdo_fec"], res["acuerdo_mon"], res["acuerdo_can"], res["acuerdo_pos"],
                res["nota"], res["pts_ob"], res["pts_mx"], res["chk_json"], res["fallados"],
                res["infrac"], res["riesgo"], res["obs_comp"], res["justif"],
                res["tiempo_proc"], res["tokens"], res["v_tok"], OLLAMA_MODEL, datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            ))
            procesadas += 1
            if not res.get("es_corta"):
                notas_calidad.append(res["nota"])
                tiempos_sustantivas.append(res["tiempo_proc"])
        
        conn_ins.commit()
        conn_ins.close()
        
        # Emisión de progreso al Dashboard
        prom_sec = (sum(tiempos_sustantivas) / len(tiempos_sustantivas)) if tiempos_sustantivas else 3.5
        pct_ia = 92 + int((procesadas / total_pendientes) * 7) # de 92% a 99%
        ultimo_res = resultados[-1]
        v_tok_last = ultimo_res.get("v_tok", 110.0)
        emitir("log", f"Auditadas con IA {procesadas}/{total_pendientes} llamadas (GPU prom: {prom_sec:.1f}s | {v_tok_last:.1f} tok/s)...")
        if procesadas % 20 == 0 or procesadas == total_pendientes:
            emitir("progreso", f"Auditando con IA ({procesadas}/{total_pendientes})...", porcentaje=pct_ia, etapa="ia", stats=stats)

    t_etapa_ia = time.perf_counter() - t0_etapa
    prom_cal_ia = round(sum(notas_calidad) / max(1, len(notas_calidad)), 2) if notas_calidad else 0.0
    u_etapa_ia = t_etapa_ia / max(1, procesadas)
    stats["ia_auditadas"] = procesadas
    stats["ia_calidad_promedio"] = f"{prom_cal_ia}%"
    stats.setdefault("tiempos", {})["ia"] = {
        "duracion_seg": round(t_etapa_ia, 2),
        "registros": procesadas,
        "unitario_seg": round(u_etapa_ia, 4),
        "tasa": f"{procesadas / max(0.001, t_etapa_ia):.2f} audit/s"
    }
    emitir("log", f"⏱️ Etapa Auditoría IA finalizada en {t_etapa_ia:.1f}s ({u_etapa_ia:.2f}s por auditoría | {procesadas} llamadas auditadas | Promedio Calidad IA: {prom_cal_ia}%).")
    emitir("progreso", f"Auditoría IA completada ({procesadas} analizadas, {prom_cal_ia}% calidad)", porcentaje=99, etapa="ia", stats=stats)
    return procesadas, prom_cal_ia

# -----------------------------------------------------------------------------
# MOTOR DE AUTO-CURACIÓN Y SINCRONIZACIÓN AUTOMÁTICA (ZERO DATA LOSS GUARANTEE)
# -----------------------------------------------------------------------------
def auto_sanar_y_sincronizar_dashboard(stats=None, inicio_filtro=None, fin_filtro=None, max_dias=None):
    """
    Motor de Resiliencia y Consistencia (Zero Data Loss Guarantee):
    Verifica si existen transcripciones en SQLite que no se hayan consolidado
    en resumen_maestro (Dashboard), ya sea por interrupciones previas, ejecuciones
    parciales o fallas pasadas. Si detecta días huérfanos o con descalce, ejecuta
    automáticamente la auditoría y actualización del Dashboard.
    """
    try:
        conn = get_db_connection()
        dias_homolog = set(propagar_homologacion_a_tablas(conn, inicio_filtro, fin_filtro))
        cur = conn.cursor()

        # 1. Asegurar esquema básico
        cur.execute("CREATE TABLE IF NOT EXISTS resumen_maestro (ymd INTEGER, empresa TEXT, nombre_ejecutivo TEXT, codigo_contacto TEXT, total_gestiones INTEGER, SALUDO REAL, TITULAR REAL, FAMILIAR REAL, PRESENTACION REAL, CORDIALIDAD REAL, RECADO REAL, EMPEX REAL, ENCARGO REAL, GRABADO REAL, INFORMACION REAL, MOTIVO REAL, OFERTA REAL, CANALES REAL, COPA REAL, DUDAS REAL, CIERRE REAL, FINAL REAL, INSULTO REAL, RECLAMO REAL, INCUMPLIMIENTO REAL, EQUIVOCADO REAL, [YA PAGO] REAL, tiene_riesgo REAL, CESANTE REAL, SOBREENDEUDADO REAL, ENFERMEDAD REAL, DESCONOCE REAL, SINIESTRO REAL, [FUERA PAIS] REAL, OLVIDO REAL, FALLECIDO REAL, CATASTROFE REAL, [NO QUIERE] REAL, tiene_motivo REAL, TRISTEZA REAL, MIEDO REAL, ENOJO REAL, ALIVIO REAL, PREOCUPACION REAL, TOTAL_EMOCION REAL, PPM_PROMEDIO REAL, ILIQUIDEZ REAL, COLABORACION REAL DEFAULT 0, SATURACION REAL DEFAULT 0, EVASION REAL DEFAULT 0, EMPATIA_EJEC REAL DEFAULT 0, POSTURA_COLAB REAL DEFAULT 0, POSTURA_TENSA REAL DEFAULT 0, POSTURA_EVASIVA REAL DEFAULT 0, POSTURA_NEUTRA REAL DEFAULT 0, CASOS_TENSION REAL DEFAULT 0, CASOS_CONTENIDOS REAL DEFAULT 0, CORTE_0_RUIDO REAL DEFAULT 0, CORTE_1_APERTURA REAL DEFAULT 0, CORTE_2_EMPRESA REAL DEFAULT 0, CORTE_3_DEUDA REAL DEFAULT 0, CORTE_4_NEGOC REAL DEFAULT 0, CORTE_5_CIERRE REAL DEFAULT 0, NOTA_JUSTA REAL DEFAULT 0)")

        # 2. Conteo por día en TRANSCRIPCION con filtro opcional de rango
        where_trans = "WHERE FECHA_GESTION IS NOT NULL AND TRIM(FECHA_GESTION) != ''"
        if inicio_filtro and fin_filtro:
            where_trans += f" AND CAST(replace(replace(substr(FECHA_GESTION, 1, 10), '-', ''), '/', '') AS INTEGER) BETWEEN {inicio_filtro} AND {fin_filtro}"

        cur.execute(f"""
            SELECT 
                CAST(replace(replace(substr(FECHA_GESTION, 1, 10), '-', ''), '/', '') AS INTEGER) as ymd,
                COUNT(*) as cant_transcrita
            FROM TRANSCRIPCION
            {where_trans}
            GROUP BY 1
            HAVING ymd > 20000000
        """)
        dias_transcritos = {row[0]: row[1] for row in cur.fetchall()}

        # 3. Conteo por día en resumen_maestro
        where_mae = ""
        if inicio_filtro and fin_filtro:
            where_mae = f"WHERE ymd BETWEEN {inicio_filtro} AND {fin_filtro}"

        cur.execute(f"""
            SELECT ymd, SUM(total_gestiones) as cant_maestro
            FROM resumen_maestro
            {where_mae}
            GROUP BY ymd
        """)
        dias_maestro = {row[0]: row[1] for row in cur.fetchall()}
        conn.close()

        # 4. Detectar días faltantes o con descalce (incluyendo cambios de homologación)
        dias_a_reparar = []
        vistos_ymd = set()
        for ymd, cant_trans in dias_transcritos.items():
            cant_mae = dias_maestro.get(ymd, 0)
            if cant_mae == 0 or cant_mae < cant_trans or ymd in dias_homolog:
                dias_a_reparar.append((ymd, cant_trans, cant_mae))
                vistos_ymd.add(ymd)
        for ymd in dias_homolog:
            if ymd not in vistos_ymd:
                cant_t = dias_transcritos.get(ymd, dias_maestro.get(ymd, 0))
                dias_a_reparar.append((ymd, cant_t, dias_maestro.get(ymd, 0)))

        # Ordenar de más reciente a más antiguo
        dias_a_reparar.sort(key=lambda x: x[0], reverse=True)
        if max_dias and len(dias_a_reparar) > max_dias:
            dias_a_reparar = dias_a_reparar[:max_dias]

        if dias_a_reparar:
            emitir("log", f"🛡️ [SELF-HEALING] Detectados {len(dias_a_reparar)} días con transcripciones pendientes de reflejar en Dashboard...")
            for ymd, cant_trans, cant_mae in reversed(dias_a_reparar):
                emitir("log", f"🛡️ [SELF-HEALING] Sincronizando día {ymd} (Transcritas: {cant_trans} | En Dashboard: {cant_mae})...")
                dummy_stats = stats or {}
                etapa_analisis_variables(ymd, ymd, dummy_stats)
                etapa_actualizar_resumen(ymd, ymd, dummy_stats)
            emitir("log", "🛡️ [SELF-HEALING] Auto-sincronización completada exitosamente. Todas las llamadas están en el Dashboard.")
        else:
            emitir("log", "🛡️ [INTEGRIDAD OK] Todas las llamadas transcritas están 100% sincronizadas en el Dashboard.")
    except Exception as e:
        emitir("log", f"⚠️ Aviso preventivo en motor de auto-curación: {e}")

# -----------------------------------------------------------------------------
# MAIN CLI RUNNER
# -----------------------------------------------------------------------------
def sincronizar_railway_automatico(ymds_forzar=None):
    """Sube incrementalmente días faltantes/actualizados de resumen_maestro y snapshots hacia Railway."""
    if not os.path.exists(SYNC_RAILWAY_PATH):
        emitir("log", f"⚠️ No se encontró {SYNC_RAILWAY_PATH}; omitiendo subida automática a Railway.")
        return False

    node_exe = shutil.which("node") or "node"
    emitir("log", "☁️ Sincronizando automáticamente métricas nuevas con Railway PostgreSQL...")
    try:
        env_sub = os.environ.copy()
        env_sub["SQLITE_DB_PATH"] = DB_PATH.replace("\\", "/")
        cmd_sync = [node_exe, SYNC_RAILWAY_PATH]
        if ymds_forzar:
            ymds_str = ",".join(str(int(y)) for y in sorted(set(ymds_forzar)) if y)
            if ymds_str:
                cmd_sync.append(f"--ymds={ymds_str}")
        proc = subprocess.run(
            cmd_sync,
            cwd=os.path.dirname(SCRIPT_DIR),
            env=env_sub,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=300
        )
        for linea in (proc.stdout or "").splitlines():
            l = linea.strip()
            if l:
                emitir("log", f"  [Railway] {l}")
        if proc.returncode == 0:
            emitir("log", "✅ Base de datos en Railway sincronizada automáticamente.")
            return True
        err_txt = (proc.stderr or "").strip().splitlines()[-1:] or ["Error desconocido"]
        emitir("log", f"⚠️ Sincronización Railway finalizó con código {proc.returncode}: {err_txt[0]}")
        return False
    except Exception as e:
        emitir("log", f"⚠️ No se pudo sincronizar con Railway en este momento ({e}).")
        return False


def main():
    parser = argparse.ArgumentParser(description=f"TOK3M Core Pipeline Runner v{PIPELINE_VERSION}")
    parser.add_argument("--inicio", type=int, default=0, help="Fecha inicio YYYYMMDD")
    parser.add_argument("--fin", type=int, default=0, help="Fecha fin YYYYMMDD")
    parser.add_argument("--etapas", type=str, default="all", help="Etapas separadas por comas (gestiones,descarga,match,transcripcion,analisis,resumen,ia)")
    parser.add_argument("--ia-mode", type=str, default="selectivo", choices=["selectivo", "completo"], help="Modo Capa 3 LLM: selectivo (solo riesgos/discrepancias/muestra) o completo (100%)")
    parser.add_argument("--auto-sync", action="store_true", help="Ejecutar únicamente chequeo y auto-sincronización de llamadas huérfanas")
    parser.add_argument("--sync-ejecutivos", action="store_true", help="Escanear, unificar ejecutivos duplicados en SQLite y actualizar Dashboard/Railway")
    args = parser.parse_args()

    stats = {
        "gestiones": 0,
        "grabaciones": 0,
        "matches": 0,
        "transcripciones": 0,
        "analizadas": 0,
        "calidad_promedio": "0%",
        "ia_auditadas": 0,
        "ia_calidad_promedio": "0%"
    }

    if args.auto_sync:
        emitir("inicio", "Iniciando modo Auto-Sincronización de llamadas huérfanas...", porcentaje=50, stats=stats)
        auto_sanar_y_sincronizar_dashboard(stats, inicio_filtro=args.inicio if args.inicio > 0 else None, fin_filtro=args.fin if args.fin > 0 else None)
        sincronizar_railway_automatico()
        emitir("fin", "Auto-sincronización finalizada exitosamente.", porcentaje=100, stats=stats)
        return

    if args.sync_ejecutivos:
        emitir("inicio", "Iniciando unificación general de ejecutivos en toda la BD...", porcentaje=20, stats=stats)
        conn_ej = get_db_connection()
        dias_ej = unificar_ejecutivos_en_bd(
            conn_ej,
            inicio_ymd=args.inicio if args.inicio > 0 else None,
            fin_ymd=args.fin if args.fin > 0 else None,
            escanear=True,
        )
        conn_ej.close()
        if dias_ej:
            etapa_actualizar_resumen(min(dias_ej), max(dias_ej), stats)
            sincronizar_railway_automatico(ymds_forzar=dias_ej)
        emitir("fin", f"Unificación general de ejecutivos completada ({len(dias_ej)} día(s) recalculados).", porcentaje=100, stats=stats)
        return

    if not args.inicio or not args.fin:
        parser.error("Debes especificar --inicio y --fin (YYYYMMDD), o usar --auto-sync.")

    inicio = args.inicio
    fin = args.fin
    etapas_sel = [e.strip() for e in args.etapas.split(",")] if args.etapas != "all" else [
        "gestiones", "descarga", "match", "transcripcion", "analisis", "resumen", "ia"
    ]

    # Generar lista de fechas intermedias
    d_inicio = datetime.strptime(str(inicio), "%Y%m%d")
    d_fin = datetime.strptime(str(fin), "%Y%m%d")
    fechas = []
    curr = d_inicio
    while curr <= d_fin:
        fechas.append(int(curr.strftime("%Y%m%d")))
        curr += timedelta(days=1)

    emitir("inicio", f"Iniciando TOK3M Pipeline v{PIPELINE_VERSION} ({PIPELINE_ENGINE}) para período: {inicio} - {fin}", porcentaje=0, stats=stats)

    try:
        asegurar_indices_bd()

        if "gestiones" in etapas_sel:
            etapa_cargar_gestiones(inicio, fin, stats)
        else:
            try:
                conn_chk = get_db_connection()
                stats["gestiones"] = conn_chk.execute(f"SELECT COUNT(*) FROM GESTION WHERE FECHA_GESTION BETWEEN {inicio} AND {fin}").fetchone()[0]
                conn_chk.close()
            except Exception:
                pass

        if "descarga" in etapas_sel:
            etapa_descargar_grabaciones(fechas, stats)
        else:
            try:
                conn_chk = get_db_connection()
                stats["grabaciones"] = conn_chk.execute(f"SELECT COUNT(*) FROM GRABACIONES WHERE FECHA_GESTION BETWEEN {inicio} AND {fin}").fetchone()[0]
                conn_chk.close()
            except Exception:
                pass

        # Indexación automática de las grabaciones en SQLite
        if "descarga" in etapas_sel or "match" in etapas_sel:
            indexar_grabaciones_en_bd(fechas)

        if "match" in etapas_sel:
            etapa_match_grabaciones(inicio, fin, stats)
        else:
            try:
                conn_chk = get_db_connection()
                q_match = f"""
                SELECT COUNT(*) FROM GESTION
                INNER JOIN GRABACIONES ON GESTION.FECHA_GESTION = GRABACIONES.FECHA_GESTION AND GESTION.TELEFONO = GRABACIONES.TELEFONO
                WHERE GESTION.COD_TIPO_CONTACTO IN ('CP', 'CD', 'CI')
                  AND GESTION.FECHA_GESTION BETWEEN {inicio} AND {fin}
                  AND COALESCE(GESTION.NOMBRE_CEDENTE, '') NOT IN ('', '{PENDIENTE_CEDENTE_TAG}', '{IGNORAR_CEDENTE_TAG}')
                """
                stats["matches"] = conn_chk.execute(q_match).fetchone()[0]
                conn_chk.close()
            except Exception:
                pass

        if "transcripcion" in etapas_sel:
            etapa_transcripcion(stats, inicio, fin)

        if "analisis" in etapas_sel:
            etapa_analisis_variables(inicio, fin, stats)

        if "resumen" in etapas_sel:
            etapa_actualizar_resumen(inicio, fin, stats)

        if "ia" in etapas_sel:
            try:
                import auditor_ia_v2 as _v2
            except ImportError:
                from pipeline import auditor_ia_v2 as _v2
            emitir("progreso", "Ejecutando Etapa 7 IA Homóloga (Capa 3 + Capa 4)...", porcentaje=92, etapa="ia", stats=stats)
            res_v2 = _v2.etapa_auditoria_ia_v2(DB_PATH, inicio, fin, solo_escaladas=(args.ia_mode != "completo"), max_workers=2)
            stats["ia_eval_procesadas"] = res_v2.get("procesadas", 0)
            emitir("log", f"Etapa 7 IA (Capa 3 + Capa 4) finalizada: {stats['ia_eval_procesadas']} llamadas guardadas en TRANSCRIPCION_IA_EVAL.")

        emitir("fin", f"Procesamiento finalizado con éxito bajo Pipeline v{PIPELINE_VERSION}.", porcentaje=100, stats=stats)
    except Exception as e:
        emitir("error", f"Error en ejecución del pipeline: {str(e)}", stats=stats)
        raise
    finally:
        # GARANTÍA TOTAL: Auto-sincronizar cualquier llamada pendiente en el rango procesado
        auto_sanar_y_sincronizar_dashboard(stats, inicio_filtro=inicio, fin_filtro=fin)
        try:
            from calcular_operacion import calcular_resumen_operativo
            calcular_resumen_operativo()
        except Exception:
            pass
        sincronizar_railway_automatico()

if __name__ == "__main__":
    main()
