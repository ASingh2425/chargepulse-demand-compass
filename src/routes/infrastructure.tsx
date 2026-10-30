import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { ChevronRight, Server } from "lucide-react";
import { CLUSTER_NODES, MODEL_PATH } from "@/lib/project-data";
import { serviceStatusQuery } from "@/lib/queries";
import { PageHeader, Panel, StatusDot } from "@/components/status";

export const Route = createFileRoute("/infrastructure")({
  head: () => ({
    meta: [
      { title: "Infrastructure & Integration — ChargePulse" },
      { name: "description", content: "Hadoop, YARN, Spark MLlib pipeline architecture and the FastAPI inference integration contract." },
      { property: "og:title", content: "Infrastructure & Integration — ChargePulse" },
      { property: "og:description", content: "From HDFS to Spark MLlib to a FastAPI inference service and web app." },
    ],
  }),
  component: Infrastructure,
});

const PIPELINE = [
  ["Raw EV dataset", "66,745 sessions · CSV"],
  ["HDFS", "Distributed storage"],
  ["YARN", "Resource scheduling"],
  ["Spark SQL / DataFrames", "Hourly aggregation"],
  ["Feature engineering", "Lags · rolling · cyclical"],
  ["Spark MLlib", "RandomForestRegressor"],
  ["FastAPI inference", "POST /predict · GET /health"],
  ["ChargePulse web app", "This dashboard"],
];

const REQ = `POST /predict
Content-Type: application/json

{
  "date": "2020-02-10",
  "hour": 18,            // 14..23
  "day_of_week": 2,      // 1..7, Spark dayofweek (1 = Sunday)
  "month": 2,            // 1..12
  "day_of_month": 10,    // 1..31
  "is_weekend": 0,       // 0 | 1
  "lag_1": 6,
  "lag_7": 7,
  "lag_14": 5,
  "rolling_mean_7": 6.3
}`;
const RES = `200 OK
{
  "prediction": 6.12,
  "model_name": "temporal_rf_best",
  "model_version": "rf-100-d8-2026xx",
  "inference_ms": 42        // optional
}`;
const HEALTH = `GET /health  →  200 OK
{ "status": "ok", "model_loaded": true,
  "model_name": "temporal_rf_best", "model_version": "…" }`;

function Infrastructure() {
  const { data } = useQuery(serviceStatusQuery);
  const reachable = !!data?.reachable;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="System architecture"
        title="Infrastructure & Integration"
        description="The web app never reads HDFS directly. The trained model stays on the cluster and is served by a separately hosted Python FastAPI service that this app calls server-side when configured."
      />

      <Panel title="Data & ML pipeline">
        <div className="flex flex-wrap items-stretch gap-y-3">
          {PIPELINE.map(([t, s], i) => (
            <Fragment key={t}>
              <div className={`min-w-[150px] flex-1 rounded-md border p-3 ${i >= 6 ? "border-primary/40 bg-primary/5" : "border-border bg-panel"}`}>
                <div className="font-mono text-[10px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</div>
                <div className="mt-1 text-sm font-medium">{t}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{s}</div>
              </div>
              {i < PIPELINE.length - 1 && <ChevronRight className="mx-1 size-4 shrink-0 self-center text-primary" />}
            </Fragment>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <Panel title="Cluster nodes" subtitle="As configured in project notes. Private addresses are intentionally not shown.">
          <div className="space-y-2">
            {CLUSTER_NODES.map((n, i) => (
              <div key={n.host} className="flex items-center gap-3 rounded-md border border-border bg-panel p-3">
                <Server className="size-4 text-primary" />
                <div className="flex-1">
                  <div className="font-mono text-sm">{n.host}</div>
                  <div className="text-[11px] text-muted-foreground">{n.role}</div>
                </div>
                <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {i === 0 && reachable ? <><StatusDot tone="success" /> inference reachable</> : <><StatusDot tone="muted" /> configured · not verified</>}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
            Model artifact: <span className="break-all font-mono text-foreground">{MODEL_PATH}</span>. Node status is only marked verified when the inference health check on
            bda-master responds; this app has no direct visibility into HDFS or YARN.
          </p>
        </Panel>

        <Panel title="Inference service contract">
          <div className="grid gap-3 md:grid-cols-2">
            <Code title="Request">{REQ}</Code>
            <div className="space-y-3">
              <Code title="Response">{RES}</Code>
              <Code title="Health">{HEALTH}</Code>
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Connecting the live model">
        <ol className="grid gap-4 text-xs leading-relaxed text-muted-foreground md:grid-cols-4">
          <Step n="01" t="Serve">On bda-master, start a FastAPI app that creates a SparkSession, loads <span className="font-mono">RandomForestRegressionModel</span> from HDFS once, and implements /predict and /health.</Step>
          <Step n="02" t="Featurise">Inside /predict, compute hour/dow/month sin–cos encodings exactly as in training and assemble the same feature vector order.</Step>
          <Step n="03" t="Expose">Publish over HTTPS (reverse proxy or secure tunnel). The cloud app cannot reach private 192.168.x addresses.</Step>
          <Step n="04" t="Configure">Add the base URL as the <span className="font-mono text-foreground">PREDICTION_API_URL</span> secret. The top bar status switches once /health responds.</Step>
        </ol>
      </Panel>
    </div>
  );
}

function Code({ title, children }: { title: string; children: string }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-panel">
      <div className="eyebrow border-b border-border px-3 py-1.5">{title}</div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-foreground">{children}</pre>
    </div>
  );
}

function Step({ n, t, children }: { n: string; t: string; children: React.ReactNode }) {
  return (
    <li className="rounded-md border border-border bg-panel p-4">
      <div className="font-mono text-primary">{n}</div>
      <div className="mt-1 text-sm font-medium text-foreground">{t}</div>
      <p className="mt-1">{children}</p>
    </li>
  );
}
