"use client";

import {
  Bot,
  Braces,
  Database,
  GitBranch,
  LayoutDashboard,
  Network,
  PlayCircle,
  Settings,
  ShieldCheck,
  Wrench,
  Zap,
  type LucideIcon
} from "lucide-react";
import type { ReactNode } from "react";
import { Icon3D, type Icon3DTone } from "@/components/ui/icon-3d";
import { cn } from "@/lib/utils";

const pageIconMap: Record<string, { icon: LucideIcon; tone: Icon3DTone }> = {
  Dashboard: { icon: LayoutDashboard, tone: "cyan" },
  "SQL Copilot": { icon: Bot, tone: "cyan" },
  "SQL Copilot Chat": { icon: Bot, tone: "cyan" },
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
  icon?: LucideIcon;
  tone?: Icon3DTone;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  const iconConfig = pageIconMap[title] ?? pageIconMap.Dashboard;
  const HeaderIcon = icon ?? iconConfig.icon;

  return (
    <section
      className={cn(
        "relative mb-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-[0_12px_36px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/55 dark:shadow-[0_16px_48px_rgba(2,6,23,0.35)]",
        compact && "mb-3"
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 opacity-85" />
      <div className="pointer-events-none absolute -left-16 -top-16 h-40 w-56 rounded-full bg-cyan-400/10 blur-3xl dark:bg-cyan-400/12" />
      <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-56 rounded-full bg-indigo-400/10 blur-3xl dark:bg-indigo-400/12" />
      <div
        className={cn(
          "relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
          compact ? "p-3.5" : "p-4 md:p-5"
        )}
      >
        <div className="flex min-w-0 gap-3.5">
          <Icon3D icon={HeaderIcon} tone={tone ?? iconConfig.tone} size={compact ? "md" : "lg"} />
          <div className="min-w-0">
            <h1
              className={cn(
                "font-semibold tracking-tight text-slate-950 dark:text-white",
                compact ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"
              )}
            >
              {title}
            </h1>
            <p className={cn("max-w-3xl text-slate-600 dark:text-slate-400", compact ? "mt-0.5 text-xs leading-5" : "mt-1.5 text-sm leading-6")}>
              {description}
            </p>
            {meta ? <div className="mt-3 flex flex-wrap gap-2">{meta}</div> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </section>
  );
}
