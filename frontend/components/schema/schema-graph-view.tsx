"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import type { Route } from "next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps
} from "reactflow";
import {
  Columns3,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  LayoutGrid,
  Link2,
  Maximize2,
  Search,
  Sparkles,
  X
} from "lucide-react";
import { getRelationships, getSchemaCatalog } from "@/features/api/client";
import type { SchemaCatalogColumn, SchemaCatalogTable, SchemaRelationship } from "@/features/api/types";
import { fallbackRelationships, schemaTables } from "@/features/demo/demo-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CopilotIcon } from "@/components/ui/copilot-icon";
import { cn } from "@/lib/utils";

type LayoutMode = "grid" | "radial";

type TableNodeData = {
  table: string;
  domain: string;
  colCount: number;
  relCount: number;
  previewColumns: SchemaCatalogColumn[];
  selected: boolean;
  neighbor: boolean;
  highlighted: boolean;
  dimmed: boolean;
};

function domainGradient(domain: string) {
  const key = domain.toLowerCase();
  if (key.includes("finance") || key.includes("billing") || key.includes("invoice")) {
    return "from-emerald-500/20 via-teal-500/15 to-cyan-500/15 border-emerald-400/25";
  }
  if (key.includes("associate") || key.includes("workforce") || key.includes("hr") || key.includes("people")) {
    return "from-indigo-500/22 via-violet-500/15 to-fuchsia-500/12 border-indigo-400/25";
  }
  if (key.includes("delivery") || key.includes("project") || key.includes("task")) {
    return "from-amber-500/20 via-orange-500/12 to-rose-500/12 border-amber-400/25";
  }
  return "from-cyan-500/20 via-sky-500/15 to-indigo-500/15 border-cyan-400/25";
}

function TableNode({ data }: NodeProps<TableNodeData>) {
  const extraCols = Math.max(0, data.colCount - data.previewColumns.length);
  return (
    <div
      className={cn(
        "group relative w-[224px] overflow-hidden rounded-2xl border bg-white/95 text-left shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur-md transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_16px_38px_rgba(34,211,238,0.2)] dark:bg-slate-950/95 dark:shadow-[0_14px_34px_rgba(2,6,23,0.52)]",
        data.selected
          ? "scale-[1.03] border-cyan-400 ring-2 ring-cyan-400/60 shadow-[0_0_32px_rgba(34,211,238,0.4)]"
          : data.neighbor
            ? "border-cyan-400/60 ring-1 ring-cyan-400/35 shadow-[0_0_18px_rgba(34,211,238,0.18)]"
            : data.highlighted
              ? "border-indigo-400/60"
              : "border-slate-300/80 hover:border-cyan-400/60 dark:border-white/15 dark:hover:border-cyan-300/50",
        data.dimmed && "opacity-25 saturate-50"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-cyan-400 shadow dark:!border-slate-950"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-indigo-400 shadow dark:!border-slate-950"
      />
      <div className={cn("flex items-center justify-between gap-2 border-b bg-gradient-to-r px-3 py-2", domainGradient(data.domain))}>
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/80 text-cyan-700 shadow-sm dark:bg-slate-950/75 dark:text-cyan-300">
            <Database className="h-3 w-3" />
          </span>
          <span className="truncate text-xs font-bold tracking-tight text-slate-950 dark:text-white">
            {data.table}
          </span>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-950/70 dark:text-cyan-200">
          {data.selected ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" /> : null}
          {data.colCount}
        </span>
      </div>
      <div className="space-y-1 px-2.5 py-2">
        {data.previewColumns.length ? (
          data.previewColumns.map((col) => (
            <div key={col.name} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex min-w-0 items-center gap-1 truncate font-mono text-slate-800 dark:text-slate-200">
                {col.is_pk ? (
                  <KeyRound className="h-2.5 w-2.5 shrink-0 text-emerald-500 dark:text-emerald-300" />
                ) : col.is_fk ? (
                  <Link2 className="h-2.5 w-2.5 shrink-0 text-indigo-500 dark:text-indigo-300" />
                ) : (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
                )}
                <span className="truncate">{col.name}</span>
              </span>
              <span className="shrink-0 text-[10px] uppercase text-slate-400">
                {col.data_type.replace(/\(.*\)/, "").slice(0, 7)}
              </span>
            </div>
          ))
        ) : (
          <div className="py-1 text-[11px] text-slate-400">No column details loaded</div>
        )}
        {extraCols > 0 ? (
          <div className="pt-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
            +{extraCols} more column{extraCols === 1 ? "" : "s"}
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between border-t border-slate-200/70 bg-slate-50/70 px-3 py-1 text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.025] dark:text-slate-400">
        <span className="truncate">{data.domain}</span>
        <span className="shrink-0 font-semibold">{data.relCount} {data.relCount === 1 ? "join" : "joins"}</span>
      </div>
    </div>
  );
}

const nodeTypes = { tableNode: TableNode };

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
    positions.set(center, { x: 520, y: 340 });
    const outer = sorted.slice(1);
    const radiusX = Math.max(360, outer.length * 32);
    const radiusY = Math.max(270, outer.length * 24);
    outer.forEach((table, idx) => {
      const angle = (idx / outer.length) * Math.PI * 2 - Math.PI / 2;
      positions.set(table, {
        x: Math.round(520 + Math.cos(angle) * radiusX),
        y: Math.round(340 + Math.sin(angle) * radiusY)
      });
    });
    return positions;
  }

  const cols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(Math.max(sorted.length, 1)))));
  sorted.forEach((table, index) => {
    positions.set(table, {
      x: (index % cols) * 310,
      y: Math.floor(index / cols) * 235
    });
  });
  return positions;
}

function SchemaGraphCanvas() {
  const { fitView, setCenter } = useReactFlow();
  const relQuery = useQuery({ queryKey: ["relationships"], queryFn: getRelationships });
  const catalogQuery = useQuery({ queryKey: ["schema-catalog"], queryFn: getSchemaCatalog });

  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState("all");
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [highlightAllPaths, setHighlightAllPaths] = useState(false);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);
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

  const domains = useMemo(() => {
    const set = new Set<string>();
    tables.forEach((t) => set.add(catalogMap.get(t)?.domain ?? "Core"));
    return [...set].sort();
  }, [catalogMap, tables]);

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

  const filterMatches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term && domainFilter === "all") return null;
    return new Set(
      tables.filter((table) => {
        const meta = catalogMap.get(table);
        const domain = meta?.domain ?? "Core";
        if (domainFilter !== "all" && domain !== domainFilter) return false;
        if (!term) return true;
        const colMatch = meta?.columns.some((col) => col.name.toLowerCase().includes(term)) ?? false;
        return table.toLowerCase().includes(term) || domain.toLowerCase().includes(term) || colMatch;
      })
    );
  }, [catalogMap, domainFilter, search, tables]);

  const connectedToSelected = useMemo(() => {
    if (!selectedTable) return new Set<string>();
    const set = new Set<string>([selectedTable]);
    allRelationships.forEach((rel) => {
      if (rel.from_table === selectedTable) set.add(rel.to_table);
      if (rel.to_table === selectedTable) set.add(rel.from_table);
    });
    return set;
  }, [allRelationships, selectedTable]);

  const [nodes, setNodes, onNodesChange] = useNodesState<TableNodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const rebuildGraph = useCallback(
    (mode: LayoutMode, resetPositions = false) => {
      const positions = computePositions(tables, degree, mode);
      setNodes((current) => {
        const existingPos = new Map(current.map((n) => [n.id, n.position]));
        return tables.map((table) => {
          const catalogTable = catalogMap.get(table);
          const demoTable = schemaTables.find((item) => item.name === table);
          const previewColumns: SchemaCatalogColumn[] = catalogTable?.columns.length
            ? catalogTable.columns.slice(0, 4)
            : (demoTable?.columns ?? []).slice(0, 4).map((name) => ({ name, data_type: "TEXT" }));
          const colCount = catalogTable?.columns.length ?? demoTable?.columns.length ?? 0;
          const relCount = degree.get(table) ?? 0;
          const isSelected = selectedTable === table;
          const isNeighbor = selectedTable ? connectedToSelected.has(table) && !isSelected : false;
          const isFilterMatch = filterMatches ? filterMatches.has(table) : true;
          const dimmed = (selectedTable !== null && !isSelected && !isNeighbor) || (filterMatches !== null && !isFilterMatch);

          return {
            id: table,
            type: "tableNode",
            position: resetPositions
              ? (positions.get(table) ?? { x: 0, y: 0 })
              : (existingPos.get(table) ?? positions.get(table) ?? { x: 0, y: 0 }),
            data: {
              table,
              domain: catalogTable?.domain ?? "Core",
              colCount,
              relCount,
              previewColumns,
              selected: isSelected,
              neighbor: isNeighbor,
              highlighted: highlightAllPaths && relCount > 0,
              dimmed
            }
          } satisfies Node<TableNodeData>;
        });
      });

      setEdges(
        allRelationships.map((rel, index) => {
          const touchesSelected = selectedTable
            ? rel.from_table === selectedTable || rel.to_table === selectedTable
            : false;
          const active = touchesSelected || highlightAllPaths;
          const dimmed = Boolean(selectedTable && !touchesSelected);
          const labelVisible = showEdgeLabels || touchesSelected;
          return {
            id: `${rel.from_table}-${rel.from_column}-${rel.to_table}-${index}`,
            source: rel.from_table,
            target: rel.to_table,
            type: "smoothstep",
            animated: active,
            label: labelVisible ? `${rel.from_column} → ${rel.to_column}` : undefined,
            markerEnd: { type: MarkerType.ArrowClosed, color: active ? "#22d3ee" : "#64748b" },
            style: {
              stroke: touchesSelected ? "#22d3ee" : active ? "#38bdf8" : "#64748b",
              strokeWidth: touchesSelected ? 2.6 : active ? 2 : 1.4,
              opacity: dimmed ? 0.14 : active ? 1 : 0.72
            }
          } satisfies Edge;
        })
      );
    },
    [
      allRelationships,
      catalogMap,
      connectedToSelected,
      degree,
      filterMatches,
      highlightAllPaths,
      selectedTable,
      setEdges,
      setNodes,
      showEdgeLabels,
      tables
    ]
  );

  const lastTableSigRef = useRef<string>("");
  const tablesSig = useMemo(() => [...tables].sort().join("|"), [tables]);

  useEffect(() => {
    const schemaChanged = lastTableSigRef.current !== tablesSig;
    lastTableSigRef.current = tablesSig;
    rebuildGraph(layoutMode, schemaChanged);
    if (schemaChanged && tables.length) {
      window.requestAnimationFrame(() => {
        fitView({ padding: 0.16, duration: 300 });
      });
    }
  }, [fitView, layoutMode, rebuildGraph, tables.length, tablesSig]);

  const handleAutoLayout = () => {
    const nextMode: LayoutMode = layoutMode === "grid" ? "radial" : "grid";
    setLayoutMode(nextMode);
    rebuildGraph(nextMode, true);
    window.requestAnimationFrame(() => {
      fitView({ padding: 0.18, duration: 350 });
    });
  };

  const focusTable = (tableId: string) => {
    setSelectedTable(tableId);
    const target = nodes.find((n) => n.id === tableId);
    if (target) {
      setCenter(target.position.x + 112, target.position.y + 80, { zoom: 1.05, duration: 400 });
    }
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
    <Card className="flex h-[78dvh] min-h-[480px] flex-col overflow-hidden md:h-[calc(100dvh-9.25rem)] md:min-h-[560px]">
      <CardHeader className="flex shrink-0 flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-cyan-500 dark:text-cyan-300" />
              Interactive Relationship Graph
            </CardTitle>
            <Badge tone="cyan">{tables.length} tables</Badge>
            <Badge tone="indigo">{allRelationships.length} joins</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter tables..."
                aria-label="Filter graph tables"
                className="h-8 rounded-lg pl-8 pr-7 text-xs"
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
            <Button variant="outline" className="h-8 rounded-lg px-3 text-xs" onClick={handleAutoLayout}>
              <LayoutGrid className="h-3.5 w-3.5" />
              Auto layout ({layoutMode === "grid" ? "Radial" : "Grid"})
            </Button>
            <Button
              variant={highlightAllPaths ? "primary" : "outline"}
              className="h-8 rounded-lg px-3 text-xs"
              aria-pressed={highlightAllPaths}
              onClick={() => setHighlightAllPaths((prev) => !prev)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Highlight join paths
            </Button>
            <Button
              variant={showEdgeLabels ? "subtle" : "outline"}
              className="h-8 rounded-lg px-2.5 text-xs"
              aria-pressed={showEdgeLabels}
              onClick={() => setShowEdgeLabels((prev) => !prev)}
              title="Toggle join column labels"
            >
              {showEdgeLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Labels
            </Button>
            <Button
              variant="outline"
              className="h-8 rounded-lg px-2.5 text-xs"
              onClick={() => fitView({ padding: 0.18, duration: 300 })}
              title="Fit graph to view"
              aria-label="Fit graph to view"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        {domains.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDomainFilter("all")}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                domainFilter === "all"
                  ? "bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 shadow-sm"
                  : "border border-slate-200 bg-white/70 text-slate-600 hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
              )}
            >
              All domains
            </button>
            {domains.map((domain) => (
              <button
                key={domain}
                type="button"
                onClick={() => setDomainFilter(domain)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                  domainFilter === domain
                    ? "bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 shadow-sm"
                    : "border border-slate-200 bg-white/70 text-slate-600 hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                )}
              >
                {domain}
              </button>
            ))}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="relative min-h-0 flex-1 p-0">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={(_event, node) => setSelectedTable((curr) => (curr === node.id ? null : node.id))}
          onPaneClick={() => setSelectedTable(null)}
          fitView
          minZoom={0.2}
          maxZoom={1.8}
          className="bg-slate-100/70 dark:bg-slate-950/40"
        >
          <Background color="rgba(148,163,184,.22)" gap={24} />
          <MiniMap
            nodeColor="#22d3ee"
            maskColor="rgba(2,6,23,.68)"
            pannable
            zoomable
            className="hidden sm:block !overflow-hidden !rounded-xl !border !border-slate-300/80 !bg-white/95 !shadow-lg dark:!border-white/15 dark:!bg-slate-950/90"
          />
          <Controls className="overflow-hidden rounded-lg border border-slate-200/80 bg-white/95 text-slate-950 dark:border-white/10 dark:bg-slate-950/90 dark:text-white" />
        </ReactFlow>

        <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden items-center gap-3 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] text-slate-600 shadow backdrop-blur dark:border-white/10 dark:bg-slate-950/90 dark:text-slate-300 md:flex">
          <span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3 text-emerald-500" />PK</span>
          <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3 text-indigo-500" />FK</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-400" />Selected join</span>
        </div>

        <AnimatePresence>
          {selectedTable ? (
            <motion.aside
              key={selectedTable}
              initial={{ opacity: 0, x: 28, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="absolute right-3 top-3 z-20 flex max-h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-cyan-300/30 dark:bg-slate-950/95 sm:w-80"
            >
            <div className="h-1 bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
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
                  {(selectedCatalogTable?.columns ?? []).slice(0, 16).map((col) => (
                    <div key={col.name} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.04]">
                      <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-slate-900 dark:text-slate-100">
                        {col.is_pk ? <KeyRound className="h-3 w-3 shrink-0 text-emerald-500" /> : col.is_fk ? <Link2 className="h-3 w-3 shrink-0 text-indigo-500" /> : null}
                        <span className="truncate">{col.name}</span>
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
                  {selectedRelationships.map((rel, idx) => {
                    const other = rel.from_table === selectedTable ? rel.to_table : rel.from_table;
                    return (
                      <button
                        key={`${rel.from_table}-${rel.to_table}-${idx}`}
                        type="button"
                        onClick={() => focusTable(other)}
                        className="block w-full rounded-lg border border-cyan-300/25 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 px-2.5 py-1.5 text-left text-cyan-800 transition hover:from-cyan-500/20 hover:to-indigo-500/20 dark:text-cyan-100"
                      >
                        <div className="font-mono text-[11px]">{rel.from_table}.{rel.from_column} → {rel.to_table}.{rel.to_column}</div>
                      </button>
                    );
                  })}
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
                href={`/copilot?q=${encodeURIComponent(`List ${selectedTable.replaceAll("_", " ")}`)}` as Route}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 px-2.5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
              >
                <CopilotIcon className="h-3.5 w-3.5" />
                Ask Copilot
              </Link>
            </div>
            </motion.aside>
          ) : (
            <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 hidden -translate-x-1/2 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-xs text-slate-600 shadow backdrop-blur dark:border-white/10 dark:bg-slate-950/90 dark:text-slate-300 lg:block">
              Click a table card to inspect columns &amp; trace joins · Drag nodes to rearrange
            </div>
          )}
        </AnimatePresence>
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
