
# ---------------------------------------------------------------------
# POLARIZACION
# ---------------------------------------------------------------------
palabras_positivas = [
    "excelente", "satisfacción", "amable", "tranquilo", "positivo", "contento", "agradable",
    "alegría", "optimismo", "satisfactorio", "genial", "beneficioso", "fortaleza", "esperanza",
    "logro", "éxito", "entusiasmo", "comprensión", "efectivo", "aprobado", "aceptado", "valorado",
    "confiado", "resuelto", "entendido", "tranquilidad", "mejora", "útil", "eficaz", "comprendido",
    "considerado", "amigable", "atento", "cooperación", "alivio", "gentil", "solidario", "respetuoso",
    "interesante", "fiable", "próspero", "digno", "favorable", "apoyo", "eficiencia", "sólido",
    "mejorado", "capaz", "conveniente", "fortalecido", "sostenible", "constructivo", "dedicación",
    "recuperación", "inspirador", "armónico", "sincero", "generoso", "crecimiento",
    "complementario", "sensible", "adecuado", "bienestar", "benefactor", "exitoso", "enriquecedor",
    "felicidad", "ganancia", "justo", "leal", "logrado"
]

palabras_negativas = [
    "malo", "terrible", "problema", "decepción", "difícil", "confusión", "irritante", "incumplido",
    "frustración", "estresante", "desesperado", "incapaz", "crítico", "dolor", "incómodo", "insatisfecho",
    "insatisfacción", "fallo", "deficiente", "dificultad", "fracaso", "crisis", "hostil", "pérdida", "error",
    "incertidumbre", "preocupación", "obstáculo", "negativo", "cansado", "inseguro", "infeliz",
    "desagradable", "agobio", "peligro", "daño", "falla", "conflictivo", "riesgo", "angustia", "resistencia",
    "agresión", "deterioro", "irresponsable", "culpa", "reproche", "decepcionado", "rechazo", "irritación",
    "crítica", "hostilidad", "oposición", "inaceptable", "molesto", "impuntual", "perjudicial", "insoportable",
    "vulnerable", "conflicto", "caos", "ruina", "enfermo", "intolerable", "turbulento", "fracasado",
    "desequilibrio", "amenaza", "declive", "impedimento", "agobiante", "abatido", "derrota", "desalentador",
    "frágil", "desamparo", "dañado", "sufrimiento", "tóxico", "tristeza", "decadente", "sacrificio",
    "reclamo", "destrucción", "desgaste", "agotado", "dificultoso", "perjudicado", "tenso", "extenuado",
    "incumplimiento", "frustrante", "desventaja", "renuente", "impotencia"
]

# ---------------------------------------------------------------------
# ANALISIS DE RIESGO
# ---------------------------------------------------------------------

r_groserias = [
    "hueo", "hueones", "mamahueo", "hueon", "huea", "huean", "hueando", "hueado", "concha",
    "chucha", "chuchado", "weon", "weona", "wea", "wear", "weas", "weamoo", "culiao",
    "culiados", "tonta", "tonto", "tonteras", "tontera", "vieja", "viejo", "viejas",
    "viejos", "puta", "putas"
]

r_reclamos =[
    "aburra", "aburrada", "aburrado", "aburramos", "aburran", "aburrase", "aburre",
    "aburremos", "aburren", "aburrense", "aburrente", "aburres", "aburri", "aburria",
    "aburriame", "aburrida", "aburridisimo", "aburrido", "aburridor", "aburridos",
    "aburriendo", "aburrieron", "aburrimiento", "aburrio", "aburrir", "aburrirme",
    "aburro", "reaburrar", "reclam", "reclama", "reclamaba", "reclamacion",
    "reclamada", "reclamado", "reclamados", "reclamamiento", "reclaman", "reclamando",
    "reclamante", "reclamar", "reclamarlo", "reclamarme", "reclame", "reclamo",
    "reclamos", "saburre", "sernac", "serna"
]

r_equivocados = [
    "equivocado", "equivocada", "equivocacion", "equivocados", "equivocamos",
    "equivocan", "equivocarte", "equivocas", "equivocen"
]

# ---------------------------------------------------------------------
# ANALISIS DE CALIDAD
# ---------------------------------------------------------------------

k_saludo = ["buenas","buenos","buen","dia","dias","tardes","buenafia","buena tarde"]

k_titular = ["hablo con","con la señora","con el señor","con la senora","con el senor",
               "me comunico con","usted es","hablar con","me puede comunicar con",
               "en este numero encuentro","me comunica con","me comunicaria","se encuentra disponible"]

k_familiar = ["familiar","familia","hijo","hija","hermano","hermana","papa","mama","padre","madre",
               "primo","prima","tia","tio","abuelo","abuela","esposa","esposo"]

k_presentacion = ["mi nombre","le habla","le saluda","habla con","le hablo","yo soy","por aca","soy",
               "y nombre es","habla","pablan","hablan para aca","le hable","le hablas","le hablan",
               "le alo","la bela","me nombramos","esta hablando con","le agarre","ejecutiva de",
               "ejecutivo de"]

k_cordialidad = ["como esta?","como esta","que tal?","que tal","como le va?","como le va",
               "como se encuentra","se encuentre","como estan","como te va","como estamos",
               "como te ves","como se encuentran"]

k_recado = ["recado","dejar un recado","le pueda indicar que","podria indicarle","dejar un numero"]

k_empresa = ["andes","ande","caja","cajalosano","casa los antes","cajalujandes","cajal","cajalos",
               "cajalofanes","cajos","banco","banco estado","estado","itau","privilege","corona"]

k_encargo = ['invercard','inver','invercar','invercat','invercaras','invertar','invertidas','inverter',
               'inverca','imbracar','ibercar','intercar','invertira','indercar','indica','invert','unvercar',
               'invercal','simbercar','invercad','invertir','indecas','invertac','inbrecar','lumbergat',
               'invecar','ipercar','hipercar','invertas','invertcar','inmercar','invercan','invescar',
               'invertra','intercarros','por empresa','por encargo','indercat','invercas','por empresas',
               'invertcat','invercam','sin embarcar','invercac','timbercar','simbercara','forinberca','car',
               'invercap','inversar','invercamp','corimberca','invercon','envercar','colimber',
               'empresa de inversion','indagadas','inbergantes','invercaos','inversas','imbarcantes',
               'kimberly carp','invergar','intercambios','invertad','inverga','indercard','sinvercar',
               'invertencia','vercar','inverso','polimercar','porinvercar','indercart','card','intercal']

k_grabado = ["siendo grabada","grabada","grabacion","por su seguridad","esta siendo","esta llamada","este llamado"]

k_informacion = ["pesos","mil","una deuda de","cuota de","cuotas de","deuda total de","$","un total de","monto de",
               "cuota pendiente de","la deuda es de","una mora vigente de","deuda total es de","al credito de",
               "credito que mantiene por","credito de","un saldo de","cota de","total que mantiene por",
               "por un valor de"]

k_motivo = ["motivo no","cesante","sin trabajo","no tengo plata","sin dinero","no puedo","no quiero",
               "extranjero","fuera del pais","licencia","cual es el motivo"]

k_oferta = ["descuento","oferta","reordenamiento","renegociar","reordenar","una alternativa",
               "alternativas","alternativa","reprogramacion"]

k_canales = [".com","direccion","sucursal","toku","correo electronico","llamar al","comunicar con nosotros","whatsapp"]

k_copa = ["ire","pagare","voy a pagar","voy a ir","agenda","agendada","agendado","agendamiento","agendando",
               "agendar","agendaran","agende","agendaria","agendarle","agendarla","agendecita","agender","agendo",
               "agendole","durante el dia","lunes","martes","miercoles","jueves","viernes","sabado","voy mañana",
               "voy manana","voy a cancelar","a mas tardar mañana","a mas tardar manana","proxima semana",
               "la otra semana","hoy voy","voy hoy","el dia de hoy","tomare la oferta","yo tomara la oferta"]

k_dudas = ["duda","dudas","consultas","alguna consulta"]

k_cierre = ["excelente dia","que este bien","hasta luego","buen dia","buenos dias","buena tarde","buenas tardes","vaya bien"]

# ---------------------------------------------------------------------
# ANALISIS DE EMOCIONES
# ---------------------------------------------------------------------

e_triste = ["decepcionado","triste","abandonado","derrotado","sin esperanzas","desanimado",
               "desesperado","desmotivado","abatido","frustrado","nostalgia","soledad","deprimido",
               "abandono","agotado","depresión","desempleado","dolor","desgraciado","muerte","vacío","perdido"]

e_miedo = ["asustado","temeroso","angustiado","paranoico","estresado","ansioso","aterrorizado",
               "pánico","desconfiado","accidente","amenaza","siniestro","suicidio","vulnerable","inseguridad","miedo"]
   
e_enojo = ["enojado","furioso","frustrado","indignado","molesto","irritado","exasperado","colérico",
               "resentido","rabioso","cansado","ira","venganza","rabia","gritar","furia","huevon"]

e_alivio = ["aliviado","aliviar","tranquilo","relajado","liberado","reconfortado","sereno","calmado"]

e_preocupacion = ["preocupado","preocupada","preocupes","confundido","inseguro","preocupa","nervioso"]

# ---------------------------------------------------------------------
# ANALISIS MOTIVOS DE NO PAGO
# ---------------------------------------------------------------------

m_cesante = ["cesante","sin trabajo","sin pega","desempleado","parado","desocupado","despedido","suspendido"]

m_sobreendeudado = ["endeudado","tarjetas","préstamo","hipoteca","quiebra","estrés"]

m_enfermo = ["enfermedad","enfermo","hospital","tratamiento","diagnóstico","cirugía","rehabilitación"]

m_desconoce = ["desconoce","malentendido","confundido","equivocación"]

m_siniestro = ["siniestro","accidente","desastre","terremoto","inundación","incendio"]

m_fuerapais = ["extranjero","exterior","fuera del pais","ausencia","lejos"]

m_olvido = ["olvido","despiste","descuido","pasó por alto"]

m_fallecido = ["fallecimiento","muerte","deceso","defunción"]

m_noquiere = ["no quiero pagar","no voy a pagar","no pagaré","me niego a pagar","decidí no pagar"]

m_catastrofe = ["catástrofe","tormenta","huracán","tornado","evacuación","refugio"]
