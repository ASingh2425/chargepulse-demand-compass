import { createFileRoute } from "@tanstack/react-router";
import { DATASET } from "@/lib/project-data";
import { Caveat, PageHeader, Panel } from "@/components/status";

export const Route = createFileRoute("/data")({
  head: () => ({
    meta: [
      { title: "Data Explorer — ChargePulse" },
      { name: "description", content: "Schema, coverage and engineered features of the EV charging session and hourly demand datasets." },
      { property: "og:title", content: "Data Explorer — ChargePulse" },
      { property: "og:description", content: "66,745 raw sessions aggregated to 3,212 observed hourly rows." },
    ],
  }),
  component: DataExplorer,
});

const RAW = [
  ["session_id", "string", "Unique charging session"],
  ["station_id", "string", "One of 115 stations"],
  ["site_id", "string", "One of 3 sites"],
  ["connection_time", "timestamp", "Plug-in time"],
  ["disconnect_time", "timestamp", "Unplug time"],
  ["kwh_delivered", "double", "Energy delivered"],
];
const HOURLY = [
  ["date", "date", "Calendar date"],
  ["hour", "int", "14–23"],
  ["sessions", "int", "Target: sessions starting in that hour"],
  ["lag_1 · lag_7 · lag_14", "double", "Prior observed values"],
  ["rolling_mean_7", "double", "Mean of prior 7 observations"],
  ["day_of_week · month · day_of_month · is_weekend", "int", "Calendar fields"],
  ["hour/dow/month _sin · _cos", "double", "Cyclical encodings"],
];

function DataExplorer() {
  const observed = DATASET.hourlyObservations;
  const missing = DATASET.possibleSlots - observed;
  const pct = (observed / DATASET.possibleSlots) * 100;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Dataset" title="Data Explorer" description="From raw charging sessions to the hourly modelling table used for training." />

      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Raw sessions" value={DATASET.sessions.toLocaleString()} sub={`${DATASET.historyStart} → ${DATASET.historyEnd}`} />
        <Stat label="Selected period" value="12 months" sub={`${DATASET.periodStart} → ${DATASET.periodEnd}`} />
        <Stat label="Observed hourly rows" value={observed.toLocaleString()} sub="Hours 14:00–23:00" />
      </div>

      <Panel title="Date-hour coverage" subtitle={`${DATASET.possibleSlots.toLocaleString()} possible slots (366 days × 10 hours) in the selected period`}>
        <div className="flex h-3 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          <div className="h-full flex-1 bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_4px,var(--border)_4px,var(--border)_8px)]" />
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2 font-mono text-xs">
          <span className="text-primary">Observed {observed.toLocaleString()} · ≈{DATASET.coveragePct}%</span>
          <span className="text-muted-foreground">Unobserved {missing.toLocaleString()} · unknown</span>
        </div>
        <div className="mt-4">
          <Caveat>Missing date-hour slots are treated as <strong className="text-foreground">unknown</strong>, not zero demand. They were not imputed, so lag features refer to the prior observed values.</Caveat>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <SchemaPanel title="Raw sessions (HDFS)" rows={RAW} note="Representative session fields used in aggregation." />
        <SchemaPanel title="Hourly target table" rows={HOURLY} note="Built with Spark SQL / DataFrames and window functions." />
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="panel p-5">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 font-mono text-2xl font-semibold">{value}</div>
      <div className="mt-1 font-mono text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function SchemaPanel({ title, rows, note }: { title: string; rows: string[][]; note: string }) {
  return (
    <Panel title={title} subtitle={note}>
      <div className="divide-y divide-border rounded-md border border-border">
        {rows.map(([c, t, d]) => (
          <div key={c} className="grid grid-cols-[1.4fr_0.6fr_1.4fr] gap-3 px-3 py-2.5 text-xs">
            <span className="font-mono text-primary">{c}</span>
            <span className="font-mono text-muted-foreground">{t}</span>
            <span className="text-muted-foreground">{d}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
