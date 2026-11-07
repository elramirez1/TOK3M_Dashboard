#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de Auditoría IA Avanzada con Qwen 2.5 local (Ollama)
Salida completa: Resumen Ejecutivo, Taxonomía Estricta TOK3M, Bloque de Negociación,
Checklist Objetivo de Calidad con Citas Textuales, Compliance y Justificación Pedagógica.
Acceso a SQLite en modo READ-ONLY estricto.
"""

import sys
import time
import json
import sqlite3
import urllib.request
import urllib.error

sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)

DB_PATH = 'file:C:/Users/akros/Documents/Tok3m/database/TOKEM.db?mode=ro'
OLLAMA_URL = 'http://localhost:11434/api/chat'
MODEL_NAME = 'qwen2.5:7b'

SYSTEM_PROMPT = """Eres el Auditor Principal de Calidad y Speech Analytics para centros de cobranza telefónica en Chile.
Tu tarea es auditar de forma 100% objetiva la transcripción de una llamada entre un gestor de cobranza y un cliente/tercero.

Debes responder ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin introducciones ni bloques de código markdown tipo ```json.

El esquema JSON requerido es:
{
  "resumen_ejecutivo": "Resumen claro de 20 a 30 palabras explicando: motivo de contacto, postura/situación del cliente y desenlace de la llamada.",
  
  "motivo_no_pago": {
    "categoria": "Debe ser EXACTAMENTE UNA de estas opciones: CESANTE | SOBREENDEUDADO | ENFERMEDAD | DESCONOCE | SINIESTRO | FUERA_PAIS | OLVIDO | FALLECIDO | NO_QUIERE | YA_PAGO | SIN_OBJECION",
    "detalle_submotivo": "Explicación breve de lo que dijo el cliente respecto al motivo de atraso o si no presentó objeción.",
    "evidencia_cita": "Cita textual breve de la transcripción donde el cliente menciona su situación o 'No aplica'."
  },

  "negociacion_y_acuerdo": {
    "estado_acuerdo": "Debe ser EXACTAMENTE UNO de estos: COMPROMISO_FIRME | COMPROMISO_CONDICIONAL | NEGOCIACION_ABIERTA | SIN_ACUERDO",
    "fecha_compromiso": "Fecha pactada en formato YYYY-MM-DD o día mencionado (ej: 'el 15', 'este viernes') o 'No aplica'",
    "monto_comprometido": "Monto acordado en pesos, 'Total cuota', 'Pago parcial' o 'No aplica'",
    "canal_pago": "Canal acordado (ej: Portal Web, Servipag, Transferencia, Sucursal, o 'No especificado')",
    "postura_cliente": "Colaboradora / Evasiva / Agresiva / Indecisa / Sin fondos"
  },

  "auditoria_calidad_objetiva": {
    "nota_final_porcentaje": 85.0,
    "puntos_obtenidos": 6,
    "puntos_maximos": 7,
    "checklist_items": {
      "saludo_y_presentacion": {
        "cumple": true,
        "evaluacion": "Saluda cordialmente e indica su nombre",
        "cita": "Frase textual o motivo de reprobación"
      },
      "identificacion_interlocutor": {
        "cumple": true,
        "evaluacion": "Verifica titularidad o identifica parentesco si es tercero",
        "cita": "Frase textual"
      },
      "aviso_llamada_grabada": {
        "cumple": false,
        "evaluacion": "Informa expresamente que la llamada es grabada por seguridad o respaldo",
        "cita": "Frase textual o 'Omite aviso normativo'"
      },
      "informacion_deuda_y_empresa": {
        "cumple": true,
        "evaluacion": "Indica empresa mandante y/o monto adeudado (NUNCA dar montos a terceros por Ley de Privacidad)",
        "cita": "Frase textual"
      },
      "indagacion_motivo_no_pago": {
        "cumple": true,
        "evaluacion": "Consulta respetuosamente la causa del atraso o escucha activamente la objeción",
        "cita": "Frase textual"
      },
      "oferta_y_canales_pago": {
        "cumple": true,
        "evaluacion": "Ofrece alternativas de solución, convenios, descuentos o explica canales habilitados",
        "cita": "Frase textual"
      },
      "cierre_formal_y_compromiso": {
        "cumple": true,
        "evaluacion": "Intenta concretar compromiso de pago con fecha y realiza despedida cordial",
        "cita": "Frase textual"
      }
    },
    "items_fallados": ["Lista de los nombres de los ítems en los que no cumplió"]
  },

  "compliance_y_riesgo": {
    "infraccion_ley_cobranza": false,
    "tipo_riesgo_detectado": "Ninguno | Reclamo Sernac | Agresividad Gestor | Insulto Cliente | Revelacion Datos a Tercero",
    "observacion_compliance": "Evaluación breve de apego a la ley de cobranzas extrajudiciales en Chile."
  },

  "justificacion_ia": "Análisis pedagógico y detallado explicando por qué se asignó esa nota final, destacando los aciertos del gestor y las oportunidades de mejora específicas para su coaching."
}"""

def consultar_ollama_auditoria(transcripcion):
    prompt_usuario = f"Transcripción de la llamada a auditar:\n\"\"\"\n{transcripcion}\n\"\"\"\n\nRealiza la auditoría exhaustiva y entrega el JSON:"
    
    payload = {
        "model": MODEL_NAME,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt_usuario}
        ],
        "format": "json",
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_ctx": 4096
        }
    }
    
    data_bytes = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(OLLAMA_URL, data=data_bytes, headers={'Content-Type': 'application/json'})
    
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            t1 = time.time()
            res_json = json.loads(resp.read().decode('utf-8'))
            contenido = res_json.get('message', {}).get('content', '{}')
            eval_count = res_json.get('eval_count', 0)
            eval_duration = res_json.get('eval_duration', 1) / 1e9
            tok_per_sec = eval_count / max(0.001, eval_duration)
            
            return {
                "datos": json.loads(contenido),
                "tiempo_total_seg": round(t1 - t0, 2),
                "tokens": eval_count,
                "velocidad_tokens_seg": round(tok_per_sec, 1)
            }
    except Exception as e:
        return {"error": str(e), "tiempo_total_seg": round(time.time() - t0, 2)}

def main():
    print("=" * 80)
    print(f"🏛️ AUDITORÍA DE CALIDAD OBJETIVA TOK3M - MOTOR IA LOCAL ({MODEL_NAME})")
    print("=" * 80)
    
    try:
        conn = sqlite3.connect(DB_PATH, uri=True)
        cur = conn.cursor()
        
        # 3 llamadas representativas distintas
        query = """
        SELECT rowid, FECHA_GESTION, TELEFONO, DURACION, TRANSCRIPCION
        FROM TRANSCRIPCION
        WHERE TRANSCRIPCION IS NOT NULL 
          AND length(TRANSCRIPCION) BETWEEN 300 AND 1800
        ORDER BY rowid DESC
        LIMIT 3
        """
        cur.execute(query)
        llamadas = cur.fetchall()
        conn.close()
    except Exception as e:
        print(f"❌ Error leyendo SQLite: {e}")
        return

    if not llamadas:
        print("⚠️ No se encontraron llamadas para auditar.")
        return

    for idx, row in enumerate(llamadas, 1):
        row_id, fecha, tel, duracion, texto = row
        print(f"\n{'='*80}")
        print(f"📞 CASO #{idx} | ID: {row_id} | Fecha: {fecha} | Tel: {tel} | Duración audio: {duracion}")
        print(f"{'='*80}")
        print(f"💬 Fragmento transcripción:\n\"{texto[:150]}...\"\n")
        print("⏳ Ejecutando auditoría objetiva en GPU RTX 3050...")
        
        resultado = consultar_ollama_auditoria(texto)
        
        if "error" in resultado:
            print(f"❌ Error: {resultado['error']}")
            continue
            
        t_seg = resultado["tiempo_total_seg"]
        v_tok = resultado["velocidad_tokens_seg"]
        d = resultado["datos"]
        
        motivo = d.get("motivo_no_pago", {})
        negoc = d.get("negociacion_y_acuerdo", {})
        audit = d.get("auditoria_calidad_objetiva", {})
        comp = d.get("compliance_y_riesgo", {})
        chk = audit.get("checklist_items", {})
        
        print(f"\n⏱️ Inferencia: {t_seg}s ({v_tok} tok/s) | Tokens generados: {resultado['tokens']}")
        print("\n" + "─"*80)
        print("1. 📝 RESUMEN EJECUTIVO:")
        print(f"   {d.get('resumen_ejecutivo', 'N/A')}")
        
        print("\n" + "─"*80)
        print("2. 🎯 MOTIVO DE NO PAGO (TAXONOMÍA ESTRICTA TOK3M):")
        print(f"   • Categoría Oficial : [{motivo.get('categoria', 'N/A')}]")
        print(f"   • Detalle           : {motivo.get('detalle_submotivo', 'N/A')}")
        print(f"   • Evidencia Cita    : \"{motivo.get('evidencia_cita', 'N/A')}\"")
        
        print("\n" + "─"*80)
        print("3. 🤝 NEGOCIACIÓN Y ACUERDO DE PAGO:")
        print(f"   • Estado Acuerdo    : [{negoc.get('estado_acuerdo', 'N/A')}]")
        print(f"   • Fecha Compromiso  : {negoc.get('fecha_compromiso', 'N/A')}")
        print(f"   • Monto Acordado    : {negoc.get('monto_comprometido', 'N/A')}")
        print(f"   • Canal de Pago     : {negoc.get('canal_pago', 'N/A')}")
        print(f"   • Postura Cliente   : {negoc.get('postura_cliente', 'N/A')}")
        
        print("\n" + "─"*80)
        print(f"4. 🏆 PAUTA DE CALIDAD OBJETIVA (CHECKLIST 7 ÍTEMS):")
        nota_pct = audit.get('nota_final_porcentaje', 0)
        pts_ob = audit.get('puntos_obtenidos', 0)
        pts_mx = audit.get('puntos_maximos', 7)
        print(f"   NOTA FINAL: {nota_pct}% ({pts_ob} / {pts_mx} pts)")
        print("   Detalle de Ítems Evaluados:")
        for k, v in chk.items():
            icon = "✅" if v.get("cumple") else "❌"
            nombre = k.replace("_", " ").upper()
            cita = v.get("cita", "")
            print(f"     {icon} {nombre:30}: {v.get('evaluacion', '')}")
            if cita:
                print(f"        └─ Evidencia: \"{cita}\"")
        if audit.get("items_fallados"):
            print(f"   ⚠️ Ítems Reprobados: {', '.join(audit.get('items_fallados', []))}")
            
        print("\n" + "─"*80)
        print("5. ⚖️ COMPLIANCE Y RIESGO LEGAL (SERNAC / LEY DE COBRANZAS):")
        print(f"   • Infracción a la Ley : {'⚠️ SÍ' if comp.get('infraccion_ley_cobranza') else '✅ NO'}")
        print(f"   • Nivel de Riesgo     : [{comp.get('tipo_riesgo_detectado', 'Ninguno')}]")
        print(f"   • Observación Legal   : {comp.get('observacion_compliance', 'N/A')}")
        
        print("\n" + "─"*80)
        print("6. 💡 JUSTIFICACIÓN IA & PLAN DE COACHING:")
        print(f"   {d.get('justificacion_ia', 'N/A')}")
        print("─"*80)

if __name__ == "__main__":
    main()
