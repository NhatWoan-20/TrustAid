"use client";

import { useTranslations } from "next-intl";
import { useAccount, useWalletClient } from "wagmi";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatDateVN } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { AmountVND } from "@/components/ui/AmountVND";
import { AddressChip } from "@/components/ui/AddressChip";
import { HashChip } from "@/components/ui/HashChip";
import { StampBadge } from "@/components/ui/StampBadge";
import { ProposalTimeline, type TimelineStep } from "@/components/ui/ProposalTimeline";
import { QuorumMeter } from "@/components/ui/QuorumMeter";
import { TimelockCountdown } from "@/components/ui/TimelockCountdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ChainStatus } from "@/components/ui/ChainStatus";
import { Button } from "@/components/ui/Button";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

const PROPOSAL_TYPE_LABELS: Record<number, string> = {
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

const STATUS_LABELS: Record<number, string> = {
  0: "statusPending",
  1: "statusQueued",
  2: "statusExecuted",
  3: "statusCancelled",
  4: "statusExpired",
  5: "statusVetoed",
};

const STATUS_COLORS: Record<number, string> = {
  0: "bg-[#fdf6e7] text-[#9A6B00] border border-[#E0B04A]/30",
  1: "bg-[#fdf6e7] text-[#9A6B00] border border-[#E0B04A]/30",
  2: "bg-[#e8f0ea] text-[#2F6B4F] border border-[#5DB48A]/30",
  3: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
  4: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
  5: "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30",
};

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

export function ProposalClient({
  data,
  error,
}: {
  data: ProposalViewData | null;
  error?: "notFound" | "chainUnavailable";
}) {
  const t = useTranslations("proposal");
  const ct = useTranslations("common");
  const nt = useTranslations("nav");
  const { address: userAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  if (error === "notFound") {
    return (
      <Layout>
        <EmptyState
          title={ct("notFound")}
          description={t("notFound")}
          action={<Button onClick={() => (window.location.href = "/")}>{ct("back")}</Button>}
        />
      </Layout>
    );
  }

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={ct("error")}
          description={ct("chainUnavailable")}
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

  const isQueued = data.status === 1;
  const isPending = data.status === 0;
  const isExecuted = data.status === 2;
  const isVetoed = data.status === 5;
  const isExpired = data.status === 4;

  const threshold = data.tier === 1 ? 3 : data.tier === 2 ? 4 : 5;
  const approvedCount = Number(data.validApprovals);
  const needed = Math.max(0, threshold - approvedCount);

  const isSigner = userAddress
    ? data.signers.some((s) => s.toLowerCase() === userAddress.toLowerCase())
    : false;
  const isProposer = userAddress
    ? userAddress.toLowerCase() === data.proposer.toLowerCase()
    : false;

  const canWrite = isSigner && isPending && !!walletClient;
  const canVeto = isQueued && !!walletClient;
  const canFlag = isQueued && !data.flagged && !!walletClient;

  const typeLabelKey = PROPOSAL_TYPE_LABELS[data.pType] ?? "proposal.type";
  const statusLabelKey = STATUS_LABELS[data.status] ?? "proposal.statusPending";
  const statusColor = STATUS_COLORS[data.status] ?? STATUS_COLORS[0];

  const evidenceSteps: TimelineStep[] = [
    {
      label: "Lập đề xuất",
      status: "done",
      time: new Date(Number(data.createdAt) * 1000),
    },
    {
      label: "Đủ quorum phê duyệt",
      status: approvedCount >= threshold ? "done" : "pending",
    },
    {
      label: "Chờ timelock",
      status: isQueued ? "active" : "pending",
    },
    {
      label: "Thực thi giải ngân",
      status: isExecuted ? "done" : "pending",
    },
  ];

  const handleWrite = async (fnName: "approve" | "revokeApproval") => {
    if (!walletClient || !userAddress) return;
    try {
      const hash = await walletClient.writeContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: fnName,
        args: [BigInt(data.id)],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      window.location.reload();
    } catch (err) {
      console.error(`${fnName} failed:`, err);
    }
  };

  return (
    <Layout
      evidence={
        <aside className="space-y-6">
          <div className="bg-surface border border-rule rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("summary")}</h3>
            <dl className="space-y-4">
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("type")}
                </dt>
                <dd className="text-ink font-body">{t(typeLabelKey)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("proposer")}
                </dt>
                <dd className="text-ink font-body">
                  <AddressChip address={data.proposer} label={t("roleProposer")} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("tier")}
                </dt>
                <dd className="text-ink font-body">Tầng {data.tier}</dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("created")}
                </dt>
                <dd className="text-ink font-body mono text-sm">
                  {formatDateVN(Number(data.createdAt) * 1000)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("expires")}
                </dt>
                <dd className="text-ink font-body mono text-sm">
                  {formatDateVN(Number(data.expiresAt) * 1000)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("status")}
                </dt>
                <dd
                  className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded text-xs font-body font-medium ${statusColor}`}
                >
                  {t(statusLabelKey)}
                </dd>
              </div>
              {data.flagged && (
                <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-[#fbeaea] border border-[#E5736F]/30 text-[#A32D2D] text-xs font-body">
                  {t("status")}: {t("flagDesc")}
                </div>
              )}
            </dl>
          </div>

          <div className="bg-surface border border-rule rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("evidence")}</h3>
            <HashChip value={data.evidenceRoot} label="Mã băm gốc chứng từ" />
            <HashChip value={data.payloadHash} label="Mã băm payload" />
          </div>
        </aside>
      }
    >
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/" className="hover:text-accent transition-colors">
              {nt("home")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <a href="/proposals" className="hover:text-accent transition-colors">
              {nt("proposals")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">#{data.id}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">
        {t("title")} #{data.id}
      </h1>
      <p className="text-ink-muted mb-12">{data.metadataURI ? data.metadataURI : ""}</p>

      <div className="flex items-center gap-2 mb-8">
        <ChainStatus />
        <span className="text-ink-muted text-xs font-body">·</span>
        <span className="text-ink-muted text-xs font-body">{data.signerSetVersion.toString()}</span>
      </div>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("summary")}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("quorum")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">
              {approvedCount}/{threshold}
            </div>
          </div>
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("eta")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">
              {formatDateVN(Number(data.eta) * 1000)}
            </div>
          </div>
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("tier")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">{data.tier}</div>
          </div>
        </div>
      </section>

      <section className="mb-12 grid gap-8 md:grid-cols-2">
        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("status")}</h3>
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded ${statusColor}`}>
            {t(statusLabelKey)}
          </div>
          {isQueued && <TimelockCountdown eta={Number(data.eta) * 1000} onExpire={() => {}} />}
          {isVetoed && (
            <div className="mt-4 p-3 bg-[#fbeaea] border border-[#E5736F]/30 rounded text-xs text-[#A32D2D]">
              {t("statusVetoed")}
            </div>
          )}
          {isExpired && (
            <div className="mt-4 p-3 bg-[#fbeaea] border border-[#E5736F]/30 rounded text-xs text-[#A32D2D]">
              {t("statusExpired")}
            </div>
          )}
        </div>

        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("quorum")}</h3>
          <QuorumMeter
            signers={data.signers.map((addr, i) => ({
              org: `Tổ chức ${i + 1}`,
              address: addr,
              approved: i < approvedCount,
            }))}
            threshold={threshold}
          />
          {needed > 0 && (
            <div className="mt-4 p-3 bg-[#fdf6e7] border border-[#E0B04A]/30 rounded text-xs text-[#9A6B00]">
              {t("quorumNotMet", { needed })}
            </div>
          )}
          {approvedCount >= threshold && isPending && (
            <div className="mt-4 p-3 bg-[#e8f0ea] border border-[#5DB48A]/30 rounded text-xs text-[#2F6B4F]">
              {t("canExecute")}
            </div>
          )}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("evidence")}</h2>
        <ProposalTimeline steps={evidenceSteps} />
      </section>

      <section className="mb-12 grid gap-8 md:grid-cols-2">
        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("zk")}</h3>
          <p className="text-ink-muted text-sm mb-4">{t("zkDesc")}</p>
          <HashChip value={data.evidenceRoot} label={t("nullifier")} />
          <StampBadge verified={isExecuted} />
        </div>
        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("receiptHash")}</h3>
          <p className="text-ink-muted text-sm mb-4">{t("receiptHashDesc")}</p>
          <HashChip value={data.payloadHash} label="Mã băm biên nhận" />
          <Button variant="outline" onClick={() => {}} className="w-full mt-4">
            {t("recompute")}
          </Button>
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("actionTitle")}</h2>
        <p className="text-ink-muted text-sm mb-6">
          {isProposer ? "Bạn là người lập đề xuất." : ""}
        </p>

        <div className="grid gap-4 md:grid-cols-3">
          {canWrite && (
            <Button onClick={() => handleWrite("approve")} className="w-full">
              {t("approve")}
            </Button>
          )}
          {canWrite && (
            <Button
              variant="outline"
              onClick={() => handleWrite("revokeApproval")}
              className="w-full"
            >
              {t("revoke")}
            </Button>
          )}
          {canVeto && (
            <Button
              variant="outline"
              onClick={() => {}}
              className="w-full border-[#E5736F] text-[#A32D2D] hover:bg-[#fbeaea]"
            >
              {t("veto")}
            </Button>
          )}
          {canFlag && (
            <Button
              variant="outline"
              onClick={() => {}}
              className="w-full border-[#E5736F] text-[#A32D2D] hover:bg-[#fbeaea]"
            >
              {t("flag")}
            </Button>
          )}
          {!canWrite && !canVeto && !canFlag && !isProposer && (
            <div className="col-span-3 p-4 bg-[#f5efe5] border border-rule rounded text-xs text-ink-muted">
              {t("notSigner")}
            </div>
          )}
          {isProposer && !canWrite && !canVeto && !canFlag && (
            <div className="col-span-3 p-4 bg-[#f5efe5] border border-rule rounded text-xs text-ink-muted">
              {t("proposerCannotApprove")}
            </div>
          )}
        </div>

        <div className="mt-6 text-xs text-ink-muted">{t("approveDesc")}</div>
      </section>
    </Layout>
  );
}
