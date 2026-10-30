# Preserved ChargePulse run outputs

This file records outputs and data facts retained in the project report and
conversation. They are historical reference evidence, not fresh executions
performed during this GitHub update.

## Dataset ingestion and preprocessing

Preserved local source-file profile:

| Measure | Preserved value |
|---|---:|
| File | `output.csv` |
| File size | 29,474,102 bytes (approximately 28.11 MiB) |
| Raw records | 66,745 |
| Raw columns | 13 |
| Unique stations | 115 |
| Unique sites | 3 |
| Connection-time range | 25 Apr 2018 to 14 Sep 2021 |
| Selected-period sessions | 29,150 |

The preprocessing representation preserves the 13 source fields and adds five
derived fields: `connection_ts`, `disconnect_ts`,
`charging_duration_minutes`, `connection_hour`, and
`connection_day_of_week`, for an 18-column processed dataset.

The exact original standalone ingestion script and its full console transcript
were not retained in the accessible project files. The repository now includes
`backend/spark/ingest_dataset.py`, a reproducible reconstruction of the
documented transformation and HDFS output path. It checks raw/processed row-count
preservation and reports invalid timestamp parses when run.

## Spark-on-YARN HDFS read-back demo

The report's page-12 terminal capture preserves the read-back of
`hdfs:///user/anvesha2425/ev_charging/final_hourly`:

```text
Final dataset saved to HDFS.
HDFS verification: 3212
```

The repository's `backend/spark/demo_spark_yarn.py` wraps the same HDFS Parquet
read/count operation for submission using `--master yarn --deploy-mode client`.

## SparkPi YARN smoke test

The report records that the bundled SparkPi example completed on YARN with
exit code 0. The full numerical Pi line was not retained in the source materials;
only the successful application outcome is recorded here.

## Temporal Random Forest

Configuration: Spark MLlib RandomForestRegressor, 100 trees, maxDepth 8,
12 temporal/calendar features, chronological holdout.

| Metric | Preserved value |
|---|---:|
| RMSE | 3.0825994575 sessions/hour |
| MAE | 2.2493014184 sessions/hour |
| R-squared | 0.7894505925 |

Model HDFS path:

`hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best`

Hourly target HDFS path:

`hdfs:///user/anvesha2425/ev_charging/final_hourly`

## API prediction example

Request:

```json
{
  "date": "2019-03-19",
  "hour": 14,
  "lag_1": 34,
  "lag_7": 28,
  "lag_14": 18,
  "rolling_mean_7": 20
}
```

Preserved response facts:

- Prediction: 27.2300118520335 sessions
- Model version: `temporal_rf_best-100trees-depth8`
- Inference time: 3,821 ms

## Full-range date coverage audit

| Measure | Preserved value |
|---|---:|
| Calendar days | 1,239 |
| Days with records | 1,174 |
| Days without records | 65 |
| Minimum sessions on a recorded day | 1 |
| Maximum sessions on a recorded day | 168 |
| Average sessions per recorded day | 56.852640545 |

Missing dates indicate no session records in the source, not zero-demand
observations synthesized by this audit.

## Historical HDFS cluster report (30 October 2026, 04:41)

| Metric | Preserved value |
|---|---:|
| Configured capacity | 88.93 GB |
| Present capacity | 43.24 GB |
| DFS remaining | 43.17 GB |
| DFS used | 77.02 MB |
| Live DataNodes | 3 |
| Dead DataNodes | 0 |
| Missing blocks | 0 |
| Corrupt replicas | 0 |
| Under-replicated blocks | 2 |
| Default replication factor | 2 |

The saved model directory separately returned `HEALTHY`: three non-empty blocks
were present, each with two live replicas. The two under-replicated blocks in the
cluster-wide report were elsewhere in HDFS and were not in the model directory.
This is a dated operator record, not a current status after the VirtualBox guests
were shut down.
