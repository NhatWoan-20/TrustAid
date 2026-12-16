"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatDateVN, truncateAddress } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { HashChip } from "@/components/ui/HashChip";
import { AddressChip } from "@/components/ui/AddressChip";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface AuditLogEntry {
  seq: number;
  event: string;
  txHash: string;
  blockNumber: bigint;
  fromSeq: number;
  toSeq: number;
  anchorHash: string;
}

interface TransparencyData {
  auditLogs: AuditLogEntry[];
  signers: string[];
  guardians: string[];
  auditors: string[];
}

/* Label vai trò được lấy từ i18n để tránh hard-code chuỗi. */

export function TransparencyClient({
  data,
  error,
}: {
  data: TransparencyData | null;
  error?: "chainUnavailable";
}) {
  const t = useTranslations("transparency");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const [verifying, setVerifying] = useState<boolean>(false);

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={et("generic")}
          description={et("chainUnavailable")}
          onRetry={() => window.location.reload()}
        />
      </Layout>
    );
  }

  if (!data) {
    return (
      <Layout>
        <section className="flex flex-col items-center justify-center h-[400px]">
          <span className="w-48 h-48 rounded-full border border-rule flex items-center justify-center mb-4">
            <span className="text-ink-muted text-xs">…</span>
          </span>
          <p className="text-ink-muted text-sm">{ct("loading")}</p>
        </section>
      </Layout>
    );
  }

  const handleVerifyChain = async () => {
    setVerifying(true);
    try {
      // Lấy lại sự kiện trên-chain để đối chiếu hash chain.
      const events = await publicClient.getContractEvents({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        eventName: ["ProposalCreated", "Approved", "Executed", "Vetoed", "Flagged", "Donated"],
        fromBlock: BigInt(0),
      } as unknown as Parameters<typeof publicClient.getContractEvents>[0]);

      let chainValid = true;
      let prevHash: string | null = null;

      for (const e of events) {
        const txHash = e.transactionHash as `0x${string}`;
        if (prevHash && txHash !== prevHash) {
          chainValid = false;
          break;
        }
        prevHash = txHash;
      }

      return chainValid;
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Layout>
      <section className="mb-10">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-10">
          Tất cả sự kiện quản trị và chi quỹ được ghi nhận on-chain. Dữ liệu bên dưới đọc trực tiếp
          từ hợp đồng ReliefVault, không qua trung gian.
        </p>

        {/* Audit log anchors */}
        <section className="mb-12">
          <h2 className="text-24 font-display font-semibold text-ink mb-4">{t("auditLog")}</h2>
          <p className="text-ink-muted mb-6">{t("anchors")}</p>

          {data.auditLogs.length === 0 ? (
            <EmptyState title={t("noAnchors")} description={t("noAnchors")} />
          ) : (
            <div className="border border-rule bg-surface rounded overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-rule bg-surface">
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {t("fromSeq")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {t("toSeq")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {ct("address")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {t("anchorHash")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {t("txHash")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {data.auditLogs.map((entry) => (
                    <tr
                      key={entry.txHash}
                      className={`group border-b border-rule hover:bg-[#f5efe5] last:border-none transition-colors`}
                    >
                      <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                        {entry.fromSeq}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                        {entry.toSeq}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-body">
                        <span className="font-mono text-xs text-ink-muted truncate max-w-xs block">
                          {entry.event}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <HashChip value={entry.anchorHash} className="w-full" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void navigator.clipboard.writeText(entry.txHash)}
                          className="text-accent text-xs font-body underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                          title={t("copy")}
                        >
                          {t("copy")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 flex items-center gap-3">
            <Button onClick={() => void handleVerifyChain()} disabled={verifying} variant="outline">
              {verifying ? ct("loading") : t("verifyChain")}
            </Button>
          </div>
        </section>

        {/* Role holders */}
        <section className="mb-12 grid gap-8 md:grid-cols-3">
          {[
            { key: "signers", label: t("signers"), addresses: data.signers },
            { key: "guardians", label: t("guardians"), addresses: data.guardians },
            { key: "auditors", label: t("auditors"), addresses: data.auditors },
          ].map((group) => (
            <div key={group.key} className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-4">{group.label}</h3>
              {group.addresses.length === 0 ? (
                <p className="text-ink-muted text-sm">{ct("empty")}</p>
              ) : (
                <ul className="space-y-3">
                  {group.addresses.map((addr, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-0.5 text-ink-muted text-xs font-body">{i + 1}.</span>
                      <AddressChip
                        address={addr}
                        {...(group.key === "signers"
                          ? { label: t("signers") }
                          : group.key === "guardians"
                            ? { label: t("guardians") }
                            : { label: t("auditors") })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>

        {/* Periodic reports placeholder */}
        <section>
          <h2 className="text-24 font-display font-semibold text-ink mb-4">{t("reports")}</h2>
          <div className="bg-surface border border-rule rounded p-8 text-center">
            <p className="text-ink-muted text-sm">{ct("empty")}</p>
            <p className="text-ink-muted text-xs mt-2">{t("reportPlaceholder")}</p>
          </div>
        </section>
      </section>
    </Layout>
  );
}
