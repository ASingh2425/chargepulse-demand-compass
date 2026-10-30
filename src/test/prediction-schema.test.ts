import { describe, expect, it } from "vitest";
import { deriveCalendar, demoEstimate, predictionInputSchema } from "@/lib/prediction-schema";

const base = { date: "2019-06-01", hour: 18, day_of_week: 7, month: 6, day_of_month: 1, is_weekend: 1 as const, lag_1: 5, lag_7: 5, lag_14: 5, rolling_mean_7: 5 };

describe("prediction inputs", () => {
  it("derives Spark dayofweek (Saturday 2019-06-01 = 7, weekend)", () => {
    expect(deriveCalendar("2019-06-01")).toEqual({ day_of_week: 7, month: 6, day_of_month: 1, is_weekend: 1 });
  });
  it("rejects hour 13 and 24", () => {
    expect(predictionInputSchema.safeParse({ ...base, hour: 13 }).success).toBe(false);
    expect(predictionInputSchema.safeParse({ ...base, hour: 24 }).success).toBe(false);
  });
  it("requires all lag features", () => {
    const { lag_14: _omit, ...rest } = base;
    expect(predictionInputSchema.safeParse(rest).success).toBe(false);
  });
  it("demo estimate is deterministic", () => {
    expect(demoEstimate({ ...base, is_weekend: 0 })).toBe(5);
    expect(demoEstimate(base)).toBe(4.6);
  });
});
