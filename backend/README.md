# ChargePulse Python / Spark backend

This directory contains the Python implementation associated with the ChargePulse
frontend repository.

## Source files

| File | Purpose |
|---|---|
| `spark/chargepulse_viva_sql.py` | Spark SQL/DataFrame aggregation, temporal feature engineering, Spark MLlib Random Forest training/evaluation, and optional model persistence |
| `api/chargepulse_api.py` | FastAPI service that loads the persisted Spark MLlib model from HDFS and exposes authenticated inference |
| `spark/data_coverage_audit.py` | Full-date-range audit of days with and without recorded charging sessions |
| `spark/cluster_smoke_test.py` | Six-partition PySpark test to check that Python workers can execute tasks across the YARN cluster |

## Important provenance note

The conversation retained the final parameters, HDFS paths, feature definitions,
evaluation outputs, an interactive coverage-audit fragment, and the API contract.
The two main scripts are consolidated reconstructions of the final workflow rather
than byte-for-byte exports of the original interactive source files. The coverage
audit and cluster smoke test are standalone versions of code fragments/commands
preserved in the conversation. Their purpose and outputs are described below.

No separate, complete original CSV-ingestion/preprocessing `.py` file was present
in the retained source materials. The main training script therefore starts from
the processed Parquet dataset already stored in HDFS; it does not pretend to
recreate a missing ingestion script.

## Environment

The cluster used Hadoop 3.3.6 and Spark 3.5.6. The commands below assume they are
installed under the user's home directory on `bda-master`.

```bash
export SPARK_HOME="$HOME/spark-3.5.6-bin-hadoop3"
export HADOOP_HOME="$HOME/hadoop"
export HADOOP_CONF_DIR="$HADOOP_HOME/etc/hadoop"
export YARN_CONF_DIR="$HADOOP_CONF_DIR"
export PYSPARK_PYTHON="/usr/bin/python3.10"
export PYSPARK_DRIVER_PYTHON="/usr/bin/python3.10"
```

The worker nodes must use a compatible Python minor version. A prior diagnostic
attempt in the project logs failed when the third worker used Python 3.14 while
the driver used Python 3.10; the script `cluster_smoke_test.py` is included to
check the distributed Python worker path after node environments are aligned.

## 1. Train/evaluate the temporal Random Forest

The source Parquet directory is:

`hdfs:///user/anvesha2425/ev_charging/processed`

Run:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  --conf spark.pyspark.python=/usr/bin/python3.10 \
  --conf spark.pyspark.driver.python=/usr/bin/python3.10 \
  spark/chargepulse_viva_sql.py
```

The script rebuilds the observed hourly-session target for 1 March 2019 through
29 February 2020, restricted to hours 14–23; creates a complete date/hour grid
without filling absent observations as zero; derives lag and rolling features;
assembles 12 model features; uses a chronological train/test split; and fits a
100-tree, depth-8 Random Forest by default.

It prints RMSE, MAE, R², feature importances, and sample holdout predictions.
It does not overwrite the existing hourly output or saved model unless requested:

- Add `--write-hourly` to overwrite the hourly Parquet output.
- Add `--save-model` to overwrite the saved model directory.

The paths and feature list are defined near the top of the Python file and can be
overridden with command-line arguments.

## 2. Data coverage audit

Run:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  --conf spark.pyspark.python=/usr/bin/python3.10 \
  --conf spark.pyspark.driver.python=/usr/bin/python3.10 \
  spark/data_coverage_audit.py
```

The conversation's recorded full-range audit output was:

| Measure | Recorded output |
|---|---:|
| Calendar days | 1,239 |
| Days with records | 1,174 |
| Days without records | 65 |
| Minimum sessions on a recorded day | 1 |
| Maximum sessions on a recorded day | 168 |
| Average sessions per recorded day | 56.852640545 |

These figures are the preserved interactive-run output; rerunning the script against
a changed input will naturally recalculate them.

## 3. Cluster smoke test

Run:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  --conf spark.pyspark.python=/usr/bin/python3.10 \
  --conf spark.pyspark.driver.python=/usr/bin/python3.10 \
  spark/cluster_smoke_test.py
```

Expected output:

```text
Sum: 5000050000
Partitions: 6
SMOKE TEST PASSED
```

This is an expected diagnostic result, not a claim that the previously captured
mismatch-era attempts succeeded. The saved logs showed those attempts failing
because one worker's Python executable/version did not match the driver.

## 4. FastAPI inference service

The model is loaded from:

`hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best`

Install the API dependencies:

```bash
python3.10 -m pip install -r requirements-api.txt
```

Export the environment:

```bash
export SPARK_HOME="$HOME/spark-3.5.6-bin-hadoop3"
export HADOOP_HOME="$HOME/hadoop"
export HADOOP_CONF_DIR="$HADOOP_HOME/etc/hadoop"
export YARN_CONF_DIR="$HADOOP_CONF_DIR"
export PYSPARK_PYTHON="/usr/bin/python3.10"
export PYSPARK_DRIVER_PYTHON="/usr/bin/python3.10"
export CHARGEPULSE_MODEL_PATH="hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best"
export PREDICTION_API_TOKEN="set-a-long-random-secret-in-the-server-environment"
```

Start the service from this directory:

```bash
python3.10 -m uvicorn api.chargepulse_api:app --host 0.0.0.0 --port 8000
```

- `GET /health` reports whether the model was loaded.
- `POST /predict` requires `Authorization: Bearer <token>`.
- The required model inputs are `date`, `hour`, `lag_1`, `lag_7`,
  `lag_14`, and `rolling_mean_7`. The API derives weekday, month, day-of-month,
  weekend, and cyclic encodings from the date/hour so feature construction remains
  consistent with training. Additional calendar metadata sent by the frontend is
  ignored by Pydantic's default extra-field handling.
- The API computes features in the same 12-column order as the training pipeline.

Example request:

```bash
curl -X POST "http://127.0.0.1:8000/predict" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PREDICTION_API_TOKEN" \
  -d '{
    "date": "2019-03-19",
    "hour": 14,
    "lag_1": 34,
    "lag_7": 28,
    "lag_14": 18,
    "rolling_mean_7": 20
  }'
```

The conversation preserved a successful API test with the same input and a
prediction of `27.2300118520335`, model version
`temporal_rf_best-100trees-depth8`, and an inference time of about 3,821 ms.
A new inference run may have a different elapsed time.

## Recorded model result

The historical best preliminary temporal Random Forest run used 100 trees and
maximum depth 8 and recorded:

- RMSE: 3.0825994575 sessions/hour
- MAE: 2.2493014184 sessions/hour
- R²: 0.7894505925

The feature vector is ordered as:

`hour_sin`, `hour_cos`, `dow_sin`, `dow_cos`, `month_sin`,
`month_cos`, `day_of_month`, `is_weekend`, `lag_1`, `lag_7`,
`lag_14`, `rolling_mean_7`.

Treat these as the preserved preliminary holdout results, not a production
accuracy guarantee. The evaluation is rolling one-step-ahead using observed
lag history, not a multi-month forecast with all future lags unknown.

## Security and repository hygiene

- Never commit `PREDICTION_API_TOKEN`, a real tunnel URL containing credentials,
  or other secrets.
- Keep API secrets in server-side environment variables only; never expose them
  through `VITE_*` variables.
- Do not commit the raw dataset or saved HDFS model directory to this repository.
- Spark, Hadoop, Java, and the already-provisioned cluster are external runtime
  dependencies; this folder contains the Python project source and run instructions.
