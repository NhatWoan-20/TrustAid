"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { publicClient } from "@/lib/viem";
import { beneficiaryRegistryAbi } from "@/lib/beneficiaryRegistryAbi";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatDateVN } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { HashChip } from "@/components/ui/HashChip";
import { StampBadge } from "@/components/ui/StampBadge";

const REGISTRY_ADDRESS = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0" as const;
const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface RegistryVersion {
  version: number;
  root: string;
  isValid: boolean;
  revoked: boolean;
  leafCount: number;
  relatedProposalId: string | null;
}

export function RegistryClient({
  data,
  error,
}: {
  data: { versions: RegistryVersion[] } | null;
  error?: "chainUnavailable";
}) {
  const t = useTranslations("registry");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const [checking, setChecking] = useState<Map<number, boolean>>(new Map());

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

  if (data.versions.length === 0) {
    return (
      <Layout>
        <EmptyState
          title={t("noVersions")}
          description="Chưa có phiên bản danh sách thụ hưởng nào được thiết lập trên chuỗi."
          action={<Button onClick={() => window.location.reload()}>{ct("retry")}</Button>}
        />
      </Layout>
    );
  }

  const handleVerify = async (version: number, root: string) => {
    setChecking((m) => new Map(m).set(version, true));
    try {
      const isValid = (await publicClient.readContract({
        address: REGISTRY_ADDRESS,
        abi: beneficiaryRegistryAbi,
        functionName: "isRootValid",
        args: [version, root as `0x${string}`],
      })) as boolean;

      return Boolean(isValid);
    } finally {
      setChecking((m) => new Map(m).set(version, false));
    }
  };

  return (
    <Layout>
      <section className="mb-10">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-10">
          Mỗi phiên bản danh sách thụ hưởng được đại diện bởi một mã băm Merkle root. Xác minh root
          khớp với giá trị on-chain trước khi tin tưởng vào danh sách này.
        </p>

        <div className="border border-rule bg-surface rounded overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-surface">
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("version")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("leafCount")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("root")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("proposal")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {t("actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {data.versions.map((v) => (
                <tr
                  key={`v-${v.version}`}
                  className={`group border-b border-rule hover:bg-[#f5efe5] last:border-none transition-colors`}
                >
                  <td className="px-4 py-3 text-ink text-sm font-body">#{v.version}</td>
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums text-right">
                    {v.leafCount}
                  </td>
                  <td className="px-4 py-3">
                    <HashChip value={v.root} className="w-full" />
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-body">
                    {v.relatedProposalId ? (
                      <a
                        href={`/proposals/${v.relatedProposalId}`}
                        className="text-accent underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                      >
                        #{v.relatedProposalId}
                      </a>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      onClick={() => void handleVerify(v.version, v.root)}
                      disabled={Boolean(checking.get(v.version))}
                      variant="outline"
                      className="w-full text-sm"
                    >
                      {checking.get(v.version) ? ct("loading") : t("verifyRoot")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {data.versions.map((v) => (
            <div key={`v-${v.version}`} className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                Phiên bản #{v.version}
              </h3>
              <dl className="space-y-3">
                <div>
                  <dt className="text-ink-muted text-xs font-body">{t("root")}</dt>
                  <dd className="text-ink font-mono text-sm tabular-nums mt-1 truncate">
                    {v.root}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted text-xs font-body">{t("leafCount")}</dt>
                  <dd className="text-ink font-mono tabular-nums text-sm mt-1">{v.leafCount}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted text-xs font-body">{t("proposal")}</dt>
                  <dd className="text-ink font-mono text-sm tabular-nums mt-1">
                    {v.relatedProposalId ?? "—"}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex items-center gap-2">
                <StampBadge verified={v.isValid && !v.revoked} />
                {v.revoked && (
                  <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#fbeaea] border border-[#E5736F]/30 text-[#A32D2D] text-xs font-body">
                    Thu hồi
                  </span>
                )}
              </div>
              <p
                className={`mt-3 text-sm font-body ${v.isValid && !v.revoked ? "text-[#2F6B4F]" : "text-[#A32D2D]"}`}
              >
                {v.revoked
                  ? "Phiên bản này đã bị thu hồi."
                  : v.isValid
                    ? t("rootValid")
                    : t("rootInvalid")}
              </p>
            </div>
          ))}
        </div>
      </section>
    </Layout>
  );
}
