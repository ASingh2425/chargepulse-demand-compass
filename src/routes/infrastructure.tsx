import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { Activity, CheckCircle2, ChevronRight, Database, Server } from "lucide-react";
import { CLUSTER_NODES, INFRA_VERIFICATION, MODEL_PATH } from "@/lib/project-data";
import { serviceStatusQuery } from "@/lib/queries";
import { Caveat, PageHeader, Panel, StatusDot } from "@/components/status";

export const Route = createFileRoute("/infrastructure")({
  head: () => ({
    meta: [
      { title: "Infrastructure & Integration — ChargePulse" },
      { name: "description", content: "Verified HDFS recovery snapshot, Hadoop cluster layout, YARN execution evidence and live FastAPI model connection." },
      { property: "og:title", content: "Infrastructure & Integration — ChargePulse" },
      { property: "og:description", content: "HDFS, YARN, Spark MLlib, FastAPI and ChargePulse integration." },
    ],
  }),
  component: Infrastructure,
});

const PIPELINE = [
  ["Raw EV dataset", "66,745 charging sessions"],
  ["HDFS", "Distributed storage · processed Parquet"],
  ["YARN", "Cluster resource scheduling"],
  ["Spark SQL / DataFrames", "Aggregation · hourly target table"],
  ["Temporal features", "Calendar · lags · rolling mean · cyclic"],
  ["Spark MLlib", "RandomForestRegressionModel · 100 trees"],
  ["FastAPI", "Authenticated POST /predict · GET /health"],
  ["ChargePulse", "Server-side inference request · saved history"],
];

const REQ = `POST /predict
Authorization: Bearer <PREDICTION_API_TOKEN>
Content-Type: application/json

{
  "date": "2019-03-19",
  "hour": 14,
  "lag_1": 34,
  "lag_7": 28,
  "lag_14": 18,
  "rolling_mean_7": 20
}`;

const RES = `200 OK
{
  "prediction": 27.2300118520335,
  "model_name": "Temporal Random Forest",
  "model_version": "temporal_rf_best-100trees-depth8",
  "inference_ms": 3821
}`;

const HEALTH = `GET /health  →  200 OK
{
  "status": "ok",
  "model_loaded": true,
  "model_name": "Temporal Random Forest",
  "model_version": "temporal_rf_best-100trees-depth8"
}

Health check does not require a token.`;

function Infrastructure() {
  const { data } = useQuery(serviceStatusQuery);
  const apiReachable = !!data?.reachable;
  const modelLoaded = !!data?.health?.model_loaded;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="System architecture"
        title="Infrastructure & Integration"
        description="The Hadoop cluster stores and processes the EV dataset. The trained Spark MLlib model is saved in HDFS and loaded by FastAPI on bda-master. The hosted web application calls FastAPI over HTTPS; it never reads HDFS directly."
        right={
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
            <StatusDot tone={apiReachable && modelLoaded ? "success" : "muted"} pulse={apiReachable && modelLoaded} />
            <span>{apiReachable && modelLoaded ? "Live API · model loaded" : "Checking live API…"}</span>
          </div>
        }
      />

      <Panel title="Data & ML pipeline" subtitle="Implemented processing and serving path for the project.">
        <div className="flex flex-wrap items-stretch gap-y-3">
          {PIPELINE.map(([title, sub], i) => (
            <Fragment key={title}>
              <div className={`min-w-[150px] flex-1 rounded-md border p-3 ${i >= 6 ? "border-primary/40 bg-primary/5" : "border-border bg-panel"}`}>
                <div className="font-mono text-[10px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</div>
                <div className="mt-1 text-sm font-medium">{title}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>
              </div>
              {i < PIPELINE.length - 1 && <ChevronRight className="mx-1 size-4 shrink-0 self-center text-primary" />}
            </Fragment>
          ))}
        </div>
      </Panel>

      <Panel
        title="HDFS verification snapshot"
        subtitle={`Operator-verified on ${INFRA_VERIFICATION.checkedOn} from bda-master. This is a recorded check, not a live NameNode probe from this page.`}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Live DataNodes" value={`${INFRA_VERIFICATION.liveDataNodes}/${INFRA_VERIFICATION.totalDataNodes}`} detail="At last dfsadmin report" tone="success" />
          <Metric label="Cluster missing blocks" value={String(INFRA_VERIFICATION.clusterMissingBlocks)} detail="At last dfsadmin report" tone="success" />
          <Metric label="Model artifact" value={INFRA_VERIFICATION.modelFsckStatus} detail="fsck on temporal_rf_best" tone="success" />
          <Metric label="Model block replicas" value={`${INFRA_VERIFICATION.modelLiveReplicasPerBlock}×`} detail={`${INFRA_VERIFICATION.modelDataBlocks} of ${INFRA_VERIFICATION.modelDataBlocks} blocks replicated`} tone="success" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Coverage label="Model missing blocks" value={String(INFRA_VERIFICATION.modelMissingBlocks)} />
          <Coverage label="Model corrupt blocks" value={String(INFRA_VERIFICATION.modelCorruptBlocks)} />
          <Coverage label="Model under-replicated blocks" value={String(INFRA_VERIFICATION.modelUnderReplicatedBlocks)} />
        </div>
        <Caveat>
          The cluster-wide report also showed {INFRA_VERIFICATION.clusterUnderReplicatedBlocks} under-replicated blocks outside this model-path check. The saved model directory itself was reported <strong className="text-foreground">HEALTHY</strong>, with all three data blocks at replication factor 2.
        </Caveat>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <Panel title="Cluster nodes" subtitle="Hostnames and roles. Private IP addresses are intentionally not exposed in this UI.">
          <div className="space-y-2">
            {CLUSTER_NODES.map((node, i) => (
              <div key={node.host} className="flex items-center gap-3 rounded-md border border-border bg-panel p-3">
                <Server className="size-4 text-primary" />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-sm">{node.host}</div>
                  <div className="text-[11px] text-muted-foreground">{node.role}</div>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-success">
                  <StatusDot tone="success" /> DataNode live*
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            *All three DataNodes were listed as live in the 30 Oct 2026 HDFS admin report. YARN process health is not being polled by this web page.
          </p>
          <div className="mt-4 rounded-md border border-border bg-card p-3">
            <div className="flex items-center gap-2 text-xs font-medium"><Database className="size-4 text-primary" /> Saved model in HDFS</div>
            <div className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{MODEL_PATH}</div>
            <div className="mt-2 flex items-center gap-2 text-xs text-success"><CheckCircle2 className="size-3.5" /> HDFS fsck: HEALTHY at last verification</div>
          </div>
        </Panel>

        <Panel title="Live FastAPI inference service" subtitle="This status is checked dynamically through the public HTTPS tunnel.">
          <div className="rounded-md border border-border bg-panel p-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <StatusDot tone={apiReachable && modelLoaded ? "success" : "warning"} pulse={apiReachable && modelLoaded} />
              {apiReachable && modelLoaded ? "Connected · model loaded" : data?.configured ? "Configured · unreachable" : "Waiting for service configuration"}
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div><div className="eyebrow">Model</div><div className="mt-1 text-sm">{data?.health?.model_name ?? "Not confirmed"}</div></div>
              <div><div className="eyebrow">Version</div><div className="mt-1 break-all font-mono text-xs">{data?.health?.model_version ?? "Not confirmed"}</div></div>
              <div><div className="eyebrow">Health check latency</div><div className="mt-1 font-mono text-sm">{data?.latencyMs != null ? `${data.latencyMs} ms` : "—"}</div></div>
              <div><div className="eyebrow">Inference model</div><div className="mt-1 text-sm">100 trees · 12 features</div></div>
            </div>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Code title="Authenticated prediction request">{REQ}</Code>
            <div className="space-y-3">
              <Code title="Observed test response">{RES}</Code>
              <Code title="Health response">{HEALTH}</Code>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Distributed execution evidence" subtitle="Previously completed cluster checks; these are recorded results, not live job polling.">
          <div className="space-y-3">
            <Evidence title="Spark on YARN" detail="Spark Pi completed successfully (exit code 0)." />
            <Evidence title="Hadoop MapReduce" detail="QuasiMonteCarlo example job completed successfully." />
            <Evidence title="Spark components used" detail="Spark SQL / DataFrames for aggregation and feature engineering; Spark MLlib for Random Forest training and inference." />
          </div>
        </Panel>
        <Panel title="How the live model is connected">
          <ol className="grid gap-3 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
            <Step n="01" title="Load once">FastAPI on bda-master loads the saved RandomForestRegressionModel from HDFS during startup.</Step>
            <Step n="02" title="Build features">The service derives calendar encodings and builds the exact 12-feature vector used during training.</Step>
            <Step n="03" title="Secure transport">Cloudflare Tunnel exposes the API over HTTPS. The prediction endpoint requires a Bearer token.</Step>
            <Step n="04" title="Server-side secrets">ChargePulse stores PREDICTION_API_URL and PREDICTION_API_TOKEN as server-side environment secrets. The token is never sent to browser code.</Step>
          </ol>
        </Panel>
      </div>
      <Caveat>
        HDFS and YARN details above are dated operator verification evidence. The live green connection indicator is specifically the FastAPI /health check; it does not imply that the web app is continuously monitoring every Hadoop daemon.
      </Caveat>
    </div>
  );
}

function Metric({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "success" | "warning" }) {
  return (
    <div className="rounded-md border border-border bg-panel px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className={`mt-1 font-mono text-2xl font-semibold ${tone === "success" ? "text-success" : "text-warning"}`}>{value}</div>
      <div className="mt-1 text-[11px] text-muted-foreground">{detail}</div>
    </div>
  );
}

function Coverage({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-lg">{value}</div>
    </div>
  );
}

function Evidence({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex gap-3 rounded-md border border-border bg-panel p-3">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
      <div><div className="text-sm font-medium">{title}</div><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>
    </div>
  );
}

function Code({ title, children }: { title: string; children: string }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-panel">
      <div className="eyebrow border-b border-border px-3 py-1.5">{title}</div>
      <pre className="overflow-x-auto whitespace-pre-wrap p-3 font-mono text-[11px] leading-relaxed text-foreground">{children}</pre>
    </div>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <li className="rounded-md border border-border bg-panel p-4">
      <div className="font-mono text-primary">{n}</div>
      <div className="mt-1 text-sm font-medium text-foreground">{title}</div>
      <p className="mt-1">{children}</p>
    </li>
  );
}
