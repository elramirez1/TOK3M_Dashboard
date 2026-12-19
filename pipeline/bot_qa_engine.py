#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TOK3M BOT GUARDIAN - MOTOR DE AUDITORÍA Y CALIDAD PARA BOTS TELEFÓNICOS
-----------------------------------------------------------------------
Procesa incrementalmente archivos Excel/CSV y audios (.zip o .mp3) desde Muestra_Bot.
- Deduplicación 100% por clave única (RUT + FECHA + HORA).
- Transcripción acelerada Faster-Whisper Turbo (CUDA FP16).
- Auditoría de Silencios, Buzones, Cortes, Negociación, Falsos Compromisos y Género.
- Cálculo de Banderas Q Canónicas y Validación Matemática.
- Emisión de estado en tiempo real para el Dashboard Web.
"""

import os
import sys
import re
import io
import time
import json
import zipfile
import sqlite3
import argparse
import atexit
from datetime import datetime
from collections import Counter

# stdout con autoflush UTF-8
sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)

# Rutas estándar
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DASHBOARD_DIR = os.path.dirname(SCRIPT_DIR)
DEFAULT_INPUT_DIR = r"C:\Users\akros\Desktop\Muestra_Bot"
DB_PATH = r"C:\Users\akros\Documents\Tok3m\database\BOT_QA.db"
STATE_FILE = os.path.join(DASHBOARD_DIR, "server", "bot_qa_state.json")

def _on_engine_exit():
    """Garantiza que al terminar o interrumpirse el script, el estado pase a isRunning: False"""
    try:
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                d = json.load(f)
            if d.get("isRunning"):
                d["isRunning"] = False
                d["progress"] = 100
                d["currentStage"] = "completado"
                d["updatedAt"] = datetime.now().isoformat()
                with open(STATE_FILE, "w", encoding="utf-8") as f:
                    json.dump(d, f, indent=2, ensure_ascii=False)
    except Exception:
        pass

atexit.register(_on_engine_exit)

def emitir_estado(is_running, progreso, etapa, mensaje=None, stats=None, error=None):
    """Guarda el estado en bot_qa_state.json para que el frontend lo lea por SSE/Polling"""
    try:
        data = {
            "isRunning": is_running,
            "progress": progreso,
            "currentStage": etapa,
            "updatedAt": datetime.now().isoformat(),
            "logs": [],
            "stats": stats or {},
            "error": error
        }
        if os.path.exists(STATE_FILE):
            try:
                with open(STATE_FILE, "r", encoding="utf-8") as f:
                    old = json.load(f)
                    data["logs"] = old.get("logs", [])
                    if not stats and "stats" in old:
                        data["stats"] = old["stats"]
            except Exception:
                pass
        
        if mensaje:
            t_str = datetime.now().strftime("%H:%M:%S")
            data["logs"].append(f"[{t_str}] {mensaje}")
            if len(data["logs"]) > 250:
                data["logs"] = data["logs"][-250:]
                
        with open(STATE_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
    except Exception:
        pass

def get_db_connection():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=60.0)
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("""
    CREATE TABLE IF NOT EXISTS BOT_AUDITORIA (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rut TEXT,
        dv TEXT,
        rut_completo TEXT,
        fecha_gestion TEXT,
        hora_gestion TEXT,
        telefono TEXT,
        nombre_cliente TEXT,
        duracion_bot REAL,
        duracion_audio REAL,
        nombre_audio TEXT,
        flujo TEXT,
        id_worklist TEXT,
        detalle_bot TEXT,
        rr_general_bot TEXT,
        rr_gestion_bot TEXT,
        qcon_bot INTEGER,
        qrp_bot INTEGER,
        qct_bot INTEGER,
        qex_bot INTEGER,
        qcp_bot INTEGER,
        transcripcion TEXT,
        tiempo_transcripcion REAL,
        detalle_auditado TEXT,
        es_discrepancia INTEGER,
        tipo_discrepancia TEXT,
        evaluacion_genero TEXT,
        observacion_cualitativa TEXT,
        evidencia_cita TEXT,
        q_aud INTEGER DEFAULT 1,
        qcon_aud INTEGER,
        qnc_aud INTEGER,
        qrp_aud INTEGER,
        qct_aud INTEGER,
        qex_aud INTEGER,
        qcp_aud INTEGER,
        qsm_aud INTEGER,
        qsh_aud INTEGER,
        qcut_aud INTEGER,
        qamb_aud INTEGER,
        qeq_aud INTEGER,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(rut, fecha_gestion, hora_gestion)
    )
    """)
    return conn

# -----------------------------------------------------------------------------
# DICCIONARIOS DE EVALUACIÓN HEURÍSTICA Y REGLAS CANÓNICAS
# -----------------------------------------------------------------------------
# En cobranza en Chile (SERNAC y Ley 19.628 de Protección de la Vida Privada):
# 1. Un "Aló" NUNCA es confirmación de titularidad (sólo apertura o no escucha).
# 2. Solo modismos inequívocos validan la identidad antes de pasar al Turno 2.
PALABRAS_CONFIRMACION_TITULAR = [
    r"\bcon [eé]l\b", r"\bcon ella\b", r"\byo soy\b", r"\bel mismo\b", r"\bla misma\b",
    r"\bd[ií]game\b", r"\bd[ií]ga( no m[aá]s)?\b", r"\bcu[eé]nteme\b", r"\bqu[eé] necesita\b",
    r"\bhabla con\b", r"\bs[ií],? el mismo\b", r"\bs[ií],? ella misma\b", r"\bs[ií],? con [eé]l\b"
]

PALABRAS_NO_ESCUCHA = [
    r"\bal[oó]\b", r"\bal[oó],? al[oó]\b", r"\bqui[eé]n es\b", r"\bqui[eé]n habla\b",
    r"\bde parte de qui[eé]n\b", r"\bqu[eé] pas[oó]\b", r"\bno se escucha\b", r"\bno le escucho\b", r"\bhola\b"
]

FRASES_BUZON = [
    r"deje su mensaje", r"casilla de voz", r"buz[oó]n", r"despu[eé]s del tono",
    r"la persona que llama", r"no est[aá] disponible", r"apagado o fuera", r"correo de voz"
]

FRASES_RECHAZO_PAGO = [
    r"no voy a pagar", r"no tengo plata", r"no tengo dinero", r"no puedo pagar",
    r"no voy a cancelar", r"mu[eé]strame", r"tr[aá]eme los papeles", r"no reconozco",
    r"qu[eé] est[aá]is cobr[aá]ndome", r"estoy cesante", r"no tengo pega", r"no s[eé] de qu[eé]"
]

FRASES_ACEPTACION_FECHA = [
    r"s[ií],? puedo", r"s[ií],? pago", r"voy a pagar", r"de acuerdo", r"el viernes",
    r"el lunes", r"el martes", r"el mi[eé]rcoles", r"el jueves", r"el s[aá]bado",
    r"este fin de semana", r"a fin de mes", r"el quince", r"el d[ií]a"
]

FRASES_EQUIVOCADO = [
    r"\bno,? no\b", r"\bno,? no es\b", r"no vive ac[aá]", r"n[uú]mero equivocado", r"no es ac[aá]",
    r"no lo conozco", r"no la conozco", r"no es mi n[uú]mero", r"falleci[oó]", r"no soy yo", r"no est[aá]"
]

NOMBRES_FEMENINOS = {
    "MARIA", "CARMEN", "ANA", "ROSA", "GLADYS", "OLGA", "MARTA", "ELIZABETH", "KAREN",
    "JESSICA", "PATRICIA", "SILVIA", "MARGARITA", "CLAUDIA", "PAOLA", "VALESKA", "ANDREA",
    "GABRIELA", "SELMA", "FRANCISCA", "CAMILA", "DANIELA", "CAROLINA", "PAULINA", "LILIANA"
}

def evaluar_genero(nombre_completo, transcript):
    if not nombre_completo:
        return "NO_APLICA"
    primer_nombre = nombre_completo.strip().split()[0].upper()
    es_mujer = primer_nombre in NOMBRES_FEMENINOS
    t_lower = transcript.lower()
    
    # El bot debe usar Don con hombres y Doña con mujeres
    dijo_don = bool(re.search(r"\bdon\s+" + re.escape(primer_nombre.lower()), t_lower))
    dijo_dona = bool(re.search(r"\bdo[nñ]a\s+" + re.escape(primer_nombre.lower()), t_lower))
    
    if es_mujer:
        if dijo_dona: return "CORRECTO (DOÑA)"
        if dijo_don: return "INCORRECTO (DIJO DON A MUJER)"
    else:
        if dijo_don: return "CORRECTO (DON)"
        if dijo_dona: return "INCORRECTO (DIJO DOÑA A HOMBRE)"
    return "NEUTRO"

import unicodedata

def strip_accents(text):
    if not text:
        return ""
    return ''.join(c for c in unicodedata.normalize('NFD', str(text)) if unicodedata.category(c) != 'Mn')

def analizar_voz_humana(transcript, nombre_cliente):
    """
    Analiza la respuesta humana discriminando:
    1. Confirmación estricta de titularidad ("con él", "dígame", "yo soy").
    2. Negación o equivocado ("no, no es", "no vive acá").
    3. No escucha / apertura sin validar ("aló", "¿quién es?").
    4. Silencio o sólo saludo del bot sintetizado.
    """
    if not transcript or len(transcript.strip()) == 0:
        return {
            "hubo_voz": False,
            "es_confirmacion": False,
            "es_equivocado": False,
            "es_solo_alo": False,
            "evidencia": ""
        }
    
    t_norm = strip_accents(transcript.lower())

    # 1. Remover frases y patrones propios del saludo del bot
    t_clean = t_norm
    bot_patterns = [
        r"\bhola\b", r"\bbuenos?\b", r"\bbuenas?\b", r"\bdias?\b", r"\btardes?\b",
        r"\bhablo\b", r"\bcomunico\b", r"\bme\b", r"\bcon\b", r"\bdon\b", r"\bdona\b",
        r"\bsenor\b", r"\bsenora\b", r"\bpor favor\b"
    ]
    for p in bot_patterns:
        t_clean = re.sub(p, " ", t_clean)
        
    # 2. Remover palabras del nombre del cliente sintetizado por TTS
    if nombre_cliente:
        nom_norm = strip_accents(nombre_cliente.lower())
        for part in nom_norm.split():
            if len(part) >= 2:
                t_clean = re.sub(r"\b" + re.escape(part) + r"\b", " ", t_clean)

    t_clean = re.sub(r"[^a-z\s]", " ", t_clean)
    words = [w for w in t_clean.split() if len(w) > 1 and w not in ('de', 'la', 'el', 'un', 'una', 'y', 'o', 'al')]

    # Si tras limpiar el saludo institucional y el nombre no queda nada, fue silencio absoluto
    if len(words) == 0:
        return {
            "hubo_voz": False,
            "es_confirmacion": False,
            "es_equivocado": False,
            "es_solo_alo": False,
            "evidencia": ""
        }

    # 3. Verificar confirmación explícita de titularidad en el habla del cliente
    for pat in PALABRAS_CONFIRMACION_TITULAR:
        m = re.search(pat, t_clean)
        if m:
            return {
                "hubo_voz": True,
                "es_confirmacion": True,
                "es_equivocado": False,
                "es_solo_alo": False,
                "evidencia": m.group(0)
            }

    # 4. Verificar negación o equivocado
    for pat in FRASES_EQUIVOCADO:
        m = re.search(pat, t_clean)
        if m:
            return {
                "hubo_voz": True,
                "es_confirmacion": False,
                "es_equivocado": True,
                "es_solo_alo": False,
                "evidencia": m.group(0)
            }

    # 5. Verificar si es solo "aló" o no escucha
    for pat in PALABRAS_NO_ESCUCHA:
        m = re.search(pat, t_clean)
        if m:
            return {
                "hubo_voz": True,
                "es_confirmacion": False,
                "es_equivocado": False,
                "es_solo_alo": True,
                "evidencia": m.group(0)
            }

    # 6. Palabras afirmativas o negativas sueltas
    if "si" in words and len(words) <= 3:
        return {
            "hubo_voz": True,
            "es_confirmacion": True,
            "es_equivocado": False,
            "es_solo_alo": False,
            "evidencia": "sí"
        }

    if "no" in words and len(words) <= 3:
        return {
            "hubo_voz": True,
            "es_confirmacion": False,
            "es_equivocado": True,
            "es_solo_alo": False,
            "evidencia": "no"
        }

    # 7. Si hay 2 o más palabras sustantivas fuera del saludo del bot
    if len(words) >= 2:
        return {
            "hubo_voz": True,
            "es_confirmacion": False,
            "es_equivocado": False,
            "es_solo_alo": True,
            "evidencia": " ".join(words[:3])
        }

    return {
        "hubo_voz": False,
        "es_confirmacion": False,
        "es_equivocado": False,
        "es_solo_alo": False,
        "evidencia": ""
    }

def hubo_respuesta_humana_real(transcript, nombre_cliente):
    info = analizar_voz_humana(transcript, nombre_cliente)
    return info["hubo_voz"], info["evidencia"]

def extraer_respuesta_cliente(transcript, nombre_cliente):
    """Separa el saludo del bot de la respuesta real del cliente"""
    if not transcript:
        return ""
    if not nombre_cliente:
        return re.sub(r"^(hola,?\s+(buenas?\s+(tardes|d[ií]as)|buen\s+d[ií]a)[^?.]*(\?|\.|\,)?)", "", transcript, flags=re.I).strip()
    
    primer_nombre = nombre_cliente.strip().split()[0]
    patron = rf"^.*?(hablo\s+con|me\s+comunico\s+con)[^?.]*({re.escape(primer_nombre)})?[^?.]*(\.|\?|\,)?"
    texto_cliente = re.sub(patron, "", transcript, flags=re.IGNORECASE).strip()
    return texto_cliente

# -----------------------------------------------------------------------------
# AUDITORÍA DE LLAMADA INDIVIDUAL (LOG BOT VS TRANSCRIPT REAL)
# -----------------------------------------------------------------------------
def auditar_llamada(rec, transcript, dur_real):
    det_bot = str(rec.get("DETALLE (BOT)") or "").strip().upper()
    nombre = str(rec.get("NOMBRE_COMPLETO") or "").strip().upper()
    
    # 0. Protección: Si no hay audio o transcripción, NUNCA levantar discrepancia de habla
    if not transcript or len(transcript.strip()) == 0 or dur_real == 0:
        qcon_aud = 0 if "NO CONTESTA" in det_bot else (1 if dur_real >= 3.0 else 0)
        qnc_aud = 1 if qcon_aud == 0 else 0
        return {
            "detalle_auditado": det_bot if "NO CONTESTA" in det_bot else f"{det_bot} (SIN AUDIO)",
            "es_discrepancia": 0,
            "tipo_discrepancia": "NINGUNA",
            "evaluacion_genero": "NO_APLICA",
            "observacion": "Sin grabación de audio o llamada no contestada (no evaluable para diálogo)." if "NO CONTESTA" not in det_bot else "Sin conexión Asterisk (No Contesta).",
            "evidencia": "",
            "q_aud": 1,
            "qcon_aud": qcon_aud,
            "qnc_aud": qnc_aud,
            "qrp_aud": 0,
            "qct_aud": 0,
            "qex_aud": 0,
            "qcp_aud": 0,
            "qsm_aud": 1 if "MAQUINA" in det_bot else 0,
            "qsh_aud": 1 if "HUMANO" in det_bot else 0,
            "qcut_aud": 1 if ("CORTA" in det_bot or qcon_aud == 1) else 0,
            "qamb_aud": 0,
            "qeq_aud": 0
        }

    es_discrepancia = 0
    tipo_discrepancia = "NINGUNA"
    detalle_auditado = det_bot
    observacion = "Tipificación coherente con el audio."
    evidencia = ""
    
    t_lower = transcript.lower()
    info_voz = analizar_voz_humana(transcript, nombre)
    hubo_voz_cliente = info_voz["hubo_voz"]
    evidencia_voz = info_voz["evidencia"]
    es_confirmacion_titular = info_voz["es_confirmacion"]
    es_equivocado_cliente = info_voz["es_equivocado"]
    es_solo_alo = info_voz["es_solo_alo"]
    resp_cliente = extraer_respuesta_cliente(transcript, nombre).lower()
    
    hay_buzon = any(re.search(pat, t_lower) for pat in FRASES_BUZON)
    hay_rechazo = any(re.search(pat, t_lower) for pat in FRASES_RECHAZO_PAGO)
    hay_aceptacion = any(re.search(pat, t_lower) for pat in FRASES_ACEPTACION_FECHA)
    hay_equivocado = es_equivocado_cliente or any(re.search(pat, t_lower) for pat in FRASES_EQUIVOCADO)
    
    eval_genero = evaluar_genero(nombre, transcript)
    
    # 1. CORTES (CORTA ANTES, AL OIR NOMBRE, INSISTENCIA, PRESENTACION, CANAL, COMPROMISO)
    if "CORTA" in det_bot:
        if "COMPROMISO" in det_bot or "COPA" in det_bot:
            # ESCUCHA COMPROMISO DE PAGO Y CORTA (CUT_COPA) es un corte normal
            if hay_aceptacion and not hay_rechazo:
                es_discrepancia = 1
                tipo_discrepancia = "FALSO_NEGATIVO_COMPROMISO"
                detalle_auditado = "FALSO NEGATIVO - CLIENTE SI DIO FECHA"
                observacion = "El cliente acordó pagar pero el bot clasificó que cortó la llamada."
                evidencia = evidencia_voz[:60]
            else:
                detalle_auditado = "CORTE EN COMPROMISO CONFIRMADO"
                observacion = "Cliente escuchó la propuesta de pago y cortó sin confirmar fecha."
        else:
            detalle_auditado = f"CORTE CONFIRMADO ({det_bot})"
            observacion = "Llamada cortada en la fase señalada."

    # 2. SILENCIOS (Humano o Máquina en Asterisk Record)
    elif "SILENCIO" in det_bot:
        if not hubo_voz_cliente or dur_real < 3.0:
            detalle_auditado = "SILENCIO REAL CONFIRMADO"
            observacion = "Llamada efectivamente sin respuesta del cliente tras el saludo del bot."
        elif es_confirmacion_titular:
            # El cliente sí confirmó ser el titular con modismo explícito ("con él", "dígame", "yo soy")
            es_discrepancia = 1
            tipo_discrepancia = "DESINCRONIZACION_SALUDO"
            detalle_auditado = "DESINCRONIZACION - CLIENTE CONFIRMO IDENTIDAD"
            observacion = f"El cliente confirmó titularidad de forma inequívoca ('{evidencia_voz}'), pero Asterisk desincronizó y cerró por trailing silence."
            evidencia = evidencia_voz[:60]
        elif es_equivocado_cliente:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_SILENCIO_EQUIVOCADO"
            detalle_auditado = "CLIENTE INDICO EQUIVOCADO"
            observacion = f"El interlocutor indicó que no es el titular ('{evidencia_voz}'), debió tipificarse Teléfono Equivocado."
            evidencia = evidencia_voz[:60]
        else:
            # Hubo voz pero fue "Aló", "¿Quién habla?" o sobrehabla pre-grabación
            # En cobranza en Chile (SERNAC / Ley 19.628) "Aló" no valida identidad
            es_discrepancia = 1
            tipo_discrepancia = "SOBREHABLA_PRE_GRABACION"
            detalle_auditado = "SOBREHABLA PRE-GRABACION (TALK-OVER FASTAGI)"
            observacion = f"El cliente emitió voz inicial ('{evidencia_voz}') durante el Playback() del bot sin barge-in. Asterisk Record(silence=1) grabó silencio. No valida titularidad SERNAC."
            evidencia = evidencia_voz[:60]

    # 3. BUZÓN DE VOZ
    elif "BUZON" in det_bot:
        if hay_buzon:
            detalle_auditado = "BUZON REAL CONFIRMADO"
            observacion = "Casilla de voz o IVR detectado correctamente."
        elif hubo_voz_cliente:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_BUZON"
            detalle_auditado = "FALSO BUZON - HUMANO CONTESTO"
            observacion = "El bot clasificó Buzón de Voz pero contestó una persona real."
            evidencia = evidencia_voz[:60]

    # 4. CASO COMPROMISO DE PAGO CONFIRMADO (FIN_COPA)
    elif det_bot == "COMPROMISO DE PAGO CONFIRMADO":
        if hay_rechazo:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_COMPROMISO"
            detalle_auditado = "FALSO COMPROMISO - CLIENTE RECHAZA"
            observacion = "El bot forzó compromiso pero el cliente se negó expresamente o rechazó la deuda."
            for pat in FRASES_RECHAZO_PAGO:
                m = re.search(pat, t_lower)
                if m:
                    evidencia = m.group(0)
                    break
        elif re.search(r"ya\s+est[aá]\s+pagad[oa]|ya\s+pagu[eé]|transfer[ií]", t_lower):
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_COMPROMISO"
            detalle_auditado = "FALSO COMPROMISO - CLIENTE YA PAGO"
            observacion = "El cliente indicó que ya pagó/transfirió, pero el bot lo tipificó como compromiso confirmado."
            evidencia = "Cliente indica ya pagado"
        elif hay_aceptacion or (re.search(r"pr[oó]ximos\s+(tres|3)\s+d[ií]as", t_lower) and re.search(r"\b(s[ií]|ya|bueno|de acuerdo|lo voy a ver|voy a ir|ma[nñ]ana)\b", t_lower)):
            detalle_auditado = "COMPROMISO REAL VALIDADO"
            observacion = "El cliente acordó una fecha válida de pago o aceptó la propuesta de los próximos 3 días."
        else:
            es_discrepancia = 1
            tipo_discrepancia = "COMPROMISO_DUDOSO"
            detalle_auditado = "COMPROMISO SIN CONFIRMACION EXPLICITA"
            observacion = "No se detectó confirmación explícita de compromiso en la transcripción."

    # 5. CASO TELEFONO EQUIVOCADO
    elif "EQUIVOCADO" in det_bot:
        dijo_no = es_equivocado_cliente or bool(re.search(r"\bno\b", t_lower))
        if dijo_no:
            detalle_auditado = "EQUIVOCADO CONFIRMADO"
            observacion = "El interlocutor indicó que no es el titular."
            evidencia = "Interlocutor niega identidad"
        elif hubo_voz_cliente and es_confirmacion_titular:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_EQUIVOCADO"
            detalle_auditado = "FALSO EQUIVOCADO - CLIENTE DIJO SER TITULAR"
            observacion = "El cliente confirmó ser el titular pero el bot tipificó teléfono equivocado."
            evidencia = evidencia_voz[:60]
        else:
            detalle_auditado = "EQUIVOCADO CONFIRMADO"
            observacion = "Tipificación consistente con el audio."

    # 6. CASO CLIENTE NO ENTREGA FECHA DE PAGO
    elif "NO ENTREGA FECHA" in det_bot:
        if hay_aceptacion or re.search(r"\bhoy\s+d[ií]a\b", t_lower):
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_NEGATIVO_COMPROMISO"
            detalle_auditado = "FALSO NEGATIVO - CLIENTE SI DIO FECHA"
            observacion = "El cliente ofreció pagar o dio fecha ('hoy día'/compromiso) pero el bot lo clasificó erróneamente como no entrega fecha."
            evidencia = evidencia_voz[:60]
        else:
            detalle_auditado = "NO ENTREGA FECHA CONFIRMADO"
            observacion = "Conversación existió pero no se fijó fecha de pago."

    # Banderas Q Canónicas Auditadas
    qcon_aud = 1 if dur_real >= 3.0 and not hay_buzon else 0
    qnc_aud = 1 if qcon_aud == 0 else 0
    qrp_aud = 1 if qcon_aud == 1 and ("SILENCIO" not in detalle_auditado and "CORTA" not in detalle_auditado) else 0
    qct_aud = 1 if qrp_aud == 1 and "EQUIVOCADO" not in detalle_auditado and "TERCERO" not in detalle_auditado else 0
    qcp_aud = 1 if "COMPROMISO REAL" in detalle_auditado else 0
    qeq_aud = 1 if "EQUIVOCADO CONFIRMADO" in detalle_auditado else 0
    qex_aud = 1 if (qcp_aud == 1 or qeq_aud == 1 or "NO ENTREGA FECHA" in detalle_auditado or "RECADO" in detalle_auditado) else 0
    qsm_aud = 1 if "MAQUINA" in det_bot and not hubo_voz_cliente else 0
    qsh_aud = 1 if "HUMANO" in det_bot and not hubo_voz_cliente else 0
    qcut_aud = 1 if "CORTA" in det_bot or (qcon_aud == 1 and qrp_aud == 0 and qsm_aud == 0 and qsh_aud == 0) else 0
    qamb_aud = 1 if (qrp_aud == 1 and qex_aud == 0 and "ENTIENDE" in det_bot) else 0

    return {
        "detalle_auditado": detalle_auditado,
        "es_discrepancia": es_discrepancia,
        "tipo_discrepancia": tipo_discrepancia,
        "evaluacion_genero": eval_genero,
        "observacion": observacion,
        "evidencia": evidencia,
        "q_aud": 1,
        "qcon_aud": qcon_aud,
        "qnc_aud": qnc_aud,
        "qrp_aud": qrp_aud,
        "qct_aud": qct_aud,
        "qex_aud": qex_aud,
        "qcp_aud": qcp_aud,
        "qsm_aud": qsm_aud,
        "qsh_aud": qsh_aud,
        "qcut_aud": qcut_aud,
        "qamb_aud": qamb_aud,
        "qeq_aud": qeq_aud
    }

# -----------------------------------------------------------------------------
# EJECUTOR PRINCIPAL
# -----------------------------------------------------------------------------
def procesar_carpeta_muestra(carpeta_entrada=DEFAULT_INPUT_DIR, limite_max=None):
    emitir_estado(True, 5, "iniciando", f"Iniciando TOK3M Bot Guardian sobre: {carpeta_entrada}")
    print("="*75)
    print("🤖 TOK3M BOT GUARDIAN - MOTOR INCREMENTAL DE AUDITORÍA BOT")
    print(f"📁 Carpeta de entrada: {carpeta_entrada}")
    print("="*75)
    
    if not os.path.exists(carpeta_entrada):
        err = f"La carpeta {carpeta_entrada} no existe."
        emitir_estado(False, 0, "error", error=err)
        print(f"❌ {err}")
        return

    # 1. Buscar archivos Excel/CSV
    excel_files = [f for f in os.listdir(carpeta_entrada) if f.lower().endswith(('.xlsx', '.xls', '.csv')) and not f.startswith('~$')]
    if not excel_files:
        err = "No se encontraron archivos de gestión (.xlsx / .csv) en la carpeta."
        emitir_estado(False, 100, "completado", mensaje=f"⚠️ {err}")
        print(f"⚠️ {err}")
        return

    # Usar el archivo más reciente
    excel_files.sort(key=lambda f: os.path.getmtime(os.path.join(carpeta_entrada, f)), reverse=True)
    excel_path = os.path.join(carpeta_entrada, excel_files[0])
    emitir_estado(True, 10, "leyendo_excel", f"Leyendo archivo de gestiones: {excel_files[0]}")
    print(f"📄 Archivo de gestiones seleccionado: {excel_files[0]}")

    import openpyxl
    wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()
    
    headers = [str(h).strip().upper() for h in rows[0]]
    idx_map = {h: i for i, h in enumerate(headers)}
    
    print(f"📊 Total gestiones en archivo: {len(rows)-1:,}")
    
    # 2. Conectar a BD y consultar registros YA procesados (Deduplicación estricta)
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT rut, fecha_gestion, hora_gestion FROM BOT_AUDITORIA")
    ya_procesados = set((str(r[0]), str(r[1]), str(r[2])) for r in cur.fetchall())
    print(f"🛡️ Registros históricos ya existentes en BD: {len(ya_procesados):,} (se omitirán)")
    
    # 3. Filtrar registros pendientes
    pendientes = []
    for r in rows[1:]:
        rut = str(r[idx_map.get("RUT", 0)] or "").strip()
        fec = str(r[idx_map.get("FECHA_GESTION", 3)] or "").strip()
        hor = str(r[idx_map.get("HORA_GESTION", 4)] or "").strip()
        if not rut or not hor:
            continue
        if (rut, fec, hor) in ya_procesados:
            continue
            
        rec = {headers[i]: r[i] for i in range(len(headers))}
        pendientes.append(rec)
        
    total_pendientes = len(pendientes)
    print(f"⚡ Gestiones pendientes de auditar: {total_pendientes:,}")
    
    if total_pendientes == 0:
        msg = "✅ Todas las llamadas ya estaban auditadas. Cero trabajo repetido."
        emitir_estado(False, 100, "completado", mensaje=msg)
        print(msg)
        conn.close()
        return

    # 4. Mapear Audios Disponibles (.zip o .mp3 sueltos)
    zip_files = [f for f in os.listdir(carpeta_entrada) if f.lower().endswith('.zip')]
    zip_obj = None
    audios_en_zip = {}
    if zip_files:
        zip_files.sort(key=lambda f: os.path.getmtime(os.path.join(carpeta_entrada, f)), reverse=True)
        zip_path = os.path.join(carpeta_entrada, zip_files[0])
        print(f"📦 Paquete ZIP de audios detectado: {zip_files[0]}")
        zip_obj = zipfile.ZipFile(zip_path, 'r')
        for f in zip_obj.namelist():
            parts = f.split('_')
            if len(parts) >= 2:
                audios_en_zip[f"{parts[0]}_{parts[1]}"] = f

    # Cargar modelo Faster-Whisper Turbo
    emitir_estado(True, 20, "cargando_modelo", "Cargando Faster-Whisper Turbo en GPU...")
    print("\n⚡ Cargando modelo Faster-Whisper Turbo (CUDA FP16)...")
    import faster_whisper
    try:
        model = faster_whisper.WhisperModel("turbo", device="cuda", compute_type="float16")
        print("✅ Whisper Turbo inicializado en GPU con éxito.")
    except Exception as e:
        print(f"Aviso CUDA: Usando CPU int8 ({e})")
        model = faster_whisper.WhisperModel("turbo", device="cpu", compute_type="int8")

    scratch_audio_dir = os.path.join(DASHBOARD_DIR, "server", "temp_audios")
    os.makedirs(scratch_audio_dir, exist_ok=True)

    if limite_max and limite_max > 0:
        pendientes = pendientes[:limite_max]
        total_pendientes = len(pendientes)
        print(f"⚙️ Limitando procesamiento a muestra de: {limite_max} llamadas")

    emitir_estado(True, 25, "auditando", f"Auditando {total_pendientes} llamadas nuevas...")

    procesadas = 0
    discrepancias_acum = 0
    t0_global = time.perf_counter()
    
    stats_live = Counter()

    for idx, rec in enumerate(pendientes, 1):
        rut = str(rec.get("RUT") or "").strip()
        fec = str(rec.get("FECHA_GESTION") or "").strip()
        hor = str(rec.get("HORA_GESTION") or "").strip()
        hor_key = hor.replace(":", "-")
        key = f"{rut}_{hor_key}"
        
        # Buscar audio correspondiente
        nombre_audio = audios_en_zip.get(key)
        audio_path_disk = None
        dur_real = float(rec.get("DURACION") or 0.0)
        
        transcript = ""
        t_trans = 0.0

        if nombre_audio and zip_obj:
            # Extraer temporalmente para transcripción rápida
            extracted_path = os.path.join(scratch_audio_dir, nombre_audio)
            if not os.path.exists(extracted_path):
                with zip_obj.open(nombre_audio) as zf, open(extracted_path, "wb") as of:
                    of.write(zf.read())
            audio_path_disk = extracted_path

        elif os.path.exists(os.path.join(carpeta_entrada, f"{key}.mp3")):
            audio_path_disk = os.path.join(carpeta_entrada, f"{key}.mp3")
            nombre_audio = f"{key}.mp3"

        # Transcribir si hay audio
        if audio_path_disk and os.path.exists(audio_path_disk):
            try:
                t0 = time.perf_counter()
                segments, info = model.transcribe(audio_path_disk, language="es")
                transcript = " ".join(s.text.strip() for s in segments)
                t_trans = round(time.perf_counter() - t0, 3)
                dur_real = round(info.duration, 2)
            except Exception as e:
                transcript = f"[Error transcribiendo: {e}]"

        # Auditar la llamada contra su audio y datos
        res = auditar_llamada(rec, transcript, dur_real)
        
        if res["es_discrepancia"]:
            discrepancias_acum += 1
            stats_live[res["tipo_discrepancia"]] += 1

        # Insertar en BOT_AUDITORIA
        cur.execute("""
        INSERT OR REPLACE INTO BOT_AUDITORIA (
            rut, dv, rut_completo, fecha_gestion, hora_gestion, telefono,
            nombre_cliente, duracion_bot, duracion_audio, nombre_audio, flujo, id_worklist,
            detalle_bot, rr_general_bot, rr_gestion_bot, qcon_bot, qrp_bot, qct_bot, qex_bot, qcp_bot,
            transcripcion, tiempo_transcripcion,
            detalle_auditado, es_discrepancia, tipo_discrepancia, evaluacion_genero, observacion_cualitativa, evidencia_cita,
            q_aud, qcon_aud, qnc_aud, qrp_aud, qct_aud, qex_aud, qcp_aud, qsm_aud, qsh_aud, qcut_aud, qamb_aud, qeq_aud
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            rut, rec.get("DV"), rec.get("RUT_COMPLETO"), fec, hor, str(rec.get("TELEFONO")),
            rec.get("NOMBRE_COMPLETO"), float(rec.get("DURACION") or 0.0), dur_real, nombre_audio or f"{key}.mp3",
            rec.get("FLUJO"), str(rec.get("ID_WORKLIST")),
            rec.get("DETALLE (BOT)"), rec.get("RR_GENERAL"), rec.get("RR_GESTION (BOT)"),
            int(rec.get("QCON") or 0), int(rec.get("QRP") or 0), int(rec.get("QCT") or 0),
            int(rec.get("QEX") or 0), int(rec.get("QCP") or 0),
            transcript, t_trans,
            res["detalle_auditado"], res["es_discrepancia"], res["tipo_discrepancia"],
            res["evaluacion_genero"], res["observacion"], res["evidencia"],
            res["q_aud"], res["qcon_aud"], res["qnc_aud"], res["qrp_aud"], res["qct_aud"],
            res["qex_aud"], res["qcp_aud"], res["qsm_aud"], res["qsh_aud"], res["qcut_aud"],
            res["qamb_aud"], res["qeq_aud"]
        ))
        
        procesadas += 1

        if procesadas % 10 == 0 or procesadas == total_pendientes:
            conn.commit()
            pct = 25 + int((procesadas / total_pendientes) * 70)
            t_elap = time.perf_counter() - t0_global
            tasa = procesadas / max(0.001, t_elap)
            msg_p = f"Auditadas {procesadas}/{total_pendientes} llamadas ({tasa:.1f} llam/s) | {discrepancias_acum} discrepancias detectadas"
            emitir_estado(True, pct, "auditando", msg_p, stats={
                "procesadas": procesadas,
                "discrepancias": discrepancias_acum,
                "falsos_silencios": stats_live["FALSO_SILENCIO"],
                "falsos_compromisos": stats_live["FALSO_COMPROMISO"],
                "falsos_buzones": stats_live["FALSO_BUZON"],
                "falsos_equivocados": stats_live["FALSO_EQUIVOCADO"]
            })
            print(f"  [{procesadas}/{total_pendientes}] {msg_p}")

    conn.commit()
    conn.close()
    if zip_obj:
        zip_obj.close()

    t_total = time.perf_counter() - t0_global
    acc_global = round((1 - (discrepancias_acum / max(1, procesadas))) * 100, 1)
    
    resumen_final = f"🎉 AUDITORÍA COMPLETADA EN {t_total:.1f}s ({procesadas/max(0.001, t_total):.1f} llam/s). Precisión Real Bot: {acc_global}% ({discrepancias_acum} discrepancias en {procesadas} llamadas)."
    print("\n" + "="*75)
    print(resumen_final)
    print("="*75)
    
    emitir_estado(False, 100, "completado", resumen_final, stats={
        "total_auditadas": procesadas,
        "discrepancias": discrepancias_acum,
        "accuracy_bot": f"{acc_global}%",
        "falsos_silencios": stats_live["FALSO_SILENCIO"],
        "falsos_compromisos": stats_live["FALSO_COMPROMISO"],
        "falsos_buzones": stats_live["FALSO_BUZON"],
        "falsos_equivocados": stats_live["FALSO_EQUIVOCADO"]
    })

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="TOK3M Bot QA Engine")
    parser.add_argument("--carpeta", type=str, default=DEFAULT_INPUT_DIR, help="Ruta carpeta de entrada")
    parser.add_argument("--limite", type=int, default=None, help="Límite de llamadas a auditar para pruebas")
    args = parser.parse_args()

    procesar_carpeta_muestra(carpeta_entrada=args.carpeta, limite_max=args.limite)
