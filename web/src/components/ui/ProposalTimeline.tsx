"use client";

import { useTranslations } from "next-intl";
import { formatDateVN } from "@/lib/i18n";

export interface TimelineStep {
  label: string;
  status: "pending" | "active" | "done";
  time?: string | Date;
}

export function ProposalTimeline({ steps }: { steps: TimelineStep[] }) {
  const t = useTranslations("proposal");

  return (
    <div className="bg-surface border border-rule rounded p-6 relative">
      <div className="absolute left-3 top-6 bottom-6 w-0.5 bg-rule" />
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        const done = step.status === "done";
        const active = step.status === "active";
        return (
          <div key={i} className="relative pl-12 pb-8 last:pb-0">
            <div
              className={`absolute left-[-4px] top-2 w-3 h-3 rounded-full border-2 ${
                done
                  ? "bg-[#2F6B4F] border-[#2F6B4F]"
                  : active
                    ? "bg-[#B4532A] border-[#B4532A]"
                    : "bg-surface border-[#D9D2C3]"
              }`}
            />
            {!isLast && (
              <div className="absolute left-[-4px] top-7 bottom-[calc(100%+2px)] w-0.5 bg-rule" />
            )}
            <div className="text-sm font-body">
              <span className={`font-semibold ${done || active ? "text-ink" : "text-ink-muted"}`}>
                {step.label}
              </span>
              {step.time && (
                <span className="ml-2 text-[11px] text-ink-muted mono">
                  {formatDateVN(step.time)}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
