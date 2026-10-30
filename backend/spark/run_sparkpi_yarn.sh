#!/usr/bin/env bash
# Run the Spark 3.5.6 built-in SparkPi example through YARN in client mode.
set -euo pipefail

SPARK_HOME="${SPARK_HOME:-$HOME/spark-3.5.6-bin-hadoop3}"
EXAMPLES_JAR="$SPARK_HOME/examples/jars/spark-examples_2.12-3.5.6.jar"
PARTITIONS="${1:-10}"

if [[ ! -x "$SPARK_HOME/bin/spark-submit" ]]; then
  echo "ERROR: spark-submit not found under SPARK_HOME=$SPARK_HOME" >&2
  exit 1
fi
if [[ ! -f "$EXAMPLES_JAR" ]]; then
  echo "ERROR: Spark examples JAR not found: $EXAMPLES_JAR" >&2
  exit 1
fi

"$SPARK_HOME/bin/spark-submit" \
  --class org.apache.spark.examples.SparkPi \
  --master yarn \
  --deploy-mode client \
  "$EXAMPLES_JAR" "$PARTITIONS"

# The historical report records that the SparkPi application exited successfully.
echo "SparkPi submission completed successfully (spark-submit exit code: 0)."
