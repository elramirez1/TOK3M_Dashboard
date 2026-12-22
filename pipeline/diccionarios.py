# -*- coding: utf-8 -*-
"""
Diccionarios Léxicos Calibrados v2.0 — TOK3M Speech Analytics (Cobranza Chile)
Optimizados para:
  - Anclas léxicas unívocas (alta señal, bajo ruido)
  - Variantes fonéticas reales de Faster-Whisper en español chileno
  - Cobertura de carteras Castigo (Los Andes, Fashion's Park) y Vigente/CAE (Itaú, Banco Estado, Sendero, Privilege)
  - Reglas de proximidad y exclusión (COPA, OFERTA, GRABADO, INFORMACION)
"""

# ---------------------------------------------------------------------
# POLARIZACION (Léxico conductual y de trato en cobranza)
# ---------------------------------------------------------------------
palabras_positivas = [
    "excelente", "amable", "tranquilo", "tranquila", "positivo", "contento", "agradable",
    "genial", "comprension", "entendido", "tranquilidad", "util", "amigable", "atento",
    "alivio", "gentil", "respetuoso", "apoyo", "gracias", "muchas gracias", "perfecto",
    "excelente dia", "mucho gusto", "un gusto", "muy amable", "de acuerdo", "claro que si",
    "solucion", "facilidad", "beneficio", "ayuda", "agradecido", "agradecida"
]

palabras_negativas = [
    "malo", "terrible", "problema", "problemas", "dificil", "confusion", "irritante",
    "incumplido", "frustracion", "estresante", "desesperado", "desesperada", "incomodo",
    "insatisfecho", "deficiente", "dificultad", "crisis", "hostil", "perdida", "error",
    "preocupacion", "cansado", "cansada", "inseguro", "desagradable", "agobio", "falla",
    "conflicto", "angustia", "agresion", "irresponsable", "culpa", "rechazo", "inaceptable",
    "molesto", "molesta", "insoportable", "enfermo", "enferma", "intolerable", "amenaza",
    "agobiante", "tristeza", "reclamo", "agotado", "tenso", "incumplimiento", "frustrante",
    "acoso", "hostigamiento", "aburrido", "aburrida", "harto", "harta", "pesimo", "horrible"
]

# ---------------------------------------------------------------------
# ANALISIS DE RIESGO Y COMPLIANCE
# ---------------------------------------------------------------------

r_groserias = [
    "hueon", "hueona", "hueones", "huea", "hueas", "hueando", "hueado", "mamahueo",
    "weon", "weona", "weones", "wea", "weas", "wear", "weando",
    "concha tu madre", "concha de tu madre", "concha su madre", "concha de su madre", "la concha", "concha la lora",
    "conchetumadre", "conchesumadre", "ctm", "chucha", "chuchado", "culiao", "culiado", "culiados",
    "puta", "putas", "mierda", "carajo", "estupido", "estupida", "idiota", "imbecil",
    "tonta", "tonto", "callate", "andate a la", "andate a la mierda", "andate a la cresta",
    "ladrones", "estafadores", "sinverguenza", "miserable"
]

r_reclamos = [
    "sernac", "superintendencia", "cmf",
    "reclamo", "reclamos", "reclamar", "reclamando", "reclame", "reclamacion", "voy a reclamar",
    "denuncia", "denunciar", "demanda", "demandar", "abogado", "juicio", "constancia",
    "acoso", "acosando", "hostigamiento", "hostigando",
    "me llaman todos los dias", "llaman todos los dias", "dejen de llamar", "no me llamen mas",
    "no quiero que me llamen", "hasta cuando llaman", "aburrido de que llamen", "aburrida de que llamen",
    "aburro", "aburrido", "aburrida", "aburre", "me tiene aburrido", "me tienen aburrido"
]

r_equivocados = [
    "equivocado", "equivocada", "equivocacion", "equivocados", "numero equivocado",
    "se equivoco de numero", "no es el numero", "no es el titular",
    "no conozco a esa persona", "no conozco a nadie con ese nombre",
    "no vive aca", "no vive aqui", "este numero es nuevo", "compre este chip",
    "marcaste mal", "se equivoco", "se equivocaron", "telefono equivocado", "no corresponde"
]

r_yapago = [
    "ya pague", "ya cancele", "pague ayer", "pague hoy", "esta pagado", "esta pagada",
    "quedo pagado", "quedo pagada", "listo el pago", "ya transferi", "hice la transferencia",
    "ya deposite", "comprobante de pago", "descuento por planilla", "me descontaron por planilla"
]

r_yapago_negacion = [
    "no esta pagado", "no esta pagada", "no ha sido pagado", "no ha sido pagada",
    "no he pagado", "aun no pago", "todavia no pago", "no pude pagar",
    "no cancele", "no transferi", "no hice la transferencia", "no tengo comprobante"
]

# ---------------------------------------------------------------------
# ANALISIS DE CALIDAD (16 DIMENSIONES EN 4 FASES)
# ---------------------------------------------------------------------

# Fase 1a: Saludo (se evalúa SOLO en ventana inicial 0-35% del texto)
k_saludo = [
    "buenos dias", "buen dia", "buenas tardes", "buena tarde", "buenas noches",
    "hola", "buenas", "buenos", "buenafia", "muy buenos dias", "muy buenas tardes"
]

# Fase 2a: Validación de Titular (se evalúa en ventana de apertura 0-45%)
k_titular = [
    "hablo con", "con la senora", "con el senor", "con la senorita", "con don", "con dona",
    "me comunico con", "me puedo comunicar", "usted es", "usted seria", "es usted", "hablar con",
    "me puede comunicar con", "en este numero encuentro", "se encuentra en este numero",
    "se encuentra el senor", "se encuentra la senora", "se encuentra don", "se encuentra dona",
    "se encuentra disponible", "se encontrara", "me comunica con", "me comunicaria",
    "con el", "con ella", "el mismo", "la misma", "me escucho con",
    "ubico a", "ubico al", "ubico el", "ubico la", "ubicar a", "necesito ubicar", "queria ubicar",
    "numero de la senora", "numero del senor"
]

# Fase 2b: Manejo de Tercero / Familiar
k_familiar = [
    "familiar", "familia", "hijo", "hija", "hermano", "hermana", "papa", "mama",
    "padre", "madre", "primo", "prima", "tia", "tio", "abuelo", "abuela",
    "esposa", "esposo", "marido", "senora de", "pareja", "pololo", "polola",
    "cunado", "cunada", "suegro", "suegra", "sobrino", "sobrina", "vecino", "vecina"
]

# Fase 1b: Presentación del Ejecutivo (se evalúa en ventana de apertura 0-45%)
k_presentacion = [
    "mi nombre", "le habla", "le saluda", "habla con", "usted habla con", "esta hablando con",
    "le hablo", "ejecutiva de", "ejecutivo de", "llamando de", "llamamos de", "llamamos desde",
    "me comunico de", "comunico desde", "de parte de", "por parte de",
    "y nombre es", "le hable", "le hablas", "le hablan", "soy ejecutiva", "soy ejecutivo"
]

# Fase 2c: Cordialidad / Trato Respetuoso
k_cordialidad = [
    "como esta", "que tal", "como le va", "como se encuentra", "espero que este bien",
    "espero se encuentre bien", "se encuentre", "como estan", "como te va", "como estamos",
    "mucho gusto", "un gusto", "gusto saludarle", "gusto en saludar",
    "por favor", "muchas gracias", "muy amable", "disculpe la molestia", "disculpe"
]

# Fase 2d: Dejar Recado Formal (CI)
k_recado = [
    "recado", "dejar un recado", "dejar recado", "le pueda indicar", "podria indicarle",
    "le puede decir", "le pueda comentar", "dejar un numero", "que se comunique",
    "devolver el llamado", "devuelva el llamado", "dar un mensaje", "dejar un mensaje"
]

# Fase 1c: Empresa / Mandante (calibrado a variantes fonéticas reales de Whisper por cartera)
k_empresa = [
    "banco",
    "caja los andes", "los andes", "caja andes", "cajalosandes", "cajalosano", "cajalujandes",
    "cajalos", "cajalofanes", "cajalus andres", "cajaro", "la caja",
    "banco estado", "bco estado", "bancoestado",
    "banco itau", "itau", "itabu", "intau", "itaud", "itaudo", "intaud", "tabu", "cae", "condell",
    "privilege", "primiles", "priviles", "privilegio", "tribunes", "tribulus", "tribiles", "privilage",
    "corona",
    "sendero", "parque del sendero", "parque sendero", "parque san nero", "san nero",
    "parque senero", "senero", "paquez en nero", "spaces en nero", "en nero", "espacio de se",
    "financoop", "capual", "previley",
    "fashion", "fashions", "fashion park", "fashions park", "fashon", "fachon", "pashion", "fasion"
]

# Fase 1d: Encargo / Agencia Externa InverCard (sin "indica", "car", "card", "invertir", "por empresa")
k_encargo = [
    "invercard", "invercar", "invercat", "inverca", "invercad", "invercal", "invercan", "invercap",
    "invercas", "invercam", "invercac", "invercon", "invergar", "inverga", "invertra", "invercaras",
    "inbercar", "inbercard", "inbrecar", "imbracar", "ibercar", "intercar", "indercar", "indercard",
    "indercart", "indercat", "unvercar", "simbercar", "simbercara", "invecar", "ipercar", "hipercar",
    "inmercar", "invescar", "timbercar", "forinberca", "corimberca", "envercar", "sinvercar",
    "vercar", "polimercar", "porinvercar", "invertcar", "inversar", "invercamp", "inbergantes",
    "por encargo", "por mandato", "en representacion"
]

# Fase 1e: Aviso Ley Grabación (ESTRICTO: sin "esta llamada" ni "este llamado")
k_grabado = [
    "siendo grabada", "esta grabada", "es grabada", "sera grabada", "llamada grabada",
    "llamado grabado", "grabada", "grabando", "grabacion", "monitoreada",
    "fines de calidad", "por su seguridad", "respaldo de calidad", "esta siendo grabada"
]

# Fase 3a: Información de Deuda / Monto
k_informacion = [
    "pesos", "mil pesos", "una deuda de", "deuda de", "deuda total", "la deuda es",
    "cuota de", "cuotas de", "cuota pendiente", "cuotas pendientes", "cuota vencida", "cuotas vencidas",
    "cuota del", "cuotas del", "credito cae", "credito de", "credito que mantiene", "al credito",
    "un total de", "monto de", "monto a cancelar", "monto a pagar", "valor de", "por un valor de",
    "mora vigente", "en mora", "morosidad", "un saldo de", "saldo pendiente", "cota de",
    "total que mantiene", "mantencion", "cuota mantencion", "dividendo", "fecha vencida",
    "cuota atrasada", "cuotas atrasadas", "capital"
]

# Contexto monetario para validar números > 10.000 (evita confundir teléfonos/RUTs con montos)
k_info_contexto_num = [
    "peso", "pesos", "mil", "millon", "millones", "cuota", "cuotas", "monto", "deuda",
    "saldo", "valor", "total", "pagar", "cancelar", "abono", "abonar", "capital", "mora",
    "mantencion", "dividendo", "credito", "descuento", "$"
]

# Fase 3b: Indagación / Detección de Motivo de No Pago
k_motivo = [
    # Preguntas reales de indagación del ejecutivo
    "cual es el motivo", "motivo de su atraso", "motivo del atraso", "algun motivo",
    "motivo no", "por que no ha podido", "por que no pudo", "por que se atraso",
    "tuvo algun inconveniente", "algun inconveniente", "algun problema para pagar",
    "dificultad para pagar", "que paso con", "razon por la cual",
    # Motivos verbalizados frecuentes
    "cesante", "sin trabajo", "sin pega", "me quede sin", "desempleado", "finiquito",
    "no tengo plata", "sin dinero", "no me han pagado", "no me alcanza",
    "extranjero", "fuera del pais", "licencia medica", "licencia", "enfermo", "enferma",
    "hospital", "me atrase", "se me olvido", "se me paso", "no puedo pagar", "no quiero pagar"
]

# Fase 3c: Oferta / Alternativas de Pago (Castigo + Vigente/CAE, sin "cuotas" ni "al dia" sueltos)
k_oferta = [
    # Castigo / Renegociación
    "descuento", "oferta", "reordenamiento", "renegociar", "renegociacion", "reordenar",
    "una alternativa", "alternativas", "alternativa", "reprogramacion", "reprogramar",
    "convenio", "repactacion", "repactar", "condonacion", "condonar", "plan de pago",
    "facilidad", "facilidades", "quita", "prorroga",
    # Vigente / CAE / Mantención
    "beneficio", "rebaja", "subsidio", "suspension", "suspender", "postergacion", "postergar",
    "abono", "abonar", "pago parcial", "poner al dia", "ponerse al dia",
    "cuota mas atrasada", "cuota mas antigua"
]

k_oferta_negacion = [
    "no hay descuento", "no tengo descuento", "no tenemos descuento",
    "no hay oferta", "no tenemos oferta", "sin descuento", "no aplica descuento"
]

# Fase 3d: Canales de Pago (ESTRICTO: sin "banco", "caja" ni "direccion" sueltos que daban falsos positivos)
k_canales = [
    ".cl", ".com",
    "servipag", "servipap", "cerdipac", "servipac", "sencillito",
    "zonaestudiante", "zona estudiante", "zona estudiantil", "sonestudiante", "zonaestudiantes",
    "webpay", "unired", "caja vecina", "cajavecina", "kiphu", "khipu", "toku",
    "transferencia", "transferir", "deposito", "depositar", "pago en linea", "pagar en linea",
    "portal", "pagina web", "sitio web", "boton de pago", "link de pago", "enlace de pago",
    "aplicacion", "sucursal", "sucursales", "caja de compensacion", "en tienda", "en la tienda",
    "correo electronico", "whatsapp", "llamar al", "comunicar con nosotros",
    "cuenta corriente", "numero de cuenta", "pago automatico", "pac", "pat"
]

# Fase 4a: Compromiso de Pago (COPA) — Reglas fuertes + Proximidad + Exclusión de pasado/vencimiento
k_copa_directo = [
    "voy a pagar", "voy a cancelar", "voy a abonar", "voy a transferir", "voy a depositar",
    "lo voy a pagar", "la voy a pagar", "lo pago", "la pago", "los pago", "las pago",
    "dejo pagado", "dejo pagada", "dejo zanjada", "dejo zanjado", "pagare", "cancelare",
    "compromiso de pago", "dejo registrado", "dejamos registrado", "lo dejo registrado",
    "dejo agendado", "dejamos agendado", "lo dejo agendado", "dejo asignado", "debo asignado",
    "agendamiento", "agendarle", "agendarla", "agendole",
    "voy manana", "a mas tardar manana", "hoy voy", "voy hoy", "pago hoy", "pago manana",
    "tomare la oferta", "tomo la oferta", "acepto la oferta", "acepto el convenio"
]

k_copa_intencion = [
    "pagar", "pago", "pagando", "cancelar", "cancelo", "abonar", "abono",
    "transferir", "transfiero", "depositar", "deposito", "agendar", "agendo", "agendado",
    "compromiso", "regularizar", "zanjar", "cuota", "fecha de pago", "fecha estimada",
    "dejo", "dejar", "ire", "voy a ir", "acercar"
]

k_copa_temporal = [
    "hoy", "hoy dia", "el dia de hoy", "durante el dia",
    "manana", "el dia de manana", "pasado manana",
    "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo",
    "esta semana", "proxima semana", "la otra semana", "fin de mes", "a fin de mes",
    "quincena", "de aqui al", "a mas tardar", "esta tarde", "en la tarde", "al mediodia"
]

# Expresiones que indican pasado o fecha de vencimiento (NO compromiso futuro)
k_copa_exclusion = [
    "no voy a pagar", "no puedo pagar", "no tengo fecha", "no tengo plata",
    "no se cuando", "no le puedo dar fecha", "no puedo comprometer",
    "vence el", "vencio el", "vencida", "fecha vencida", "desde el",
    "lunes pasado", "martes pasado", "miercoles pasado", "jueves pasado",
    "viernes pasado", "sabado pasado", "domingo pasado",
    "pague el", "cancele el", "fui al banco el", "ya pague", "esta pagada", "esta pagado"
]

# Mantenemos k_copa por compatibilidad con scripts externos
k_copa = k_copa_directo + k_copa_temporal

# Fase 4b: Dudas / Consultas
k_dudas = [
    "duda", "dudas", "consulta", "consultas", "alguna consulta", "alguna pregunta",
    "le queda claro", "queda claro", "tiene claro", "se entiende", "algo mas",
    "puedo ayudar", "alguna otra"
]

# Fase 4c: Cierre Formal (se evalúa SOLO en la ventana final 65-100% del texto)
k_cierre = [
    "hasta luego", "que este bien", "que este muy bien", "que tenga", "excelente dia",
    "buen dia", "buenos dias", "buena tarde", "buenas tardes", "feliz dia", "feliz tarde",
    "vaya bien", "le vaya bien", "chao", "adios", "nos vemos", "se cuida", "cuidate",
    "muchas gracias", "gracias por su tiempo", "que descanses", "buenas noches", "saludos"
]

# ---------------------------------------------------------------------
# ANALISIS DE EMOCIONES (Señales verbales + conductuales en cobranza)
# ---------------------------------------------------------------------

e_triste = [
    "decepcionado", "decepcionada", "triste", "abandonado", "abandonada", "derrotado", "derrotada",
    "sin esperanzas", "desanimado", "desanimada", "desesperado", "desesperada", "desmotivado",
    "desmotivada", "abatido", "abatida", "nostalgia", "deprimido", "deprimida", "depresion",
    "agotado", "agotada", "dolor", "llorando", "fallecio", "murio", "muerte", "luto",
    "me da pena", "mucha pena", "da pena", "mal momento", "pasando mal"
]
e_triste_exclusion = []

e_miedo = [
    "asustado", "asustada", "temeroso", "temerosa", "angustiado", "angustiada", "estresado", "estresada",
    "ansioso", "ansiosa", "aterrorizado", "aterrorizada", "panico", "miedo", "temor", "embargo", "embargar",
    "dicom", "boletin comercial", "demanda", "juicio", "amenaza", "siniestro", "accidente"
]
e_miedo_exclusion = ["sin embargo"]

e_enojo = [
    "enojado", "enojada", "furioso", "furiosa", "molesto", "molesta", "irritado", "irritada",
    "exasperado", "exasperada", "indignado", "indignada", "rabia", "furia", "cansado de", "cansada de",
    "estoy harto", "estoy harta", "me tienen harto", "me tienen harta", "harto de", "harta de",
    "aburrido de", "aburrida de", "acoso", "hostigamiento", "molestia", "falta de respeto",
    "impotencia", "frustrado", "frustrada", "chato", "chata", "cabreado", "cabreada",
    "me tiene chato", "me tienen chato", "dejen de llamar", "no me llamen mas",
    "me llaman todos los dias", "gritar", "hueon", "weon"
]
e_enojo_exclusion = [
    "disculpe la molesta", "disculpe la molestia", "perdone la molesta", "perdone la molestia",
    "mucha molesta", "mucha molestia", "no se moleste", "no le molesta", "sin falta de respeto"
]

e_alivio = [
    "aliviado", "aliviada", "aliviar", "que alivio", "que tranquilidad", "tranquilo", "tranquila",
    "me quedo tranquilo", "me quedo tranquila", "mas tranquilo", "mas tranquila",
    "relajado", "relajada", "calmado", "calmada", "super bien", "me sirve",
    "excelente atencion", "muy buena atencion", "agradecido", "agradecida"
]
e_alivio_exclusion = [
    "quedese tranquilo", "quedese tranquila", "este tranquilo", "este tranquila",
    "tranquilo no mas", "tranquila no mas"
]

e_preocupacion = [
    "preocupado", "preocupada", "preocupa", "confundido", "confundida",
    "inseguro", "insegura", "nervioso", "nerviosa", "complicado", "complicada",
    "apretado", "apretada", "no me alcanza", "no tengo plata", "dificil situacion",
    "angustia", "incertidumbre"
]
e_preocupacion_exclusion = [
    "no se preocupe", "no te preocupes", "no se preocupa", "no me preocupa",
    "ni se preocupe", "sin preocuparse"
]

# Clima conductual y pragmático en cobranza (v2.5)
e_colaboracion = [
    "como lo hago", "como puedo pagar", "donde pago", "donde puedo pagar",
    "deme los datos", "mandeme", "envieme", "enviar el link", "mandar el link",
    "quiero pagar", "voy a pagar", "agendemos", "busquemos una solucion",
    "me interesa", "como pagamos", "cual es la cuenta", "datos de transferencia",
    "codigo de pago", "quiero regularizar", "quiero ponerme al dia"
]
e_colaboracion_exclusion = ["no quiero pagar", "no voy a pagar"]

e_saturacion = [
    "ya me llamaron", "me han llamado", "todos los dias", "cuantas veces",
    "otra vez", "ya di mi explicacion", "ya explique", "recien hable",
    "llamaron ayer", "habia llamado antes", "me llaman a cada rato",
    "otra llamada mas", "cuantas llamadas"
]
e_saturacion_exclusion = []

e_evasion = [
    "estoy trabajando", "estoy en reunion", "ando manejando", "voy manejando",
    "no puedo hablar", "llame despues", "llameme despues", "mas tarde",
    "estoy ocupado", "estoy ocupada", "digame rapido", "no tengo tiempo",
    "voy saliendo", "estoy en el trabajo", "estoy conduciendo"
]
e_evasion_exclusion = []

e_empatia_ejecutivo = [
    "lo entiendo", "la entiendo", "comprendo", "entiendo su situacion",
    "comprendo su situacion", "lamento mucho", "lamento lo ocurrido",
    "estamos para ayudar", "le podemos ayudar", "buscar una solucion",
    "buscar una alternativa", "ver alguna facilidad", "ver una opcion"
]
e_empatia_exclusion = ["no comprendo", "no lo entiendo", "no la entiendo"]

# ---------------------------------------------------------------------
# ANALISIS MOTIVOS DE NO PAGO (Español hablado en Chile)
# ---------------------------------------------------------------------

m_cesante = [
    "cesante", "sin trabajo", "sin pega", "no tengo pega", "no tengo trabajo",
    "desempleado", "desempleada", "desocupado", "despedido", "despidieron",
    "me echaron", "finiquito", "sin ingresos", "perdi el trabajo", "perdi la pega",
    "quede sin pega", "no estoy trabajando", "sin fuente laboral", "trabajos esporadicos"
]

m_iliquidez = [
    "no tengo plata", "no tengo dinero", "sin plata", "sin lucas",
    "no me han pagado", "no me ha llegado el pago", "esperando el sueldo", "espero el sueldo",
    "espero fin de mes", "me pagan a fin de mes", "cuando me paguen", "esperar que me paguen",
    "no llego a fin de mes", "sin liquidez", "corto de plata", "corto de lucas",
    "complicado de lucas", "no tengo para pagar hoy", "me pagan la quincena", "a fin de mes pago"
]

m_sobreendeudado = [
    "sobreendeudado", "endeudado", "endeudada", "muchas deudas", "otras deudas",
    "otras cuentas", "no me alcanza", "no alcanzo", "tarjetas", "prestamo",
    "hipoteca", "quiebra", "insolvencia", "bicicleta", "apretado", "apretada", "colapsado"
]

m_enfermo = [
    "enfermedad", "enfermo", "enferma", "hospital", "hospitalizado", "hospitalizada",
    "clinica", "tratamiento", "diagnostico", "cirugia", "operacion", "operaron",
    "rehabilitacion", "licencia medica", "con licencia", "medico", "doctor", "cancer", "salud"
]

m_desconoce = [
    "desconoce", "desconozco", "no reconozco", "no es mia", "no saque", "nunca saque",
    "fraude", "suplantacion", "estafa", "error del banco",
    "equivocacion del banco", "equivocacion de cobro", "equivocacion de ustedes", "hubo una equivocacion"
]

m_siniestro = [
    "siniestro", "accidente", "choque", "robo", "me robaron", "asaltaron",
    "desastre", "terremoto", "inundacion", "incendio", "se quemo"
]

m_fuerapais = [
    "extranjero", "exterior", "fuera del pais", "fuera de chile", "de viaje",
    "otro pais", "no estoy en chile", "en el extranjero"
]

m_olvido = [
    "olvido", "se me olvido", "me olvide", "se me paso", "se me fue",
    "despiste", "descuido", "paso por alto", "no me acorde", "no recordaba",
    "no me llego la boleta", "no me llego el estado de cuenta", "pense que estaba pagado", "no sabia cuando vencia"
]

m_fallecido = [
    "fallecimiento", "fallecio", "fallecido", "fallecida", "murio", "muerte",
    "deceso", "defuncion", "finado", "finada", "difunto"
]

m_noquiere = [
    "no quiero pagar", "no voy a pagar", "no pagare", "no pienso pagar",
    "me niego a pagar", "decidi no pagar", "no les voy a pagar", "no pago nada"
]

m_catastrofe = [
    "catastrofe", "tormenta", "huracan", "tornado", "evacuacion", "aluvion", "temporal"
]
