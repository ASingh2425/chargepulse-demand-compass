#!/usr/bin/env python3
"""ChargePulse FastAPI inference service for the saved Spark MLlib model.

The service loads the persisted RandomForestRegressionModel from HDFS once at startup.
POST /predict builds the exact 12-dimensional feature vector used by the model.
GET /health is public; POST /predict requires a Bearer token.

This is a clean reconstruction of the service contract and behaviour confirmed by the
conversation's terminal/UI evidence. It is not claimed to be the byte-for-byte original file.
"""

from __future__ import annotations

import glob
import os
import sys
import time
import threading
from contextlib import asynccontextmanager
from datetime import date as Date
from hmac import compare_digest
from typing import Optional

# Make the Spark distribution's Python modules visible when running with system Python.
SPARK_HOME = os.environ.get("SPARK_HOME", os.path.expanduser("~/spark-3.5.6-bin-hadoop3"))
SPARK_PYTHON = os.path.join(SPARK_HOME, "python")
if SPARK_PYTHON not in sys.path:
    sys.path.insert(0, SPARK_PYTHON)
for py4j_zip in glob.glob(os.path.join(SPARK_HOME, "python", "lib", "py4j-*.zip")):
    if py4j_zip not in sys.path:
        sys.path.insert(0, py4j_zip)

HADOOP_CONF_DIR = os.environ.get("HADOOP_CONF_DIR", os.path.expanduser("~/hadoop/etc/hadoop"))
os.environ.setdefault("HADOOP_CONF_DIR", HADOOP_CONF_DIR)
os.environ.setdefault("YARN_CONF_DIR", HADOOP_CONF_DIR)

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from pyspark.ml.linalg import VectorUDT, Vectors
from pyspark.ml.regression import RandomForestRegressionModel
from pyspark.sql import Row, SparkSession
from pyspark.sql.types import StructField, StructType

MODEL_PATH = os.environ.get(
    "CHARGEPULSE_MODEL_PATH",
    "hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best",
)
MODEL_NAME = "Temporal Random Forest"
MODEL_VERSION = "temporal_rf_best-100trees-depth8"

FEATURE_COLUMNS = [
    "hour_sin",
    "hour_cos",
    "dow_sin",
    "dow_cos",
    "month_sin",
    "month_cos",
    "day_of_month",
    "is_weekend",
    "lag_1",
    "lag_7",
    "lag_14",
    "rolling_mean_7",
]

bearer_scheme = HTTPBearer(auto_error=False)
inference_lock = threading.Lock()


class PredictionRequest(BaseModel):
    date: str = Field(..., description="Target date in YYYY-MM-DD format")
    hour: int = Field(..., ge=14, le=23, description="Supported target hour: 14 through 23")
    lag_1: float = Field(..., ge=0, description="Observed sessions at the same hour one calendar day earlier")
    lag_7: float = Field(..., ge=0, description="Observed sessions at the same hour seven calendar days earlier")
    lag_14: float = Field(..., ge=0, description="Observed sessions at the same hour fourteen calendar days earlier")
    rolling_mean_7: float = Field(..., ge=0, description="Mean of available observations in the preceding seven calendar days")


class PredictionResponse(BaseModel):
    prediction: float
    model_name: str
    model_version: str
    inference_ms: float


def _features(payload: PredictionRequest) -> list[float]:
    try:
        target_date = Date.fromisoformat(payload.date)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="date must be a valid YYYY-MM-DD date") from exc

    hour = float(payload.hour)
    # Spark dayofweek convention: Sunday=1, Monday=2, ..., Saturday=7.
    spark_day_of_week = float(((target_date.weekday() + 1) % 7) + 1)
    month = float(target_date.month)
    day_of_month = float(target_date.day)
    is_weekend = 1.0 if spark_day_of_week in (1.0, 7.0) else 0.0

    import math
    two_pi = 2.0 * math.pi
    values = [
        math.sin(two_pi * hour / 24.0),
        math.cos(two_pi * hour / 24.0),
        math.sin(two_pi * (spark_day_of_week - 1.0) / 7.0),
        math.cos(two_pi * (spark_day_of_week - 1.0) / 7.0),
        math.sin(two_pi * (month - 1.0) / 12.0),
        math.cos(two_pi * (month - 1.0) / 12.0),
        day_of_month,
        is_weekend,
        float(payload.lag_1),
        float(payload.lag_7),
        float(payload.lag_14),
        float(payload.rolling_mean_7),
    ]
    if len(values) != len(FEATURE_COLUMNS):
        raise RuntimeError("Feature vector length does not match the trained model contract.")
    return values


@asynccontextmanager
async def lifespan(app: FastAPI):
    spark = (
        SparkSession.builder
        .appName("ChargePulse-FastAPI-Inference")
        .master("local[*]")
        .config("spark.sql.session.timeZone", "Etc/UTC")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")
    try:
        print(f"Loading Spark MLlib model from {MODEL_PATH}")
        model = RandomForestRegressionModel.load(MODEL_PATH)
        if model.numFeatures != len(FEATURE_COLUMNS):
            raise RuntimeError(
                f"Saved model expects {model.numFeatures} features, API supplies {len(FEATURE_COLUMNS)}."
            )
        app.state.spark = spark
        app.state.model = model
        print(
            "ChargePulse model loaded:",
            type(model).__name__,
            "trees=100 (recorded model)",
            "features=", model.numFeatures,
        )
        yield
    finally:
        spark.stop()


app = FastAPI(
    title="ChargePulse Inference API",
    version="1.0.0",
    description="Authenticated online inference using the saved Spark MLlib temporal Random Forest.",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    loaded = hasattr(app.state, "model") and app.state.model is not None
    return {
        "status": "ok" if loaded else "starting",
        "model_loaded": loaded,
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
    }


def require_api_token(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> None:
    expected = os.environ.get("PREDICTION_API_TOKEN")
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PREDICTION_API_TOKEN is not configured on the API server.",
        )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bearer token required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not compare_digest(credentials.credentials, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


@app.post("/predict", response_model=PredictionResponse, dependencies=[Depends(require_api_token)])
def predict(payload: PredictionRequest):
    if not hasattr(app.state, "model"):
        raise HTTPException(status_code=503, detail="Model is not loaded.")

    values = _features(payload)
    vector_df_schema = StructType([StructField("features", VectorUDT(), nullable=False)])
    input_df = app.state.spark.createDataFrame(
        [Row(features=Vectors.dense(values))],
        schema=vector_df_schema,
    )

    started = time.perf_counter()
    # Serialize requests to avoid overlapping Spark actions on a single local Spark session.
    with inference_lock:
        prediction_row = (
            app.state.model
            .transform(input_df)
            .select("prediction")
            .first()
        )
    elapsed_ms = (time.perf_counter() - started) * 1000.0
    if prediction_row is None:
        raise HTTPException(status_code=500, detail="The model did not return a prediction.")

    return PredictionResponse(
        prediction=float(prediction_row["prediction"]),
        model_name=MODEL_NAME,
        model_version=MODEL_VERSION,
        inference_ms=round(elapsed_ms, 3),
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "chargepulse_api:app",
        host=os.environ.get("API_HOST", "0.0.0.0"),
        port=int(os.environ.get("API_PORT", "8000")),
        reload=False,
    )