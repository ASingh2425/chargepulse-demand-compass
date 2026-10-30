import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Activity, BarChart3, Database, History, LayoutDashboard, Network, Zap } from "lucide-react";
import { serviceStatusQuery } from "@/lib/queries";
import { DATASET } from "@/lib/project-data";
import { StatusDot } from "./status";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/forecast", label: "Demand Forecast", icon: Zap },
  { to: "/performance", label: "Model Performance", icon: BarChart3 },
  { to: "/data", label: "Data Explorer", icon: Database },
  { to: "/infrastructure", label: "Infrastructure", icon: Network },
  { to: "/history", label: "Prediction History", icon: History },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="flex min-h-screen w-full">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-5">
          <div className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground glow-primary">
            <Activity className="size-4" strokeWidth={2.5} />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">ChargePulse</div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">EV Intelligence</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 p-3">
          <div className="eyebrow px-2 pb-2 pt-1">Workspace</div>
          {NAV.map((n) => {
            const active = n.to === "/" ? path === "/" : path.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "group flex items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <n.icon className={cn("size-4", active && "text-primary")} />
                {n.label}
                {active && <span className="ml-auto h-4 w-0.5 rounded-full bg-primary" />}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <div className="eyebrow mb-1">Course project</div>
          <p className="text-xs text-muted-foreground">Big Data Analytics · Spark MLlib on Hadoop/YARN</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-panel px-3 py-2 lg:hidden">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="whitespace-nowrap rounded px-2.5 py-1.5 text-xs text-muted-foreground" activeProps={{ className: "bg-secondary text-foreground" }} activeOptions={{ exact: n.to === "/" }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <main className="tech-grid flex-1 px-5 py-8 md:px-8 xl:px-10">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function TopBar() {
  const { data, isLoading } = useQuery(serviceStatusQuery);
  const ml = isLoading
    ? { tone: "muted" as const, label: "Checking…" }
    : !data?.configured
      ? { tone: "muted" as const, label: "Not configured" }
      : data.reachable
        ? { tone: "success" as const, label: `Connected · ${data.latencyMs} ms` }
        : { tone: "destructive" as const, label: "Configured · unreachable" };
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border bg-panel/90 px-5 backdrop-blur md:px-8">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">ChargePulse — EV Charging Intelligence</div>
        <div className="font-mono text-[11px] text-muted-foreground">
          Analysis {DATASET.periodStart} → {DATASET.periodEnd} · hours 14:00–23:00
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Pill><StatusDot tone="muted" /> Hadoop cluster: configured · not verified</Pill>
        <Pill><StatusDot tone={ml.tone} pulse={ml.tone === "success"} /> ML service: {ml.label}</Pill>
        <span className="rounded border border-warning/40 bg-warning/10 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-warning">
          Academic prototype
        </span>
      </div>
    </header>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="hidden items-center gap-2 rounded border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground xl:inline-flex">{children}</span>;
}
