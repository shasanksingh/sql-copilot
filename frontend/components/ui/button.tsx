import type React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "subtle" | "danger";
};

export function Button({ className, variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-400/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
        variant === "primary" &&
          "relative overflow-hidden bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 text-slate-950 shadow-[0_8px_24px_rgba(14,165,233,0.28),inset_0_1px_0_rgba(255,255,255,0.55)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(56,189,248,0.38),inset_0_1px_0_rgba(255,255,255,0.65)] hover:brightness-105 active:translate-y-0",
        variant === "outline" &&
          "border border-slate-200/90 bg-white/85 text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.04)] backdrop-blur-sm hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-gradient-to-r hover:from-cyan-50/90 hover:to-indigo-50/70 hover:text-slate-950 hover:shadow-[0_6px_16px_rgba(14,165,233,0.12)] active:translate-y-0 dark:border-white/15 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-cyan-300/40 dark:hover:from-cyan-400/15 dark:hover:to-indigo-400/15 dark:hover:text-white",
        variant === "subtle" &&
          "border border-cyan-300/30 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 text-cyan-800 hover:border-cyan-400/50 hover:from-cyan-500/20 hover:to-indigo-500/20 dark:text-cyan-100",
        variant === "ghost" &&
          "text-slate-600 hover:bg-slate-900/[0.06] hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white",
        variant === "danger" &&
          "border border-rose-300/40 bg-gradient-to-r from-rose-500/15 to-amber-500/10 text-rose-700 hover:border-rose-400/60 hover:from-rose-500/25 hover:to-amber-500/20 dark:text-rose-200",
        className
      )}
      {...props}
    />
  );
}
