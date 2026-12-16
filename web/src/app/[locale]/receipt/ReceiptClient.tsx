"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useWalletClient, useSwitchChain } from "wagmi";
import { publicClient } from "@/lib/viem";

import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatAmountVND } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { AddressChip } from "@/components/ui/AddressChip";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { z } from "zod";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

const revealSchema = z.object({
  donorSecret: z.string().min(1, "Vui lòng nhập donorSecret."),
});

type RevealFormValues = z.infer<typeof revealSchema>;

interface DonatedEvent {
  campaignId: bigint;
  donor: string;
  amount: bigint;
  donorCommitment: `0x${string}`;
  receiptNonce: bigint;
  blockNumber: bigint;
  transactionHash: `0x${string}`;
}

type Step = "reveal" | "searching" | "found" | "signing" | "signed" | "error";

export function ReceiptClient() {
  const t = useTranslations("receipt");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { data: walletClient } = useWalletClient();
  const { switchChain } = useSwitchChain();

  const [step, setStep] = useState<Step>("reveal");
  const [formValues, setFormValues] = useState<RevealFormValues>({ donorSecret: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [donation, setDonation] = useState<DonatedEvent | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [eip712Domain, setEip712Domain] = useState<{
    name: string;
    version: string;
    chainId: bigint;
    verifyingContract: `0x${string}`;
  } | null>(null);

  const ensureLocalChain = async () => {
    try {
      await switchChain({ chainId: 31337 });
    } catch {
      // Bỏ qua nếu không thể chuyển chain (ví không hỗ trợ).
    }
  };

  /** Hash SHA-256 của donorSecret thành bytes32 hex (khớp donorCommitment trên chuỗi). */
  const sha256Bytes32 = async (input: string): Promise<`0x${string}`> => {
    const msgUint8 = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return ("0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")) as `0x${string}`;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = (ev.target?.result as string).trim();
      setFormValues((prev) => ({ ...prev, donorSecret: content }));
    };
    reader.readAsText(file);
  };

  const handleReveal = async () => {
    const parsed = revealSchema.safeParse(formValues);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? ct("invalidAmount"));
      return;
    }

    setFormError(null);
    setStep("searching");
    setIsLoading(true);

    try {
      await ensureLocalChain();

      const donorCommitment = await sha256Bytes32(parsed.data.donorSecret);

      const domain = (await publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "eip712Domain",
      })) as unknown as {
        name: string;
        version: string;
        chainId: bigint;
        verifyingContract: `0x${string}`;
      };
      setEip712Domain(domain);

      const events = await publicClient.getContractEvents({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        eventName: "Donated",
        fromBlock: BigInt(0),
      });

      const found = events.find((e) => e.args.donorCommitment === donorCommitment);
      if (!found) {
        setStep("error");
        setFormError(t("noDonationFound"));
        setIsLoading(false);
        return;
      }

      const args = found.args;
      setDonation({
        campaignId: BigInt(args.campaignId as number),
        donor: args.donor as `0x${string}`,
        amount: args.amount as bigint,
        donorCommitment: args.donorCommitment as `0x${string}`,
        receiptNonce: args.receiptNonce as bigint,
        blockNumber: found.blockNumber as bigint,
        transactionHash: found.transactionHash as `0x${string}`,
      });
      setStep("found");
    } catch (err) {
      setStep("error");
      setFormError(t("notFound") + ": " + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSign = async () => {
    if (!walletClient || !donation || !eip712Domain) return;

    setStep("signing");
    setIsLoading(true);

    try {
      const timestamp = BigInt(Math.floor(Date.now() / 1000));

      const sig = await walletClient.signTypedData({
        domain: {
          name: eip712Domain.name,
          version: eip712Domain.version,
          chainId: Number(eip712Domain.chainId),
          verifyingContract: eip712Domain.verifyingContract,
        },
        types: {
          Receipt: [
            { name: "campaignId", type: "uint32" },
            { name: "donor", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "donorCommitment", type: "bytes32" },
            { name: "receiptNonce", type: "uint256" },
            { name: "timestamp", type: "uint256" },
          ],
        },
        primaryType: "Receipt",
        message: {
          campaignId: Number(donation.campaignId),
          donor: donation.donor as `0x${string}`,
          amount: donation.amount,
          donorCommitment: donation.donorCommitment,
          receiptNonce: donation.receiptNonce,
          timestamp,
        },
      });

      setSignature(sig);
      setStep("signed");
    } catch (err) {
      setStep("error");
      setFormError(et("signatureRejected") + " " + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const buildReceipt = () => {
    if (!donation || !signature || !eip712Domain) return null;
    const timestamp = BigInt(Math.floor(Date.now() / 1000));
    return {
      campaignId: Number(donation.campaignId),
      donor: donation.donor,
      amount: donation.amount.toString(),
      donorCommitment: donation.donorCommitment,
      receiptNonce: donation.receiptNonce.toString(),
      timestamp: timestamp.toString(),
      transactionHash: donation.transactionHash,
      blockNumber: Number(donation.blockNumber),
      signature,
      domain: {
        name: eip712Domain.name,
        version: eip712Domain.version,
        chainId: Number(eip712Domain.chainId),
        verifyingContract: eip712Domain.verifyingContract,
      },
      types: {
        Receipt: [
          { name: "campaignId", type: "uint32" },
          { name: "donor", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "donorCommitment", type: "bytes32" },
          { name: "receiptNonce", type: "uint256" },
          { name: "timestamp", type: "uint256" },
        ],
      },
      primaryType: "Receipt",
      message: {
        campaignId: Number(donation.campaignId),
        donor: donation.donor,
        amount: donation.amount.toString(),
        donorCommitment: donation.donorCommitment,
        receiptNonce: donation.receiptNonce.toString(),
        timestamp: timestamp.toString(),
      },
    };
  };

  const handleDownloadJson = () => {
    const receipt = buildReceipt();
    if (!receipt || !donation) return;
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `receipt-${donation.campaignId.toString()}-${donation.receiptNonce.toString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    const receipt = buildReceipt();
    if (!receipt) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const doc = printWindow.document;
    doc.open();
    doc.write(
      `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Biên nhận quyên góp</title><style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:2rem;color:#111}table{border-collapse:collapse;width:100%}td{padding:.5rem 0;border-bottom:1px solid #ddd}label{color:#666;font-size:.9rem}</style></head><body><h1>Biên nhận quyên góp</h1><table><tr><td><label>Chiến dịch</label><td>#${receipt.campaignId}</td></td></tr><tr><td><label>Người quyên góp</label><td>${escapeHtml(receipt.donor)}</td></td></tr><tr><td><label>Số tiền</label><td>${formatAmountVND(receipt.amount)}</td></td></tr><tr><td><label>Nonce</label><td>${escapeHtml(receipt.receiptNonce)}</td></td></tr><tr><td><label>Giao dịch</label><td>${escapeHtml(receipt.transactionHash)}</td></td></tr><tr><td><label>Chữ ký EIP-712</label><td>${escapeHtml(receipt.signature)}</td></td></tr></table></body></html>`,
    );
    doc.close();
    printWindow.print();
  };

  const escapeHtml = (unsafe: string): string => {
    return unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  const canSign = step === "found" && !!walletClient && !!eip712Domain;

  const evidenceSidebar = (
    <aside className="space-y-6">
      <div className="bg-surface border border-rule rounded p-6">
        <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("receiptDetails")}</h3>
        <dl className="space-y-4">
          {donation && (
            <>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("campaign")}
                </dt>
                <dd className="text-ink font-body mono text-sm">
                  #{donation.campaignId.toString()}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("amount")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {formatAmountVND(donation.amount)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("donor")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full">
                  <AddressChip address={donation.donor} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("txHash")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full">
                  <AddressChip address={donation.transactionHash} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("receiptNonce")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {donation.receiptNonce.toString()}
                </dd>
              </div>
            </>
          )}
        </dl>
      </div>
      <div className="bg-surface border border-rule rounded p-6">
        <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("verify")}</h3>
        <p className="text-ink-muted text-sm mb-4">{t("verifyDesc")}</p>
        <Button
          variant="outline"
          onClick={handleDownloadJson}
          disabled={!signature}
          className="w-full"
        >
          {t("downloadJson")}
        </Button>
      </div>
    </aside>
  );

  return (
    <Layout evidence={step === "error" ? undefined : evidenceSidebar}>
      {step === "reveal" && (
        <section className="mb-12">
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <p className="text-ink-muted mb-8">{t("revealDesc")}</p>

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
              handleReveal();
            }}
            className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl"
          >
            <div className="space-y-4">
              <label className="flex flex-col gap-2 text-sm font-body text-ink">
                <span>{t("secretInput")}</span>
                <input
                  type="text"
                  value={formValues.donorSecret}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, donorSecret: e.target.value }))
                  }
                  placeholder={t("secretPlaceholder")}
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </label>
              <div className="flex items-start gap-3">
                <input
                  id="secretFile"
                  type="file"
                  accept=".txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <label
                  htmlFor="secretFile"
                  className="text-sm font-body text-ink cursor-pointer select-none"
                >
                  <span className="font-semibold">{t("fileUpload")}</span>
                  <span className="text-ink-muted text-xs">{t("or")}</span>
                </label>
              </div>
            </div>
            <Button type="submit" disabled={isLoading} className="w-full">
              {isLoading ? ct("loading") : t("revealButton")}
            </Button>
          </form>
        </section>
      )}

      {step === "searching" && (
        <section className="mb-12">
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <div className="bg-surface border border-rule rounded p-8 text-center">
            <Skeleton width="48px" height="48px" className="mb-4" />
            <p className="text-ink-muted">{t("searchingDesc")}</p>
          </div>
        </section>
      )}

      {step === "found" && donation && (
        <section className="mb-12">
          <nav className="mb-8">
            <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
              <li>
                <a href="/" className="hover:text-accent transition-colors">
                  {ct("back")}
                </a>
              </li>
              <li aria-hidden="true">›</li>
              <li className="text-ink font-body">{t("title")}</li>
            </ol>
          </nav>
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <p className="text-ink-muted mb-8">{t("foundDesc")}</p>

          <div className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("campaign")}
                </dt>
                <dd className="text-ink font-body text-sm mt-1">
                  #{donation.campaignId.toString()}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("amount")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {formatAmountVND(donation.amount)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("donor")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full mt-1">
                  <AddressChip address={donation.donor} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("txHash")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full mt-1">
                  <AddressChip address={donation.transactionHash} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("receiptNonce")}
                </dt>
                <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                  {donation.receiptNonce.toString()}
                </dd>
              </div>
            </div>

            <Button onClick={handleSign} disabled={!canSign || isLoading} className="w-full">
              {isLoading ? t("signing") : t("sign")}
            </Button>
          </div>
        </section>
      )}

      {step === "signing" && (
        <section className="mb-12">
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <div className="bg-surface border border-rule rounded p-8 text-center">
            <Skeleton width="48px" height="48px" className="mb-4" />
            <p className="text-ink-muted">{t("signingDesc")}</p>
          </div>
        </section>
      )}

      {step === "signed" && donation && signature && (
        <section className="mb-12">
          <nav className="mb-8">
            <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
              <li>
                <a href="/" className="hover:text-accent transition-colors">
                  {ct("back")}
                </a>
              </li>
              <li aria-hidden="true">›</li>
              <li className="text-ink font-body">{t("title")}</li>
            </ol>
          </nav>
          <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
          <div className="bg-verified/10 border border-verified/30 rounded p-12 text-center">
            <p className="text-verified font-body font-semibold text-lg mb-4">
              {t("signedSuccess")}
            </p>
            <p className="text-ink-muted text-sm mb-8 max-w-md mx-auto">{t("signatureDesc")}</p>

            <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
              <Button onClick={handleDownloadJson} className="w-full sm:w-auto">
                {t("downloadJson")}
              </Button>
              <Button variant="outline" onClick={handleDownloadPdf} className="w-full sm:w-auto">
                {t("downloadPdf")}
              </Button>
            </div>
          </div>
        </section>
      )}

      {step === "error" && (
        <ErrorState
          title={ct("error")}
          description={formError ?? ct("generic")}
          onRetry={() => {
            setStep("reveal");
            setFormError(null);
          }}
        />
      )}
    </Layout>
  );
}
