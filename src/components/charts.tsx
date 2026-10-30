import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FEATURE_IMPORTANCE, MODEL_RUNS } from "@/lib/project-data";

const tooltipStyle = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, color: "var(--popover-foreground)" },
  labelStyle: { color: "var(--muted-foreground)", fontFamily: "var(--font-mono)", fontSize: 11 },
  cursor: { fill: "color-mix(in oklab, var(--primary) 8%, transparent)" },
};
const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;

export function FeatureImportanceChart({ height = 360 }: { height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={FEATURE_IMPORTANCE} layout="vertical" margin={{ left: 10, right: 24 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" {...axis} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
        <YAxis type="category" dataKey="feature" width={110} {...axis} style={{ fontFamily: "var(--font-mono)" }} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => [`${(v * 100).toFixed(2)}% (${v.toFixed(4)})`, "Importance"]} />
        <Bar dataKey="value" radius={[0, 3, 3, 0]} barSize={14}>
          {FEATURE_IMPORTANCE.map((f) => (
            <Cell key={f.feature} fill={f.feature.startsWith("lag") || f.feature.startsWith("rolling") ? "var(--chart-1)" : "var(--chart-3)"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ModelComparisonChart({ height = 300 }: { height?: number }) {
  const data = MODEL_RUNS.map((m) => ({ name: m.model, r2: m.r2, evaluation: m.evaluation, group: m.group }));
  const color = { "temporal-holdout": "var(--chart-1)", "final-holdout": "var(--chart-2)", baseline: "var(--chart-5)" } as const;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" {...axis} interval={0} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} height={48} />
        <YAxis domain={[0, 1]} {...axis} />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: number, _n, p) => [`R² ${v.toFixed(4)}`, (p.payload as { evaluation: string }).evaluation]}
        />
        <Bar dataKey="r2" radius={[3, 3, 0, 0]} barSize={44}>
          {data.map((d) => (
            <Cell key={d.name} fill={color[d.group]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ChartLegend() {
  return (
    <div className="flex flex-wrap gap-4 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-chart-1" /> Preliminary temporal holdout</span>
      <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-chart-2" /> Final holdout</span>
      <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-chart-5" /> Baseline runs</span>
    </div>
  );
}
