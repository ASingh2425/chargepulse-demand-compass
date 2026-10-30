#!/usr/bin/env python3
"""ChargePulse Spark-on-YARN demo: read the final hourly Parquet data from HDFS.

The HDFS path and printed count match the interactive verification preserved in
ChargePulse report page 12. Submit this file with --master yarn and client mode.
"""

from __future__ import annotations

import argparse
import sys

from pyspark.sql import SparkSession

DEFAULT_INPUT = "hdfs:///user/anvesha2425/ev_charging/final_hourly"
EXPECTED_ROWS = 3_212


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default=DEFAULT_INPUT, help="Hourly Parquet directory in HDFS")
    parser.add_argument(
        "--expected-rows",
        type=int,
        default=EXPECTED_ROWS,
        help="Historical count used for a comparison message (default: 3212)",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    spark = SparkSession.builder.appName("ChargePulse-YARN-HDFS-Readback-Demo").getOrCreate()
    spark.sparkContext.setLogLevel("WARN")
    try:
        saved_df = spark.read.parquet(args.input)
        actual_rows = saved_df.count()
        # Exact output line preserved in the report's HDFS read-back terminal capture.
        print(f"HDFS verification: {actual_rows}")
        if actual_rows != args.expected_rows:
            print(
                f"NOTE: historical reference is {args.expected_rows}; current count is {actual_rows}.",
                file=sys.stderr,
            )
            return 2
        return 0
    finally:
        spark.stop()


if __name__ == "__main__":
    sys.exit(main())
