# ChargePulse Python / Spark backend

This directory contains the Python implementation associated with the ChargePulse
frontend repository.

## Source files

| File | Purpose |
|---|---|
| `spark/ingest_dataset.py` | Read the original `output.csv`, preserve its 13 source fields, parse timestamps, derive five preprocessing fields, and write the 18-column Parquet dataset to HDFS |
| `spark/demo_spark_yarn.py` | Submit a Spark job through YARN that reads the saved hourly Parquet data from HDFS and prints its row count |
| `spark/run_sparkpi_yarn.sh` | Run the Spark 3.5.6 built-in SparkPi example with `--master yarn --deploy-mode client` |
| `spark/chargepulse_viva_sql.py` | Spark SQL/DataFrame hourly aggregation, temporal feature engineering, Spark MLlib Random Forest training/evaluation, and optional model persistence |
| `spark/data_coverage_audit.py` | Full-date-range audit of days with and without recorded charging sessions |
| `spark/cluster_smoke_test.py` | Six-partition PySpark worker smoke test |
| `api/chargepulse_api.py` | FastAPI service that loads the persisted Spark MLlib model from HDFS and exposes authenticated inference |

## Source provenance

The project conversation retained the 13-column source schema, five derived fields,
HDFS paths, row counts, final hourly read-back output, model metrics, a coverage-audit
fragment, and the API contract. The training, API, ingestion, and YARN demo files in
this repository are clean, documented implementations/reconstructions of that work;
they are not all byte-for-byte exports of the original interactive terminal code.

In particular, the original standalone ingestion script and its complete console
transcript were not available in the retained project files. `spark/ingest_dataset.py`
recreates the documented 13-to-18-column transformation. The exact final hourly
read-back line `HDFS verification: 3212` is preserved in the report's page-12 terminal
capture and is used by `spark/demo_spark_yarn.py`.

## Dataset and HDFS locations

The local source file used in the project was `output.csv`:

- 66,745 data rows and 13 raw columns
- 29,474,102 bytes (approximately 28.11 MiB)
- 115 stations across 3 sites
- connection-time range: 25 April 2018 to 14 September 2021

The selected analysis period is 1 March 2019 through 29 February 2020. The exact
Hugging Face repository ID/revision and mirror-specific licence were not retained;
the 13-column schema matches the documented Caltech ACN-Data session schema.

HDFS locations:

- Raw CSV: `/user/anvesha2425/ev_charging/raw/output.csv`
- Processed Parquet: `/user/anvesha2425/ev_charging/processed`
- Hourly target Parquet: `/user/anvesha2425/ev_charging/final_hourly`
- Saved MLlib model: `/user/anvesha2425/ev_charging/models/temporal_rf_best`

Do not commit the raw dataset or saved HDFS model files to GitHub.

## Environment

The cluster used Hadoop 3.3.6 and Spark 3.5.6. The commands below assume they
are installed under the user's home directory on `bda-master`.

```bash
export SPARK_HOME="$HOME/spark-3.5.6-bin-hadoop3"
export HADOOP_HOME="$HOME/hadoop"
export HADOOP_CONF_DIR="$HADOOP_HOME/etc/hadoop"
export YARN_CONF_DIR="$HADOOP_CONF_DIR"
```

Spark Python workers must use the same Python minor version as the driver. The
preserved diagnostic logs include a worker/driver mismatch (Python 3.14 versus
3.10) and a later missing `/usr/bin/python3.10` executable on a worker. Do not
assume that interpreter path exists on every node; verify the same executable on
all participating nodes before setting `PYSPARK_PYTHON`/`PYSPARK_DRIVER_PYTHON`.

## 1. Upload and preprocess output.csv

Place the original `output.csv` on the Hadoop master, then upload it to HDFS:

```bash
hdfs dfs -mkdir -p /user/anvesha2425/ev_charging/raw
hdfs dfs -put -f output.csv /user/anvesha2425/ev_charging/raw/output.csv
hdfs dfs -ls -h /user/anvesha2425/ev_charging/raw
```

Run the preprocessing script on YARN:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  backend/spark/ingest_dataset.py \
  --input hdfs:///user/anvesha2425/ev_charging/raw/output.csv \
  --output hdfs:///user/anvesha2425/ev_charging/processed \
  --mode overwrite
```

The script uses the documented 13 source columns:

`_id, clusterID, connectionTime, disconnectTime, doneChargingTime, kWhDelivered,
sessionID, siteID, spaceID, stationID, timezone, userID, userInputs`.

It preserves those fields and adds five fields to create the documented 18-column
processed representation:

- `connection_ts` and `disconnect_ts`: parsed RFC-1123 timestamps
- `charging_duration_minutes`: non-negative elapsed minutes when both timestamps parse
- `connection_hour`: hour derived from `connection_ts`
- `connection_day_of_week`: Spark day-of-week value derived from `connection_ts`

The Spark SQL session timezone is `Etc/UTC`, matching the preserved execution
evidence. The script checks that preprocessing does not change the row count,
prints the number of unparsed connection timestamps, and writes Parquet to HDFS.
The report records 66,745 source rows and an 18-column processed dataset; those
are historical project values, not a newly executed transcript from this GitHub
update.

## 2. Spark-on-YARN HDFS read-back demonstration

The report's page-12 terminal capture shows the final hourly Parquet directory
being read back from HDFS and returns exactly 3,212 observed date-hour rows.

Run the reproducible script:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  backend/spark/demo_spark_yarn.py
```

Preserved output from the earlier interactive run:

```text
Final dataset saved to HDFS.
HDFS verification: 3212
```

The script's default input is
`hdfs:///user/anvesha2425/ev_charging/final_hourly`. It checks the historical
3,212-row reference and returns a non-zero exit code if the current HDFS content
has a different count.

## 3. SparkPi YARN smoke demonstration

The report records a separate SparkPi application submitted through YARN that
completed with exit code 0. The exact numerical `Pi is roughly ...` terminal
line was not retained, so this repository does not invent it.

Run:

```bash
bash backend/spark/run_sparkpi_yarn.sh
```

The script invokes Spark 3.5.6's bundled `SparkPi` example with
`--master yarn --deploy-mode client`.

## 4. Train/evaluate the temporal Random Forest

The source Parquet directory is:

`hdfs:///user/anvesha2425/ev_charging/processed`

Run:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  backend/spark/chargepulse_viva_sql.py
```

The script rebuilds the observed hourly-session target for 1 March 2019 through
29 February 2020, restricted to hours 14-23; creates a complete date/hour grid
without filling absent observations as zero; derives lag and rolling features;
assembles 12 model features; uses a chronological train/test split; and fits a
100-tree, depth-8 Random Forest by default.

It prints RMSE, MAE, R-squared, feature importances, and sample holdout predictions.
It does not overwrite the hourly output or saved model unless requested:

- Add `--write-hourly` to overwrite the hourly Parquet output.
- Add `--save-model` to overwrite the saved model directory.

The preserved best preliminary model result was RMSE 3.0825994575, MAE
2.2493014184, and R-squared 0.7894505925. These are historical preliminary
holdout results, not a production accuracy guarantee or leakage-safe rolling-origin
validation.

## 5. Data coverage audit

Run:

```bash
"$SPARK_HOME/bin/spark-submit" \
  --master yarn \
  --deploy-mode client \
  backend/spark/data_coverage_audit.py
```

The preserved full-range audit values are:

| Measure | Recorded output |
|---|---:|
| Calendar days | 1,239 |
| Days with records | 1,174 |
| Days without records | 65 |
| Minimum sessions on a recorded day | 1 |
| Maximum sessions on a recorded day | 168 |
| Average sessions per recorded day | 56.852640545 |

Missing dates are not synthesized as zero-demand observations.

## 6. FastAPI inference service

The model is loaded from:

`hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best`

Install API dependencies:

```bash
python3 -m pip install -r backend/requirements-api.txt
```

Export the environment (set the token only in the server environment):

```bash
export SPARK_HOME="$HOME/spark-3.5.6-bin-hadoop3"
export HADOOP_HOME="$HOME/hadoop"
export HADOOP_CONF_DIR="$HADOOP_HOME/etc/hadoop"
export YARN_CONF_DIR="$HADOOP_CONF_DIR"
export CHARGEPULSE_MODEL_PATH="hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best"
export PREDICTION_API_TOKEN="set-a-long-random-secret-in-the-server-environment"
```

Start the service from the repository root:

```bash
python3 -m uvicorn backend.api.chargepulse_api:app --host 0.0.0.0 --port 8000
```

- `GET /health` reports whether the model was loaded.
- `POST /predict` requires `Authorization: Bearer <token>`.
- Required inputs: `date`, `hour`, `lag_1`, `lag_7`, `lag_14`, and `rolling_mean_7`.

The preserved API example returned 27.2300118520335 sessions for the saved
100-tree model. A new inference run may produce a different result.

## Security and repository hygiene

- Never commit `PREDICTION_API_TOKEN`, a real tunnel URL containing credentials,
  or other secrets.
- Keep API secrets in server-side environment variables only; never expose them
  through `VITE_*` variables.
- Do not commit the raw `output.csv` file or saved HDFS model directory.
- Spark, Hadoop, Java, and the cluster are external runtime dependencies.
