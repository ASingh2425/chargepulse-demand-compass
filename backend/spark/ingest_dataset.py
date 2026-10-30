#!/usr/bin/env python3
"""Ingest ChargePulse output.csv and create the 18-column processed Parquet dataset.

The original 13 ACN-Data source fields are preserved. Five derived fields are added:
connection_ts, disconnect_ts, charging_duration_minutes, connection_hour, and
connection_day_of_week.

This is a reproducible reconstruction from the preserved ChargePulse schema,
transformation definitions, HDFS paths, and report outputs; it is not represented
as a byte-for-byte copy of an unavailable historical script.
"""

from __future__ import annotations

import argparse
import sys
from typing import List

from pyspark.sql import DataFrame, SparkSession, functions as F
from pyspark.sql.types import StructField, StructType, StringType

DEFAULT_INPUT = "hdfs:///user/anvesha2425/ev_charging/raw/output.csv"
DEFAULT_OUTPUT = "hdfs:///user/anvesha2425/ev_charging/processed"
EXPECTED_RAW_ROWS = 66_745

RAW_COLUMNS: List[str] = [
    "_id",
    "clusterID",
    "connectionTime",
    "disconnectTime",
    "doneChargingTime",
    "kWhDelivered",
    "sessionID",
    "siteID",
    "spaceID",
    "stationID",
    "timezone",
    "userID",
    "userInputs",
]

RAW_SCHEMA = StructType(
    [StructField(name, StringType(), nullable=True) for name in RAW_COLUMNS]
)

DERIVED_COLUMNS: List[str] = [
    "connection_ts",
    "disconnect_ts",
    "charging_duration_minutes",
    "connection_hour",
    "connection_day_of_week",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default=DEFAULT_INPUT, help="Local or HDFS output.csv path")
    parser.add_argument("--output", default=DEFAULT_OUTPUT, help="Processed Parquet output path")
    parser.add_argument(
        "--mode",
        choices=("overwrite", "errorifexists", "append"),
        default="overwrite",
        help="Parquet write mode (default: overwrite the derived output directory)",
    )
    parser.add_argument(
        "--expected-rows",
        type=int,
        default=EXPECTED_RAW_ROWS,
        help="Historical reference row count used for a warning only (default: 66745)",
    )
    return parser.parse_args()


def read_source(spark: SparkSession, path: str) -> DataFrame:
    """Read the quoted CSV with an explicit 13-column string schema."""
    return (
        spark.read.format("csv")
        .option("header", "true")
        .option("multiLine", "true")
        .option("quote", '"')
        .option("escape", '"')
        .option("mode", "PERMISSIVE")
        .option("enforceSchema", "false")
        .schema(RAW_SCHEMA)
        .load(path)
    )


def add_preprocessing_columns(raw: DataFrame) -> DataFrame:
    """Parse RFC-1123 timestamps and append the five documented derived fields."""
    parsed = (
        raw.withColumn(
            "connection_ts",
            F.to_timestamp(F.col("connectionTime"), "EEE, dd MMM yyyy HH:mm:ss z"),
        )
        .withColumn(
            "disconnect_ts",
            F.to_timestamp(F.col("disconnectTime"), "EEE, dd MMM yyyy HH:mm:ss z"),
        )
    )

    duration_seconds = F.unix_timestamp("disconnect_ts") - F.unix_timestamp("connection_ts")
    processed = (
        parsed.withColumn(
            "charging_duration_minutes",
            F.when(
                F.col("connection_ts").isNotNull()
                & F.col("disconnect_ts").isNotNull()
                & (F.col("disconnect_ts") >= F.col("connection_ts")),
                duration_seconds / F.lit(60.0),
            ).otherwise(F.lit(None).cast("double")),
        )
        .withColumn("connection_hour", F.hour("connection_ts"))
        .withColumn("connection_day_of_week", F.dayofweek("connection_ts"))
    )
    return processed.select(*RAW_COLUMNS, *DERIVED_COLUMNS)


def main() -> int:
    args = parse_args()
    if args.expected_rows < 0:
        raise ValueError("--expected-rows must be zero or greater")

    spark = (
        SparkSession.builder.appName("ChargePulse-Dataset-Ingestion-Preprocessing")
        .config("spark.sql.session.timeZone", "Etc/UTC")
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")

    try:
        print(f"Input CSV: {args.input}")
        raw = read_source(spark, args.input)

        missing_columns = [name for name in RAW_COLUMNS if name not in raw.columns]
        if missing_columns:
            raise ValueError(f"CSV is missing expected ACN-Data columns: {missing_columns}")

        raw_count = raw.count()
        print(f"Raw records: {raw_count}")
        print(f"Raw columns: {len(raw.columns)}")
        if args.expected_rows and raw_count != args.expected_rows:
            print(
                f"WARNING: historical reference is {args.expected_rows:,} rows; "
                f"this input contains {raw_count:,} rows.",
                file=sys.stderr,
            )

        processed = add_preprocessing_columns(raw)
        processed_count = processed.count()
        invalid_connections = processed.filter(F.col("connection_ts").isNull()).count()

        if processed_count != raw_count:
            raise RuntimeError(
                f"Row-count preservation failed: raw={raw_count}, processed={processed_count}"
            )

        processed.write.mode(args.mode).parquet(args.output)

        print(f"Processed records: {processed_count}")
        print(f"Processed columns: {len(processed.columns)}")
        print(f"Unparsed connection timestamps: {invalid_connections}")
        print(f"Processed Parquet saved to: {args.output}")
        print("Schema fields:")
        for field in processed.schema.fields:
            print(f"  {field.name}: {field.dataType.simpleString()}")
    finally:
        spark.stop()

    return 0


if __name__ == "__main__":
    sys.exit(main())
