"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatDateVN, normalizeSearch, truncateAddress } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { AddressChip } from "@/components/ui/AddressChip";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { ChainStatus } from "@/components/ui/ChainStatus";
import { Skeleton } from "@/components/ui/Skeleton";

const STATUS_LABEL_KEYS: Record<number, string> = {
  0: "statusPending",
  1: "statusQueued",
  2: "statusExecuted",
  3: "statusCancelled",
  4: "statusExpired",
  5: "statusVetoed",
};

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

const STATUS_COLORS: Record<number, string> = {
  0: "bg-[#fdf6e7] text-[#9A6B00] border border-[#E0B04A]/30",
  1: "bg-[#fdf6e7] text-[#9A6B00] border border-[#E0B04A]/30",
  2: "bg-[#e8f0ea] text-[#2F6B4F] border border-[#5DB48A]/30",
  3: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
  4: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
  5: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
};

// Tier → ngưỡng phê duyệt (giống ProposalClient).
function thresholdForTier(tier: number): number {
  return tier === 1 ? 3 : tier === 2 ? 4 : 5;
}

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

export function ProposalsClient({
  data,
  error,
}: {
  data: ProposalListItem[] | null;
  error?: "chainUnavailable";
}) {
  const t = useTranslations("proposal");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const nt = useTranslations("nav");
  const pathname = usePathname();
  const locale = pathname.split("/")[1] ?? "vi";
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={et("generic")}
          description={et("chainUnavailable")}
          onRetry={() => window.location.reload()}
        />
      </Layout>
    );
  }

  if (!data) {
    return (
      <Layout>
        <section className="flex flex-col items-center justify-center h-[400px]">
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="320px" height="24px" className="mb-2" />
          <Skeleton width="200px" height="16px" />
        </section>
      </Layout>
    );
  }

  const query = normalizeSearch(search);
  const filtered = data.filter((item) => {
    if (statusFilter !== "all" && String(item.status) !== statusFilter) {
      return false;
    }
    if (!query) return true;
    const haystack = normalizeSearch(`${item.id} ${item.proposer}`);
    return haystack.includes(query);
  });

  const statusOptions: { value: string; label: string }[] = [
    { value: "all", label: t("filterAll") },
    { value: "0", label: t("statusPending") },
    { value: "1", label: t("statusQueued") },
    { value: "2", label: t("statusExecuted") },
    { value: "3", label: t("statusCancelled") },
    { value: "4", label: t("statusExpired") },
    { value: "5", label: t("statusVetoed") },
  ];

  if (filtered.length === 0) {
    return (
      <Layout>
        <EmptyState
          title={ct("empty")}
          description={t("noProposals")}
          action={<Button onClick={() => window.location.reload()}>{ct("retry")}</Button>}
        />
      </Layout>
    );
  }

  return (
    <Layout>
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <Link href="/">{nt("home")}</Link>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">{t("listTitle")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("listTitle")}</h1>
      <p className="text-ink-muted mb-10">{t("listSubtitle")}</p>

      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center mb-8">
        <ChainStatus />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label className="text-ink-muted text-xs font-body hidden sm:block">{t("status")}</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-rule bg-surface text-ink text-sm font-body rounded px-3 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="relative w-full sm:w-auto max-w-xs">
          <input
            type="search"
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border border-rule bg-surface text-ink text-sm font-body rounded pl-3 pr-9 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent w-full"
          />
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
            aria-label={ct("close")}
          >
            ×
          </button>
        </div>
      </div>

      <div className="border border-rule bg-surface rounded overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-rule bg-surface">
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {t("id")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {t("type")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {ct("address")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {ct("date")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {t("status")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                {t("quorum")}
              </th>
              <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                {ct("actions")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {filtered.map((item) => (
              <tr
                key={item.id}
                className={`group border-b border-rule last:border-none hover:bg-[#f5efe5] transition-colors`}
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
                  {t(TYPE_LABEL_KEYS[item.pType] ?? "proposal.type")}
                </td>
                <td className="px-4 py-3 text-ink-muted text-sm font-body">
                  <AddressChip address={item.proposer} label={t("roleProposer")} />
                </td>
                <td className="px-4 py-3 text-ink text-sm font-body mono">
                  {formatDateVN(Number(item.createdAt) * 1000)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-body font-medium ${STATUS_COLORS[item.status] ?? STATUS_COLORS[0]}`}
                  >
                    {t(STATUS_LABEL_KEYS[item.status] ?? "proposal.statusPending")}
                  </span>
                  {item.flagged && (
                    <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#fbeaea] border border-[#E5736F]/30 text-[#A32D2D] text-xs font-body">
                      {t("flagDesc")}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                  {Number(item.validApprovals)}/{thresholdForTier(item.tier)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/proposals/${item.id}`}
                    className="text-accent text-sm font-body underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                  >
                    {t("viewDetail")}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
