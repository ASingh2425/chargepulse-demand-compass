import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileJson } from "lucide-react";

type Point = { date: string; hour: number; sessions: number };

/**
 * Renders observed hourly sessions from /data/hourly_demand.json, an export of
 * the Spark hourly target table. Nothing is synthesised: if the file is absent
 * an empty state explains how to export it.
 */
export function HistoricalDemandChart() {
  const [state, setState] = useState<{ status: "loading" | "missing" | "ready"; byHour?: { hour: string; avg: number; n: number }[]; rows?: number }>({ status: "loading" });

  useEffect(() => {
    fetch("/data/hourly_demand.json")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((pts: Point[]) => {
        if (!Array.isArray(pts) || pts.length === 0) throw new Error();
        const agg = new Map<number, { s: number; n: number }>();
        for (const p of pts) {
          const a = agg.get(p.hour) ?? { s: 0, n: 0 };
          a.s += p.sessions;
          a.n += 1;
          agg.set(p.hour, a);
        }
        const byHour = [...agg.entries()].sort((a, b) => a[0] - b[0]).map(([h, a]) => ({ hour: `${h}:00`, avg: +(a.s / a.n).toFixed(2), n: a.n }));
        setState({ status: "ready", byHour, rows: pts.length });
      })
      .catch(() => setState({ status: "missing" }));
  }, []);

  if (state.status === "loading") return <div className="h-[280px] animate-pulse rounded bg-muted/40" />;
  if (state.status === "missing")
    return (
      <div className="grid h-[280px] place-items-center rounded-md border border-dashed border-border bg-panel/50 p-6 text-center">
        <div className="max-w-md">
          <FileJson className="mx-auto mb-3 size-6 text-muted-foreground" />
          <p className="text-sm font-medium">Observed hourly series not loaded yet</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            To avoid showing invented numbers, this chart only renders real data. Export the Spark hourly target table
            (<code className="font-mono text-primary">date, hour, sessions</code>) to <code className="font-mono text-primary">public/data/hourly_demand.json</code> and it will appear here.
          </p>
        </div>
      </div>
    );
  return (
    <>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={state.byHour} margin={{ top: 8, right: 8 }}>
          <defs>
            <linearGradient id="hd" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="hour" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }}
            formatter={(v: number, _n, p) => [`${v} sessions (avg over ${(p.payload as { n: number }).n} observed days)`, "Observed"]}
          />
          <Area dataKey="avg" stroke="var(--chart-1)" strokeWidth={2} fill="url(#hd)" />
        </AreaChart>
      </ResponsiveContainer>
      <p className="mt-2 font-mono text-[11px] text-muted-foreground">{state.rows?.toLocaleString()} observed date-hour rows · missing slots excluded, not zero-filled</p>
    </>
  );
}
