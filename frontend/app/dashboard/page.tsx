"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Braces,
  CalendarDays,
  CheckCircle2,
  Database,
  FileCode2,
  Gauge,
  GitBranch,
  Inbox,
  LayoutDashboard,
  Network,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Wrench,
  Zap,
  X
} from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node
} from "reactflow";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { AnalyticsChart } from "@/components/dashboard/analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getMetrics, getRelationships } from "@/features/api/client";
import type { FeedbackTrendPoint, RelationshipResponse, SchemaRelationship } from "@/features/api/types";
import { useAuth } from "@/features/auth/auth-provider";
import { cn } from "@/lib/utils";
import { Icon3D, type Icon3DTone, type IconComponent } from "@/components/ui/icon-3d";
import { CopilotIcon } from "@/components/ui/copilot-icon";

const ranges = [
  { key: "day", label: "Day", days: 1, helper: "Last 24 hours" },
  { key: "week", label: "Week", days: 7, helper: "Last 7 days" },
  { key: "month", label: "Month", days: 30, helper: "Last 30 days" },
  { key: "quarter", label: "Quarter", days: 90, helper: "Last 90 days" },
  { key: "year", label: "Year", days: 365, helper: "Last 365 days" },
  { key: "all", label: "All", days: null, helper: "Complete history" }
] as const;

type RangeKey = typeof ranges[number]["key"];
type RangeOption = typeof ranges[number];
type ActivityScope = "all" | "mine" | "public" | "private";
type DashboardMetric = {
  key: string;
  label: string;
  value: string;
  helper: string;
  detail: string;
  icon: IconComponent;
  tone: Icon3DTone;
  actionHref?: Route;
  actionLabel?: string;
};

const DASHBOARD_RANGE_STORAGE_KEY = "sql-copilot.dashboard.range";

function normalizeRangeKey(value?: string | null): RangeKey | null {
  return ranges.some((item) => item.key === value) ? (value as RangeKey) : null;
}

function trendTimestamp(timestamp?: string | null) {
  const parsed = Date.parse(timestamp ?? "");
  return Number.isFinite(parsed) ? parsed : null;
}

function average(values: number[]) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? finite.reduce((sum, value) => sum + value, 0) / finite.length : 0;
}

function percent(value: number) {
  return `${Math.round(value * 100) / 100}%`;
}

function relationshipKey(relationship: SchemaRelationship) {
  return [
    relationship.from_table,
    relationship.from_column,
    relationship.to_table,
    relationship.to_column
  ].join("|");
}

function flattenRelationships(relationships?: RelationshipResponse["relationships"]) {
  const seen = new Set<string>();
  const list: SchemaRelationship[] = [];
  Object.values(relationships ?? {}).flat().forEach((relationship) => {
    const key = relationshipKey(relationship);
    if (seen.has(key)) return;
    seen.add(key);
    list.push(relationship);
  });
  return list;
}

function readPersistedRange() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return normalizeRangeKey(params.get("range")) ?? normalizeRangeKey(window.localStorage.getItem(DASHBOARD_RANGE_STORAGE_KEY));
}

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [range, setRange] = useState<RangeKey>("week");
  const [activityScope, setActivityScope] = useState<ActivityScope>("all");
  const [activityStatus, setActivityStatus] = useState<"all" | "valid" | "review">("all");
  const [activitySearch, setActivitySearch] = useState("");
  const [quickPrompt, setQuickPrompt] = useState("");
  const [rangeHydrated, setRangeHydrated] = useState(false);
  const [activeMetricKey, setActiveMetricKey] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<FeedbackTrendPoint | null>(null);
  const [relationshipsOpen, setRelationshipsOpen] = useState(false);

  useEffect(() => {
    const persistedRange = readPersistedRange();
    if (persistedRange) setRange(persistedRange);
    setRangeHydrated(true);
  }, []);

  useEffect(() => {
    if (!rangeHydrated || typeof window === "undefined") return;
    window.localStorage.setItem(DASHBOARD_RANGE_STORAGE_KEY, range);
    const url = new URL(window.location.href);
    if (url.searchParams.get("range") !== range) {
      url.searchParams.set("range", range);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [range, rangeHydrated]);

  const isAdmin = user?.role === "admin";
  const effectiveActivityScope: ActivityScope = isAdmin ? activityScope : "public";
  const scopeLabel = isAdmin
    ? activityScope === "all"
      ? "All users (Admin)"
      : activityScope === "mine"
        ? "Your activity"
        : activityScope === "private"
          ? "Confidential only"
          : "All public users"
    : "Your activity";
  const metricsQuery = useQuery({
    queryKey: ["metrics", range, effectiveActivityScope],
    queryFn: () => getMetrics(range, effectiveActivityScope),
    enabled: rangeHydrated,
    placeholderData: keepPreviousData,
    refetchInterval: rangeHydrated ? 10_000 : false,
    refetchOnWindowFocus: true,
    staleTime: 5_000
  });
  const schemaQuery = useQuery({ queryKey: ["relationships"], queryFn: getRelationships });
  const metrics = metricsQuery.data;
  const llmMetrics = metrics?.llm_metrics;
  const selectedRange = ranges.find((item) => item.key === range) ?? ranges[1];
  const isDashboardLoading = !rangeHydrated || metricsQuery.isLoading || schemaQuery.isLoading;
  const isRangeFetching = rangeHydrated && metricsQuery.isFetching;
  const relationshipList = useMemo(() => flattenRelationships(schemaQuery.data?.relationships), [schemaQuery.data?.relationships]);
  const relationshipCount = metrics?.enterprise_schema?.relationships_count ?? relationshipList.length;
  const filteredTrend = useMemo(() => (
    [...(metrics?.trend ?? [])].sort((left, right) => {
      const leftTime = trendTimestamp(left.timestamp) ?? 0;
      const rightTime = trendTimestamp(right.timestamp) ?? 0;
      return leftTime - rightTime;
    })
  ), [metrics?.trend]);
  const rangeMetrics = useMemo(() => {
    const count = filteredTrend.length;
    const validCount = filteredTrend.filter((point) => point.valid).length;
    const successfulCount = filteredTrend.filter((point) => point.valid && point.reward > 0).length;
    const fallbackCount = filteredTrend.filter((point) => point.fallback_used).length;
    return {
      plannerAccuracy: count ? average(filteredTrend.map((point) => point.planner_score)) : metrics?.planner_accuracy ?? 0,
      sqlAccuracy: count ? (validCount / count) * 100 : metrics?.sql_accuracy ?? 0,
      validatorPrecision: count ? average(filteredTrend.map((point) => point.validator_score)) : metrics?.validator_precision ?? 0,
      confidenceReliability: count
        ? average(filteredTrend.map((point) => point.valid ? point.confidence : 100 - point.confidence))
        : metrics?.confidence_reliability ?? 0,
      successRate: count ? (successfulCount / count) * 100 : metrics?.query_success_rate ?? 0,
      averageLatency: count ? average(filteredTrend.map((point) => point.execution_time)) : metrics?.average_latency ?? 0,
      fallbackRate: count ? (fallbackCount / count) * 100 : metrics?.research_metrics?.fallback_rate ?? llmMetrics?.fallback_rate ?? 0,
      fallbackCount,
      validCount,
      count
    };
  }, [filteredTrend, llmMetrics?.fallback_rate, metrics]);

  const stats: DashboardMetric[] = [
    {
      key: "planner_accuracy",
      label: "Planner Accuracy",
      value: percent(rangeMetrics.plannerAccuracy),
      helper: `${rangeMetrics.count} evaluated ${rangeMetrics.count === 1 ? "plan" : "plans"}`,
      detail: "Average confidence from table selection, joins, filters, aggregations, and plan assembly for the selected range.",
      icon: Braces,
      tone: "cyan",
      actionHref: "/planner",
      actionLabel: "Open Planner"
    },
    {
      key: "sql_accuracy",
      label: "SQL Accuracy",
      value: percent(rangeMetrics.sqlAccuracy),
      helper: `${rangeMetrics.validCount}/${rangeMetrics.count || 0} validated`,
      detail: "Share of generated SQL runs that passed validation and read-only policy checks in this dashboard range.",
      icon: FileCode2,
      tone: "emerald",
      actionHref: "/copilot",
      actionLabel: "Open Copilot"
    },
    {
      key: "validator_precision",
      label: "Validator Precision",
      value: percent(rangeMetrics.validatorPrecision),
      helper: "Read-only policy and schema checks",
      detail: "Average validator score from schema compatibility, SQL safety, and execution readiness checks.",
      icon: ShieldCheck,
      tone: "indigo",
      actionHref: "/optimizer",
      actionLabel: "Open Optimizer"
    },
    {
      key: "confidence_reliability",
      label: "Confidence Reliability",
      value: percent(rangeMetrics.confidenceReliability),
      helper: "Outcome-aligned confidence",
      detail: "How closely system confidence follows the actual validation outcome for recent query activity.",
      icon: Gauge,
      tone: "amber",
      actionHref: "/copilot",
      actionLabel: "Review Queries"
    }
  ];

  const schemaStats: DashboardMetric[] = [
    {
      key: "validated_queries",
      label: "Validated queries",
      value: String(rangeMetrics.validCount),
      helper: `${rangeMetrics.count} events in ${selectedRange.label.toLowerCase()} range`,
      detail: "Validated SQL generations in the selected dashboard range.",
      icon: CheckCircle2,
      tone: "emerald",
      actionHref: "/copilot",
      actionLabel: "Open Copilot"
    },
    {
      key: "average_latency",
      label: "Average latency",
      value: `${rangeMetrics.averageLatency.toFixed(3)}s`,
      helper: "Mean response time",
      detail: "Average SQL generation and validation latency for the selected range.",
      icon: Timer,
      tone: "amber",
      actionHref: "/execution",
      actionLabel: "Execution View"
    },
    {
      key: "schema_tables",
      label: "Schema tables",
      value: String(metrics?.enterprise_schema?.tables_count ?? schemaQuery.data?.tables.length ?? 0),
      helper: `${metrics?.enterprise_schema?.domains_count ?? 0} domains indexed`,
      detail: "Tables available to schema search and the SQL planner.",
      icon: Database,
      tone: "indigo",
      actionHref: "/schema-explorer",
      actionLabel: "Explore Schema"
    }
  ];

  const telemetryStats: DashboardMetric[] = [
    {
      key: "intent_accuracy",
      label: "Intent accuracy",
      value: percent(filteredTrend.length ? average(filteredTrend.map((point) => point.intent_score)) : metrics?.agent_telemetry?.intent_accuracy ?? 0),
      helper: "Intent classifier signal",
      detail: "Average request confidence from the evaluation rows in the current range.",
      icon: CopilotIcon,
      tone: "cyan",
      actionHref: "/planner",
      actionLabel: "Open Planner"
    },
    {
      key: "telemetry_planner_accuracy",
      label: "Planner accuracy",
      value: percent(rangeMetrics.plannerAccuracy),
      helper: "Planner confidence signal",
      detail: "Planner-specific telemetry for table, join, filter, and aggregation decisions.",
      icon: Braces,
      tone: "indigo",
      actionHref: "/planner",
      actionLabel: "Open Planner"
    },
    {
      key: "validation_accuracy",
      label: "Validation accuracy",
      value: percent(rangeMetrics.validatorPrecision),
      helper: "Validator telemetry signal",
      detail: "Validator score for policy safety, schema usage, and SQL structure.",
      icon: ShieldCheck,
      tone: "emerald",
      actionHref: "/optimizer",
      actionLabel: "Open Optimizer"
    },
    {
      key: "optimization_accuracy",
      label: "Optimization accuracy",
      value: percent(rangeMetrics.successRate),
      helper: "Successful optimized outputs",
      detail: "Optimization pass rate based on validated, rewarded query outcomes.",
      icon: Zap,
      tone: "amber",
      actionHref: "/optimizer",
      actionLabel: "Open Optimizer"
    },
    {
      key: "five_table_success",
      label: "5+ table success",
      value: percent(metrics?.research_metrics?.five_plus_table_success_rate ?? 0),
      helper: "Enterprise query success",
      detail: "Success rate for larger enterprise-style plans that span at least five tables.",
      icon: Network,
      tone: "cyan",
      actionHref: "/planner",
      actionLabel: "Open Planner"
    },
    {
      key: "repair_attempts",
      label: "Repair attempts",
      value: String(llmMetrics?.repair_attempts ?? 0),
      helper: "SQL repair loop usage",
      detail: "Number of repair passes used during query review.",
      icon: Wrench,
      tone: "slate",
      actionHref: "/settings",
      actionLabel: "Provider Settings"
    }
  ];

  const growthStats: DashboardMetric[] = [
    {
      key: "schema_requests",
      label: "Pending requests",
      value: String(metrics?.schema_growth?.pending_requests ?? 0),
      helper: `${metrics?.schema_growth?.total_requests ?? 0} total schema requests`,
      detail: "Schema requests waiting for review or application into the live metadata catalog.",
      icon: Inbox,
      tone: "amber",
      actionHref: "/admin/schema-requests",
      actionLabel: "Review Requests"
    }
  ];

  const activeMetric = [...stats, ...schemaStats, ...telemetryStats, ...growthStats].find((item) => item.key === activeMetricKey) ?? null;

  const visibleActivity = useMemo(() => {
    const term = activitySearch.trim().toLowerCase();
    return filteredTrend
      .filter((item) => {
        if (activityStatus === "valid" && !item.valid) return false;
        if (activityStatus === "review" && item.valid) return false;
        if (term && !item.query.toLowerCase().includes(term)) return false;
        return true;
      })
      .slice(-6)
      .reverse();
  }, [activitySearch, activityStatus, filteredTrend]);

  const healthBreakdown = useMemo(() => {
    const total = filteredTrend.length || 1;
    const high = filteredTrend.filter((item) => item.confidence >= 85).length;
    const mid = filteredTrend.filter((item) => item.confidence >= 65 && item.confidence < 85).length;
    const low = filteredTrend.filter((item) => item.confidence < 65).length;
    const direct = filteredTrend.filter((item) => !item.fallback_used).length;
    const fallback = filteredTrend.filter((item) => item.fallback_used).length;
    const latencies = filteredTrend.map((item) => Math.round(item.latency_ms ?? item.execution_time * 1000)).filter((n) => Number.isFinite(n));
    return {
      total: filteredTrend.length,
      high,
      mid,
      low,
      highPct: filteredTrend.length ? Math.round((high / total) * 100) : 0,
      midPct: filteredTrend.length ? Math.round((mid / total) * 100) : 0,
      lowPct: filteredTrend.length ? Math.round((low / total) * 100) : 0,
      direct,
      fallback,
      fastestMs: latencies.length ? Math.min(...latencies) : 0,
      slowestMs: latencies.length ? Math.max(...latencies) : 0
    };
  }, [filteredTrend]);

  const quickPrompts = useMemo(() => {
    const base = [
      "List Clients",
      "Show Employees from this month",
      "Active associate assignments by project",
      "Customers with unpaid invoices"
    ];
    const tablePrompts = (schemaQuery.data?.tables ?? [])
      .slice(0, 2)
      .map((tbl) => `List ${tbl.replace(/_/g, " ")}`);
    return [...new Set([...base, ...tablePrompts])].slice(0, 5);
  }, [schemaQuery.data?.tables]);

  const launchPrompt = (promptText = quickPrompt) => {
    const cleaned = promptText.trim();
    if (!cleaned) return;
    router.push(`/copilot?q=${encodeURIComponent(cleaned)}` as Route);
  };

  return (
    <AppShell>
      <PageHeader
        title="Dashboard"
        description="Review request quality, confidence, and recent SQL activity."
        meta={(
          <>
            <Badge tone="cyan">{filteredTrend.length} {filteredTrend.length === 1 ? "event" : "events"}</Badge>
            <Badge tone="emerald">{percent(rangeMetrics.successRate)} success</Badge>
            <Badge tone="indigo">{scopeLabel}</Badge>
          </>
        )}
        actions={(
          <>
            <Button variant="outline" className="h-9 px-2.5 text-xs sm:h-10 sm:px-3 sm:text-sm" onClick={() => setRelationshipsOpen(true)}>
              <Icon3D icon={GitBranch} tone="cyan" size="xs" />
              Relationships
            </Button>
            <Link
              href="/copilot"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-950 dark:border-white/15 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white sm:h-10 sm:gap-2 sm:px-3 sm:text-sm"
            >
              <Icon3D icon={FileCode2} tone="emerald" size="xs" />
              Copilot
            </Link>
            <Button
              variant="outline"
              className="h-9 px-2.5 text-xs sm:h-10 sm:px-3 sm:text-sm"
              onClick={() => { void metricsQuery.refetch(); void schemaQuery.refetch(); }}
              disabled={!rangeHydrated || metricsQuery.isFetching || schemaQuery.isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isRangeFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </>
        )}
      />
      {isAdmin ? (
        <Card className="mb-4 border-indigo-300/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="font-medium text-slate-950 dark:text-white">Administrator activity access</div>
                <Badge tone="indigo">Admin only</Badge>
              </div>
              <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Review public activity and isolated confidential commands without exposing them to regular accounts.
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                <span>{metrics?.admin_activity?.public_events ?? 0} public events</span>
                <span aria-hidden="true">•</span>
                <span>{metrics?.admin_activity?.private_events ?? 0} confidential events</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2" aria-label="Administrator activity scope">
              {([
                ["all", "All users"],
                ["mine", "My activity"],
                ["public", "Public"],
                ["private", "Confidential"]
              ] as const).map(([value, label]) => (
                <Button
                  key={value}
                  variant={activityScope === value ? "primary" : "outline"}
                  className="h-9 px-3"
                  onClick={() => setActivityScope(value)}
                >
                  {label}
                </Button>
              ))}
              <Link
                href="/admin"
                className="inline-flex h-9 items-center justify-center rounded-md border border-indigo-300/25 bg-indigo-300/10 px-3 text-sm font-medium text-indigo-700 transition hover:bg-indigo-300/20 dark:text-indigo-100"
              >
                Admin Console
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : null}
      {metricsQuery.isError || schemaQuery.isError ? (
        <Card className="mb-4 border-rose-300/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium text-rose-100">Dashboard data is unavailable</div>
              <div className="mt-1 text-sm text-slate-400">Check the authenticated API session and backend health.</div>
            </div>
            <Button variant="outline" onClick={() => { void metricsQuery.refetch(); void schemaQuery.refetch(); }}>
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map((item, idx) => (
          <motion.div
            key={item.key}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: idx * 0.05, ease: "easeOut" }}
            className="grid"
          >
            <MetricButtonCard
              metric={item}
              isLoading={isDashboardLoading}
              onOpen={() => setActiveMetricKey(item.key)}
            />
          </motion.div>
        ))}
      </motion.div>
      <SchemaMarquee
        tables={schemaQuery.data?.tables ?? []}
        relationshipCount={relationshipCount}
        successRate={percent(rangeMetrics.successRate)}
        eventCount={filteredTrend.length}
      />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.14, ease: "easeOut" }}
        className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div className="space-y-3">
          <RangeFilterBar
            selectedRange={selectedRange}
            range={range}
            eventCount={filteredTrend.length}
            isRangeFetching={isRangeFetching}
            onRangeChange={setRange}
          />
          <AnalyticsChart trend={filteredTrend} scopeLabel={scopeLabel} />
        </div>
        <Card className="flex h-full flex-col">
          <CardContent className="flex h-full flex-col">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-950 dark:text-white">Recent activity</div>
              <Badge tone="cyan">{percent(rangeMetrics.successRate)} success</Badge>
            </div>
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={activitySearch}
                  onChange={(event) => setActivitySearch(event.target.value)}
                  placeholder="Filter activity..."
                  aria-label="Filter recent activity"
                  className="h-7 w-full rounded-lg border border-slate-200/90 bg-slate-50/90 pl-7 pr-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                />
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
                {(["all", "valid", "review"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setActivityStatus(status)}
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize transition",
                      activityStatus === status
                        ? "bg-white text-slate-950 shadow-sm dark:bg-cyan-400/20 dark:text-cyan-100"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    )}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1">
              {visibleActivity.map((item, index) => (
                <button
                  key={`${item.query}-${item.timestamp}-${index}`}
                  type="button"
                  className="block w-full border-b border-slate-200/80 py-2.5 text-left transition last:border-0 hover:bg-slate-900/[0.04] focus:outline-none focus:ring-2 focus:ring-cyan-300/30 dark:border-white/10 dark:hover:bg-white/[0.03]"
                  onClick={() => {
                    setSelectedEvent(item);
                    setActiveMetricKey("sql_accuracy");
                  }}
                >
                  <div className="line-clamp-1 px-1 text-sm text-slate-900 dark:text-slate-200">{item.query}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1 text-xs text-slate-500">
                    <Icon3D icon={item.valid ? CheckCircle2 : FileCode2} tone={item.valid ? "emerald" : "amber"} size="xs" />
                    <Badge tone={item.valid ? "emerald" : "amber"} className="h-5 text-[10px]">{item.valid ? "Valid" : "Review"}</Badge>
                    {item.visibility === "confidential" ? <Badge tone="indigo" className="h-5 text-[10px]">Admin only</Badge> : null}
                    {item.fallback_used ? <Badge tone="amber" className="h-5 text-[10px]">Alternative plan</Badge> : null}
                    <span>{Math.round(item.confidence)}%</span>
                    <span>{Math.round(item.latency_ms ?? item.execution_time * 1000)}ms</span>
                  </div>
                </button>
              ))}
              {!visibleActivity.length ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-white/10">
                  {filteredTrend.length ? "No activity matches this filter." : "No query activity exists in the selected range."}
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </motion.div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="relative overflow-hidden border-cyan-400/20">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon3D icon={CopilotIcon} tone="cyan" size="xs" />
                <div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white">Quick SQL launcher</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Jump straight into Copilot with any question</div>
                </div>
              </div>
              <Badge tone="cyan" className="gap-1">
                <Sparkles className="h-3 w-3" />
                Instant start
              </Badge>
            </div>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                launchPrompt();
              }}
            >
              <input
                type="text"
                value={quickPrompt}
                onChange={(event) => setQuickPrompt(event.target.value)}
                placeholder="Ask e.g. 'Show employees from this month'..."
                aria-label="Quick SQL prompt"
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-2 focus:ring-cyan-400/20 dark:border-white/10 dark:bg-slate-900/60 dark:text-white dark:focus:bg-slate-900"
              />
              <Button type="submit" className="h-10 shrink-0 whitespace-nowrap px-4" disabled={!quickPrompt.trim()}>
                <Send className="h-3.5 w-3.5" />
                Run in Copilot
              </Button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => launchPrompt(prompt)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-cyan-400/50 hover:bg-cyan-500/10 hover:text-cyan-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:text-cyan-100"
                >
                  <Sparkles className="h-2.5 w-2.5 text-cyan-500" />
                  {prompt}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">Confidence distribution</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{healthBreakdown.total} evaluated runs in {selectedRange.label.toLowerCase()} range</div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                <Badge tone="emerald">{healthBreakdown.direct} direct</Badge>
                {healthBreakdown.fallback > 0 ? <Badge tone="amber">{healthBreakdown.fallback} alt</Badge> : null}
              </div>
            </div>
            <div className="space-y-2.5">
              <BreakdownRow label="High (85%+)" count={healthBreakdown.high} pct={healthBreakdown.highPct} barClass="from-emerald-400 to-teal-500" />
              <BreakdownRow label="Moderate (65–84%)" count={healthBreakdown.mid} pct={healthBreakdown.midPct} barClass="from-cyan-400 to-indigo-500" />
              <BreakdownRow label="Needs review (<65%)" count={healthBreakdown.low} pct={healthBreakdown.lowPct} barClass="from-amber-400 to-rose-500" />
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2.5 text-xs dark:border-white/10">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="text-[10px] text-slate-500">Fastest response</div>
                <div className="font-semibold tabular-nums text-slate-950 dark:text-white">{healthBreakdown.fastestMs}ms</div>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="text-[10px] text-slate-500">Slowest response</div>
                <div className="font-semibold tabular-nums text-slate-950 dark:text-white">{healthBreakdown.slowestMs}ms</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {schemaStats.map((item) => (
          <CompactMetricButton
            key={item.key}
            metric={item}
            isLoading={isDashboardLoading}
            onOpen={() => setActiveMetricKey(item.key)}
          />
        ))}
        <RelationshipSummaryButton
          value={relationshipCount}
          helper={`${schemaQuery.data?.tables.length ?? metrics?.enterprise_schema?.tables_count ?? 0} connected tables`}
          isLoading={isDashboardLoading}
          onOpen={() => setRelationshipsOpen(true)}
        />
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Card>
          <CardContent>
            <div className="mb-4 text-sm font-semibold text-slate-950 dark:text-white">Request quality</div>
            <div className="grid gap-3 sm:grid-cols-2">
              {telemetryStats.map((item) => (
                <TelemetryButton key={item.key} metric={item} onOpen={() => setActiveMetricKey(item.key)} />
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-950 dark:text-white">Schema Growth</div>
              <Badge tone="indigo">{metrics?.enterprise_schema?.domains_count ?? 0} domains</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                className="rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-left transition hover:border-indigo-400/40 hover:bg-indigo-500/10 focus:outline-none focus:ring-2 focus:ring-indigo-300/30 dark:border-white/10 dark:bg-white/[0.04]"
                onClick={() => setActiveMetricKey("schema_tables")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Virtual tables</div>
                    <div className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{metrics?.enterprise_schema?.tables_count ?? 0}</div>
                  </div>
                  <Icon3D icon={Database} tone="indigo" size="sm" />
                </div>
              </button>
              <button
                type="button"
                className="rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-left transition hover:border-cyan-400/40 hover:bg-cyan-500/10 focus:outline-none focus:ring-2 focus:ring-cyan-300/30 dark:border-white/10 dark:bg-white/[0.04]"
                onClick={() => setRelationshipsOpen(true)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Relationships</div>
                    <div className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{relationshipCount}</div>
                  </div>
                  <Icon3D icon={GitBranch} tone="cyan" size="sm" />
                </div>
              </button>
              <button
                type="button"
                className="rounded-md border border-slate-200/80 bg-slate-50/80 p-3 text-left transition hover:border-amber-400/40 hover:bg-amber-500/10 focus:outline-none focus:ring-2 focus:ring-amber-300/30 dark:border-white/10 dark:bg-white/[0.04]"
                onClick={() => setActiveMetricKey("schema_requests")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Pending requests</div>
                    <div className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{metrics?.schema_growth?.pending_requests ?? 0}</div>
                  </div>
                  <Icon3D icon={Inbox} tone="amber" size="sm" />
                </div>
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
      <MetricDetailModal
        metric={activeMetric}
        selectedEvent={selectedEvent}
        rangeLabel={selectedRange.label}
        trend={filteredTrend}
        open={Boolean(activeMetric)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveMetricKey(null);
            setSelectedEvent(null);
          }
        }}
      />
      <RelationshipGraphModal
        open={relationshipsOpen}
        onOpenChange={setRelationshipsOpen}
        data={schemaQuery.data}
        isLoading={schemaQuery.isLoading}
      />
    </AppShell>
  );
}

function RangeFilterBar({
  selectedRange,
  range,
  eventCount,
  isRangeFetching,
  onRangeChange
}: {
  selectedRange: RangeOption;
  range: RangeKey;
  eventCount: number;
  isRangeFetching: boolean;
  onRangeChange: (range: RangeKey) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/60">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex h-9 items-center gap-2 rounded-md border border-cyan-400/25 bg-cyan-500/10 px-3 text-xs font-medium text-cyan-800 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-100">
          <CalendarDays className="h-3.5 w-3.5" />
          {selectedRange.helper}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ranges.map((item) => (
            <Button
              key={item.key}
              variant={range === item.key ? "primary" : "outline"}
              className="h-8 px-3 text-xs"
              onClick={() => onRangeChange(item.key)}
              aria-pressed={range === item.key}
              title={item.helper}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>
      <Badge tone={isRangeFetching ? "amber" : "cyan"}>
        {isRangeFetching ? "Updating" : `${eventCount} ${eventCount === 1 ? "event" : "events"}`}
      </Badge>
    </div>
  );
}

function MetricButtonCard({ metric, isLoading, onOpen }: { metric: DashboardMetric; isLoading: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={cn(
        "group relative overflow-hidden rounded-lg border border-slate-200/80 bg-white/80 text-left shadow-glow backdrop-blur-xl transition dark:border-white/10 dark:bg-white/[0.06]",
        "hover:-translate-y-0.5 hover:border-cyan-300/25 hover:bg-slate-50/90 focus:outline-none focus:ring-2 focus:ring-cyan-300/30 dark:hover:bg-white/[0.08]"
      )}
      onClick={onOpen}
      aria-label={`Open ${metric.label} details`}
    >
      <div className={cn(
        "absolute inset-x-0 top-0 h-px",
        metric.tone === "emerald" && "bg-emerald-300/70",
        metric.tone === "amber" && "bg-amber-300/70",
        metric.tone === "cyan" && "bg-gradient-to-r from-cyan-300/70 via-indigo-300/60 to-emerald-300/50",
        metric.tone === "indigo" && "bg-indigo-300/70",
        metric.tone === "slate" && "bg-slate-300/40"
      )} />
      <div className="flex min-h-28 items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{metric.label}</div>
          {isLoading ? (
            <Skeleton className="mt-2 h-7 w-20" />
          ) : (
            <div className="mt-1 truncate text-2xl font-semibold text-slate-950 dark:text-white">{metric.value}</div>
          )}
          <div className="mt-1 line-clamp-2 text-xs text-slate-500">{metric.helper}</div>
        </div>
        <Icon3D icon={metric.icon} tone={metric.tone} size="md" className="transition group-hover:scale-105" />
      </div>
      <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-1.5 text-xs text-slate-500 dark:border-white/10">
        <span>Details</span>
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-500 dark:group-hover:text-cyan-300" />
      </div>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 transition-transform duration-300 group-hover:scale-x-100" />
    </button>
  );
}

function BreakdownRow({
  label,
  count,
  pct,
  barClass
}: {
  label: string;
  count: number;
  pct: number;
  barClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <span className="tabular-nums text-slate-500 dark:text-slate-400">
          <strong className="text-slate-950 dark:text-white">{count}</strong> ({pct}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
        <div
          className={cn("h-full rounded-full bg-gradient-to-r transition-[width] duration-500", barClass)}
          style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
        />
      </div>
    </div>
  );
}

function SchemaMarquee({
  tables,
  relationshipCount,
  successRate,
  eventCount
}: {
  tables: string[];
  relationshipCount: number;
  successRate: string;
  eventCount: number;
}) {
  const items = [
    ...tables.slice(0, 14).map((table) => ({
      key: `tbl-${table}`,
      label: table.replace(/_/g, " "),
      meta: "Query table",
      href: `/copilot?q=${encodeURIComponent(`List ${table.replace(/_/g, " ")}`)}` as Route,
      tone: "cyan" as const
    })),
    {
      key: "stat-joins",
      label: `${relationshipCount} schema joins`,
      meta: "Graph map",
      href: "/schema-graph" as Route,
      tone: "indigo" as const
    },
    {
      key: "stat-success",
      label: `${successRate} validated`,
      meta: `${eventCount} events`,
      href: "/copilot" as Route,
      tone: "emerald" as const
    }
  ];

  if (!items.length) return null;
  const doubled = [...items, ...items];

  return (
    <div className="marquee-viewport relative mt-3 overflow-hidden rounded-xl border border-slate-200/80 bg-white/75 py-2 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/55">
      <div className="flex items-center gap-2 px-3">
        <span className="relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-800 dark:text-cyan-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
          Live catalog
        </span>
        <div className="marquee-fade-mask min-w-0 flex-1 overflow-hidden">
          <div className="marquee-track gap-2">
            {doubled.map((item, idx) => (
              <Link
                key={`${item.key}-${idx}`}
                href={item.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium capitalize transition-all hover:scale-[1.03]",
                  item.tone === "emerald"
                    ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-800 hover:border-emerald-400/60 dark:text-emerald-200"
                    : item.tone === "indigo"
                      ? "border-indigo-400/25 bg-indigo-500/10 text-indigo-800 hover:border-indigo-400/60 dark:text-indigo-200"
                      : "border-slate-200/90 bg-slate-50/90 text-slate-700 hover:border-cyan-400/50 hover:text-cyan-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:text-cyan-100"
                )}
              >
                <Database className="h-3 w-3 shrink-0 opacity-70" />
                <span>{item.label}</span>
                <span className="text-[10px] font-normal lowercase opacity-60">{item.meta}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function CompactMetricButton({ metric, isLoading, onOpen }: { metric: DashboardMetric; isLoading: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="group rounded-lg border border-slate-200/80 bg-white/80 text-left shadow-glow backdrop-blur-xl transition hover:border-indigo-300/25 hover:bg-slate-50/90 focus:outline-none focus:ring-2 focus:ring-indigo-300/30 dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.08]"
      onClick={onOpen}
    >
      <div className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{metric.label}</div>
          {isLoading ? <Skeleton className="mt-2 h-6 w-16" /> : <div className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">{metric.value}</div>}
          <div className="mt-1 line-clamp-1 text-xs text-slate-500">{metric.helper}</div>
        </div>
        <Icon3D icon={metric.icon} tone={metric.tone} size="sm" className="transition group-hover:scale-105" />
      </div>
    </button>
  );
}

function RelationshipSummaryButton({
  value,
  helper,
  isLoading,
  onOpen
}: {
  value: number;
  helper: string;
  isLoading: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="group relative overflow-hidden rounded-lg border border-slate-200/80 bg-white/80 text-left shadow-glow backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cyan-300/30 hover:bg-slate-50/90 focus:outline-none focus:ring-2 focus:ring-cyan-300/30 dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.08]"
      onClick={onOpen}
      aria-label="Open relationship graph"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cyan-300/80 via-indigo-300/70 to-emerald-300/70" />
      <div className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">Relationships</div>
          {isLoading ? <Skeleton className="mt-2 h-6 w-16" /> : <div className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">{value}</div>}
          <div className="mt-1 line-clamp-1 text-xs text-slate-500">{helper}</div>
        </div>
        <Icon3D icon={GitBranch} tone="cyan" size="sm" className="transition group-hover:scale-105" />
      </div>
    </button>
  );
}

function TelemetryButton({ metric, onOpen }: { metric: DashboardMetric; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="rounded-md border border-slate-200/80 bg-white/70 p-3 text-left transition hover:border-cyan-300/25 hover:bg-cyan-50 focus:outline-none focus:ring-2 focus:ring-cyan-300/30 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-cyan-300/10"
      onClick={onOpen}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{metric.label}</div>
          <div className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">{metric.value}</div>
        </div>
        <Icon3D icon={metric.icon} tone={metric.tone} size="xs" />
      </div>
    </button>
  );
}

function MetricDetailModal({
  metric,
  selectedEvent,
  open,
  onOpenChange,
  rangeLabel,
  trend
}: {
  metric: DashboardMetric | null;
  selectedEvent?: FeedbackTrendPoint | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rangeLabel: string;
  trend: FeedbackTrendPoint[];
}) {
  const recent = trend.slice(-5).reverse();
  const MetricIcon = metric?.icon ?? LayoutDashboard;
  const tone = metric?.tone ?? "cyan";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm dark:bg-slate-950/80" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[88vh] w-[min(92vw,720px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 text-slate-950 shadow-glow focus:outline-none dark:border-white/10 dark:bg-slate-950/95 dark:text-white">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 p-5 dark:border-white/10">
            <div className="flex min-w-0 items-start gap-3">
              <Icon3D icon={MetricIcon} tone={tone} size="lg" />
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold text-slate-950 dark:text-white">{selectedEvent ? "Query Signal Details" : (metric?.label ?? "Metric Details")}</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {selectedEvent ? selectedEvent.query : (metric?.detail ?? "Metric context for the selected dashboard range.")}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="rounded-md p-2 text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Close metric details">
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="max-h-[calc(88vh-86px)] overflow-auto p-5 scrollbar-thin">
            {selectedEvent ? (
              <div className="mb-4 rounded-lg border border-cyan-300/30 bg-cyan-500/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-200">Selected query event</span>
                  <Badge tone={selectedEvent.valid ? "emerald" : "amber"}>{selectedEvent.valid ? "Validated" : "Needs review"}</Badge>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded bg-white/70 p-2 dark:bg-slate-950/60"><span className="text-slate-500">Confidence</span><div className="font-semibold">{Math.round(selectedEvent.confidence)}%</div></div>
                  <div className="rounded bg-white/70 p-2 dark:bg-slate-950/60"><span className="text-slate-500">Planner</span><div className="font-semibold">{Math.round(selectedEvent.planner_score)}%</div></div>
                  <div className="rounded bg-white/70 p-2 dark:bg-slate-950/60"><span className="text-slate-500">Validator</span><div className="font-semibold">{Math.round(selectedEvent.validator_score)}%</div></div>
                  <div className="rounded bg-white/70 p-2 dark:bg-slate-950/60"><span className="text-slate-500">Latency</span><div className="font-semibold">{Math.round(selectedEvent.latency_ms ?? selectedEvent.execution_time * 1000)}ms</div></div>
                </div>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="text-xs text-slate-500">Current value</div>
                <div className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">{metric?.value ?? "N/A"}</div>
              </div>
              <div className="rounded-md border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="text-xs text-slate-500">Range</div>
                <div className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">{rangeLabel}</div>
              </div>
              <div className="rounded-md border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="text-xs text-slate-500">Events</div>
                <div className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">{trend.length}</div>
              </div>
            </div>
            <div className="mt-4 rounded-md border border-white/10 bg-white/[0.03] p-4">
              <div className="text-sm font-semibold text-white">{metric?.helper ?? "No helper text"}</div>
              <div className="mt-2 text-sm leading-6 text-slate-400">
                The value is calculated from the same data powering the dashboard chart, so changing Day, Month, Quarter, or All updates this view without losing the previous selection.
              </div>
              {metric?.actionHref ? (
                <Link
                  href={metric.actionHref}
                  className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200/80 bg-white/80 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-950 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {metric.actionLabel ?? "Open"}
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              ) : null}
            </div>
            <div className="mt-4">
              <div className="mb-2 text-sm font-semibold text-white">Recent signals</div>
              {recent.length ? (
                <div className="divide-y divide-white/10 rounded-md border border-white/10">
                  {recent.map((item, index) => (
                    <div key={`${item.timestamp}-${index}`} className="p-3">
                      <div className="line-clamp-1 text-sm text-slate-200">{item.query}</div>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                        <Badge tone={item.valid ? "emerald" : "amber"} className="h-6">{item.valid ? "Valid" : "Review"}</Badge>
                        <span>{Math.round(item.confidence)}% confidence</span>
                        <span>{Math.round(item.planner_score)}% planner</span>
                        <span>{Math.round(item.validator_score)}% validator</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">
                  No query signals exist in this range yet.
                </div>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RelationshipGraphModal({
  open,
  onOpenChange,
  data,
  isLoading
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data?: RelationshipResponse;
  isLoading: boolean;
}) {
  const relationships = useMemo(() => flattenRelationships(data?.relationships), [data?.relationships]);
  const [selectedJoinKey, setSelectedJoinKey] = useState<string | null>(null);
  const graph = useMemo(() => {
    const degree = new Map<string, number>();
    relationships.forEach((relationship) => {
      degree.set(relationship.from_table, (degree.get(relationship.from_table) ?? 0) + 1);
      degree.set(relationship.to_table, (degree.get(relationship.to_table) ?? 0) + 1);
    });
    const tableCandidates = (data?.tables?.length ? data.tables : [...degree.keys()])
      .filter(Boolean)
      .sort((left, right) => (degree.get(right) ?? 0) - (degree.get(left) ?? 0) || left.localeCompare(right));
    const selectedTables = tableCandidates.slice(0, 18);
    const selected = new Set(selectedTables);
    const visibleRelationships = relationships
      .filter((relationship) => selected.has(relationship.from_table) && selected.has(relationship.to_table))
      .slice(0, 54);
    const columns = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(Math.max(selectedTables.length, 1)))));
    const nodes: Node[] = selectedTables.map((table, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      return {
        id: table,
        position: { x: column * 230, y: row * 145 },
        data: {
          label: (
            <div className="min-w-32 text-left">
              <div className="mb-1.5 h-1 rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
              <div className="truncate text-sm font-semibold text-[#f8fafc]">{table}</div>
              <div className="mt-0.5 text-xs text-[#cbd5e1]">{degree.get(table) ?? 0} links</div>
            </div>
          )
        },
        style: {
          border: "1px solid rgba(103,232,249,.32)",
          borderRadius: 12,
          background: "linear-gradient(145deg, rgba(15,23,42,.98), rgba(30,41,59,.94))",
          boxShadow: "0 16px 40px rgba(8,145,178,.18)",
          color: "white",
          padding: 12
        }
      };
    });
    const edges: Edge[] = visibleRelationships.map((relationship, index) => {
      const key = relationshipKey(relationship);
      const isHighlighted = selectedJoinKey ? key === selectedJoinKey : index < 18;
      return {
        id: `${key}-${index}`,
        source: relationship.from_table,
        target: relationship.to_table,
        type: "smoothstep",
        animated: isHighlighted,
        label: `${relationship.from_column} -> ${relationship.to_column}`,
        markerEnd: { type: MarkerType.ArrowClosed, color: isHighlighted ? "#22d3ee" : "#64748b" },
        style: {
          stroke: isHighlighted ? "#22d3ee" : "#64748b",
          strokeWidth: selectedJoinKey === key ? 3 : isHighlighted ? 2.2 : 1.5,
          opacity: selectedJoinKey && selectedJoinKey !== key ? 0.25 : 1
        }
      };
    });
    return { nodes, edges, selectedTables, visibleRelationships };
  }, [data?.tables, relationships, selectedJoinKey]);

  const [nodes, setNodes, onNodesChange] = useNodesState(graph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(graph.edges);

  useEffect(() => {
    setNodes(graph.nodes);
  }, [graph.nodes, setNodes]);

  useEffect(() => {
    setEdges(graph.edges);
  }, [graph.edges, setEdges]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm dark:bg-slate-950/80" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[min(94vw,1100px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 text-slate-950 shadow-glow focus:outline-none dark:border-white/10 dark:bg-slate-950/95 dark:text-white">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 p-5 dark:border-white/10">
            <div className="flex min-w-0 items-start gap-3">
              <Icon3D icon={GitBranch} tone="cyan" size="lg" />
              <div className="min-w-0">
                <Dialog.Title className="text-base font-semibold text-slate-950 dark:text-white">Relationship Graph</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {relationships.length} relationships across {data?.tables.length ?? graph.selectedTables.length} tables.
                </Dialog.Description>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/schema-graph"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200/80 bg-white/80 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-950 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
              >
                Full Graph
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Dialog.Close asChild>
                <button type="button" className="rounded-md p-2 text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Close relationship graph">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
          </div>
          <div className="grid max-h-[calc(92vh-86px)] gap-0 overflow-auto scrollbar-thin lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="h-[520px] min-h-[420px] border-b border-slate-200/80 bg-[#020617] dark:border-white/10 lg:border-b-0 lg:border-r">
              {isLoading ? (
                <div className="grid h-full place-items-center">
                  <Skeleton className="h-48 w-72" />
                </div>
              ) : nodes.length ? (
                <ReactFlowProvider>
                  <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    fitView
                    minZoom={0.25}
                    maxZoom={1.6}
                    nodesDraggable
                    className="bg-slate-950/30"
                  >
                    <Background color="rgba(148,163,184,.16)" gap={22} />
                    <MiniMap nodeColor="#22d3ee" maskColor="rgba(2,6,23,.76)" pannable zoomable />
                    <Controls className="overflow-hidden rounded-md border border-white/10 bg-slate-950/90 text-white" />
                  </ReactFlow>
                </ReactFlowProvider>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  No schema relationships are available.
                </div>
              )}
            </div>
            <aside className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-md border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="text-xs text-slate-500">Preview tables</div>
                  <div className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{graph.selectedTables.length}</div>
                </div>
                <div className="rounded-md border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="text-xs text-slate-500">Preview links</div>
                  <div className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{graph.visibleRelationships.length}</div>
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-950 dark:text-white">Join tree</span>
                  {selectedJoinKey ? (
                    <button type="button" onClick={() => setSelectedJoinKey(null)} className="text-xs text-cyan-600 hover:underline dark:text-cyan-300">
                      Show all
                    </button>
                  ) : null}
                </div>
                <div className="max-h-80 space-y-2 overflow-auto pr-1 scrollbar-thin">
                  {graph.visibleRelationships.slice(0, 18).map((relationship, index) => {
                    const key = relationshipKey(relationship);
                    const active = selectedJoinKey === key;
                    return (
                      <button
                        type="button"
                        key={`${key}-${index}`}
                        onClick={() => setSelectedJoinKey((curr) => (curr === key ? null : key))}
                        className={cn(
                          "block w-full rounded-md border p-3 text-left transition",
                          active
                            ? "border-cyan-400 bg-cyan-500/15"
                            : "border-slate-200/80 bg-slate-50 hover:border-cyan-300/40 dark:border-white/10 dark:bg-white/[0.04]"
                        )}
                      >
                        <div className="truncate text-sm text-slate-900 dark:text-slate-100">{relationship.from_table} to {relationship.to_table}</div>
                        <div className="mt-1 truncate text-xs text-cyan-700 dark:text-cyan-100">{relationship.from_column}{" -> "}{relationship.to_column}</div>
                      </button>
                    );
                  })}
                  {!graph.visibleRelationships.length ? (
                    <div className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-white/10">
                      No relationship edges in the current preview.
                    </div>
                  ) : null}
                </div>
              </div>
            </aside>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
