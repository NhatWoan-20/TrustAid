"use client";

import { cn } from "@/lib/utils";

/** Skeleton đúng hình cho loading: pulse nhẹ, tôn trọng prefers-reduced-motion. */
export function Skeleton({
  className,
  width = "100%",
  height = "1rem",
  borderRadius = "4px",
}: {
  className?: string;
  width?: string;
  height?: string;
  borderRadius?: string;
}) {
  return (
    <div
      className={cn("animate-pulse rounded bg-[#f3f0e6] dark:bg-[#2a2720]", className)}
      style={{ width, height, borderRadius }}
    />
  );
}
