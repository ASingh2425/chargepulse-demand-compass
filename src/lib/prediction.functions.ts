import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { demoEstimate, predictionInputSchema, predictionResponseSchema, type PredictionInput } from "./prediction-schema";

export type HistoryRow = {
  id: string;
  created_at: string;
  input_date: string;
  input_hour: number;
  inputs: PredictionInput;
  prediction: number | null;
  model_name: string | null;
  model_version: string | null;
  mode: "live" | "demo";
  status: "success" | "unavailable" | "error";
  error_message: string | null;
  inference_ms: number | null;
};

// In-memory fallback, used only when the database write/read fails.
const memoryHistory: HistoryRow[] = [];

function serviceUrl(): string | null {
  // Server-only configuration. Never expose the inference URL or token via VITE_* variables.
  const url = process.env["PREDICTION_API_URL"];
  return url ? url.replace(/\/+$/, "") : null;
}

async function persist(row: Omit<HistoryRow, "id" | "created_at">): Promise<{ row: HistoryRow; storage: "database" | "memory" }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("prediction_history").insert(row as never).select().single();
    if (error) throw error;
    return { row: data as unknown as HistoryRow, storage: "database" };
  } catch (e) {
    console.error("prediction_history insert failed, using memory", e);
    const r: HistoryRow = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    memoryHistory.unshift(r);
    return { row: r, storage: "memory" };
  }
}

export type ServiceStatus = {
  configured: boolean;
  reachable: boolean;
  checkedAt: string;
  latencyMs?: number;
  health?: { status?: string; model_loaded?: boolean; model_name?: string; model_version?: string };
  error?: string;
};

export const getServiceStatus = createServerFn({ method: "GET" }).handler(async (): Promise<ServiceStatus> => {
  const url = serviceUrl();
  const checkedAt = new Date().toISOString();
  if (!url) return { configured: false, reachable: false, checkedAt };
  const t0 = Date.now();
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { configured: true, reachable: false, checkedAt, error: `Health check returned HTTP ${res.status}` };
    const health = (await res.json().catch(() => ({}))) as ServiceStatus["health"];
    return { configured: true, reachable: true, checkedAt, latencyMs: Date.now() - t0, health };
  } catch (e) {
    console.error("health check failed", e);
    return { configured: true, reachable: false, checkedAt, error: "Service did not respond within 5 s" };
  }
});

export type PredictResult = { row: HistoryRow; storage: "database" | "memory" };

export const runPrediction = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ mode: z.enum(["live", "demo"]), inputs: predictionInputSchema }).parse(input))
  .handler(async ({ data }): Promise<PredictResult> => {
    const { inputs, mode } = data;
    const base = { input_date: inputs.date, input_hour: inputs.hour, inputs, mode } as const;

    if (mode === "demo") {
      return persist({ ...base, prediction: demoEstimate(inputs), model_name: "DEMO illustrative estimate (not ML)", model_version: "demo-weighted-lag-v1", status: "success", error_message: null, inference_ms: null });
    }

    const url = serviceUrl();
    if (!url) {
      return persist({ ...base, prediction: null, model_name: null, model_version: null, status: "unavailable", error_message: "Prediction service is not configured", inference_ms: null });
    }
    try {
      const apiToken = process.env["PREDICTION_API_TOKEN"];
      if (!apiToken) {
        throw new Error("PREDICTION_API_TOKEN is not configured on the server");
      }
      const t0 = Date.now();
      const res = await fetch(`${url}/predict`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(inputs),
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error(`Inference service returned HTTP ${res.status}`);
      const parsed = predictionResponseSchema.safeParse(await res.json());
      if (!parsed.success) throw new Error("Inference service returned an unexpected response shape");
      return persist({ ...base, prediction: parsed.data.prediction, model_name: parsed.data.model_name, model_version: parsed.data.model_version, status: "success", error_message: null, inference_ms: parsed.data.inference_ms ?? Date.now() - t0 });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      const unreachable = e instanceof Error && (e.name === "TimeoutError" || e.name === "TypeError");
      return persist({ ...base, prediction: null, model_name: null, model_version: null, status: unreachable ? "unavailable" : "error", error_message: unreachable ? "Inference service unreachable" : msg, inference_ms: null });
    }
  });

export const listHistory = createServerFn({ method: "GET" }).handler(async (): Promise<{ rows: HistoryRow[]; storage: "database" | "memory" }> => {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("prediction_history").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return { rows: [...memoryHistory, ...((data ?? []) as unknown as HistoryRow[])], storage: "database" };
  } catch (e) {
    console.error("history read failed", e);
    return { rows: memoryHistory, storage: "memory" };
  }
});
