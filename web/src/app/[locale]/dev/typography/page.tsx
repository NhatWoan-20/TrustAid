"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const TEST_STRING = "Ấ Ế Ổ Ữ Ự ặ ầ ễ ở ứ ợ ỵ Đ đ";

const SIZES = [12, 14, 16, 18, 22, 28, 36] as const;
const WEIGHTS = [400, 500, 600, 700] as const;

export default function TypographyPage() {
  const t = useTranslations("dev");
  const pathname = usePathname();
  const [isDev, setIsDev] = useState(false);

  useEffect(() => {
    setIsDev(pathname.includes("/dev/") || process.env.NODE_ENV === "development");
  }, [pathname]);

  if (!isDev) {
    return null;
  }

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("heading")}</h1>
      <p className="text-ink-muted mb-8">{t("desc")}</p>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("testString")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {SIZES.map((size) => (
            <div key={size} className="border-b border-rule pb-4 last:border-none">
              <span className="text-ink-muted mono text-12 block mb-1">{size}px</span>
              <div
                className={`text-ink leading-body mono ${size === 12 ? "text-xs" : size === 14 ? "text-sm" : size === 16 ? "text-base" : size === 18 ? "text-lg" : size === 22 ? "text-xl" : size === 28 ? "text-2xl" : "text-4xl"}`}
                style={{ fontSize: `${size}px` }}
              >
                {TEST_STRING}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-22 font-display font-semibold text-ink mb-4">{t("weights")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {WEIGHTS.map((w) => (
            <div key={w} className="border-b border-rule pb-4 last:border-none">
              <span className="text-ink-muted mono text-12 block mb-1">{w}</span>
              <div className={`text-ink leading-body mono font-${w}`}>{TEST_STRING}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
