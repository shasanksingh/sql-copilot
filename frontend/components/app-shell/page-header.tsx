"use client";

import {
  Braces,
  Database,
  GitBranch,
  LayoutDashboard,
  Network,
  PlayCircle,
  Settings,
  ShieldCheck,
  Wrench,
  Zap
} from "lucide-react";
import type { ReactNode } from "react";
import { Icon3D, type Icon3DTone, type IconComponent } from "@/components/ui/icon-3d";
import { CopilotIcon } from "@/components/ui/copilot-icon";
import { cn } from "@/lib/utils";

const pageIconMap: Record<string, { icon: IconComponent; tone: Icon3DTone }> = {
  Dashboard: { icon: LayoutDashboard, tone: "cyan" },
  "SQL Copilot": { icon: CopilotIcon, tone: "cyan" },
  "SQL Copilot Chat": { icon: CopilotIcon, tone: "cyan" },
  "SQL Repair": { icon: Wrench, tone: "amber" },
  "Schema Explorer": { icon: Database, tone: "indigo" },
  "Schema Graph": { icon: GitBranch, tone: "cyan" },
  "Data Model Studio": { icon: Network, tone: "indigo" },
  "Query Execution": { icon: PlayCircle, tone: "amber" },
  "Query Planner": { icon: Braces, tone: "indigo" },
  "SQL Optimizer": { icon: Zap, tone: "emerald" },
  Settings: { icon: Settings, tone: "slate" },
  "Admin Review": { icon: ShieldCheck, tone: "emerald" },
  "Administrator Console": { icon: ShieldCheck, tone: "emerald" }
};

export function PageHeader({
  title,
  description,
  compact = false,
  icon,
  tone,
  actions,
  meta
}: {
  title: string;
  description: string;
  compact?: boolean;
  icon?: IconComponent;
  tone?: Icon3DTone;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  const iconConfig = pageIconMap[title] ?? pageIconMap.Dashboard;
  const HeaderIcon = icon ?? iconConfig.icon;

  return (
    <section
      className={cn(
        "relative mb-3 overflow-hidden rounded-xl border border-slate-200/80 bg-white/85 shadow-[0_6px_20px_rgba(15,23,42,0.04)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/60 dark:shadow-[0_8px_24px_rgba(2,6,23,0.28)]",
        compact && "mb-2.5"
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 opacity-85" />
      <div
        className={cn(
          "relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
          compact ? "px-3 py-2" : "px-4 py-2.5"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon3D icon={HeaderIcon} tone={tone ?? iconConfig.tone} size={compact ? "xs" : "sm"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1
                className={cn(
                  "truncate font-semibold tracking-tight text-slate-950 dark:text-white",
                  compact ? "text-base md:text-lg" : "text-lg md:text-xl"
                )}
              >
                {title}
              </h1>
              <p className={cn("hidden truncate text-slate-500 dark:text-slate-400 md:block", compact ? "text-xs" : "text-xs")}>
                {description}
              </p>
            </div>
            {meta ? <div className="mt-1.5 flex flex-wrap gap-1.5">{meta}</div> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div> : null}
      </div>
    </section>
  );
}
