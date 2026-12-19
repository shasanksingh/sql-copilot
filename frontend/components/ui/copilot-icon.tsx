import type { SVGProps } from "react";

type CopilotIconProps = SVGProps<SVGSVGElement> & {
  strokeWidth?: number | string;
};

/**
 * Custom SQL Copilot mark (`>_` query chevron + four-point spark) used in place
 * of the generic robot icon across navigation, page headers, and chat chrome.
 */
export function CopilotIcon({
  className,
  strokeWidth = 2.2,
  ...props
}: CopilotIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4.5 8.5 9.5 12.5 4.5 16.5" />
      <path d="M11 16.5h5.5" />
      <path
        d="M18.2 3.2l.75 2.05 2.05.75-2.05.75-.75 2.05-.75-2.05-2.05-.75 2.05-.75z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
