import { createFileRoute } from "@tanstack/react-router";
import { DATASET, DATASET_ANALYSIS, OBSERVED_HOURLY_PROFILE } from "@/lib/project-data";
import { Caveat, PageHeader, Panel } from "@/components/status";

export const Route = createFileRoute("/data")({
  head: () => ({
    meta: [
      { title: "Data Explorer — ChargePulse" },
      { name: "description", content: "Verified source fields, observed date-hour coverage, hourly profiles and temporal model features for the EV charging dataset." },
      { property: "og:title", content: "Data Explorer — ChargePulse" },
      { property: "og:description", content: "66,745 raw EV charging sessions, 3,212 observed hourly rows and 12 temporal model features." },
    ],
  }),
  component: DataExplorer,
});

const RAW_FIELDS = [
  { field: "sessionID", type: "string", meaning: "Charging-session identifier" },
  { field: "connection_ts", type: "timestamp", meaning: "Session connection timestamp" },
  { field: "disconnect_ts", type: "timestamp", meaning: "Session disconnect timestamp" },
  { field: "kWhDelivered", type: "double", meaning: "Energy delivered during the session" },
  { field: "charging_duration_minutes", type: "double", meaning: "Session charging duration in minutes" },
  { field: "connection_hour", type: "integer", meaning: "Hour derived from the connection timestamp" },
  { field: "connection_day_of_week", type: "integer", meaning: "Day of week derived from the connection timestamp" },
];

const HOURLY_FIELDS = [
  { field: "date", type: "date", meaning: "Calendar date of the observed hourly record" },
  { field: "hour", type: "integer", meaning: "Hour bucket; selected range is 14–23" },
  { field: "sessions", type: "long", meaning: "Observed session count for the date-hour target" },
  { field: "day_of_week", type: "integer", meaning: "Spark dayofweek convention: Sunday = 1 … Saturday = 7" },
  { field: "month", type: "integer", meaning: "Calendar month, 1–12" },
  { field: "day_of_month", type: "integer", meaning: "Calendar day, 1–31" },
  { field: "is_weekend", type: "integer", meaning: "Weekend indicator, 0 or 1" },
];

const MODEL_FEATURES = [
  ["01", "hour_sin", "Sine encoding of hour"],
  ["02", "hour_cos", "Cosine encoding of hour"],
  ["03", "dow_sin", "Sine encoding of Spark day-of-week"],
  ["04", "dow_cos", "Cosine encoding of Spark day-of-week"],
  ["05", "month_sin", "Sine encoding of month"],
  ["06", "month_cos", "Cosine encoding of month"],
  ["07", "day_of_month", "Calendar day number"],
  ["08", "is_weekend", "Weekend indicator"],
  ["09", "lag_1", "Same hour on the previous calendar day"],
  ["10", "lag_7", "Same hour 7 calendar days earlier"],
  ["11", "lag_14", "Same hour 14 calendar days earlier"],
  ["12", "rolling_mean_7", "Mean of non-null sessions over the preceding 7 calendar days"],
] as const;

function DataExplorer() {
  const observed = DATASET.hourlyObservations;
  const possible = DATASET.possibleSlots;
  const missing = possible - observed;
  const pct = (observed / possible) * 100;
  const maxHourlyMean = Math.max(...OBSERVED_HOURLY_PROFILE.map((p) => p.meanSessions));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dataset"
        title="Data Explorer"
        description="A traceable view of the source charging sessions, the observed hourly target table and the exact temporal features passed to the Spark MLlib model."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Raw sessions" value={DATASET.sessions.toLocaleString()} sub={`${DATASET.historyStart} → ${DATASET.historyEnd}`} />
        <Stat label="Selected-period sessions" value={DATASET_ANALYSIS.rawSessionsInSelectedPeriod.toLocaleString()} sub={`${DATASET.periodStart} → ${DATASET.periodEnd}`} />
        <Stat label="Observed hourly rows" value={observed.toLocaleString()} sub="Hours 14:00–23:00" />
        <Stat label="Model-ready rows" value={DATASET_ANALYSIS.modelReadyRows.toLocaleString()} sub="Complete target + required lag inputs" />
      </div>

      <Panel title="Date-hour observation coverage" subtitle={`${possible.toLocaleString()} possible slots · 365 dates with recorded sessions × 10 selected hours`}>
        <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${observed} observed date-hour slots and ${missing} unobserved slots`}>
          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          <div className="h-full flex-1 bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_4px,var(--border)_4px,var(--border)_8px)]" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <CoverageStat label="Observed slots" value={observed.toLocaleString()} detail={`${pct.toFixed(1)}% of possible slots`} />
          <CoverageStat label="Unobserved slots" value={missing.toLocaleString()} detail="Unknown, not zero demand" />
          <CoverageStat label="Recorded days" value={DATASET_ANALYSIS.daysWithObservedSessions.toLocaleString()} detail="Days with at least one session" />
        </div>
        <div className="mt-4">
          <Caveat>
            Missing date-hour combinations are <strong className="text-foreground">unknown observations</strong>, not zero-demand records. The 3,212 rows are the observed hourly table for the selected period; the remaining slots were not filled with synthetic zeros.
          </Caveat>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <SchemaPanel
          title="Raw session fields used"
          subtitle="Actual source-column names confirmed in the ingested dataset."
          rows={RAW_FIELDS}
          note="The raw source also contains site, station and charging-space identifiers. The full ingested dataset contains 18 columns."
        />
        <SchemaPanel
          title="Spark hourly target table"
          subtitle="The table aggregated from raw session records."
          rows={HOURLY_FIELDS}
          note="3,212 observed date-hour records across hours 14:00–23:00. The sessions column is the prediction target."
        />
      </div>

      <Panel title="Observed hourly profile" subtitle="Mean sessions per observed date-hour, grouped by hour; missing slots are excluded.">
        <div className="space-y-3">
          {OBSERVED_HOURLY_PROFILE.map((item) => (
            <div key={item.hour} className="grid grid-cols-[52px_1fr_76px] items-center gap-3">
              <span className="font-mono text-xs text-muted-foreground">{String(item.hour).padStart(2, "0")}:00</span>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(item.meanSessions / maxHourlyMean) * 100}%` }} />
              </div>
              <span className="text-right font-mono text-xs tabular-nums">{item.meanSessions.toFixed(2)}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] text-muted-foreground">Descriptive averages from the selected observed hourly records. They are not forecasts and do not represent unobserved slots.</p>
      </Panel>

      <Panel title="Temporal model feature vector" subtitle="Exact 12-feature order supplied to the saved RandomForestRegressionModel.">
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="grid grid-cols-[48px_190px_1fr] border-b border-border px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>Index</span><span>Feature</span><span>Meaning</span>
            </div>
            {MODEL_FEATURES.map(([index, feature, meaning]) => (
              <div key={feature} className="grid grid-cols-[48px_190px_1fr] gap-2 border-b border-border/70 px-3 py-2.5 text-xs last:border-0">
                <span className="font-mono text-muted-foreground">{index}</span>
                <span className="font-mono text-primary">{feature}</span>
                <span className="text-muted-foreground">{meaning}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <CoverageStat label="Development rows" value={DATASET_ANALYSIS.developmentRows.toLocaleString()} detail="Temporal model training split" />
          <CoverageStat label="Holdout rows" value={DATASET_ANALYSIS.holdoutRows.toLocaleString()} detail="Final temporal test partition" />
          <CoverageStat label="Input features" value="12" detail="Same order as model vector" />
        </div>
      </Panel>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="panel p-5">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 font-mono text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function CoverageStat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-md border border-border bg-panel px-3 py-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 font-mono text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-[11px] text-muted-foreground">{detail}</div>
    </div>
  );
}

function SchemaPanel({
  title, subtitle, rows, note,
}: {
  title: string;
  subtitle: string;
  rows: { field: string; type: string; meaning: string }[];
  note: string;
}) {
  return (
    <Panel title={title} subtitle={subtitle}>
      <div className="overflow-x-auto rounded-md border border-border">
        <div className="min-w-[520px]">
          <div className="grid grid-cols-[1.1fr_0.65fr_1.5fr] gap-3 border-b border-border bg-card px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Column</span><span>Type</span><span>Description</span>
          </div>
          {rows.map((row) => (
            <div key={row.field} className="grid grid-cols-[1.1fr_0.65fr_1.5fr] gap-3 border-b border-border/70 px-3 py-2.5 text-xs last:border-0">
              <span className="font-mono text-primary">{row.field}</span>
              <span className="font-mono text-muted-foreground">{row.type}</span>
              <span className="text-muted-foreground">{row.meaning}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{note}</p>
    </Panel>
  );
}
