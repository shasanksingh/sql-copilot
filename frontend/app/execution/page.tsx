"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import {
  ArrowUpDown,
  Check,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { sampleRows } from "@/features/demo/demo-data";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import { useToastStore } from "@/features/store/use-toast-store";

const DEFAULT_SQL = "SELECT\n  p.project_name,\n  p.status\nFROM projects p\nWHERE LOWER(p.status) = 'active';";

function extractPreviewData(sql: string): Array<Record<string, string>> {
  const selectMatch = sql.match(/select\s+([\s\S]+?)\s+from\s+([a-zA-Z0-9_."]+)/i);
  if (!selectMatch) return sampleRows;

  const rawCols = selectMatch[1]
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const table = selectMatch[2].replace(/["`]/g, "").split(".").pop() ?? "records";

  if (!rawCols.length || rawCols.includes("*")) {
    return sampleRows;
  }

  const columns = rawCols.slice(0, 6).map((expr, idx) => {
    const asMatch = expr.match(/\bas\s+([a-zA-Z0-9_]+)$/i);
    if (asMatch) return asMatch[1];
    const clean = expr.replace(/\(.*\)/g, "").split(".").pop()?.trim();
    return clean && /^[a-zA-Z0-9_]+$/.test(clean) ? clean : `col_${idx + 1}`;
  });

  const sampleSeeds = ["Northwind", "Aster", "Vertex", "Horizon"];
  const statusSeeds = ["active", "active", "review", "planned"];

  return sampleSeeds.map((seed, rowIdx) => {
    const row: Record<string, string> = {};
    columns.forEach((col, colIdx) => {
      const lower = col.toLowerCase();
      if (lower.includes("status") || lower.includes("state")) row[col] = statusSeeds[rowIdx];
      else if (lower.includes("count") || lower.includes("total") || lower.includes("amount") || lower.includes("budget")) {
        row[col] = String((rowIdx + 1) * 1240);
      } else if (lower.includes("date") || lower.includes("time")) {
        row[col] = `2026-0${rowIdx + 1}-15`;
      } else if (lower.includes("id")) {
        row[col] = String(1001 + rowIdx);
      } else if (colIdx === 0) {
        row[col] = `${seed} (${table.replaceAll("_", " ")})`;
      } else {
        row[col] = `${seed} ${col.replaceAll("_", " ")}`;
      }
    });
    return row;
  });
}

function escapeCsvCell(value: string) {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export default function ExecutionPage() {
  const history = useCopilotStore((state) => state.history);
  const activeResponse = useCopilotStore((state) => state.activeResponse);
  const setActiveResponse = useCopilotStore((state) => state.setActiveResponse);

  const [sql, setSql] = useState(activeResponse?.sql || DEFAULT_SQL);
  const [hasRun, setHasRun] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rowSearch, setRowSearch] = useState("");
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pushToast = useToastStore((state) => state.pushToast);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const paramSql = new URLSearchParams(window.location.search).get("sql");
      if (paramSql) {
        setSql(paramSql);
        return;
      }
    }
    if (activeResponse?.sql) {
      setSql(activeResponse.sql);
    }
  }, [activeResponse?.sql]);

  const previewRows = useMemo(() => extractPreviewData(sql), [sql]);
  const columns = useMemo(() => Object.keys(previewRows[0] ?? {}), [previewRows]);

  const filteredRows = useMemo(() => {
    const term = rowSearch.trim().toLowerCase();
    const base = term
      ? previewRows.filter((row) => Object.values(row).some((val) => val.toLowerCase().includes(term)))
      : previewRows;
    if (!sortCol) return base;
    return [...base].sort((a, b) => {
      const left = a[sortCol] ?? "";
      const right = b[sortCol] ?? "";
      const cmp = left.localeCompare(right, undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [previewRows, rowSearch, sortCol, sortDir]);

  const toggleSort = (column: string) => {
    if (sortCol === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(column);
      setSortDir("asc");
    }
  };

  const copySql = async () => {
    await navigator.clipboard.writeText(sql);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
    pushToast({ title: "SQL copied", variant: "success" });
  };

  const formatSql = () => {
    const formatted = sql
      .replace(/\s+/g, " ")
      .replace(/\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LEFT JOIN|INNER JOIN|RIGHT JOIN|JOIN|LIMIT)\b/gi, "\n$1")
      .trim();
    setSql(formatted);
    pushToast({ title: "SQL formatted", variant: "success", duration: 2000 });
  };

  const exportRows = (format: "csv" | "excel") => {
    const csv = [
      columns.map(escapeCsvCell).join(","),
      ...filteredRows.map((row) => columns.map((column) => escapeCsvCell(row[column] ?? "")).join(","))
    ].join("\n");
    const blob = new Blob([csv], { type: format === "csv" ? "text/csv;charset=utf-8" : "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sql-copilot-results.${format === "csv" ? "csv" : "xls"}`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast({ title: `${format === "csv" ? "CSV" : "Excel"} export ready`, description: `${filteredRows.length} rows exported.`, variant: "success" });
  };

  return (
    <AppShell>
      <PageHeader title="Query Execution" description="Review a read-only preview, or choose to run it only after a database connection has been configured." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_440px]">
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CardTitle>SQL Editor</CardTitle>
              <Badge tone="cyan"><ShieldCheck className="h-3.5 w-3.5" />Read-only safe mode</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {history.length > 0 ? (
                <select
                  aria-label="Load query from Copilot history"
                  value={activeResponse?.sql === sql ? activeResponse.query : ""}
                  onChange={(event) => {
                    const match = history.find((item) => item.query === event.target.value);
                    if (match) {
                      setActiveResponse(match);
                      setSql(match.sql);
                    }
                  }}
                  className="h-8 max-w-56 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-cyan-400 dark:border-white/15 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Load from Copilot history...</option>
                  {history.slice().reverse().map((item, idx) => (
                    <option key={`${idx}-${item.query}`} value={item.query}>{item.query}</option>
                  ))}
                </select>
              ) : null}
              <Button variant="ghost" className="h-8 px-2.5 text-xs" onClick={formatSql}>
                <Sparkles className="h-3.5 w-3.5" />
                Format
              </Button>
              <Button variant="ghost" className="h-8 px-2.5 text-xs" onClick={copySql}>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
              <Button variant="ghost" className="h-8 px-2.5 text-xs" onClick={() => setSql(DEFAULT_SQL)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Textarea className="min-h-72" value={sql} onChange={(event) => setSql(event.target.value)} aria-label="SQL query editor" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => { setHasRun(true); pushToast({ title: "Preview ready", description: `Rendered ${filteredRows.length} simulated rows from SQL columns.`, variant: "success" }); }}>
                <Play className="h-4 w-4" />Preview results
              </Button>
              <Button variant="outline" onClick={() => setConfirmOpen(true)}>
                <Database className="h-4 w-4" />Run on connected database
              </Button>
              <Button variant="outline" onClick={() => exportRows("csv")}><Download className="h-4 w-4" />Export CSV</Button>
              <Button variant="outline" onClick={() => exportRows("excel")}><FileSpreadsheet className="h-4 w-4" />Export Excel</Button>
            </div>
          </CardContent>
        </Card>
        <Card className="flex flex-col">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CardTitle>Results Grid</CardTitle>
              <Badge tone={hasRun ? "emerald" : "slate"}>{filteredRows.length} rows</Badge>
            </div>
            <div className="relative w-full sm:w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={rowSearch}
                onChange={(event) => setRowSearch(event.target.value)}
                placeholder="Filter rows..."
                aria-label="Filter result rows"
                className="h-8 pl-8 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="overflow-auto rounded-md border border-slate-200/80 dark:border-white/10 scrollbar-thin">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="bg-slate-100/80 text-xs uppercase text-slate-600 dark:bg-white/[0.04] dark:text-slate-400">
                  <tr>
                    {columns.map((column) => (
                      <th key={column} className="px-3 py-2 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort(column)}
                          className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white"
                        >
                          {column}
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row, rowIndex) => (
                    <tr key={`${rowIndex}-${Object.values(row)[0]}`} className="border-t border-slate-200/80 text-slate-700 hover:bg-slate-50/80 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.03]">
                      {columns.map((column) => <td key={column} className="px-3 py-2">{row[column]}</td>)}
                    </tr>
                  ))}
                  {!filteredRows.length ? (
                    <tr>
                      <td colSpan={Math.max(columns.length, 1)} className="px-3 py-6 text-center text-xs text-slate-500">
                        No rows match &ldquo;{rowSearch}&rdquo;.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm dark:bg-slate-950/75" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-200/80 bg-white/95 p-5 shadow-2xl dark:border-white/10 dark:bg-slate-950/95">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-base font-semibold text-slate-950 dark:text-white">Run on connected database</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Live database execution requires a verified read-only connection configured in Settings.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/10" aria-label="Close dialog">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <div className="mt-4 rounded-lg border border-amber-300/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-800 dark:text-amber-100">
              No active database connection is currently attached to this workspace session. You can preview the generated results safely or configure a database connection in Settings.
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
              <Link
                href="/settings"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-400 px-4 text-sm font-semibold text-slate-950 transition hover:brightness-110"
              >
                Open Settings
              </Link>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AppShell>
  );
}
