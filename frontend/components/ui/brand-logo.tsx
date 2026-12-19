"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type BrandMarkSize = "sm" | "md" | "lg";

const sizeClasses: Record<BrandMarkSize, string> = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11"
};

/** Custom SQL Copilot geometric mark matching app/icon.svg & public/favicon.svg. */
export function BrandMark({
  size = "md",
  className
}: {
  size?: BrandMarkSize;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const bgId = `bm-bg-${uid}`;
  const innerId = `bm-inner-${uid}`;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl shadow-[0_8px_22px_rgba(56,189,248,0.28)]",
        sizeClasses[size],
        className
      )}
    >
      <svg viewBox="0 0 64 64" fill="none" className="h-full w-full rounded-[inherit]">
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#06b6d4" />
            <stop offset="0.52" stopColor="#3b82f6" />
            <stop offset="1" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id={innerId} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0f172a" />
            <stop offset="1" stopColor="#020617" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="18" fill={`url(#${bgId})`} />
        <rect x="8" y="8" width="48" height="48" rx="13" fill={`url(#${innerId})`} />
        <path
          d="M19 22l12 10-12 10"
          stroke="#38bdf8"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M34 42h12" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="44" cy="22" r="4.5" fill="#67e8f9" />
      </svg>
    </span>
  );
}

export function BrandLogo({
  subtitle = "Data query studio",
  inverted = false,
  size = "md"
}: {
  subtitle?: string;
  inverted?: boolean;
  size?: BrandMarkSize;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <BrandMark size={size} />
      <div className="min-w-0">
        <div
          className={cn(
            "truncate text-sm font-bold leading-tight tracking-tight",
            inverted ? "text-white" : "text-slate-950 dark:text-white"
          )}
        >
          SQL{" "}
          <span className="bg-gradient-to-r from-cyan-500 to-indigo-500 bg-clip-text text-transparent dark:from-cyan-300 dark:to-indigo-300">
            Copilot
          </span>
        </div>
        <div
          className={cn(
            "truncate text-[11px] leading-tight",
            inverted ? "text-slate-400" : "text-slate-500 dark:text-slate-400"
          )}
        >
          {subtitle}
        </div>
      </div>
    </div>
  );
}
