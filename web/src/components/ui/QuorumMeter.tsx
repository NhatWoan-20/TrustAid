"use client";

import { useTranslations } from "next-intl";

export interface QuorumSigner {
  org: string;
  address: string;
  approved: boolean;
}

export function QuorumMeter({
  signers,
  threshold,
}: {
  signers: QuorumSigner[];
  threshold: number;
}) {
  const t = useTranslations("proposal");
  const approved = signers.filter((s) => s.approved).length;
  const percent = Math.min(100, Math.round((approved / Math.max(signers.length, 1)) * 100));
  const needed = Math.max(0, threshold - approved);

  return (
    <div className="bg-surface border border-rule rounded p-6">
      <div className="flex items-baseline gap-2 mb-4">
        <span className="text-ink font-body font-semibold">{approved}</span>
        <span className="text-ink-muted font-body">/</span>
        <span className="text-accent font-body font-semibold">{threshold}</span>
        <span className="ml-auto text-ink-muted text-sm">
          {t("quorumDesc", { approved, threshold })}
        </span>
      </div>
      <div className="flex gap-2 h-6 mb-4">
        {signers.map((s, i) => {
          const done = i < approved;
          return (
            <div
              key={i}
              className={`flex-1 rounded overflow-hidden border border-rule relative ${
                done ? "bg-[#e8f0ea]" : "bg-[#f3f1ea]"
              }`}
            >
              <div
                className={`absolute top-0 bottom-0 ${
                  done ? "bg-[#2F6B4F]" : "bg-[#D9D2C3]"
                } w-full transition-all duration-500`}
              />
              <span className="absolute -top-6 text-[10px] text-ink-muted font-body text-right w-full pr-1">
                {s.org}
              </span>
            </div>
          );
        })}
      </div>
      {needed > 0 ? (
        <div className="flex items-center gap-2 text-sm text-warn font-body">
          <span className="text-ink">{t("quorumNotMet", { needed })}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm text-verified font-body">
          {t("quorumDesc", { approved, threshold })}
        </div>
      )}
    </div>
  );
}
