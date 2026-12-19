"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { Route } from "next";
import { Columns3, GitBranch, KeyRound, Network, Search } from "lucide-react";
import { CopilotIcon } from "@/components/ui/copilot-icon";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getSchemaCatalog } from "@/features/api/client";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export default function SchemaExplorerPage() {
  const [search, setSearch] = useState("");
  const [columnFilter, setColumnFilter] = useState("");
  const [domain, setDomain] = useState("all");
  const [selectedTable, setSelectedTable] = useState("");
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["schema-catalog"], queryFn: getSchemaCatalog });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const paramTable = new URLSearchParams(window.location.search).get("table");
    if (paramTable) setSelectedTable(paramTable);
  }, []);

  const needle = search.toLowerCase();
  const tables = (data?.tables ?? []).filter((table) =>
    (domain === "all" || table.domain === domain) &&
    (table.name.toLowerCase().includes(needle) ||
      table.purpose.toLowerCase().includes(needle) ||
      table.columns.some((column) => column.name.toLowerCase().includes(needle)))
  );
  const domains = useMemo(() => [...new Set((data?.tables ?? []).map((table) => table.domain))], [data?.tables]);
  const selected = (data?.tables ?? []).find((table) => table.name === selectedTable) ?? tables[0];
  const filteredColumns = useMemo(() => {
    const term = columnFilter.trim().toLowerCase();
    const cols = selected?.columns ?? [];
    if (!term) return cols;
    return cols.filter((col) => col.name.toLowerCase().includes(term) || col.data_type.toLowerCase().includes(term));
  }, [columnFilter, selected?.columns]);

  return (
    <AppShell>
      <PageHeader title="Schema Explorer" description="Explore tables, columns, and relationships surfaced by the backend schema graph." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
          <Input className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tables or columns" aria-label="Search tables or columns" />
        </div>
        <select
          className="h-11 min-w-48 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 outline-none focus:border-cyan-400 dark:border-white/10 dark:bg-slate-950/70 dark:text-white"
          value={domain}
          onChange={(event) => setDomain(event.target.value)}
          aria-label="Filter by domain"
        >
          <option value="all">All domains ({data?.tables.length ?? 0})</option>
          {domains.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <Link href="/schema-graph" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/10">
          <Network className="h-4 w-4" />Graph view
        </Link>
      </div>
      {isError ? <div className="mb-4 rounded-md border border-rose-300/20 bg-rose-300/10 p-4 text-sm text-rose-700 dark:text-rose-100">Schema catalog failed to load. <button className="ml-2 underline" onClick={() => void refetch()}>Retry</button></div> : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-4 md:grid-cols-2">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Card key={index}>
                <CardHeader><Skeleton className="h-5 w-40" /></CardHeader>
                <CardContent className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            ))
          ) : null}
          {tables.map((table) => {
            const isSelected = selected?.name === table.name;
            return (
              <Card
                key={table.name}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                className={cn(
                  "cursor-pointer transition-all hover:-translate-y-0.5 hover:border-cyan-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                  isSelected && "border-cyan-400/50 ring-1 ring-cyan-400/50 shadow-glow"
                )}
                onClick={() => setSelectedTable(table.name)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedTable(table.name);
                  }
                }}
              >
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle>{table.name}</CardTitle>
                    <Badge tone="cyan">{table.row_count}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{table.purpose}</div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
                      <Columns3 className="h-3.5 w-3.5" />
                      Columns
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {table.columns.slice(0, 12).map((column) => (
                        <Badge key={column.name} tone={column.is_pk ? "emerald" : column.is_fk ? "indigo" : "slate"}>
                          {column.name} {column.is_pk ? "PK" : column.is_fk ? "FK" : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
                      <KeyRound className="h-3.5 w-3.5" />
                      Indexes
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {table.indexes.slice(0, 6).map((index) => <Badge key={index}>{index}</Badge>)}
                      {!table.indexes.length ? <div className="text-slate-500">No index hints detected.</div> : null}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
                      <GitBranch className="h-3.5 w-3.5" />
                      Relationships
                    </div>
                    <div className="space-y-1.5">
                      {table.relationships.slice(0, 6).map((rel) => (
                        <div key={`${rel.from_table}-${rel.from_column}-${rel.to_table}`} className="rounded-md border border-slate-200/70 bg-slate-50/80 p-2 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                          {rel.from_table}.{rel.from_column} {"->"} {rel.to_table}.{rel.to_column}
                        </div>
                      ))}
                      {!table.relationships.length && <div className="text-slate-500">No direct relationships detected.</div>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {!isLoading && !tables.length ? <div className="rounded-md border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 md:col-span-2">No tables match the current filters.</div> : null}
        </div>
        <Card className="h-fit xl:sticky xl:top-0">
          <CardHeader>
            <CardTitle>{selected ? `${selected.name} explorer` : "Column explorer"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {selected ? (
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase text-slate-500">Columns ({selected.columns.length})</span>
                    <span className="text-xs text-slate-500">{selected.domain}</span>
                  </div>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <Input
                      value={columnFilter}
                      onChange={(event) => setColumnFilter(event.target.value)}
                      placeholder="Filter columns..."
                      aria-label="Filter inspector columns"
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                    {filteredColumns.map((column) => (
                      <div key={column.name} className="flex items-center justify-between gap-3 rounded-md border border-slate-200/70 bg-slate-50/80 p-2 text-sm dark:border-white/10 dark:bg-white/[0.04]">
                        <span className="truncate font-mono text-xs text-slate-900 dark:text-slate-200">{column.name}</span>
                        <span className="shrink-0 text-xs text-slate-500">{column.data_type}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs font-medium uppercase text-slate-500">Join recommendations</div>
                  <div className="space-y-2">
                    {selected.relationships.map((rel) => (
                      <button
                        key={`${rel.from_column}-${rel.to_table}-${rel.to_column}`}
                        type="button"
                        onClick={() => setSelectedTable(rel.to_table)}
                        className="flex w-full items-center justify-between rounded-md border border-cyan-300/20 bg-cyan-500/10 p-2 text-left text-xs text-cyan-800 transition hover:bg-cyan-500/20 dark:text-cyan-100"
                      >
                        <span>{selected.name}.{rel.from_column} {"->"} {rel.to_table}.{rel.to_column}</span>
                        <span className="text-[10px] opacity-75">Jump</span>
                      </button>
                    ))}
                    {!selected.relationships.length ? <div className="text-sm text-slate-500">No direct join recommendation is available.</div> : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-cyan-200 dark:hover:bg-white/10" href="/schema-graph">
                    <GitBranch className="h-3.5 w-3.5" />Relationship graph
                  </Link>
                  <Link
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-400 px-3 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                    href={`/copilot?q=${encodeURIComponent(`List ${selected.name.replaceAll("_", " ")} summary`)}` as Route}
                  >
                    <CopilotIcon className="h-3.5 w-3.5" />Ask Copilot
                  </Link>
                </div>
              </>
            ) : <div className="text-sm text-slate-500">Select a table to inspect columns and relationships.</div>}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
