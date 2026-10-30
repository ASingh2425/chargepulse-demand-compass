import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Cpu, Database, MapPin, PlugZap, Timer } from "lucide-react";
import { BEST_MODEL, DATASET, MODEL_PATH } from "@/lib/project-data";
import { Caveat, Panel, PreliminaryBadge } from "@/components/status";
import { ChartLegend, FeatureImportanceChart, ModelComparisonChart } from "@/components/charts";
import { HistoricalDemandChart } from "@/components/historical-demand";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview — ChargePulse EV Charging Intelligence" },
      { name: "description", content: "66,745 EV charging sessions across 115 stations analysed with Spark MLlib on Hadoop." },
      { property: "og:title", content: "ChargePulse — EV Charging Intelligence" },
      { property: "og:description", content: "Hourly EV charging demand analytics and Random Forest forecasting on a Hadoop/Spark cluster." },
    ],
  }),
  component: Overview,
});

const KPIS = [
  { label: "Charging sessions", value: DATASET.sessions.toLocaleString(), sub: `${DATASET.historyStart} → ${DATASET.historyEnd}`, icon: PlugZap },
  { label: "Stations", value: DATASET.stations, sub: "Unique station IDs", icon: Cpu },
  { label: "Sites", value: DATASET.sites, sub: "Physical locations", icon: MapPin },
  { label: "Hourly observations", value: DATASET.hourlyObservations.toLocaleString(), sub: "Observed date-hours, 14:00–23:00", icon: Timer },
];

function Overview() {
  return (
    <div className="space-y-6">
      <section className="panel hero-wash relative overflow-hidden p-8 md:p-10">
        <div className="tech-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="relative grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <div className="eyebrow mb-3 text-primary">Big Data Analytics · Hadoop · Spark MLlib</div>
            <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight md:text-5xl">
              Hourly EV charging demand,<br />
              <span className="text-primary">engineered at cluster scale.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Session-level charging records are aggregated into an hourly demand series on HDFS, enriched with temporal lag features in
              Spark, and modelled with an MLlib Random Forest for one-step-ahead forecasting.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <Link to="/forecast">Run a forecast <ArrowRight /></Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/infrastructure">View architecture</Link>
              </Button>
            </div>
          </div>
          <div className="rounded-md border border-border bg-panel/80 p-5 backdrop-blur">
            <div className="flex items-center justify-between">
              <span className="eyebrow">Best model</span>
              <PreliminaryBadge />
            </div>
            <div className="mt-2 text-sm font-medium">{BEST_MODEL.name} · {BEST_MODEL.trees} trees · depth {BEST_MODEL.maxDepth}</div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
              <Metric label="R²" value={BEST_MODEL.r2.toFixed(4)} accent />
              <Metric label="RMSE" value={BEST_MODEL.rmse.toFixed(3)} />
              <Metric label="MAE" value={BEST_MODEL.mae.toFixed(3)} />
            </div>
            <p className="mt-4 font-mono text-[10px] leading-relaxed text-muted-foreground break-all">{MODEL_PATH}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPIS.map((k) => (
          <div key={k.label} className="panel p-5">
            <div className="flex items-center justify-between">
              <span className="eyebrow">{k.label}</span>
              <k.icon className="size-4 text-primary" />
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold tracking-tight">{k.value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Observed hourly demand profile" subtitle={`Average observed sessions per hour, ${DATASET.periodStart} → ${DATASET.periodEnd}. Observed sessions only, selected 14:00–23:00 hours.`}>
          <HistoricalDemandChart />
        </Panel>
        <Panel title="Preliminary evaluation metrics" right={<PreliminaryBadge />} subtitle={BEST_MODEL.evaluation}>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["R²", BEST_MODEL.r2.toFixed(4), "Variance explained"],
              ["RMSE", BEST_MODEL.rmse.toFixed(3), "sessions / hour"],
              ["MAE", BEST_MODEL.mae.toFixed(3), "sessions / hour"],
            ].map(([l, v, s]) => (
              <div key={l} className="rounded-md border border-border bg-panel p-4">
                <div className="eyebrow">{l}</div>
                <div className="mt-2 font-mono text-xl font-semibold text-primary">{v}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">{s}</div>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <Caveat>
              Metrics come from a preliminary rolling one-step-ahead holdout. Leakage-safe rolling-origin validation has not yet been
              completed, so these figures should not be read as validated production accuracy.
            </Caveat>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Model comparison (R²)" subtitle="Runs used different evaluation splits — compare within colour groups only." right={<Link to="/performance" className="text-xs text-primary">Details →</Link>}>
          <ModelComparisonChart />
          <ChartLegend />
        </Panel>
        <Panel title="Feature importance" subtitle="Preliminary temporal RF · cyan = lag features, slate = calendar encodings">
          <FeatureImportanceChart height={300} />
        </Panel>
      </div>

      <Panel title="Dataset caveats" right={<Database className="size-4 text-muted-foreground" />}>
        <ul className="grid gap-3 text-xs leading-relaxed text-muted-foreground md:grid-cols-3">
          <li><span className="text-foreground">Partial coverage.</span> {DATASET.hourlyObservations.toLocaleString()} of {DATASET.possibleSlots.toLocaleString()} possible date-hours (~{DATASET.coveragePct}%) are observed. Missing slots are unknown, not zero.</li>
          <li><span className="text-foreground">Selected window.</span> Modelling uses {DATASET.periodStart} → {DATASET.periodEnd} and hours 14:00–23:00 only, a subset of the full history.</li>
          <li><span className="text-foreground">One-step-ahead.</span> The model needs recent lag features; it is not built for arbitrary long-range forecasting.</li>
        </ul>
      </Panel>
    </div>
  );
}

function Metric({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className={accent ? "mt-1 font-mono text-2xl font-semibold text-lime" : "mt-1 font-mono text-2xl font-semibold"}>{value}</div>
    </div>
  );
}
