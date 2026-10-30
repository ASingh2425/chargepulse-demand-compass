#!/usr/bin/env python3
"""Six-partition PySpark worker smoke test for the ChargePulse cluster.

Run with spark-submit --master yarn --deploy-mode client. The sum and partition
count must match the expected values; a Python worker version mismatch or an
unavailable executor will cause the Spark action to fail before success is printed.
"""

from __future__ import annotations

import sys

from pyspark.sql import SparkSession


def main() -> int:
    spark = SparkSession.builder.appName("ChargePulse-Cluster-Smoke-Test").getOrCreate()
    spark.sparkContext.setLogLevel("WARN")
    try:
        rdd = spark.sparkContext.parallelize(range(1, 100001), 6)
        total = rdd.sum()
        partitions = rdd.getNumPartitions()

        expected_total = 5_000_050_000
        expected_partitions = 6

        print(f"Sum: {total}")
        print(f"Partitions: {partitions}")

        if total != expected_total or partitions != expected_partitions:
            print(
                "SMOKE TEST FAILED: expected "
                f"sum={expected_total}, partitions={expected_partitions}",
                file=sys.stderr,
            )
            return 1

        print("SMOKE TEST PASSED")
        return 0
    finally:
        spark.stop()


if __name__ == "__main__":
    sys.exit(main())
