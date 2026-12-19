"use client";

import {
  CheckCircle2,
  CircleAlert,
  Clock3,
  Cpu,
  Database,
  Gauge,
  Globe2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Workflow
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { WorkflowSequence, type WorkflowStage } from "@/components/copilot/workflow-sequence";
import type { CopilotResponse } from "@/features/api/types";
import { cn } from "@/lib/utils";

function score(value: unknown, fallback: number) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.min(100, Math.round(numeric))) : fallback;
}

function businessName(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function traceEvent(insights: CopilotResponse["insights"] | undefined, names: string[]) {
  const trace = insights?.execution_trace;
  const events = trace && Array.isArray(trace.events) ? (trace.events as Array<Record<string, unknown>>) : [];
  return events.find((event) => names.includes(String(event.stage || "")));
}

function eventDetail(event: Record<string, unknown> | undefined, fallback: string) {
  if (!event) return fallback;
  const explicit = event.summary || event.reason || event.validation;
  if (typeof explicit === "string" && explicit.trim()) return explicit;
  const operation = event.operation;
  if (typeof operation === "string" && operation) return `Detected ${businessName(operation)} request.`;
  const tables = event.tables;
  if (Array.isArray(tables) && tables.length) return `Matched ${tables.slice(0, 3).map(String).map(businessName).join(", ")}.`;
  return fallback;
}

export function ExplainabilityPanel({ response }: { response?: CopilotResponse }) {
  const insights = response?.insights;
  const isMetadata = insights?.query_type === "Metadata" || Boolean(insights?.confidence_not_applicable);
  const genericDraft = Boolean(insights?.generic_sql);
  const isSql = Boolean(response && /^(select|with|declare)\b/i.test(response.sql.trim()) && !isMetadata);
  const confidence = score(insights?.confidence, 0);
  const plannerScore = score(insights?.planner_confidence ?? insights?.confidence_breakdown?.planner, confidence);
  const validationScore = score(insights?.validator_confidence ?? insights?.confidence_breakdown?.validator, insights?.valid ? 100 : 0);
  const coverageScore = score(insights?.coverage_confidence ?? insights?.confidence_breakdown?.coverage, confidence);
  const tables = insights?.selected_tables?.length ? insights.selected_tables : insights?.tables ?? [];
  const retries = Number(insights?.repair_attempts ?? insights?.attempts ?? 0);

  // LLM usage diagnostics
  const llmTrace = (insights?.llm_trace ?? {}) as Record<string, unknown>;
  const llmActive = Boolean(llmTrace.active);
  const fallbackUsed = Boolean(insights?.fallback_used ?? llmTrace.fallback_used);
  const llmActuallyUsed = llmActive && !fallbackUsed;
  const llmProvider = String(insights?.llm_provider || llmTrace.provider || "local");
  const llmModel = String(insights?.llm_model || llmTrace.model || "deterministic");
  const fallbackReason = insights?.fallback_reason || (typeof llmTrace.fallback_reason === "string" ? llmTrace.fallback_reason : "");

  // Spider web dataset reference examples
  const spiderExamples = Array.isArray(insights?.spider_examples) ? insights.spider_examples : [];
  const spiderUsed = spiderExamples.length > 0 || Boolean(insights?.generic_mode?.toLowerCase().includes("spider"));

  const intentEvent = traceEvent(insights, ["intent_detection", "business_logic_lookup", "enterprise_schema_gate"]);
  const entityEvent = traceEvent(insights, ["entity_extraction", "semantic_resolution"]);
  const linkingEvent = traceEvent(insights, ["schema_linking", "schema_retrieval_calls", "spider_retrieval"]);
  const planningEvent = traceEvent(insights, ["planning", "plan_validation"]);
  const generationEvent = traceEvent(insights, ["sql_generation", "generic_generation", "business_logic_lookup"]);
  const validationEvent = traceEvent(insights, ["sql_validation", "read_only_guard", "validation"]);

  const workflow: WorkflowStage[] = [
    { stage: "01", title: "Understand the request", detail: eventDetail(intentEvent, isMetadata ? "Recognised a schema catalog request." : `Classified this as ${businessName(insights?.query_type ?? "business")}.`), icon: <Sparkles className="h-3.5 w-3.5" /> },
    { stage: "02", title: "Resolve business terms", detail: eventDetail(entityEvent, tables.length ? `Resolved business terms for ${tables.slice(0, 2).map(businessName).join(" and ")}.` : "Resolved the request terms before planning."), icon: <Workflow className="h-3.5 w-3.5" /> },
    { stage: "03", title: "Match relevant data", detail: eventDetail(linkingEvent, tables.length ? `Matched ${tables.slice(0, 3).map(businessName).join(", ")}.` : isMetadata ? "Listed the registered schema catalog." : "No registered schema match was required for this response."), icon: <Database className="h-3.5 w-3.5" /> },
    { stage: "04", title: "Plan the query", detail: eventDetail(planningEvent, isSql ? "Prepared a read-only plan with the matched business data." : "Prepared a non-executable information response."), icon: <Gauge className="h-3.5 w-3.5" /> },
    { stage: "05", title: "Prepare the SQL", detail: eventDetail(generationEvent, isSql ? (insights?.cache_hit ? "Reused a matching reviewed SQL result." : "Generated a read-only SQL statement.") : "Returned the requested schema information without SQL."), icon: <Sparkles className="h-3.5 w-3.5" /> },
    { stage: "06", title: "Review and refine", detail: !isSql ? "No SQL validation was needed for this information response." : genericDraft ? "Checked that the draft is read-only; target-schema validation is still required." : retries ? `${retries} repair ${retries === 1 ? "pass was" : "passes were"} completed before review.` : eventDetail(validationEvent, insights?.valid ? "Validated the first SQL draft; no repair pass was required." : "Validation found items that require review."), icon: <RefreshCw className="h-3.5 w-3.5" /> },
    { stage: "07", title: "Prepare the response", detail: insights?.cache_hit ? "Delivered the matching saved response." : genericDraft ? "Delivered a draft that requires target-schema review." : "Prepared the response for review.", icon: <CheckCircle2 className="h-3.5 w-3.5" /> }
  ];

  const bandLabel = confidence >= 85 ? "High confidence" : confidence >= 65 ? "Moderate" : "Needs review";

  return (
    <Card className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
      <CardHeader className="shrink-0 border-b border-slate-200/80 pb-3.5 dark:border-white/10">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-[0_8px_20px_rgba(34,211,238,0.28)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base">Query review</CardTitle>
              <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {isMetadata ? "Overview of the schema details returned." : "Checks, engine usage, and reference trace."}
              </p>
            </div>
          </div>
          <Badge tone={genericDraft ? "amber" : insights?.valid ? "emerald" : "amber"}>
            {isMetadata ? "Reference" : genericDraft ? "Schema review" : insights?.valid ? "Reviewed" : "Needs review"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-auto p-4 touch-pan-y scrollbar-thin">
        {isMetadata ? (
          <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-500/15 to-indigo-500/10 p-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">Response type</div>
            <div className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">Schema catalog</div>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Lists registered data sources. No confidence score applies.</p>
          </section>
        ) : (
          <section className="relative overflow-hidden rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-cyan-500/15 via-sky-500/10 to-indigo-500/15 p-4 shadow-sm">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">Quality score</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-4xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">
                    {confidence}<span className="text-xl text-cyan-600 dark:text-cyan-300">%</span>
                  </span>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{bandLabel}</span>
                </div>
              </div>
              <Gauge className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            </div>
            <Progress className="mt-3 h-2" value={confidence} />
          </section>
        )}

        <section>
          <SectionLabel>Review scorecard</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            <ScoreCard icon={<Sparkles className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />} label="Planning" value={plannerScore} tone="cyan" />
            <ScoreCard icon={<ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />} label="Validation" value={validationScore} tone="emerald" />
            <ScoreCard icon={<Database className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300" />} label="Data fit" value={coverageScore} tone="indigo" />
          </div>
        </section>

        <section>
          <SectionLabel>Execution source &amp; evidence</SectionLabel>
          <div className="space-y-2.5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Cpu className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                  LLM used?
                </span>
                <Badge tone={llmActuallyUsed ? "emerald" : fallbackUsed ? "amber" : "slate"} className="h-6">
                  {llmActuallyUsed ? "Yes — Assisted" : fallbackUsed ? "Fallback used" : "No — Local planner"}
                </Badge>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Provider</span>
                  <div className="truncate font-medium text-slate-900 dark:text-slate-200">{llmProvider}</div>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Engine</span>
                  <div className="truncate font-medium text-slate-900 dark:text-slate-200" title={llmModel}>{llmModel}</div>
                </div>
              </div>
              {fallbackReason ? (
                <div className="mt-2 rounded-lg border border-amber-300/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-4 text-amber-800 dark:text-amber-100">
                  {fallbackReason}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Globe2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300" />
                  Spider web examples
                </span>
                <Badge tone={spiderUsed ? "cyan" : "slate"} className="h-6">
                  {spiderUsed ? `Used (${spiderExamples.length})` : "Not used"}
                </Badge>
              </div>
              {spiderExamples.length > 0 ? (
                <div className="mt-2 space-y-2">
                  {spiderExamples.slice(0, 3).map((example, idx) => {
                    const exQuery = String(example.question ?? example.query ?? `Example ${idx + 1}`);
                    const exSql = String(example.sql ?? example.query_sql ?? "");
                    const exScore = Number(example.score);
                    return (
                      <div key={idx} className="rounded-lg border border-cyan-400/20 bg-white/80 p-2 text-[11px] dark:bg-slate-950/70">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{exQuery}</span>
                          {Number.isFinite(exScore) && exScore > 0 ? (
                            <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800 dark:text-cyan-200">
                              {Math.round(exScore <= 1 ? exScore * 100 : exScore)}%
                            </span>
                          ) : null}
                        </div>
                        {exSql ? (
                          <pre className="mt-1.5 overflow-x-auto rounded bg-slate-900 p-1.5 font-mono text-[10px] text-cyan-100 scrollbar-thin">
                            {exSql}
                          </pre>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                  Not needed — this SQL was built directly from your registered schema without external Spider dataset examples.
                </p>
              )}
            </div>
          </div>
        </section>

        <section>
          <SectionLabel>7-step review flow</SectionLabel>
          <WorkflowSequence stages={workflow} />
        </section>

        <section>
          <SectionLabel>Request details</SectionLabel>
          <div className="grid grid-cols-2 gap-2">
            <Detail label="Request" value={insights?.query_type ?? "Query"} />
            <Detail label="Safety" value={isSql ? (genericDraft ? "Schema review" : insights?.valid ? "Reviewed" : "Review required") : "Not applicable"} />
            <Detail label="Refinements" value={retries ? String(retries) : isSql ? "First pass" : "Not applicable"} icon={<RefreshCw className="h-3.5 w-3.5 text-cyan-500" />} />
            <Detail label="Response" value={insights?.cache_hit ? "Saved answer" : "New answer"} icon={insights?.cache_hit ? <Clock3 className="h-3.5 w-3.5 text-indigo-500" /> : undefined} />
          </div>
        </section>

        <section>
          <SectionLabel>Data used</SectionLabel>
          {tables.length ? (
            <div className="flex flex-wrap gap-1.5">
              {tables.slice(0, 8).map((table) => (
                <Badge key={table} tone="cyan">{businessName(table)}</Badge>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-white/15">
              No registered data source was needed for this response.
            </div>
          )}
        </section>

        {insights?.validation ? (
          <div
            className={cn(
              "flex gap-2 rounded-xl border p-3 text-xs leading-5",
              insights.valid && !genericDraft
                ? "border-emerald-300/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-100"
                : "border-amber-300/30 bg-amber-500/10 text-amber-800 dark:text-amber-100"
            )}
          >
            {insights.valid && !genericDraft ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
            ) : (
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            )}
            <span>{insights.validation}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{children}</div>;
}

function ScoreCard({
  icon,
  label,
  value,
  tone
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "cyan" | "emerald" | "indigo";
}) {
  const barColor =
    tone === "emerald"
      ? "bg-gradient-to-r from-emerald-400 to-teal-500"
      : tone === "indigo"
        ? "bg-gradient-to-r from-indigo-400 to-violet-500"
        : "bg-gradient-to-r from-cyan-400 to-sky-500";
  return (
    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-1">
        <span className="shrink-0">{icon}</span>
        <span className="text-xs font-bold tabular-nums text-slate-950 dark:text-white">{value}%</span>
      </div>
      <div className="mt-1 text-[11px] font-medium leading-tight text-slate-600 dark:text-slate-300">{label}</div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10">
        <div className={cn("h-full rounded-full transition-[width] duration-500", barColor)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

function Detail({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-900/60">
      <div className="text-[10px] font-medium uppercase tracking-[0.1em] text-slate-500">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 truncate text-xs font-semibold text-slate-950 dark:text-white">
        {icon}
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}
