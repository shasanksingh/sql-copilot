"use client";

import Link from "next/link";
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
  type Node
} from "reactflow";
import { Braces, LayoutGrid, Maximize2 } from "lucide-react";
import { CopilotIcon } from "@/components/ui/copilot-icon";
import { AppShell } from "@/components/app-shell/app-shell";
import { PageHeader } from "@/components/app-shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCopilotStore } from "@/features/store/use-copilot-store";
import type { CopilotResponse } from "@/features/api/types";
import { cn } from "@/lib/utils";

type PlannerStep = {
  id: string;
  label: string;
  key: string;
  detail: string;
};

function PlannerWorkspace() {
  const { fitView } = useReactFlow();
  const history = useCopilotStore((state) => state.history);
  const activeResponse = useCopilotStore((state) => state.activeResponse);
  const setActiveResponse = useCopilotStore((state) => state.setActiveResponse);
  const response: CopilotResponse | undefined = activeResponse ?? history.at(-1);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  const plannerSteps = useMemo<PlannerStep[]>(() => {
    const insights = response?.insights;
    const selectedTables = insights?.selected_tables ?? [];
    const joinPath = insights?.join_path ?? [];
    const joinSteps =
      joinPath.length > 4
        ? joinPath.map((join, index) => ({
            id: `join-${index}`,
            label: `Join ${index + 1}`,
            key: "join",
            detail: join
          }))
        : [
            {
              id: "joins",
              label: "Join Graph",
              key: "join",
              detail: joinPath.length ? joinPath.join(" · ") : `${joinPath.length} edges`
            }
          ];
    return [
      { id: "intent", label: "Intent", key: "intent", detail: insights?.query_type ?? "Waiting" },
      {
        id: "entities",
        label: "Entities",
        key: "entity",
        detail: `${(insights?.entities?.["canonical_terms"] as string[] | undefined)?.length ?? 0} terms`
      },
      {
        id: "business",
        label: "Business Rules",
        key: "semantic",
        detail: `${(insights?.entities?.["measures"] as string[] | undefined)?.length ?? 0} measures`
      },
      { id: "tables", label: "Tables", key: "column", detail: selectedTables.join(", ") || "No tables" },
      ...joinSteps,
      {
        id: "aggregations",
        label: "Aggregations",
        key: "aggregation",
        detail: `${(insights?.plan?.["aggregations"] as unknown[] | undefined)?.length ?? 0} planned`
      },
      {
        id: "filters",
        label: "Filters",
        key: "semantic",
        detail: `${(insights?.plan?.["filters"] as unknown[] | undefined)?.length ?? 0} planned`
      },
      { id: "plan", label: "Query Plan", key: "planner_confidence", detail: insights?.query_complexity ?? "SIMPLE" },
      { id: "sql", label: "SQL", key: "validation", detail: insights?.valid ? "Validated" : "Not validated" },
      { id: "confidence", label: "Confidence", key: "system_confidence", detail: insights?.confidence_band ?? "LOW" }
    ];
  }, [response]);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const buildLayout = useCallback(
    (resetPositions = false) => {
      const columns = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(plannerSteps.length))));
      setNodes((current) => {
        const existingPos = new Map(current.map((n) => [n.id, n.position]));
        return plannerSteps.map((step, index) => {
          const evidence = response?.insights.confidence_evidence?.find((item) => item.key === step.key);
          const score =
            typeof evidence?.score === "number"
              ? evidence.score
              : response?.insights.confidence_breakdown?.[step.key] ?? 0;
          const applicable = evidence?.applicable ?? Boolean(response);
          const column = index % columns;
          const row = Math.floor(index / columns);
          const defaultPos = { x: column * 255, y: row * 165 + 40 };
          const isSelected = selectedStepId === step.id;

          return {
            id: step.id,
            position: resetPositions ? defaultPos : existingPos.get(step.id) ?? defaultPos,
            data: {
              label: (
                <div className="min-w-40 text-left">
                  <div className="mb-2 h-1 rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Stage {index + 1}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-950 dark:text-white">{step.label}</div>
                  <div className="mt-1 max-w-44 truncate text-xs text-slate-600 dark:text-slate-400">{step.detail}</div>
                  <Badge
                    tone={!applicable ? "slate" : score >= 70 ? "emerald" : score > 0 ? "amber" : "slate"}
                    className="mt-2 h-6"
                  >
                    {!applicable ? "N/A" : `${Math.round(score)}%`}
                  </Badge>
                </div>
              )
            },
            className: cn(
              "rounded-2xl border p-3.5 shadow-lg transition-all cursor-grab active:cursor-grabbing",
              "bg-white/95 dark:bg-slate-950/95",
              isSelected
                ? "border-cyan-400 ring-2 ring-cyan-400/50 shadow-[0_0_24px_rgba(34,211,238,0.28)]"
                : "border-slate-300/80 hover:border-cyan-400/50 dark:border-white/15"
            )
          } satisfies Node;
        });
      });

      setEdges(
        plannerSteps.slice(0, -1).map((step, index) => ({
          id: `${step.id}-${plannerSteps[index + 1].id}`,
          source: step.id,
          target: plannerSteps[index + 1].id,
          type: "smoothstep",
          animated: Boolean(response),
          markerEnd: { type: MarkerType.ArrowClosed, color: "#22d3ee" },
          style: { stroke: "#22d3ee", strokeWidth: 2 }
        }))
      );
    },
    [plannerSteps, response, selectedStepId, setEdges, setNodes]
  );

  useEffect(() => {
    buildLayout(false);
  }, [buildLayout]);

  const selectedStep = plannerSteps.find((step) => step.id === selectedStepId) ?? plannerSteps[0];
  const selectedEvidence = response?.insights.confidence_evidence?.find((item) => item.key === selectedStep?.key);

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2">
              <Braces className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />
              Execution Pipeline Graph
            </CardTitle>
            {response ? (
              <Badge tone={response.insights.valid ? "emerald" : "amber"}>
                {response.insights.confidence}% confidence
              </Badge>
            ) : (
              <Badge tone="slate">No active query</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {history.length > 0 ? (
              <select
                aria-label="Select Copilot query"
                value={response?.query ?? ""}
                onChange={(event) => {
                  const found = history.find((item) => item.query === event.target.value);
                  if (found) setActiveResponse(found);
                }}
                className="h-8 max-w-64 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-cyan-400 dark:border-white/15 dark:bg-slate-950 dark:text-slate-100"
              >
                {history
                  .slice()
                  .reverse()
                  .map((item, idx) => (
                    <option key={`${idx}-${item.query}`} value={item.query}>
                      {item.query}
                    </option>
                  ))}
              </select>
            ) : null}
            <Button
              variant="outline"
              className="h-8 px-3 text-xs"
              onClick={() => {
                buildLayout(true);
                window.requestAnimationFrame(() => fitView({ padding: 0.18, duration: 350 }));
              }}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Reset layout
            </Button>
            <Button
              variant="outline"
              className="h-8 px-2.5 text-xs"
              onClick={() => fitView({ padding: 0.18, duration: 300 })}
              aria-label="Fit planner graph"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
            <Link
              href="/copilot"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-400 px-3 text-xs font-semibold text-slate-950 transition hover:brightness-110"
            >
              <CopilotIcon className="h-3.5 w-3.5" />
              {response ? "New query" : "Open SQL Copilot"}
            </Link>
          </div>
        </CardHeader>
        <CardContent className="grid gap-0 p-0 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="h-[540px] border-b border-slate-200/80 xl:border-b-0 xl:border-r dark:border-white/10">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_event, node) => setSelectedStepId(node.id)}
              fitView
              minZoom={0.35}
              maxZoom={1.5}
              nodesDraggable
              className="bg-slate-100/60 dark:bg-slate-950/35"
            >
              <Background color="rgba(148,163,184,.2)" gap={22} />
              <MiniMap nodeColor="#22d3ee" maskColor="rgba(15,23,42,.45)" pannable zoomable />
              <Controls />
            </ReactFlow>
          </div>
          <aside className="flex flex-col justify-between gap-4 p-4">
            <div className="space-y-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-300">
                  Stage Inspector
                </div>
                <h3 className="mt-1 text-base font-semibold text-slate-950 dark:text-white">
                  {selectedStep?.label ?? "Stage"}
                </h3>
                <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">
                  {selectedStep?.detail}
                </p>
              </div>
              {selectedEvidence ? (
                <div className="space-y-2 rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 text-xs dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Evidence status</span>
                    <Badge tone={selectedEvidence.status === "passed" ? "emerald" : "amber"}>
                      {selectedEvidence.status}
                    </Badge>
                  </div>
                  {selectedEvidence.note ? (
                    <p className="text-slate-600 dark:text-slate-300">{selectedEvidence.note}</p>
                  ) : null}
                  {selectedEvidence.matched?.length ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {selectedEvidence.matched.map((item) => (
                        <Badge key={item} tone="cyan" className="h-6">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-white/15">
                  {response
                    ? "Click any stage node on the left to inspect its plan signals and evidence."
                    : "Run a natural-language query in SQL Copilot to populate live planning stages."}
                </div>
              )}
              {response?.query ? (
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Active question</div>
                  <div className="mt-1 font-medium text-slate-900 dark:text-slate-100">{response.query}</div>
                </div>
              ) : null}
            </div>
            <div className="text-xs text-slate-500">
              Drag stage nodes to reorganize the pipeline or select a previous query above.
            </div>
          </aside>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Planner Payload</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="overflow-auto rounded-md bg-slate-950/80 p-4 text-sm text-cyan-100 scrollbar-thin">
            {JSON.stringify(response?.insights.plan ?? { status: "Run a copilot query to inspect the plan." }, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </>
  );
}

export default function PlannerPage() {
  return (
    <AppShell>
      <PageHeader
        title="Query Planner"
        description="Visual representation of table selection, joins, filters, aggregations, and final plan confidence."
      />
      <ReactFlowProvider>
        <PlannerWorkspace />
      </ReactFlowProvider>
    </AppShell>
  );
}
