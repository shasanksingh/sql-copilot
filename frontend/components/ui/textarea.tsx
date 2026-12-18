import type React from "react";
import { cn } from "@/lib/utils";

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full resize-none rounded-xl border border-slate-200/80 bg-white/[0.9] p-3.5 font-mono text-sm text-slate-950 shadow-inner outline-none transition placeholder:text-slate-500 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-300/15 dark:border-white/10 dark:bg-slate-950/70 dark:text-white dark:focus:border-cyan-300/45",
        props.className
      )}
    />
  );
}