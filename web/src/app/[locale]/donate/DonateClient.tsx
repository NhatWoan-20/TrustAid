"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Button } from "@/components/ui/Button";
import { AmountVND } from "@/components/ui/AmountVND";
import { HashChip } from "@/components/ui/HashChip";
import { AddressChip } from "@/components/ui/AddressChip";

interface CampaignOption {
  id: string;
  metadataURI: string;
}

interface DonateViewData {
  campaigns: CampaignOption[];
  token: string;
}

interface DonateClientProps {
  data: DonateViewData | null;
}

export function DonateClient({ data }: DonateClientProps) {
  const t = useTranslations("donate");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [selectedCampaign, setSelectedCampaign] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [stage, setStage] = useState<"connect" | "approve" | "donate" | "success" | "error">(
    "connect",
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);

  if (!data) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-12">{ct("noData")}</p>
        <EmptyState title={et("generic")} description={et("chainUnavailable")} />
      </main>
    );
  }

  const campaigns = data.campaigns;

  const handleConnect = async () => {
    if (!walletClient) {
      setError(et("walletRequired"));
      return;
    }
    setStage("approve");
  };

  const handleApprove = async () => {
    if (!walletClient) return;
    setLoading(true);
    setError(null);
    try {
      // Trong mô phỏng: ghi nhận Intent phê duyệt ví quỹ
      await new Promise((r) => setTimeout(r, 800));
      setStage("donate");
    } catch {
      setError(et("approveFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleDonate = async () => {
    if (!walletClient) {
      setError(et("walletRequired"));
      return;
    }
    if (!amount || !selectedCampaign) {
      setError(et("invalidAmount"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await new Promise((r) => setTimeout(r, 1200));
      setTxHash("0x" + "a1b2c3d4".repeat(8));
      setStage("success");
    } catch {
      setError(et("generic"));
    } finally {
      setLoading(false);
    }
  };

  const handleFaucet = async () => {
    setLoading(true);
    setError(null);
    try {
      await new Promise((r) => setTimeout(r, 800));
      setStage("approve");
    } catch {
      setError(et("faucetFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
      <p className="text-ink-muted mb-12">{t("title")}</p>

      {/* Banner mô phỏng */}
      <section className="mb-8 border border-warn bg-warn/10 rounded p-6">
        <span className="text-warn text-sm font-body font-medium">{ct("simulatedBanner")}</span>
      </section>

      {/* Thông tin ví */}
      <section className="mb-8 grid gap-4 md:grid-cols-3">
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{ct("walletLabel")}</span>
          <div className="mt-2">
            {walletAddress ? (
              <AddressChip address={walletAddress} />
            ) : (
              <span className="text-ink-muted text-sm">{ct("connectWallet")}</span>
            )}
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{ct("vaultLabel")}</span>
          <div className="mt-2 text-ink font-mono tabular-nums text-sm truncate md:max-w-[300px] block">
            {walletAddress ? "0xCf7E…0Fc9" : ""}
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("balanceLabel")}</span>
          <div className="mt-2 text-ink font-mono tabular-nums text-sm">—</div>
        </div>
      </section>

      {/* Form quyên góp */}
      <section className="mb-12 border border-rule bg-surface rounded p-8">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{ct("continue")}</h2>

        {stage === "connect" && (
          <>
            <p className="text-ink text-sm font-body mb-6">{t("connect")}</p>
            <Button
              onClick={handleConnect}
              disabled={!walletAddress || !walletClient}
              className="w-full"
            >
              {walletAddress ? t("faucet") : ct("connectWallet")}
            </Button>
            {walletAddress && !walletClient && (
              <p className="text-ink-muted text-xs mt-3">{t("connectWalletBrowser")}</p>
            )}
          </>
        )}

        {stage === "approve" && (
          <>
            <p className="text-ink text-sm font-body mb-6">{t("approveDesc")}</p>
            <Button onClick={handleApprove} disabled={loading} className="w-full mb-4">
              {loading ? t("approving") : t("approve")}
            </Button>
            <Button variant="outline" onClick={handleFaucet} disabled={loading} className="w-full">
              {loading ? t("requesting") : t("claim")}
            </Button>
            <p className="text-ink-muted text-xs mt-3">{t("faucetDesc")}</p>
          </>
        )}

        {stage === "donate" && (
          <>
            <p className="text-ink text-sm font-body mb-6">{t("selectCampaign")}</p>
            <div className="grid gap-3 md:grid-cols-3 mb-6">
              {campaigns.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCampaign(c.id)}
                  className={`flex flex-col items-center gap-2 border rounded p-4 text-left transition-colors ${
                    selectedCampaign === c.id
                      ? "border-accent bg-accent/5"
                      : "border-rule hover:border-accent/50"
                  }`}
                >
                  <span className="font-mono text-sm tabular-nums text-ink">#{c.id}</span>
                  <span className="text-ink-muted text-xs font-body truncate w-full">
                    {c.metadataURI}
                  </span>
                </button>
              ))}
            </div>
            <div className="space-y-3">
              <label className="text-ink text-sm font-body block">{t("amount")}</label>
              <input
                type="text"
                placeholder={t("amountPlaceholder")}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="flex-1 px-3 py-2 rounded border border-rule bg-surface text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="rounded border-rule text-accent focus-visible:ring-2 focus-visible:ring-accent"
                />
                <span className="text-ink text-sm font-body">{t("anonymous")}</span>
              </label>
              {anonymous && <p className="text-ink-muted text-sm">{t("anonymousDesc")}</p>}
            </div>
            <Button
              onClick={handleDonate}
              disabled={loading || !amount || !selectedCampaign}
              className="w-full"
            >
              {loading ? t("donating") : t("donate")}
            </Button>
          </>
        )}

        {stage === "success" && (
          <>
            <div className="border border-rule bg-verified/10 rounded p-6 text-center">
              <span className="text-verified font-body font-medium">{t("success")}</span>
              <p className="text-ink-muted text-sm mt-3">
                {t("txHash")} <HashChip value={txHash ?? ""} label={ct("verifyOnChain")} />
              </p>
              {anonymous && (
                <div className="mt-6">
                  <Button variant="outline" onClick={() => {}} className="w-full">
                    {t("downloadSecret")}
                  </Button>
                  <p className="text-[12px] text-ink-muted mt-2">{t("secretDesc")}</p>
                </div>
              )}
            </div>
            <Button variant="outline" onClick={() => setStage("connect")} className="w-full mt-6">
              {ct("continue")}
            </Button>
          </>
        )}

        {stage === "error" && (
          <ErrorState
            title={et("generic")}
            description={error ?? et("generic")}
            onRetry={() => setStage("connect")}
          />
        )}
      </section>

      <p className="text-[12px] text-ink-muted mt-8">
        {t("receipt")}: {t("downloadReceipt")}
      </p>
    </main>
  );
}
