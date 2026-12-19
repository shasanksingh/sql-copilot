"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type React from "react";
import { cn } from "@/lib/utils";

export type WorkflowStage = {
  stage: string;
  title: string;
  detail: string;
  icon: React.ReactNode;
};

/** Interactive step-by-step review flow: click any step to inspect its details. */
export function WorkflowSequence({
  stages,
  selectedStage,
  onSelectStage
}: {
  stages: WorkflowStage[];
  selectedStage?: string;
  onSelectStage?: (stage: string) => void;
}) {
  const [internalExpanded, setInternalExpanded] = useState<string>(stages[0]?.stage ?? "01");
  const isControlled = selectedStage !== undefined && onSelectStage !== undefined;
  const expanded = isControlled ? selectedStage : internalExpanded;

  const toggle = (stage: string) => {
    if (isControlled) {
      onSelectStage(stage);
    } else {
      setInternalExpanded((curr) => (curr === stage ? "" : stage));
    }
  };

  return (
    <ol className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 px-2 py-1 dark:border-white/10 dark:bg-white/[0.03]">
      {stages.map((item, index) => {
        const isOpen = expanded === item.stage;
        return (
          <li key={item.stage} className="relative">
            {index < stages.length - 1 ? (
              <span className="pointer-events-none absolute bottom-0 left-[1.15rem] top-9 w-px bg-gradient-to-b from-cyan-400/50 to-indigo-400/20" />
            ) : null}
            <button
              type="button"
              onClick={() => toggle(item.stage)}
              aria-expanded={isOpen}
              className={cn(
                "grid w-full grid-cols-[1.75rem_minmax(0,1fr)_1rem] items-start gap-2.5 rounded-lg px-1.5 py-2.5 text-left transition",
                isOpen
                  ? "bg-gradient-to-r from-cyan-500/10 to-indigo-500/[0.06]"
                  : "hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04]"
              )}
            >
              <span
                className={cn(
                  "relative z-10 flex h-7 w-7 items-center justify-center rounded-full border transition",
                  isOpen
                    ? "border-cyan-400/60 bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-sm"
                    : "border-cyan-400/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-200"
                )}
                title={`Step ${item.stage}`}
              >
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                  Step {item.stage}
                </span>
                <span className="mt-0.5 block text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </span>
                {isOpen ? (
                  <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-400">
                    {item.detail}
                  </span>
                ) : null}
              </span>
              <span className="mt-1 text-slate-400">
                {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
