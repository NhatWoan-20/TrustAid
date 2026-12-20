"use client";

import { useTranslations } from "next-intl";
import { formatDateVN, truncateAddress } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { HashChip } from "@/components/ui/HashChip";
import { AddressChip } from "@/components/ui/AddressChip";
import { QuorumMeter } from "@/components/ui/QuorumMeter";
import { TimelockCountdown } from "@/components/ui/TimelockCountdown";
import { ProposalTimeline } from "@/components/ui/ProposalTimeline";
import type { TimelineStep } from "@/components/ui/ProposalTimeline";
import { StampBadge } from "@/components/ui/StampBadge";
import Link from "next/link";

interface ProposalViewData {
  id: string;
  pType: number;
  proposer: string;
  createdAt: string;
  eta: string;
  expiresAt: string;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: string;
  evidenceRoot: string;
  metadataURI: string;
  signerSetVersion: string;
  validApprovals: string;
  signers: string[];
}

interface ProposalClientProps {
  data: ProposalViewData | null;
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

const TIER_LABEL: Record<number, string> = {
  1: "Tầng 1",
  2: "Tầng 2",
  3: "Tầng 3",
};

const TIER_THRESHOLD: Record<number, number> = {
  1: 3,
  2: 4,
  3: 5,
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

export function ProposalClient({ data, error }: ProposalClientProps) {
  const t = useTranslations("proposal");
  const ct = useTranslations("common");
  const nt = useTranslations("nav");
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

  if (!data) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-12">{t("listSubtitle")}</p>
        <EmptyState title={t("notFound")} description={et("notFound")} />
      </main>
    );
  }

  const approved = Number(data.validApprovals);
  const threshold = TIER_THRESHOLD[data.tier] ?? 3;
  const signers = data.signers.map((addr, i) => ({
    org: `Tổ chức ${i + 1}`,
    address: addr,
    approved: i < approved,
  }));

  const steps: TimelineStep[] = [
    { label: t("timelineProposed"), status: "done", time: data.createdAt },
    {
      label: "Phê duyệt",
      status: approved > 0 ? "active" : "pending",
    },
    {
      label: t("timelineQueued"),
      status: data.status === 1 ? "active" : "pending",
    },
    {
      label: "Thực thi / giải ngân",
      status: data.status === 2 ? "done" : "pending",
      ...(data.status === 2 ? { time: data.expiresAt } : {}),
    },
  ];

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <Link href="/" className="hover:text-accent transition-colors">
              {nt("home")}
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <Link href="/proposals" className="hover:text-accent transition-colors">
              {t("listTitle")}
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">#{data.id}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">
        {t("title")} #{data.id}
      </h1>
      <p className="text-ink-muted mb-8">{pt(TYPE_LABEL_KEYS[data.pType] ?? "proposal.type")}</p>

      <div className="flex items-center gap-3 mb-8">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-body font-medium ${statusChipClass(data.status)}`}
        >
          {pt(STATUS_LABEL_KEYS[data.status] ?? "proposal.statusPending")}
        </span>
        {data.flagged && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-warn bg-warn/10 text-warn text-xs font-body font-medium">
            Gắn cờ nghi vấn
          </span>
        )}
        <StampBadge verified={data.status === 2} />
      </div>

      {/* Thông tin chính */}
      <section className="grid gap-6 md:grid-cols-3 mb-12">
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("proposer")}</span>
          <div className="mt-2">
            <AddressChip address={data.proposer} />
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("tier")}</span>
          <div className="mt-2 text-ink font-mono tabular-nums">{TIER_LABEL[data.tier] ?? "—"}</div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{ct("date")}</span>
          <div className="mt-2 text-ink font-mono tabular-nums text-sm">
            {formatDateVN(Number(data.createdAt) * 1000)}
          </div>
        </div>
      </section>

      {/* Ngưỡng phê duyệt */}
      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("quorum")}</h2>
        <QuorumMeter signers={signers} threshold={threshold} />
      </section>

      {/* Thời gian chờ */}
      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("eta")}</h2>
        <TimelockCountdown eta={Number(data.eta) * 1000} />
      </section>

      {/* Timeline trạng thái */}
      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("summary")}</h2>
        <ProposalTimeline steps={steps} />
      </section>

      {/* Chứng từ */}
      <section className="mb-12 border border-rule bg-surface rounded overflow-hidden">
        <div className="px-6 py-4 border-b border-rule bg-surface">
          <h2 className="text-20 font-display font-semibold text-ink">{t("evidence")}</h2>
        </div>
        <div className="px-6 py-6 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-ink-muted text-xs font-body mb-2">{t("evidenceRoot")}</p>
            <HashChip value={data.evidenceRoot} label={ct("verifyOnChain")} />
          </div>
          <div>
            <p className="text-ink-muted text-xs font-body mb-2">{t("rootVersion")}</p>
            <span className="font-mono text-sm text-ink tabular-nums truncate md:max-w-[300px] block">
              {data.signerSetVersion}
            </span>
          </div>
        </div>
      </section>

      {/* Danh sách người ký */}
      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("signers")}</h2>
        <div className="border border-rule bg-surface rounded overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-surface">
                <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("id")}</th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("signerOrg")}</th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body">{t("signerAddress")}</th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {signers.map((s, i) => (
                <tr key={i} className="border-b border-rule last:border-none">
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">#{i + 1}</td>
                  <td className="px-4 py-3 text-ink text-sm font-body">{s.org}</td>
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums truncate">
                    {truncateAddress(s.address)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-body font-medium ${
                        s.approved
                          ? "bg-verified/10 text-verified border border-verified/30"
                          : "bg-warn/10 text-warn border border-warn/30"
                      }`}
                    >
                      {s.approved ? ct("verified") : pt("statusPending")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-ink-muted text-sm mt-8">{t("receiptHashDesc")}</p>
    </main>
  );

  function pt(key: string): string {
    return t(key);
  }
}
