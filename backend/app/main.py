"""HeartCheck AI — FastAPI service for the heart-disease prediction models."""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from typing import Literal, Optional

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from .features import FEATURES, SCHEMA
from .train import MODEL_DIR, MODEL_NAMES, train

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("heartcheck")

ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
ORIGIN_REGEX = os.getenv("ALLOWED_ORIGIN_REGEX") or None
AUTO_TRAIN = os.getenv("AUTO_TRAIN", "true").lower() in ("1", "true", "yes")

app = FastAPI(title="HeartCheck AI API", version="1.0.0",
              description="Heart-disease risk prediction (UCI Cleveland data). Educational use only.")
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_origin_regex=ORIGIN_REGEX,
                   allow_credentials=False, allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["*"])


class Store:
    def __init__(self) -> None:
        self.models: dict = {}
        self.info: dict = {}
        self.error: Optional[str] = None
        self.training = False
        self.lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return bool(self.models) and bool(self.info)

    def load(self) -> None:
        try:
            info_file = MODEL_DIR / "model_info.json"
            models = {k: joblib.load(MODEL_DIR / f"{k}.joblib") for k in MODEL_NAMES
                      if (MODEL_DIR / f"{k}.joblib").exists()}
            if not info_file.exists() or len(models) != len(MODEL_NAMES):
                self.error = "Model files not found. Run `python -m app.train`."
                return
            self.models, self.info, self.error = models, json.loads(info_file.read_text()), None
            log.info("Loaded models: %s", ", ".join(models))
        except Exception as exc:  # e.g. incompatible scikit-learn version
            self.error = f"Could not load models: {exc}"
            log.exception("Model loading failed")

    def train_and_load(self) -> None:
        with self.lock:
            if self.training:
                return
            self.training = True
        try:
            train()
            self.load()
        except Exception as exc:
            self.error = f"Training failed: {exc}"
            log.exception("Training failed")
        finally:
            self.training = False


store = Store()


@app.on_event("startup")
def startup() -> None:
    store.load()
    if not store.ready and AUTO_TRAIN:
        log.info("Models missing or unreadable, training in the background…")
        threading.Thread(target=store.train_and_load, daemon=True).start()


class Patient(BaseModel):
    age: int = Field(ge=18, le=100)
    sex: Literal[0, 1]
    cp: Literal[1, 2, 3, 4]
    trestbps: int = Field(ge=80, le=220)
    chol: int = Field(ge=100, le=600)
    fbs: Literal[0, 1]
    restecg: Literal[0, 1, 2]
    thalach: int = Field(ge=60, le=220)
    exang: Literal[0, 1]
    oldpeak: float = Field(ge=0, le=7)
    slope: Literal[1, 2, 3]
    ca: Literal[0, 1, 2, 3]
    thal: Literal[3, 6, 7]
    model: Optional[Literal["logistic_regression", "random_forest"]] = None

    @field_validator("oldpeak")
    @classmethod
    def round_oldpeak(cls, v: float) -> float:
        return round(v, 1)


def risk_level(p: float) -> str:
    return "low" if p < 0.3 else "moderate" if p < 0.6 else "high"


def require_ready() -> None:
    if not store.ready:
        detail = "The model is still training, please retry in a few seconds." if store.training \
            else (store.error or "Model not available.")
        raise HTTPException(status_code=503, detail=detail)


@app.get("/")
def root():
    return {"name": "HeartCheck AI API", "docs": "/docs", "health": "/health"}


@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok", "model_loaded": store.ready, "training": store.training, "error": store.error}


@app.get("/api/schema")
def schema():
    return {"features": FEATURES, "schema": SCHEMA}


@app.get("/api/model-info")
def model_info():
    require_ready()
    return store.info


@app.post("/api/predict")
def predict(patient: Patient):
    require_ready()
    t0 = time.perf_counter()
    key = patient.model or store.info["best_model"]
    row = pd.DataFrame([patient.model_dump(exclude={"model"})])[FEATURES]
    all_probs = {k: round(float(m.predict_proba(row)[0, 1]), 4) for k, m in store.models.items()}
    p = all_probs[key]
    return {
        "model": key,
        "model_name": MODEL_NAMES[key],
        "prediction": int(p >= 0.5),
        "label": "Heart disease likely" if p >= 0.5 else "Heart disease unlikely",
        "probability": p,
        "risk_level": risk_level(p),
        "all_models": {k: {"name": MODEL_NAMES[k], "probability": v, "prediction": int(v >= 0.5)}
                       for k, v in all_probs.items()},
        "processing_time_ms": round((time.perf_counter() - t0) * 1000, 2),
        "disclaimer": "Educational estimate from a 303-patient dataset. Not a medical diagnosis.",
    }
