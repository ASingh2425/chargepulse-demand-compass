import type { HistoryRow } from "@/lib/prediction.functions";
import { ModeBadge } from "./status";
import { cn } from "@/lib/utils";

const statusClass = { success: "text-success", unavailable: "text-warning", error: "text-destructive" } as const;

export function HistoryTable({ rows, compact }: { rows: HistoryRow[]; compact?: boolean }) {
  if (rows.length === 0)
    return (
      <div className="rounded-md border border-dashed border-border p-10 text-center">
        <p className="text-sm font-medium">No prediction requests yet</p>
        <p className="mt-1 text-xs text-muted-foreground">Requests from the Demand Forecast page are recorded here with their inputs, source and status.</p>
      </div>
    );
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-left text-xs">
        <thead className="bg-panel">
          <tr className="eyebrow">
            <th className="px-3 py-2.5 font-normal">Requested</th>
            <th className="px-3 py-2.5 font-normal">Target</th>
            {!compact && <th className="px-3 py-2.5 font-normal">Lags (1 / 7 / 14 / rm7)</th>}
            <th className="px-3 py-2.5 text-right font-normal">Prediction</th>
            <th className="px-3 py-2.5 font-normal">Source</th>
            {!compact && <th className="px-3 py-2.5 font-normal">Model</th>}
            <th className="px-3 py-2.5 font-normal">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border hover:bg-secondary/40">
              <td className="px-3 py-2.5 font-mono text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
              <td className="px-3 py-2.5 font-mono">{r.input_date} · {String(r.input_hour).padStart(2, "0")}:00</td>
              {!compact && (
                <td className="px-3 py-2.5 font-mono text-muted-foreground">
                  {r.inputs.lag_1} / {r.inputs.lag_7} / {r.inputs.lag_14} / {r.inputs.rolling_mean_7}
                </td>
              )}
              <td className="px-3 py-2.5 text-right font-mono font-semibold">{r.prediction == null ? "—" : r.prediction.toFixed(2)}</td>
              <td className="px-3 py-2.5"><ModeBadge mode={r.mode} /></td>
              {!compact && <td className="px-3 py-2.5 text-muted-foreground">{r.model_name ?? "—"}{r.model_version ? ` · ${r.model_version}` : ""}</td>}
              <td className={cn("px-3 py-2.5 font-mono uppercase", statusClass[r.status])} title={r.error_message ?? undefined}>
                {r.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
