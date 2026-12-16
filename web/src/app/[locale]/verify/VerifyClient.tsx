"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { publicClient } from "@/lib/viem";
import { keccak256, encodeAbiParameters, decodeAbiParameters } from "viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { groth16VerifierAbi } from "@/lib/groth16VerifierAbi";
import { formatAmountVND, formatDateVN } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { HashChip } from "@/components/ui/HashChip";
import { StampBadge } from "@/components/ui/StampBadge";
import { AddressChip } from "@/components/ui/AddressChip";
import { ErrorState } from "@/components/ui/ErrorState";
import { Button } from "@/components/ui/Button";
import { z } from "zod";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;
const VERIFIER_ADDRESS = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512" as const;

// ProposalType enum trong ReliefVault.sol: DISBURSE=0
const PROPOSAL_TYPE_DISBURSE = 0;
const PROPOSAL_STATUS_EXECUTED = 2;

type Tab = "hash" | "proof" | "receipt";

const positiveIntSchema = z
  .string()
  .min(1, "Vui lòng nhập mã đề xuất.")
  .regex(/^\d+$/, "Mã đề xuất phải là số nguyên.");

interface Proposal {
  id: bigint;
  pType: number;
  proposer: string;
  createdAt: bigint;
  eta: bigint;
  expiresAt: bigint;
  tier: number;
  status: number;
  flagged: boolean;
  payloadHash: `0x${string}`;
  evidenceRoot: `0x${string}`;
  metadataURI: string;
  signerSetVersion: bigint;
}

interface ExecutedLog {
  id: bigint;
  receiptHash: `0x${string}`;
  amount: bigint;
  payout: string;
  executedAt: bigint;
  blockNumber: bigint;
  transactionHash: `0x${string}`;
}

export function VerifyClient() {
  const t = useTranslations("verify");
  const ct = useTranslations("common");
  const chainId = Number(publicClient.chain?.id ?? 0);

  const [tab, setTab] = useState<Tab>("hash");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ---- Tab 1: Hash chứng từ ----
  const [hashFile, setHashFile] = useState<File | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [hashProposalId, setHashProposalId] = useState("");
  const [hashProposal, setHashProposal] = useState<Proposal | null>(null);
  const [hashComparison, setHashComparison] = useState<"match" | "mismatch" | "none">("none");

  // ---- Tab 2: Bằng chứng ZK ----
  const [proofJson, setProofJson] = useState("");
  const [proofProposalId, setProofProposalId] = useState("");
  const [proofVerification, setProofVerification] = useState<"valid" | "invalid" | "none">("none");

  // ---- Tab 3: Biên nhận ----
  const [receiptProposalId, setReceiptProposalId] = useState("");
  const [receiptProposal, setReceiptProposal] = useState<Proposal | null>(null);
  const [receiptLog, setReceiptLog] = useState<ExecutedLog | null>(null);
  const [receiptComputedHash, setReceiptComputedHash] = useState<string | null>(null);
  const [receiptComparison, setReceiptComparison] = useState<"match" | "mismatch" | "none">("none");

  const clearError = () => setError(null);
  const setErrorState = (msg: string) => {
    setError(msg);
    setIsLoading(false);
  };

  /** Đọc proposals(id) từ hợp đồng. */
  const readProposal = async (id: string): Promise<Proposal | null> => {
    try {
      const result = (await publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "proposals",
        args: [BigInt(id)],
      })) as unknown as Proposal;
      return result;
    } catch {
      return null;
    }
  };

  /** Tính SHA-256 của file, trả về hex 0x… */
  const computeFileHash = async (file: File): Promise<string> => {
    const arrayBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  /* ================= Tab 1: Hash ================= */

  const handleHashFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHashFile(file);
    setFileHash(null);
    setHashComparison("none");
    setHashProposal(null);
    setError(null);
    try {
      const hash = await computeFileHash(file);
      setFileHash(hash);
    } catch (err) {
      setErrorState(t("hashComputeFailed") + (err as Error).message);
    }
  };

  const handleHashVerify = async () => {
    if (!fileHash || !hashProposalId) {
      setError(t("hashNoProposal"));
      return;
    }
    const parsed = positiveIntSchema.safeParse(hashProposalId);
    if (!parsed.success) {
      setError(t("invalidProposalId"));
      return;
    }
    setIsLoading(true);
    setError(null);
    setHashComparison("none");
    setHashProposal(null);
    try {
      const proposal = await readProposal(hashProposalId);
      if (!proposal) {
        setError(t("hashNoProposal"));
        setIsLoading(false);
        return;
      }
      setHashProposal(proposal);
      setHashComparison(fileHash === proposal.evidenceRoot ? "match" : "mismatch");
    } catch (err) {
      setErrorState(t("proposalReadFailed") + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ================= Tab 2: ZK Proof ================= */

  const handleProofVerify = async () => {
    const parsed = z
      .object({
        proposalId: positiveIntSchema,
        proofJson: z.string().min(1, "Vui lòng dán bằng chứng JSON."),
      })
      .safeParse({ proposalId: proofProposalId, proofJson });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t("invalidData"));
      return;
    }

    setIsLoading(true);
    setError(null);
    setProofVerification("none");

    try {
      let proof: {
        pA: string[];
        pB: string[][];
        pC: string[];
        pubSignals: string[];
      };
      try {
        proof = JSON.parse(proofJson);
      } catch {
        setError(t("invalidProofJson"));
        setIsLoading(false);
        return;
      }

      if (!proof.pA || !Array.isArray(proof.pA) || proof.pA.length !== 2) {
        setError(t("proofPAInvalid"));
        setIsLoading(false);
        return;
      }
      if (!proof.pB || !Array.isArray(proof.pB) || proof.pB.length !== 2) {
        setError(t("proofPBInvalid"));
        setIsLoading(false);
        return;
      }
      if (!proof.pC || !Array.isArray(proof.pC) || proof.pC.length !== 2) {
        setError(t("proofPCInvalid"));
        setIsLoading(false);
        return;
      }
      if (!proof.pubSignals || !Array.isArray(proof.pubSignals) || proof.pubSignals.length !== 7) {
        setError(t("proofPubSignalsInvalid"));
        setIsLoading(false);
        return;
      }

      const pA: [bigint, bigint] = [BigInt(proof.pA[0] ?? "0"), BigInt(proof.pA[1] ?? "0")];
      const pB: readonly [readonly [bigint, bigint], readonly [bigint, bigint]] = [
        [BigInt(proof.pB[0]?.[0] ?? "0"), BigInt(proof.pB[0]?.[1] ?? "0")],
        [BigInt(proof.pB[1]?.[0] ?? "0"), BigInt(proof.pB[1]?.[1] ?? "0")],
      ];
      const pC: [bigint, bigint] = [BigInt(proof.pC[0] ?? "0"), BigInt(proof.pC[1] ?? "0")];
      const pubSignals: [bigint, bigint, bigint, bigint, bigint, bigint, bigint] = [
        BigInt(proof.pubSignals[0] ?? "0"),
        BigInt(proof.pubSignals[1] ?? "0"),
        BigInt(proof.pubSignals[2] ?? "0"),
        BigInt(proof.pubSignals[3] ?? "0"),
        BigInt(proof.pubSignals[4] ?? "0"),
        BigInt(proof.pubSignals[5] ?? "0"),
        BigInt(proof.pubSignals[6] ?? "0"),
      ];

      const isValid = (await publicClient.readContract({
        address: VERIFIER_ADDRESS,
        abi: groth16VerifierAbi,
        functionName: "verifyProof",
        args: [pA, pB, pC, pubSignals],
      })) as boolean;

      setProofVerification(isValid ? "valid" : "invalid");
    } catch (err) {
      setErrorState(t("proofVerifyFailed") + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ================= Tab 3: Receipt recompute ================= */

  const handleReceiptRecompute = async () => {
    const parsed = positiveIntSchema.safeParse(receiptProposalId);
    if (!parsed.success) {
      setError(t("invalidProposalId"));
      return;
    }

    setIsLoading(true);
    setError(null);
    setReceiptProposal(null);
    setReceiptLog(null);
    setReceiptComputedHash(null);
    setReceiptComparison("none");

    try {
      const proposal = await readProposal(receiptProposalId);
      if (!proposal) {
        setError(t("receiptNotFound"));
        setIsLoading(false);
        return;
      }
      setReceiptProposal(proposal);

      if (proposal.status !== PROPOSAL_STATUS_EXECUTED) {
        setError(t("receiptNotExecuted"));
        setIsLoading(false);
        return;
      }

      // Lấy sự kiện Executed của đề xuất này.
      const events = await publicClient.getContractEvents({
        address: CONTRACT_ADDRESS,
        abi: reliefVaultAbi,
        eventName: "Executed",
        fromBlock: BigInt(0),
      });

      const found = events.find((e) => e.args.id === BigInt(receiptProposalId));
      if (!found) {
        setError(t("receiptNotFound"));
        setIsLoading(false);
        return;
      }

      const log: ExecutedLog = {
        id: BigInt(found.args.id as unknown as string),
        receiptHash: found.args.receiptHash as `0x${string}`,
        amount: BigInt(found.args.amount as unknown as string),
        payout: found.args.payout as `0x${string}`,
        executedAt: BigInt(found.args.executedAt as unknown as string),
        blockNumber: BigInt(found.blockNumber as unknown as string),
        transactionHash: found.transactionHash as `0x${string}`,
      };
      setReceiptLog(log);

      // Tính lại receiptHash theo loại đề xuất.
      let computedHash: string | null = null;
      if (proposal.pType === PROPOSAL_TYPE_DISBURSE) {
        const payloadBytes = (await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: reliefVaultAbi,
          functionName: "proposalPayloads",
          args: [BigInt(receiptProposalId)],
        })) as unknown as `0x${string}`;

        const decoded = decodeAbiParameters(
          [
            { name: "campaignId", type: "uint32" },
            { name: "token", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "payout", type: "address" },
            { name: "categoryId", type: "uint8" },
            { name: "roundId", type: "uint32" },
            { name: "registryVersion", type: "uint32" },
            { name: "nullifierHash", type: "bytes32" },
            { name: "pA", type: "uint256[2]" },
            { name: "pB", type: "uint256[2][2]" },
            { name: "pC", type: "uint256[2]" },
          ],
          payloadBytes,
        ) as unknown as {
          campaignId: number;
          token: string;
          amount: bigint;
          payout: string;
          categoryId: number;
          roundId: number;
          registryVersion: number;
          nullifierHash: `0x${string}`;
          pA: [bigint, bigint];
          pB: [bigint, bigint][];
          pC: [bigint, bigint];
        };

        computedHash = keccak256(
          encodeAbiParameters(
            [
              { type: "uint256" },
              { type: "address" },
              { type: "uint256" },
              { type: "uint256" },
              { type: "address" },
              { type: "uint256" },
              { type: "address" },
              { type: "bytes32" },
              { type: "bytes32" },
              { type: "uint256" },
            ],
            [
              BigInt(chainId),
              CONTRACT_ADDRESS,
              BigInt(receiptProposalId),
              BigInt(decoded.campaignId),
              decoded.token as `0x${string}`,
              decoded.amount,
              decoded.payout as `0x${string}`,
              proposal.evidenceRoot,
              decoded.nullifierHash,
              log.executedAt,
            ],
          ),
        );
      } else {
        computedHash = keccak256(
          encodeAbiParameters(
            [{ type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "bytes32" }],
            [BigInt(chainId), CONTRACT_ADDRESS, BigInt(receiptProposalId), proposal.payloadHash],
          ),
        );
      }

      setReceiptComputedHash(computedHash);
      setReceiptComparison(computedHash === log.receiptHash ? "match" : "mismatch");
    } catch (err) {
      setErrorState(t("receiptComputeFailed") + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ================= Render helpers ================= */

  const matchClass = (match: "match" | "mismatch" | "none") => {
    if (match === "match") return "text-verified";
    if (match === "mismatch") return "text-danger";
    return "text-ink-muted";
  };

  const tabButton = (next: Tab, labelKey: string) => {
    const active = tab === next;
    return (
      <Button
        onClick={() => setTab(next)}
        variant={active ? "default" : "outline"}
        className={active ? "bg-accent text-white border-accent" : "text-ink hover:bg-surface"}
      >
        {t(labelKey)}
      </Button>
    );
  };

  /* ================= Evidence sidebar ================= */

  const hashSidebar = (
    <div className="space-y-6">
      <div className="bg-surface border border-rule rounded p-6">
        <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("hashResult")}</h3>
        {fileHash && (
          <div className="space-y-4">
            <HashChip value={fileHash} label={t("hashFile")} />
            {hashProposal && (
              <HashChip value={hashProposal.evidenceRoot} label={t("hashEvidenceRootLabel")} />
            )}
          </div>
        )}
        {hashComparison !== "none" && (
          <div className="mt-6 pt-6 border-t border-rule">
            <StampBadge verified={hashComparison === "match"} />
            <p className={`mt-2 text-sm font-body ${matchClass(hashComparison)}`}>
              {hashComparison === "match"
                ? t("hashMatch").replace("#{id}", hashProposalId)
                : t("hashMismatch")}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  const proofSidebar = (
    <div className="bg-surface border border-rule rounded p-6">
      <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("proofVerify")}</h3>
      {proofVerification !== "none" && (
        <div className="space-y-4">
          <StampBadge verified={proofVerification === "valid"} />
          <p
            className={`text-sm font-body ${matchClass(proofVerification === "valid" ? "match" : "mismatch")}`}
          >
            {proofVerification === "valid" ? t("proofValid") : t("proofInvalid")}
          </p>
        </div>
      )}
    </div>
  );

  const receiptSidebar = (
    <div className="space-y-6">
      {receiptProposal && (
        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("receiptResult")}</h3>
          <dl className="space-y-4">
            <div>
              <dt className="text-ink-muted text-xs font-body">{t("verifyId")}</dt>
              <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                #{receiptProposal.id.toString()}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted text-xs font-body">{t("verifyExecutedAt")}</dt>
              <dd className="text-ink font-body text-sm mt-1">
                {receiptLog ? formatDateVN(Number(receiptLog.executedAt) * 1000) : "—"}
              </dd>
            </div>
          </dl>
        </div>
      )}
      {receiptComparison !== "none" && (
        <div className="bg-surface border border-rule rounded p-6">
          <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("receiptResult")}</h3>
          <StampBadge verified={receiptComparison === "match"} />
          <p className={`mt-2 text-sm font-body ${matchClass(receiptComparison)}`}>
            {receiptComparison === "match" ? t("receiptMatch") : t("receiptMismatch")}
          </p>
          {receiptComputedHash && (
            <HashChip
              value={receiptComputedHash}
              label={t("receiptComputedHash")}
              className="mt-4 w-full"
            />
          )}
          {receiptLog && (
            <HashChip
              value={receiptLog.receiptHash}
              label={t("receiptOnChainHash")}
              className="mt-2 w-full"
            />
          )}
        </div>
      )}
      <div className="bg-surface border border-rule rounded p-6">
        <h3 className="text-18 font-display font-semibold text-ink mb-4">{ct("verifyOnChain")}</h3>
        <p className="text-ink-muted text-sm">{t("tabHint")}</p>
      </div>
    </div>
  );

  const evidenceSidebar =
    tab === "hash" ? hashSidebar : tab === "proof" ? proofSidebar : receiptSidebar;

  /* ================= Main content ================= */

  return (
    <Layout evidence={evidenceSidebar}>
      <section className="mb-10">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-6">{t("tabHint")}</p>

        {error && <ErrorState title={ct("error")} description={error} onRetry={clearError} />}

        <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 mb-8 border-b border-rule pb-4">
          {tabButton("hash", "hashTab")}
          {tabButton("proof", "proofTab")}
          {tabButton("receipt", "receiptTab")}
        </div>

        {/* Tab 1: Hash chứng từ */}
        {tab === "hash" && (
          <section className="mb-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleHashVerify();
              }}
              className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl"
            >
              <div className="space-y-4">
                <label className="flex flex-col gap-2 text-sm font-body text-ink">
                  <span>{t("hashDropzone")}</span>
                  <p className="text-ink-muted text-xs">{t("dropHint")}</p>
                </label>
                <div>
                  <input
                    id="hashFile"
                    type="file"
                    onChange={handleHashFileChange}
                    className="block w-full text-sm text-ink-muted file:mr-4 file:py-1.5 file:px-4 file:rounded file:border file:border-rule file:text-sm file:font-body"
                    aria-label={t("hashFile")}
                  />
                </div>
                {fileHash && (
                  <div className="space-y-2">
                    <dt className="text-ink-muted text-xs font-body">{t("hashResult")}</dt>
                    <HashChip value={fileHash} label={t("hashFile")} />
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <label className="flex flex-col gap-2 text-sm font-body text-ink">
                  <span>{t("hashCompareLabel")}</span>
                </label>
                <input
                  type="text"
                  value={hashProposalId}
                  onChange={(e) => setHashProposalId(e.target.value)}
                  placeholder="Nhập mã đề xuất (ví dụ: 1)"
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </div>

              <Button
                type="submit"
                disabled={isLoading || !fileHash || !hashProposalId}
                className="w-full"
              >
                {isLoading ? ct("loading") : t("hashCompare")}
              </Button>
            </form>

            {hashComparison !== "none" && hashProposal && (
              <div className="mt-6 p-6 rounded border bg-surface border-rule">
                <StampBadge verified={hashComparison === "match"} />
                <p className={`mt-2 text-sm font-body ${matchClass(hashComparison)}`}>
                  {hashComparison === "match"
                    ? t("hashMatch").replace("#{id}", hashProposalId.toString())
                    : t("hashMismatch")}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Bằng chứng ZK */}
        {tab === "proof" && (
          <section className="mb-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleProofVerify();
              }}
              className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl"
            >
              <div className="space-y-4">
                <label className="flex flex-col gap-2 text-sm font-body text-ink">
                  <span>{t("proofInput")}</span>
                  <p className="text-ink-muted text-xs">{t("proofHint")}</p>
                </label>
                <textarea
                  value={proofJson}
                  onChange={(e) => setProofJson(e.target.value)}
                  rows={12}
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  placeholder='{"pA": ["...", "..."], "pB": [[...], [...]], "pC": ["...", "..."], "pubSignals": ["...", ...]}'
                />
              </div>

              <div className="space-y-4">
                <label className="flex flex-col gap-2 text-sm font-body text-ink">
                  <span>{t("proofProposalIdLabel")}</span>
                </label>
                <input
                  type="text"
                  value={proofProposalId}
                  onChange={(e) => setProofProposalId(e.target.value)}
                  placeholder="Nhập mã đề xuất (ví dụ: 1)"
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </div>

              <Button
                type="submit"
                disabled={isLoading || !proofJson || !proofProposalId}
                className="w-full"
              >
                {isLoading ? ct("loading") : t("proofVerify")}
              </Button>
            </form>

            {proofVerification !== "none" && (
              <div className="mt-6 p-6 rounded border bg-surface border-rule">
                <StampBadge verified={proofVerification === "valid"} />
                <p
                  className={`mt-2 text-sm font-body ${matchClass(proofVerification === "valid" ? "match" : "mismatch")}`}
                >
                  {proofVerification === "valid" ? t("proofValid") : t("proofInvalid")}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Biên nhận */}
        {tab === "receipt" && (
          <section className="mb-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleReceiptRecompute();
              }}
              className="bg-surface border border-rule rounded p-8 space-y-6 max-w-xl"
            >
              <div className="space-y-4">
                <label className="flex flex-col gap-2 text-sm font-body text-ink">
                  <span>{t("receiptId")}</span>
                </label>
                <input
                  type="text"
                  value={receiptProposalId}
                  onChange={(e) => setReceiptProposalId(e.target.value)}
                  placeholder="Nhập mã đề xuất (ví dụ: 1)"
                  className="rounded border border-rule bg-transparent px-4 py-2 text-sm font-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </div>

              <Button type="submit" disabled={isLoading || !receiptProposalId} className="w-full">
                {isLoading ? ct("loading") : t("receiptRecompute")}
              </Button>
            </form>

            {receiptComparison !== "none" && receiptLog && receiptProposal && (
              <div className="mt-6 p-6 rounded border bg-surface border-rule space-y-4">
                <StampBadge verified={receiptComparison === "match"} />
                <p className={`text-sm font-body ${matchClass(receiptComparison)}`}>
                  {receiptComparison === "match" ? t("receiptMatch") : t("receiptMismatch")}
                </p>
                <HashChip
                  value={receiptComputedHash ?? ""}
                  label={t("receiptComputedHash")}
                  className="w-full"
                />
                <HashChip
                  value={receiptLog.receiptHash}
                  label={t("receiptOnChainHash")}
                  className="w-full"
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <dt className="text-ink-muted text-xs font-body">{t("verifyAmount")}</dt>
                    <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                      {formatAmountVND(receiptLog.amount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted text-xs font-body">{t("verifyPayout")}</dt>
                    <dd className="text-ink font-body text-sm truncate max-w-full mt-1">
                      <AddressChip address={receiptLog.payout} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted text-xs font-body">{t("verifyBlock")}</dt>
                    <dd className="text-ink font-mono tabular-nums text-sm mt-1">
                      #{receiptLog.blockNumber.toString()}
                    </dd>
                  </div>
                </div>
              </div>
            )}

            {receiptProposal &&
              receiptProposal.status !== PROPOSAL_STATUS_EXECUTED &&
              !receiptLog && (
                <div className="mt-6 p-6 rounded border bg-surface border-rule">
                  <p className="text-sm text-danger font-body">{t("receiptNotExecuted")}</p>
                </div>
              )}
          </section>
        )}
      </section>
    </Layout>
  );
}
