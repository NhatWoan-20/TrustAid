"use client";

import { useTranslations } from "next-intl";
import { formatDateVN } from "@/lib/i18n";
import { ChainStatus } from "@/components/ui/ChainStatus";
import { EmptyState } from "@/components/ui/EmptyState";
import { AmountVND } from "@/components/ui/AmountVND";
import Link from "next/link";

interface RecentProposal {
  id: string;
  pType: number;
  status: number;
  createdAt: string;
}

interface HomeData {
  totalDonated: string;
  proposalCount: string;
  recentProposals: RecentProposal[];
  pendingCount: number;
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

function StatTile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border border-rule bg-surface rounded p-6">
      <span className="text-ink-muted text-xs font-body">{label}</span>
      <div className="text-2xl font-mono text-ink tabular-nums mt-1">{value}</div>
    </div>
  );
}

export function HomeClient({ data }: { data: HomeData | null }) {
  const t = useTranslations("home");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const pt = useTranslations("proposal");

  if (!data) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-12">{t("subtitle")}</p>
        <div className="flex items-center gap-2 text-xs text-ink-muted mb-8">
          <ChainStatus />
        </div>
        <EmptyState title={et("generic")} description={et("chainUnavailable")} />
      </main>
    );
  }

  const executedCount = data.recentProposals.filter((p) => p.status === 2).length;

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
      <p className="text-ink-muted mb-12">{t("subtitle")}</p>

      <div className="flex items-center gap-2 text-xs text-ink-muted mb-8">
        <ChainStatus />
      </div>

      {/* Hero số liệu */}
      <section className="mb-12 grid gap-6 md:grid-cols-4">
        <StatTile
          label={t("totalDonated")}
          value={<AmountVND amount={BigInt(data.totalDonated)} />}
        />
        <StatTile label={t("totalProposals")} value={data.proposalCount} />
        <StatTile label={t("proposalsPending")} value={data.pendingCount} />
        <StatTile label={t("recentProposals")} value={data.recentProposals.length} />
      </section>

      {/* Dòng tiền (Sankey-like): quyên góp → ví quỹ → giải ngân */}
      <section className="mb-12 border border-rule bg-surface rounded p-8">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("moneyFlow")}</h2>
        <div className="flex items-center justify-between gap-4">
          <div className="text-center flex-1">
            <span className="text-ink-muted text-xs font-body block mb-2">{t("source")}</span>
            <div className="text-xl font-mono text-ink tabular-nums">
              <AmountVND amount={BigInt(data.totalDonated)} />
            </div>
          </div>
          <div className="text-ink text-lg font-mono" aria-hidden="true">
            {"›"}
          </div>
          <div className="text-center flex-1">
            <span className="text-ink-muted text-xs font-body block mb-2">{t("destination")}</span>
            <div className="text-xl font-mono text-ink tabular-nums">
              <AmountVND amount={BigInt(data.totalDonated)} />
            </div>
          </div>
          <div className="text-ink text-lg font-mono" aria-hidden="true">
            {"›"}
          </div>
          <div className="text-center flex-1">
            <span className="text-ink-muted text-xs font-body block mb-2">
              {t("amountDisbursed")}
            </span>
            <div className="text-xl font-mono text-ink tabular-nums">{executedCount}</div>
          </div>
        </div>
        <p className="text-ink-muted text-sm mt-4">
          {t("amountDisbursed")}:{" "}
          <span className="font-mono text-ink">{executedCount} đề xuất</span>
        </p>
      </section>

      {/* Đề xuất gần đây */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-22 font-display font-semibold text-ink">{t("recentProposals")}</h2>
          <Link
            href="/proposals"
            className="text-accent text-sm font-body underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
          >
            {ct("viewDetails")}
          </Link>
        </div>

        {data.recentProposals.length === 0 ? (
          <EmptyState title={t("noProposals")} description={ct("noData")} />
        ) : (
          <div className="border border-rule bg-surface rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-surface">
                  <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("id")}</th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("type")}</th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("date")}</th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.recentProposals.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-rule last:border-none transition-colors hover:bg-accent/5"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/proposals/${p.id}`}
                        className="font-mono text-sm tabular-nums text-accent underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                      >
                        #{p.id}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-body">
                      {pt(TYPE_LABEL_KEYS[p.pType] ?? "proposal.type")}
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                      {formatDateVN(Number(p.createdAt) * 1000)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-body font-medium ${statusChipClass(p.status)}`}
                      >
                        {pt(STATUS_LABEL_KEYS[p.status] ?? "proposal.statusPending")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Cảnh báo công khai */}
      <section className="border border-rule bg-warn/10 rounded p-6">
        <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("publicAlerts")}</h3>
        <p className="text-ink-muted text-sm">{t("noAlerts")}</p>
      </section>
    </main>
  );
}
