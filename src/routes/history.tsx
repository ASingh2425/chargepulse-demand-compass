import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { historyQuery } from "@/lib/queries";
import { HistoryTable } from "@/components/history-table";
import { Caveat, PageHeader, Panel } from "@/components/status";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Prediction History — ChargePulse" },
      { name: "description", content: "Log of every prediction request with inputs, result, source (live or demo) and status." },
      { property: "og:title", content: "Prediction History — ChargePulse" },
      { property: "og:description", content: "Audit trail of live and demo prediction requests." },
    ],
  }),
  component: History,
});

function History() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery(historyQuery);
  const rows = data?.rows ?? [];
  const live = rows.filter((r) => r.mode === "live" && r.status === "success").length;
  const demo = rows.filter((r) => r.mode === "demo").length;
  const failed = rows.filter((r) => r.status !== "success").length;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Audit"
        title="Prediction History"
        description="Every request is stored with its inputs, output, source and status."
        right={<Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh</Button>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Live predictions", live, "text-success"], ["Demo estimates", demo, "text-warning"], ["Unavailable / failed", failed, "text-destructive"]].map(([l, v, c]) => (
          <div key={l as string} className="panel p-5">
            <div className="eyebrow">{l}</div>
            <div className={`mt-2 font-mono text-2xl font-semibold ${c}`}>{v}</div>
          </div>
        ))}
      </div>
      {data?.storage === "memory" && <Caveat>History database is unavailable — showing temporary in-memory records that will be lost on restart.</Caveat>}
      <Panel title="Requests" subtitle={rows.length ? `${rows.length} most recent` : undefined}>
        {isLoading ? <div className="h-40 animate-pulse rounded bg-muted/40" /> : isError ? <p className="text-sm text-destructive">Could not load history.</p> : <HistoryTable rows={rows} />}
      </Panel>
    </div>
  );
}
