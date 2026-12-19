"use client";

import Link from "next/link";
import type { Route } from "next";
import { AlertTriangle, Check, Code2, Copy, Gauge, KeyRound, PlayCircle, Wrench, Zap } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { useToastStore } from "@/features/store/use-toast-store";

export default function OptimizerPage() {
  const history = useCopilotStore((state) => state.history);
  const activeResponse = useCopilotStore((state) => state.activeResponse);
  const setActiveResponse = useCopilotStore((state) => state.setActiveResponse);
  const pushToast = useToastStore((state) => state.pushToast);
  const active = activeResponse ?? history.at(-1);

  const [copiedTarget, setCopiedTarget] = useState<"before" | "after" | null>(null);
  const [viewMode, setViewMode] = useState<"split" | "optimized">("split");

  const suggestions = active?.insights.optimizations ?? [];
  const tables = active?.insights.selected_tables ?? active?.insights.tables ?? ["projects", "clients"];
  const indexCandidates = active?.insights.index_suggestions?.length
    ? active.insights.index_suggestions
    : tables.map((table) => `${table}.id / join key coverage`);
  const risk = active?.insights.valid && (active.insights.confidence_breakdown?.overall ?? 0) >= 70 ? "Low execution risk" : "Needs validation";

  const copyText = async (text: string, target: "before" | "after") => {
    await navigator.clipboard.writeText(text);
    setCopiedTarget(target);
    window.setTimeout(() => setCopiedTarget((curr) => (curr === target ? null : curr)), 1500);
    pushToast({ title: `${target === "before" ? "Original" : "Optimized"} SQL copied`, variant: "success" });
  };

  const beforeSql = active?.sql ?? "-- Generate a query to inspect optimizer output.";
  const afterSql = active?.insights.optimized_sql ?? "-- Optimized SQL will appear here.";

  return (
    <AppShell>
      <PageHeader
        title="SQL Optimizer"
        description="Review performance suggestions, missing indexes, wildcard warnings, and execution risks."
        actions={
          history.length > 0 ? (
            <select
              aria-label="Select query to inspect"
              value={active?.query ?? ""}
              onChange={(event) => {
                const found = history.find((item) => item.query === event.target.value);
                if (found) setActiveResponse(found);
              }}
              className="h-9 max-w-64 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-cyan-400 dark:border-white/15 dark:bg-slate-950 dark:text-slate-100"
            >
              {history.slice().reverse().map((item, idx) => (
                <option key={`${idx}-${item.query}`} value={item.query}>{item.query}</option>
              ))}
            </select>
          ) : null
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Performance Suggestions</CardTitle>
            <Badge tone={suggestions.length ? "cyan" : "amber"}>{suggestions.length || 1} checks</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {(suggestions.length ? suggestions : ["Run a query in SQL Copilot to receive optimizer suggestions."]).map((item) => (
              <div key={item} className="flex gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                {suggestions.length ? <Zap className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-200" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-200" />}
                <span>{item}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Missing Index Candidates</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {indexCandidates.map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                  <KeyRound className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-200" />
                  <span>{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Risk Meter</CardTitle></CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Gauge className="h-5 w-5 text-cyan-600 dark:text-cyan-200" />
                <div>
                  <div className="text-sm font-medium text-slate-950 dark:text-white">{risk}</div>
                  <div className="mt-1 text-xs text-slate-500">Confidence {active?.insights.confidence ?? 0}% / business fit {Math.round(active?.insights.confidence_breakdown?.semantic ?? 0)}%</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Estimated Cost</CardTitle></CardHeader>
            <CardContent className="text-sm text-slate-700 dark:text-slate-300">
              Estimated reduction: {active?.insights.cost_reduction_percent ?? 0}%. {tables.length > 2 ? "Multi-hop join path." : tables.length > 1 ? "Direct join path." : "Single table scan."}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card className="mt-4">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2"><Code2 className="h-4 w-4 text-cyan-600 dark:text-cyan-200" />Before vs After SQL</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={viewMode === "split" ? "primary" : "outline"}
              className="h-8 px-3 text-xs"
              onClick={() => setViewMode("split")}
            >
              Side-by-side
            </Button>
            <Button
              variant={viewMode === "optimized" ? "primary" : "outline"}
              className="h-8 px-3 text-xs"
              onClick={() => setViewMode("optimized")}
            >
              Optimized only
            </Button>
            {active?.sql ? (
              <>
                <Link
                  href={`/execution?sql=${encodeURIComponent(active.insights.optimized_sql ?? active.sql)}` as Route}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Run in Execution
                </Link>
                <Link
                  href={`/sql-repair?sql=${encodeURIComponent(active.insights.optimized_sql ?? active.sql)}` as Route}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Check in Repair
                </Link>
              </>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className={viewMode === "split" ? "grid gap-4 xl:grid-cols-2" : "grid gap-4"}>
          {viewMode === "split" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Original SQL</span>
                <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => void copyText(beforeSql, "before")}>
                  {copiedTarget === "before" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy
                </Button>
              </div>
              <pre className="overflow-auto whitespace-pre-wrap break-all rounded-md bg-slate-950/80 p-4 text-sm text-cyan-100 scrollbar-thin">{beforeSql}</pre>
            </div>
          ) : null}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Optimized SQL</span>
              <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => void copyText(afterSql, "after")}>
                {copiedTarget === "after" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
            </div>
            <pre className="overflow-auto whitespace-pre-wrap break-all rounded-md bg-slate-950/80 p-4 text-sm text-emerald-100 scrollbar-thin">{afterSql}</pre>
          </div>
        </CardContent>
      </Card>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Optimization Explanation</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(active?.insights.optimization_explanation ?? ["Run a query to inspect optimizer reasoning."]).map((item) => <div key={item} className="rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">{item}</div>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Execution Plan</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(active?.insights.execution_plan ?? ["No execution plan available."]).map((item, index) => <div key={`${item}-${index}`} className="flex gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"><span className="font-semibold text-cyan-600 dark:text-cyan-200">{index + 1}</span>{item}</div>)}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
