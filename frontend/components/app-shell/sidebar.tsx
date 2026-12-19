"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bot,
  Braces,
  Database,
  GitBranch,
  LayoutDashboard,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Settings,
  ShieldCheck,
  Wrench,
  X,
  Zap,
  type LucideIcon
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { Icon3D, type Icon3DTone } from "@/components/ui/icon-3d";

type NavItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
  tone: Icon3DTone;
  group: "workspace" | "schema" | "tools" | "system";
  admin?: boolean;
};

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tone: "cyan", group: "workspace" },
  { href: "/copilot", label: "SQL Copilot", icon: Bot, tone: "cyan", group: "workspace" },
  { href: "/sql-repair" as Route, label: "SQL Repair", icon: Wrench, tone: "amber", group: "workspace" },
  { href: "/schema-explorer", label: "Schema Explorer", icon: Database, tone: "indigo", group: "schema" },
  { href: "/schema-graph", label: "Schema Graph", icon: GitBranch, tone: "cyan", group: "schema" },
  { href: "/data-model-studio", label: "Data Model Studio", icon: Network, tone: "indigo", group: "schema" },
  { href: "/execution", label: "Query Execution", icon: PlayCircle, tone: "amber", group: "tools" },
  { href: "/planner", label: "Query Planner", icon: Braces, tone: "indigo", group: "tools" },
  { href: "/optimizer", label: "SQL Optimizer", icon: Zap, tone: "emerald", group: "tools" },
  { href: "/settings", label: "Settings", icon: Settings, tone: "slate", group: "system" },
  { href: "/admin", label: "Admin Console", icon: ShieldCheck, tone: "emerald", group: "system", admin: true }
];

const iconAccentByTone: Record<Icon3DTone, string> = {
  cyan: "text-cyan-600 bg-cyan-500/10 border-cyan-400/20 dark:text-cyan-300 dark:bg-cyan-400/10 dark:border-cyan-300/20",
  indigo: "text-indigo-600 bg-indigo-500/10 border-indigo-400/20 dark:text-indigo-300 dark:bg-indigo-400/10 dark:border-indigo-300/20",
  amber: "text-amber-600 bg-amber-500/10 border-amber-400/20 dark:text-amber-300 dark:bg-amber-400/10 dark:border-amber-300/20",
  emerald: "text-emerald-600 bg-emerald-500/10 border-emerald-400/20 dark:text-emerald-300 dark:bg-emerald-400/10 dark:border-emerald-300/20",
  rose: "text-rose-600 bg-rose-500/10 border-rose-400/20 dark:text-rose-300 dark:bg-rose-400/10 dark:border-rose-300/20",
  slate: "text-slate-600 bg-slate-500/10 border-slate-400/20 dark:text-slate-300 dark:bg-slate-400/10 dark:border-white/15"
};

const groupLabels: Array<{ key: NavItem["group"]; label: string }> = [
  { key: "workspace", label: "Workspace" },
  { key: "schema", label: "Schema" },
  { key: "tools", label: "Query Tools" },
  { key: "system", label: "System" }
];

export function Sidebar({ mobile = false }: { mobile?: boolean }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const collapsed = useCopilotStore((state) => state.sidebarCollapsed);
  const setMobileSidebarOpen = useCopilotStore((state) => state.setMobileSidebarOpen);
  const setCollapsed = useCopilotStore((state) => state.setSidebarCollapsed);
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);

  const compact = collapsed && !mobile;
  const visibleItems = navItems.filter((item) => !item.admin || user?.role === "admin");

  return (
    <aside
      className={cn(
        "app-sidebar relative z-40 flex h-full flex-col border-r border-slate-200/80 bg-white/95 text-slate-700 backdrop-blur-xl transition-[width] duration-300 ease-out dark:border-white/10 dark:bg-slate-950/95 dark:text-slate-200",
        mobile ? "w-80 max-w-[86vw]" : "hidden lg:flex",
        compact ? "w-20" : "w-72"
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-slate-200/80 dark:border-white/10",
          compact ? "justify-center px-2" : "gap-3 px-4"
        )}
      >
        {compact ? (
          <button
            type="button"
            onClick={() => {
              setTooltip(null);
              setCollapsed(false);
            }}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="group flex h-10 w-10 items-center justify-center rounded-xl transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Icon3D icon={Bot} tone="cyan" size="md" />
          </button>
        ) : (
          <>
            <Icon3D icon={Bot} tone="cyan" size="md" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold tracking-tight text-slate-950 dark:text-white">
                SQL Copilot
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Enterprise analytics workspace
              </div>
            </div>
            {mobile ? (
              <Button
                variant="ghost"
                className="h-8 w-8 rounded-lg px-0"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                className="hidden h-8 w-8 rounded-lg px-0 lg:inline-flex"
                onClick={() => {
                  setTooltip(null);
                  setCollapsed(true);
                }}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            )}
          </>
        )}
      </div>

      <nav className={cn("min-h-0 flex-1 overflow-y-auto scrollbar-thin", compact ? "space-y-1.5 px-2.5 py-3" : "space-y-4 px-3 py-3")}>
        {groupLabels.map((group) => {
          const items = visibleItems.filter((item) => item.group === group.key);
          if (!items.length) return null;
          return (
            <div key={group.key} className="space-y-1">
              {!compact ? (
                <div className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              ) : (
                <div className="mx-auto my-1 h-px w-8 bg-slate-200 dark:bg-white/10" />
              )}
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const ItemIcon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setTooltip(null);
                      if (mobile) setMobileSidebarOpen(false);
                    }}
                    onMouseEnter={(event) => {
                      if (!compact) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setTooltip({ label: item.label, top: rect.top + rect.height / 2 });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                    onFocus={(event) => {
                      if (!compact) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setTooltip({ label: item.label, top: rect.top + rect.height / 2 });
                    }}
                    onBlur={() => setTooltip(null)}
                    className={cn(
                      "group relative flex h-10 items-center rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60",
                      compact ? "justify-center px-0" : "gap-3 px-2.5",
                      active
                        ? "bg-gradient-to-r from-cyan-500/15 via-sky-500/10 to-indigo-500/5 text-cyan-800 ring-1 ring-cyan-400/30 dark:from-cyan-400/15 dark:via-sky-400/10 dark:to-transparent dark:text-cyan-100"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                    )}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    title={compact ? item.label : undefined}
                  >
                    {active && !compact ? (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-cyan-400 to-indigo-500" />
                    ) : null}
                    {active ? (
                      <Icon3D icon={ItemIcon} tone={item.tone} size={compact ? "sm" : "xs"} />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-flex shrink-0 items-center justify-center rounded-lg border transition-transform duration-150 group-hover:scale-105",
                          compact ? "h-8 w-8" : "h-7 w-7",
                          iconAccentByTone[item.tone]
                        )}
                      >
                        <ItemIcon className={compact ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={2.1} />
                      </span>
                    )}
                    {!compact ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {compact ? (
        <div className="shrink-0 border-t border-slate-200/80 p-2.5 dark:border-white/10">
          <Button
            variant="outline"
            className="h-9 w-full rounded-xl px-0"
            onClick={() => {
              setTooltip(null);
              setCollapsed(false);
            }}
            aria-label="Open navigation panel"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </Button>
        </div>
      ) : null}

      {compact && tooltip ? (
        <div
          className="pointer-events-none fixed left-[5.5rem] z-[60] -translate-y-1/2 whitespace-nowrap rounded-lg border border-cyan-400/30 bg-slate-950/95 px-2.5 py-1.5 text-xs font-medium text-cyan-50 shadow-xl"
          style={{ top: tooltip.top }}
        >
          {tooltip.label}
        </div>
      ) : null}
    </aside>
  );
}
