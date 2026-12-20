"use client";

import { useTranslations } from "next-intl";
import { formatAmountVND, formatDateVN, truncateAddress } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { AmountVND } from "@/components/ui/AmountVND";
import Link from "next/link";

interface ProposalListItem {
  id: string;
  pType: number;
  proposer: string;
  createdAt: string;
  expiresAt: string;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: string;
  evidenceRoot: string;
  validApprovals: string;
}

interface ProposalsClientProps {
  data: ProposalListItem[] | null;
  error?: string;
}

const TYPE_LABEL_KEYS: Record<number, string> = {
  0: "typeDisburse",
  1: "typeSetRegistryRoot",
  2: "typeAddSigner",
  3: "typeRemoveSigner",
  4: "typeSetThresholdTable",
  5: "typeSetLimits",
  6: "typeSetGuardian",
  7: "typeUnpause",
  8: "typeSweep",
};

const STATUS_LABEL_KEYS: Record<number, string> = {
  0: "statusPending",
  1: "statusQueued",
  2: "statusExecuted",
  3: "statusCancelled",
  4: "statusExpired",
  5: "statusVetoed",
};

function statusChipClass(status: number): string {
  switch (status) {
    case 2:
      return "bg-verified/10 text-verified border border-verified/30";
    case 3:
    case 4:
    case 5:
      return "bg-danger/10 text-danger border border-danger/30";
    default:
      return "bg-warn/10 text-warn border border-warn/30";
  }
}

export function ProposalsClient({ data, error }: ProposalsClientProps) {
  const t = useTranslations("proposal");
  const ct = useTranslations("common");
  const et = useTranslations("errors");

  if (error) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <ErrorState
          title={et("generic")}
          description={error === "chainUnavailable" ? et("chainUnavailable") : et("generic")}
        />
      </main>
    );
  }

  if (!data || data.length === 0) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("listTitle")}</h1>
        <p className="text-ink-muted mb-12">{t("listSubtitle")}</p>
        <EmptyState title={t("noProposals")} description={ct("noData")} />
      </main>
    );
  }

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("listTitle")}</h1>
      <p className="text-ink-muted mb-12">{t("listSubtitle")}</p>

      <div className="border border-rule bg-surface rounded overflow-hidden mb-12">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-rule bg-surface">
              <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("id")}</th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("type")}</th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("proposer")}</th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body text-right">
                {t("amount")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("status")}</th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("date")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {data.map((item) => (
              <tr
                key={item.id}
                className="border-b border-rule last:border-none transition-colors hover:bg-accent/5"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/proposals/${item.id}`}
                    className="font-mono text-sm tabular-nums text-accent underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                  >
                    #{item.id}
                  </Link>
                </td>
                <td className="px-4 py-3 text-ink text-sm font-body">
                  {pt(TYPE_LABEL_KEYS[item.pType] ?? "proposal.type")}
                </td>
                <td className="px-4 py-3 text-ink text-sm font-body">
                  {truncateAddress(item.proposer)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-ink">—</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-body font-medium ${statusChipClass(item.status)}`}
                  >
                    {pt(STATUS_LABEL_KEYS[item.status] ?? "proposal.statusPending")}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                  {formatDateVN(Number(item.createdAt) * 1000)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );

  function pt(key: string): string {
    return t(key);
  }
}
