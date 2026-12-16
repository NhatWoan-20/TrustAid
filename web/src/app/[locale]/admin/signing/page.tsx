"use client";

import { useTranslations } from "next-intl";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAccount, useWalletClient, useChainId, usePublicClient } from "wagmi";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { HashChip } from "@/components/ui/HashChip";
import { AddressChip } from "@/components/ui/AddressChip";
import { formatAmountVND, formatDateVN, truncateAddress } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";
const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface ProposalQueueItem {
  id: string;
  pType: number;
  amount: string;
  payout: string;
  tier: number;
  eta: string;
  status: number;
  payloadHash: string;
  evidenceRoot: string;
  signerSetVersion: string;
  flagged: boolean;
  validApprovals: string;
}

interface TypedDataDomain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: string;
}

interface TypedDataValue {
  id: number | string;
  payloadHash: string;
  evidenceRoot: string;
  signerSetVersion: number | string;
  deadline: number | string;
}

interface TypedDataMessage {
  domain: TypedDataDomain;
  types: { Approve: Array<{ name: string; type: string }> };
  primaryType: string;
  message: TypedDataValue;
}

// 8 yêu cầu anti-blind-signing (docs/06 mục 2):
// 1. chain/address/version · 2. type+amount+payout+tier+ETA · 3. evidenceRoot+list · 4. payloadHash
// 5. SET_* banner + diff · 6. typed-data JSON thô · 7. sau ký sẽ xảy ra gì · 8. checklist 3 ô + khoá 3s

type ReviewStep = "queue" | "review" | "signed" | "error";

export default function SigningPage() {
  const t = useTranslations("admin");
  const st = useTranslations("signing");
  const tr = useTranslations("typedDataReview");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();
  const chainId = useChainId();
  const publicClientFromWagmi = usePublicClient();

  const [step, setStep] = useState<ReviewStep>("queue");
  const [queue, setQueue] = useState<ProposalQueueItem[] | null>(null);
  const [queueLoading, setQueueLoading] = useState(false);
  const [selected, setSelected] = useState<ProposalQueueItem | null>(null);
  const [typedData, setTypedData] = useState<TypedDataMessage | null>(null);
  const [chainPayloadHash, setChainPayloadHash] = useState<string | null>(null);
  const [hashMatch, setHashMatch] = useState<boolean | null>(null);
  const [checklist, setChecklist] = useState({ amount: false, evidence: false, payout: false });
  const [lockSeconds, setLockSeconds] = useState(0);
  const [signing, setSigning] = useState(false);
  const [signed, setSigned] = useState(false);
  const [relaying, setRelaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load queue of proposals needing signatures
  // `et` (useTranslations) is stable per render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fetchQueue = useCallback(async () => {
    setQueueLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/v1/proposals/inbox`);
      if (!res.ok) throw new Error(et("network"));
      const data = await res.json();
      const proposals = data.proposals ?? [];
      setQueue(proposals);
    } catch {
      setQueue([]);
    } finally {
      setQueueLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  // Select a proposal to review
  // `loadTypedData`/`startLockTimer` are stable per render.
  const handleSelect = useCallback((item: ProposalQueueItem) => {
    setSelected(item);
    setStep("review");
    setTypedData(null);
    setChainPayloadHash(null);
    setHashMatch(null);
    setChecklist({ amount: false, evidence: false, payout: false });
    setLockSeconds(3);
    setSigned(false);
    setError(null);
    startLockTimer();
    loadTypedData(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startLockTimer() {
    if (lockTimerRef.current) clearInterval(lockTimerRef.current);
    setLockSeconds(3);
    lockTimerRef.current = setInterval(() => {
      setLockSeconds((s) => {
        if (s <= 1) {
          clearInterval(lockTimerRef.current!);
          lockTimerRef.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  // Load typed data from backend draft endpoint, then recompute payloadHash from chain
  // `recomputeChainPayloadHash` depends on `typedData` (set here); adding it creates a circular dep.
  const loadTypedData = useCallback(
    async (item: ProposalQueueItem) => {
      try {
        const res = await fetch(`${API_BASE}/v1/proposals/draft`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pType: item.pType,
            payload: "0x",
            evidenceRoot: item.evidenceRoot,
            metadataURI: "",
            chainId,
            verifyingContract: CONTRACT_ADDRESS,
            deadline: BigInt(Math.floor(Date.now() / 1000) + 86400),
          }),
        });
        if (!res.ok) throw new Error(et("generic"));
        const data = await res.json();
        setTypedData({
          domain: data.typedData.domain,
          types: data.typedData.types,
          primaryType: data.typedData.primaryType,
          message: {
            id: Number(item.id),
            payloadHash: data.payloadHash,
            evidenceRoot: item.evidenceRoot,
            signerSetVersion: Number(item.signerSetVersion),
            deadline: data.typedData.domain.chainId,
          },
        });
        recomputeChainPayloadHash(item);
      } catch {
        setError(et("generic"));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chainId, et],
  );

  // Recompute payloadHash from chain (proposals(id) → payloadHash) to detect tampering
  // `publicClientFromWagmi ?? publicClient` extracted inline intentionally.
  const recomputeChainPayloadHash = useCallback(
    async (item: ProposalQueueItem) => {
      try {
        const proposal = await (publicClientFromWagmi ?? publicClient).readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposals",
          args: [BigInt(item.id)],
        });
        // proposals tuple: [id, pType, proposer, createdAt, eta, expiresAt, tier, status, flagged,
        //  payloadHash, evidenceRoot, metadataURI, signerSetVersion]
        const chainHash = (proposal as unknown as readonly unknown[])[9] as string;
        setChainPayloadHash(chainHash);
        const typedHash = typedData?.message.payloadHash ?? "";
        setHashMatch(chainHash.toLowerCase() === typedHash.toLowerCase());
      } catch {
        setChainPayloadHash(null);
        setHashMatch(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [publicClientFromWagmi ?? publicClient, typedData],
  );

  const allChecked = checklist.amount && checklist.evidence && checklist.payout;
  const isLocked = lockSeconds > 0;
  const canSign = !isLocked && allChecked && hashMatch === true && walletClient && selected;

  const handleCheckChange = (field: keyof typeof checklist) => {
    setChecklist((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const handleSign = async () => {
    if (!walletClient || !selected || !typedData) return;
    setSigning(true);
    setError(null);
    try {
      const signature = await walletClient.signTypedData({
        domain: typedData.domain as unknown as {
          name: string;
          version: string;
          chainId: number | bigint;
          verifyingContract: `0x${string}`;
        },
        types: typedData.types as Record<string, Array<{ name: string; type: string }>>,
        primaryType: typedData.primaryType,
        account: walletAddress as `0x${string}`,
        message: typedData.message as unknown as Record<string, unknown>,
      });
      setSigned(true);
      setSigning(false);

      // Save signature off-chain
      try {
        const deadline = BigInt(Math.floor(Date.now() / 1000) + 86400);
        await fetch(`${API_BASE}/v1/signatures`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ proposalId: Number(selected.id), sig: signature, deadline }),
        });
      } catch {
        // Signature saved locally; relay may still work
      }
    } catch (err: unknown) {
      setSigning(false);
      setError(err instanceof Error ? err.message : et("generic"));
    }
  };

  const handleRelay = async () => {
    if (!selected) return;
    setRelaying(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/v1/relay/approveBySig`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proposalId: Number(selected.id),
          signer: walletAddress,
          deadline: BigInt(Math.floor(Date.now() / 1000) + 86400),
          sig: "", // relay expects sig from stored signature
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || et("generic"));
      }
      setError(null);
    } catch (err: unknown) {
      setRelaying(false);
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setRelaying(false);
    }
  };

  const handleApproveOnChain = async () => {
    if (!walletClient || !selected) return;
    setSigning(true);
    setError(null);
    try {
      const hash = await walletClient.writeContract({
        address: CONTRACT_ADDRESS as `0x${string}`,
        abi: reliefVaultAbi,
        functionName: "approve",
        args: [BigInt(selected.id)],
      });
      setSigned(true);
      setSigning(false);
      // eslint-disable-next-line no-console
      console.log("Approve tx:", hash);
    } catch (err: unknown) {
      setSigning(false);
      setError(err instanceof Error ? err.message : et("generic"));
    }
  };

  const handleBack = () => {
    setStep("queue");
    setSelected(null);
    setTypedData(null);
    if (lockTimerRef.current) clearInterval(lockTimerRef.current);
    lockTimerRef.current = null;
    setLockSeconds(0);
  };

  if (step === "queue") {
    return (
      <AdminLayout user={{ address: walletAddress ?? "", role: "SIGNER" }} onLogout={() => {}}>
        <nav className="mb-8">
          <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
            <li>
              <a href="/admin" className="hover:text-accent transition-colors">
                {t("nav.dashboard")}
              </a>
            </li>
            <li aria-hidden="true">›</li>
            <li className="text-ink font-body">{st("title")}</li>
          </ol>
        </nav>

        <h1 className="text-36 font-display font-semibold text-ink mb-2">{st("title")}</h1>
        <p className="text-ink-muted mb-10">{st("desc")}</p>

        {queueLoading && (
          <section className="flex flex-col items-center justify-center h-[300px]">
            <Skeleton width="48px" height="48px" className="mb-4" />
            <Skeleton width="240px" height="20px" />
          </section>
        )}

        {!queueLoading && queue && queue.length === 0 && (
          <EmptyState
            title={st("noItems")}
            description={st("queueEmpty")}
            action={
              <Button variant="outline" onClick={handleBack}>
                {t("nav.dashboard")}
              </Button>
            }
          />
        )}

        {!queueLoading && queue && queue.length > 0 && (
          <div className="space-y-3">
            {queue.map((item) => {
              const isFlagged = item.flagged;
              const quorumMet = Number(item.validApprovals) >= 3;
              return (
                <div
                  key={item.id}
                  className={cn(
                    "border border-rule bg-surface rounded p-4 flex items-center justify-between gap-3 hover:bg-[#f5efe5] transition-colors cursor-pointer",
                    isFlagged ? "border-[#E5736F]/50 bg-[#fbeaea]/30" : "",
                  )}
                  onClick={() => handleSelect(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && handleSelect(item)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-sm text-ink">#{item.id}</span>
                      {isFlagged && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-body text-[#A32D2D] border border-[#E5736F]/30 bg-[#fbeaea]">
                          Gắn cờ
                        </span>
                      )}
                      {quorumMet && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-body text-[#2F6B4F] border border-[#2F6B4F]/30 bg-[#e8f0ea]">
                          Đủ quorum
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                      <div>
                        <span className="text-ink-muted text-xs block">{t("common.type")}</span>
                        <span className="text-ink font-body">
                          {item.pType === 0 ? "Đề xuất chi" : "Đề xuất"}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted text-xs block">{st("amount")}</span>
                        <span className="text-ink font-mono tabular-nums">
                          {formatAmountVND(BigInt(item.amount))}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted text-xs block">{st("payout")}</span>
                        <span className="text-ink font-mono tabular-nums truncate">
                          {truncateAddress(item.payout)}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted text-xs block">{st("eta")}</span>
                        <span className="text-ink font-mono tabular-nums">{item.eta}s</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <AddressChip address={item.payout} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleSelect(item);
                      }}
                    >
                      {st("view")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AdminLayout>
    );
  }

  // REVIEW STEP
  if (!selected || !typedData) {
    return (
      <AdminLayout user={{ address: walletAddress ?? "", role: "SIGNER" }} onLogout={() => {}}>
        <ErrorState
          title={et("generic")}
          description="Không tải được dữ liệu đề xuất."
          onRetry={handleBack}
        />
      </AdminLayout>
    );
  }

  const isSetChange = selected.pType !== 0;

  return (
    <AdminLayout user={{ address: walletAddress ?? "", role: "SIGNER" }} onLogout={() => {}}>
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/admin" className="hover:text-accent transition-colors">
              {t("nav.dashboard")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <a href="/admin/signing" className="hover:text-accent transition-colors">
              {st("title")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">#{selected.id}</li>
        </ol>
      </nav>

      <Button variant="outline" size="sm" onClick={handleBack} className="mb-6 w-auto">
        ← {t("common.back")}
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Review content */}
        <section className="bg-surface border border-rule rounded p-6 space-y-6">
          <h2 className="text-22 font-display font-semibold text-ink">{tr("title")}</h2>
          <p className="text-ink-muted text-sm font-body">{tr("antiBlind")}</p>

          {/* 1. Identity & chain */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionIdentity")}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <span className="text-ink-muted text-xs block">{tr("chain")}</span>
                <span className="text-ink font-mono tabular-nums">{chainId}</span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("contractAddress")}</span>
                <span className="text-ink font-mono tabular-nums truncate">
                  {truncateAddress(CONTRACT_ADDRESS)}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("signerSetVersion")}</span>
                <span className="text-ink font-mono tabular-nums">
                  {typedData.message.signerSetVersion}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("signer")}</span>
                <span className="text-ink font-mono tabular-nums truncate">
                  {truncateAddress(walletAddress ?? "")}
                </span>
              </div>
            </div>
          </section>

          {/* 2. Content */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionContent")}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <span className="text-ink-muted text-xs block">{tr("proposalType")}</span>
                <span className="text-ink font-body">
                  {selected.pType === 0 ? "Đề xuất chi" : "SET_*"}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("amount")}</span>
                <span className="text-ink font-mono tabular-nums">
                  {formatAmountVND(BigInt(selected.amount))}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("payout")}</span>
                <span className="text-ink font-mono tabular-nums truncate block">
                  {truncateAddress(selected.payout)}
                </span>
                <AddressChip address={selected.payout} />
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("tier")}</span>
                <span className="text-ink font-body">
                  {selected.tier === 1
                    ? "Tầng 1 (≤ 200 tr, 3/5)"
                    : selected.tier === 2
                      ? "Tầng 2 (≤ 1 tỷ, 4/5)"
                      : "Tầng 3 (> 1 tỷ, 5/5)"}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">{tr("eta")}</span>
                <span className="text-ink font-mono tabular-nums">{selected.eta}s</span>
              </div>
            </div>
          </section>

          {/* 3. Evidence */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionEvidence")}
            </h3>
            <div className="space-y-2">
              <HashChip value={selected.evidenceRoot} label={tr("evidenceRoot")} />
              <p className="text-ink-muted text-sm font-body">{tr("evidenceList")}</p>
              <ul className="list-disc list-inside text-ink text-sm font-body space-y-1">
                <li>Chứng từ kèm theo đề xuất #{selected.id}</li>
              </ul>
            </div>
          </section>

          {/* 4. Payload hash */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionPayload")}
            </h3>
            <div className="space-y-3">
              <HashChip value={typedData.message.payloadHash} label={tr("payloadHash")} />
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => recomputeChainPayloadHash(selected)}
                  disabled={!selected}
                >
                  {tr("payloadHashRecompute")}
                </Button>
                {hashMatch === true ? (
                  <span className="px-2 py-1 rounded text-[11px] font-body text-[#2F6B4F] border border-[#2F6B4F]/30 bg-[#e8f0ea]">
                    {tr("payloadHashMatch")}
                  </span>
                ) : hashMatch === false ? (
                  <span className="px-2 py-1 rounded text-[11px] font-body text-[#A32D2D] border border-[#E5736F]/30 bg-[#fbeaea]">
                    {tr("payloadHashMismatch")}
                  </span>
                ) : (
                  <span className="text-ink-muted text-[11px] font-body">Chưa tính lại</span>
                )}
              </div>
            </div>
          </section>

          {/* 5. SET_* banner */}
          {isSetChange && (
            <section className="border border-[#E5736F]/30 bg-[#fbeaea]/30 rounded p-4">
              <h3 className="text-xs font-body text-[#A32D2D] uppercase tracking-wider mb-2">
                {tr("sectionSet")}
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-ink-muted block text-xs">{tr("diffBefore")}</span>
                  <span className="text-ink font-mono tabular-nums">—</span>
                </div>
                <div>
                  <span className="text-ink-muted block text-xs">{tr("diffAfter")}</span>
                  <span className="text-ink font-mono tabular-nums">SET_*</span>
                </div>
              </div>
            </section>
          )}

          {/* 6. Raw typed data */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionTypedData")}
            </h3>
            <div className="border border-rule bg-[#faf8f2] rounded p-3 overflow-x-auto">
              <pre className="font-mono text-xs text-ink whitespace-pre break-all">
                {JSON.stringify(typedData, null, 2)}
              </pre>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(JSON.stringify(typedData, null, 2));
              }}
              className="w-auto mt-2"
            >
              {tr("typedDataCopy")}
            </Button>
          </section>

          {/* 7. What happens next */}
          <section className="border-b border-rule pb-4">
            <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider mb-3">
              {tr("sectionWhatNext")}
            </h3>
            <p className="text-ink text-sm font-body">{tr("whatHappensDesc")}</p>
          </section>
        </section>

        {/* Right: Checklist + sign */}
        <section className="bg-surface border border-rule rounded p-6 space-y-6">
          <h3 className="text-xs font-body text-ink-muted uppercase tracking-wider">
            {tr("checklist")}
          </h3>
          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={checklist.amount}
                onChange={() => handleCheckChange("amount")}
                disabled={isLocked}
                className="rounded border-rule text-accent focus-visible:ring-2 focus-visible:ring-accent"
              />
              <span className="text-ink text-sm font-body">{tr("checkAmount")}</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={checklist.evidence}
                onChange={() => handleCheckChange("evidence")}
                disabled={isLocked}
                className="rounded border-rule text-accent focus-visible:ring-2 focus-visible:ring-accent"
              />
              <span className="text-ink text-sm font-body">{tr("checkEvidence")}</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={checklist.payout}
                onChange={() => handleCheckChange("payout")}
                disabled={isLocked}
                className="rounded border-rule text-accent focus-visible:ring-2 focus-visible:ring-accent"
              />
              <span className="text-ink text-sm font-body">{tr("checkPayout")}</span>
            </label>
          </div>

          {hashMatch === false && (
            <div className="p-3 rounded border border-[#E5736F]/30 bg-[#fbeaea] text-xs text-[#A32D2D] font-body">
              {tr("payloadHashMismatch")}
            </div>
          )}

          {isLocked ? (
            <Button disabled className="w-full">
              {tr("buttonLock", { seconds: lockSeconds })}
            </Button>
          ) : hashMatch === false ? (
            <Button disabled className="w-full">
              {tr("payloadHashMismatch")}
            </Button>
          ) : !allChecked ? (
            <Button disabled className="w-full">
              {tr("disabledReason")}
            </Button>
          ) : signing ? (
            <Button disabled className="w-full">
              {st("signing")}
            </Button>
          ) : signed ? (
            <Button variant="outline" disabled className="w-full">
              {st("signed")}
            </Button>
          ) : (
            <>
              <Button onClick={handleSign} className="w-full">
                {st("signButton")}
              </Button>
              <Button variant="outline" onClick={handleApproveOnChain} className="w-full mt-2">
                {st("approveOnChain")}
              </Button>
            </>
          )}

          {relaying && (
            <Button disabled className="w-full">
              {st("relaying")}
            </Button>
          )}

          {error && (
            <div className="p-3 rounded border border-[#E5736F]/30 bg-[#fbeaea] text-xs text-[#A32D2D] font-body">
              {error}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
