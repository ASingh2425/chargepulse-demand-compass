import { z } from "zod";

// Spark SQL dayofweek convention: 1 = Sunday … 7 = Saturday.
export function deriveCalendar(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day_of_week = dt.getUTCDay() + 1;
  return {
    day_of_week,
    month: m,
    day_of_month: d,
    is_weekend: day_of_week === 1 || day_of_week === 7 ? 1 : 0,
  } as const;
}

const lag = z.number({ invalid_type_error: "Required" }).finite().min(0, "Must be ≥ 0").max(1000, "Unrealistically large");

export const predictionInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  hour: z.number().int().min(14, "Hour must be 14–23").max(23, "Hour must be 14–23"),
  day_of_week: z.number().int().min(1).max(7),
  month: z.number().int().min(1).max(12),
  day_of_month: z.number().int().min(1).max(31),
  is_weekend: z.union([z.literal(0), z.literal(1)]),
  lag_1: lag,
  lag_7: lag,
  lag_14: lag,
  rolling_mean_7: lag,
});

export type PredictionInput = z.infer<typeof predictionInputSchema>;

export const predictionResponseSchema = z.object({
  prediction: z.number().finite(),
  model_name: z.string(),
  model_version: z.string(),
  inference_ms: z.number().optional(),
});

/**
 * Illustrative DEMO estimate. NOT model output: a fixed weighted blend of the
 * lag features (weights loosely follow RF feature importance) with a small
 * weekend adjustment. Deterministic so demos are reproducible.
 */
export function demoEstimate(i: Pick<PredictionInput, "lag_1" | "lag_7" | "lag_14" | "rolling_mean_7" | "is_weekend">) {
  const blend = (0.36 * i.lag_14 + 0.18 * i.rolling_mean_7 + 0.14 * i.lag_1 + 0.12 * i.lag_7) / 0.8;
  const adjusted = i.is_weekend ? blend * 0.92 : blend;
  return Math.round(adjusted * 100) / 100;
}
