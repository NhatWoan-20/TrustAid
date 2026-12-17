"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { StampBadge } from "@/components/ui/StampBadge";

interface LabData {
  paused: boolean;
  proposalCount: bigint;
  activeSigners: bigint;
}

interface ScenarioRow {
  id: string;
  name: string;
  expected: string;
  blockedBy: string;
  blockedAt: string;
  result: "blocked" | "notBlocked" | "skipped";
  detail?: string;
  loading?: boolean;
}

export function LabClient({ data, error }: { data: LabData | null; error?: "chainUnavailable" }) {
  const t = useTranslations("lab");
  const ct = useTranslations("common");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={t("result.chainUnavailable")}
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
          <span className="w-48 h-48 rounded-full border border-rule flex items-center justify-center mb-4">
            <span className="text-ink-muted text-xs">…</span>
          </span>
          <p className="text-ink-muted text-sm">{ct("loading")}</p>
        </section>
      </Layout>
    );
  }

  // 10 kịch bản từ scripts/attack-lab.ts — mô phỏng, dữ liệu cố định cho demo UI.
  // Trang này chỉ hiển thị kết quả mô phỏng (không gọi chain ở client), giữ tránh lộ PII/khoá.
  const scenarios: ScenarioRow[] = [
    {
      id: "L1",
      name: t("scenarios.L1.name"),
      expected: t("scenarios.L1.expected"),
      blockedBy: t("scenarios.L1.blockedBy"),
      blockedAt: t("scenarios.L1.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L1.blockedBy"),
    },
    {
      id: "L2",
      name: t("scenarios.L2.name"),
      expected: t("scenarios.L2.expected"),
      blockedBy: t("scenarios.L2.blockedBy"),
      blockedAt: t("scenarios.L2.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L2.blockedBy"),
    },
    {
      id: "L3",
      name: t("scenarios.L3.name"),
      expected: t("scenarios.L3.expected"),
      blockedBy: t("scenarios.L3.blockedBy"),
      blockedAt: t("scenarios.L3.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L3.blockedBy"),
    },
    {
      id: "L4",
      name: t("scenarios.L4.name"),
      expected: t("scenarios.L4.expected"),
      blockedBy: t("scenarios.L4.blockedBy"),
      blockedAt: t("scenarios.L4.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L4.blockedBy"),
    },
    {
      id: "L5",
      name: t("scenarios.L5.name"),
      expected: t("scenarios.L5.expected"),
      blockedBy: t("scenarios.L5.blockedBy"),
      blockedAt: t("scenarios.L5.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L5.blockedBy"),
    },
    {
      id: "L6",
      name: t("scenarios.L6.name"),
      expected: t("scenarios.L6.expected"),
      blockedBy: t("scenarios.L6.blockedBy"),
      blockedAt: t("scenarios.L6.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L6.blockedBy"),
    },
    {
      id: "L7",
      name: t("scenarios.L7.name"),
      expected: t("scenarios.L7.expected"),
      blockedBy: t("scenarios.L7.blockedBy"),
      blockedAt: t("scenarios.L7.blockedAt"),
      result: "notBlocked",
      detail: t("scenarios.L7.blockedBy"),
    },
    {
      id: "L8",
      name: t("scenarios.L8.name"),
      expected: t("scenarios.L8.expected"),
      blockedBy: t("scenarios.L8.blockedBy"),
      blockedAt: t("scenarios.L8.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L8.blockedBy"),
    },
    {
      id: "L9",
      name: t("scenarios.L9.name"),
      expected: t("scenarios.L9.expected"),
      blockedBy: t("scenarios.L9.blockedBy"),
      blockedAt: t("scenarios.L9.blockedAt"),
      result: "blocked",
      detail: t("scenarios.L9.blockedBy"),
    },
    {
      id: "L10",
      name: t("scenarios.L10.name"),
      expected: t("scenarios.L10.expected"),
      blockedBy: t("scenarios.L10.blockedBy"),
      blockedAt: t("scenarios.L10.blockedAt"),
      result: data.activeSigners !== BigInt(0) ? "skipped" : "blocked",
      detail: t("l10Note.desc"),
    },
  ];

  const blockedCount = scenarios.filter((s) => s.result === "blocked").length;
  const notBlockedCount = scenarios.filter((s) => s.result === "notBlocked").length;

  const toggleDetail = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const statusChip = (result: "blocked" | "notBlocked" | "skipped") => {
    if (result === "blocked") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-verified/10 border border-verified/20 text-xs font-body font-semibold text-verified">
          {t("result.blocked")}
        </span>
      );
    }
    if (result === "notBlocked") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-warn/10 border border-warn/20 text-xs font-body font-semibold text-warn">
          {t("result.notBlocked")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-danger/10 border border-danger/20 text-xs font-body font-semibold text-danger">
        {t("result.skipped")}
      </span>
    );
  };

  return (
    <Layout>
      <section className="mb-10">
        <div className="flex items-start justify-between gap-4 mb-2">
          <div>
            <h1 className="text-36 font-display font-semibold text-ink mb-1">{t("title")}</h1>
            <p className="text-ink-muted text-sm">{t("subtitle")}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded bg-verified/10 px-2.5 py-0.5 text-xs text-verified border border-verified/20">
            {t("simulated")}
          </span>
        </div>
        <p className="text-ink-muted mb-10">{t("intro")}</p>

        {/* Banner mô phỏng */}
        <section className="mb-8 border border-paper/50 bg-paper rounded p-6">
          <p className="text-ink text-sm font-body">{t("simulatedBanner")}</p>
        </section>

        {/* Tóm tắt */}
        <section className="mb-10">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                {t("summary.totalScenarios", { count: scenarios.length })}
              </h3>
              <p className="text-ink font-mono text-lg tabular-nums">{blockedCount}</p>
              <p className="text-ink-muted text-xs">{t("result.blocked")}</p>
            </div>
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                {t("result.notBlocked")}
              </h3>
              <p className="text-ink font-mono text-lg tabular-nums">{notBlockedCount}</p>
              <p className="text-ink-muted text-xs">{t("table.result")}</p>
            </div>
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                {t("summary.activeSigners")}
              </h3>
              <p className="text-ink font-mono text-lg tabular-nums">
                {data.activeSigners.toString()}
              </p>
              <p className="text-ink-muted text-xs">{t("table.result")}</p>
            </div>
          </div>
        </section>

        {/* Bảng kịch bản */}
        <section className="mb-12">
          <div className="border border-rule bg-surface rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-surface">
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.id")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.scenario")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.expected")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.result")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.blockedBy")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {t("table.blockedAt")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                    {t("table.detail")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {scenarios.map((s) => (
                  <>
                    <tr
                      key={s.id}
                      className="group border-b border-rule last:border-none hover:bg-paper transition-colors"
                    >
                      <td className="px-4 py-3 text-ink font-mono text-sm tabular-nums">{s.id}</td>
                      <td className="px-4 py-3 text-ink text-sm font-body max-w-[46vw]">
                        {s.name}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-body max-w-[34vw]">
                        {s.expected}
                      </td>
                      <td className="px-4 py-3 text-right">{statusChip(s.result)}</td>
                      <td className="px-4 py-3 text-ink text-sm font-body max-w-[34vw]">
                        {s.blockedBy}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-body max-w-[24vw]">
                        {s.blockedAt}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          onClick={() => toggleDetail(s.id)}
                          variant="outline"
                          size="sm"
                          className="text-[10px] px-2 py-1"
                        >
                          {expanded[s.id] ? t("cta.hideDetail") : t("cta.viewDetail")}
                        </Button>
                      </td>
                    </tr>
                    {expanded[s.id] && (
                      <tr key={`${s.id}-detail`}>
                        <td colSpan={7} className="px-4 py-3 bg-paper border-t border-rule">
                          <div className="inline-flex items-center gap-2 mb-1">
                            <span className="w-3 h-3 rounded-full bg-warn"></span>
                            <span className="text-ink text-xs font-body font-semibold">
                              {t("table.detail")}
                            </span>
                          </div>
                          <p className="text-ink-muted text-sm font-mono max-w-full break-words whitespace-pre-wrap">
                            {s.detail}
                          </p>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Ghi chú L10 */}
        {scenarios.some((s) => s.id === "L10" && s.result === "skipped") && (
          <section className="mb-8 border border-paper/50 bg-paper rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-2">
              {t("l10Note.title")}
            </h3>
            <p className="text-ink-muted text-sm">{t("l10Note.desc")}</p>
          </section>
        )}
      </section>
    </Layout>
  );
}
