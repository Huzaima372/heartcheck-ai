"""Train the heart-disease models (same approach as the notebook, without data leakage).

    python -m app.train            # from the backend/ folder

Steps (mirrors disease_prediction.ipynb):
  1. Load the UCI Cleveland data (data/heart.csv, 303 patients).
     Target: 1 = heart disease present (num 1-4), 0 = absent.
  2. Preprocess inside a scikit-learn Pipeline, so it is fitted on training data only:
     median imputation + Min-Max scaling (numeric), one-hot encoding (cp, slope,
     thal, restecg, ca), binary columns passed through.
  3. 80/20 split (random_state=42, as in the notebook) + 5-fold stratified CV.
  4. Logistic Regression and Random Forest; the default model is the one with the
     better cross-validated ROC-AUC.
  5. Refit both on all 303 patients and save to models/.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MinMaxScaler, OneHotEncoder

from .features import BINARY, CATEGORICAL, FEATURES, NUMERIC, TARGET, pretty

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_FILE = BASE_DIR / "data" / "heart.csv"
MODEL_DIR = BASE_DIR / "models"
RANDOM_STATE = 42

MODEL_NAMES = {"logistic_regression": "Logistic Regression", "random_forest": "Random Forest"}


def load_data() -> pd.DataFrame:
    df = pd.read_csv(DATA_FILE)
    missing = set(FEATURES + [TARGET]) - set(df.columns)
    if missing:
        raise ValueError(f"{DATA_FILE} is missing columns: {sorted(missing)}")
    df[TARGET] = (df[TARGET] > 0).astype(int)  # num 1-4 -> 1
    return df[FEATURES + [TARGET]]


def preprocessor() -> ColumnTransformer:
    return ColumnTransformer([
        ("num", Pipeline([("impute", SimpleImputer(strategy="median")), ("scale", MinMaxScaler())]), NUMERIC),
        ("bin", "passthrough", BINARY),
        ("cat", Pipeline([("impute", SimpleImputer(strategy="most_frequent")),
                          ("onehot", OneHotEncoder(handle_unknown="ignore"))]), CATEGORICAL),
    ])


def build(key: str) -> Pipeline:
    model = (LogisticRegression(max_iter=1000) if key == "logistic_regression"
             else RandomForestClassifier(n_estimators=300, random_state=RANDOM_STATE))
    return Pipeline([("pre", preprocessor()), ("model", model)])


def metrics(y_true, y_pred, y_prob) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()
    return {
        "accuracy": round(accuracy_score(y_true, y_pred), 4),
        "precision": round(precision_score(y_true, y_pred), 4),
        "recall": round(recall_score(y_true, y_pred), 4),
        "f1": round(f1_score(y_true, y_pred), 4),
        "roc_auc": round(roc_auc_score(y_true, y_prob), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def importances(pipe: Pipeline, key: str, top: int = 10) -> list[dict]:
    names = pipe.named_steps["pre"].get_feature_names_out()
    names = [n.split("__", 1)[1] for n in names]
    model = pipe.named_steps["model"]
    if key == "logistic_regression":
        values = model.coef_[0]  # signed: + raises risk, - lowers it
    else:
        values = model.feature_importances_
    order = np.argsort(-np.abs(values))[:top]
    return [{"feature": names[i], "label": pretty(names[i]), "value": round(float(values[i]), 4)} for i in order]


def train() -> dict:
    t0 = time.time()
    df = load_data()
    X, y = df[FEATURES], df[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=RANDOM_STATE)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    results = {}
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    for key, name in MODEL_NAMES.items():
        pipe = build(key).fit(X_train, y_train)
        test = metrics(y_test, pipe.predict(X_test), pipe.predict_proba(X_test)[:, 1])
        scores = cross_validate(build(key), X, y, cv=cv,
                                scoring=["accuracy", "precision", "recall", "f1", "roc_auc"])
        cv_summary = {k[5:]: {"mean": round(float(v.mean()), 4), "std": round(float(v.std()), 4)}
                      for k, v in scores.items() if k.startswith("test_")}
        final = build(key).fit(X, y)  # serve a model trained on all patients
        joblib.dump(final, MODEL_DIR / f"{key}.joblib")
        results[key] = {"name": name, "test": test, "cv": cv_summary, "top_features": importances(final, key)}
        print(f"{name:20s} test acc {test['accuracy']:.3f}  CV acc {cv_summary['accuracy']['mean']:.3f}"
              f"  CV AUC {cv_summary['roc_auc']['mean']:.3f}")

    best = max(results, key=lambda k: (results[k]["cv"]["roc_auc"]["mean"], results[k]["cv"]["accuracy"]["mean"]))
    info = {
        "best_model": best,
        "models": results,
        "dataset": {
            "name": "UCI Heart Disease (Cleveland)",
            "url": "https://archive.ics.uci.edu/dataset/45/heart+disease",
            "rows": int(len(df)),
            "positive": int(y.sum()),
            "negative": int((y == 0).sum()),
            "train_size": int(len(X_train)),
            "test_size": int(len(X_test)),
            "cv_folds": 5,
        },
        "sklearn_version": sklearn.__version__,
        "trained_in_seconds": round(time.time() - t0, 2),
    }
    (MODEL_DIR / "model_info.json").write_text(json.dumps(info, indent=2))
    print(f"Default model: {MODEL_NAMES[best]}  ->  saved to {MODEL_DIR}")
    return info


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.parse_args()
    try:
        train()
    except Exception as exc:  # make build logs readable
        print(f"Training failed: {exc}", file=sys.stderr)
        raise
