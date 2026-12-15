"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

export function TimelockCountdown({
  eta,
  onExpire,
}: {
  eta: number | Date;
  onExpire?: () => void;
}) {
  const t = useTranslations("proposal");
  const target = useMemo(() => {
    return typeof eta === "number" ? new Date(eta * 1000) : new Date(eta);
  }, [eta]);
  const [timeLeft, setTimeLeft] = useState(target.getTime() - Date.now());

  useEffect(() => {
    if (timeLeft <= 0) {
      onExpire?.();
      return;
    }
    const timer = setInterval(() => {
      const now = Date.now();
      const left = target.getTime() - now;
      setTimeLeft(left > 0 ? left : 0);
    }, 1000);
    return () => clearInterval(timer);
  }, [target, timeLeft, onExpire]);

  if (timeLeft <= 0) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 bg-[#e8f0ea] border border-[#5DB48A]/30 rounded text-[#2F6B4F] font-body text-sm">
        {t("canExecute")}
      </div>
    );
  }

  const totalSeconds = Math.floor(timeLeft / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-surface border border-rule rounded">
      <span className="font-mono text-xl text-ink">
        {pad(h)}:{pad(m)}:{pad(s)}
      </span>
      <span className="text-ink-muted text-sm font-body">{t("challengeWindow")}</span>
    </div>
  );
}
