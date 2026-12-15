"use client";

import { useTranslations } from "next-intl";
import { ChainStatus } from "@/components/ui/ChainStatus";

export default function HomePage() {
  const t = useTranslations("home");
  return (
    <main className="mx-auto px-6 py-8 max-w-6xl">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
      <p className="text-ink-muted mb-12">{t("subtitle")}</p>
      <div className="flex items-center gap-2 text-xs text-ink-muted mb-8">
        <ChainStatus />
      </div>
    </main>
  );
}
