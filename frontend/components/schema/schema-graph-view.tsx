"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { Route } from "next";
import { useCallback, useEffect, useMemo, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node
} from "reactflow";
import { Bot, Columns3, Database, GitBranch, LayoutGrid, Maximize2, Search, Sparkles, X } from "lucide-react";
import { getRelationships, getSchemaCatalog } from "@/features/api/client";
import type { SchemaCatalogTable, SchemaRelationship } from "@/features/api/types";
import { fallbackRelationships, schemaTables } from "@/features/demo/demo-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type LayoutMode = "grid" | "radial";

function flattenUniqueRelationships(relationships: Record<string, SchemaRelationship[]>) {
  const seen = new Set<string>();
  const list: SchemaRelationship[] = [];
  Object.values(relationships).flat().forEach((rel) => {
    const key = `${rel.from_table}|${rel.from_column}|${rel.to_table}|${rel.to_column}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push(rel);
  });
  return list;
}

function computePositions(tables: string[], degree: Map<string, number>, mode: LayoutMode) {
  const sorted = [...tables].sort((a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b));
  const positions = new Map<string, { x: number; y: number }>();

  if (mode === "radial" && sorted.length > 1) {
    const center = sorted[0];
    positions.set(center, { x: 420, y: 280 });
    const outer = sorted.slice(1);
    const radiusX = Math.max(300, outer.length * 26);
    const radiusY = Math.max(220, outer.length * 20);
    outer.forEach((table, idx) => {
      const angle = (idx / outer.length) * Math.PI * 2 - Math.PI / 2;
      positions.set(table, {
        x: Math.round(420 + Math.cos(angle) * radiusX),
        y: Math.round(280 + Math.sin(angle) * radiusY)
      });
    });
    return positions;
  }

  const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(Math.max(sorted.length, 1)))));
  sorted.forEach((table, index) => {
    positions.set(table, {
      x: (index % cols) * 260,
      y: Math.floor(index / cols) * 165
    });
  });
  return positions;
}

function SchemaGraphCanvas() {
  const { fitView } = useReactFlow();
  const relQuery = useQuery({ queryKey: ["relationships"], queryFn: getRelationships });
  const catalogQuery = useQuery({ queryKey: ["schema-catalog"], queryFn: getSchemaCatalog });

  const [search, setSearch] = useState("");
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [highlightAllPaths, setHighlightAllPaths] = useState(false);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("grid");

  const catalogMap = useMemo(() => {
    const map = new Map<string, SchemaCatalogTable>();
    (catalogQuery.data?.tables ?? []).forEach((table) => map.set(table.name, table));
    return map;
  }, [catalogQuery.data?.tables]);

  const tables = useMemo(() => {
    if (relQuery.data?.tables?.length) return relQuery.data.tables;
    if (catalogQuery.data?.tables?.length) return catalogQuery.data.tables.map((t) => t.name);
    return schemaTables.map((t) => t.name);
  }, [catalogQuery.data?.tables, relQuery.data?.tables]);

  const allRelationships = useMemo(
    () => flattenUniqueRelationships(relQuery.data?.relationships ?? fallbackRelationships),
    [relQuery.data?.relationships]
  );

  const degree = useMemo(() => {
    const map = new Map<string, number>();
    allRelationships.forEach((rel) => {
      map.set(rel.from_table, (map.get(rel.from_table) ?? 0) + 1);
      map.set(rel.to_table, (map.get(rel.to_table) ?? 0) + 1);
    });
    return map;
  }, [allRelationships]);

  const searchMatches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return null;
    return new Set(
      tables.filter((table) => {
        const meta = catalogMap.get(table);
        const colMatch = meta?.columns.some((col) => col.name.toLowerCase().includes(term)) ?? false;
        return table.toLowerCase().includes(term) || (meta?.domain.toLowerCase().includes(term) ?? false) || colMatch;
      })
    );
  }, [catalogMap, search, tables]);

  const connectedToSelected = useMemo(() => {
    if (!selectedTable) return new Set<string>();
    const set = new Set<string>([selectedTable]);
    allRelationships.forEach((rel) => {
      if (rel.from_table === selectedTable) set.add(rel.to_table);
      if (rel.to_table === selectedTable) set.add(rel.from_table);
    });
    return set;
  }, [allRelationships, selectedTable]);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const rebuildGraph = useCallback(
    (mode: LayoutMode, resetPositions = false) => {
      const positions = computePositions(tables, degree, mode);
      setNodes((current) => {
        const existingPos = new Map(current.map((n) => [n.id, n.position]));
        return tables.map((table) => {
          const catalogTable = catalogMap.get(table);
          const demoTable = schemaTables.find((item) => item.name === table);
          const colCount = catalogTable?.columns.length ?? demoTable?.columns.length ?? 0;
          const relCount = degree.get(table) ?? 0;
          const isSelected = selectedTable === table;
          const isNeighbor = selectedTable ? connectedToSelected.has(table) : false;
          const isSearchMatch = searchMatches ? searchMatches.has(table) : true;
          const dimmed = (selectedTable && !isNeighbor) || (searchMatches !== null && !isSearchMatch);

          return {
            id: table,
            position: resetPositions ? (positions.get(table) ?? { x: 0, y: 0 }) : (existingPos.get(table) ?? positions.get(table) ?? { x: 0, y: 0 }),
            data: {
              label: (
                <div className="min-w-[164px] text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{table}</span>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-200">
                      {colCount} cols
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{catalogTable?.domain ?? "Core"}</span>
                    <span>{relCount} links</span>
                  </div>
                </div>
              )
            },
            className: cn(
              "rounded-xl border px-3.5 py-2.5 text-sm shadow-lg transition-all cursor-grab active:cursor-grabbing",
              "bg-white/95 text-slate-950 dark:bg-slate-950/95 dark:text-white",
              isSelected
                ? "border-cyan-400 ring-2 ring-cyan-400/50 shadow-glow"
                : isNeighbor && selectedTable
                  ? "border-cyan-400/60"
                  : highlightAllPaths && relCount > 0
                    ? "border-indigo-400/50"
                    : "border-slate-300/80 dark:border-cyan-300/25",
              dimmed && "opacity-30"
            )
          } satisfies Node;
        });
      });

      setEdges(
        allRelationships.map((rel, index) => {
          const touchesSelected = selectedTable
            ? rel.from_table === selectedTable || rel.to_table === selectedTable
            : false;
          const active = touchesSelected || highlightAllPaths;
          const dimmed = Boolean(selectedTable && !touchesSelected);
          return {
            id: `${rel.from_table}-${rel.from_column}-${rel.to_table}-${index}`,
            source: rel.from_table,
            target: rel.to_table,
            animated: active,
            label: `${rel.from_column} → ${rel.to_column}`,
            markerEnd: { type: MarkerType.ArrowClosed, color: active ? "#22d3ee" : "#64748b" },
            style: {
              stroke: active ? "#22d3ee" : "#64748b",
              strokeWidth: touchesSelected ? 2.6 : active ? 2 : 1.3,
              opacity: dimmed ? 0.16 : 1
            }
          } satisfies Edge;
        })
      );
    },
    [allRelationships, catalogMap, connectedToSelected, degree, highlightAllPaths, searchMatches, selectedTable, setEdges, setNodes, tables]
  );

  useEffect(() => {
    rebuildGraph(layoutMode, false);
  }, [rebuildGraph, layoutMode]);

  const handleAutoLayout = () => {
    const nextMode: LayoutMode = layoutMode === "grid" ? "radial" : "grid";
    setLayoutMode(nextMode);
    rebuildGraph(nextMode, true);
    window.requestAnimationFrame(() => {
      fitView({ padding: 0.18, duration: 350 });
    });
  };

  const selectedCatalogTable = selectedTable ? catalogMap.get(selectedTable) : undefined;
  const selectedRelationships = useMemo(
    () =>
      selectedTable
        ? allRelationships.filter((rel) => rel.from_table === selectedTable || rel.to_table === selectedTable)
        : [],
    [allRelationships, selectedTable]
  );

  return (
    <Card className="flex h-[calc(100dvh-12.5rem)] min-h-[540px] flex-col overflow-hidden">
      <CardHeader className="flex shrink-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-cyan-500 dark:text-cyan-300" />
            Interactive Relationship Graph
          </CardTitle>
          <Badge tone="cyan">{tables.length} tables</Badge>
          <Badge tone="indigo">{allRelationships.length} joins</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter tables..."
              aria-label="Filter graph tables"
              className="h-8 pl-8 pr-7 text-xs"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Clear table filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <Button variant="outline" className="h-8 px-3 text-xs" onClick={handleAutoLayout}>
            <LayoutGrid className="h-3.5 w-3.5" />
            Auto layout ({layoutMode === "grid" ? "Radial" : "Grid"})
          </Button>
          <Button
            variant={highlightAllPaths ? "primary" : "outline"}
            className="h-8 px-3 text-xs"
            aria-pressed={highlightAllPaths}
            onClick={() => setHighlightAllPaths((prev) => !prev)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Highlight join paths
          </Button>
          <Button
            variant="outline"
            className="h-8 px-2.5 text-xs"
            onClick={() => fitView({ padding: 0.18, duration: 300 })}
            title="Fit graph to view"
            aria-label="Fit graph to view"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="relative min-h-0 flex-1 p-0">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={(_event, node) => setSelectedTable((curr) => (curr === node.id ? null : node.id))}
          onPaneClick={() => setSelectedTable(null)}
          fitView
          minZoom={0.2}
          maxZoom={1.8}
          className="bg-slate-100/60 dark:bg-slate-950/35"
        >
          <Background color="rgba(148,163,184,.2)" gap={22} />
          <MiniMap nodeColor="#22d3ee" maskColor="rgba(15,23,42,.45)" pannable zoomable />
          <Controls className="overflow-hidden rounded-md border border-slate-200/80 bg-white/95 text-slate-950 dark:border-white/10 dark:bg-slate-950/90 dark:text-white" />
        </ReactFlow>

        {selectedTable ? (
          <aside className="absolute right-3 top-3 z-20 flex max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-cyan-300/25 dark:bg-slate-950/95">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 p-3.5 dark:border-white/10">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-300" />
                  <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-white">{selectedTable}</h3>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {selectedCatalogTable?.purpose ?? "Selected table in the relationship graph."}
                </p>
              </div>
              <Button variant="ghost" className="h-7 w-7 shrink-0 px-0" onClick={() => setSelectedTable(null)} aria-label="Close table inspector">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-xs scrollbar-thin">
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wide text-slate-500">
                  <Columns3 className="h-3.5 w-3.5" />
                  Columns ({selectedCatalogTable?.columns.length ?? 0})
                </div>
                <div className="space-y-1.5">
                  {(selectedCatalogTable?.columns ?? []).slice(0, 14).map((col) => (
                    <div key={col.name} className="flex items-center justify-between gap-2 rounded-md border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.04]">
                      <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-slate-900 dark:text-slate-100">
                        {col.name}
                        {col.is_pk ? <Badge tone="emerald" className="h-4 px-1 text-[10px]">PK</Badge> : null}
                        {col.is_fk ? <Badge tone="indigo" className="h-4 px-1 text-[10px]">FK</Badge> : null}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-500">{col.data_type}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wide text-slate-500">
                  <GitBranch className="h-3.5 w-3.5" />
                  Direct joins ({selectedRelationships.length})
                </div>
                <div className="space-y-1.5">
                  {selectedRelationships.map((rel, idx) => (
                    <button
                      key={`${rel.from_table}-${rel.to_table}-${idx}`}
                      type="button"
                      onClick={() => setSelectedTable(rel.from_table === selectedTable ? rel.to_table : rel.from_table)}
                      className="block w-full rounded-md border border-cyan-300/20 bg-cyan-500/10 px-2.5 py-1.5 text-left text-cyan-800 transition hover:bg-cyan-500/20 dark:text-cyan-100"
                    >
                      {rel.from_table}.{rel.from_column} → {rel.to_table}.{rel.to_column}
                    </button>
                  ))}
                  {!selectedRelationships.length ? (
                    <div className="text-slate-500">No direct relationships found.</div>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="flex gap-2 border-t border-slate-200/80 p-3 dark:border-white/10">
              <Link
                href={`/schema-explorer?table=${encodeURIComponent(selectedTable)}` as Route}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Database className="h-3.5 w-3.5" />
                Explorer
              </Link>
              <Link
                href={`/copilot?q=${encodeURIComponent(`Show summary metrics for ${selectedTable.replaceAll("_", " ")}`)}` as Route}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-400 px-2.5 text-xs font-semibold text-slate-950 transition hover:brightness-110"
              >
                <Bot className="h-3.5 w-3.5" />
                Ask Copilot
              </Link>
            </div>
          </aside>
        ) : (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-xs text-slate-600 shadow backdrop-blur dark:border-white/10 dark:bg-slate-950/85 dark:text-slate-300">
            Click any table node to inspect columns &amp; highlight joins · Drag nodes to rearrange
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SchemaGraphView() {
  return (
    <ReactFlowProvider>
      <SchemaGraphCanvas />
    </ReactFlowProvider>
  );
}
