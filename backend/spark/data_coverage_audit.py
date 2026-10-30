#!/usr/bin/env python3
"""Audit dates with and without observed EV charging sessions in HDFS Parquet.

This is a standalone version of the PySpark coverage-audit fragment preserved in
the interactive project session. Missing calendar dates remain missing observations;
they are not converted to zero demand.
"""

from __future__ import annotations

import argparse
import sys

from pyspark.sql import SparkSession, functions as F


DEFAULT_INPUT = "hdfs:///user/anvesha2425/ev_charging/processed"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        default=DEFAULT_INPUT,
        help="Processed Parquet directory containing connection_ts and stationID",
    )
    parser.add_argument(
        "--max-missing",
        type=int,
        default=100,
        help="Maximum missing dates to print (default: 100)",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.max_missing < 0:
        raise ValueError("--max-missing must be zero or greater")

    spark = (
        SparkSession.builder
        .appName("ChargePulse-Data-Coverage-Audit")
        .config("spark.sql.session.timeZone", "Etc/UTC")
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")

    try:
        df = spark.read.parquet(args.input)
        required = {"connection_ts", "stationID"}
        missing = required.difference(df.columns)
        if missing:
            raise ValueError(f"Input is missing required columns: {sorted(missing)}")

        daily_audit = (
            df.withColumn("date", F.to_date("connection_ts"))
            .groupBy("date")
            .agg(
                F.count("*").alias("sessions"),
                F.countDistinct("stationID").alias("active_stations"),
            )
        )

        date_bounds = daily_audit.agg(
            F.min("date").alias("start"),
            F.max("date").alias("end"),
        ).first()
        if date_bounds["start"] is None or date_bounds["end"] is None:
            raise ValueError("No valid connection dates were found in the input.")

        calendar = spark.range(1).select(
            F.explode(
                F.sequence(
                    F.lit(date_bounds["start"]),
                    F.lit(date_bounds["end"]),
                    F.expr("INTERVAL 1 DAY"),
                )
            ).alias("date")
        )

        coverage_audit = (
            calendar.join(daily_audit, "date", "left")
            .withColumn(
                "record_status",
                F.when(F.col("sessions").isNull(), "NO RECORDS")
                .otherwise("RECORDS PRESENT"),
            )
        )

        print("DATA COVERAGE SUMMARY")
        coverage_audit.agg(
            F.count("*").alias("calendar_days"),
            F.count("sessions").alias("days_with_records"),
            F.sum(F.when(F.col("sessions").isNull(), 1).otherwise(0)).alias(
                "days_without_records"
            ),
            F.min("sessions").alias("minimum_daily_sessions"),
            F.max("sessions").alias("maximum_daily_sessions"),
            F.avg("sessions").alias("average_sessions_per_recorded_day"),
        ).show(truncate=False)

        print("DATES WITHOUT RECORDS:")
        (
            coverage_audit.filter(F.col("sessions").isNull())
            .orderBy("date")
            .show(args.max_missing, truncate=False)
        )
    finally:
        spark.stop()

    return 0


if __name__ == "__main__":
    sys.exit(main())
