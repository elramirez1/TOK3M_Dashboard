# -*- coding: utf-8 -*-
"""
Motor Optimizado Capa 3 (Evaluación Homóloga Puro 0/1) + Capa 4 (Arbitraje de Discrepancias).
Sin resúmenes narrativos ni coaching libre: máxima velocidad y precisión en GPU local (Ollama).
"""
import json
import re
import time
import unicodedata
import urllib.request

OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"
OLLAMA_MODEL = "qwen2.5:7b"

CONTACT_RULES = {
    "CP": ["SALUDO", "TITULAR", "PRESENTACION", "CORDIALIDAD", "EMPEX", "ENCARGO", "GRABADO", "INFORMACION", "MOTIVO", "OFERTA", "CANALES", "COPA", "DUDAS", "CIERRE"],
    "CD": ["SALUDO", "TITULAR", "PRESENTACION", "CORDIALIDAD", "EMPEX", "ENCARGO", "GRABADO", "INFORMACION", "MOTIVO", "OFERTA", "CANALES", "CIERRE"],
    "CI": ["SALUDO", "TITULAR", "FAMILIAR", "PRESENTACION", "CORDIALIDAD", "RECADO", "EMPEX", "ENCARGO", "CIERRE"],
}

ALL_16_KEYS = [
    "SALUDO", "PRESENTACION", "EMPEX", "ENCARGO", "GRABADO", "TITULAR",
    "FAMILIAR", "CORDIALIDAD", "RECADO", "INFORMACION", "MOTIVO",
    "OFERTA", "CANALES", "COPA", "DUDAS", "CIERRE",
]
RIESGOS_5_KEYS = ["INSULTO", "RECLAMO", "INCUMPLIMIENTO", "EQUIVOCADO", "YA_PAGO"]
MOTIVOS_11_KEYS = [
    "CESANTE", "ILIQUIDEZ", "SOBREENDEUDADO", "ENFERMEDAD", "DESCONOCE",
    "SINIESTRO", "FUERA_PAIS", "OLVIDO", "FALLECIDO", "CATASTROFE", "NO_QUIERE",
]
EMOCIONES_6_KEYS = ["TRISTEZA", "MIEDO", "ENOJO", "ALIVIO", "PREOCUPACION", "EMPATIA_EJEC"]

PROMPT_3A_APERTURA = """Extrae una cita literal breve (máx 6 palabras) de la transcripción para cada ítem que SÍ ocurrió, o escribe "NO" si no ocurrió.
Nota STT: el texto viene en MAYÚSCULAS con errores de dictado (ej. "¿BUENOS DÍAS?", "¿ME PUEDO COMENTAR CON...?" o "¿ME PODEMOS VER CON...?"). Evalúa la intención real:
- SALUDO: saludo inicial ("buenos días", "buen día", "buenas tardes", "buenas noches", "hola"), aunque esté entre signos "¿?".
- PRESENTACION: ejecutivo dice su nombre o cargo ("le habla...", "mi nombre es...", "habla con...", "ejecutiva de...")
- EMPEX: nombra empresa externa que llama ("Invercard", "Invercar", "Sinvercar", "Tokem"). Si dice "Invercard por encargo de Itaú", extrae "Invercard" en EMPEX e "Itaú" en ENCARGO.
- ENCARGO: nombra banco o mandante ("Itaú", "Itabú", "Hites", "Sendero", "Privilege", "Financoop", "Condell")
- GRABADO: SOLO si dice literalmente "grabada", "grabación" o "monitoreada" (sino "NO")
- TITULAR: pregunta o nombra al titular por su nombre o apellido ("¿me comunico con...?", "¿me puedo comentar/ver con...?", "¿hablo con...?", "¿es usted...?") o pide RUT
- FAMILIAR: si habla con tercero, pregunta parentesco (sino "NO")
- CORDIALIDAD: cortesía ("¿cómo está?", "mucho gusto", "gracias", "disculpe", "estimado", "feliz día/tarde", "buena tarde")

JSON:
{"SALUDO":"","PRESENTACION":"","EMPEX":"","ENCARGO":"","GRABADO":"","TITULAR":"","FAMILIAR":"","CORDIALIDAD":""}"""

PROMPT_3A_NEGOC = """Extrae una cita literal breve (máx 6 palabras) de la transcripción para cada ítem que SÍ ocurrió, o escribe "NO" si no ocurrió:
- RECADO: si habla con tercero, deja recado con teléfono/motivo (sino "NO")
- INFORMACION: menciona deuda, cuota, monto, mora o CAE
- MOTIVO: pregunta motivo de no pago o cliente da motivo
- OFERTA: ofrece solución/alternativa de pago (repactación, descuento, abono)
- CANALES: indica medios de pago (Servipag, CajaVecina, web, sucursal, etc.)
- COPA: SOLO si el cliente se compromete explícitamente a pagar hoy o en una fecha futura (ej. "pago el viernes", "mañana deposito"). Si dice que YA pagó o solo intentó pagar sin nueva fecha, escribe "NO"
- DUDAS: pregunta si tiene dudas o indica contacto para dudas
- CIERRE: despedida o deseo de buen día/tarde ("gracias por su tiempo", "feliz día", "buena tarde", "hasta luego", "chao")

JSON:
{"RECADO":"","INFORMACION":"","MOTIVO":"","OFERTA":"","CANALES":"","COPA":"","DUDAS":"","CIERRE":""}"""

PROMPT_3B_RIESGOS_MOT_EMO = """Eres Auditor estricto de Riesgos, Motivos y Emociones en cobranza Chile. Responde SOLO JSON válido:
1. riesgos ("si"|"no"):
   - insulto: SOLO groserías, garabatos, insultos o amenazas reales. Molestia normal NO es insulto.
   - reclamo: menciona reclamo formal, SERNAC, CMF, denuncia, demanda, abogado o acoso reiterado.
   - incumplimiento: revela deuda/montos a un tercero NO titular, o acoso/amenaza indebida.
   - equivocado: interlocutor dice número equivocado, no vive ahí o no conoce al titular. Si confirma ser el titular es "no".
   - ya_pago: cliente afirma que ya pagó, ya canceló o está pagada la cuota/deuda.
2. motivo_principal: elige UNO exacto:
   CESANTE (sin trabajo/pega/despedido), ILIQUIDEZ (falta dinero/no alcanza, sin mencionar desempleo), SOBREENDEUDADO (muchas deudas), ENFERMEDAD (salud/licencia), DESCONOCE (no reconoce deuda), SINIESTRO (robo/accidente), FUERA_PAIS, OLVIDO, FALLECIDO, CATASTROFE, NO_QUIERE (se niega sin causa), SIN_MOTIVO (no da motivo o ya pagó).
3. emociones ("si"|"no"):
   - tristeza: cliente expresa pena, angustia, depresión o duelo.
   - miedo: cliente expresa temor, miedo a embargo/demanda/consecuencias.
   - enojo: cliente muestra molestia, rabia, irritación o frustración evidente.
   - alivio: cliente expresa tranquilidad, alivio o agradecimiento tras solución.
   - preocupacion: cliente expresa preocupación por la deuda o cómo pagar.
   - empatia_ejec: ejecutivo muestra empatía explícita ("entiendo su situación", "lamento escuchar eso", "comprendo").
4. estado_acuerdo: COMPROMISO_FIRME | COMPROMISO_CONDICIONAL | NEGOCIACION_ABIERTA | SIN_ACUERDO

JSON:
{"riesgos":{"insulto":"si|no","reclamo":"si|no","incumplimiento":"si|no","equivocado":"si|no","ya_pago":"si|no"},"motivo_principal":"SIN_MOTIVO","emociones":{"tristeza":"si|no","miedo":"si|no","enojo":"si|no","alivio":"si|no","preocupacion":"si|no","empatia_ejec":"si|no"},"estado_acuerdo":"SIN_ACUERDO"}"""

PROMPT_CAPA4_ARBITRO = """Eres Juez Verificador de Calidad QA (Capa 4).
Recibirás una transcripción y una lista de variables con duda.
Para cada variable, evalúa EXCLUSIVAMENTE la evidencia LITERAL de la transcripción y responde si la variable OCURRIÓ o NO OCURRIÓ:
- valor_real: "SI" (si hay evidencia literal clara de que ocurrió), "NO" (si NO ocurrió o no hay evidencia literal) o "AMBIGUO".
  Regla clave para COPA: es "SI" SOLO si el cliente se compromete a pagar hoy o a futuro. Si el cliente dice que YA pagó o solo intentó pagar sin nueva fecha, valor_real="NO".
  Regla clave para SALUDO y TITULAR: las transcripciones vienen de audio STT con ruido ("¿ALÓ? ¿BUENOS DÍAS?", "¿ME PUEDO COMENTAR/VER CON [NOMBRE]?"). Si dice "BUENOS DÍAS"/"BUENAS TARDES"/"HOLA", SALUDO="SI". Si pregunta por una persona por su nombre/apellido, TITULAR="SI".
- razon: explicación breve (máx 18 palabras) citando la frase exacta de la transcripción.
- ajuste_determinista: frase o patrón que faltó agregar o excluir en diccionarios.py (o "OK" si no aplica).

Responde SOLO JSON válido:
{"dictamen":[{"variable":"NOMBRE","valor_real":"SI|NO|AMBIGUO","razon":"...","ajuste_determinista":"..."}]}"""

VAR_LABELS_C4 = {
    "SALUDO": "Saludo inicial",
    "PRESENTACION": "Ejecutivo da su nombre",
    "EMPEX": "Menciona empresa externa de cobranza (ej. Invercard/Tokem)",
    "ENCARGO": "Menciona banco/mandante (ej. Itaú/Sendero)",
    "GRABADO": "Avisa llamada grabada/monitoreada",
    "TITULAR": "Valida nombre o RUT del titular",
    "FAMILIAR": "Indaga parentesco con tercero",
    "CORDIALIDAD": "Trato cortés y cordial",
    "RECADO": "Deja recado a tercero",
    "INFORMACION": "Informa deuda/cuota/monto",
    "MOTIVO": "Indaga o registra motivo de no pago",
    "OFERTA": "Ofrece solución/alternativa de pago",
    "CANALES": "Indica canales/medios de pago",
    "COPA": "Acuerda compromiso de pago",
    "DUDAS": "Consulta o da contacto por dudas",
    "CIERRE": "Despedida formal",
    "INSULTO": "Insultos o agresividad verbal",
    "RECLAMO": "Amenaza reclamo formal / SERNAC / CMF / acoso",
    "INCUMPLIMIENTO": "Incumplimiento Ley 19.628 (revelar deuda a tercero)",
    "EQUIVOCADO": "Teléfono equivocado",
    "YA_PAGO": "Cliente afirma que ya pagó",
    "CESANTE": "Motivo: Cesante / sin trabajo",
    "ILIQUIDEZ": "Motivo: Iliquidez / falta dinero",
    "SOBREENDEUDADO": "Motivo: Sobreendeudado",
    "ENFERMEDAD": "Motivo: Enfermedad",
    "DESCONOCE": "Motivo: Desconoce deuda",
    "SINIESTRO": "Motivo: Siniestro",
    "FUERA_PAIS": "Motivo: Fuera del país",
    "OLVIDO": "Motivo: Olvido",
    "FALLECIDO": "Motivo: Fallecido",
    "CATASTROFE": "Motivo: Catástrofe",
    "NO_QUIERE": "Motivo: No quiere pagar",
    "TRISTEZA": "Emoción: Tristeza",
    "MIEDO": "Emoción: Miedo",
    "ENOJO": "Emoción: Enojo",
    "ALIVIO": "Emoción: Alivio",
    "PREOCUPACION": "Emoción: Preocupación",
    "EMPATIA_EJEC": "Emoción: Empatía del ejecutivo",
}


def _norm_txt(texto):
    return unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode("ascii").lower()


def _is_yes(val):
    return val is True or str(val).strip().lower() in ("si", "sí", "true", "1", "yes")


def _call_ollama(system_prompt, user_content, num_predict=220, num_ctx=4096, timeout=60, model_name=OLLAMA_MODEL):
    payload = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        "format": "json",
        "stream": False,
        "options": {"temperature": 0.05, "num_ctx": num_ctx, "num_predict": num_predict},
    }
    req = urllib.request.Request(
        OLLAMA_CHAT_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TOK3M-Capa34"},
    )
    for attempt in range(2):
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            res_json = json.loads(resp.read().decode("utf-8"))
            content = (res_json.get("message") or {}).get("content", "{}").strip()
            if content.startswith("```"):
                content = re.sub(r"^```(?:json)?\s*", "", content)
                content = re.sub(r"\s*```$", "", content)
            try:
                return json.loads(content)
            except Exception:
                m = re.search(r"(\{.*\})", content, re.DOTALL)
                if m:
                    try:
                        return json.loads(m.group(1))
                    except Exception:
                        pass
                if attempt == 0:
                    payload["options"]["num_predict"] = num_predict + 200
                    req = urllib.request.Request(
                        OLLAMA_CHAT_URL,
                        data=json.dumps(payload).encode("utf-8"),
                        headers={"Content-Type": "application/json", "User-Agent": "TOK3M-Capa34"},
                    )
                    continue
                pairs = re.findall(r'"([A-Za-z0-9_]+)"\s*:\s*"([^"\n\r]*)', content)
                if pairs:
                    return {k: v for k, v in pairs}
                raise


def evaluar_capa3_homologa(texto, cod_cont, model_name=OLLAMA_MODEL):
    """Ejecuta Capa 3 (3A Calidad + 3B Riesgos/Motivos/Emociones) en 2 micro-llamadas puras."""
    t0 = time.perf_counter()
    texto_limpio = (texto or "").strip()
    texto_limpio = re.sub(r"(?:[¿¡]*\b(\w{1,12})\b[?!.,]*\s*)(?:[¿¡]*\b\1\b[?!.,]*\s*){2,}", r"\1 ", texto_limpio, flags=re.IGNORECASE)
    txt_norm = _norm_txt(texto_limpio)
    req_keys = CONTACT_RULES.get(cod_cont, CONTACT_RULES["CP"])

    palabras = re.findall(r"\b\w+\b", txt_norm)
    # Solo marcar bucle STT si casi no hay vocabulario único en toda la llamada (evitar cortar llamadas reales con "aló aló..." o "000.000...")
    es_bucle_stt = (len(palabras) >= 20 and len(set(palabras)) <= 6) or (
        len(palabras) >= 40 and len(set(palabras)) <= 10
    )
    if len(texto_limpio) <= 120 or es_bucle_stt:
        items_16 = {k: (0 if k in req_keys else None) for k in ALL_16_KEYS}
        return {
            "items_16": items_16,
            "riesgos_5": {k: 0 for k in RIESGOS_5_KEYS},
            "motivos_11": {k: 0 for k in MOTIVOS_11_KEYS},
            "motivo_principal": "SIN_MOTIVO",
            "emociones_6": {k: 0 for k in EMOCIONES_6_KEYS},
            "estado_acuerdo": "SIN_ACUERDO",
            "puntaje": 0,
            "puntaje_maximo": len(req_keys),
            "evaluacion": 0.0,
            "tiempo_seg": round(time.perf_counter() - t0, 2),
            "tiempo_3a_seg": 0.0,
            "tiempo_3b_seg": 0.0,
            "fast_path": True,
        }

    # Colapsar repeticiones de ruido STT (ej. "000.000.000..." o "¿ALÓ? ¿ALÓ? ¿ALÓ?...") antes de enviar a Ollama
    texto_limpio = re.sub(r"(?:[¿¡]*\b(\w{1,12})\b[?!.,]*\s*)(?:[¿¡]*\b\1\b[?!.,]*\s*){2,}", r"\1 ", texto_limpio, flags=re.IGNORECASE)

    # Escalar contexto y timeout automáticamente para llamadas largas (ej. > 2500 chars / > 4 min)
    num_ctx = 6144 if len(texto_limpio) > 2500 else 3072
    timeout = 95 if len(texto_limpio) > 2500 else 60
    user_msg = f"Transcripción ({cod_cont}):\n\"\"\"\n{texto_limpio}\n\"\"\""

    def _tiene_cita(val):
        if val is True:
            return True
        if val is False or val is None:
            return False
        s = str(val).strip().lower()
        if not s or re.match(r"^(no|no aplica|n/?a|ningun[oa]?|false|0|null|none|\.+|-)$", s):
            return False
        return True

    t3a_0 = time.perf_counter()
    d3a_1 = _call_ollama(PROMPT_3A_APERTURA, user_msg, num_predict=320, num_ctx=num_ctx, timeout=timeout, model_name=model_name)
    d3a_2 = _call_ollama(PROMPT_3A_NEGOC, user_msg, num_predict=320, num_ctx=num_ctx, timeout=timeout, model_name=model_name)
    cumplidos_set = set()
    for d_src in (d3a_1, d3a_2):
        if isinstance(d_src, dict):
            for k in ALL_16_KEYS:
                if k in d_src and _tiene_cita(d_src.get(k)):
                    cumplidos_set.add(k)
    t_3a = round(time.perf_counter() - t3a_0, 2)

    t3b_0 = time.perf_counter()
    d3b = _call_ollama(PROMPT_3B_RIESGOS_MOT_EMO, user_msg, num_predict=240, num_ctx=num_ctx, timeout=timeout, model_name=model_name)
    t_3b = round(time.perf_counter() - t3b_0, 2)
    items_16 = {}
    for k in ALL_16_KEYS:
        if k not in req_keys:
            items_16[k] = None
        else:
            items_16[k] = 1 if k in cumplidos_set else 0

    riesgos_raw = d3b.get("riesgos") if isinstance(d3b.get("riesgos"), dict) else {}
    riesgos_5 = {
        "INSULTO": 1 if _is_yes(riesgos_raw.get("insulto")) else 0,
        "RECLAMO": 1 if _is_yes(riesgos_raw.get("reclamo")) else 0,
        "INCUMPLIMIENTO": 1 if _is_yes(riesgos_raw.get("incumplimiento")) else 0,
        "EQUIVOCADO": 1 if _is_yes(riesgos_raw.get("equivocado")) else 0,
        "YA_PAGO": 1 if _is_yes(riesgos_raw.get("ya_pago")) else 0,
    }

    mot_prin = str(d3b.get("motivo_principal", "SIN_MOTIVO")).strip().upper()
    if mot_prin not in MOTIVOS_11_KEYS:
        mot_prin = "SIN_MOTIVO"
    motivos_11 = {m: (1 if mot_prin == m else 0) for m in MOTIVOS_11_KEYS}

    emos_raw = d3b.get("emociones") if isinstance(d3b.get("emociones"), dict) else {}
    emociones_6 = {
        "TRISTEZA": 1 if _is_yes(emos_raw.get("tristeza")) else 0,
        "MIEDO": 1 if _is_yes(emos_raw.get("miedo")) else 0,
        "ENOJO": 1 if _is_yes(emos_raw.get("enojo")) else 0,
        "ALIVIO": 1 if _is_yes(emos_raw.get("alivio")) else 0,
        "PREOCUPACION": 1 if _is_yes(emos_raw.get("preocupacion")) else 0,
        "EMPATIA_EJEC": 1 if _is_yes(emos_raw.get("empatia_ejec")) else 0,
    }
    acuerdo = str(d3b.get("estado_acuerdo", "SIN_ACUERDO")).strip().upper()

    # Coherencia + Guardrails de evidencia literal
    if items_16.get("SALUDO") == 0 and re.search(r"\b(buenos\s+dias|buenas\s+tardes|buenas\s+noches|buen\s+dia)\b", txt_norm):
        items_16["SALUDO"] = 1
    if items_16.get("TITULAR") == 0 and re.search(
        r"\b(me\s+(?:puedo\s+|podemos\s+)?(?:comunic\w+|comentar|ver|hablar)\s+con|me\s+comunico\s+con|hablo\s+con|se\s+encuentra\s+(?:en\s+este\s+numero\s+)?(?:el|la|don|dona|sr|sra|un|una)?|es\s+usted\s+(?:el|la)\s+(?:sr|sra|senor|senora))\b",
        txt_norm,
    ):
        items_16["TITULAR"] = 1
    if cod_cont == "CP" and acuerdo == "COMPROMISO_FIRME":
        items_16["COPA"] = 1
    if items_16.get("GRABADO") == 1 and not re.search(r"\b(grab\w*|monitoread\w*)\b", txt_norm):
        items_16["GRABADO"] = 0
    if riesgos_5["INSULTO"] == 1 and not re.search(
        r"\b(chucha|mierda|conchesumadre|ctm|huevon|weon|wea|culiao|maricon|estafador\w*|ladron\w*|imbecil|estupido|idiota|callate|carajo|puta|maldito|sinverguenza|desgraciado|basura|incompetente|cresta)\b",
        txt_norm,
    ):
        riesgos_5["INSULTO"] = 0
    if riesgos_5["RECLAMO"] == 1 and not re.search(
        r"\b(sernac|cmf|reclamo|reclamar|denuncia|demanda|abogado|tribunal|juzgado|acoso)\b",
        txt_norm,
    ):
        riesgos_5["RECLAMO"] = 0
    if riesgos_5["EQUIVOCADO"] == 1:
        indica_equiv = bool(re.search(r"\b(equivocad[oa]|no\s+(vive|lo\s+conozco|la\s+conozco|es\s+el\s+numero)|numero\s+malo|aqui\s+no\s+es)\b", txt_norm))
        confirma_tit = bool(re.search(r"\b(si,\s*con\s*(el|ella)|con\s+el\s+mismo|con\s+ella\s+misma|yo\s+soy)\b", txt_norm))
        if (cod_cont == "CP" or confirma_tit) and not indica_equiv:
            riesgos_5["EQUIVOCADO"] = 0

    pts = sum(1 for k in req_keys if items_16.get(k) == 1)
    pts_mx = len(req_keys)
    evaluacion = round(pts * 100.0 / pts_mx, 1) if pts_mx else 0.0

    return {
        "items_16": items_16,
        "riesgos_5": riesgos_5,
        "motivos_11": motivos_11,
        "motivo_principal": mot_prin,
        "emociones_6": emociones_6,
        "estado_acuerdo": acuerdo,
        "puntaje": pts,
        "puntaje_maximo": pts_mx,
        "evaluacion": evaluacion,
        "tiempo_seg": round(time.perf_counter() - t0, 2),
        "tiempo_3a_seg": t_3a,
        "tiempo_3b_seg": t_3b,
        "fast_path": False,
    }


def arbitrar_capa4(texto, discrepancias, model_name=OLLAMA_MODEL):
    """Capa 4: Arbitraje focalizado SOLO en las variables donde Capa 1 y Capa 3 discrepan."""
    if not discrepancias:
        return []
    texto_limpio = (texto or "").strip()
    texto_limpio = re.sub(r"(?:[¿¡]*\b(\w{1,12})\b[?!.,]*\s*)(?:[¿¡]*\b\1\b[?!.,]*\s*){2,}", r"\1 ", texto_limpio, flags=re.IGNORECASE)
    num_ctx = 6144 if len(texto_limpio) > 2500 else 3072
    timeout = 95 if len(texto_limpio) > 2500 else 60
    lista_txt = "\n".join([
        f"- {d['variable']}: {VAR_LABELS_C4.get(d['variable'], d['variable'])}"
        for d in discrepancias
    ])
    user_msg = f"Variables a verificar:\n{lista_txt}\n\nTranscripción:\n\"\"\"\n{texto_limpio}\n\"\"\""
    res = _call_ollama(PROMPT_CAPA4_ARBITRO, user_msg, num_predict=350, num_ctx=num_ctx, timeout=timeout, model_name=model_name)
    dictamen = res.get("dictamen", [])
    return dictamen if isinstance(dictamen, list) else []


def ensure_ia_eval_table(conn):
    """Crea la tabla homóloga TRANSCRIPCION_IA_EVAL en SQLite (lista para sincronizar a Railway)."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS TRANSCRIPCION_IA_EVAL (
            rowid_transcripcion INTEGER PRIMARY KEY,
            ymd INTEGER,
            telefono TEXT,
            empresa TEXT,
            nombre_ejecutivo TEXT,
            codigo_contacto TEXT,
            duracion TEXT,
            escalar_llm INTEGER DEFAULT 0,
            SALUDO INTEGER, PRESENTACION INTEGER, EMPEX INTEGER, ENCARGO INTEGER,
            GRABADO INTEGER, TITULAR INTEGER, FAMILIAR INTEGER, CORDIALIDAD INTEGER,
            RECADO INTEGER, INFORMACION INTEGER, MOTIVO INTEGER, OFERTA INTEGER,
            CANALES INTEGER, COPA INTEGER, DUDAS INTEGER, CIERRE INTEGER,
            PUNTAJE INTEGER, PUNTAJE_MAXIMO INTEGER, EVALUACION REAL,
            INSULTO INTEGER, RECLAMO INTEGER, INCUMPLIMIENTO INTEGER, EQUIVOCADO INTEGER, YA_PAGO INTEGER,
            CESANTE INTEGER, ILIQUIDEZ INTEGER, SOBREENDEUDADO INTEGER, ENFERMEDAD INTEGER,
            DESCONOCE INTEGER, SINIESTRO INTEGER, FUERA_PAIS INTEGER, OLVIDO INTEGER,
            FALLECIDO INTEGER, CATASTROFE INTEGER, NO_QUIERE INTEGER, MOTIVO_PRINCIPAL TEXT,
            TRISTEZA INTEGER, MIEDO INTEGER, ENOJO INTEGER, ALIVIO INTEGER,
            PREOCUPACION INTEGER, EMPATIA_EJEC INTEGER,
            ESTADO_ACUERDO TEXT,
            EVALUACION_DET REAL, DELTA_EVALUACION REAL,
            TOTAL_DISCREPANCIAS INTEGER DEFAULT 0,
            DISCREPANCIAS_JSON TEXT,
            CAPA4_DICTAMEN_JSON TEXT,
            GANADOR_CAPA1 INTEGER DEFAULT 0,
            GANADOR_CAPA3 INTEGER DEFAULT 0,
            GANADOR_AMBIGUO INTEGER DEFAULT 0,
            MODELO_IA TEXT,
            TIEMPO_SEG REAL,
            CREATED_AT TEXT
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_ia_eval_ymd ON TRANSCRIPCION_IA_EVAL(ymd)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_ia_eval_emp ON TRANSCRIPCION_IA_EVAL(empresa)")
    conn.commit()


def _procesar_fila_capa34(row):
    """Procesa una llamada completa: Capa 3 (A+B) + Comparación Det + Capa 4 en discrepancias."""
    (
        rid, ymd, tel, ejec, emp, cod, dur, escalar, txt, eval_det_raw,
        det_sal, det_pre, det_emp, det_enc, det_gra, det_tit, det_fam, det_cor,
        det_rec, det_inf, det_mot, det_ofe, det_can, det_cop, det_dud, det_cie,
        det_ins, det_rec_r, det_inc, det_equ, det_yp,
        det_ces, det_ili, det_sob, det_enf, det_des, det_sin, det_fue, det_olv, det_fal, det_cat, det_noq,
        det_tri, det_mie, det_eno, det_ali, det_pre_e, det_emp_e
    ) = row

    out = evaluar_capa3_homologa(txt, cod)
    i16 = out["items_16"]
    r5 = out["riesgos_5"]
    m11 = out["motivos_11"]
    e6 = out["emociones_6"]

    det_16_vals = [det_sal, det_pre, det_emp, det_enc, det_gra, det_tit, det_fam, det_cor,
                   det_rec, det_inf, det_mot, det_ofe, det_can, det_cop, det_dud, det_cie]
    det_r5_vals = [det_ins, det_rec_r, det_inc, det_equ, det_yp]
    det_m11_vals = [det_ces, det_ili, det_sob, det_enf, det_des, det_sin, det_fue, det_olv, det_fal, det_cat, det_noq]
    det_e6_vals = [det_tri, det_mie, det_eno, det_ali, det_pre_e, det_emp_e]

    discs = []
    for idx, k in enumerate(ALL_16_KEYS):
        if i16[k] is None:
            continue
        dv = 1 if det_16_vals[idx] == 1 else 0
        if dv != i16[k]:
            discs.append({"variable": k, "bloque": "CALIDAD", "det": dv, "ia": i16[k]})
    for idx, k in enumerate(RIESGOS_5_KEYS):
        dv = 1 if det_r5_vals[idx] == 1 else 0
        if dv != r5[k]:
            discs.append({"variable": k, "bloque": "RIESGO", "det": dv, "ia": r5[k]})
    for idx, k in enumerate(MOTIVOS_11_KEYS):
        dv = 1 if det_m11_vals[idx] == 1 else 0
        if dv != m11[k]:
            discs.append({"variable": k, "bloque": "MOTIVO", "det": dv, "ia": m11[k]})
    for idx, k in enumerate(EMOCIONES_6_KEYS):
        dv = 1 if det_e6_vals[idx] == 1 else 0
        if dv != e6[k]:
            discs.append({"variable": k, "bloque": "EMOCION", "det": dv, "ia": e6[k]})

    t_c4 = 0.0
    c4_dictamen = []
    g1 = g3 = ga = 0
    if discs and not out["fast_path"]:
        t0_c4 = time.perf_counter()
        try:
            c4_raw = arbitrar_capa4(txt, discs[:8])
        except Exception:
            c4_raw = []
        t_c4 = round(time.perf_counter() - t0_c4, 2)

        # Capa 4 (Verificador IA): calcula ganador determinísticamente desde valor_real ("SI"|"NO"|"AMBIGUO")
        disc_map = {d["variable"]: d for d in discs}
        capa5_dictamen = []
        corregidos = set()
        for d in c4_raw:
            v = re.split(r"[:\s(]+", str(d.get("variable", "")).strip().upper())[0]
            if v not in disc_map:
                continue
            d["variable"] = v
            vr = str(d.get("valor_real", "")).strip().upper()
            if vr in ("SI", "SÍ", "1", "TRUE"):
                val_real = 1
            elif vr in ("NO", "0", "FALSE"):
                val_real = 0
            elif vr == "AMBIGUO":
                val_real = None
            else:
                # Fallback por compatibilidad si el modelo devolvió ganador directo
                w_raw = str(d.get("ganador", "")).upper()
                val_real = disc_map[v]["det"] if w_raw == "CAPA_1" else (disc_map[v]["ia"] if w_raw == "CAPA_3" else None)

            if val_real is None:
                w = "AMBIGUO"
            elif val_real == disc_map[v]["det"]:
                w = "CAPA_1"
            elif val_real == disc_map[v]["ia"]:
                w = "CAPA_3"
            else:
                w = "AMBIGUO"
            d["ganador"] = w

            if w == "CAPA_1":
                g1 += 1
                corregidos.add(v)
                dv = disc_map[v]["det"]
                blq = disc_map[v]["bloque"]
                if blq == "CALIDAD" and v in i16 and i16[v] is not None:
                    i16[v] = dv
                elif blq == "RIESGO" and v in r5:
                    r5[v] = dv
                elif blq == "MOTIVO" and v in m11:
                    m11[v] = dv
                elif blq == "EMOCION" and v in e6:
                    e6[v] = dv
            else:
                if w == "CAPA_3":
                    g3 += 1
                elif w == "AMBIGUO":
                    ga += 1
                capa5_dictamen.append(d)

        # Recalcular puntaje, evaluación y discrepancias reales (Capa 5) tras verificación de Capa 4
        req_keys = CONTACT_RULES.get(cod, CONTACT_RULES["CP"])
        out["puntaje"] = sum(1 for k in req_keys if i16.get(k) == 1)
        out["evaluacion"] = round(out["puntaje"] * 100.0 / out["puntaje_maximo"], 1) if out["puntaje_maximo"] else 0.0
        discs = [d for d in discs if d["variable"] not in corregidos]
        c4_dictamen = capa5_dictamen

    eval_det = round(float(eval_det_raw or 0) * 100.0, 1)
    delta_eval = round(eval_det - out["evaluacion"], 1)
    return (
        rid, ymd, tel, emp, ejec, cod, dur, 1 if escalar == 1 else 0,
        i16["SALUDO"], i16["PRESENTACION"], i16["EMPEX"], i16["ENCARGO"],
        i16["GRABADO"], i16["TITULAR"], i16["FAMILIAR"], i16["CORDIALIDAD"],
        i16["RECADO"], i16["INFORMACION"], i16["MOTIVO"], i16["OFERTA"],
        i16["CANALES"], i16["COPA"], i16["DUDAS"], i16["CIERRE"],
        out["puntaje"], out["puntaje_maximo"], out["evaluacion"],
        r5["INSULTO"], r5["RECLAMO"], r5["INCUMPLIMIENTO"], r5["EQUIVOCADO"], r5["YA_PAGO"],
        m11["CESANTE"], m11["ILIQUIDEZ"], m11["SOBREENDEUDADO"], m11["ENFERMEDAD"],
        m11["DESCONOCE"], m11["SINIESTRO"], m11["FUERA_PAIS"], m11["OLVIDO"],
        m11["FALLECIDO"], m11["CATASTROFE"], m11["NO_QUIERE"], out["motivo_principal"],
        e6["TRISTEZA"], e6["MIEDO"], e6["ENOJO"], e6["ALIVIO"], e6["PREOCUPACION"], e6["EMPATIA_EJEC"],
        out["estado_acuerdo"],
        eval_det, delta_eval, len(discs),
        json.dumps(discs, ensure_ascii=False),
        json.dumps(c4_dictamen, ensure_ascii=False),
        g1, g3, ga,
        OLLAMA_MODEL, round(out["tiempo_seg"] + t_c4, 2),
        time.strftime("%Y-%m-%d %H:%M:%S")
    )


def etapa_auditoria_ia_v2(db_path, inicio_ymd, fin_ymd, solo_escaladas=True, limit=None, max_workers=2):
    """Ejecuta Capa 3 + Capa 4 incrementalmente y guarda en TRANSCRIPCION_IA_EVAL."""
    import sqlite3
    from concurrent.futures import ThreadPoolExecutor

    conn = sqlite3.connect(db_path, timeout=60.0)
    conn.execute("PRAGMA journal_mode = WAL;")
    ensure_ia_eval_table(conn)

    filtro_esc = "AND COALESCE(tp.ESCALAR_LLM, 0) = 1" if solo_escaladas else ""
    lim_sql = f"LIMIT {int(limit)}" if limit else ""
    sql = f"""
        SELECT t.rowid, t.FECHA_GESTION, t.TELEFONO, tp.[NOMBRE EJECUTIVO], tp.EMPRESA,
               t.CODIGO_CONTACTO, tp.DURACION, COALESCE(tp.ESCALAR_LLM, 0), t.TRANSCRIPCION, tp.EVALUACION,
               tp.SALUDO, tp.PRESENTACION, tp.EMPEX, tp.ENCARGO, tp.GRABADO, tp.TITULAR, tp.FAMILIAR, tp.CORDIALIDAD,
               tp.RECADO, tp.INFORMACION, tp.MOTIVO, tp.OFERTA, tp.CANALES, tp.COPA, tp.DUDAS, tp.CIERRE,
               tp.INSULTO, tp.RECLAMO, tp.INCUMPLIMIENTO, tp.EQUIVOCADO, tp.YA_PAGO,
               tp.CESANTE, tp.ILIQUIDEZ, tp.SOBREENDEUDADO, tp.ENFERMEDAD, tp.DESCONOCE,
               tp.SINIESTRO, tp.FUERA_PAIS, tp.OLVIDO, tp.FALLECIDO, tp.CATASTROFE, tp.NO_QUIERE,
               tp.TRISTEZA, tp.MIEDO, tp.ENOJO, tp.ALIVIO, tp.PREOCUPACION, tp.EMPATIA_EJEC
        FROM TRANSCRIPCION t
        INNER JOIN TRANSCRIPCION_PROCESADA tp
            ON tp.YMD = t.FECHA_GESTION AND tp.TELEFONO = t.TELEFONO AND tp.[CODIGO CONTACTO] = t.CODIGO_CONTACTO
        LEFT JOIN TRANSCRIPCION_IA_EVAL ev ON ev.rowid_transcripcion = t.rowid
        WHERE ev.rowid_transcripcion IS NULL
          AND t.FECHA_GESTION BETWEEN ? AND ?
          AND t.TRANSCRIPCION IS NOT NULL AND LENGTH(TRIM(t.TRANSCRIPCION)) >= 120
          {filtro_esc}
        ORDER BY COALESCE(tp.ESCALAR_LLM, 0) DESC, t.rowid ASC
        {lim_sql}
    """
    rows = conn.execute(sql, (inicio_ymd, fin_ymd)).fetchall()
    total = len(rows)
    print(f"TRANSCRIPCION_IA_EVAL: {total} llamadas pendientes ({inicio_ymd}-{fin_ymd}).")
    if total == 0:
        conn.close()
        return {"procesadas": 0}

    insert_sql = """
        INSERT OR REPLACE INTO TRANSCRIPCION_IA_EVAL VALUES (
            ?,?,?,?,?,?,?,?,
            ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,
            ?,?,?,
            ?,?,?,?,?,
            ?,?,?,?,?,?,?,?,?,?,?,?,
            ?,?,?,?,?,?,
            ?,
            ?,?,?,?,?,?,?,?,?,?,?
        )
    """
    batch = []
    procesadas = 0
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        for res_tuple in pool.map(_procesar_fila_capa34, rows):
            batch.append(res_tuple)
            procesadas += 1
            if len(batch) >= 10:
                conn.executemany(insert_sql, batch)
                conn.commit()
                batch.clear()
                print(f"Guardadas {procesadas}/{total} en TRANSCRIPCION_IA_EVAL...")
    if batch:
        conn.executemany(insert_sql, batch)
        conn.commit()
    conn.close()
    print(f"Finalizado TRANSCRIPCION_IA_EVAL: {procesadas}/{total} llamadas.")
    return {"procesadas": procesadas}


