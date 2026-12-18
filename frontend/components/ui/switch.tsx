"use client";

import type React from "react";
import { cn } from "@/lib/utils";

type SwitchProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

export function Switch({ checked, onCheckedChange, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-300/30 disabled:cursor-not-allowed disabled:opacity-60",
        checked
          ? "border-cyan-500/40 bg-cyan-500 dark:border-cyan-300/40 dark:bg-cyan-300"
          : "border-slate-300 bg-slate-200 dark:border-white/15 dark:bg-white/15",
        className
      )}
      onClick={() => !props.disabled && onCheckedChange?.(!checked)}
      {...props}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-all",
          "h-[18px] w-[18px]",
          checked ? "left-[22px] dark:bg-slate-950" : "left-0.5"
        )}
      />
    </button>
  );
}
