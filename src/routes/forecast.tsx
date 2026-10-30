import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, PlugZap, Unplug } from "lucide-react";
import { toast } from "sonner";
import { runPrediction, type PredictResult } from "@/lib/prediction.functions";
import { deriveCalendar, predictionInputSchema } from "@/lib/prediction-schema";
import { historyQuery, serviceStatusQuery } from "@/lib/queries";
import { DATASET } from "@/lib/project-data";
import { Caveat, ModeBadge, PageHeader, Panel } from "@/components/status";
import { HistoryTable } from "@/components/history-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/forecast")({
  head: () => ({
    meta: [
      { title: "Demand Forecast — ChargePulse" },
      { name: "description", content: "Request a one-step-ahead hourly EV charging demand prediction from the Spark MLlib Random Forest." },
      { property: "og:title", content: "Demand Forecast — ChargePulse" },
      { property: "og:description", content: "One-step-ahead hourly EV charging demand prediction with lag features." },
    ],
  }),
  component: Forecast,
});

const HOURS = Array.from({ length: 10 }, (_, i) => 14 + i);
const LAGS = [
  { key: "lag_1", label: "lag_1", hint: "Sessions in the previous observed hour slot" },
  { key: "lag_7", label: "lag_7", hint: "Sessions 7 days earlier, same hour" },
  { key: "lag_14", label: "lag_14", hint: "Sessions 14 days earlier, same hour" },
  { key: "rolling_mean_7", label: "rolling_mean_7", hint: "Mean over the prior 7 observations" },
] as const;
type LagKey = (typeof LAGS)[number]["key"];
const DOW = ["", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Forecast() {
  const qc = useQueryClient();
  const status = useQuery(serviceStatusQuery);
  const history = useQuery(historyQuery);
  const predict = useServerFn(runPrediction);

  const [date, setDate] = useState("2020-02-10");
  const [hour, setHour] = useState<string>("18");
  const [lags, setLags] = useState<Record<LagKey, string>>({ lag_1: "", lag_7: "", lag_14: "", rolling_mean_7: "" });
  const [demo, setDemo] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<PredictResult | null>(null);

  const live = status.data?.configured && status.data.reachable;
  const cal = useMemo(() => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? deriveCalendar(date) : null), [date]);
  const outOfPeriod = date && (date < DATASET.periodStart || date > DATASET.periodEnd);

  const mutation = useMutation({
    mutationFn: (payload: Parameters<typeof predict>[0]) => predict(payload),
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: historyQuery.queryKey });
      if (r.row.status !== "success") toast.error(r.row.error_message ?? "Prediction failed");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Request failed"),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cal) return setErrors({ date: "Pick a valid date" });
    const candidate = {
      date,
      hour: Number(hour),
      ...cal,
      ...Object.fromEntries(LAGS.map((l) => [l.key, lags[l.key].trim() === "" ? undefined : Number(lags[l.key])])),
    };
    const parsed = predictionInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[String(i.path[0])] = i.message === "Required" || i.code === "invalid_type" ? "Required" : i.message;
      return setErrors(errs);
    }
    setErrors({});
    mutation.mutate({ data: { mode: demo ? "demo" : "live", inputs: parsed.data } });
  }

  const canSubmit = demo || live;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inference"
        title="Demand Forecast"
        description="Predict observed charging sessions for a single date-hour slot. The Random Forest is a rolling one-step-ahead model: it needs the actual recent lag values for that slot, so it is not suited to arbitrary long-range forecasting."
        right={<ServiceCard />}
      />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Request parameters" subtitle="All lag features are required. Calendar fields are derived from the date (Spark dayofweek: 1 = Sunday).">
          <form onSubmit={submit} className="space-y-6" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date" error={errors.date}>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Hour (14–23)" error={errors.hour}>
                <Select value={hour} onValueChange={setHour}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {HOURS.map((h) => <SelectItem key={h} value={String(h)}>{h}:00</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {outOfPeriod && (
              <Caveat>This date is outside the analysed period ({DATASET.periodStart} → {DATASET.periodEnd}). The model can still be queried, but behaviour outside the training window is unverified.</Caveat>
            )}

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
              {[
                ["day_of_week", cal ? `${cal.day_of_week} · ${DOW[cal.day_of_week].slice(0, 3)}` : "—"],
                ["month", cal?.month ?? "—"],
                ["day_of_month", cal?.day_of_month ?? "—"],
                ["is_weekend", cal?.is_weekend ?? "—"],
              ].map(([k, v]) => (
                <div key={k} className="bg-panel px-3 py-2.5">
                  <div className="font-mono text-[10px] text-muted-foreground">{k}</div>
                  <div className="font-mono text-sm">{v}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {LAGS.map((l) => (
                <Field key={l.key} label={<span className="font-mono">{l.label}</span>} hint={l.hint} error={errors[l.key]}>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    placeholder="e.g. 6"
                    value={lags[l.key]}
                    onChange={(e) => setLags((s) => ({ ...s, [l.key]: e.target.value }))}
                    aria-invalid={!!errors[l.key]}
                  />
                </Field>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={demo} onCheckedChange={setDemo} />
                <span>
                  Demo mode <span className="text-muted-foreground">— illustrative estimate, not the ML model</span>
                </span>
              </label>
              <Button type="submit" disabled={!canSubmit || mutation.isPending} variant={demo ? "secondary" : "default"}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <PlugZap />}
                {demo ? "Run demo estimate" : "Predict with live model"}
              </Button>
            </div>
            {!canSubmit && !status.isLoading && (
              <p className="text-right text-xs text-warning">Live prediction is disabled until the ML service is connected. Enable Demo mode to explore the workflow.</p>
            )}
          </form>
        </Panel>

        <div className="space-y-6">
          <ResultPanel result={result} pending={mutation.isPending} />
          <HowItWorks />
        </div>
      </div>

      <Panel title="Recent requests" right={<Link to="/history" className="text-xs text-primary">All history →</Link>}>
        {history.isLoading ? <div className="h-24 animate-pulse rounded bg-muted/40" /> : <HistoryTable rows={(history.data?.rows ?? []).slice(0, 6)} compact />}
      </Panel>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: React.ReactNode; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
      {error ? <p className="text-[11px] text-destructive">{error}</p> : hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ServiceCard() {
  const { data, isLoading, refetch, isFetching } = useQuery(serviceStatusQuery);
  const state = isLoading ? "checking" : !data?.configured ? "unconfigured" : data.reachable ? "connected" : "unreachable";
  return (
    <div className="panel flex items-center gap-3 px-4 py-3">
      {state === "connected" ? <CheckCircle2 className="size-5 text-success" /> : <Unplug className="size-5 text-muted-foreground" />}
      <div className="text-xs">
        <div className="font-medium">
          {state === "checking" && "Checking ML service…"}
          {state === "unconfigured" && "ML service not connected"}
          {state === "unreachable" && "ML service unreachable"}
          {state === "connected" && `Live model connected${data?.health?.model_version ? ` · ${data.health.model_version}` : ""}`}
        </div>
        <div className="text-muted-foreground">{data?.error ?? (state === "unconfigured" ? "No PREDICTION_API_URL set" : data ? `Checked ${new Date(data.checkedAt).toLocaleTimeString()}` : "")}</div>
      </div>
      <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching}>{isFetching ? <Loader2 className="animate-spin" /> : "Recheck"}</Button>
    </div>
  );
}

function ResultPanel({ result, pending }: { result: PredictResult | null; pending: boolean }) {
  const status = useQuery(serviceStatusQuery);
  if (pending)
    return (
      <Panel title="Result">
        <div className="flex h-40 items-center justify-center gap-3 text-sm text-muted-foreground"><Loader2 className="animate-spin text-primary" /> Sending request…</div>
      </Panel>
    );
  if (!result) {
    const notConnected = !status.isLoading && !(status.data?.configured && status.data.reachable);
    return (
      <Panel title="Result">
        {notConnected ? (
          <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Unplug className="size-4 text-warning" /> ML service not connected</div>
            <ol className="list-decimal space-y-1 pl-4">
              <li>Run the FastAPI inference service on <span className="font-mono text-foreground">bda-master</span>, loading the model from HDFS.</li>
              <li>Expose it over HTTPS (for example via a secure tunnel) — private cluster addresses are not reachable from the cloud.</li>
              <li>Save its base URL as the <span className="font-mono text-foreground">PREDICTION_API_URL</span> secret.</li>
            </ol>
            <Link to="/infrastructure" className="text-primary">Read the integration contract →</Link>
          </div>
        ) : (
          <div className="grid h-40 place-items-center text-sm text-muted-foreground">Fill in the parameters and submit a request.</div>
        )}
      </Panel>
    );
  }
  const r = result.row;
  return (
    <Panel title="Result" right={<ModeBadge mode={r.mode} />} className={r.mode === "demo" ? "border-warning/40" : r.status === "success" ? "border-primary/40 glow-primary" : ""}>
      {r.status === "success" && r.prediction != null ? (
        <div>
          <div className="eyebrow">{r.mode === "demo" ? "Illustrative estimate" : "Predicted sessions"}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={r.mode === "demo" ? "font-mono text-5xl font-semibold text-warning" : "font-mono text-5xl font-semibold text-primary"}>{r.prediction.toFixed(2)}</span>
            <span className="text-sm text-muted-foreground">sessions · {r.input_date} {r.input_hour}:00</span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
            <div><dt className="text-muted-foreground">Model</dt><dd className="mt-0.5">{r.model_name}</dd></div>
            <div><dt className="text-muted-foreground">Version</dt><dd className="mt-0.5 font-mono">{r.model_version}</dd></div>
            {r.inference_ms != null && <div><dt className="text-muted-foreground">Inference</dt><dd className="mt-0.5 font-mono">{r.inference_ms.toFixed(0)} ms</dd></div>}
            <div><dt className="text-muted-foreground">Saved to</dt><dd className="mt-0.5">{result.storage === "database" ? "History database" : "Temporary memory"}</dd></div>
          </dl>
          {r.mode === "demo" && <div className="mt-4"><Caveat>DEMO MODE: this number is a fixed weighted blend of your lag inputs, not output from the trained Random Forest.</Caveat></div>}
        </div>
      ) : (
        <div className="flex gap-3 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-warning" />
          <div>
            <div className="font-medium">{r.status === "unavailable" ? "Prediction service unavailable" : "Prediction failed"}</div>
            <p className="mt-1 text-xs text-muted-foreground">{r.error_message}. No prediction was produced. The attempt was logged in history.</p>
          </div>
        </div>
      )}
    </Panel>
  );
}

function HowItWorks() {
  return (
    <Panel title="How prediction works">
      <ol className="space-y-3 text-xs leading-relaxed text-muted-foreground">
        <li><span className="font-mono text-primary">01</span> &nbsp;You supply the target date-hour and its four lag features from the observed hourly series.</li>
        <li><span className="font-mono text-primary">02</span> &nbsp;Calendar fields are derived; the service builds hour/day/month sine–cosine encodings and assembles the feature vector.</li>
        <li><span className="font-mono text-primary">03</span> &nbsp;The FastAPI service on the cluster runs the saved MLlib RandomForestRegressor and returns the estimate with model version.</li>
        <li><span className="font-mono text-primary">04</span> &nbsp;Every request — live, demo, or failed — is stored with its inputs and status.</li>
      </ol>
    </Panel>
  );
}
