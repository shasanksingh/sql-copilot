"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type BrandMarkSize = "sm" | "md" | "lg";

const sizeClasses: Record<BrandMarkSize, string> = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11"
};

/** Custom SQL Copilot geometric mark matching app/icon.svg. */
export function BrandMark({
  size = "md",
  className
}: {
  size?: BrandMarkSize;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const bgId = `bm-bg-${uid}`;
  const brandId = `bm-brand-${uid}`;
  const edgeId = `bm-edge-${uid}`;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl shadow-[0_8px_22px_rgba(34,211,238,0.22)] ring-1 ring-cyan-400/20",
        sizeClasses[size],
        className
      )}
    >
      <svg viewBox="0 0 64 64" fill="none" className="h-full w-full rounded-[inherit]">
        <defs>
          <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0b152d" />
            <stop offset="1" stopColor="#050914" />
          </linearGradient>
          <linearGradient id={brandId} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#22d3ee" />
            <stop offset="0.52" stopColor="#38bdf8" />
            <stop offset="1" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id={edgeId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#67e8f9" stopOpacity="0.72" />
            <stop offset="1" stopColor="#818cf8" stopOpacity="0.48" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} stroke={`url(#${edgeId})`} strokeWidth="2.5" />
        <ellipse cx="29" cy="20" rx="14" ry="6" stroke={`url(#${brandId})`} strokeWidth="4.2" />
        <path
          d="M15 20v12c0 3.314 6.268 6 14 6 2.95 0 5.688-.39 7.95-1.05"
          stroke={`url(#${brandId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path d="M43 20v8.5" stroke={`url(#${brandId})`} strokeWidth="4.2" strokeLinecap="round" />
        <path
          d="M15 32v12c0 3.314 6.268 6 14 6 3.5 0 6.7-.55 9.15-1.45"
          stroke={`url(#${brandId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M36 33l9 6.5-9 6.5"
          stroke="#ecfeff"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="18" r="3.4" fill="#67e8f9" />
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
          SQL <span className="bg-gradient-to-r from-cyan-500 to-indigo-500 bg-clip-text text-transparent dark:from-cyan-300 dark:to-indigo-300">Copilot</span>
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
