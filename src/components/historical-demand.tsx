import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { OBSERVED_HOURLY_PROFILE, DATASET } from "@/lib/project-data";

/**
 * Shows the real hour-of-day averages calculated from the 3,212 observed
 * date-hour records in the Spark analysis. This is an aggregate profile,
 * not a reconstructed daily time series. Missing date-hour slots are excluded.
 */
export function HistoricalDemandChart() {
  const data = OBSERVED_HOURLY_PROFILE.map((point) => ({
    hour: `${String(point.hour).padStart(2, "0")}:00`,
    meanSessions: point.meanSessions,
  }));

  return (
    <>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="observedHourlyProfile" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="hour" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }}
            formatter={(value: number) => [`${value.toFixed(2)} sessions per observed date-hour`, "Mean observed"]}
            labelFormatter={(label) => `Hour ${label}`}
          />
          <Area
            type="monotone"
            dataKey="meanSessions"
            name="Mean observed sessions"
            stroke="var(--chart-1)"
            strokeWidth={2.5}
            fill="url(#observedHourlyProfile)"
            activeDot={{ r: 4 }}
          />
        </AreaChart>
      </ResponsiveContainer>
      <p className="mt-2 font-mono text-[11px] text-muted-foreground">
        Hour-of-day averages derived from {DATASET.hourlyObservations.toLocaleString()} observed date-hour rows · 10 hour buckets · missing slots excluded, not zero-filled
      </p>
    </>
  );
}
