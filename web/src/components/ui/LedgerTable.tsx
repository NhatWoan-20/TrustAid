"use client";

import { useTranslations } from "next-intl";
import { formatAmountVND } from "@/lib/i18n";

export interface LedgerRow {
  date: string;
  description: string;
  category: string;
  amount: bigint | string;
  status: "pending" | "verified" | "executed" | "rejected";
  txHash?: string;
}

const STATUS_LABEL: Record<string, { ns: "common" | "proposal"; key: string }> = {
  pending: { ns: "proposal", key: "statusPending" },
  verified: { ns: "common", key: "verified" },
  executed: { ns: "proposal", key: "statusExecuted" },
  rejected: { ns: "proposal", key: "statusRejected" },
};

const STATUS_COLOR: Record<string, string> = {
  verified: "bg-[#e8f0ea] text-[#2F6B4F] border border-[#5DB48A]/30",
  executed: "bg-[#e8f0ea] text-[#2F6B4F] border border-[#5DB48A]/30",
  pending: "bg-[#fdf6e7] text-[#9A6B00] border border-[#E0B04A]/30",
  rejected: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
};

export function LedgerTable({ rows }: { rows: LedgerRow[] }) {
  const t = useTranslations("common");
  const pt = useTranslations("proposal");

  if (rows.length === 0) {
    return (
      <div className="border border-rule bg-surface p-6 rounded">
        <p className="text-ink-muted">{t("noData")}</p>
      </div>
    );
  }

  return (
    <div className="border border-rule bg-surface rounded overflow-hidden">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-rule bg-surface">
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("date")}
            </th>
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("description")}
            </th>
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("category")}
            </th>
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
              {t("amount")}
            </th>
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("status")}
            </th>
            <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("actions")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {rows.map((row, i) => (
            <tr
              key={row.txHash ?? `${row.description}-${row.amount}-${i}`}
              className={`group border-b border-rule hover:bg-[#f5efe5] last:border-none transition-colors`}
            >
              <td className="px-4 py-3 text-ink text-sm font-body">{row.date}</td>
              <td className="px-4 py-3 text-ink text-sm font-body">{row.description}</td>
              <td className="px-4 py-3 text-ink-muted text-sm font-body">{row.category}</td>
              <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-ink">
                {formatAmountVND(row.amount)}
              </td>
              <td className="px-4 py-3">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-body font-medium ${
                    STATUS_COLOR[row.status] ?? STATUS_COLOR.pending
                  }`}
                >
                  {(() => {
                    const label = STATUS_LABEL[row.status] as {
                      ns: "common" | "proposal";
                      key: string;
                    };
                    return label.ns === "proposal" ? pt(label.key) : t(label.key);
                  })()}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                {row.txHash ? (
                  <button
                    className="text-accent text-xs font-body underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                    onClick={() => {
                      void navigator.clipboard.writeText(String(row.txHash));
                    }}
                  >
                    {t("copy")}
                  </button>
                ) : (
                  <span className="text-ink-muted text-xs">{t("unknown")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
