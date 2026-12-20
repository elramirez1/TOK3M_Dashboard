#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TOK3M Capa 2 — Clasificador ML Liviano en CPU (Zero GPU)
Entrena modelos rápidos scikit-learn (TF-IDF + LogisticRegression) usando:
  1. Etiquetas gold de cobranza (CODIGO_CONTACTO validado con Capa 1 determinista) -> ML_ACUERDO
  2. Consenso limpio de motivos reales en español chileno -> ML_MOTIVO
  3. Consenso limpio de riesgo/tensión verbal -> ML_RIESGO

Velocidad esperada: ~1.500 a 3.000 llamadas/segundo en CPU (i5-14400F).
Permite filtrar qué casos ambiguos o discrepantes escalan a Capa 3 (LLM Ollama).
"""

import os
import re
import time
import sqlite3
import unicodedata
import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, f1_score

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(SCRIPT_DIR, "models_cpu")
MODEL_PATH = os.path.join(MODEL_DIR, "tok3m_ml_capa2.joblib")
DB_PATH = r"C:\Users\akros\Documents\Tok3m\database\TOKEM.db"

try:
    import diccionarios as dvar
except ImportError:
    from pipeline import diccionarios as dvar


def normalizar_texto(t):
    if not isinstance(t, str):
        return ""
    t = unicodedata.normalize("NFKD", t)
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = t.lower()
    t = re.sub(r"[^a-z0-9\s\.\$]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def _compile_union(kws):
    parts = []
    for kw in kws:
        if not kw:
            continue
        k = normalizar_texto(kw)
        if not k:
            continue
        if k.startswith(".") or k == "$":
            parts.append(re.escape(k))
        else:
            parts.append(rf"\b{re.escape(k)}\b")
    return re.compile("|".join(parts)) if parts else None


def entrenar_modelos_cpu(db_path=DB_PATH, max_muestra=45000, verbose=True):
    """
    Entrena los 3 clasificadores livianos en CPU sobre muestras limpias de TOKEM.db
    y guarda el bundle en models_cpu/tok3m_ml_capa2.joblib.
    """
    t0 = time.perf_counter()
    os.makedirs(MODEL_DIR, exist_ok=True)

    # Lectura segura en modo solo lectura para no bloquear procesos activos
    uri = f"file:///{db_path.replace(os.sep, '/')}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=30.0)

    # Muestreo balanceado reciente (2025-2026) con texto sustantivo (>60 chars)
    query = f"""
        SELECT CODIGO_CONTACTO, DURACION, TRANSCRIPCION
        FROM TRANSCRIPCION
        WHERE FECHA_GESTION >= 20250601
          AND CODIGO_CONTACTO IN ('CP', 'CD', 'CI')
          AND TRANSCRIPCION IS NOT NULL
          AND length(trim(TRANSCRIPCION)) >= 60
        ORDER BY rowid DESC
        LIMIT {int(max_muestra)}
    """
    df = pd.read_sql_query(query, conn)
    conn.close()

    if verbose:
        print(f"[Capa 2 ML] Registros leídos para entrenamiento: {len(df):,}")

    df["txt"] = df["TRANSCRIPCION"].apply(normalizar_texto)
    df = df[df["txt"].str.len() >= 40].reset_index(drop=True)

    # --- 1. MODELO ML_ACUERDO (COMPROMISO vs SIN_ACUERDO vs TERCERO_RECADO) ---
    # Limpieza weak-supervision: eliminamos falsos CP obvios para que el modelo aprenda acuerdos genuinos
    pat_copa_fuerte = _compile_union(dvar.k_copa_directo + dvar.k_copa_temporal)
    pat_tercero = _compile_union(dvar.k_familiar + dvar.k_recado)
    pat_no_acuerdo = _compile_union(dvar.k_copa_exclusion)

    def label_acuerdo(row):
        cod = row["CODIGO_CONTACTO"]
        txt = row["txt"]
        has_copa = bool(pat_copa_fuerte.search(txt)) if pat_copa_fuerte else False
        has_neg = bool(pat_no_acuerdo.search(txt)) if pat_no_acuerdo else False
        has_terc = bool(pat_tercero.search(txt)) if pat_tercero else False
        if cod == "CI":
            return "TERCERO_RECADO" if (has_terc or len(txt) >= 80) else None
        if cod == "CP":
            if has_copa and not has_neg:
                return "COMPROMISO"
            return None  # omitir CP ambiguos del entrenamiento para no ensuciar frontera
        if cod == "CD":
            if not has_copa or has_neg:
                return "SIN_ACUERDO"
            return None
        return None

    df["y_acuerdo"] = df.apply(label_acuerdo, axis=1)
    df_ac = df[df["y_acuerdo"].notna()].copy()

    # Balancear techo por clase para entrenar rápido y sin sesgo extremo
    dfs_bal = []
    for cls_name, grp in df_ac.groupby("y_acuerdo"):
        dfs_bal.append(grp.sample(n=min(len(grp), 10000), random_state=42))
    df_ac = pd.concat(dfs_bal, ignore_index=True)

    X_tr, X_te, y_tr, y_te = train_test_split(
        df_ac["txt"], df_ac["y_acuerdo"], test_size=0.15, random_state=42, stratify=df_ac["y_acuerdo"]
    )
    pipe_acuerdo = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=18000, min_df=3, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=300, C=1.5, class_weight="balanced"))
    ])
    pipe_acuerdo.fit(X_tr, y_tr)
    preds_ac = pipe_acuerdo.predict(X_te)
    acc_ac = accuracy_score(y_te, preds_ac)
    f1_ac = f1_score(y_te, preds_ac, average="macro")

    if verbose:
        print(f"[Capa 2 ML] Modelo ACUERDO entrenado ({len(df_ac):,} filas) -> Accuracy: {acc_ac*100:.1f}% | Macro-F1: {f1_ac*100:.1f}%")

    # --- 2. MODELO ML_MOTIVO (Clasificación multiclase de motivo principal de no pago) ---
    motivos_pats = [
        ("CESANTE", _compile_union(dvar.m_cesante)),
        ("ILIQUIDEZ", _compile_union(getattr(dvar, "m_iliquidez", []))),
        ("ENFERMEDAD", _compile_union(dvar.m_enfermo)),
        ("SOBREENDEUDADO", _compile_union(dvar.m_sobreendeudado)),
        ("NO_QUIERE", _compile_union(dvar.m_noquiere)),
        ("YA_PAGO", _compile_union(["ya pague", "ya cancele", "pague ayer", "pague hoy", "esta pagado", "esta pagada", "ya transferi"])),
        ("OLVIDO", _compile_union(dvar.m_olvido)),
        ("DESCONOCE", _compile_union(dvar.m_desconoce)),
        ("FUERA_PAIS", _compile_union(dvar.m_fuerapais)),
    ]

    def label_motivo(txt):
        for nombre, pat in motivos_pats:
            if pat and pat.search(txt):
                return nombre
        return "SIN_OBJECION"

    df["y_motivo"] = df["txt"].apply(label_motivo)
    # Quedarse con clases que tengan al menos 25 ejemplos
    vc_m = df["y_motivo"].value_counts()
    clases_ok = vc_m[vc_m >= 25].index.tolist()
    df_mot = df[df["y_motivo"].isin(clases_ok)].copy()

    dfs_mbal = []
    for cls_name, grp in df_mot.groupby("y_motivo"):
        cap = 8000 if cls_name == "SIN_OBJECION" else 5000
        dfs_mbal.append(grp.sample(n=min(len(grp), cap), random_state=42))
    df_mot = pd.concat(dfs_mbal, ignore_index=True)

    Xm_tr, Xm_te, ym_tr, ym_te = train_test_split(
        df_mot["txt"], df_mot["y_motivo"], test_size=0.15, random_state=42, stratify=df_mot["y_motivo"]
    )
    pipe_motivo = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=16000, min_df=3, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=300, C=2.0, class_weight="balanced"))
    ])
    pipe_motivo.fit(Xm_tr, ym_tr)
    preds_m = pipe_motivo.predict(Xm_te)
    acc_m = accuracy_score(ym_te, preds_m)
    f1_m = f1_score(ym_te, preds_m, average="macro")

    if verbose:
        print(f"[Capa 2 ML] Modelo MOTIVO entrenado ({len(df_mot):,} filas, {len(clases_ok)} clases) -> Accuracy: {acc_m*100:.1f}% | Macro-F1: {f1_m*100:.1f}%")

    # --- 3. MODELO ML_RIESGO (Detección contextual de tensión/reclamo/insulto/equivocado) ---
    pat_riesgo_recl = _compile_union(dvar.r_reclamos)
    pat_riesgo_gros = _compile_union(dvar.r_groserias)
    pat_riesgo_eq = _compile_union(dvar.r_equivocados)

    def label_riesgo(txt):
        if pat_riesgo_gros and pat_riesgo_gros.search(txt):
            return "INSULTO_AGRESION"
        if pat_riesgo_recl and pat_riesgo_recl.search(txt):
            return "RECLAMO_ACOSO"
        if pat_riesgo_eq and pat_riesgo_eq.search(txt):
            return "EQUIVOCADO"
        return "NORMAL"

    df["y_riesgo"] = df["txt"].apply(label_riesgo)
    vc_r = df["y_riesgo"].value_counts()
    clases_r_ok = vc_r[vc_r >= 20].index.tolist()
    df_rie = df[df["y_riesgo"].isin(clases_r_ok)].copy()

    dfs_rbal = []
    for cls_name, grp in df_rie.groupby("y_riesgo"):
        cap = 8000 if cls_name == "NORMAL" else 5000
        dfs_rbal.append(grp.sample(n=min(len(grp), cap), random_state=42))
    df_rie = pd.concat(dfs_rbal, ignore_index=True)

    Xr_tr, Xr_te, yr_tr, yr_te = train_test_split(
        df_rie["txt"], df_rie["y_riesgo"], test_size=0.15, random_state=42, stratify=df_rie["y_riesgo"]
    )
    pipe_riesgo = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=14000, min_df=3, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=300, C=2.0, class_weight="balanced"))
    ])
    pipe_riesgo.fit(Xr_tr, yr_tr)
    preds_r = pipe_riesgo.predict(Xr_te)
    acc_r = accuracy_score(yr_te, preds_r)
    f1_r = f1_score(yr_te, preds_r, average="macro")

    if verbose:
        print(f"[Capa 2 ML] Modelo RIESGO entrenado ({len(df_rie):,} filas, {len(clases_r_ok)} clases) -> Accuracy: {acc_r*100:.1f}% | Macro-F1: {f1_r*100:.1f}%")

    # --- 4. MODELO ML_POSTURA (COLABORADORA vs TENSA vs EVASIVA vs NEUTRA) ---
    # Combina etiquetas reales de Qwen (TRANSCRIPCION_IA.postura_cliente) + consenso conductual limpio
    pipe_postura = None
    acc_p, f1_p, n_pos_train = 0.0, 0.0, 0
    try:
        conn_ia = sqlite3.connect(uri, uri=True, timeout=30.0)
        df_ia = pd.read_sql_query("""
            SELECT t.TRANSCRIPCION, ia.postura_cliente, ia.tipo_riesgo
            FROM TRANSCRIPCION_IA ia
            JOIN TRANSCRIPCION t ON t.rowid = ia.rowid_transcripcion
            WHERE t.TRANSCRIPCION IS NOT NULL AND length(trim(t.TRANSCRIPCION)) >= 40
        """, conn_ia)
        conn_ia.close()
    except Exception:
        df_ia = pd.DataFrame(columns=["TRANSCRIPCION", "postura_cliente", "tipo_riesgo"])

    def map_ia_postura(row):
        p = normalizar_texto(str(row.get("postura_cliente") or ""))
        r = normalizar_texto(str(row.get("tipo_riesgo") or ""))
        if "agresiv" in p or ("riesgo" in r and "ninguno" not in r and "bajo" not in r):
            return "TENSA"
        if "evasiv" in p:
            return "EVASIVA"
        if "colaborador" in p:
            return "COLABORADORA"
        if "indecis" in p or "no determinado" in p or "sin objecion" in p or "indiferente" in p:
            return "NEUTRA"
        return None

    rows_pos = []
    if len(df_ia) > 0:
        df_ia["txt"] = df_ia["TRANSCRIPCION"].apply(normalizar_texto)
        df_ia["y_postura"] = df_ia.apply(map_ia_postura, axis=1)
        df_ia_ok = df_ia[df_ia["y_postura"].notna() & (df_ia["txt"].str.len() >= 30)][["txt", "y_postura"]]
        rows_pos.append(df_ia_ok)

    # Reforzar TENSA y EVASIVA con consenso limpio de Capa 1 sobre muestra general (ya que Agresiva/Evasiva son minoritarias en IA)
    pat_pos_tensa = _compile_union(
        dvar.e_enojo + getattr(dvar, "e_saturacion", []) + dvar.r_reclamos + dvar.r_groserias
    )
    pat_pos_evas = _compile_union(getattr(dvar, "e_evasion", []))
    pat_pos_colab = _compile_union(getattr(dvar, "e_colaboracion", []) + dvar.k_copa_directo)

    def weak_postura(row):
        if row["CODIGO_CONTACTO"] == "CI":
            return None
        txt = row["txt"]
        if pat_pos_tensa and pat_pos_tensa.search(txt):
            return "TENSA"
        if pat_pos_evas and pat_pos_evas.search(txt):
            return "EVASIVA"
        if row["CODIGO_CONTACTO"] == "CP" and pat_pos_colab and pat_pos_colab.search(txt):
            return "COLABORADORA"
        return None

    df_weak = df.copy()
    df_weak["y_postura"] = df_weak.apply(weak_postura, axis=1)
    df_weak_ok = df_weak[df_weak["y_postura"].isin(["TENSA", "EVASIVA", "COLABORADORA"])][["txt", "y_postura"]]
    rows_pos.append(df_weak_ok)

    df_pos = pd.concat(rows_pos, ignore_index=True) if rows_pos else pd.DataFrame(columns=["txt", "y_postura"])
    vc_p = df_pos["y_postura"].value_counts() if len(df_pos) > 0 else pd.Series(dtype=int)
    clases_p_ok = vc_p[vc_p >= 30].index.tolist()
    df_pos = df_pos[df_pos["y_postura"].isin(clases_p_ok)].copy()

    if len(clases_p_ok) >= 2 and len(df_pos) >= 100:
        dfs_pbal = []
        for cls_name, grp in df_pos.groupby("y_postura"):
            cap = 4500 if cls_name in ("NEUTRA", "COLABORADORA") else 3500
            dfs_pbal.append(grp.sample(n=min(len(grp), cap), random_state=42))
        df_pos = pd.concat(dfs_pbal, ignore_index=True)
        n_pos_train = len(df_pos)
        Xp_tr, Xp_te, yp_tr, yp_te = train_test_split(
            df_pos["txt"], df_pos["y_postura"], test_size=0.15, random_state=42, stratify=df_pos["y_postura"]
        )
        pipe_postura = Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=16000, min_df=3, sublinear_tf=True)),
            ("clf", LogisticRegression(max_iter=350, C=1.6, class_weight="balanced"))
        ])
        pipe_postura.fit(Xp_tr, yp_tr)
        preds_p = pipe_postura.predict(Xp_te)
        acc_p = accuracy_score(yp_te, preds_p)
        f1_p = f1_score(yp_te, preds_p, average="macro")
        if verbose:
            print(f"[Capa 2 ML] Modelo POSTURA entrenado ({n_pos_train:,} filas, {len(clases_p_ok)} clases) -> Accuracy: {acc_p*100:.1f}% | Macro-F1: {f1_p*100:.1f}%")

    bundle = {
        "version": "2.5.0-CPU-ML",
        "trained_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "pipe_acuerdo": pipe_acuerdo,
        "pipe_motivo": pipe_motivo,
        "pipe_riesgo": pipe_riesgo,
        "pipe_postura": pipe_postura,
        "metrics": {
            "acuerdo": {"accuracy": round(acc_ac, 4), "macro_f1": round(f1_ac, 4), "n_train": len(df_ac)},
            "motivo": {"accuracy": round(acc_m, 4), "macro_f1": round(f1_m, 4), "n_train": len(df_mot)},
            "riesgo": {"accuracy": round(acc_r, 4), "macro_f1": round(f1_r, 4), "n_train": len(df_rie)},
            "postura": {"accuracy": round(acc_p, 4), "macro_f1": round(f1_p, 4), "n_train": n_pos_train},
        }
    }
    joblib.dump(bundle, MODEL_PATH, compress=3)
    dt = time.perf_counter() - t0
    if verbose:
        size_mb = os.path.getsize(MODEL_PATH) / (1024 * 1024)
        print(f"[Capa 2 ML] Bundle guardado en {MODEL_PATH} ({size_mb:.2f} MB) en {dt:.1f}s.")
    return bundle


_CACHED_BUNDLE = None


def cargar_o_entrenar_ml(auto_train=True):
    global _CACHED_BUNDLE
    if _CACHED_BUNDLE is not None:
        return _CACHED_BUNDLE
    if os.path.exists(MODEL_PATH):
        try:
            _CACHED_BUNDLE = joblib.load(MODEL_PATH)
            return _CACHED_BUNDLE
        except Exception:
            pass
    if auto_train:
        _CACHED_BUNDLE = entrenar_modelos_cpu(verbose=False)
        return _CACHED_BUNDLE
    return None


def predecir_lote_cpu(textos_limpios, auto_train=True):
    """
    Predice ML_ACUERDO, ML_MOTIVO, ML_RIESGO y ML_CONFIANZA en bloque vectorizado (CPU).
    Retorna dict de listas del mismo largo que textos_limpios.
    """
    n = len(textos_limpios)
    if n == 0:
        return {
            "ML_ACUERDO": [], "ML_MOTIVO": [], "ML_RIESGO": [], "ML_POSTURA": [], "ML_CONFIANZA": []
        }

    bundle = cargar_o_entrenar_ml(auto_train=auto_train)
    if bundle is None:
        return {
            "ML_ACUERDO": ["NO_MODELO"] * n,
            "ML_MOTIVO": ["SIN_OBJECION"] * n,
            "ML_RIESGO": ["NORMAL"] * n,
            "ML_POSTURA": ["NEUTRA"] * n,
            "ML_CONFIANZA": [1.0] * n
        }

    serie = pd.Series(textos_limpios).fillna("").astype(str)

    # 1. Acuerdo + probabilidad máxima (confianza)
    p_ac = bundle["pipe_acuerdo"]
    proba_ac = p_ac.predict_proba(serie)
    idx_ac = np.argmax(proba_ac, axis=1)
    classes_ac = p_ac.classes_
    ml_acuerdo = [str(classes_ac[i]) for i in idx_ac]
    ml_conf = [round(float(proba_ac[row_i, i]), 3) for row_i, i in enumerate(idx_ac)]

    # 2. Motivo
    p_mot = bundle["pipe_motivo"]
    proba_m = p_mot.predict_proba(serie)
    idx_m = np.argmax(proba_m, axis=1)
    classes_m = p_mot.classes_
    ml_motivo = [
        str(classes_m[i]) if proba_m[row_i, i] >= 0.45 else "SIN_OBJECION"
        for row_i, i in enumerate(idx_m)
    ]

    # 3. Riesgo (umbral estricto >= 0.65 para evitar falsos positivos)
    p_rie = bundle["pipe_riesgo"]
    proba_r = p_rie.predict_proba(serie)
    idx_r = np.argmax(proba_r, axis=1)
    classes_r = p_rie.classes_
    ml_riesgo = [
        str(classes_r[i]) if (classes_r[i] != "NORMAL" and proba_r[row_i, i] >= 0.65) else "NORMAL"
        for row_i, i in enumerate(idx_r)
    ]

    # 4. Postura conversacional (umbral moderado para capturar tonos sutiles)
    p_pos = bundle.get("pipe_postura")
    if p_pos is not None:
        proba_p = p_pos.predict_proba(serie)
        idx_p = np.argmax(proba_p, axis=1)
        classes_p = p_pos.classes_
        ml_postura = [
            str(classes_p[i]) if proba_p[row_i, i] >= 0.45 else "NEUTRA"
            for row_i, i in enumerate(idx_p)
        ]
    else:
        ml_postura = ["NEUTRA"] * n

    # Llamadas muy breves (< 40 chars): marcar directamente como CORTE_BREVE / EVASIVA
    for i, txt in enumerate(serie):
        if len(txt) < 40:
            ml_acuerdo[i] = "CORTE_BREVE"
            ml_motivo[i] = "SIN_OBJECION"
            ml_riesgo[i] = "NORMAL"
            ml_postura[i] = "EVASIVA"
            ml_conf[i] = 1.0

    return {
        "ML_ACUERDO": ml_acuerdo,
        "ML_MOTIVO": ml_motivo,
        "ML_RIESGO": ml_riesgo,
        "ML_POSTURA": ml_postura,
        "ML_CONFIANZA": ml_conf
    }


if __name__ == "__main__":
    bundle = entrenar_modelos_cpu(verbose=True)
    # Benchmark rápido de inferencia en 1.000 textos
    muestra_test = ["buenos dias hablo con don juan le llamo de invercard por encargo de itau su cuota vence el viernes si la pago manana por servipag gracias hasta luego"] * 1000
    t_inf = time.perf_counter()
    res = predecir_lote_cpu(muestra_test)
    dt = time.perf_counter() - t_inf
    print(f"[Benchmark CPU] 1.000 llamadas clasificadas en {dt:.3f}s ({1000/max(0.001, dt):.0f} llam/s)")
    print(f"  Ejemplo salida: acuerdo={res['ML_ACUERDO'][0]} (conf={res['ML_CONFIANZA'][0]}), motivo={res['ML_MOTIVO'][0]}, riesgo={res['ML_RIESGO'][0]}")

