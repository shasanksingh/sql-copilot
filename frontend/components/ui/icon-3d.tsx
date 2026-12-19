import type { ComponentType, SVGProps } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type IconComponent = LucideIcon | ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;

export type Icon3DTone = "cyan" | "emerald" | "amber" | "indigo" | "rose" | "slate";

const toneClasses: Record<Icon3DTone, { face: string; glow: string; rim: string; icon: string }> = {
  cyan: {
    face: "from-cyan-300 via-sky-400 to-indigo-500",
    glow: "shadow-[0_6px_18px_rgba(34,211,238,0.32)]",
    rim: "border-white/75 dark:border-cyan-100/50",
    icon: "text-slate-950"
  },
  emerald: {
    face: "from-emerald-300 via-teal-400 to-cyan-600",
    glow: "shadow-[0_6px_18px_rgba(16,185,129,0.28)]",
    rim: "border-white/75 dark:border-emerald-100/50",
    icon: "text-slate-950"
  },
  amber: {
    face: "from-amber-200 via-orange-400 to-rose-500",
    glow: "shadow-[0_6px_18px_rgba(251,191,36,0.28)]",
    rim: "border-white/75 dark:border-amber-100/50",
    icon: "text-slate-950"
  },
  indigo: {
    face: "from-indigo-300 via-violet-400 to-fuchsia-600",
    glow: "shadow-[0_6px_18px_rgba(129,140,248,0.30)]",
    rim: "border-white/75 dark:border-indigo-100/50",
    icon: "text-slate-950"
  },
  rose: {
    face: "from-rose-300 via-pink-400 to-red-600",
    glow: "shadow-[0_6px_18px_rgba(244,63,94,0.28)]",
    rim: "border-white/75 dark:border-rose-100/50",
    icon: "text-slate-950"
  },
  slate: {
    face: "from-slate-200 via-slate-300 to-slate-400 dark:from-slate-600 dark:via-slate-700 dark:to-slate-800",
    glow: "shadow-[0_4px_12px_rgba(15,23,42,0.16)]",
    rim: "border-white/80 dark:border-white/20",
    icon: "text-slate-800 dark:text-slate-100"
  }
};

const sizes = {
  xs: { box: "h-7 w-7 rounded-lg", icon: "h-3.5 w-3.5" },
  sm: { box: "h-8 w-8 rounded-lg", icon: "h-4 w-4" },
  md: { box: "h-10 w-10 rounded-xl", icon: "h-5 w-5" },
  lg: { box: "h-12 w-12 rounded-2xl", icon: "h-6 w-6" },
  xl: { box: "h-14 w-14 rounded-2xl", icon: "h-7 w-7" }
};

export function Icon3D({
  icon: Icon,
  tone = "cyan",
  size = "md",
  className
}: {
  icon: IconComponent;
  tone?: Icon3DTone;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const palette = toneClasses[tone];
  const dimensions = sizes[size];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden border bg-gradient-to-br transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105",
        dimensions.box,
        palette.face,
        palette.glow,
        palette.rim,
        className
      )}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/45 to-transparent" />
      <Icon className={cn(dimensions.icon, palette.icon, "relative drop-shadow-[0_1px_0_rgba(255,255,255,0.4)]")} strokeWidth={2.25} />
    </span>
  );
}
