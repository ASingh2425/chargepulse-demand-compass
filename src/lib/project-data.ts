// Verified project facts. Edit here only when the underlying analysis changes.
export const DATASET = {
  sessions: 66745,
  stations: 115,
  sites: 3,
  hourlyObservations: 3212,
  historyStart: "2018-04-25",
  historyEnd: "2021-09-14",
  periodStart: "2019-03-01",
  periodEnd: "2020-02-29",
  hourStart: 14,
  hourEnd: 23,
  // 365 dates with at least one recorded session x 10 target hours = 3,650 slots; 3,212 observed, 438 unknown.
  possibleSlots: 365 * 10,
  coveragePct: 88,
};

export const MODEL_PATH = "hdfs:///user/anvesha2425/ev_charging/models/temporal_rf_best";

export const BEST_MODEL = {
  name: "Temporal Random Forest",
  trees: 100,
  maxDepth: 8,
  r2: 0.7894505925,
  rmse: 3.0825994575,
  mae: 2.2493014184,
  evaluation: "Preliminary rolling one-step-ahead holdout",
};

export type ModelRun = {
  model: string;
  config: string;
  r2: number;
  rmse?: number;
  mae?: number;
  evaluation: string;
  group: "temporal-holdout" | "final-holdout" | "baseline";
};

export const MODEL_RUNS: ModelRun[] = [
  { model: "Temporal RF (best)", config: "100 trees · depth 8", r2: 0.7894505925, rmse: 3.0825994575, mae: 2.2493014184, evaluation: "Preliminary rolling one-step-ahead holdout", group: "temporal-holdout" },
  { model: "Temporal RF variant", config: "50 trees · depth 5", r2: 0.7721551186, rmse: 3.2067102804, mae: 2.3427135586, evaluation: "Final holdout", group: "final-holdout" },
  { model: "Random Forest baseline", config: "No temporal lags", r2: 0.5965599647, evaluation: "Baseline evaluation run", group: "baseline" },
  { model: "Linear Regression", config: "Baseline features", r2: 0.5545666805, evaluation: "Baseline evaluation run", group: "baseline" },
  { model: "Gradient-Boosted Trees", config: "Baseline features", r2: 0.506, evaluation: "Baseline evaluation run", group: "baseline" },
];

export const FEATURE_IMPORTANCE = [
  { feature: "lag_14", value: 0.3569108563 },
  { feature: "rolling_mean_7", value: 0.1833496345 },
  { feature: "lag_1", value: 0.1351899718 },
  { feature: "lag_7", value: 0.1188648102 },
  { feature: "hour_cos", value: 0.0753895686 },
  { feature: "is_weekend", value: 0.0395411999 },
  { feature: "dow_sin", value: 0.0235828202 },
  { feature: "hour_sin", value: 0.016080665 },
  { feature: "dow_cos", value: 0.0149573756 },
  { feature: "day_of_month", value: 0.0143643048 },
  { feature: "month_cos", value: 0.011440077 },
  { feature: "month_sin", value: 0.0103287161 },
];

export const CLUSTER_NODES = [
  { host: "bda-master", role: "NameNode · DataNode · ResourceManager · Inference host" },
  { host: "bda-worker", role: "DataNode · NodeManager" },
  { host: "bda-worker2", role: "DataNode · NodeManager" },
];


/**
 * Operator-verified infrastructure snapshot from bda-master on 30 Oct 2026.
 * This is deliberately separate from the live FastAPI /health check:
 * the web app does not poll the NameNode or YARN ResourceManager.
 */
export const INFRA_VERIFICATION = {
  checkedOn: "30 Oct 2026",
  liveDataNodes: 3,
  totalDataNodes: 3,
  clusterMissingBlocks: 0,
  clusterUnderReplicatedBlocks: 2,
  modelFsckStatus: "HEALTHY",
  modelDataBlocks: 3,
  modelLiveReplicasPerBlock: 2,
  modelMissingBlocks: 0,
  modelCorruptBlocks: 0,
  modelUnderReplicatedBlocks: 0,
};

export const DATASET_ANALYSIS = {
  rawSessionsInSelectedPeriod: 29150,
  daysWithObservedSessions: 365,
  modelReadyRows: 2370,
  developmentRows: 1950,
  holdoutRows: 420,
};

export const OBSERVED_HOURLY_PROFILE = [
  { hour: 14, meanSessions: 18.858 },
  { hour: 15, meanSessions: 11.000 },
  { hour: 16, meanSessions: 8.054 },
  { hour: 17, meanSessions: 6.145 },
  { hour: 18, meanSessions: 4.781 },
  { hour: 19, meanSessions: 4.560 },
  { hour: 20, meanSessions: 4.220 },
  { hour: 21, meanSessions: 4.070 },
  { hour: 22, meanSessions: 3.935 },
  { hour: 23, meanSessions: 3.880 },
];
