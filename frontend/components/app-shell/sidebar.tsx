"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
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
  Zap
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { Icon3D, type Icon3DTone, type IconComponent } from "@/components/ui/icon-3d";
import { BrandLogo, BrandMark } from "@/components/ui/brand-logo";
import { CopilotIcon } from "@/components/ui/copilot-icon";

type NavItem = {
  href: Route;
  label: string;
  icon: IconComponent;
  tone: Icon3DTone;
  group: "workspace" | "schema" | "tools" | "system";
  admin?: boolean;
};

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tone: "cyan", group: "workspace" },
  { href: "/copilot", label: "SQL Copilot", icon: CopilotIcon, tone: "cyan", group: "workspace" },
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

const dotColorByTone: Record<Icon3DTone, string> = {
  cyan: "bg-cyan-400",
  indigo: "bg-indigo-400",
  amber: "bg-amber-400",
  emerald: "bg-emerald-400",
  rose: "bg-rose-400",
  slate: "bg-slate-400"
};

const groupLabels: Array<{ key: NavItem["group"]; label: string }> = [
  { key: "workspace", label: "Workspace" },
  { key: "schema", label: "Schema" },
  { key: "tools", label: "Query Tools" },
  { key: "system", label: "System" }
];

type TooltipState = { label: string; group: string; tone: Icon3DTone; top: number };

export function Sidebar({ mobile = false }: { mobile?: boolean }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const collapsed = useCopilotStore((state) => state.sidebarCollapsed);
  const setMobileSidebarOpen = useCopilotStore((state) => state.setMobileSidebarOpen);
  const setCollapsed = useCopilotStore((state) => state.setSidebarCollapsed);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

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
      <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-cyan-400/20 via-indigo-400/15 to-transparent" />

      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-slate-200/80 dark:border-white/10",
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
            className="group flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 hover:scale-110 hover:shadow-[0_0_24px_rgba(34,211,238,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <BrandMark size="md" />
          </button>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <BrandLogo subtitle="Enterprise workspace" size="md" />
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
                <div className="mx-auto my-1.5 h-px w-8 bg-gradient-to-r from-transparent via-cyan-400/35 to-transparent" />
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
                      setTooltip({ label: item.label, group: group.label, tone: item.tone, top: rect.top + rect.height / 2 });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                    onFocus={(event) => {
                      if (!compact) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setTooltip({ label: item.label, group: group.label, tone: item.tone, top: rect.top + rect.height / 2 });
                    }}
                    onBlur={() => setTooltip(null)}
                    className={cn(
                      "group relative flex h-10 items-center rounded-xl text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60",
                      compact ? "justify-center px-0" : "gap-3 px-2.5",
                      active
                        ? "text-cyan-800 dark:text-cyan-100"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                    )}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={cn(
                          "pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-cyan-500/15 via-sky-500/10 to-indigo-500/5 ring-1 ring-cyan-400/35 dark:from-cyan-400/20 dark:via-sky-400/10 dark:to-indigo-500/10",
                          compact && "shadow-[0_0_22px_rgba(34,211,238,0.28)]"
                        )}
                      />
                    ) : null}
                    {active ? (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={cn(
                          "absolute top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-cyan-400 to-indigo-500",
                          compact ? "-left-2.5" : "left-0"
                        )}
                      />
                    ) : null}
                    <span
                      className={cn(
                        "relative z-10 inline-flex shrink-0 items-center justify-center transition-all duration-200",
                        compact && "group-hover:-translate-y-0.5 group-hover:scale-110"
                      )}
                    >
                      {active ? (
                        <Icon3D icon={ItemIcon} tone={item.tone} size={compact ? "sm" : "xs"} />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-flex shrink-0 items-center justify-center rounded-lg border transition-all duration-200",
                            compact
                              ? "h-8 w-8 group-hover:border-cyan-400/50 group-hover:shadow-[0_0_16px_rgba(34,211,238,0.25)]"
                              : "h-7 w-7 group-hover:scale-105",
                            iconAccentByTone[item.tone]
                          )}
                        >
                          <ItemIcon className={compact ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={2.1} />
                        </span>
                      )}
                    </span>
                    {!compact ? <span className="relative z-10 truncate">{item.label}</span> : null}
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
            className="group h-9 w-full rounded-xl border-cyan-400/25 px-0 transition-all duration-200 hover:border-cyan-400/60 hover:bg-cyan-500/10 hover:shadow-[0_0_18px_rgba(34,211,238,0.2)]"
            onClick={() => {
              setTooltip(null);
              setCollapsed(false);
            }}
            aria-label="Open navigation panel"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-cyan-500 dark:group-hover:text-cyan-300" />
          </Button>
        </div>
      ) : null}

      <AnimatePresence>
        {compact && tooltip ? (
          <motion.div
            key={tooltip.label}
            initial={{ opacity: 0, x: -8, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -6, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
            className="pointer-events-none fixed left-[5.5rem] z-[60] -translate-y-1/2 whitespace-nowrap rounded-xl border border-cyan-400/35 bg-slate-950/95 px-3 py-2 text-left text-cyan-50 shadow-[0_14px_34px_rgba(2,6,23,0.55),0_0_20px_rgba(34,211,238,0.18)] backdrop-blur-xl"
            style={{ top: tooltip.top }}
          >
            <span className="absolute -left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-cyan-400/35 bg-slate-950" />
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", dotColorByTone[tooltip.tone])} />
              <div>
                <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-cyan-300/80">
                  {tooltip.group}
                </div>
                <div className="text-xs font-semibold leading-tight text-white">
                  {tooltip.label}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </aside>
  );
}
