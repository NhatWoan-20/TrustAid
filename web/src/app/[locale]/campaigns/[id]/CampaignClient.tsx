"use client";

import { useTranslations } from "next-intl";
import { formatAmountVND, formatDateVN } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { AmountVND } from "@/components/ui/AmountVND";

interface CategoryView {
  id: number;
  cap: string;
  spent: string;
}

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

interface CampaignClientProps {
  data: CampaignViewData | null;
  error?: string;
}

export function CampaignClient({ data, error }: CampaignClientProps) {
  const t = useTranslations("campaign");
  const ct = useTranslations("common");
  const et = useTranslations("errors");

  if (error) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <ErrorState
          title={et("generic")}
          description={error === "chainUnavailable" ? et("chainUnavailable") : et("generic")}
        />
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto px-6 py-8 max-w-6xl">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-12">{ct("noData")}</p>
        <EmptyState title={t("noCampaign")} description={et("notFound")} />
      </main>
    );
  }

  const budget = BigInt(data.budget);
  const spent = BigInt(data.spent);
  const balance = BigInt(data.balance);
  const remaining = budget - spent;
  const pctSpent = budget > 0 ? Number((spent * BigInt(100)) / budget) : 0;

  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
      <p className="text-ink-muted mb-12">{t("goal")}</p>

      {/* Thẻ trạng thái chiến dịch */}
      <section className="mb-12 border border-rule bg-surface rounded p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-ink-muted text-xs font-body uppercase tracking-tight">
              {ct("status")}
            </span>
            <span
              className={`text-18 font-display font-semibold text-ink mt-1 block ${
                data.active ? "text-verified" : "text-ink-muted"
              }`}
            >
              {data.active ? t("active") : t("inactive")}
            </span>
          </div>
          <div className="flex items-end gap-6 text-right">
            <div>
              <span className="text-ink-muted text-xs font-body block">{ct("token")}</span>
              <span className="text-ink font-mono tabular-nums text-sm">{data.token}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Số liệu chính */}
      <section className="mb-12 grid gap-6 md:grid-cols-4">
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("budget")}</span>
          <div className="mt-2 text-2xl font-mono text-ink tabular-nums">
            <AmountVND amount={budget} />
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("spent")}</span>
          <div className="mt-2 text-2xl font-mono text-ink tabular-nums">
            <AmountVND amount={spent} />
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{t("remaining")}</span>
          <div className="mt-2 text-2xl font-mono text-ink tabular-nums">
            <AmountVND amount={remaining} />
          </div>
        </div>
        <div className="border border-rule bg-surface rounded p-6">
          <span className="text-ink-muted text-xs font-body">{ct("balance")}</span>
          <div className="mt-2 text-2xl font-mono text-ink tabular-nums">
            <AmountVND amount={balance} />
          </div>
        </div>
      </section>

      {/* Progress bar chi tiêu */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-3">
          <span className="text-ink text-sm font-body">{t("spentVsCap")}</span>
          <span className="text-ink-muted text-sm font-mono tabular-nums">{pctSpent}%</span>
        </div>
        <div className="h-2 w-full bg-paper rounded-full overflow-hidden border border-rule">
          <div
            className="h-full bg-accent transition-all duration-700"
            style={{ width: `${Math.min(pctSpent, 100)}%` }}
          />
        </div>
        <p className="text-ink-muted text-sm mt-2">
          {formatAmountVND(spent)} / {formatAmountVND(budget)}
        </p>
      </section>

      {/* Ngân sách theo danh mục */}
      {data.categories.length > 0 && (
        <section className="mb-12">
          <h2 className="text-22 font-display font-semibold text-ink mb-6">
            {t("categoryBudget")}
          </h2>
          <div className="border border-rule bg-surface rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-surface">
                  <th className="px-4 py-3 text-ink-muted text-xs font-body">{ct("category")}</th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body text-right">
                    {t("spentVsCap")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.categories.map((cat) => {
                  const catCap = BigInt(cat.cap);
                  const catSpent = BigInt(cat.spent);
                  const catPct = catCap > 0 ? Number((catSpent * BigInt(100)) / catCap) : 0;
                  return (
                    <tr key={cat.id} className="border-b border-rule last:border-none">
                      <td className="px-4 py-3 text-ink text-sm font-body">Danh mục #{cat.id}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-end gap-2">
                          <span className="text-ink text-sm font-mono tabular-nums">
                            {formatAmountVND(catSpent)}
                          </span>
                          <span className="text-ink-muted text-xs font-body">/</span>
                          <span className="text-ink text-sm font-mono tabular-nums">
                            {formatAmountVND(catCap)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-paper rounded-full mt-2 border border-rule">
                          <div
                            className="h-full bg-warn transition-all duration-700"
                            style={{ width: `${Math.min(catPct, 100)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-ink-muted mt-1">{catPct}%</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
