"use client";

import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "default",
  disabled,
  onClick,
  children,
  type = "button",
}: {
  className?: string;
  variant?: "default" | "outline";
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  children: React.ReactNode;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded border px-4 py-2 text-sm font-body transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:pointer-events-none";
  const variants: Record<string, string> = {
    default: "bg-accent text-white border-accent hover:bg-accent/90",
    outline: "bg-surface border-rule text-ink hover:bg-[#f5efe5]",
  };

  return (
    <button
      type={type}
      className={cn(base, variants[variant], className)}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
