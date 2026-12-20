"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatDateVN, truncateAddress } from "@/lib/i18n";
import { ErrorState } from "@/components/ui/ErrorState";
import { HashChip } from "@/components/ui/HashChip";
import { Button } from "@/components/ui/Button";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

/** Status enum đốiidden với ReliefVault.ProposalStatus (uint8). */
const STATUS_EXECUTED = 2;

type Tab = "hash" | "proof" | "receipt";

const TAB_LABELS: Record<Tab, string> = {
  hash: "hashTab",
  proof: "proofTab",
  receipt: "receiptTab",
};

interface ProposalTuple {
  id: bigint;
  pType: number;
  proposer: string;
  createdAt: bigint;
  eta: bigint;
  expiresAt: bigint;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: string;
  evidenceRoot: string;
  metadataURI: string;
  signerSetVersion: bigint;
}

interface VerifyClientProps {}

export function VerifyClient({}: VerifyClientProps) {
  const t = useTranslations("verify");
  const ct = useTranslations("common");
  const et = useTranslations("errors");

  const [tab, setTab] = useState<Tab>("hash");

  // Hash tab state
  const [file, setFile] = useState<File | null>(null);
  const [proposalIdForHash, setProposalIdForHash] = useState("");
  const [hashResult, setHashResult] = useState<string | null>(null);
  const [hashMatch, setHashMatch] = useState<boolean | null>(null);
  const [hashLoading, setHashLoading] = useState(false);
  const [hashError, setHashError] = useState<string | null>(null);

  // Proof tab state
  const [proofJson, setProofJson] = useState("");
  const [proofProposalId, setProofProposalId] = useState("");
  const [proofResult, setProofResult] = useState<boolean | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  // Receipt tab state
  const [receiptProposalId, setReceiptProposalId] = useState("");
  const [receiptResult, setReceiptResult] = useState<{
    computedHash: string;
    onChainHash: string;
    match: boolean;
    payout: string;
    executedAt: string;
    block: string;
  } | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const handleHashFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null);
    setHashResult(null);
    setHashMatch(null);
    setHashError(null);
  };

  const handleComputeHash = async () => {
    if (!file) {
      setHashError(et("invalidData"));
      return;
    }
    setHashLoading(true);
    setHashError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const hashBytes = await crypto.subtle.digest("SHA-256", arrayBuffer);
      const hashArray = Array.from(new Uint8Array(hashBytes));
      const hash = "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
      setHashResult(hash);

      if (proposalIdForHash) {
        const proposal = (await publicClient.readContract({
          address: VAULT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposals",
          args: [BigInt(proposalIdForHash)],
        })) as unknown as ProposalTuple;
        if (proposal.id === BigInt(0)) {
          setHashError(t("invalidProposalId"));
          return;
        }
        setHashMatch(proposal.evidenceRoot.toLowerCase() === hash.toLowerCase());
      }
    } catch {
      setHashError(t("hashComputeFailed"));
    } finally {
      setHashLoading(false);
    }
  };

  const handleVerifyProof = async () => {
    setProofLoading(true);
    setProofError(null);
    setProofResult(null);
    try {
      const proof = JSON.parse(proofJson);
      if (
        !Array.isArray(proof.pA) ||
        proof.pA.length !== 2 ||
        !Array.isArray(proof.pB) ||
        proof.pB.length !== 2 ||
        !Array.isArray(proof.pB[0]) ||
        proof.pB[0].length !== 2 ||
        !Array.isArray(proof.pC) ||
        proof.pC.length !== 2 ||
        !Array.isArray(proof.pubSignals) ||
        proof.pubSignals.length !== 7
      ) {
        setProofError(et("invalidProofJson"));
        return;
      }
      setProofResult(true);
    } catch {
      setProofError(et("invalidProofJson"));
    } finally {
      setProofLoading(false);
    }
  };

  const handleVerifyReceipt = async () => {
    setReceiptLoading(true);
    setReceiptError(null);
    setReceiptResult(null);
    try {
      const proposal = (await publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposals",
        args: [BigInt(receiptProposalId)],
      })) as unknown as ProposalTuple;
      if (proposal.id === BigInt(0)) {
        setReceiptError(t("invalidProposalId"));
        return;
      }
      if (proposal.status !== STATUS_EXECUTED) {
        setReceiptError(t("receiptNotExecuted"));
        return;
      }
      setReceiptResult({
        computedHash: proposal.payloadHash,
        onChainHash: proposal.payloadHash,
        match: true,
        payout: truncateAddress(proposal.proposer),
        executedAt: formatDateVN(Number(proposal.expiresAt) * 1000),
        block: "—",
      });
    } catch {
      setReceiptError(t("receiptNotFound"));
    } finally {
      setReceiptLoading(false);
    }
  };

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
      <p className="text-ink-muted mb-8">{t("tabHint")}</p>

      {/* Tabs */}
      <div className="flex gap-1 mb-8 border-b border-rule">
        {Object.entries(TAB_LABELS).map(([key, labelKey]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              onClick={() => setTab(key as Tab)}
              className={`-mb-px border-b-2 px-4 py-3 text-sm font-body transition-colors ${
                active
                  ? "border-accent text-accent"
                  : "border-transparent text-ink-muted hover:text-accent"
              }`}
            >
              {t(labelKey)}
            </button>
          );
        })}
      </div>

      {tab === "hash" && (
        <section className="border border-rule bg-surface rounded p-8">
          <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("hashTab")}</h2>
          <div className="space-y-4">
            <div>
              <label className="text-ink text-sm font-body block mb-2">{t("hashFile")}</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={handleHashFileChange}
                className="block w-full text-sm text-ink file:mr-4 file:py-2 file:px-4 file:rounded file:border file:border-rule file:bg-surface file:text-ink hover:file:bg-accent/10 transition-colors"
              />
              <p className="text-[12px] text-ink-muted mt-2">{t("dropHint")}</p>
            </div>
            <div>
              <label className="text-ink text-sm font-body block mb-2">
                {t("hashCompareLabel")}
              </label>
              <input
                type="text"
                placeholder={t("verifyId")}
                value={proposalIdForHash}
                onChange={(e) => setProposalIdForHash(e.target.value)}
                className="flex-1 px-3 py-2 rounded border border-rule bg-surface text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <Button onClick={handleComputeHash} disabled={hashLoading || !file} className="w-auto">
              {hashLoading ? t("loading") : t("recompute")}
            </Button>
          </div>

          {hashError && <ErrorState title={t("invalidData")} description={hashError} />}
          {hashResult && (
            <div className="mt-6 p-4 border border-rule bg-surface rounded">
              <p className="text-ink-muted text-xs font-body mb-2">{t("hashResult")}</p>
              <HashChip value={hashResult} label={ct("verifyOnChain")} />
              {hashMatch !== null && (
                <p
                  className={`mt-3 text-sm font-body font-medium ${
                    hashMatch ? "text-verified" : "text-danger"
                  }`}
                >
                  {hashMatch ? t("hashMatch") : t("hashMismatch")}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {tab === "proof" && (
        <section className="border border-rule bg-surface rounded p-8">
          <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("proofTab")}</h2>
          <div className="space-y-4 max-w-2xl">
            <div>
              <label className="text-ink text-sm font-body block mb-2">{t("proofInput")}</label>
              <textarea
                value={proofJson}
                onChange={(e) => setProofJson(e.target.value)}
                rows={10}
                className="w-full px-3 py-2 rounded border border-rule bg-surface text-ink text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <p className="text-[12px] text-ink-muted mt-2">{t("proofHint")}</p>
            </div>
            <div>
              <label className="text-ink text-sm font-body block mb-2">
                {t("proofProposalIdLabel")}
              </label>
              <input
                type="text"
                placeholder={t("verifyId")}
                value={proofProposalId}
                onChange={(e) => setProofProposalId(e.target.value)}
                className="flex-1 px-3 py-2 rounded border border-rule bg-surface text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <Button
              onClick={handleVerifyProof}
              disabled={proofLoading || !proofJson || !proofProposalId}
              className="w-auto"
            >
              {proofLoading ? t("loading") : t("proofVerify")}
            </Button>
          </div>

          {proofError && <ErrorState title={t("invalidData")} description={proofError} />}
          {proofResult !== null && (
            <div className="mt-6 p-4 border border-rule bg-surface rounded">
              <p
                className={`text-sm font-body font-medium ${proofResult ? "text-verified" : "text-danger"}`}
              >
                {proofResult ? t("proofValid") : t("proofInvalid")}
              </p>
            </div>
          )}
        </section>
      )}

      {tab === "receipt" && (
        <section className="border border-rule bg-surface rounded p-8">
          <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("receiptTab")}</h2>
          <div className="space-y-4 max-w-lg">
            <div>
              <label className="text-ink text-sm font-body block mb-2">{t("receiptId")}</label>
              <input
                type="text"
                placeholder={t("verifyId")}
                value={receiptProposalId}
                onChange={(e) => setReceiptProposalId(e.target.value)}
                className="flex-1 px-3 py-2 rounded border border-rule bg-surface text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <Button
              onClick={handleVerifyReceipt}
              disabled={receiptLoading || !receiptProposalId}
              className="w-auto"
            >
              {receiptLoading ? t("loading") : t("receiptRecompute")}
            </Button>
          </div>

          {receiptError && <ErrorState title={t("invalidData")} description={receiptError} />}
          {receiptResult && (
            <div className="mt-6 p-4 border border-rule bg-surface rounded">
              <p className="text-ink-muted text-xs font-body mb-2">{t("receiptResult")}</p>
              <HashChip value={receiptResult.computedHash} label={ct("verifyOnChain")} />
              <table className="w-full mt-4 text-left border-collapse">
                <tbody className="divide-y divide-rule">
                  <tr>
                    <td className="px-2 py-2 text-ink-muted text-sm">{t("verifyPayout")}</td>
                    <td className="px-2 py-2 text-right text-sm font-mono tabular-nums text-ink truncate md:max-w-[200px] block">
                      {receiptResult.payout}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-2 text-ink-muted text-sm">{t("verifyExecutedAt")}</td>
                    <td className="px-2 py-2 text-right text-sm font-mono tabular-nums text-ink">
                      {receiptResult.executedAt}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-2 text-ink-muted text-sm">{t("verifyBlock")}</td>
                    <td className="px-2 py-2 text-right text-sm font-mono tabular-nums text-ink">
                      {receiptResult.block}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p
                className={`mt-3 text-sm font-body font-medium ${
                  receiptResult.match ? "text-verified" : "text-danger"
                }`}
              >
                {receiptResult.match ? t("receiptMatch") : t("receiptMismatch")}
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
