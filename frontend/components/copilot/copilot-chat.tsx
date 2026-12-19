"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  Braces,
  Check,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  GitBranch,
  Mic,
  PlayCircle,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  UserRound,
  Wrench,
  X,
  Zap
} from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateSql, getSchemaCatalog } from "@/features/api/client";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { useToastStore } from "@/features/store/use-toast-store";
import { useSpeechRecognition } from "@/features/voice/use-speech-recognition";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ExplainabilityPanel } from "./explainability-panel";
import { Badge } from "@/components/ui/badge";
import type { CopilotResponse, SchemaCatalogColumn, SchemaCatalogTable } from "@/features/api/types";
import { SQL_LANGUAGES, type SqlLanguage } from "@/lib/sql-language";
import { cn } from "@/lib/utils";
import { CopilotIcon } from "@/components/ui/copilot-icon";

const fallbackPrompts = [
  "Show available associates by business unit",
  "Active associate assignments by project",
  "Customers with unpaid invoices",
  "Headcount by department",
  "Open work assigned to employees",
  "Delivery hours by project this month"
];

const starterCategories = [
  {
    title: "Quick listings",
    icon: Database,
    tone: "from-cyan-500/15 to-sky-500/10 border-cyan-400/25",
    prompts: ["List Clients", "Show all employees", "List associate assignments"]
  },
  {
    title: "Totals & trends",
    icon: TrendingUp,
    tone: "from-emerald-500/15 to-teal-500/10 border-emerald-400/25",
    prompts: ["Headcount by department", "Invoice amount by month", "Show project budget by client tier"]
  },
  {
    title: "Joins & operations",
    icon: GitBranch,
    tone: "from-indigo-500/15 to-violet-500/10 border-indigo-400/25",
    prompts: ["Active associate assignments by project", "Customers with unpaid invoices", "Open work assigned to employees"]
  }
];

function isSqlAnswer(response: CopilotResponse) {
  return /^(select|with|declare)\b/i.test(response.sql.trim()) && response.insights.query_type !== "Metadata";
}

function humanize(value: string) {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function findColumn(table: SchemaCatalogTable, matcher: (column: SchemaCatalogColumn) => boolean) {
  return table.columns.find(matcher);
}

function isIdentifierColumn(column: SchemaCatalogColumn) {
  const name = column.name.toLowerCase();
  return Boolean(column.is_pk || column.is_fk)
    || name === "id"
    || name.endsWith("_id")
    || name.endsWith("_code")
    || name.endsWith("_number")
    || name.endsWith("_num")
    || name.endsWith("_key")
    || /(phone|zip|postal|year)$/.test(name);
}

function isNumericColumn(column: SchemaCatalogColumn) {
  if (isIdentifierColumn(column)) return false;
  const type = column.data_type.toLowerCase();
  const name = column.name.toLowerCase();
  return /(decimal|numeric|float|double|money|currency|int)/.test(type)
    || /(amount|revenue|budget|cost|price|salary|hours|score|percent|rate|qty|quantity|total)/.test(name);
}

function isDateColumn(column: SchemaCatalogColumn) {
  const type = column.data_type.toLowerCase();
  const name = column.name.toLowerCase();
  return /(date|time|timestamp)/.test(type) || /(date|time|created|updated|due|closed|paid|start|end)/.test(name);
}

function promptsForTable(table: SchemaCatalogTable) {
  const subject = humanize(table.name);
  const status = findColumn(
    table,
    (column) => !isIdentifierColumn(column) && /(^status$|_status$|state|priority|severity|environment|tier|department|industry|role)/i.test(column.name)
  );
  const date = findColumn(table, isDateColumn);
  const measure = findColumn(table, isNumericColumn);
  const display = findColumn(table, (column) => !isIdentifierColumn(column) && /(name|title|label|email|description)/i.test(column.name));
  const prompts = new Set<string>();

  prompts.add(`List ${subject}`);
  if (display) prompts.add(`Show ${subject} with ${humanize(display.name)}`);
  if (status) prompts.add(`Count ${subject} by ${humanize(status.name)}`);
  if (date) prompts.add(`Show ${subject} from this month`);
  if (measure && status) prompts.add(`Total ${humanize(measure.name)} by ${humanize(status.name)} for ${subject}`);
  if (measure && date) prompts.add(`Trend ${humanize(measure.name)} by month for ${subject}`);

  return [...prompts];
}

function uniquePrompts(items: string[], limit = 14) {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))].slice(0, limit);
}

export function CopilotChat() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pendingQuery, setPendingQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState("");
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [language, setLanguage] = useState<SqlLanguage>("sql");
  const [mobileReview, setMobileReview] = useState<CopilotResponse | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const history = useCopilotStore((state) => state.history);
  const pinnedQueries = useCopilotStore((state) => state.pinnedQueries ?? []);
  const togglePinQuery = useCopilotStore((state) => state.togglePinQuery);
  const activeResponse = useCopilotStore((state) => state.activeResponse);
  const addResponse = useCopilotStore((state) => state.addResponse);
  const setActiveResponse = useCopilotStore((state) => state.setActiveResponse);
  const deleteResponse = useCopilotStore((state) => state.deleteResponse);
  const clearHistory = useCopilotStore((state) => state.clearHistory);
  const pushToast = useToastStore((state) => state.pushToast);
  const submitRef = useRef<(value: string) => void>(() => undefined);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const preset = new URLSearchParams(window.location.search).get("q");
    if (preset) {
      setQuery(preset);
    }
  }, []);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "/") {
        event.preventDefault();
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const schemaQuery = useQuery({
    queryKey: ["schema-catalog", "copilot-prompts"],
    queryFn: getSchemaCatalog,
    staleTime: 60_000
  });

  const filteredHistory = useMemo(() => {
    const term = historyFilter.trim().toLowerCase();
    return history
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => {
        if (!term) return true;
        return `${item.query} ${item.sql} ${item.insights.summary ?? ""}`
          .toLowerCase()
          .includes(term);
      });
  }, [history, historyFilter]);

  const avgConfidence = useMemo(() => {
    const sqlItems = history.filter((item) => isSqlAnswer(item) && Number.isFinite(item.insights.confidence));
    if (!sqlItems.length) return 0;
    return Math.round(sqlItems.reduce((sum, item) => sum + item.insights.confidence, 0) / sqlItems.length);
  }, [history]);

  const suggestions = useMemo(() => {
    const schemaTables = schemaQuery.data?.tables ?? [];
    const tableMap = new Map(schemaTables.map((table) => [table.name, table]));
    const schemaDriven = schemaTables.flatMap(promptsForTable);
    const recentSuccessful = history
      .slice(-5)
      .reverse()
      .filter((item) => item.insights.valid)
      .map((item) => item.query);
    if (!activeResponse) {
      return uniquePrompts([...recentSuccessful, ...fallbackPrompts, ...schemaDriven]);
    }
    const tables = activeResponse.insights.selected_tables?.length
      ? activeResponse.insights.selected_tables
      : activeResponse.insights.tables;
    const related = tables.flatMap((table) => {
      const schemaTable = tableMap.get(table);
      return schemaTable ? promptsForTable(schemaTable) : [];
    });
    const queryText = activeResponse.query.toLowerCase();
    const contextual = uniquePrompts(related, 6)
      .filter((item) => item.toLowerCase() !== queryText)
      .slice(0, 4);
    return uniquePrompts([...contextual, ...recentSuccessful, ...fallbackPrompts, ...schemaDriven])
      .filter((item) => item.toLowerCase() !== queryText);
  }, [activeResponse, history, schemaQuery.data]);

  const mutation = useMutation({
    mutationFn: ({ value, targetLanguage }: { value: string; targetLanguage: SqlLanguage; workspaceEpoch: number }) => generateSql(value, targetLanguage),
    onSuccess: (response, variables) => {
      if (variables.workspaceEpoch !== useCopilotStore.getState().workspaceEpoch) return;
      addResponse(response, variables.workspaceEpoch);
      setPendingQuery("");
      setShowPinnedOnly(false);
      pushToast({
        title: response.insights.valid ? "SQL generated" : "Clarification needed",
        description: response.insights.valid ? `Confidence ${response.insights.confidence}%` : response.message,
        variant: response.insights.valid ? "success" : "warning",
        duration: 3_000
      });
    },
    onError: (error, variables) => {
      if (variables.workspaceEpoch !== useCopilotStore.getState().workspaceEpoch) return;
      setPendingQuery("");
      pushToast({ title: "Backend request failed", description: error instanceof Error ? error.message : "Unable to generate SQL.", variant: "error" });
    }
  });

  const submit = useCallback((value = query) => {
    const text = value.trim();
    if (!text || mutation.isPending) return;
    setQuery("");
    setPendingQuery(text);
    mutation.mutate({ value: text, targetLanguage: language, workspaceEpoch: useCopilotStore.getState().workspaceEpoch });
  }, [language, mutation, query]);

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  const voice = useSpeechRecognition({
    onTranscript: setQuery,
    onFinal: (spoken) => submitRef.current(spoken),
  });

  useEffect(() => {
    if (!showPinnedOnly) {
      scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [history, mutation.isPending, showPinnedOnly]);

  const copySql = async (sql: string, index: number) => {
    await navigator.clipboard.writeText(sql);
    setCopiedIndex(index);
    window.setTimeout(() => setCopiedIndex((curr) => (curr === index ? null : curr)), 1500);
    pushToast({ title: "SQL copied", variant: "success" });
  };

  const exportHistory = () => {
    const statements = history
      .filter((item) => isSqlAnswer(item) && item.insights.valid && !item.insights.generic_sql)
      .map((item) => item.sql.trim())
      .filter(Boolean);
    if (!statements.length) {
      pushToast({ title: "No reviewed SQL to download", description: "Generate a reviewed SQL statement first.", variant: "warning" });
      return;
    }
    const blob = new Blob([`${statements.join("\n\n")}\n`], { type: "application/sql;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sql-copilot-queries-${new Date().toISOString().slice(0, 10)}.sql`;
    anchor.click();
    URL.revokeObjectURL(url);
    pushToast({ title: "SQL download ready", description: `${statements.length} reviewed statement${statements.length === 1 ? "" : "s"} exported.`, variant: "success" });
  };

  return (
    <div className={activeResponse ? "grid min-w-0 gap-3 xl:h-[calc(100dvh-9.25rem)] xl:grid-cols-[minmax(0,1fr)_395px] 2xl:grid-cols-[minmax(0,1fr)_420px]" : "grid min-w-0 gap-3 xl:h-[calc(100dvh-9.25rem)]"}>
      <Card className="relative flex min-h-0 min-w-0 flex-col overflow-visible border-slate-200/80 shadow-[0_12px_34px_rgba(15,23,42,0.06)] dark:border-white/10 dark:shadow-[0_18px_48px_rgba(2,6,23,0.42)] xl:h-full xl:overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 opacity-90" />
        <CardHeader className="flex shrink-0 flex-col gap-2.5 border-b border-slate-200/70 bg-gradient-to-r from-cyan-500/[0.04] via-transparent to-indigo-500/[0.04] px-3 py-2.5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-sm">
              <CopilotIcon className="h-4 w-4" />
            </span>
            <CardTitle>Conversation</CardTitle>
            {history.length ? <Badge tone="cyan" className="h-6">{history.length}</Badge> : null}
            {avgConfidence > 0 ? <Badge tone="emerald" className="hidden h-6 sm:inline-flex">{avgConfidence}% avg</Badge> : null}
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-2 h-4 w-4 text-slate-400" />
              <Input
                className="h-8 rounded-lg pl-9 text-xs"
                value={historyFilter}
                onChange={(event) => setHistoryFilter(event.target.value)}
                placeholder="Search chats"
                aria-label="Search chats"
              />
            </div>
            <Button
              title={showPinnedOnly ? "Show all chats" : "Show saved bookmarks"}
              aria-label="Toggle saved bookmarks"
              aria-pressed={showPinnedOnly}
              variant={showPinnedOnly ? "primary" : "outline"}
              className="h-8 shrink-0 rounded-lg px-2.5 text-xs"
              onClick={() => setShowPinnedOnly((prev) => !prev)}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{pinnedQueries.length || ""}</span>
            </Button>
            <Button title="Download reviewed SQL" aria-label="Download reviewed SQL" variant="outline" className="h-8 w-8 shrink-0 rounded-lg px-0" onClick={exportHistory} disabled={!history.some((item) => isSqlAnswer(item) && item.insights.valid && !item.insights.generic_sql)}>
              <Download className="h-3.5 w-3.5" />
            </Button>
            <Button title="Clear chat history" aria-label="Clear chat history" variant="outline" className="h-8 w-8 shrink-0 rounded-lg px-0" onClick={clearHistory} disabled={!history.length}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          <div className="min-h-[240px] max-h-[52dvh] flex-none space-y-4 overflow-y-auto overscroll-y-auto px-3 py-3.5 touch-pan-y sm:px-4 xl:min-h-0 xl:max-h-none xl:flex-1 xl:overscroll-contain scrollbar-thin">
            {showPinnedOnly ? (
              <div className="space-y-3">
                {pinnedQueries.length ? (
                  pinnedQueries.map((pin, idx) => (
                    <div key={`${pin.query}-${idx}`} className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/10 to-indigo-500/5 p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate text-sm font-semibold text-slate-950 dark:text-white">{pin.query}</div>
                        <div className="flex items-center gap-1.5">
                          <Badge tone="emerald" className="h-6">{pin.confidence}%</Badge>
                          <Button variant="subtle" className="h-7 rounded-lg px-2 text-xs" onClick={() => submit(pin.query)}>
                            Re-run
                          </Button>
                          <Button variant="ghost" className="h-7 w-7 rounded-lg px-0" onClick={() => togglePinQuery(pin)} aria-label="Remove bookmark">
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <SqlBlock sql={pin.sql} label="Saved SQL" copied={false} onCopy={() => void copySql(pin.sql, 1000 + idx)} />
                    </div>
                  ))
                ) : (
                  <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-white/15">
                    <Bookmark className="mb-2 h-5 w-5 text-cyan-500" />
                    No bookmarked queries yet. Click the bookmark icon on any SQL answer to save it here.
                  </div>
                )}
              </div>
            ) : (
              <>
                <AnimatePresence>
                  {filteredHistory.map(({ item, index }) => {
                    const isActive = activeResponse === item || (activeResponse?.query === item.query && activeResponse?.sql === item.sql);
                    const isPinned = pinnedQueries.some((pin) => pin.query === item.query && pin.sql === item.sql);
                    const sqlReady = isSqlAnswer(item);
                    const langLabel = SQL_LANGUAGES.find((option) => option.value === item.insights.target_language)?.label ?? "SQL";
                    const clarificationOptions = item.insights.clarification_options ?? [];
                    const llmUsed = Boolean(item.insights.llm_trace?.active) && !item.insights.fallback_used;
                    const spiderUsed = Boolean(item.insights.spider_examples?.length);

                    return (
                      <motion.div
                        key={`${index}-${item.query}-${item.insights.confidence}`}
                        initial={{ opacity: 0, y: 12, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                        className="space-y-3"
                      >
                        <Message icon={<UserRound className="h-3.5 w-3.5" />} tone="user">{item.query}</Message>
                        <Message icon={<CopilotIcon className="h-3.5 w-3.5" />} tone="assistant" active={isActive}>
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge tone={item.insights.generic_sql ? "amber" : item.insights.valid ? "emerald" : "amber"}>
                                {item.insights.generic_sql ? "Draft SQL" : sqlReady ? (item.insights.valid ? "Reviewed SQL" : "Needs review") : "Schema reference"}
                              </Badge>
                              {sqlReady ? <Badge tone="indigo">{item.insights.confidence}% confidence</Badge> : <Badge tone="slate">No SQL generated</Badge>}
                              {llmUsed ? <Badge tone="cyan">LLM Assisted</Badge> : null}
                              {spiderUsed ? <Badge tone="amber">Spider example</Badge> : null}
                              {item.insights.target_language && item.insights.target_language !== "sql" ? <Badge tone="cyan">{langLabel}</Badge> : null}
                              {item.insights.cache_hit ? <Badge tone="slate">Saved answer</Badge> : null}
                            </div>
                            <div className="ml-auto flex items-center gap-1">
                              <Button variant={isActive ? "subtle" : "ghost"} className="h-7 rounded-lg px-2 text-xs" onClick={() => setActiveResponse(item)} aria-label="Open decision trail" title="Inspect query review">
                                <Sparkles className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Review</span>
                              </Button>
                              {sqlReady ? (
                                <Button
                                  variant={isPinned ? "subtle" : "ghost"}
                                  className="h-7 w-7 rounded-lg px-0"
                                  onClick={() => {
                                    togglePinQuery({ query: item.query, sql: item.sql, confidence: item.insights.confidence });
                                    pushToast({ title: isPinned ? "Bookmark removed" : "Query bookmarked", variant: "success", duration: 2000 });
                                  }}
                                  aria-label={isPinned ? "Remove bookmark" : "Bookmark query"}
                                  title={isPinned ? "Remove bookmark" : "Bookmark query"}
                                >
                                  <Bookmark className={cn("h-3.5 w-3.5", isPinned && "fill-current")} />
                                </Button>
                              ) : null}
                              <Button variant="ghost" className="h-7 w-7 rounded-lg px-0" onClick={() => void copySql(item.sql, index)} aria-label="Copy SQL" title="Copy SQL">
                                {copiedIndex === index ? <Check className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                              </Button>
                              <Button variant="ghost" className="h-7 w-7 rounded-lg px-0" onClick={() => deleteResponse(index)} aria-label="Delete chat" title="Delete chat">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-cyan-300/25 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 p-2 xl:hidden">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-cyan-800 dark:text-cyan-100">Review this answer</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">Scores, engine details, and steps</div>
                            </div>
                            <Button variant="outline" className="h-8 shrink-0 rounded-lg px-2.5 text-xs" onClick={() => setMobileReview(item)}>
                              <Sparkles className="h-3.5 w-3.5" />
                              View review
                            </Button>
                          </div>

                          <SqlBlock
                            sql={item.sql}
                            label={sqlReady ? langLabel : "Details"}
                            copied={copiedIndex === index}
                            onCopy={() => void copySql(item.sql, index)}
                          />

                          {sqlReady ? (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              <Button variant="subtle" className="h-7 rounded-lg px-2.5 text-xs" onClick={() => { setActiveResponse(item); router.push("/execution"); }}>
                                <PlayCircle className="h-3.5 w-3.5" />
                                Run preview
                              </Button>
                              <Button variant="outline" className="h-7 rounded-lg px-2.5 text-xs" onClick={() => { setActiveResponse(item); router.push("/planner"); }}>
                                <Braces className="h-3.5 w-3.5" />
                                Inspect plan
                              </Button>
                              <Button variant="outline" className="h-7 rounded-lg px-2.5 text-xs" onClick={() => { setActiveResponse(item); router.push("/optimizer"); }}>
                                <Zap className="h-3.5 w-3.5" />
                                Optimizer
                              </Button>
                              <Button variant="ghost" className="h-7 rounded-lg px-2.5 text-xs" onClick={() => { setActiveResponse(item); router.push(`/sql-repair?sql=${encodeURIComponent(item.sql)}`); }}>
                                <Wrench className="h-3.5 w-3.5" />
                                Repair
                              </Button>
                            </div>
                          ) : null}

                          {clarificationOptions.length ? (
                            <div className="mt-2.5 rounded-xl border border-amber-300/30 bg-amber-500/10 p-2.5">
                              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                                Clarification options
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {clarificationOptions.map((option) => (
                                  <Button key={option} variant="outline" className="h-7 rounded-lg px-2.5 text-xs" onClick={() => submit(`${item.query} (${option})`)} disabled={mutation.isPending}>
                                    {option}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          {item.insights.generic_sql ? (
                            <div className="mt-2 rounded-lg border border-amber-300/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-100">
                              This is a generic SQL draft. Connect or register the target schema before it can be treated as reviewed SQL.
                            </div>
                          ) : null}
                        </Message>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {pendingQuery ? <Message icon={<UserRound className="h-3.5 w-3.5" />} tone="user">{pendingQuery}</Message> : null}
                {mutation.isPending ? (
                  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
                    <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950">
                      <CopilotIcon className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-cyan-300/30 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 p-3 text-sm text-cyan-800 dark:text-cyan-100">
                      <Clock className="h-4 w-4 animate-spin" />
                      Reviewing your request, building the query, and checking it for safety...
                    </div>
                  </motion.div>
                ) : null}

                {history.length > 0 && !filteredHistory.length && (
                  <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-center text-sm text-slate-500 dark:border-white/10">
                    No chats match the current search.
                  </div>
                )}

                {!history.length && !pendingQuery && (
                  <div className="space-y-4 py-2">
                    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300/90 bg-gradient-to-br from-cyan-500/[0.06] via-transparent to-indigo-500/[0.06] px-6 py-6 text-center dark:border-white/15">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-lg">
                        <Sparkles className="h-6 w-6" />
                      </span>
                      <div className="text-base font-semibold text-slate-950 dark:text-white">Ask anything about your schema</div>
                      <p className="max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Get read-only SQL, see whether an LLM or Spider example was used, and inspect every check in the review panel.
                      </p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                      {starterCategories.map((cat) => {
                        const CatIcon = cat.icon;
                        return (
                          <div key={cat.title} className={cn("rounded-2xl border bg-gradient-to-br p-3.5", cat.tone)}>
                            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                              <CatIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                              {cat.title}
                            </div>
                            <div className="space-y-1.5">
                              {cat.prompts.map((prompt) => (
                                <button
                                  key={prompt}
                                  type="button"
                                  onClick={() => submit(prompt)}
                                  className="block w-full rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-2 text-left text-xs text-slate-700 transition hover:border-cyan-400/50 hover:text-slate-950 dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:text-white"
                                >
                                  {prompt}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={scrollAnchorRef} />
          </div>

          <div className="sticky bottom-0 shrink-0 border-t border-slate-200/80 bg-white/95 p-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95">
            <div className="pill-fade-mask mb-2 flex max-w-full gap-1.5 overflow-x-auto pb-1 pr-6 scrollbar-thin">
              {suggestions.map((item) => (
                <Button key={item} variant="outline" className="h-7 shrink-0 rounded-full border-slate-200/90 px-3 text-xs font-medium transition hover:-translate-y-px hover:border-cyan-400/50 hover:bg-cyan-500/10 dark:border-white/10" onClick={() => submit(item)} disabled={mutation.isPending}>
                  <Sparkles className="h-3 w-3 text-cyan-500" />
                  {item}
                </Button>
              ))}
            </div>
            <div className="relative rounded-2xl border border-slate-200/90 bg-slate-50/70 transition-all focus-within:border-cyan-400/60 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-400/20 dark:border-white/10 dark:bg-slate-900/50 dark:focus-within:border-cyan-400/50 dark:focus-within:bg-slate-900/80">
              <Textarea
                ref={textareaRef}
                className="max-h-40 min-h-[76px] resize-y rounded-2xl border-0 bg-transparent break-words p-3 pr-9 text-sm leading-5 shadow-none focus:ring-0 focus-visible:ring-0 dark:bg-transparent"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  } else if (event.key === "ArrowUp" && !query && history.length > 0) {
                    event.preventDefault();
                    setQuery(history.at(-1)?.query ?? "");
                  }
                }}
                placeholder="Ask a question about your data, or try 'show all student data'..."
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear question"
                  className="absolute right-2.5 top-2.5 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="hidden items-center gap-2 text-xs text-slate-500 dark:text-slate-400 sm:flex">
                {voice.isListening ? "Voice stays on until you stop it. Completed speech sends automatically." : "Enter to generate · ↑ recall last · Ctrl+/ focus"}
              </div>
              <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-nowrap">
                <label className="sr-only" htmlFor="copilot-language">SQL language</label>
                <select
                  id="copilot-language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value as SqlLanguage)}
                  className="h-9 max-w-[8.5rem] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-300/30 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100 sm:h-10 sm:max-w-36 sm:flex-none"
                  aria-label="SQL language"
                >
                  {SQL_LANGUAGES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 shrink-0 whitespace-nowrap px-3 text-xs sm:h-10 sm:text-sm"
                  onClick={() => {
                    if (voice.isListening) voice.stop();
                    else if (!voice.start(query)) pushToast({ title: "Voice input is unavailable", description: "Use a current Chromium-based browser to dictate your question.", variant: "warning" });
                  }}
                  aria-label={voice.isListening ? "Stop live voice input" : "Start live voice input"}
                  title={voice.isListening ? "Stop live voice input" : "Start live voice input"}
                >
                  {voice.isListening ? <Square className="h-4 w-4 text-rose-400" /> : <Mic className="h-4 w-4" />}
                  {voice.isListening ? "Listening" : "Voice"}
                </Button>
                <Button className="h-9 shrink-0 whitespace-nowrap px-3.5 text-xs sm:h-10 sm:px-4 sm:text-sm" onClick={() => submit()} disabled={mutation.isPending}>
                  <Send className="h-4 w-4 shrink-0" />
                  {mutation.isPending ? "Generating" : language === "plsql" ? "Generate PL/SQL" : "Generate SQL"}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <AnimatePresence>
        {activeResponse ? (
          <motion.div className="hidden min-h-0 xl:block xl:h-full xl:overflow-hidden xl:pr-1" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}>
            <div className="h-[72dvh] min-h-0 xl:h-full">
              <ExplainabilityPanel response={activeResponse} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {mobileReview ? (
          <motion.div className="fixed inset-0 z-50 xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setMobileReview(null)} aria-label="Close query review" />
            <motion.section role="dialog" aria-modal="true" aria-label="Query review" className="absolute inset-x-0 bottom-0 flex h-[88dvh] flex-col overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-950" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}>
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-white/10">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-300">Answer review</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-950 dark:text-white">Query review</div>
                </div>
                <Button variant="ghost" className="h-8 w-8 px-0" onClick={() => setMobileReview(null)} aria-label="Close review">
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 p-3"><ExplainabilityPanel response={mobileReview} /></div>
            </motion.section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Message({
  icon,
  tone,
  active = false,
  children
}: {
  icon: React.ReactNode;
  tone: "user" | "assistant";
  active?: boolean;
  children: React.ReactNode;
}) {
  if (tone === "user") {
    return (
      <div className="flex items-start justify-end gap-2">
        <div className="max-w-[82%] break-words rounded-2xl rounded-tr-sm border border-indigo-400/35 bg-gradient-to-br from-indigo-500/15 via-sky-500/10 to-cyan-500/10 px-4 py-2.5 text-sm font-medium text-slate-950 shadow-sm dark:border-indigo-300/25 dark:from-indigo-500/25 dark:via-sky-500/15 dark:to-cyan-500/15 dark:text-white">
          {children}
        </div>
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-sm">
          {icon}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 sm:gap-2.5">
      <div className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-sky-500 text-slate-950 shadow-[0_4px_14px_rgba(34,211,238,0.28)] sm:flex">
        {icon}
      </div>
      <div
        className={cn(
          "min-w-0 flex-1 overflow-hidden break-words rounded-2xl border border-slate-200/80 bg-white/95 p-3 text-sm text-slate-900 shadow-sm transition-all duration-200 dark:border-white/10 dark:bg-slate-900/65 dark:text-slate-100 sm:rounded-tl-sm sm:p-3.5",
          active && "border-cyan-400/60 ring-1 ring-cyan-400/35 shadow-[0_0_26px_rgba(34,211,238,0.14)]"
        )}
      >
        {children}
      </div>
    </div>
  );
}

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "ON", "WHERE", "GROUP", "BY",
  "ORDER", "HAVING", "LIMIT", "AS", "AND", "OR", "CASE", "WHEN", "THEN", "ELSE", "END",
  "SUM", "COUNT", "AVG", "MIN", "MAX", "DATE_TRUNC", "OVER", "PARTITION", "DESC", "ASC",
  "DECLARE", "CURSOR", "IS", "BEGIN", "LOOP", "NULL", "IN", "LOWER", "INTERVAL", "CURRENT_DATE"
]);

const SQL_TOKEN_PATTERN = /(--[^\n]*|'(?:''|[^'])*'|\b[A-Z_]+\b|\b\d+(?:\.\d+)?\b)/gi;

function SqlBlock({
  sql,
  label,
  copied,
  onCopy
}: {
  sql: string;
  label: string;
  copied: boolean;
  onCopy: () => void;
}) {
  const parts = sql.split(SQL_TOKEN_PATTERN).filter((part) => part.length > 0);
  const lineCount = sql.trim().split("\n").length;
  return (
    <div className="sql-code-surface overflow-hidden rounded-xl border border-slate-800/80 shadow-inner dark:border-white/10">
      <div className="sql-code-header flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Code2 className="h-3.5 w-3.5 text-cyan-300" />
          {label}
          <span className="text-slate-400">· {lineCount} {lineCount === 1 ? "line" : "lines"}</span>
        </span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="min-h-20 max-h-[38dvh] overflow-auto p-3.5 font-mono text-[13px] leading-6 xl:max-h-[52dvh] scrollbar-thin">
        <code className="sql-code-text whitespace-pre-wrap break-words">
          {parts.map((part, index) => {
            const upper = part.toUpperCase();
            const className = SQL_KEYWORDS.has(upper)
              ? "sql-kw font-semibold text-sky-300"
              : part.startsWith("--")
                ? "sql-cmt text-slate-400"
                : part.startsWith("'")
                  ? "sql-str text-emerald-300"
                  : /^\d/.test(part)
                    ? "sql-num text-amber-300"
                    : undefined;
            return className ? <span key={`${part}-${index}`} className={className}>{part}</span> : part;
          })}
        </code>
      </pre>
    </div>
  );
}
