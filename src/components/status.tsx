import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "success" | "destructive" | "warning" | "muted" | "primary";
const dot: Record<Tone, string> = {
  success: "bg-success",
  destructive: "bg-destructive",
  warning: "bg-warning",
  muted: "bg-muted-foreground/60",
  primary: "bg-primary",
};

export function StatusDot({ tone, pulse }: { tone: Tone; pulse?: boolean }) {
  return <span className={cn("inline-block size-1.5 rounded-full", dot[tone], pulse && "animate-pulse-dot")} />;
}

export function ModeBadge({ mode }: { mode: "live" | "demo" }) {
  return mode === "live" ? (
    <span className="inline-flex items-center gap-1.5 rounded border border-success/40 bg-success/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-success">
      <StatusDot tone="success" /> Live model
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded border border-warning/50 bg-warning/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-warning">
      <StatusDot tone="warning" /> Demo mode
    </span>
  );
}

export function PreliminaryBadge() {
  return (
    <span className="rounded border border-warning/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-warning">
      Preliminary
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, right }: { eyebrow: string; title: string; description?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <div className="eyebrow mb-2 text-primary">{eyebrow}</div>
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        {description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function Panel({ title, subtitle, right, children, className }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("panel p-5", className)}>
      {(title || right) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Caveat({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-xs leading-relaxed text-muted-foreground">{children}</div>;
}
