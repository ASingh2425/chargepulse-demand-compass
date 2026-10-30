import { createFileRoute } from "@tanstack/react-router";
import { MODEL_RUNS } from "@/lib/project-data";
import { Caveat, PageHeader, Panel, PreliminaryBadge } from "@/components/status";
import { ChartLegend, FeatureImportanceChart, ModelComparisonChart } from "@/components/charts";

export const Route = createFileRoute("/performance")({
  head: () => ({
    meta: [
      { title: "Model Performance — ChargePulse" },
      { name: "description", content: "R², RMSE and MAE for Random Forest, GBT and Linear Regression models of hourly EV charging demand." },
      { property: "og:title", content: "Model Performance — ChargePulse" },
      { property: "og:description", content: "Preliminary evaluation metrics and feature importance for the Spark MLlib models." },
    ],
  }),
  component: Performance,
});

const fmt = (n?: number) => (n == null ? "—" : n.toFixed(4));

function Performance() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluation"
        title="Model Performance"
        description="Metrics below come from different evaluation runs and data splits. They are shown together for context, not as a like-for-like leaderboard."
        right={<PreliminaryBadge />}
      />
      <Caveat>
        The best temporal Random Forest was scored on a preliminary rolling one-step-ahead holdout. The 50-tree variant was scored on a separate final holdout,
        and baseline models on earlier runs without temporal lags. Leakage-safe rolling-origin validation is still pending — no figure here is validated production accuracy.
      </Caveat>
      <Panel title="Evaluation runs">
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel">
              <tr className="eyebrow">
                <th className="px-4 py-3 font-normal">Model</th>
                <th className="px-4 py-3 font-normal">Configuration</th>
                <th className="px-4 py-3 text-right font-normal">R²</th>
                <th className="px-4 py-3 text-right font-normal">RMSE</th>
                <th className="px-4 py-3 text-right font-normal">MAE</th>
                <th className="px-4 py-3 font-normal">Evaluation split</th>
              </tr>
            </thead>
            <tbody>
              {MODEL_RUNS.map((m, i) => (
                <tr key={m.model} className="border-t border-border">
                  <td className="px-4 py-3 font-medium">{m.model}{i === 0 && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] text-primary">BEST</span>}</td>
                  <td className="px-4 py-3 text-muted-foreground">{m.config}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmt(m.r2)}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmt(m.rmse)}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmt(m.mae)}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{m.evaluation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">RMSE and MAE are in sessions per hour. “—” means the metric was not recorded for that run.</p>
      </Panel>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="R² by run" subtitle="Colour indicates the evaluation split.">
          <ModelComparisonChart height={320} />
          <ChartLegend />
        </Panel>
        <Panel title="Feature importance" subtitle="Preliminary temporal RF (100 trees, depth 8). Lag features account for ~79% of total importance.">
          <FeatureImportanceChart height={340} />
        </Panel>
      </div>
    </div>
  );
}
