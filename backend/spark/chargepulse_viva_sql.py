#!/usr/bin/env python3
"""ChargePulse Spark SQL/DataFrame + MLlib pipeline.

This script starts from the processed ACN-Data Parquet dataset already stored in HDFS,
rebuilds the observed hourly-session target and temporal features, trains a Spark MLlib
Random Forest, evaluates it on a chronological holdout, and optionally persists outputs.

The original interactive work is preserved in the conversation as REPL fragments and
execution evidence. This is a clean, consolidated reconstruction of that workflow.
"""

from __future__ import annotations

import argparse
import math
import sys
from typing import Sequence

from pyspark.ml.feature import VectorAssembler
from pyspark.ml.regression import RandomForestRegressor
from pyspark.ml.evaluation import RegressionEvaluator
from pyspark.sql import DataFrame, SparkSession, functions as F
from pyspark.sql.window import Window

DEFAULT_INPUT = "hdfs:///user/anvesha2425/ev_charging/processed"
DEFAULT_HOURLY_OUTPUT = "hdfs:///user/anvesha2425/ev_charging/final_hourly"
DEFAULT_MODEL_OUTPUT = "hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best"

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

START_DATE = "2019-03-01"
END_DATE = "2020-02-29"
HOUR_START = 14
HOUR_END = 23
HOLDOUT_START = "2019-12-18"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default=DEFAULT_INPUT,
                        help="HDFS directory containing processed 18-column Parquet data")
    parser.add_argument("--hourly-output", default=DEFAULT_HOURLY_OUTPUT,
                        help="HDFS path for the 7-column hourly target table")
    parser.add_argument("--model-output", default=DEFAULT_MODEL_OUTPUT,
                        help="HDFS path for the saved RandomForestRegressionModel")
    parser.add_argument("--write-hourly", action="store_true",
                        help="Overwrite --hourly-output with rebuilt hourly data")
    parser.add_argument("--save-model", action="store_true",
                        help="Overwrite --model-output with the newly trained model")
    parser.add_argument("--num-trees", type=int, default=100)
    parser.add_argument("--max-depth", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42,
                        help="Explicit seed for repeatable future retraining; the seed used in the original interactive run was not retained")
    parser.add_argument("--shuffle-partitions", type=int, default=12)
    return parser.parse_args()


def build_hourly_target(spark: SparkSession, processed: DataFrame) -> DataFrame:
    required = {"connection_ts"}
    missing = required.difference(processed.columns)
    if missing:
        raise ValueError(
            f"Processed Parquet is missing required columns: {sorted(missing)}. "
            "Expected the enriched 18-column processed dataset."
        )

    selected = (
        processed
        .withColumn("date", F.to_date(F.col("connection_ts")))
        .withColumn("hour", F.hour(F.col("connection_ts")))
        .filter(
            (F.col("date") >= F.lit(START_DATE))
            & (F.col("date") <= F.lit(END_DATE))
            & F.col("hour").between(HOUR_START, HOUR_END)
        )
    )

    hourly = (
        selected
        .groupBy("date", "hour")
        .agg(F.count(F.lit(1)).alias("sessions"))
        .withColumn("day_of_week", F.dayofweek("date"))
        .withColumn("month", F.month("date"))
        .withColumn("day_of_month", F.dayofmonth("date"))
        .withColumn(
            "is_weekend",
            F.when(F.col("day_of_week").isin(1, 7), F.lit(1)).otherwise(F.lit(0)),
        )
        .select("date", "hour", "sessions", "day_of_week", "month", "day_of_month", "is_weekend")
        .orderBy("date", "hour")
    )
    return hourly


def build_temporal_features(spark: SparkSession, hourly: DataFrame) -> DataFrame:
    # Build every date x selected-hour combination. Missing observations stay null;
    # they are not imputed as zero-demand hours.
    bounds = hourly.agg(F.min("date").alias("min_date"), F.max("date").alias("max_date")).first()
    if bounds["min_date"] is None or bounds["max_date"] is None:
        raise ValueError("Hourly target is empty; check the input path and date/time filters.")

    calendar = spark.sql(
        "SELECT explode(sequence(" 
        f"to_date('{bounds['min_date']}'), to_date('{bounds['max_date']}'), interval 1 day"
        ")) AS date"
    )
    hours = spark.createDataFrame([(h,) for h in range(HOUR_START, HOUR_END + 1)], ["hour"])
    complete = calendar.crossJoin(hours).join(
        hourly.select("date", "hour", "sessions"), ["date", "hour"], "left"
    )

    order_by_date = Window.partitionBy("hour").orderBy("date")
    previous_seven_days = order_by_date.rowsBetween(-7, -1)

    temporal = (
        complete
        .withColumn("lag_1", F.lag("sessions", 1).over(order_by_date))
        .withColumn("lag_7", F.lag("sessions", 7).over(order_by_date))
        .withColumn("lag_14", F.lag("sessions", 14).over(order_by_date))
        .withColumn("rolling_mean_7", F.avg("sessions").over(previous_seven_days))
        .filter(
            F.col("sessions").isNotNull()
            & F.col("lag_1").isNotNull()
            & F.col("lag_7").isNotNull()
            & F.col("lag_14").isNotNull()
            & F.col("rolling_mean_7").isNotNull()
        )
    )

    # Calendar features are derived again here because the lag/grid join intentionally
    # retains only date, hour and target before adding the temporal lag columns.
    two_pi = F.lit(2.0 * math.pi)
    temporal = (
        temporal
        .withColumn("day_of_week", F.dayofweek("date"))  # Spark: Sunday=1 ... Saturday=7
        .withColumn("month", F.month("date"))
        .withColumn("day_of_month", F.dayofmonth("date"))
        .withColumn("is_weekend", F.when(F.col("day_of_week").isin(1, 7), 1).otherwise(0))
        .withColumn("hour_sin", F.sin(two_pi * F.col("hour") / F.lit(24.0)))
        .withColumn("hour_cos", F.cos(two_pi * F.col("hour") / F.lit(24.0)))
        .withColumn("dow_sin", F.sin(two_pi * (F.col("day_of_week") - F.lit(1)) / F.lit(7.0)))
        .withColumn("dow_cos", F.cos(two_pi * (F.col("day_of_week") - F.lit(1)) / F.lit(7.0)))
        .withColumn("month_sin", F.sin(two_pi * (F.col("month") - F.lit(1)) / F.lit(12.0)))
        .withColumn("month_cos", F.cos(two_pi * (F.col("month") - F.lit(1)) / F.lit(12.0)))
    )

    return temporal.select(
        "date", "hour", "sessions", *FEATURE_COLUMNS
    ).orderBy("date", "hour")


def evaluate(predictions: DataFrame, metric: str) -> float:
    evaluator = RegressionEvaluator(
        labelCol="sessions", predictionCol="prediction", metricName=metric
    )
    return float(evaluator.evaluate(predictions))


def main() -> int:
    args = parse_args()
    if args.num_trees < 1 or args.max_depth < 1:
        raise ValueError("--num-trees and --max-depth must be positive integers.")

    spark = (
        SparkSession.builder
        .appName("ChargePulse-Temporal-RandomForest")
        .config("spark.sql.session.timeZone", "Etc/UTC")
        .config("spark.sql.shuffle.partitions", str(args.shuffle_partitions))
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")

    try:
        print("Reading processed Parquet from:", args.input)
        processed = spark.read.parquet(args.input)
        print("Processed columns:", processed.columns)

        hourly = build_hourly_target(spark, processed)
        hourly_count = hourly.count()
        print(f"Hourly target rows: {hourly_count} (historical reference: 3212)")
        print("Hourly target schema:")
        hourly.printSchema()

        if args.write_hourly:
            print("Writing hourly table to:", args.hourly_output)
            hourly.write.mode("overwrite").parquet(args.hourly_output)
            print("Hourly target saved.")

        temporal = build_temporal_features(spark, hourly)
        temporal_count = temporal.count()
        print(f"Model-ready rows: {temporal_count} (historical reference: 2370)")
        print("Model features:", FEATURE_COLUMNS)

        assembler = VectorAssembler(
            inputCols=FEATURE_COLUMNS,
            outputCol="features",
            handleInvalid="error",
        )
        assembled = assembler.transform(temporal).select("date", "sessions", "features")

        train = assembled.filter(F.col("date") < F.lit(HOLDOUT_START))
        test = assembled.filter(F.col("date") >= F.lit(HOLDOUT_START))
        train_count, test_count = train.count(), test.count()
        print(f"Chronological split: train={train_count}, test={test_count}")
        print(f"Train dates: 2019-03-15 through 2019-12-17 (expected 1950 rows)")
        print(f"Test dates: {HOLDOUT_START} through {END_DATE} (expected 420 rows)")

        rf = RandomForestRegressor(
            featuresCol="features",
            labelCol="sessions",
            predictionCol="prediction",
            numTrees=args.num_trees,
            maxDepth=args.max_depth,
            seed=args.seed,
        )
        model = rf.fit(train)
        predictions = model.transform(test).cache()

        rmse = evaluate(predictions, "rmse")
        mae = evaluate(predictions, "mae")
        r2 = evaluate(predictions, "r2")
        print("\n========== TEMPORAL RANDOM FOREST RESULTS ==========")
        print(f"Trees: {args.num_trees}")
        print(f"Maximum depth: {args.max_depth}")
        print(f"Features: {len(FEATURE_COLUMNS)}")
        print(f"RMSE: {rmse:.6f} sessions/hour")
        print(f"MAE : {mae:.6f} sessions/hour")
        print(f"R²  : {r2:.6f}")
        print("Historical best interactive run: RMSE=3.082599, MAE=2.249301, R²=0.789451")
        print("Note: original training seed was not retained, so a fresh fit may not reproduce the historical metrics exactly.")

        importance = model.featureImportances.toArray().tolist()
        print("\nFeature importance:")
        for name, value in sorted(zip(FEATURE_COLUMNS, importance), key=lambda x: x[1], reverse=True):
            print(f"  {name:18s} {value:.6f} ({value * 100:.2f}%)")

        print("\nSample holdout predictions:")
        predictions.orderBy("date").show(12, truncate=False)

        if args.save_model:
            print("Saving newly trained model to:", args.model_output)
            model.write().overwrite().save(args.model_output)
            print("Model saved successfully.")
        else:
            print("Model was not overwritten. Pass --save-model only when you intend to replace the saved HDFS model.")

        predictions.unpersist()
    finally:
        spark.stop()

    return 0


if __name__ == "__main__":
    sys.exit(main())