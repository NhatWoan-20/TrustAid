"use client";

import { useTranslations } from "next-intl";

export function StampBadge({ verified = true }: { verified?: boolean }) {
  const t = useTranslations("common");

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-2 rounded border ${
        verified
          ? "bg-[#e8f0ea] border-[#5DB48A]/30 text-[#2F6B4F]"
          : "bg-[#fbeaea] border-[#E5736F]/30 text-[#A32D2D]"
      }`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`shrink-0 ${verified ? "text-[#2F6B4F]" : "text-[#A32D2D]"}`}
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M7 12l2.5 2.5L17 8" />
      </svg>
      <span className="text-xs font-body font-semibold uppercase tracking-tight">
        {verified ? "ĐÃ XÁC MINH TRÊN CHUỖI" : "CHƯA XÁC MINH"}
      </span>
    </div>
  );
}
