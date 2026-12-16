"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useAccount, useWalletClient, useSwitchChain } from "wagmi";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { mockVndAbi } from "@/lib/mockVndAbi";
import { formatAmountVND, formatDateVN } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { AddressChip } from "@/components/ui/AddressChip";
import { ConnectGate } from "@/components/connect/ConnectGate";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { z } from "zod";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;
const MOCKVND_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3" as const;

/** Schema kiểm tra input quyên góp (zod theo quy tắc CLAUDE.md). */
const donateSchema = z.object({
  amount: z
    .string()
    .min(1, "Vui lòng nhập số tiền")
    .regex(/^\d+$/, "Chỉ chấp nhận số nguyên không âm."),
  campaignId: z.string().min(1, "Vui lòng chọn chiến dịch."),
  anonymous: z.boolean().default(false),
});

type DonateFormValues = z.infer<typeof donateSchema>;

interface CampaignOption {
  id: string;
  metadataURI: string;
}

interface DonateViewData {
  campaigns: CampaignOption[];
  token: string;
}

type Step = "connect" | "prepare" | "donate" | "success" | "error";

export function DonateClient({ data }: { data: DonateViewData | null }) {
  const t = useTranslations("donate");
  const ct = useTranslations("common");
  const { address: userAddress } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { switchChain } = useSwitchChain();

  const [step, setStep] = useState<Step>("connect");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [donorSecret, setDonorSecret] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<DonateFormValues>({
    amount: "",
    campaignId: "",
    anonymous: false,
  });
  const [balance, setBalance] = useState<bigint | null>(null);
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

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

  // Kết nối chain local nếu đang trên Sepolia.
  const ensureLocalChain = async () => {
    try {
      await switchChain({ chainId: 31337 });
    } catch {
      // Bỏ qua nếu không thể chuyển chain (ví không hỗ trợ).
    }
  };

  const loadState = async () => {
    if (!userAddress) return;
    try {
      const [bal, allow] = await Promise.all([
        publicClient.readContract({
          address: MOCKVND_ADDRESS,
          abi: mockVndAbi,
          functionName: "balanceOf",
          args: [userAddress],
        }),
        publicClient.readContract({
          address: MOCKVND_ADDRESS,
          abi: mockVndAbi,
          functionName: "allowance",
          args: [userAddress, CONTRACT_ADDRESS],
        }),
      ]);
      setBalance(bal as bigint);
      setAllowance(allow as bigint);
    } catch {
      setBalance(null);
      setAllowance(null);
    }
  };

  const handleFaucet = async () => {
    if (!walletClient || !userAddress) return;
    setIsLoading(true);
    try {
      const hash = await walletClient.writeContract({
        address: MOCKVND_ADDRESS,
        abi: mockVndAbi,
        functionName: "faucet",
        args: [],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await loadState();
      setStep("prepare");
    } catch (err) {
      setFormError(t("faucetFailed", { message: (err as Error).message }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!walletClient || !userAddress) return;
    setIsLoading(true);
    try {
      const hash = await walletClient.writeContract({
        address: MOCKVND_ADDRESS,
        abi: mockVndAbi,
        functionName: "approve",
        args: [CONTRACT_ADDRESS, BigInt(2) ** BigInt(128) - BigInt(1)],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await loadState();
      setStep("donate");
    } catch (err) {
      setFormError(t("approveFailed", { message: (err as Error).message }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDonate = async () => {
    const parsed = donateSchema.safeParse(formValues);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? ct("invalidAmount"));
      return;
    }
    if (!walletClient || !userAddress) {
      setFormError(ct("walletRequired"));
      return;
    }

    const amount = BigInt(parsed.data.amount);
    if (amount <= BigInt(0)) {
      setFormError(ct("invalidAmount"));
      return;
    }
    if (balance === null || amount > balance) {
      setFormError(t("insufficient"));
      return;
    }
    if (allowance === null || amount > allowance) {
      setFormError(t("approveNeeded"));
      return;
    }

    // donorCommitment: hash của donorSecret nếu ẩn danh, ngược lại zero hash.
    const donorCommitment = (
      isAnonymous && donorSecret ? await sha256Bytes32(donorSecret) : "0x" + "0".repeat(64)
    ) as `0x${string}`;

    setIsLoading(true);
    try {
      const hash = await walletClient.writeContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "donate",
        args: [Number(parsed.data.campaignId), amount, donorCommitment],
      });
      setTxHash(hash);
      await publicClient.waitForTransactionReceipt({ hash });
      setStep("success");
    } catch (err) {
      setFormError(t("failed") + " " + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadSecret = () => {
    if (!donorSecret) return;
    const blob = new Blob([donorSecret], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `donorSecret-${formatDateVN(new Date()).replace(/[^0-9]/g, "")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGenerateSecret = () => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    const secret = Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
    setDonorSecret(`0x${secret}`);
    setFormValues((prev) => ({ ...prev, anonymous: true }));
    setIsAnonymous(true);
  };

  const canDonate =
    step === "donate" && !!walletClient && !!userAddress && balance !== null && allowance !== null;

  return (
    <Layout
      evidence={
        <aside className="space-y-6">
          <div className="bg-surface border border-rule rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("tokenInfo")}</h3>
            <dl className="space-y-4">
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("walletLabel")}
                </dt>
                <dd className="text-ink font-body mono text-sm">
                  {userAddress ? <AddressChip address={userAddress} /> : ct("unknown")}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("vaultLabel")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full">
                  <AddressChip address={CONTRACT_ADDRESS} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("balanceLabel")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {balance !== null ? (
                    formatAmountVND(balance)
                  ) : (
                    <Skeleton width="120px" height="16px" />
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("allowanceLabel")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {allowance !== null ? (
                    formatAmountVND(allowance)
                  ) : (
                    <Skeleton width="120px" height="16px" />
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      }
    >
      {step === "connect" && (
        <section className="mb-12">
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <p className="text-ink-muted mb-8">{t("connect")}</p>
          <div className="flex flex-col gap-4">
            <ConnectGate
              onConnect={() => {
                ensureLocalChain();
                loadState();
                setStep("prepare");
              }}
              onDisconnect={() => {
                setStep("connect");
                setBalance(null);
                setAllowance(null);
              }}
            />
          </div>
        </section>
      )}

      {step === "prepare" && (
        <section className="mb-12">
          <nav className="mb-8">
            <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
              <li>
                <a href="/" className="hover:text-accent transition-colors">
                  {ct("home")}
                </a>
              </li>
              <li aria-hidden="true">›</li>
              <li className="text-ink font-body">{t("title")}</li>
            </ol>
          </nav>
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <p className="text-ink-muted mb-12">{t("prepareStep")}</p>

          <div className="bg-surface border border-rule rounded p-8">
            <h2 className="text-22 font-display font-semibold text-ink mb-6">
              {ct("verifyOnChain")}
            </h2>

            {balance === null && allowance === null && (
              <EmptyState title={ct("loading")} description={t("loadingBalance")} />
            )}

            {balance !== null && allowance !== null && (
              <>
                <div className="space-y-6">
                  {balance === BigInt(0) && (
                    <div className="bg-warn/10 border border-warn/30 rounded p-4">
                      <p className="text-warn text-sm font-body">
                        {t("balanceZero", { claim: t("claim") })}
                      </p>
                    </div>
                  )}

                  {allowance === BigInt(0) && (
                    <div className="bg-warn/10 border border-warn/30 rounded p-4">
                      <p className="text-warn text-sm font-body">
                        {t("allowanceZero", { approve: t("approve") })}
                      </p>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    {balance === BigInt(0) && (
                      <Button onClick={handleFaucet} disabled={isLoading} className="w-full">
                        {isLoading ? t("requesting") : t("claim")}
                      </Button>
                    )}
                    {balance !== BigInt(0) && allowance === BigInt(0) && (
                      <Button onClick={handleApprove} disabled={isLoading} className="w-full">
                        {isLoading ? t("approving") : t("approve")}
                      </Button>
                    )}
                    {balance !== BigInt(0) && allowance !== BigInt(0) && (
                      <Button onClick={() => setStep("donate")} className="w-full">
                        {t("donate")}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {step === "donate" && (
        <section className="mb-12">
          <nav className="mb-8">
            <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
              <li>
                <a href="/" className="hover:text-accent transition-colors">
                  {ct("home")}
                </a>
              </li>
              <li aria-hidden="true">›</li>
              <li className="text-ink font-body">{t("title")}</li>
            </ol>
          </nav>
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <p className="text-ink-muted mb-8">{t("selectCampaign")}</p>

          {formError && (
            <ErrorState
              title={ct("error")}
              description={formError}
              onRetry={() => setFormError(null)}
            />
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleDonate();
            }}
            className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl"
          >
            <div className="space-y-4">
              <label className="flex flex-col gap-2 text-sm font-body text-ink">
                <span>{t("amount")}</span>
                <input
                  type="text"
                  value={formValues.amount}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, amount: e.target.value }))}
                  placeholder={t("amountPlaceholder")}
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm font-body text-ink">
                <span>{t("campaign")}</span>
                <select
                  value={formValues.campaignId}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, campaignId: e.target.value }))
                  }
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <option value="">{t("selectCampaign")}</option>
                  {data.campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.id} {c.metadataURI || ct("unknown")}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-start gap-3">
                <input
                  id="anonymous"
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={() => setIsAnonymous((prev) => !prev)}
                  className="mt-1 rounded border-rule text-accent focus-visible:ring-2 focus-visible:ring-accent"
                />
                <label
                  htmlFor="anonymous"
                  className="text-sm font-body text-ink cursor-pointer select-none"
                >
                  <span className="font-semibold">{t("anonymous")}</span>
                  <span className="text-ink-muted">{t("anonymousDesc")}</span>
                </label>
              </div>
              {isAnonymous && !donorSecret && (
                <Button variant="outline" onClick={handleGenerateSecret} className="w-full mt-3">
                  {t("downloadSecret")}
                </Button>
              )}
              {isAnonymous && donorSecret && (
                <div className="bg-danger/10 border border-danger/30 rounded p-4 mt-3">
                  <p className="text-danger text-sm font-body">{t("secretDesc")}</p>
                  <Button variant="outline" onClick={handleDownloadSecret} className="w-full mt-3">
                    {t("downloadSecret")}
                  </Button>
                </div>
              )}
            </div>
            <Button type="submit" disabled={isLoading || !canDonate} className="w-full">
              {isLoading ? t("donating") : t("donate")}
            </Button>
          </form>
        </section>
      )}

      {step === "success" && (
        <section className="mb-12">
          <nav className="mb-8">
            <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
              <li>
                <a href="/" className="hover:text-accent transition-colors">
                  {ct("home")}
                </a>
              </li>
              <li aria-hidden="true">›</li>
              <li className="text-ink font-body">{t("title")}</li>
            </ol>
          </nav>
          <div className="bg-verified/10 border border-verified/30 rounded p-12 text-center">
            <p className="text-[#2F6B4F] font-body font-semibold text-lg mb-4">{t("success")}</p>
            <p className="text-ink-muted text-sm mb-6 max-w-md mx-auto">
              {t("txHash")} <span className="font-mono text-xs break-all">{txHash}</span>
            </p>
            {isAnonymous && donorSecret && (
              <div className="flex flex-col gap-3">
                <p className="text-ink-muted text-sm">{t("secretDesc")}</p>
                <Button variant="outline" onClick={handleDownloadSecret} className="w-auto">
                  {t("downloadSecret")}
                </Button>
              </div>
            )}
            <Button onClick={() => window.location.reload()} className="w-auto mt-6">
              {ct("back")}
            </Button>
          </div>
        </section>
      )}

      {step === "error" && (
        <Layout>
          <ErrorState
            title={ct("error")}
            description={formError ?? ct("generic")}
            onRetry={() => window.location.reload()}
          />
        </Layout>
      )}
    </Layout>
  );
}

/** Hash SHA-256 của chuỗi thành bytes32 hex (dùng cho donorCommitment). */
async function sha256Bytes32(input: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
