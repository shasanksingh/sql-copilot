"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { CopilotIcon } from "@/components/ui/copilot-icon";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { FeedbackTrendPoint } from "@/features/api/types";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { cn } from "@/lib/utils";

type ChartDatum = {
  name: string;
  confidence: number;
  planner: number;
  validator: number;
  coverage: number;
  latencyMs: number;
  query: string;
  valid: boolean;
  fallback: boolean;
};

type SeriesKey = "confidence" | "planner" | "validator" | "latency";

const SERIES_OPTIONS: Array<{ key: SeriesKey; label: string; dot: string }> = [
  { key: "confidence", label: "Confidence", dot: "bg-cyan-400" },
  { key: "planner", label: "Planner", dot: "bg-indigo-400" },
  { key: "validator", label: "Validator", dot: "bg-emerald-400" },
  { key: "latency", label: "Latency", dot: "bg-amber-400" }
];

function clampPercent(value?: number | null) {
  return Math.max(0, Math.min(100, Number(value ?? 0)));
}

function AnalyticsTooltip({
  active,
  payload,
  label
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="max-w-xs rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur-md dark:border-white/15 dark:bg-slate-950/95">
      <div className="font-semibold text-slate-950 dark:text-white">{label}</div>
      <div className="mt-1 line-clamp-2 text-slate-600 dark:text-slate-400">{item.query || "Query event"}</div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-700 dark:text-slate-300">
        <span>Confidence</span>
        <span className="text-right font-semibold text-cyan-700 dark:text-cyan-200">{item.confidence.toFixed(1)}%</span>
        <span>Planner</span>
        <span className="text-right font-semibold text-indigo-700 dark:text-indigo-200">{item.planner.toFixed(1)}%</span>
        <span>Validator</span>
        <span className="text-right font-semibold text-emerald-700 dark:text-emerald-200">{item.validator.toFixed(1)}%</span>
        <span>Latency</span>
        <span className="text-right font-semibold text-amber-700 dark:text-amber-200">{Math.round(item.latencyMs)}ms</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Badge tone={item.valid ? "emerald" : "amber"} className="h-5 px-2 text-[10px]">{item.valid ? "Valid" : "Review"}</Badge>
        {item.fallback ? <Badge tone="amber" className="h-5 px-2 text-[10px]">Fallback</Badge> : null}
      </div>
    </div>
  );
}

export function AnalyticsChart({ trend = [], scopeLabel }: { trend?: FeedbackTrendPoint[]; scopeLabel?: string }) {
  const theme = useCopilotStore((state) => state.theme);
  const isLight = theme === "light";
  const [visible, setVisible] = useState<Record<SeriesKey, boolean>>({
    confidence: true,
    planner: true,
    validator: false,
    latency: true
  });

  const chartData = useMemo(
    () =>
      trend.slice(-24).map((point, index) => ({
        name: point.timestamp
          ? new Date(point.timestamp).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            })
          : `Run ${index + 1}`,
        confidence: clampPercent(point.system_confidence ?? point.confidence),
        planner: clampPercent(point.planner_score),
        validator: clampPercent(point.validator_score),
        coverage: clampPercent(point.coverage_confidence ?? point.confidence),
        latencyMs: Math.round(point.latency_ms ?? point.execution_time * 1000),
        query: point.query,
        valid: point.valid,
        fallback: Boolean(point.fallback_used)
      })),
    [trend]
  );

  const validRate = chartData.length
    ? Math.round((chartData.filter((item) => item.valid).length / chartData.length) * 100)
    : 0;
  const averageLatency = chartData.length
    ? Math.round(chartData.reduce((sum, item) => sum + item.latencyMs, 0) / chartData.length)
    : 0;

  const gridStroke = isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.08)";
  const axisStroke = isLight ? "#64748b" : "#94a3b8";

  const toggleSeries = (key: SeriesKey) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 opacity-80" />
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Query Analytics</CardTitle>
            {scopeLabel ? <Badge tone="indigo" className="h-5 px-2 text-[10px]">{scopeLabel}</Badge> : null}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Toggle series below to focus on confidence, planning, validation, or response time.
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Badge tone="emerald">{validRate}% valid</Badge>
          <Badge tone="amber">{averageLatency}ms avg</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SERIES_OPTIONS.map((option) => {
            const active = visible[option.key];
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSeries(option.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                  active
                    ? "border-cyan-400/40 bg-cyan-500/10 text-slate-900 dark:bg-cyan-400/15 dark:text-white"
                    : "border-slate-200 bg-transparent text-slate-400 opacity-70 hover:opacity-100 dark:border-white/10 dark:text-slate-500"
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", option.dot, !active && "opacity-40")} />
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="h-72">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 6, bottom: 0, left: -12 }}>
                <defs>
                  <linearGradient id="confidenceGrad" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={isLight ? 0.32 : 0.45} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="latencyGrad" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.14} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
                <XAxis dataKey="name" minTickGap={28} stroke={axisStroke} tick={{ fontSize: 11, fill: axisStroke }} />
                <YAxis yAxisId="score" domain={[0, 100]} stroke={axisStroke} tick={{ fontSize: 11, fill: axisStroke }} />
                {visible.latency ? (
                  <YAxis yAxisId="latency" orientation="right" stroke={isLight ? "#b45309" : "#fbbf24"} tick={{ fontSize: 11, fill: isLight ? "#b45309" : "#fbbf24" }} width={44} />
                ) : null}
                <Tooltip content={<AnalyticsTooltip />} />
                <ReferenceLine yAxisId="score" y={75} stroke="rgba(245,158,11,0.55)" strokeDasharray="4 4" />
                {visible.latency ? (
                  <Bar yAxisId="latency" dataKey="latencyMs" name="Latency" radius={[4, 4, 0, 0]} barSize={14}>
                    {chartData.map((item, index) => (
                      <Cell key={`${item.name}-${index}`} fill={item.fallback ? "rgba(251,191,36,0.55)" : "url(#latencyGrad)"} />
                    ))}
                  </Bar>
                ) : null}
                {visible.confidence ? (
                  <Area yAxisId="score" type="monotone" dataKey="confidence" stroke="#06b6d4" fill="url(#confidenceGrad)" strokeWidth={2.4} />
                ) : null}
                {visible.planner ? (
                  <Line yAxisId="score" type="monotone" dataKey="planner" name="Planner" stroke="#6366f1" strokeWidth={2.2} dot={false} />
                ) : null}
                {visible.validator ? (
                  <Line yAxisId="score" type="monotone" dataKey="validator" name="Validator" stroke="#10b981" strokeWidth={2.2} dot={false} />
                ) : null}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 px-6 text-center dark:border-white/10">
              <div className="text-sm font-medium text-slate-700 dark:text-slate-300">No query activity in this range yet</div>
              <p className="max-w-sm text-xs text-slate-500">Run a question in SQL Copilot to populate your personal confidence, planning, and latency trends.</p>
              <Link
                href="/copilot"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 px-4 text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-105"
              >
                <CopilotIcon className="h-3.5 w-3.5" />
                Open SQL Copilot
              </Link>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
