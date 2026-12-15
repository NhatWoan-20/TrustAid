"use client";

import { useTranslations } from "next-intl";
import { truncateAddress } from "@/lib/i18n";

interface HashChipProps {
  value: string;
  label?: string;
  onCopy?: () => void;
  className?: string;
}

export function HashChip({ value, label, onCopy, className }: HashChipProps) {
  const t = useTranslations("common");
  const short = truncateAddress(value, 6, 4);

  return (
    <div
      className={`inline-flex items-center gap-2 rounded border border-rule bg-surface px-3 py-1.5 ${className ?? ""}`}
    >
      {label && (
        <span className="text-[10px] text-ink-muted font-body uppercase tracking-wider">
          {label}
        </span>
      )}
      <span className="font-mono text-sm text-ink tabular-nums truncate max-w-[200px]">
        {short}
      </span>
      <button
        onClick={onCopy}
        aria-label={t("copy")}
        className="p-1 text-ink-muted hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded transition-colors"
        title={t("copy")}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect width="16" height="12" x="8" y="8" rx="2" ry="2" />
          <path d="M16 8v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8" />
        </svg>
      </button>
    </div>
  );
}
