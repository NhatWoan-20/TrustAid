"use client";

import { useTranslations } from "next-intl";
import { useState, useEffect } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { formatAmountVND, truncateAddress } from "@/lib/i18n";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";
const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

type WizardStep = "type" | "data" | "evidence" | "proof" | "review" | "submit" | "success";

interface FormData {
  pType: number;
  amount: string;
  payout: string;
  tier: number;
  eta: string;
  docType: string;
  file: File | null;
}

export default function NewProposalPage() {
  const t = useTranslations("admin");
  const pw = useTranslations("proposalWizard");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [step, setStep] = useState<WizardStep>("type");
  const [form, setForm] = useState<FormData>({
    pType: 0,
    amount: "",
    payout: "",
    tier: 1,
    eta: "86400",
    docType: "",
    file: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [payloadHash, setPayloadHash] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  // Fetch role from session (F-05 fix — previously hardcoded "OPERATOR")
  useEffect(() => {
    let mounted = true;
    fetch(`${API_BASE}/v1/auth/session`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (mounted && data?.role) setUserRole(data.role);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const PTYPE_LABELS: Record<number, string> = {
    0: pw("typeDisburse"),
    1: pw("typeSetRegistryRoot"),
    2: pw("typeAddSigner"),
    3: pw("typeRemoveSigner"),
    4: pw("typeSetThresholdTable"),
    5: pw("typeSetLimits"),
  };

  const TIER_LABELS: Record<number, string> = {
    1: pw("tier1"),
    2: pw("tier2"),
    3: pw("tier3"),
  };

  const total = 6;
  const stepIndex = (() => {
    switch (step) {
      case "type":
        return 1;
      case "data":
        return 2;
      case "evidence":
        return 3;
      case "proof":
        return 4;
      case "review":
        return 5;
      default:
        return 6;
    }
  })();

  const handlePTypeChange = (value: string) => {
    setForm((prev) => ({ ...prev, pType: Number(value) }));
  };

  const handleNext = () => {
    const order: WizardStep[] = ["type", "data", "evidence", "proof", "review", "submit"];
    const idx = order.indexOf(step);
    if (idx < order.length - 1) setStep(order[idx + 1] as WizardStep);
  };

  const handleBack = () => {
    const order: WizardStep[] = ["type", "data", "evidence", "proof", "review", "submit"];
    const idx = order.indexOf(step);
    if (idx > 0) setStep(order[idx - 1] as WizardStep);
  };

  const handleSubmit = async () => {
    if (!walletClient || !walletAddress) {
      setError(et("walletRequired"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // 1. Gọi backend draft để lấy payloadHash + typed data
      const draftRes = await fetch(`${API_BASE}/v1/proposals/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          pType: form.pType,
          payload: "0x",
          evidenceRoot: "0x0000000000000000000000000000000000000000000000000000000000000000",
          metadataURI: "",
          chainId: 31337,
          verifyingContract: CONTRACT_ADDRESS,
          deadline: BigInt(Math.floor(Date.now() / 1000) + 86400),
        }),
      });
      if (!draftRes.ok) throw new Error(et("generic"));
      const draft = await draftRes.json();
      setPayloadHash(draft.payloadHash);

      // 2. Gửi createProposal trên-chain
      await walletClient.writeContract({
        address: CONTRACT_ADDRESS as `0x${string}`,
        abi: reliefVaultAbi,
        functionName: "createProposal",
        args: [BigInt(form.pType), "0x" as `0x${string}`, draft.evidenceRoot as `0x${string}`, ""],
      });

      setProposalId(draft.payloadHash); // fallback hiển thị
      setStep("success");
    } catch (err: unknown) {
      setLoading(false);
      setError(err instanceof Error ? err.message : pw("error"));
    } finally {
      if (step !== "success") setLoading(false);
    }
  };

  const canNext = (() => {
    switch (step) {
      case "type":
        return true;
      case "data":
        return form.amount.length > 0 && form.payout.length > 0;
      case "evidence":
        return form.docType.length > 0 && !!form.file;
      case "proof":
        return true;
      case "review":
        return true;
      default:
        return false;
    }
  })();

  return (
    <AdminLayout
      user={{ address: walletAddress ?? "", role: userRole ?? null }}
      onLogout={() => {}}
    >
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/admin" className="hover:text-accent transition-colors">
              {t("nav.dashboard")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">{pw("title")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{pw("title")}</h1>
      <p className="text-ink-muted mb-10">{pw("step", { step: stepIndex, total })}</p>

      {error && (
        <ErrorState
          title={pw("error")}
          description={et("generic")}
          onRetry={() => setError(null)}
        />
      )}

      {/* STEP 1: Type */}
      {step === "type" && (
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{pw("stepType")}</h2>
          <p className="text-ink-muted text-sm font-body">
            Chọn loại đề xuất bạn muốn tạo. Mỗi loại sẽ có quy trình phê duyệt và ngưỡng quorum khác
            nhau.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(PTYPE_LABELS).map(([key, label]) => (
              <Button
                key={key}
                variant="outline"
                onClick={() => handlePTypeChange(key)}
                className={`w-full text-left ${form.pType === Number(key) ? "bg-accent text-white border-accent" : ""}`}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={handleBack} disabled className="w-auto">
              {ct("back")}
            </Button>
            <Button onClick={handleNext} className="w-auto">
              {ct("continue")} →
            </Button>
          </div>
        </section>
      )}

      {/* STEP 2: Data */}
      {step === "data" && (
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{pw("stepData")}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-ink text-sm font-body">{pw("amount")}</label>
              <input
                type="text"
                value={form.amount}
                onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder={pw("amountPlaceholder")}
                className="rounded border border-rule bg-surface px-3 py-2 text-sm font-mono text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-ink text-sm font-body">{pw("payout")}</label>
              <input
                type="text"
                value={form.payout}
                onChange={(e) => setForm((prev) => ({ ...prev, payout: e.target.value }))}
                placeholder={pw("payoutPlaceholder")}
                className="rounded border border-rule bg-surface px-3 py-2 text-sm font-mono text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-ink text-sm font-body">{pw("tier")}</label>
              <select
                value={String(form.tier)}
                onChange={(e) => setForm((prev) => ({ ...prev, tier: Number(e.target.value) }))}
                className="rounded border border-rule bg-surface px-3 py-2 text-sm font-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {[1, 2, 3].map((t) => (
                  <option key={t} value={String(t)}>
                    {TIER_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-ink text-sm font-body">{pw("eta")}</label>
            <input
              type="text"
              value={form.eta}
              onChange={(e) => setForm((prev) => ({ ...prev, eta: e.target.value }))}
              placeholder={pw("etaPlaceholder")}
              className="rounded border border-rule bg-surface px-3 py-2 text-sm font-mono text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <p className="text-ink-muted text-xs font-body">{pw("etaDesc")}</p>
          </div>
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={handleBack} className="w-auto">
              ← {ct("back")}
            </Button>
            <Button onClick={handleNext} disabled={!canNext} className="w-auto">
              {ct("continue")} →
            </Button>
          </div>
        </section>
      )}

      {/* STEP 3: Evidence */}
      {step === "evidence" && (
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{pw("stepEvidence")}</h2>
          <p className="text-ink-muted text-sm font-body">{pw("evidenceDesc")}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-ink text-sm font-body">{pw("docType")}</label>
              <input
                type="text"
                value={form.docType}
                onChange={(e) => setForm((prev) => ({ ...prev, docType: e.target.value }))}
                placeholder={pw("docTypePlaceholder")}
                className="rounded border border-rule bg-surface px-3 py-2 text-sm font-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-ink text-sm font-body">{pw("file")}</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setForm((prev) => ({ ...prev, file }));
                }}
                className="rounded border border-rule bg-surface px-3 py-2 text-sm font-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
          </div>
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={handleBack} className="w-auto">
              ← {ct("back")}
            </Button>
            <Button onClick={handleNext} disabled={!canNext} className="w-auto">
              {ct("continue")} →
            </Button>
          </div>
        </section>
      )}

      {/* STEP 4: Proof */}
      {step === "proof" && (
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{pw("stepProof")}</h2>
          <p className="text-ink-muted text-sm font-body">{pw("proofDesc")}</p>
          <div className="flex items-center gap-3">
            <Button
              onClick={() => {
                setStep("review");
              }}
              disabled={loading}
              className="w-auto"
            >
              {loading ? pw("proofGenerated") : pw("generateProof")}
            </Button>
            <span className="text-ink-muted text-xs font-body">
              Bằng chứng ZK sẽ được tạo cho người thụ hưởng (selective disclosure).
            </span>
          </div>
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={handleBack} className="w-auto">
              ← {ct("back")}
            </Button>
            <Button onClick={handleNext} className="w-auto">
              {ct("continue")} →
            </Button>
          </div>
        </section>
      )}

      {/* STEP 5: Review */}
      {step === "review" && (
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{pw("stepReview")}</h2>
          <p className="text-ink-muted text-sm font-body">{pw("reviewDesc")}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <span className="text-ink-muted text-xs block">{pw("type")}</span>
              <span className="text-ink font-body">{PTYPE_LABELS[form.pType]}</span>
            </div>
            <div>
              <span className="text-ink-muted text-xs block">{pw("amount")}</span>
              <span className="text-ink font-mono tabular-nums">
                {form.amount ? formatAmountVND(BigInt(form.amount)) : ct("empty")}
              </span>
            </div>
            <div>
              <span className="text-ink-muted text-xs block">{pw("payout")}</span>
              <span className="text-ink font-mono tabular-nums truncate">
                {truncateAddress(form.payout)}
              </span>
            </div>
            <div>
              <span className="text-ink-muted text-xs block">{pw("tier")}</span>
              <span className="text-ink font-body">{TIER_LABELS[form.tier]}</span>
            </div>
            <div>
              <span className="text-ink-muted text-xs block">{pw("eta")}</span>
              <span className="text-ink font-mono tabular-nums">{form.eta}s</span>
            </div>
            <div>
              <span className="text-ink-muted text-xs block">{pw("evidenceRoot")}</span>
              <span className="text-ink font-mono tabular-nums truncate block">0x0000…0000</span>
            </div>
          </div>
          {payloadHash && (
            <div className="mt-4 p-3 rounded border border-rule bg-[#faf8f2]">
              <span className="text-ink-muted text-xs block">{pw("payloadHash")}</span>
              <span className="text-ink font-mono text-xs tabular-nums break-all">
                {payloadHash}
              </span>
            </div>
          )}
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={handleBack} className="w-auto">
              ← {ct("back")}
            </Button>
            <Button onClick={handleSubmit} disabled={loading || !walletClient} className="w-auto">
              {loading ? pw("creating") : pw("createProposal")}
            </Button>
          </div>
        </section>
      )}

      {/* STEP 6: Success */}
      {step === "success" && (
        <EmptyState
          title={pw("success")}
          description={pw("successDesc", { id: proposalId ?? "—" })}
          action={
            <Button onClick={() => (window.location.href = "/admin/signing")}>
              {t("signing.view")}
            </Button>
          }
        />
      )}
    </AdminLayout>
  );
}
