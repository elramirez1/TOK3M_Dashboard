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
    "hueon", "hueona", "hueones", "huevon", "huevona", "huevones", "huea", "hueas", "hueando", "hueado", "mamahueo",
    "weon", "weona", "weones", "wevon", "wevona", "wevones", "wea", "weas", "wear", "weando",
    "concha tu madre", "concha de tu madre", "concha su madre", "concha de su madre", "la concha", "concha la lora",
    "conchetumadre", "conchesumadre", "conchetumare", "conchesumare", "ctm", "csm",
    "chucha", "chuchado", "culiao", "culiado", "culiados", "culiada",
    "puta", "putas", "hijo de puta", "hija de puta", "hdp",
    "mierda", "carajo", "estupido", "estupida", "idiota", "imbecil",
    "eres tonto", "eres tonta", "es un tonto", "es una tonta", "callate hueon", "callate weon", "callese",
    "andate a la", "andate a la mierda", "andate a la cresta", "vayanse a la mierda", "se vaya a la mierda",
    "ladrones", "estafadores", "estafador", "estafadora", "sinverguenza", "sinverguenzas", "delincuentes", "miserable", "miserables",
    "maricon", "maricones", "maraca", "maracas",
    "maldito", "maldita", "malditos", "malditas"
]
r_groserias_exclusion = [
    "tan hueona que estoy", "tan hueon que estoy", "ladron de guevara"
]

r_reclamos = [
    # Entidades reguladoras y denuncias (incl. variantes fonéticas Whisper)
    "sernac", "cernac", "cermac", "sernak", "superintendencia", "cmf", "subtel",
    "fiscalia", "carabineros", "constancia en carabineros", "dejar constancia en",
    # Reclamos, demandas y denuncias
    "reclamo", "reclamos", "reclamar", "reclamando", "reclame", "reclamacion", "voy a reclamar",
    "denuncia", "denunciar", "demanda", "demandar", "abogado", "juicio",
    # Acoso y hostigamiento
    "acoso", "acosando", "acosar", "acosador", "acosadora", "acosada", "acosado",
    "hostigamiento", "hostigando", "hostigan", "hostigar", "hostigarme", "hostigandome",
    # Cese de llamados e insistencia reiterada (singular y plural)
    "me llaman todos los dias", "todos los dias me llaman", "llaman todos los dias",
    "llaman a cada rato", "me llaman a cada rato", "me llaman demasiado", "me llaman todo el dia",
    "dejen de llamar", "no me llamen mas", "no me llame mas", "no llamen mas",
    "para que no llamen", "no me llamen", "no llamen",
    "no quiero que me llamen", "hasta cuando llaman",
    "dejen de molestar", "no me molesten", "no me moleste mas",
    "aburrido de que llamen", "aburrida de que llamen", "aburrida de contestar",
    "me tiene aburrido", "me tienen aburrido", "me tiene aburrida", "me tienen aburrida",
    "estoy aburrido de", "estoy aburrida de", "me he aburrido de decir",
    "me tienen chato", "me tienen chata", "me tiene chato", "me tiene chata"
]
r_reclamos_exclusion = [
    "este demanda es para",
    "ultimo abogado refleja",
    "carta de reclamo",
    "colocar su reclamo a traves de",
    "no es queja",
    "sin reclamo",
    "ningun reclamo",
    "no me llamen hasta",
    "no llamen hasta",
    "si no lo revisan, no me llamen",
    "si no lo revisan no me llamen"
]

r_equivocados = [
    "numero equivocado", "telefono equivocado", "equivocado de numero", "equivocada de numero",
    "se equivoco de numero", "esta equivocado de numero", "se equivocaron de numero",
    "no corresponde el numero", "este numero no corresponde", "no corresponde ese numero",
    "no es el numero de telefono", "este no es el numero", "no es su numero",
    "no conozco a esa persona", "no conozco a nadie con ese nombre", "no conozco a nadie",
    "ya no vive aca", "ya no vive aqui", "no vive aca", "no vive aqui",
    "este numero es nuevo", "compre este chip", "marcaste mal", "marco mal", "marcaron mal"
]
r_equivocados_corto = [
    r"(?<!\?)\bno[,\s]+(?:se\s+equivoco|equivocad[oa]|estoy\s+equivocad[oa]|he\s+equivocad[oa])\b",
    r"\bse\s+equivoco\s*(?:\.|$)"
]
r_equivocados_exclusion = [
    r"\bno\s+vive\s+aca\s+en\s+chile\b",
    r"\bo\s+(?:es\s+|algun\s+familiar\s+o\s+)?equivocad[oa]\b",
    r"\bequivocad[oa]\s+o\s+(?:familiar|no\s+se\s+encuentra|de\s+algun\s+familiar)\b",
    r"\bno\s+se\s+encuentra\s+o\s+es\s+equivocad[oa]\b",
    r"\busted\s+esta\s+(?:muy\s+)?equivocad[oa]\b",
    r"\besta\s+(?:muy\s+|totalmente\s+)?equivocad[oa]\b",
    r"\bsi\s+no\s+estoy\s+equivocad[oa]\b",
    r"\bno\s+me\s+(?:lo\s+)?he\s+equivocad[oa]\b",
    r"\bsi\s+hablo\s+con\s+el\s+o\s+has\s+equivocado\b",
    r"[¿?]\s*(?:esta\s+|habeis\s+|os\s+|es\s+|se\s+)?equivocad[oa]s?\s*\??"
]
r_equivocados_neg_ctx = [
    "cuota", "deuda", "credito", "cae", "mantencion", "yo pago", "ya pague",
    "esta pagado", "esta cancelado", "hoy dia la cancelo", "lo pago los dias",
    "soy la mama", "soy su mama", "es mi hija", "mi senora", "con ella", "con el",
    "puede ser", "a la 1"
]

r_yapago = [
    "ya pague", "ya la pague", "ya lo pague", "ya las pague", "ya los pague",
    "ya cancele", "ya la cancele", "ya lo cancele", "ya las cancele", "ya los cancele",
    "ya lo pagamos", "ya la cancelamos", "ya cancelamos",
    "pague ayer", "pague hoy", "cancele ayer", "cancele hoy", "pague hace", "cancele hace",
    "esta pagado", "esta pagada", "ya esta pagado", "ya esta pagada",
    "quedo pagado", "quedo pagada", "ya quedo pagado", "ya quedo pagada",
    "esta cancelado", "esta cancelada", "ya esta cancelado", "ya esta cancelada",
    "ya fue pagado", "ya fue pagada", "ya fue cancelado", "ya fue cancelada",
    "listo el pago", "ya hice el pago", "ya realice el pago", "yo realice el pago",
    "ya transferi", "hice la transferencia", "ya deposite",
    "comprobante de pago", "descuento por planilla", "me descontaron por planilla",
    # Estado al día confirmado (excluyendo condicionales de oferta en r_yapago_negacion)
    "estoy al dia", "veo que esta al dia", "aparece al dia", "figura al dia",
    "cliente al dia", "el cae esta al dia", "que esta al dia", "que usted esta al dia",
    "no tengo ninguna deuda", "no debo nada"
]

r_yapago_negacion = [
    "no esta pagado", "no esta pagada", "no ha sido pagado", "no ha sido pagada",
    "no esta cancelado", "no esta cancelada", "no ha sido cancelado", "no ha sido cancelada",
    "no he pagado", "aun no pago", "todavia no pago", "no pude pagar", "no he podido pagar",
    "no cancele", "no lo he cancelado", "no la he cancelado", "no transferi", "no hice la transferencia",
    "no tengo comprobante", "no estoy al dia", "no esta al dia",
    "si usted esta al dia", "solo si esta al dia", "si esta al dia", "como usted esta al dia",
    "para estar al dia", "quedar al dia", "ponerme al dia", "ponerse al dia",
    "recuerde su comprobante de pago", "resguardo su comprobante de pago", "no le hayan hecho el descuento por planilla",
    "como sabe si ya esta pagada", "si ya esta pagada"
]

# ---------------------------------------------------------------------
# ANALISIS DE CALIDAD (16 DIMENSIONES EN 4 FASES)
# ---------------------------------------------------------------------

# Fase 1a: Saludo (se evalúa en ventana inicial 0-40% min 300 chars del texto)
k_saludo = [
    "buenos dias", "buen dia", "buenas tardes", "buena tarde", "buenas noches", "buena noche",
    "hola", "buenas", "buenos", "buenafia", "muy buenos dias", "muy buenas tardes",
    "muy buenas", "muy buenos", "muy buena",
    "buenos dia", "buenas dia", "buena dia", "buenas tarde", "buendia", "buenosdias", "buenastardes",
    "como esta", "como estas", "como estan", "como estamos", "como esta usted",
    "como le va", "como te va", "como se encuentra",
    "que tal", "mucho gusto", "un gusto", "gusto en saludar", "gusto saludar",
    "le saluda", "te saluda", "saludos", "wenas",
    "feliz dia", "lindo dia", "excelente dia", "buena jornada"
]
k_saludo_excluir = [
    "como esta la cuota", "como estas la cuota", "como esta el pago",
    "como esta su deuda", "como esta su credito", "como esta el credito",
    "como esta eso", "como esta la situacion"
]

# Fase 2a: Validación de Titular (evaluado en apertura 0-48% min 350 chars; sin 'con el' suelto ni 'hablar con' ambiguo)
k_titular = [
    "hablo con", "con la senora", "con el senor", "con la senorita", "con don", "con dona",
    "me comunico con", "me estoy comunicando con", "me puedo comunicar", "me puede comunicar",
    "no puedo comunicar", "puedes comunicar", "comunicarme con", "me comunica con", "me comunicaria",
    "me comunicas con", "se comunica con", "me comento con", "me puedo contar con", "me puedo comentar con",
    "usted es", "usted seria", "es usted", "puedo hablar con", "para hablar con", "deseo hablar con",
    "necesito hablar con", "quisiera hablar con", "por favor con", "por favor, con",
    "en este numero encuentro", "se encuentra en este numero", "se encontrara en este numero",
    "en este numero se encuentra", "se encuentra el senor", "se encuentra la senora",
    "se encuentra don", "se encuentra dona", "se encuentra disponible", "se encontrara", "se encuentra",
    "este numero sera", "con este numero sera", "en este numero sera",
    "ubico a", "ubico al", "ubico el", "ubico la", "ubicar a", "ubico en este numero",
    "se ubica aqui", "se ubica a", "se ubica al", "necesito ubicar", "queria ubicar", "dubico en este numero",
    "numero de la senora", "numero del senor", "numero de don", "numero de dona",
    "me escucho con", "con ella",
    "si con el", "si, con el", "es con el", "habla con el", "soy con el", "con el habla", "con el mismo",
    "con el mismisimo", "mismisimo", "hola, el mismo", "hola el mismo",
    "si el mismo", "si, el mismo", "soy el mismo", "es el mismo", "el mismo?", "el mismo.",
    "si la misma", "si, la misma", "soy la misma", "es la misma", "con la misma", "la misma?", "la misma.",
    "con quien tengo el gusto"
]

# Fase 2b: Manejo de Tercero / Familiar (incluye roles familiares/terceros y preguntas de identificación/vínculo)
k_familiar = [
    "familiar", "es familiar", "algun familiar", "un familiar", "familia",
    "hijo", "hija", "hijos", "hijas", "hermano", "hermana", "hermanos", "hermanas",
    "papa", "papas", "mama", "mamas", "padre", "padres", "madre",
    "primo", "prima", "primos", "tia", "tio", "tios", "abuelo", "abuela", "abuelita", "abuelito", "nieto", "nieta",
    "esposa", "esposo", "marido", "mi senora", "su senora", "conyuge",
    "pareja", "pololo", "polola", "novio", "novia", "conviviente",
    "cunado", "cunada", "suegro", "suegra", "yerno", "nuera", "sobrino", "sobrina",
    "vecino", "vecina", "su amigo", "su amiga", "el amigo", "la amiga",
    "companero de trabajo", "companera de trabajo", "su companero", "su companera", "su colega",
    "su jefe", "su jefa", "la secretaria", "a la secretaria", "recepcionista", "asistente", "conocido", "conocida",
    "parentesco", "vinculo",
    "con quien tengo el gusto", "usted lo conoce", "usted la conoce", "usted lo ubica", "usted la ubica",
    "lo conoce a el", "la conoce a ella", "lo conoce", "la conoce", "lo ubica", "la ubica"
]
k_familiar_exclusion = [
    "problema familiar", "problemas familiares", "situacion familiar", "tema familiar", "asunto familiar", "emergencia familiar",
    "subsidio familiar", "carga familiar", "grupo familiar",
    "bien hija", "gracias hija", "sube hermano", "mi madre es el correo",
    "no lo conoce", "no la conoce", "no lo ubica", "no la ubica",
    "para que no lo conoce", "no lo conozco", "no la conozco"
]

# Fase 1b: Presentación del Ejecutivo (se evalúa en ventana de apertura 0-48% min 350 chars)
k_presentacion = [
    "mi nombre", "nombre es", "mi nombres", "le habla", "me habla", "le hablaba", "me hablaba", "el de habla",
    "le saluda", "te saluda", "un gusto saludarle", "gusto saludarle", "un gusto saludar",
    "habla con", "usted habla con", "esta hablando con", "le esta hablando", "le estoy hablando",
    "le estamos hablando", "esta hablando", "estamos hablando", "la habla", "les habla", "te habla", "nos habla",
    "le hablo", "ejecutiva de", "ejecutivo de", "ejecutiva invercard", "ejecutivo invercard",
    "ejecutiva invercar", "ejecutivo invercar", "su ejecutiva", "su ejecutivo",
    "llamando de", "llamamos de", "llamamos desde", "estamos llamando", "estoy llamando",
    "le llamo", "te llamo", "le llamamos", "te llamamos", "llamo de", "llamo desde",
    "me comunico de", "comunico desde", "me comunico desde", "me comunico por", "nos comunicamos", "se comunica",
    "de parte de", "por parte de", "me presento", "me llamo",
    "y nombre es", "le hable", "le hablas", "le hablan", "soy ejecutiva", "soy ejecutivo",
    "hable con la ejecutiva", "hable con el ejecutivo", "hablar con la ejecutiva", "hablar con el ejecutivo",
    "anda con la ejecutiva", "anda con el ejecutivo", "con la ejecutiva", "con el ejecutivo"
]
k_presentacion_excluir = [
    "ya me llamo", "ya me llamaron", "me llamo ayer", "me llamo primero", "me llamo antes",
    "me llamo recien", "cuando me llamo", "quien me llamo", "porque me llamo",
    "por que me llamo", "si me llamo", "no me llamo", "pero me llamo", "de donde me llamo",
    "me llamo despues", "me llamo el", "me llamo la"
]

# Fase 2c: Cordialidad / Trato Respetuoso y Empático (libre de hostilidad del ejecutivo)
k_cordialidad = [
    "como esta", "como estas", "que tal", "como le va", "como se encuentra", "como ha estado", "como le ha ido",
    "espero que este bien", "espero se encuentre bien", "espero que esten bien", "deseo que se encuentre",
    "se encuentre bien", "como estan", "como te va", "como estamos",
    "mucho gusto", "un gusto", "gusto saludarle", "gusto en saludar", "con mucho gusto", "un placer",
    "por favor", "muchas gracias", "muchisimas gracias", "mil gracias", "gracias a usted", "gracias por",
    "le agradezco", "te agradezco", "se agradece",
    "muy amable", "muy gentil", "si es tan amable", "es tan amable",
    "disculpe la molestia", "disculpe", "disculpa", "disculpeme", "mil disculpas", "le pido disculpas", "perdoneme",
    "permitame", "con su permiso", "mi estimado", "mi estimada",
    "entiendo", "le entiendo", "comprendo", "le comprendo", "entendemos", "no se preocupe", "no hay problema",
    "para servirle", "estoy para ayudarle", "lamento",
    "que este bien", "que esten bien", "que tenga buen", "que tenga muy buen", "que tenga muy buenos",
    "que tenga excelentes", "que tenga excelente", "que tenga feliz", "que tenga lindo",
    "que tenga buenas", "que tenga buenos", "que tengan muy buenos", "que tengan",
    "que tenga una buena", "que tenga un buen", "que tenga un excelente", "que tenga una linda",
    "feliz dia", "lindo dia", "excelente dia", "buena jornada"
]
k_cordialidad_hostilidad = [
    "callese", "calle la boca", "no sea idiota", "no sea estupido", "no sea tonto",
    "me da lo mismo", "no es mi problema", "arregleselas", "deje de molestar",
    "pague o lo", "le vamos a embargar hoy"
]

# Fase 2d: Dejar Recado Formal (CI — incluye variantes Whisper y avisos al tercero sin disparar "para indicarle que" en CD/CP)
k_recado = [
    "recado", "dejar un recado", "dejarle un recado", "dejarle el recado", "dejar recado", "dejo un recado",
    "decado", "dejar un decado", "lepado", "dejar un lepado", "dejar un indicado", "dejar un estado con usted",
    "dejar un comentario", "dejarle un comentario",
    "dar un mensaje", "darle un mensaje", "dar el mensaje", "darle el mensaje",
    "dejar un mensaje", "dejarle un mensaje", "dejar mensaje", "dejar el mensaje",
    "dejar un numero", "dejarle un numero",
    "le pueda indicar", "le puede indicar", "le pueden indicar", "le podria indicar", "le pudiera indicar",
    "podria indicarle", "pueda indicarle", "puede indicarle", "por favor indicarle", "amable de indicarle",
    "indiquele que", "le indique que", "le indica que",
    "le puede decir", "le pueda decir", "le podria decir", "le pudiera decir",
    "puede decirle", "pueda decirle", "podria decirle", "decirle que", "digale que", "diganle que", "dile que",
    "le pueda comentar", "le puede comentar", "le podria comentar", "comentarle que", "comentele que", "le comente que",
    "le puede avisar", "le pueda avisar", "le podria avisar", "avisarle que", "le avise que",
    "le transmite", "le transmita", "yo le aviso", "yo la aviso", "yo le transmito", "yo le comunico",
    "que se comunique", "se pueda comunicar", "pueda comunicarse", "se ponga en contacto", "poner en contacto",
    "devolver el llamado", "devuelva el llamado", "devolver la llamada", "devuelva la llamada"
]
k_recado_exclusion = [
    "que se comunique con estos canales", "se comunique con el correo", "comunique con nuestro call",
    "buzon de voz", "despues del tono", "grabe su mensaje", "grave su mensaje", "mensaje guardado",
    "le podemos devolver el llamado", "le puedo devolver el llamado", "devolverle el llamado",
    "dejar un recado es personal"
]

# Fase 1c: Empresa / Mandante (calibrado a variantes fonéticas reales de Whisper por cartera)
k_empresa = [
    "banco",
    "caja los andes", "los andes", "caja andes", "cajalosandes", "cajalosano", "cajalujandes",
    "cajalos", "cajalofanes", "cajalus andres", "cajaro", "la caja",
    "banco estado", "bco estado", "bancoestado",
    "banco itau", "itau", "itabu", "intau", "itaud", "itaudo", "intaud", "tabu", "cae", "condell",
    "icau", "icaume", "icaune", "icao", "citau", "ritau", "bacuitau", "transitau", "vitau", "ibitau",
    "cisau", "isau", "ishau", "itaume", "itaul", "itauz", "itaur", "intabu", "banque tau",
    "itaucondel", "itaucon", "condel", "ipau", "izau", "iku", "ica1",
    "por encargo de ica", "por encargo del tau", "por encargo de tau", "del tau",
    "encargo del barco de", "sucae", "del cai", "cuota cai", "credito cai", "caes", "caguitau",
    "privilege", "primiles", "priviles", "privilegio", "tribunes", "tribulus", "tribiles", "privilage",
    "privilex", "privileg", "privile", "prigiles", "privis", "trivilex", "trivile", "trimiles",
    "primides", "primenes", "tribune", "tribinetch", "tribulo", "trib", "pribli", "privileus",
    "privileves", "cribines", "cibiles", "cibibes", "desde principe",
    "corona",
    "sendero", "parque del sendero", "parque sendero", "parque san nero", "san nero",
    "parque senero", "senero", "paquez en nero", "spaces en nero", "en nero", "espacio de se",
    "cendero", "cernero", "sernero", "cernelo", "cernedo", "pachecenedo",
    "paquetsenero", "paquesendero", "paqueternero", "patrimero", "paques ennero",
    "financoop", "financo", "financop", "finamco", "finanjo", "filanco", "desde final con",
    "capual", "cacual", "capuan", "facual",
    "previley",
    "fashion", "fashions", "fashion park", "fashions park", "fashon", "fachon", "pashion", "fasion"
]

# Fase 1d: Empresa Externa / Encargo InverCard (sin "indica", "car", "card", "invertir", "por empresa", "intercambio")
k_encargo = [
    "invercard", "invercar", "invercat", "inverca", "invercad", "invercal", "invercan", "invercap",
    "invercas", "invercam", "invercac", "invercon", "invergar", "inverga", "invertra", "invercaras",
    "invercades", "invercade", "invercardes", "inmercades", "imercades", "inmercar",
    "invercarpor", "invercarpon", "invercarpone", "invercant", "invercance", "invercald", "invercast",
    "invercarga", "invercord", "invercaba", "invertar", "invertor", "inversal",
    "inbercar", "inbercard", "inbrecar", "imbracar", "ibercar", "intercar", "intercard", "interca",
    "intercaforo", "intercampo", "intercafonica", "intercal", "intercales", "intercalcobranza",
    "indercar", "indercard", "indercart", "indercat", "unvercar", "simbercar", "simbercara",
    "simmercar", "sinvercard", "sinvercat", "sinvercad", "sinvercal", "finvercard", "finvercat",
    "finmercad", "pimbercard", "invecad", "invecar", "invecard", "ipercar", "hipercar",
    "invescar", "timbercar", "forinberca", "corimberca", "envercar", "sinvercar",
    "en bercar", "en berca", "vercar", "polimercar", "porinvercar", "invertcar", "inversar",
    "invercamp", "inbergantes",
    "por encargo", "con encargo", "en encargo", "por el encargo", "con el encargo", "por encargar",
    "por cargo de", "por cargo del", "con cargo de", "con cargo del",
    "en cargo de", "en cargo del", "por el cargo de", "por el cargo del",
    "con el cargo de", "con el cargo del", "por el cargo itau", "pueren cargo",
    "por mandato", "en representacion"
]

# Fase 1e: Aviso Ley Grabación (ESTRICTO: sin "por su seguridad", "grabacion", "grabando" ni "grabada" sueltas)
k_grabado = [
    "esta siendo grabada", "siendo grabada", "esta siendo grabado", "siendo grabado",
    "esta siendo gravada", "siendo gravada", "esta siendo monitoreada", "siendo monitoreada",
    "puede ser grabada", "puede ser monitoreada",
    "llamada es grabada", "llamada esta grabada", "llamada sera grabada", "llamada fue grabada", "llamada grabada",
    "llamado es grabado", "llamado esta grabado", "llamado sera grabado", "llamado fue grabado", "llamado grabado",
    "llamada es gravada", "llamada fue gravada",
    "conversacion es grabada", "conversacion esta grabada", "conversacion sera grabada", "conversacion fue grabada", "conversacion grabada",
    "se esta grabando la llamada", "se esta grabando esta llamada", "estamos grabando la llamada", "llamada se esta grabando",
    "grabando esta llamada", "grabando la llamada", "graba esta llamada", "graba la llamada",
    "grabada y monitoreada", "monitoreada y grabada",
    "grabada por su seguridad", "grabada para su seguridad", "grabada con fines de calidad", "grabada para fines de calidad",
    "grabada por razones de calidad", "fines de calidad", "respaldo de calidad", "con fines de monitoreo", "motivos de calidad"
]
k_grabado_exclusion = [
    "buzon de voz", "despues del tono", "grabe su mensaje", "grave su mensaje",
    "nada ha sido grabado", "maxima duracion", "limite de tiempo de grabacion", "mensaje guardado",
    "yo te estoy grabando", "te estoy grabando", "lo estoy grabando", "la estoy grabando",
    "me llamo una grabacion", "voy a grabar su numero"
]

# Fase 3a: Información Detallada de Deuda (solo montos/cuantías reales, días/meses de mora o vencimiento, o intereses)
k_informacion = [
    "mora vigente", "fecha de vencimiento", "gastos de cobranza",
    "interes vigente", "interes moratorio", "tasa de interes", "recargo por mora"
]

# Contexto monetario para validar números >= 1.000 (evita confundir teléfonos/años/RUTs con montos)
k_info_contexto_num = [
    "peso", "pesos", "mil", "millon", "millones", "cuota", "cuotas", "monto", "deuda",
    "saldo", "valor", "total", "pagar", "cancelar", "pago", "pague", "abono", "abonar",
    "capital", "mora", "retraso", "atraso", "atrasado", "atrasada", "vencido", "vencida",
    "correspondiente", "sistema", "mantencion", "dividendo", "credito", "descuento",
    "interes", "intereses", "uf", "cada una", "cada uno", "mensual", "$",
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
]

# Fase 3b: Indagación / Detección de Motivo de No Pago (excluyendo condicionales de rellamado en cierre)
k_motivo = [
    # Preguntas reales de indagación del ejecutivo
    "cual es el motivo", "cual fue el motivo", "cual ha sido el motivo", "cual seria el motivo",
    "motivo de su atraso", "motivo del atraso", "motivo de no pago", "motivo del no pago",
    "motivo por el cual no", "motivo por el que no", "motivo por el que esta en mora",
    "por que razon", "cual es la razon", "a que se debe",
    "algun motivo", "por que no ha podido", "por que no pudo", "por que no ha cancelado",
    "por que no pago", "por que se atraso",
    "tuvo algun inconveniente", "tuvo usted algun inconveniente", "ha tenido algun inconveniente",
    "habia tenido algun inconveniente", "ha tenido inconveniente", "tuvo inconveniente",
    "inconveniente para regularizar", "inconveniente para regularizarlo", "inconveniente para pagar",
    "inconveniente para cancelar", "algun inconveniente",
    "tuvo alguna eventualidad", "estuvo en alguna eventualidad", "tuvo una eventualidad",
    "algun problema para pagar", "cual fue el problema", "tuvo algun problema",
    "algun problema economico", "problemas economicos", "problema economico",
    "dificultad para pagar", "razon por la cual",
    # Motivos verbalizados frecuentes
    "cesante", "sin trabajo", "sin pega", "me quede sin", "desempleado", "finiquito",
    "no tengo plata", "sin dinero", "no me han pagado", "no me alcanza",
    "no he podido pagar", "no pude pagar", "no he podido cancelar", "no pude cancelar",
    "extranjero", "fuera del pais", "licencia medica", "licencia", "enfermo", "enferma",
    "hospital", "me atrase", "se me olvido", "se me paso", "no puedo pagar", "no quiero pagar"
]
k_motivo_exclusion = [
    "en caso de que se le presente algun inconveniente",
    "en el caso de que se le presente algun inconveniente",
    "en caso que se le presente algun inconveniente",
    "en el caso de algun inconveniente",
    "en caso de algun inconveniente",
    "en caso que presente algun inconveniente",
    "si se le presenta algun inconveniente",
    "si se presenta algun inconveniente",
    "que presente algun inconveniente",
    "ante algun inconveniente", "por algun inconveniente",
    "si tiene algun inconveniente", "algun inconveniente nos autoriza",
    "ningun inconveniente", "no hay inconveniente",
    "el motivo de mi llamada", "el motivo del llamado",
    "en la licencia", "licencia de conducir"
]

# Fase 3c: Oferta / Propuesta y Alternativas de Pago (Castigo + Vigente/CAE, sin "quita" ni "convenio" recaudación)
k_oferta = [
    # Castigo / Renegociación
    "descuento", "oferta", "reordenamiento", "renegociar", "renegociacion", "reordenar",
    "una alternativa", "alternativas", "alternativa", "opciones de pago", "opcion de pago", "opcion de regularizar",
    "reprogramacion", "reprogramar", "convenio", "repactacion", "repactar", "condonacion", "condonar",
    "plan de pago", "acuerdo de pago", "llegar a un acuerdo", "hacer un acuerdo", "buscar un acuerdo",
    "facilidad", "facilidades", "prorroga", "prorrogar", "refinanciamiento", "refinanciar",
    "propuesta", "proponer", "aplazar", "aplazamiento", "mes de gracia", "sin intereses",
    # Vigente / CAE / Mantención
    "beneficio", "rebaja", "subsidio", "suspension", "suspender", "postergacion", "postergar",
    "carta de aprobacion", "abono", "abonar", "pago parcial", "abono parcial", "abonar una parte",
    "pago minimo", "en cuotas", "por partes", "solo una cuota", "al menos una cuota", "por lo menos una cuota",
    "poner al dia", "ponerse al dia",
    "cuota mas atrasada", "la mas atrasada", "cuota mas antigua", "mas antigua"
]

k_oferta_negacion = [
    "no hay descuento", "no tengo descuento", "no tenemos descuento", "descuento por planilla",
    "no hay oferta", "no tenemos oferta", "sin descuento", "no aplica descuento",
    "no tiene convenio", "no tenemos convenio", "no hay convenio", "ya no tiene convenio",
    "no hay alternativas", "no tenemos alternativas", "no hay rebaja", "no tenemos facilidades",
    "no tiene beneficio", "no le va a dar la opcion", "dejaron como alternativa",
    "ya pague la mas atrasada", "pague la mas atrasada", "cancele la mas atrasada", "ya cancele la mas atrasada"
]

# Fase 3d: Canales de Pago (ESTRICTO: sin "comunicar con nosotros", "banco", "caja" ni "direccion" sueltos)
k_canales = [
    ".cl", ".com",
    "servipag", "servipap", "cerdipac", "servipac", "servipack", "servipad", "servipa", "servipak",
    "servipat", "servipay", "servipax", "servipar", "servipago", "cervipag", "cervipac",
    "serbipac", "serdipac", "serbipag", "sencillito", "servifacil",
    "zonaestudiante", "zona estudiante", "zona estudiantil", "zona de estudiantes", "zona de estudiante",
    "sonestudiante", "sonestudiantes", "son estudiante", "son estudiantes", "son estudiantil", "son estudiantiles",
    "zonaestudiantes", "zona 7", "zona7",
    "webpay", "unired", "caja vecina", "cajavecina", "kiphu", "khipu", "toku",
    "multipago", "pago facil", "pagofacil", "chilexpress", "chile express",
    "transferencia", "transferir", "deposito", "depositar", "pago en linea", "pagar en linea",
    "en linea", "por internet",
    "portal", "pagina web", "sitio web", "la pagina", "por la pagina", "en la pagina",
    "pagina del banco", "pagina de itau", "boton de pago", "link de pago", "enlace de pago", "codigo qr",
    "aplicacion", "mi itau", "app itau", "sucursal", "sucursales", "caja de compensacion",
    "presencial", "presencialmente", "en caja", "por caja", "en tienda", "en la tienda",
    "correo electronico", "whatsapp", "llamar al",
    "cuenta corriente", "numero de cuenta", "pago automatico", "pac", "pat"
]
k_canales_exclusion = [
    "ya pague en la tienda", "pague en la tienda", "atrasada en la tienda",
    "cuota en la tienda", "pague por la aplicacion", "uso la aplicacion copec",
    "llamar al ejecutivo"
]

# Fase 4a: Compromiso de Pago (COPA) — Reglas fuertes + Proximidad + Exclusión de pasado/vencimiento/apertura
k_copa_directo = [
    "voy a pagar", "voy a pagarlo", "voy a pagarla", "voy a pagarlos", "voy a pagarlas",
    "voy a cancelar", "voy a cancelarlo", "voy a cancelarla", "voy a cancelarlos", "voy a cancelarlas",
    "voy a abonar", "voy a abonarlo", "voy a abonarla",
    "voy a transferir", "voy a transferirlo", "voy a transferirla",
    "voy a depositar", "voy a depositarlo", "voy a depositarla",
    "lo voy a pagar", "la voy a pagar", "los voy a pagar", "las voy a pagar",
    "lo voy a cancelar", "la voy a cancelar", "los voy a cancelar", "las voy a cancelar",
    "lo voy a abonar", "la voy a abonar",
    "lo voy a transferir", "la voy a transferir",
    "lo voy a hacer hoy", "la voy a hacer hoy", "lo voy a hacer manana", "la voy a hacer manana",
    "lo voy a hacer ahora", "la voy a hacer ahora", "lo hago hoy", "la hago hoy", "lo hago manana", "la hago manana",
    "voy a hacer el pago", "voy a hacer la transferencia", "hare el pago", "hare la transferencia",
    "hago el pago", "hago la transferencia",
    "lo pago al tiro", "la pago al tiro", "lo pago el tiro", "la pago el tiro", "lo pago en tiro", "la pago en tiro",
    "lo pago ahora", "la pago ahora", "pago al tiro",
    "en este momento voy a pagar", "en este momento me voy a conectar", "ahora en este momento me voy a conectar",
    "me comprometo a pagar", "me comprometo a cancelar", "me comprometo",
    "quedo comprometido", "quedo comprometida", "dejo comprometido", "dejo comprometida",
    "ponerme al dia", "ponerme el dia", "me pongo al dia", "me pongo el dia", "ponerse al dia", "nos ponemos al dia",
    "dejo pagado", "dejo pagada", "dejo zanjada", "dejo zanjado", "pagare", "cancelare", "abonare", "transferire",
    "dejo con fecha", "lo dejo con fecha", "la dejo con fecha", "dejamos con fecha", "queda con fecha",
    "le voy a dejar un compromiso", "dejar un compromiso", "dejo un compromiso", "su compromiso de pago",
    "dejar compromiso de pago", "dejo compromiso de pago", "dejamos compromiso de pago",
    "hacer el compromiso", "agendar el compromiso", "agendo el compromiso", "agendemos el compromiso",
    "agendamiento de pago",
    "voy manana", "a mas tardar manana", "hoy voy", "voy hoy", "pago hoy", "pago manana",
    "cancelo hoy", "cancelo manana", "transfiero hoy", "transfiero manana", "abono hoy", "abono manana",
    "tomare la oferta", "tomo la oferta", "acepto la oferta", "acepto el convenio",
    "confirmarlo para el", "confirmar su pago para", "confirmar el pago para",
    "hoy dia perfecto"
]

k_copa_intencion = [
    "pagar", "pagarlo", "pagarla", "pagarlos", "pagarlas",
    "pagaria", "pagaremos", "pago", "pagando",
    "cancelar", "cancelarlo", "cancelarla", "cancelarlos", "cancelarlas",
    "cancelaria", "cancelaremos", "cancelando", "cancelo",
    "abonar", "abonarlo", "abonarla", "abonaria", "abonando", "abono",
    "transferir", "transferirlo", "transferirla", "transferiria", "transfiero",
    "depositar", "depositarlo", "depositarla", "deposito",
    "agendar", "agendo", "agendado", "agendarle", "agendarla", "agendole", "dejo agendado",
    "compromiso", "compromiso de pago",
    "regularizar", "regularizarlo", "regularizarla", "regulariza", "regularice", "regularizo", "zanjar",
    "fecha de pago", "fecha estimada", "fecha para", "que fecha", "para cuando",
    "cuando podria", "cuando cancelaria", "cuando pagaria", "disposicion de cancelar", "disposicion de pagar",
    "lo dejo registrado", "dejamos registrado", "dejo registrado", "dejar registrado", "dejo el registro", "dejar en sistema", "dejar en el sistema",
    "voy a dejar", "para dejar", "dejarlo", "dejarla", "lo dejo para", "la dejo para", "dejo para", "dejamos para",
    "lo dejo aca", "lo dejo entonces", "dejarlo anotado", "dejo anotado", "dejo con", "le pongo", "pongo para", "voy a poner", "quedaria para", "queda para",
    "lo hago", "la hago", "hare", "hacer el pago", "hacer la transferencia", "hacer la feria",
    "conectar a internet", "me voy a conectar", "ire", "voy a ir", "acercar"
]

k_copa_temporal = [
    "hoy", "hoy dia", "el dia de hoy", "durante el dia", "durante la tarde", "esta tarde", "en la tarde", "la tarde de hoy", "en la tardecita",
    "esta noche", "en la manana", "durante la manana",
    "ahora mismo", "al tiro", "el tiro", "en tiro", "ahora en un rato", "mas rato", "en un rato",
    "manana", "el dia de manana", "pasado manana",
    "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo",
    "otro lunes", "otro martes", "otro miercoles", "otro jueves", "otro viernes", "otro sabado",
    "esta semana", "proxima semana", "la otra semana", "semana que viene", "esta misma semana", "dentro de la semana", "ultima semana",
    "fin de mes", "a fin de mes", "fines de mes", "durante este mes", "dentro de este mes", "durante el mes", "fin de ano", "quincena", "sueldo", "cuando me paguen",
    "proximo mes", "mes que viene", "mes siguiente", "primeros dias del mes", "primeros dias",
    "de aqui al", "a mas tardar", "al mediodia", "en un par de dias", "en unos dias", "unos dos dias", "estos dias", "en estos dias", "dentro de los"
]

# Expresiones que indican pasado, vencimiento, apertura de llamada o rechazo (NO compromiso futuro)
k_copa_exclusion = [
    "no voy a pagar", "no lo voy a pagar", "no la voy a pagar", "no los voy a pagar", "no las voy a pagar",
    "no voy a cancelar", "no lo voy a cancelar", "no la voy a cancelar",
    "no se si la voy a pagar", "no se si lo voy a pagar", "no se si voy a pagar",
    "no creo que pueda pagar", "no creo que lo pueda pagar", "no creo que la pueda pagar",
    "no puedo pagar", "no la puedo pagar", "no lo puedo pagar", "no puedo cancelar", "no la puedo cancelar",
    "no va a pagar", "no puede pagar", "no va a cancelar", "no puede cancelar",
    "no he podido pagarla", "no he podido pagarlo", "no he podido pagar", "no he podido cancelar", "no podia pagar",
    "no tengo fecha", "no tengo la fecha", "no tengo fecha exacta", "no tiene fecha",
    "no tiene fecha de compromiso", "sin fecha de compromiso", "no hay fecha de compromiso", "sin fecha estimada", "sin fecha de pago",
    "no tengo plata", "no tengo dinero", "no tengo como pagar", "no se cuando", "no le puedo dar fecha", "no puedo dar fecha",
    "no puedo comprometer", "no puedo agendar", "compromiso de pago es correcto",
    "por ahora", "todavia no", "aun no", "hasta luego", "iniciaba el pago", "inicia el pago",
    "no me encuentro en chile",
    # Apertura / saludo del ejecutivo
    "me comunico el dia de hoy", "me comunico hoy", "le llamo el dia de hoy", "le llamo hoy",
    "estamos llamando el dia de hoy", "estoy llamando el dia de hoy", "llamando el dia de hoy",
    "estamos llamando en esta tarde", "estamos llamando durante esta tarde", "llamando durante esta tarde", "llamando en esta tarde",
    "me comunico en la tarde de hoy", "me comunico en la tarde hoy", "me comunico durante esta tarde",
    "me comunico la tarde de hoy", "la tarde de hoy con usted", "el dia de hoy con usted",
    "el dia de hoy tiene", "hoy tiene un beneficio",
    # Vencimientos y pasado
    "vence el", "vence para el", "vence para el dia", "por vencer para el", "por vencer el",
    "vencio el", "vencio para el", "se le vencio", "se vencio",
    "vencimiento el", "vencimiento del", "vencida el", "fecha vencida", "fecha de vencimiento", "desde el",
    "lunes pasado", "martes pasado", "miercoles pasado", "jueves pasado", "viernes pasado", "sabado pasado", "domingo pasado",
    "la semana pasada", "el mes pasado", "hace unos dias", "hace dos dias", "hace un par de dias", "dias atras",
    # Pagos ya realizados / preguntas sobre pago pasado / suspension / al dia
    "ya pague", "ya lo pague", "ya la pague", "ya los pague", "ya las pague",
    "ya cancele", "ya lo cancele", "ya la cancele", "ya abone", "ya transferi", "ya deposite",
    "ya esta pagada", "ya esta pagado", "esta pagada", "esta pagado", "se encuentra pagada", "se encuentra pagado",
    "acabo de pagar", "pague ayer", "cancele ayer", "pague el", "cancele el", "fui al banco el",
    "cuando la pago", "cuando lo pago", "cuando la cancelo", "cuando lo cancelo", "cuando y por donde",
    "que dia la pago", "que dia lo pago", "que dia lo pague", "que dia la cancelo", "que dia la cancele",
    "por donde la pago", "por donde lo pago", "por donde la cancelo", "por donde lo cancelo",
    "cliente al dia", "completamente al dia", "esta al dia", "al dia ya gracias",
    "suspension por cesantia", "seguro de cesantia", "solicitud de cesantia", "beneficio de cesantia"
]

# Mantenemos k_copa por compatibilidad con scripts externos
k_copa = k_copa_directo + k_copa_temporal

# Fase 4b: Dudas / Consultas (se evalúa SOLO en el tramo final 55-100% de la conversación)
k_dudas = [
    "duda", "dudas", "duda o consulta", "dudas o consultas", "dudas o consulta",
    "consulta o duda", "consultas o dudas", "duda pregunta", "dudas o preguntas", "preguntas o dudas",
    "alguna consulta", "algunas consultas", "cualquier consulta", "otra consulta", "alguna otra consulta",
    "en caso de consulta", "en caso de consultas", "caso de consulta", "caso de consultas",
    "para consulta", "para consultas", "ante consulta", "ante consultas",
    "tiene consultas", "tenga consulta", "tenga consultas", "mas consultas", "consultas puede",
    "cualquier inquietud", "cualquier otra inquietud", "alguna inquietud", "dudas o inquietudes",
    "alguna pregunta", "alguna otra pregunta", "tiene preguntas", "tenga preguntas",
    "le queda claro", "le quedo claro", "todo claro", "quedo todo claro",
    "le puedo ayudar en algo", "puedo ayudarle en algo", "algo en que le pueda ayudar",
    "en que mas le puedo ayudar", "en que le puedo ayudar", "ayudarle en algo mas",
    "algo mas en que", "en algo mas", "necesita algo mas", "alguna otra cosa",
    "ante cualquier solicitud", "para cualquier informacion", "cualquier informacion al", "cualquier informacion se puede"
]
k_dudas_exclusion = [
    "sin duda", "no cabe duda", "tengo una duda", "salgamos las dos de la duda", "salga de duda",
    "le dejo la inquietud", "para cualquier inquietud que le puedan consultar",
    "no le puedo dar cualquier informacion",
    "no lo puedo ayudar", "no la puedo ayudar", "no puedo ayudar",
    "le hago una consulta", "le puedo hacer una consulta", "puedo hacer una consulta", "hacerle una consulta",
    "hacer una consulta", "voy a hacer una consulta", "quiero hacer una consulta",
    "queria hacer otra consulta", "hacer otra consulta", "hacerle otra consulta",
    "una consulta mas", "otra consulta puede ser", "mi consulta seria", "una consulta estimado", "una consulta estimada",
    "para hacerle la consulta", "para consultar por", "para consultarle"
]

# Fase 4c: Cierre Formal (se evalúa SOLO en la ventana final 65-100% del texto, excluyendo saludos iniciales y buzones)
k_cierre = [
    "hasta luego", "hasta pronto", "hasta la proxima",
    "que este bien", "que este muy bien", "que estes bien", "que estes muy bien",
    "que esten bien", "que esten muy bien", "este muy bien", "esten muy bien",
    "excelente dia", "excelente tarde", "excelente noche", "excelente jornada", "excelente semana", "excelente fin de semana",
    "buen dia", "buenos dias", "buena tarde", "buenas tardes", "buenas noches", "buena jornada",
    "feliz dia", "feliz tarde", "feliz noche", "feliz jornada", "feliz semana", "feliz fin de semana",
    "lindo dia", "linda tarde", "linda jornada", "lindo fin de semana", "bonito dia", "bonita tarde",
    "gran jornada", "buen fin de semana", "bendiciones",
    "vaya bien", "le vaya bien", "le vaya muy bien", "te vaya bien", "te vaya muy bien", "les vaya bien", "les vaya muy bien",
    "chao", "chau", "adios", "nos vemos",
    "se cuida", "cuidate", "cuidese", "cuidense",
    "muchas gracias", "muchisimas gracias", "mil gracias", "gracias por su tiempo", "gracias por su atencion",
    "gracias por atender", "agradezco su tiempo", "gracias a usted",
    "que descanses", "que descanse", "saludos"
]
k_cierre_exclusion = [
    "hola buenos dias", "hola buenas tardes", "hola buenas noches", "hola buen dia",
    "alo buenos dias", "alo buenas tardes", "alo buen dia",
    "buenos dias hablo con", "buenas tardes hablo con", "buen dia hablo con",
    "buenos dias me comunico", "buenas tardes me comunico", "buen dia me comunico",
    "buenos dias le habla", "buenas tardes le habla", "buen dia le habla",
    "buenos dias mi nombre", "buenas tardes mi nombre", "buen dia mi nombre",
    "buenos dias con la senora", "buenos dias con el senor", "buenos dias con don", "buenos dias con dona",
    "buenas tardes con la senora", "buenas tardes con el senor", "buenas tardes con don", "buenas tardes con dona",
    "muy buenos dias con la", "muy buenos dias con el", "muy buenos dias con don",
    "no gracias", "pero gracias"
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

# ---------------------------------------------------------------------
# VULNERACION LEY DE COBRANZA EN CI (Ley 19.496 Art. 37 - Revelacion a Terceros)
# ---------------------------------------------------------------------
r_incumplimiento_revelacion = [
    r"motivo del llamado es por (?:la )?(?:cuota|deuda|mora|pago)",
    r"motivo de llamado(?:s)? (?:es )?por (?:la )?(?:cuota|deuda|mora|pago)",
    r"le informo que.{0,40}(?:pago pendiente|deuda|en mora|cuota)",
    r"registra (?:un )?(?:pago pendiente|deuda|mora|cuota)",
    r"(?:estamos )?llamando.{0,70}(?:con referencia|con respecto|respecto|para consultar).{0,25}(?:cuota|deuda|credito universitario)",
    r"es con respecto al credito universitario",
    r"(?:para consultar|saber si logro cancelar|si pudo realizar).{0,35}cuota",
    r"cuota(?:s)? (?:vencida|vencidas|pendiente|pendientes|atrasada|atrasadas|en atraso|en mora)",
    r"mantiene en atraso",
    r"pago pendiente",
    r"es una empresa de cobranza",
    r"somos (?:una )?empresa de cobranza",
    r"cuando hay alguien que tiene una deuda",
    r"tiene una deuda de",
    r"es por una deuda de",
    r"deuda (?:total|vigente|pendiente|atrasada|de su)",
    r"(?:en mora|dias de mora|dias de atraso|mora vigente|presenta mora|morosidad)",
    r"saldo pendiente",
    r"monto adeudado",
    r"de \d+(?:\s+\d+)* pesos",
]

r_incumplimiento_exec_directo = [
    r"motivo del llamado es por (?:la )?(?:cuota|deuda)",
    r"motivo de llamado(?:s)? (?:es )?por (?:la )?(?:cuota|deuda)",
    r"le informo que.{0,30}pago pendiente",
    r"(?:estamos )?llamando.{0,70}(?:con referencia|con respecto|para consultar).{0,25}(?:cuota|credito universitario)",
    r"es con respecto al credito universitario",
    r"consultar la cuota",
    r"por la cuota (?:del|de|de credito) ca[ei]",
    r"cuota que mantiene en atraso",
    r"me aparece la cuota",
    r"es una empresa de cobranza",
    r"cuando hay alguien que tiene una deuda",
]

r_incumplimiento_proteccion = [
    r"no puedo darle esa informacion",
    r"no le puedo dar esa informacion",
    r"no puedo indicar informacion",
    r"no le puedo indicar informacion",
    r"no puedo entregar esa informacion",
    r"no puedo dar mayor informacion",
    r"no tenemos permitido hablar con terceros",
    r"informacion confidencial",
    r"es privada para el",
    r"no somos una empresa de cobranza",
]

r_incumplimiento_tercero = [
    r"debe ser por la deuda",
    r"sera por alguna deuda",
    r"pero ves por alguna deuda",
    r"pero es por alguna deuda",
    r"esta morosa",
    r"cancele la linea",
    r"cancele \d+",
    r"yo pague",
    r"yo cancele",
    r"nosotros pagamos",
    r"el pago la cuota",
    r"ya cancelamos la cuota",
    r"tiene dos cuotas atrasadas",
    r"esta al dia con los pagos",
    r"debe solamente un mes",
    r"por el tema de una tarjeta",
]

r_incumplimiento_titular_confirma = [
    r"(?:es usted(?:\s+(?:el|la)\s+(?:senor|senora|sr|sra))?(?:\s+[a-z]+){0,6}|hablo con\s+(?:el|la)\s+(?:senor|senora)\s+(?:[a-z]+\s+){1,5})\s+(?:a ver\s+)?si\b(?!\s+(?:pero|no|es\s+mi|con\s+(?:la|el|su)|o\s+sea|habla\s+con|soy\s+(?:la|el|su)|lo\s+que|esta\s+(?:en|trabajando)))",
    r"(?:si|alo)\s+con el\b",
    r"(?:si|alo)\s+con ella\b",
    r"\bsi soy yo\b",
    r"\bhabla el mismo\b",
    r"\bhabla ella misma\b",
]

r_incumplimiento_tercero_explicito = [
    r"\b(?:con su|con la|con el|soy la|soy el|habla con la|habla con el|hablo con la|hablo con el)\s+(?:mama|papa|madre|padre|esposa|esposo|marido|pareja|hijo|hija|hermano|hermana)\b",
    r"\bfalleci[oó]\b",
    r"\bno se encuentra\b",
    r"\bno esta\b",
]
