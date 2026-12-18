"use client";

import type { Route } from "next";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Database, Moon, Search, Sparkles, Sun, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { navItems } from "@/components/app-shell/sidebar";
import { getSchemaCatalog } from "@/features/api/client";
import { useAuth } from "@/features/auth/auth-provider";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { cn } from "@/lib/utils";

type CommandAction = {
  id: string;
  label: string;
  subtitle: string;
  keywords: string;
  kind: "route" | "table" | "action";
  href?: Route;
  run?: () => void;
};

export function CommandPalette() {
  const router = useRouter();
  const { user } = useAuth();
  const open = useCopilotStore((state) => state.commandPaletteOpen);
  const setOpen = useCopilotStore((state) => state.setCommandPaletteOpen);
  const theme = useCopilotStore((state) => state.theme);
  const setTheme = useCopilotStore((state) => state.setTheme);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const catalogQuery = useQuery({
    queryKey: ["schema-catalog"],
    queryFn: getSchemaCatalog,
    enabled: open,
    staleTime: 60_000
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!useCopilotStore.getState().commandPaletteOpen);
      } else if (event.key === "Escape" && useCopilotStore.getState().commandPaletteOpen) {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const isAdmin = user?.role === "admin";
    const routeActions: CommandAction[] = [
      {
        id: "gen-sql",
        label: "Generate SQL from natural language",
        subtitle: "/copilot",
        href: "/copilot",
        keywords: "chat prompt sql generation ask copilot",
        kind: "route"
      },
      {
        id: "repair-sql",
        label: "Repair or diagnose SQL errors",
        subtitle: "/sql-repair",
        href: "/sql-repair" as Route,
        keywords: "repair fix syntax error ora connection",
        kind: "route"
      },
      {
        id: "inspect-graph",
        label: "Inspect schema relationships",
        subtitle: "/schema-graph",
        href: "/schema-graph",
        keywords: "graph joins tables relationships erd",
        kind: "route"
      },
      {
        id: "open-planner",
        label: "Open query planner",
        subtitle: "/planner",
        href: "/planner",
        keywords: "plan filters joins aggregations",
        kind: "route"
      },
      {
        id: "open-optimizer",
        label: "Review optimizer warnings",
        subtitle: "/optimizer",
        href: "/optimizer",
        keywords: "indexes performance warnings cost",
        kind: "route"
      },
      {
        id: "toggle-theme",
        label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
        subtitle: "Appearance",
        keywords: "theme dark light mode appearance",
        kind: "action",
        run: () => setTheme(theme === "dark" ? "light" : "dark")
      },
      ...navItems
        .filter((item) => !item.admin || isAdmin)
        .map((item) => ({
          id: `nav-${item.href}`,
          label: item.label,
          subtitle: item.href,
          href: item.href,
          keywords: `${item.label.toLowerCase()} navigate page`,
          kind: "route" as const
        }))
    ];

    const tableActions: CommandAction[] = (catalogQuery.data?.tables ?? []).map((table) => ({
      id: `table-${table.name}`,
      label: `Inspect table: ${table.name}`,
      subtitle: `${table.domain} · ${table.columns.length} columns`,
      keywords: `${table.name} ${table.domain} ${table.columns.map((c) => c.name).join(" ")}`,
      kind: "table",
      href: `/schema-explorer?table=${encodeURIComponent(table.name)}` as Route
    }));

    return [...routeActions, ...tableActions];
  }, [catalogQuery.data?.tables, setTheme, theme, user?.role]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return actions.slice(0, 14);
    return actions
      .filter((action) => `${action.label} ${action.subtitle} ${action.keywords}`.toLowerCase().includes(term))
      .slice(0, 16);
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeAction = useCallback(
    (action: CommandAction) => {
      setOpen(false);
      if (action.run) {
        action.run();
      } else if (action.href) {
        router.push(action.href);
      }
    },
    [router, setOpen]
  );

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm dark:bg-slate-950/75"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            className="absolute left-1/2 top-16 w-[min(720px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95 sm:top-20"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <Input
                className="h-12 pl-10 pr-20"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
                  } else if (event.key === "Enter" && results[activeIndex]) {
                    event.preventDefault();
                    executeAction(results[activeIndex]);
                  }
                }}
                autoFocus
                placeholder="Search commands, pages, or schema tables..."
              />
              <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-300/80 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300">
                ESC
              </kbd>
            </div>

            <div className="mt-3 max-h-80 space-y-1 overflow-auto pr-1 scrollbar-thin">
              {results.map((action, index) => {
                const selected = index === activeIndex;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => executeAction(action)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition",
                      selected
                        ? "bg-cyan-500/15 text-cyan-800 ring-1 ring-cyan-400/30 dark:bg-cyan-300/15 dark:text-cyan-100"
                        : "text-slate-700 hover:bg-slate-900/[0.06] dark:text-slate-300 dark:hover:bg-white/10"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {action.kind === "table" ? (
                        <Database className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-300" />
                      ) : action.kind === "action" ? (
                        theme === "dark" ? (
                          <Sun className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                        ) : (
                          <Moon className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-300" />
                        )
                      ) : action.id === "repair-sql" ? (
                        <Wrench className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                      ) : (
                        <Sparkles className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
                      )}
                      <span className="truncate font-medium">{action.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{action.subtitle}</span>
                      {selected ? <ArrowRight className="h-3.5 w-3.5" /> : null}
                    </span>
                  </button>
                );
              })}

              {!results.length ? (
                <div className="px-3 py-8 text-center text-sm text-slate-500">
                  No commands or tables match &ldquo;{query}&rdquo;.
                </div>
              ) : null}
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-slate-200/80 px-2 pt-2 text-[11px] text-slate-500 dark:border-white/10">
              <span>Use ↑↓ arrows to navigate, Enter to run</span>
              <span>Ctrl+K / ⌘K to toggle</span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
