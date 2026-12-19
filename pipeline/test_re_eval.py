import re, sqlite3

PALABRAS_RESPUESTA_HUMANA = [
    r"\bal[oó]\b", r"\bs[ií]\b", r"\bd[ií]game\b", r"\bqui[eé]n\b", r"\bcon [eé]l\b",
    r"\bcon ella\b", r"\bbuen[oa]s?\b", r"\bhola\b", r"\bqu[eé] pas[oó]\b", r"\bqu[eé] necesita\b"
]

FRASES_BUZON = [
    r"deje su mensaje", r"casilla de voz", r"buz[oó]n", r"despu[eé]s del tono",
    r"la persona que llama", r"no est[aá] disponible", r"apagado o fuera", r"correo de voz"
]

FRASES_RECHAZO_PAGO = [
    r"no voy a pagar", r"no tengo plata", r"no tengo dinero", r"no puedo pagar",
    r"no voy a cancelar", r"mu[eé]strame", r"tr[aá]eme los papeles", r"no reconozco",
    r"qu[eé] est[aá]is cobr[aá]ndome", r"estoy cesante", r"no tengo pega", r"no s[eé] de qu[eé]",
    r"no tengo\b"
]

FRASES_ACEPTACION_FECHA = [
    r"s[ií],? puedo", r"s[ií],? pago", r"voy a pagar", r"de acuerdo", r"el viernes",
    r"el lunes", r"el martes", r"el mi[eé]rcoles", r"el jueves", r"el s[aá]bado",
    r"este fin de semana", r"a fin de mes", r"el quince", r"el d[ií]a", r"\bmañana\b",
    r"s[ií],? el d[ií]a", r"s[ií],? ma[nñ]ana"
]

FRASES_EQUIVOCADO = [
    r"no vive ac[aá]", r"n[uú]mero equivocado", r"no es ac[aá]", r"no lo conozco",
    r"no la conozco", r"no es mi n[uú]mero", r"falleci[oó]", r"equivocad[ao]"
]

def extraer_respuesta_cliente(transcript, nombre_cliente):
    if not transcript:
        return ""
    if not nombre_cliente:
        return re.sub(r"^(hola,?\s+(buenas?\s+(tardes|d[ií]as)|buen\s+d[ií]a)[^?.]*(\?|\.|\,)?)", "", transcript, flags=re.I).strip()
    primer_nombre = nombre_cliente.strip().split()[0]
    patron = rf"^.*?(hablo\s+con|me\s+comunico\s+con)[^?.]*({re.escape(primer_nombre)})?[^?.]*(\.|\?|\,)?"
    texto_cliente = re.sub(patron, "", transcript, flags=re.IGNORECASE).strip()
    return texto_cliente

def auditar_llamada_v2(det_bot, nombre, transcript, dur_real):
    det_bot = str(det_bot or "").strip().upper()
    nombre = str(nombre or "").strip().upper()
    transcript = str(transcript or "").strip()
    
    es_discrepancia = 0
    tipo_discrepancia = "NINGUNA"
    detalle_auditado = det_bot
    observacion = "Tipificación coherente con el audio."
    evidencia = ""
    
    t_lower = transcript.lower()
    resp_cliente = extraer_respuesta_cliente(transcript, nombre).lower()
    
    hubo_voz_cliente = bool(resp_cliente and (any(re.search(pat, resp_cliente) for pat in PALABRAS_RESPUESTA_HUMANA) or len(resp_cliente.split()) >= 1))
    hay_buzon = any(re.search(pat, t_lower) for pat in FRASES_BUZON)
    hay_rechazo = any(re.search(pat, t_lower) for pat in FRASES_RECHAZO_PAGO)
    hay_aceptacion = any(re.search(pat, t_lower) for pat in FRASES_ACEPTACION_FECHA)
    hay_equivocado = any(re.search(pat, t_lower) for pat in FRASES_EQUIVOCADO)

    # 1. CORTES (CORTA ANTES, AL OIR NOMBRE, INSISTENCIA, PRESENTACION, CANAL, COMPROMISO)
    if "CORTA" in det_bot:
        if "COMPROMISO" in det_bot or "COPA" in det_bot:
            # ESCUCHA COMPROMISO DE PAGO Y CORTA
            # Solo sería falla si el cliente hubiera dicho "sí, pago el viernes" y el bot cortó marcando corte
            if hay_aceptacion and not hay_rechazo:
                es_discrepancia = 1
                tipo_discrepancia = "FALSO_NEGATIVO_COMPROMISO"
                detalle_auditado = "FALSO NEGATIVO - CLIENTE SI DIO FECHA"
                observacion = "El cliente acordó pagar pero el bot clasificó que cortó la llamada."
                evidencia = resp_cliente[:60]
            else:
                detalle_auditado = "CORTE EN COMPROMISO CONFIRMADO"
                observacion = "Cliente escuchó la propuesta de pago y cortó sin confirmar fecha."
        else:
            detalle_auditado = f"CORTE CONFIRMADO ({det_bot})"
            observacion = "Llamada cortada en la fase señalada."

    # 2. SILENCIOS (Humano o Máquina)
    elif "SILENCIO" in det_bot:
        if hubo_voz_cliente and dur_real >= 4.0:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_SILENCIO"
            detalle_auditado = "FALSO SILENCIO - CLIENTE SI RESPONDIO"
            observacion = f"El bot clasificó Silencio pero el cliente respondió tras el saludo: '{resp_cliente[:40]}...'. Contacto perdido."
            evidencia = resp_cliente[:60]
        else:
            detalle_auditado = "SILENCIO REAL CONFIRMADO"
            observacion = "Llamada efectivamente sin respuesta del cliente tras el saludo."

    # 3. BUZON DE VOZ
    elif "BUZON" in det_bot:
        if hay_buzon:
            detalle_auditado = "BUZON REAL CONFIRMADO"
            observacion = "Casilla de voz o IVR detectado correctamente."
        elif hubo_voz_cliente:
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_BUZON"
            detalle_auditado = "FALSO BUZON - HUMANO CONTESTO"
            observacion = "El bot clasificó Buzón de Voz pero contestó una persona real."
            evidencia = resp_cliente[:60]

    # 4. COMPROMISO DE PAGO CONFIRMADO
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
        elif hay_aceptacion or (re.search(r"pr[oó]ximos\s+(tres|3)\s+d[ií]as", t_lower) and re.search(r"\b(s[ií]|ya|bueno|de acuerdo|lo voy a ver|voy a ir)\b", resp_cliente)):
            detalle_auditado = "COMPROMISO REAL VALIDADO"
            observacion = "El cliente acordó una fecha válida de pago o aceptó la propuesta de los próximos 3 días."
        else:
            es_discrepancia = 1
            tipo_discrepancia = "COMPROMISO_DUDOSO"
            detalle_auditado = "COMPROMISO SIN CONFIRMACION EXPLICITA"
            observacion = "No se detectó confirmación explícita de compromiso en la transcripción."

    # 5. TELEFONO EQUIVOCADO
    elif "EQUIVOCADO" in det_bot:
        dijo_no = bool(re.search(r"\bno\b", t_lower)) or hay_equivocado
        if dijo_no or not transcript:
            detalle_auditado = "EQUIVOCADO CONFIRMADO"
            observacion = "El interlocutor indicó que no es el titular."
            evidencia = "Interlocutor niega identidad"
        elif hubo_voz_cliente and re.search(r"\b(s[ií]|con [eé]l|con ella|d[ií]game)\b", resp_cliente):
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_EQUIVOCADO"
            detalle_auditado = "FALSO EQUIVOCADO - CLIENTE DIJO SER TITULAR"
            observacion = "El cliente confirmó ser el titular pero el bot tipificó teléfono equivocado."
            evidencia = resp_cliente[:60]
        else:
            detalle_auditado = "EQUIVOCADO CONFIRMADO"
            observacion = "Tipificación consistente con el audio."

    # 6. CLIENTE NO ENTREGA FECHA DE PAGO
    elif "NO ENTREGA FECHA" in det_bot:
        if hay_aceptacion or re.search(r"\bhoy\s+d[ií]a\b", resp_cliente):
            es_discrepancia = 1
            tipo_discrepancia = "FALSO_NEGATIVO_COMPROMISO"
            detalle_auditado = "FALSO NEGATIVO - CLIENTE SI DIO FECHA"
            observacion = "El cliente ofreció pagar o dio fecha ('hoy día'/compromiso) pero el bot lo clasificó erróneamente como no entrega fecha."
            evidencia = resp_cliente[:60]
        else:
            detalle_auditado = "NO ENTREGA FECHA CONFIRMADO"
            observacion = "Conversación existió pero no se fijó fecha de pago."

    return {
        "detalle_auditado": detalle_auditado,
        "es_discrepancia": es_discrepancia,
        "tipo_discrepancia": tipo_discrepancia,
        "observacion": observacion,
        "evidencia": evidencia
    }

bot_db = 'C:/Users/akros/Documents/Tok3m/database/BOT_QA.db'
conn = sqlite3.connect(bot_db)
cur = conn.cursor()
cur.execute('SELECT id, detalle_bot, nombre_cliente, transcripcion, duracion_audio FROM BOT_AUDITORIA')
rows = cur.fetchall()

disc_ant = 0
disc_nueva = 0
por_tipo = {}
por_detalle = {}

for r in rows:
    res = auditar_llamada_v2(r[1], r[2], r[3], r[4])
    if res["es_discrepancia"]:
        disc_nueva += 1
        t = res["tipo_discrepancia"]
        por_tipo[t] = por_tipo.get(t, 0) + 1
        det = r[1]
        por_detalle[det] = por_detalle.get(det, 0) + 1

print(f"Total registros evaluados: {len(rows):,}")
print(f"Discrepancias con lógica corregida: {disc_nueva:,} (Tasa real de fallo: {(disc_nueva/len(rows))*100:.2f}%)")
print("\n--- Desglose por Tipo de Discrepancia Real ---")
for k, v in por_tipo.items():
    print(f"  {k}: {v}")

print("\n--- Desglose por Detalle de Gestión Donde Realmente Falla ---")
for k, v in por_detalle.items():
    print(f"  {k}: {v} fallos")

conn.close()

