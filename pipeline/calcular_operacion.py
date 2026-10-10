import sqlite3
import json
import os
import pandas as pd
import numpy as np

DB_PATH = 'file:C:/Users/akros/Documents/Tok3m/database/TOKEM.db?mode=ro'
OUTPUT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'server', 'operacion_data.json')

def calcular_resumen_operativo():
    print("Iniciando cálculo operativo en modo READ-ONLY...")
    conn = sqlite3.connect(DB_PATH, uri=True)

    # 1. Agregación de GESTION
    q_ges = """
    SELECT 
        CAST(substr(cast(FECHA_GESTION as text), 1, 6) AS INTEGER) as ym,
        count(*) as total_gestiones,
        sum(case when COD_TIPO_CONTACTO = 'SC' then 1 else 0 end) as sin_contacto,
        sum(case when COD_TIPO_CONTACTO IN ('CD','CP','CI') then 1 else 0 end) as contacto_efectivo,
        sum(case when COD_TIPO_CONTACTO = 'CD' then 1 else 0 end) as contacto_directo,
        sum(case when COD_TIPO_CONTACTO = 'CP' then 1 else 0 end) as contacto_titular,
        sum(case when COD_TIPO_CONTACTO = 'CI' then 1 else 0 end) as contacto_tercero
    FROM GESTION
    WHERE FECHA_GESTION IS NOT NULL AND FECHA_GESTION > 0
    GROUP BY ym
    """
    df_ges = pd.read_sql_query(q_ges, conn)

    # 2. Agregación de GRABACIONES
    q_grab = """
    SELECT 
        CAST(substr(cast(FECHA_GESTION as text), 1, 6) AS INTEGER) as ym,
        count(*) as total_grabaciones
    FROM GRABACIONES
    WHERE FECHA_GESTION IS NOT NULL AND FECHA_GESTION > 0
    GROUP BY ym
    """
    df_grab = pd.read_sql_query(q_grab, conn)

    # 3. Agregación de TRANSCRIPCION
    q_trans = """
    SELECT 
        CAST(substr(cast(FECHA_GESTION as text), 1, 6) AS INTEGER) as ym,
        count(*) as total_transcripciones,
        sum(case when length(DURACION)=8 then cast(substr(DURACION,1,2) as int)*3600 + cast(substr(DURACION,4,2) as int)*60 + cast(substr(DURACION,7,2) as int) else 0 end) as duracion_audio_seg,
        sum(case when length(TIEMPO_TRANSCRIPCION)=8 then cast(substr(TIEMPO_TRANSCRIPCION,1,2) as int)*3600 + cast(substr(TIEMPO_TRANSCRIPCION,4,2) as int)*60 + cast(substr(TIEMPO_TRANSCRIPCION,7,2) as int) else 0 end) as tiempo_transcripcion_seg,
        sum(coalesce(CONTEO_PALABRAS, 0)) as total_palabras
    FROM TRANSCRIPCION
    WHERE FECHA_GESTION IS NOT NULL
    GROUP BY ym
    """
    df_trans = pd.read_sql_query(q_trans, conn)

    # 4. Agregación de TRANSCRIPCION_PROCESADA
    q_proc = """
    SELECT 
        CAST(substr(cast(YMD as text), 1, 6) AS INTEGER) as ym,
        count(*) as total_auditadas,
        avg(case when EVALUACION is not null then EVALUACION * 100 else null end) as calidad_promedio,
        sum(case when (INSULTO + RECLAMO + INCUMPLIMIENTO) > 0 then 1 else 0 end) as total_riesgo,
        sum(case when (CESANTE + SOBREENDEUDADO + ENFERMEDAD + DESCONOCE + SINIESTRO + FUERA_PAIS + OLVIDO + FALLECIDO + CATASTROFE + NO_QUIERE) > 0 then 1 else 0 end) as total_motivo
    FROM TRANSCRIPCION_PROCESADA
    WHERE YMD IS NOT NULL AND YMD > 0
    GROUP BY ym
    """
    df_proc = pd.read_sql_query(q_proc, conn)
    conn.close()

    # 5. Cruce y cálculo
    df_all = df_ges.merge(df_grab, on='ym', how='outer')
    df_all = df_all.merge(df_trans, on='ym', how='outer')
    df_all = df_all.merge(df_proc, on='ym', how='outer')
    df_all.fillna(0, inplace=True)

    df_all['anio'] = df_all['ym'].apply(lambda x: int(str(int(x))[:4]) if len(str(int(x))) >= 4 else 0)
    df_all['mes'] = df_all['ym'].apply(lambda x: int(str(int(x))[4:6]) if len(str(int(x))) >= 6 else 0)
    meses_nombres = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    df_all['mes_nombre'] = df_all['mes'].apply(lambda m: meses_nombres[int(m)] if 1 <= int(m) <= 12 else str(int(m)))
    df_all['periodo'] = df_all.apply(lambda r: f"{r['mes_nombre']} {int(r['anio'])}", axis=1)

    # Tasas y Ratios
    df_all['tasa_contactabilidad'] = np.where(df_all['total_gestiones'] > 0, (df_all['contacto_efectivo'] / df_all['total_gestiones']) * 100, 0.0).round(2)
    df_all['tasa_cobertura_transcripcion'] = np.where(df_all['contacto_efectivo'] > 0, (df_all['total_transcripciones'] / df_all['contacto_efectivo']) * 100, 0.0).round(2)
    df_all['duracion_audio_horas'] = (df_all['duracion_audio_seg'] / 3600.0).round(1)
    df_all['duracion_audio_prom_seg'] = np.where(df_all['total_transcripciones'] > 0, df_all['duracion_audio_seg'] / df_all['total_transcripciones'], 0.0).round(1)
    df_all['tiempo_transcripcion_prom_seg'] = np.where(df_all['total_transcripciones'] > 0, df_all['tiempo_transcripcion_seg'] / df_all['total_transcripciones'], 0.0).round(2)
    df_all['rtf_ratio'] = np.where(df_all['duracion_audio_seg'] > 0, (df_all['tiempo_transcripcion_seg'] / df_all['duracion_audio_seg']) * 100, 0.0).round(2)
    df_all['factor_aceleracion'] = np.where(df_all['tiempo_transcripcion_seg'] > 0, df_all['duracion_audio_seg'] / df_all['tiempo_transcripcion_seg'], 0.0).round(1)
    df_all['palabras_promedio'] = np.where(df_all['total_transcripciones'] > 0, df_all['total_palabras'] / df_all['total_transcripciones'], 0.0).round(1)
    df_all['ppm_promedio'] = np.where(df_all['duracion_audio_seg'] > 0, (df_all['total_palabras'] / df_all['duracion_audio_seg']) * 60, 0.0).round(1)
    df_all['tasa_cobertura_qa'] = np.where(df_all['total_transcripciones'] > 0, (df_all['total_auditadas'] / df_all['total_transcripciones']) * 100, 0.0).round(2)
    df_all['tasa_efectividad_global'] = np.where(df_all['total_gestiones'] > 0, (df_all['total_auditadas'] / df_all['total_gestiones']) * 100, 0.0).round(2)
    df_all['calidad_promedio'] = df_all['calidad_promedio'].round(2)
    df_all['porcentaje_riesgo'] = np.where(df_all['total_auditadas'] > 0, (df_all['total_riesgo'] / df_all['total_auditadas']) * 100, 0.0).round(2)
    df_all['porcentaje_motivo'] = np.where(df_all['total_auditadas'] > 0, (df_all['total_motivo'] / df_all['total_auditadas']) * 100, 0.0).round(2)

    df_all.sort_values('ym', ascending=False, inplace=True)
    registros = df_all.to_dict(orient='records')

    # Totales Globales
    tot_gestiones = int(df_all['total_gestiones'].sum())
    tot_contacto = int(df_all['contacto_efectivo'].sum())
    tot_grab = int(df_all['total_grabaciones'].sum())
    tot_trans = int(df_all['total_transcripciones'].sum())
    tot_aud = int(df_all['total_auditadas'].sum())
    tot_audio_seg = float(df_all['duracion_audio_seg'].sum())
    tot_trans_seg = float(df_all['tiempo_transcripcion_seg'].sum())
    tot_palabras = int(df_all['total_palabras'].sum())

    resumen_global = {
        "total_gestiones": tot_gestiones,
        "sin_contacto": int(df_all['sin_contacto'].sum()),
        "contacto_efectivo": tot_contacto,
        "contacto_directo": int(df_all['contacto_directo'].sum()),
        "contacto_titular": int(df_all['contacto_titular'].sum()),
        "contacto_tercero": int(df_all['contacto_tercero'].sum()),
        "tasa_contactabilidad": round((tot_contacto / max(1, tot_gestiones)) * 100, 2),
        "total_grabaciones": tot_grab,
        "total_transcripciones": tot_trans,
        "tasa_cobertura_transcripcion": round((tot_trans / max(1, tot_contacto)) * 100, 2),
        "total_auditadas": tot_aud,
        "tasa_cobertura_qa": round((tot_aud / max(1, tot_trans)) * 100, 2),
        "tasa_efectividad_global": round((tot_aud / max(1, tot_gestiones)) * 100, 2),
        "duracion_audio_horas": round(tot_audio_seg / 3600.0, 1),
        "duracion_audio_prom_seg": round(tot_audio_seg / max(1, tot_trans), 1),
        "tiempo_transcripcion_prom_seg": round(tot_trans_seg / max(1, tot_trans), 2),
        "rtf_ratio": round((tot_trans_seg / max(0.001, tot_audio_seg)) * 100, 2),
        "factor_aceleracion": round(tot_audio_seg / max(0.001, tot_trans_seg), 1),
        "total_palabras": tot_palabras,
        "palabras_promedio": round(tot_palabras / max(1, tot_trans), 1),
        "ppm_promedio": round((tot_palabras / max(0.001, tot_audio_seg)) * 60, 1),
        "calidad_promedio": round(float(df_all[df_all['calidad_promedio'] > 0]['calidad_promedio'].mean()), 2)
    }

    payload = {
        "resumen_global": resumen_global,
        "meses": registros
    }

    with open(OUTPUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    print(f"[OK] Archivo guardado con {len(registros)} periodos mensuales en {OUTPUT_PATH}")
    return payload

if __name__ == '__main__':
    calcular_resumen_operativo()
