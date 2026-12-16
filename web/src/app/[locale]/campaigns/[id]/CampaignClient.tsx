"use client";

import { useTranslations } from "next-intl";
import { formatAmountVND } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { AmountVND } from "@/components/ui/AmountVND";
import { AddressChip } from "@/components/ui/AddressChip";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ChainStatus } from "@/components/ui/ChainStatus";
import { Button } from "@/components/ui/Button";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface CampaignViewData {
  id: string;
  token: string;
  budget: string;
  spent: string;
  balance: string;
  active: boolean;
  metadataURI: string;
  categories: { id: number; cap: string; spent: string }[];
}

export function CampaignClient({
  data,
  error,
}: {
  data: CampaignViewData | null;
  error?: "notFound" | "chainUnavailable";
}) {
  const t = useTranslations("campaign");
  const ct = useTranslations("common");
  const nt = useTranslations("nav");

  if (error === "notFound") {
    return (
      <Layout>
        <EmptyState
          title={ct("notFound")}
          description={t("noCampaign")}
          action={<Button onClick={() => (window.location.href = "/")}>{ct("back")}</Button>}
        />
      </Layout>
    );
  }

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={ct("error")}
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
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="320px" height="24px" className="mb-2" />
          <Skeleton width="200px" height="16px" />
        </section>
      </Layout>
    );
  }

  const remaining = BigInt(data.budget) - BigInt(data.spent);
  const spentPct =
    BigInt(data.budget) > BigInt(0)
      ? Math.round((Number(BigInt(data.spent)) / Number(BigInt(data.budget))) * 100)
      : 0;

  return (
    <Layout
      evidence={
        <aside className="space-y-6">
          <div className="bg-surface border border-rule rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("title")}</h3>
            <dl className="space-y-4">
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("status")}
                </dt>
                <dd
                  className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded text-xs font-body font-medium ${
                    data.active
                      ? "bg-[#e8f0ea] text-[#2F6B4F] border border-[#5DB48A]/30"
                      : "bg-[#fbeaea] text-[#A32D2D] border border-[#E5736F]/30"
                  }`}
                >
                  {data.active ? t("active") : t("inactive")}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("token")}
                </dt>
                <dd className="text-ink font-body">
                  <AddressChip address={data.token} label={t("token")} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("metadata")}
                </dt>
                <dd className="text-ink font-body mono text-sm truncate max-w-full">
                  {data.metadataURI || ct("unknown")}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-surface border border-rule rounded p-6">
            <h3 className="text-18 font-display font-semibold text-ink mb-4">{t("goal")}</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-accent" />
                <span className="text-ink font-body">{t("budget")}</span>
              </div>
              <div className="w-full bg-[#f5efe5] h-2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{ width: `${Math.min(spentPct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-ink-muted font-body">
                <span>{formatAmountVND(data.spent)}</span>
                <span>{formatAmountVND(data.budget)}</span>
              </div>
            </div>
          </div>
        </aside>
      }
    >
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/" className="hover:text-accent transition-colors">
              {nt("home")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">#{data.id}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">
        {t("title")} #{data.id}
      </h1>
      <p className="text-ink-muted mb-12">{data.metadataURI ? data.metadataURI : ""}</p>

      <div className="flex items-center gap-2 mb-8">
        <ChainStatus />
        <span className="text-ink-muted text-xs font-body">·</span>
        <span className="text-ink-muted text-xs font-body">
          {data.active ? t("active") : t("inactive")}
        </span>
      </div>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("summary")}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("budget")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">
              {formatAmountVND(data.budget)}
            </div>
          </div>
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("spent")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">
              {formatAmountVND(data.spent)}
            </div>
          </div>
          <div className="bg-surface border border-rule rounded p-6">
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("remaining")}
            </span>
            <div className="text-2xl font-mono text-ink tabular-nums mt-1">
              {formatAmountVND(remaining.toString())}
            </div>
          </div>
        </div>
      </section>

      {data.categories.length > 0 && (
        <section className="mb-12">
          <h2 className="text-22 font-display font-semibold text-ink mb-6">
            {t("categoryBudget")}
          </h2>
          <div className="bg-surface border border-rule rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f5efe5] text-xs font-body text-ink-muted uppercase tracking-wider">
                  <th className="px-6 py-4 font-body">{t("category")}</th>
                  <th className="px-6 py-4 font-body text-right">{t("spentVsCap")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.categories.map((cat) => {
                  const catCap = BigInt(cat.cap);
                  const catSpent = BigInt(cat.spent);
                  const pct =
                    catCap > BigInt(0) ? Math.round((Number(catSpent) / Number(catCap)) * 100) : 0;
                  return (
                    <tr key={cat.id} className="text-sm font-body text-ink">
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-accent" />
                          {`Danh mục ${cat.id}`}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-mono tabular-nums">
                        {formatAmountVND(catSpent)} / {formatAmountVND(cat.cap)}
                        <span className="text-ink-muted text-xs ml-2">({pct}%)</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">
          {t("disbursementTimeline")}
        </h2>
        <div className="bg-surface border border-rule rounded p-6">
          <p className="text-ink-muted text-sm">{t("noData")}</p>
        </div>
      </section>
    </Layout>
  );
}
